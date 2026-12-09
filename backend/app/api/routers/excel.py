from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.services import excel_service as svc
from app.utils.file_handler import Workspace, get_workspace

router = APIRouter(prefix="/api/excel", tags=["Excel & CSV"])


@router.post("/merge")
async def merge(files: list[UploadFile] = File(...), sheet: str = Form(""), add_source: bool = Form(True), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.merge_tables(await ws.save_many(files, "table", 2), sheet, add_source, fmt, "da_ghep")


@router.post("/convert")
async def convert(file: UploadFile = File(...), sheet: str = Form(""), target: str = Form("csv"), ws: Workspace = Depends(get_workspace)):
    return svc.convert(await ws.save(file), sheet, target)


@router.post("/extract-columns")
async def extract(file: UploadFile = File(...), sheet: str = Form(""), columns: str = Form(""), rename: str = Form(""), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.extract_columns(await ws.save(file), sheet, columns, fmt, rename)


@router.post("/remove-duplicates")
async def dedupe(file: UploadFile = File(...), sheet: str = Form(""), subset: str = Form(""), keep: str = Form("first"), ignore_case: bool = Form(False), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.remove_duplicates(await ws.save(file), sheet, subset, keep, ignore_case, fmt)


@router.post("/filter")
async def filt(file: UploadFile = File(...), sheet: str = Form(""), conditions: str = Form(""), logic: str = Form("and"), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.filter_data(await ws.save(file), sheet, conditions, logic, fmt)


@router.post("/merge-sheets")
async def merge_sheets(file: UploadFile = File(...), sheets: str = Form(""), add_col: bool = Form(True), fmt: str = Form("xlsx"), ws: Workspace = Depends(get_workspace)):
    return svc.merge_sheets(await ws.save(file), sheets, add_col, fmt)


@router.post("/bulk-rename")
async def bulk_rename(files: list[UploadFile] = File(...), pattern: str = Form("{name}"), find: str = Form(""), replace: str = Form(""), case: str = Form("keep"), start: int = Form(1), ws: Workspace = Depends(get_workspace)):
    return svc.bulk_rename(await ws.save_many(files, "any"), pattern, find, replace, case, start)
