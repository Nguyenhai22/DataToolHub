from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.services import data_profiler as svc
from app.utils.file_handler import Workspace, get_workspace

router = APIRouter(prefix="/api/quality", tags=["Data Quality"])


@router.post("/profiler")
async def profiler(file: UploadFile = File(...), sheet: str = Form(""), ws: Workspace = Depends(get_workspace)):
    return svc.profile(await ws.save(file), sheet)


@router.post("/null-check")
async def null_check(file: UploadFile = File(...), sheet: str = Form(""), ws: Workspace = Depends(get_workspace)):
    return svc.null_check(await ws.save(file), sheet)


@router.post("/duplicate-check")
async def duplicate_check(file: UploadFile = File(...), sheet: str = Form(""), keys: str = Form(""), ignore_case: bool = Form(False), ws: Workspace = Depends(get_workspace)):
    return svc.duplicate_check(await ws.save(file), sheet, keys, ignore_case)


@router.post("/type-check")
async def type_check(file: UploadFile = File(...), sheet: str = Form(""), expected: str = Form(""), ws: Workspace = Depends(get_workspace)):
    return svc.type_check(await ws.save(file), sheet, expected)


@router.post("/compare")
async def compare(file: UploadFile = File(...), file_b: UploadFile = File(...), sheet: str = Form(""), keys: str = Form(""), atol: float = Form(1e-8, ge=0), rtol_pct: float = Form(0.001, ge=0), ws: Workspace = Depends(get_workspace)):
    return svc.compare(await ws.save(file), await ws.save(file_b), sheet, keys, atol, rtol_pct)


@router.post("/missing-records")
async def missing(file: UploadFile = File(...), sheet: str = Form(""), column: str = Form(""), step: str = Form("1"), ws: Workspace = Depends(get_workspace)):
    return svc.missing_records(await ws.save(file), sheet, column, step)


@router.post("/outliers")
async def outliers(file: UploadFile = File(...), sheet: str = Form(""), columns: str = Form(""), method: str = Form("iqr"), threshold: float = Form(1.5), ws: Workspace = Depends(get_workspace)):
    return svc.outliers(await ws.save(file), sheet, columns, method, threshold)
