"""Lưu file tạm, kiểm tra đuôi/MIME (magic bytes), giới hạn dung lượng, đọc bảng, ghi kết quả."""
from __future__ import annotations

import re
import uuid
import zipfile
from dataclasses import dataclass
from pathlib import Path

import pandas as pd
from fastapi import UploadFile

from app.core.config import MAX_FILE_BYTES, MAX_FILE_MB, OUTPUT_DIR, UPLOAD_DIR
from app.core.exceptions import AppError

TABLE_EXT = {".csv", ".tsv", ".txt", ".log", ".xlsx", ".xlsm", ".xls"}
EXCEL_EXT = {".xlsx", ".xlsm", ".xls"}
KINDS: dict[str, set[str] | None] = {
    "table": TABLE_EXT,
    "image": {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif"},
    "pdf": {".pdf"},
    "any": None,
}
TOKEN_RE = re.compile(r"^[0-9a-f]{32}__[^/\\]+$")
ILLEGAL_XLSX = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


@dataclass
class Upload:
    path: Path
    name: str

    @property
    def stem(self) -> str:
        return Path(self.name).stem

    @property
    def ext(self) -> str:
        return Path(self.name).suffix.lower()


def safe_name(name: str) -> str:
    name = re.sub(r"[^\w.\-]+", "_", Path(name).name, flags=re.UNICODE).strip("._")
    return name or "ketqua"


def _is_executable(head: bytes) -> bool:
    return head.startswith(b"\x7fELF") or (head.startswith(b"MZ") and b"\x00" in head[:64]) or head[:4] in (b"\xca\xfe\xba\xbe", b"\xfe\xed\xfa\xce", b"\xfe\xed\xfa\xcf")


def _verify_magic(name: str, ext: str, head: bytes) -> None:
    if _is_executable(head):
        raise AppError(f"File '{name}' là file thực thi – không được phép upload.", 415)
    ok = True
    if ext in {".xlsx", ".xlsm"}:
        ok = head.startswith(b"PK")
    elif ext == ".xls":
        ok = head.startswith(b"\xd0\xcf\x11\xe0")
    elif ext in {".csv", ".tsv", ".txt", ".log"}:
        ok = head[:2] in (b"\xff\xfe", b"\xfe\xff") or b"\x00" not in head[:4096]
    elif ext in {".jpg", ".jpeg"}:
        ok = head.startswith(b"\xff\xd8\xff")
    elif ext == ".png":
        ok = head.startswith(b"\x89PNG")
    elif ext == ".webp":
        ok = head[:4] == b"RIFF" and head[8:12] == b"WEBP"
    elif ext == ".gif":
        ok = head.startswith(b"GIF8")
    elif ext == ".bmp":
        ok = head.startswith(b"BM")
    elif ext == ".pdf":
        ok = b"%PDF" in head[:1024]
    if not ok:
        raise AppError(f"Nội dung file '{name}' không khớp với đuôi '{ext}' (file bị đổi đuôi hoặc hỏng).", 415)


class Workspace:
    """Quản lý file upload của một request – tự xóa khi request kết thúc."""

    def __init__(self) -> None:
        self.paths: list[Path] = []

    async def save(self, f: UploadFile, kind: str = "table") -> Upload:
        name = f.filename or "file"
        ext = Path(name).suffix.lower()
        allowed = KINDS[kind]
        if allowed is not None and ext not in allowed:
            raise AppError(f"File '{name}' có đuôi '{ext or '(không có)'}' không được hỗ trợ. Chấp nhận: {', '.join(sorted(allowed))}", 415)
        dest = UPLOAD_DIR / f"{uuid.uuid4().hex}{ext}"
        self.paths.append(dest)
        size, head = 0, b""
        with dest.open("wb") as out:
            while chunk := await f.read(1024 * 1024):
                if not head:
                    head = chunk[:4096]
                size += len(chunk)
                if size > MAX_FILE_BYTES:
                    raise AppError(f"File '{name}' vượt giới hạn {MAX_FILE_MB}MB.", 413)
                out.write(chunk)
        if size == 0:
            raise AppError(f"File '{name}' rỗng.", 422)
        _verify_magic(name, ext, head)
        return Upload(dest, name)

    async def save_many(self, files: list[UploadFile], kind: str = "table", min_files: int = 1) -> list[Upload]:
        files = [f for f in files if f.filename]
        if len(files) < min_files:
            raise AppError(f"Cần tối thiểu {min_files} file, hiện có {len(files)}.")
        return [await self.save(f, kind) for f in files]

    def cleanup(self) -> None:
        for p in self.paths:
            p.unlink(missing_ok=True)
        self.paths.clear()


def get_workspace():
    ws = Workspace()
    try:
        yield ws
    finally:
        ws.cleanup()


# ---------- đọc bảng ----------
def sheet_names(up: Upload) -> list[str]:
    return list(pd.ExcelFile(up.path).sheet_names)


def read_table(up: Upload, sheet: str | None = None) -> pd.DataFrame:
    if up.ext in EXCEL_EXT:
        try:
            df = pd.read_excel(up.path, sheet_name=(sheet or 0))
        except ValueError as e:
            if "worksheet" in str(e).lower() or "not found" in str(e).lower():
                raise AppError(f"File '{up.name}': không có sheet '{sheet}'. Sheet hiện có: {', '.join(sheet_names(up))}") from e
            raise
    else:
        df, last = None, None
        for enc in ("utf-8-sig", "utf-16", "cp1258", "cp1252"):
            try:
                df = pd.read_csv(up.path, sep="\t" if up.ext == ".tsv" else None, engine="python", encoding=enc)
                break
            except UnicodeError as e:
                last = e
        if df is None:
            raise last  # type: ignore[misc]
    df.columns = [str(c).strip() for c in df.columns]
    if len(df.columns) == 0:
        raise AppError(f"File '{up.name}' không có dữ liệu.", 422)
    return df


def require_columns(df: pd.DataFrame, cols: list[str], file_label: str = "") -> None:
    lower = {str(c).lower(): c for c in df.columns}
    for c in cols:
        if c not in df.columns:
            hint = f" Gợi ý: '{lower[c.lower()]}'." if c.lower() in lower else ""
            where = f" trong {file_label}" if file_label else ""
            raise AppError(f"Cột '{c}' không tồn tại{where}.{hint} Các cột hiện có: {', '.join(map(str, df.columns))}", 422)


def split_list(text: str) -> list[str]:
    return [p.strip() for p in re.split(r"[,;\n]", text or "") if p.strip()]


def strip_accents(s: str) -> str:
    import unicodedata
    s = s.replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", strip_accents(str(s)).lower()).strip("_")


# ---------- ghi kết quả ----------
def _clean(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    for c in df.columns[df.dtypes == object]:
        df[c] = df[c].map(lambda x: ILLEGAL_XLSX.sub("", x) if isinstance(x, str) else x)
    return df


def new_output(filename: str) -> tuple[Path, dict]:
    fname = safe_name(filename)
    token = f"{uuid.uuid4().hex}__{fname}"
    return OUTPUT_DIR / token, {"url": f"/api/files/download/{token}", "filename": fname}


def save_df(df: pd.DataFrame, base: str, fmt: str = "xlsx") -> dict:
    if fmt.lower() == "csv":
        path, dl = new_output(f"{base}.csv")
        df.to_csv(path, index=False, encoding="utf-8-sig")
    else:
        if len(df) > 1_048_575:
            raise AppError("Số dòng vượt giới hạn của Excel (1.048.575). Hãy chọn xuất CSV.")
        path, dl = new_output(f"{base}.xlsx")
        _clean(df).to_excel(path, index=False, engine="openpyxl")
    return dl


def save_sheets(sheets: dict[str, pd.DataFrame], base: str) -> dict:
    path, dl = new_output(f"{base}.xlsx")
    with pd.ExcelWriter(path, engine="openpyxl") as w:
        for name, df in sheets.items():
            _clean(df).to_excel(w, sheet_name=re.sub(r"[\[\]\*\?/\\:]", "_", name)[:31] or "Sheet", index=False)
    return dl


def save_zip(entries: list[tuple[str, Path | bytes]], base: str) -> dict:
    path, dl = new_output(f"{base}.zip")
    seen: set[str] = set()
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in entries:
            n, i = name, 1
            while n in seen:
                i += 1
                n = f"{Path(name).stem}_{i}{Path(name).suffix}"
            seen.add(n)
            if isinstance(data, bytes):
                z.writestr(n, data)
            else:
                z.write(data, n)
    return dl


def save_bytes(data: bytes, filename: str) -> dict:
    path, dl = new_output(filename)
    path.write_bytes(data)
    return dl


# ---------- dựng response ----------
def preview(df: pd.DataFrame, title: str | None = None, limit: int = 100) -> dict:
    import json
    sub = df.head(limit).copy()
    sub.columns = [str(c) for c in sub.columns]
    js = json.loads(sub.to_json(orient="split", date_format="iso", force_ascii=False, index=False))
    return {"title": title, "columns": js["columns"], "rows": js["data"], "total": int(len(df))}


def fmt_n(n) -> str:
    try:
        return f"{int(n):,}".replace(",", ".")
    except (TypeError, ValueError):
        return str(n)


def ok(stats=None, tables=None, warnings=None, download=None, text=None, chart=None) -> dict:
    return {
        "stats": [[k, str(v)] for k, v in (stats or [])],
        "tables": tables or [],
        "warnings": warnings or [],
        "download": download,
        "text": text,
        "chart": chart,
    }
