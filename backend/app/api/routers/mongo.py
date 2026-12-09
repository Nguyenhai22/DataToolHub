"""Read-only MongoDB and Atlas document browser for DataToolHub local."""
from contextlib import contextmanager
from datetime import datetime
import json
from urllib.parse import parse_qsl, urlsplit

from bson import Binary, json_util
from bson.errors import BSONError
from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field, SecretStr
from pymongo import MongoClient, timeout
from pymongo.errors import ConfigurationError, ConnectionFailure, ExecutionTimeout, InvalidURI, OperationFailure, PyMongoError

from app.core.database import MAX_CELL_CHARS, MAX_RESULT_BYTES, MAX_ROWS, QUERY_TIMEOUT_MS, SESSION_SECONDS, SLOTS, Sessions, require_local
from app.core.exceptions import AppError

router = APIRouter(prefix="/api/database/mongodb", dependencies=[Depends(require_local)])
MAX_FIELDS = 200
URI_OPTIONS = {"appname", "authsource", "authmechanism", "directconnection", "replicaset", "retryreads", "retrywrites", "tls", "ssl", "w"}
SCRIPT_KEYS = {"$where", "$function", "$accumulator"}


class LoginRequest(BaseModel):
    uri: SecretStr = Field(min_length=1, max_length=4096)
    database: str = Field(min_length=1, max_length=63)


class FilterRequest(BaseModel):
    collection: str = Field(min_length=1, max_length=255)
    filter: str = Field(default="{}", max_length=24_000)
    limit: int | None = Field(default=500, ge=1, le=MAX_ROWS)


sessions = Sessions[LoginRequest]("MongoDB")


def session_settings(token: str = Header(default="", alias="X-DataToolHub-Session")) -> LoginRequest:
    return sessions.get(token)


def validated_uri(uri: str) -> str:
    raw = uri.strip()
    try:
        parsed = urlsplit(raw)
        options = parse_qsl(parsed.query, strict_parsing=True)
    except ValueError:
        raise AppError("Chuỗi kết nối MongoDB chưa hợp lệ.") from None
    if parsed.scheme not in {"mongodb", "mongodb+srv"} or not parsed.netloc or parsed.fragment:
        raise AppError("Chuỗi kết nối phải bắt đầu bằng mongodb:// hoặc mongodb+srv://.")
    for key, value in options:
        key = key.lower()
        if key not in URI_OPTIONS:
            raise AppError("Chuỗi kết nối có tùy chọn không được hỗ trợ. Hãy dùng chuỗi kết nối chuẩn của MongoDB hoặc Atlas.")
        if key == "authmechanism" and value.upper() not in {"SCRAM-SHA-1", "SCRAM-SHA-256"}:
            raise AppError("Kết nối MongoDB hỗ trợ xác thực SCRAM bằng tên người dùng và mật khẩu.")
        if key in {"tls", "ssl"} and parsed.scheme == "mongodb+srv" and value.lower() != "true":
            raise AppError("Kết nối MongoDB Atlas qua mongodb+srv yêu cầu TLS.")
    return raw


@contextmanager
def mongo_database(settings: LoginRequest):
    if not SLOTS.acquire(blocking=False):
        raise AppError("Đang có truy vấn cơ sở dữ liệu chạy. Hãy thử lại sau.", 429)
    try:
        uri = validated_uri(settings.uri.get_secret_value())
        with MongoClient(
            uri, serverSelectionTimeoutMS=4000, connectTimeoutMS=4000, maxPoolSize=2,
        ) as client, timeout(QUERY_TIMEOUT_MS / 1000):
            yield client[settings.database]
    except ExecutionTimeout:
        raise AppError("Truy vấn MongoDB vượt quá thời gian cho phép (5 giây).", 408) from None
    except OperationFailure as exc:
        if exc.code == 18:
            raise AppError("MongoDB từ chối đăng nhập. Kiểm tra tài khoản, mật khẩu và authSource.", 401) from None
        if exc.code == 13:
            raise AppError("Tài khoản chưa có quyền đọc database hoặc collection này.", 403) from None
        if exc.timeout:
            raise AppError("Thao tác MongoDB hết thời gian chờ.", 408) from None
        raise AppError("MongoDB không thực hiện được thao tác. Kiểm tra collection và bộ lọc.", 400) from None
    except ConnectionFailure:
        raise AppError("Không kết nối được MongoDB. Kiểm tra host, TLS, kết nối mạng và danh sách IP được phép trên Atlas.", 502) from None
    except (ConfigurationError, InvalidURI, ValueError):
        raise AppError("Cấu hình MongoDB chưa hợp lệ. Kiểm tra URI, tên database và tùy chọn kết nối.", 400) from None
    except PyMongoError:
        raise AppError("MongoDB không trả được kết quả cho thao tác này.", 400) from None
    finally:
        SLOTS.release()


