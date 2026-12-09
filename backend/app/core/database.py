"""Shared boundaries for the local read-only database workspaces."""
import asyncio
import json
from secrets import token_urlsafe
from threading import BoundedSemaphore, Lock
from time import monotonic
from typing import Generic, TypeVar
from urllib.parse import urlsplit

from fastapi import Request
from pydantic import BaseModel, Field
import sqlparse
from sqlparse import tokens
from sqlparse.exceptions import SQLParseError

from app.core.exceptions import AppError

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
MAX_ROWS = 10_000
MAX_CELL_CHARS = 4096
MAX_RESULT_BYTES = 4 * 1024 * 1024
QUERY_TIMEOUT_MS = 5000
SESSION_SECONDS = 30 * 60
SLOTS = BoundedSemaphore(2)
Settings = TypeVar("Settings")


class Sessions(Generic[Settings]):
    def __init__(self, engine: str):
        self.engine = engine
        self._entries: dict[str, tuple[Settings, float]] = {}
        self._lock = Lock()

    def _purge(self, now: float) -> None:
        for token in [key for key, (_, expiry) in self._entries.items() if expiry <= now]:
            self._entries.pop(token)

    def create(self, settings: Settings) -> str:
        token, now = token_urlsafe(32), monotonic()
        with self._lock:
            self._purge(now)
            if len(self._entries) >= 12:
                self._entries.pop(min(self._entries, key=lambda key: self._entries[key][1]))
            self._entries[token] = (settings, now + SESSION_SECONDS)
        return token

    def get(self, token: str) -> Settings:
        now = monotonic()
        with self._lock:
            self._purge(now)
            entry = self._entries.get(token)
            if entry is None:
                raise AppError(f"Phiên {self.engine} đã hết hạn hoặc chưa đăng nhập.", 401)
            settings, _ = entry
            self._entries[token] = (settings, now + SESSION_SECONDS)
            return settings

    def remove(self, token: str) -> None:
        with self._lock:
            self._entries.pop(token, None)

    async def cleanup(self) -> None:
        while True:
            await asyncio.sleep(30)
            with self._lock:
                self._purge(monotonic())


def require_local(request: Request) -> None:
    origin = request.headers.get("origin")
    if origin:
        try:
            parsed = urlsplit(origin)
            origin_ok = parsed.scheme in {"http", "https"} and parsed.hostname in LOCAL_HOSTS
        except ValueError:
            origin_ok = False
    else:
        origin_ok = True
    if (
        not request.client
        or request.client.host not in LOCAL_HOSTS
        or request.url.hostname not in LOCAL_HOSTS
        or not origin_ok
    ):
        raise AppError("Kết nối cơ sở dữ liệu chỉ khả dụng từ DataToolHub chạy local.", 403)


class QueryRequest(BaseModel):
    query: str = Field(min_length=1, max_length=24_000)
    limit: int | None = Field(default=500, ge=1, le=MAX_ROWS)


def select_statement(text: str) -> str:
    try:
        statements = [statement for statement in sqlparse.parse(text) if any(
            not token.is_whitespace and token.ttype not in tokens.Comment and token.value != ";"
            for token in statement.flatten()
        )]
        if len(statements) != 1 or statements[0].get_type() != "SELECT":
            raise AppError("Chỉ chấp nhận một câu SELECT hoặc WITH … SELECT.")
        parts = list(statements[0].flatten())
        while parts and (parts[-1].is_whitespace or parts[-1].ttype in tokens.Comment or parts[-1].value == ";"):
            parts.pop()
        return "".join(str(token) for token in parts)
    except (SQLParseError, RecursionError):
        raise AppError("Không đọc được cấu trúc truy vấn.") from None


def cell_text(value):
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, default=str)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return f"[Nhị phân: {len(value)} byte]"
    return str(value)
