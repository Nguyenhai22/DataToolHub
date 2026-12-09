"""Short-lived MySQL sessions for the local query workspace."""
from contextlib import contextmanager
from ipaddress import ip_address
import json
import re
from time import monotonic

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field, SecretStr
import pymysql
from pymysql.cursors import SSCursor
import sqlparse

from app.core.database import (
    MAX_CELL_CHARS, MAX_RESULT_BYTES, QUERY_TIMEOUT_MS, SLOTS, QueryRequest,
    SESSION_SECONDS, Sessions, cell_text, require_local, select_statement,
)
from app.core.exceptions import AppError

router = APIRouter(prefix="/api/database/mysql", dependencies=[Depends(require_local)])


class LoginRequest(BaseModel):
    host: str = Field(min_length=1, max_length=253)
    port: int = Field(default=3306, ge=1, le=65535)
    database: str = Field(min_length=1, max_length=64)
    username: str = Field(min_length=1, max_length=128)
    password: SecretStr = Field(max_length=1024)
    tls: bool = False


sessions = Sessions[LoginRequest]("MySQL")


def session_settings(token: str = Header(default="", alias="X-DataToolHub-Session")) -> LoginRequest:
    return sessions.get(token)


def mysql_statement(text: str) -> str:
    if re.search(r"/\*(?:!|\+|M!)", text, re.IGNORECASE):
        raise AppError("Chú thích điều khiển thực thi MySQL bị tắt.")
    statement = select_statement(text)
    keyword_into = any(token.normalized == "INTO" and token.is_keyword for token in sqlparse.parse(statement)[0].flatten())
    if keyword_into:
        raise AppError("MySQL chỉ hỗ trợ SELECT đọc. Mệnh đề INTO bị tắt.")
    return statement


def validate_host(host: str) -> None:
    try:
        ip_address(host)
    except ValueError:
        if not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?", host):
            raise AppError("Host phải là tên máy hoặc địa chỉ IP.")


def configure_statement_timeout(cursor) -> None:
    # MySQL uses milliseconds. MariaDB uses seconds under a different variable.
    for statement, limit in (
        ("SET SESSION MAX_EXECUTION_TIME = %s", QUERY_TIMEOUT_MS),
        ("SET SESSION max_statement_time = %s", QUERY_TIMEOUT_MS / 1000),
    ):
        try:
            cursor.execute(statement, (limit,))
            return
        except pymysql.MySQLError as exc:
            if not exc.args or exc.args[0] != 1193:
                raise


@contextmanager
def mysql_connection(settings: LoginRequest):
    if not SLOTS.acquire(blocking=False):
        raise AppError("Đang có truy vấn cơ sở dữ liệu chạy. Hãy thử lại sau.", 429)
    conn = None
    try:
        conn = pymysql.connect(
            host=settings.host, port=settings.port, database=settings.database,
            user=settings.username, password=settings.password.get_secret_value(),
            charset="utf8mb4", local_infile=False, autocommit=False,
            connect_timeout=4, read_timeout=QUERY_TIMEOUT_MS / 1000, write_timeout=4,
            ssl_verify_cert=True if settings.tls else None,
            ssl_verify_identity=True if settings.tls else None,
        )
        with conn.cursor() as cursor:
            configure_statement_timeout(cursor)
            cursor.execute("START TRANSACTION READ ONLY")
        yield conn
    except pymysql.MySQLError as exc:
        code = exc.args[0] if exc.args else None
        errors = {
            1045: ("MySQL từ chối tài khoản hoặc mật khẩu. Kiểm tra thông tin đăng nhập và quyền truy cập từ máy này.", 401),
            1044: ("Tài khoản MySQL chưa có quyền vào cơ sở dữ liệu này.", 403),
            1049: ("Không tìm thấy cơ sở dữ liệu MySQL đã nhập.", 400),
            1064: ("Cú pháp SQL MySQL chưa hợp lệ.", 400),
            1142: ("Tài khoản MySQL chưa có quyền đọc đối tượng này.", 403),
            1146: ("Không tìm thấy bảng hoặc view trong MySQL.", 400),
            1054: ("Không tìm thấy cột trong truy vấn.", 400),
            1792: ("Truy vấn yêu cầu thay đổi dữ liệu. Kết nối này chỉ đọc.", 400),
            3024: ("Truy vấn vượt quá thời gian cho phép (5 giây).", 408),
            1969: ("Truy vấn vượt quá thời gian cho phép (5 giây).", 408),
            2026: ("Không xác minh được TLS của MySQL.", 502),
            2003: ("Không kết nối được MySQL. Kiểm tra host, cổng và kết nối mạng.", 502),
            2013: ("Kết nối MySQL bị ngắt hoặc hết thời gian chờ.", 504),
        }
        message, status = errors.get(code, ("Không thực hiện được thao tác trên MySQL.", 400))
        raise AppError(message, status) from None
    except (OSError, RuntimeError, ValueError):
        raise AppError("Không thiết lập được kết nối MySQL. Kiểm tra cấu hình và phương thức xác thực.", 502) from None
    finally:
        if conn is not None and conn.open:
            conn.close()
        SLOTS.release()


