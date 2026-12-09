from fastapi import APIRouter

from app.core.exceptions import AppError
from app.models.requests import PythonFormatRequest

router = APIRouter(prefix="/api/dev", tags=["Developer"])


@router.post("/python-format")
def python_format(req: PythonFormatRequest):
    import black
    try:
        out = black.format_str(req.code, mode=black.Mode(line_length=req.line_length))
    except black.InvalidInput as e:
        raise AppError(f"Code Python không hợp lệ: {e}", 422) from e
    return {"text": out, "stats": [["Số dòng", str(out.count(chr(10)))]], "tables": [], "warnings": [], "download": None, "chart": None}
