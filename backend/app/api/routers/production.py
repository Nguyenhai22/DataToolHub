from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.services import log_analyzer as svc
from app.utils.file_handler import Workspace, get_workspace

router = APIRouter(prefix="/api/production", tags=["Production / QC"])


@router.post("/uv-log")
async def uv_log(files: list[UploadFile] = File(...), sheet: str = Form(""), machine_col: str = Form(""), start_col: str = Form(""), end_col: str = Form(""), file_col: str = Form(""), duration_col: str = Form(""), ws: Workspace = Depends(get_workspace)):
    return svc.uv_log(await ws.save_many(files), sheet, machine_col, start_col, end_col, file_col, duration_col)


@router.post("/merge-logs")
async def merge_logs(files: list[UploadFile] = File(...), sheet: str = Form(""), time_col: str = Form(""), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.merge_logs(await ws.save_many(files, "table", 2), sheet, time_col, fmt)


@router.post("/qc-clean")
async def qc_clean(file: UploadFile = File(...), sheet: str = Form(""), status_col: str = Form(""), product_col: str = Form(""), code_col: str = Form(""), mapping: str = Form(""), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.qc_clean(await ws.save(file), sheet, status_col, product_col, code_col, mapping, fmt)