@router.post("/login")
def login(settings: LoginRequest):
    settings = settings.model_copy(update={
        "host": settings.host.strip(), "database": settings.database.strip(), "username": settings.username.strip(),
    })
    validate_host(settings.host)
    if not settings.database or not settings.username:
        raise AppError("Hãy nhập tên cơ sở dữ liệu và tài khoản MySQL.")
    with mysql_connection(settings) as conn, conn.cursor() as cursor:
        cursor.execute("SELECT 1")
        cursor.fetchone()
    return {"token": sessions.create(settings), "database": settings.database, "expires_in": SESSION_SECONDS}


@router.post("/logout")
def logout(token: str = Header(default="", alias="X-DataToolHub-Session")):
    sessions.remove(token)
    return {"ok": True}


@router.get("/schema")
def schema(settings: LoginRequest = Depends(session_settings)):
    with mysql_connection(settings) as conn, conn.cursor() as cursor:
        cursor.execute("""
            SELECT TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, DATA_TYPE
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = %s
            ORDER BY TABLE_NAME, ORDINAL_POSITION
            LIMIT 1001
        """, (settings.database,))
        rows = cursor.fetchall()
    tables = {}
    for namespace, table, name, data_type in rows[:1000]:
        tables.setdefault((namespace, table), []).append({"name": name, "type": data_type})
    return {
        "tables": [{"schema": namespace, "name": table, "columns": columns} for (namespace, table), columns in tables.items()],
        "truncated": len(rows) > 1000,
    }


@router.post("/query")
def query(request: QueryRequest, settings: LoginRequest = Depends(session_settings)):
    statement = mysql_statement(request.query)
    rows = []
    budget = MAX_RESULT_BYTES
    cells_truncated = truncated = False
    with mysql_connection(settings) as conn:
        cursor = conn.cursor(SSCursor)
        deadline = monotonic() + QUERY_TIMEOUT_MS / 1000
        try:
            cursor.execute(statement)
            columns = [column[0] for column in cursor.description]
            for record in cursor:
                if monotonic() > deadline:
                    raise AppError("Truy vấn vượt quá thời gian cho phép (5 giây).", 408)
                if request.limit is not None and len(rows) >= request.limit:
                    truncated = True
                    break
                row = []
                for value in record:
                    text = cell_text(value)
                    if text is not None and len(text) > MAX_CELL_CHARS:
                        text = text[:MAX_CELL_CHARS] + "…"
                        cells_truncated = True
                    row.append(text)
                budget -= len(json.dumps(row, ensure_ascii=False).encode("utf-8"))
                if budget < 0:
                    truncated = True
                    break
                rows.append(row)
            if monotonic() > deadline:
                raise AppError("Truy vấn vượt quá thời gian cho phép (5 giây).", 408)
        finally:
            # Closing the connection cancels any unread stream without draining it.
            if conn.open:
                conn.close()
            cursor.connection = None
    return {"columns": columns, "rows": rows, "truncated": truncated, "cells_truncated": cells_truncated}
