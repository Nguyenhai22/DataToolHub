from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse

from app.core.config import OUTPUT_DIR
from app.core.exceptions import AppError
from app.services import file_service as svc
from app.utils.file_handler import TOKEN_RE, Workspace, get_workspace
from starlette.background import BackgroundTask

router = APIRouter(prefix="/api/files", tags=["Ảnh & PDF"])


@router.get("/download/{token}")
def download(token: str):
    """Trả file kết quả rồi xóa ngay khỏi server."""
    path = OUTPUT_DIR / token
    if not TOKEN_RE.match(token) or not path.is_file():
        raise AppError("File kết quả không còn tồn tại (đã hết hạn hoặc đã tải). Hãy chạy lại công cụ.", 404)
    return FileResponse(path, filename=token.split("__", 1)[1], background=BackgroundTask(lambda: path.unlink(missing_ok=True)))


@router.post("/image-compress")
async def image_compress(files: list[UploadFile] = File(...), quality: int = Form(75), ws: Workspace = Depends(get_workspace)):
    return svc.compress(await ws.save_many(files, "image"), max(1, min(quality, 95)))


@router.post("/image-resize")
async def image_resize(files: list[UploadFile] = File(...), mode: str = Form("fit"), width: int = Form(0), height: int = Form(0), percent: float = Form(50), fmt: str = Form("keep"), quality: int = Form(85), ws: Workspace = Depends(get_workspace)):
    return svc.resize(await ws.save_many(files, "image"), mode, width, height, percent, fmt, max(1, min(quality, 95)))


@router.post("/image-convert")
async def image_convert(files: list[UploadFile] = File(...), target: str = Form("webp"), quality: int = Form(85), ws: Workspace = Depends(get_workspace)):
    return svc.convert(await ws.save_many(files, "image"), target, max(1, min(quality, 95)))


@router.post("/pdf-merge")
async def pdf_merge(files: list[UploadFile] = File(...), ws: Workspace = Depends(get_workspace)):
    return svc.pdf_merge(await ws.save_many(files, "pdf", 2))


@router.post("/pdf-split")
async def pdf_split(file: UploadFile = File(...), pages: str = Form(""), mode: str = Form("extract"), ws: Workspace = Depends(get_workspace)):
    return svc.pdf_split(await ws.save(file, "pdf"), pages, mode)
