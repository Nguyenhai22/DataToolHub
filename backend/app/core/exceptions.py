"""Bắt lỗi Pandas/Python và trả JSON tiếng Việt, cụ thể cho Frontend."""
import re
import zipfile

import pandas as pd
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, message: str, status: int = 400, hint: str | None = None):
        super().__init__(message)
        self.message, self.status, self.hint = message, status, hint


def explain(exc: Exception) -> tuple[int, str, str | None]:
    if isinstance(exc, AppError):
        return exc.status, exc.message, exc.hint
    if isinstance(exc, pd.errors.EmptyDataError):
        return 422, "File rỗng hoặc không có dòng tiêu đề.", None
    if isinstance(exc, pd.errors.ParserError):
        m = re.search(r"line (\d+)", str(exc))
        where = f" ở dòng {m.group(1)}" if m else ""
        return 422, f"Lỗi cấu trúc file{where}: số cột không khớp với dòng tiêu đề.", str(exc)[:200]
    if isinstance(exc, zipfile.BadZipFile):
        return 422, "File Excel bị hỏng hoặc không đúng định dạng .xlsx.", None
    if isinstance(exc, KeyError):
        return 422, f"Cột {exc.args[0]!r} không tồn tại trong dữ liệu.", None
    if isinstance(exc, UnicodeDecodeError):
        return 422, "Không đọc được mã hóa ký tự của file (thử lưu lại dạng UTF-8).", None
    name = type(exc).__name__
    if name in ("PdfReadError", "PdfStreamError", "FileNotDecryptedError"):
        return 422, "File PDF bị hỏng hoặc đang được mã hóa bằng mật khẩu.", str(exc)[:200]
    if name == "UnidentifiedImageError":
        return 422, "File ảnh bị hỏng hoặc không phải ảnh hợp lệ.", None
    if isinstance(exc, ValueError):
        return 422, f"Giá trị không hợp lệ: {exc}", None
    return 500, "Lỗi không xác định khi xử lý file.", f"{name}: {exc}"[:300]


def error_response(exc: Exception) -> JSONResponse:
    status, message, hint = explain(exc)
    return JSONResponse(status_code=status, content={"error": {"message": message, "hint": hint}})


def register_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        fields = sorted({str(e["loc"][-1]) for e in exc.errors() if e.get("loc")})
        return JSONResponse(status_code=422, content={"error": {"message": f"Thiếu hoặc sai tham số: {', '.join(fields)}", "hint": None}})

    @app.middleware("http")
    async def _catch(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception as exc:  # noqa: BLE001
            return error_response(exc)