def parse_filter(raw: str) -> dict:
    try:
        parsed = json_util.loads(raw.strip() or "{}")
    except (ValueError, TypeError, KeyError, RecursionError, OverflowError, BSONError):
        raise AppError("Bộ lọc phải là đối tượng JSON hoặc MongoDB Extended JSON hợp lệ.") from None
    if not isinstance(parsed, dict):
        raise AppError("Bộ lọc phải là đối tượng JSON.")
    pending = [parsed]
    while pending:
        value = pending.pop()
        if isinstance(value, dict):
            if SCRIPT_KEYS.intersection(value):
                raise AppError("Bộ lọc chỉ hỗ trợ điều kiện đọc, không chạy JavaScript trên MongoDB.")
            pending.extend(value.values())
        elif isinstance(value, list):
            pending.extend(value)
    return parsed


def mongo_cell(value):
    if value is None:
        return None
    if isinstance(value, (Binary, bytes)):
        return f"[Nhị phân: {len(value)} byte]"
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, (dict, list)):
        return json_util.dumps(value, ensure_ascii=False)
    return str(value)


@router.post("/login")
def login(settings: LoginRequest):
    settings = settings.model_copy(update={"database": settings.database.strip()})
    if not settings.database:
        raise AppError("Hãy nhập tên database MongoDB.")
    with mongo_database(settings) as db:
        # Verify read access, not only network connectivity.
        db.list_collection_names(authorizedCollections=True)
    return {"token": sessions.create(settings), "database": settings.database, "expires_in": SESSION_SECONDS}


@router.post("/logout")
def logout(token: str = Header(default="", alias="X-DataToolHub-Session")):
    sessions.remove(token)
    return {"ok": True}


@router.get("/schema")
def schema(settings: LoginRequest = Depends(session_settings)):
    with mongo_database(settings) as db:
        names = sorted(db.list_collection_names(authorizedCollections=True))
    return {
        "tables": [{"schema": settings.database, "name": name, "columns": []} for name in names[:1000]],
        "truncated": len(names) > 1000,
    }


@router.post("/query")
def query(request: FilterRequest, settings: LoginRequest = Depends(session_settings)):
    criteria = parse_filter(request.filter)
    documents = []
    columns: dict[str, None] = {}
    budget = MAX_RESULT_BYTES
    truncated = cells_truncated = False
    with mongo_database(settings) as db:
        with db[request.collection].find(criteria, limit=0 if request.limit is None else request.limit + 1, batch_size=16, max_time_ms=QUERY_TIMEOUT_MS) as cursor:
            for doc in cursor:
                if request.limit is not None and len(documents) >= request.limit:
                    truncated = True
                    break
                row = {}
                for key, value in doc.items():
                    if key not in columns:
                        if len(columns) >= MAX_FIELDS:
                            truncated = True
                            continue
                        columns[key] = None
                        budget -= len(documents) * 5
                    cell = mongo_cell(value)
                    if cell is not None and len(cell) > MAX_CELL_CHARS:
                        cell = cell[:MAX_CELL_CHARS] + "…"
                        cells_truncated = True
                    row[key] = cell
                budget -= len(json.dumps(row, ensure_ascii=False).encode("utf-8")) + (len(columns) - len(row)) * 5
                if budget < 0:
                    truncated = True
                    break
                documents.append(row)
    return {
        "columns": list(columns),
        "rows": [[row.get(key) for key in columns] for row in documents],
        "truncated": truncated,
        "cells_truncated": cells_truncated,
    }
