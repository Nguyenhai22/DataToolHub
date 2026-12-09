"""Nhóm 07 – Ảnh & PDF."""
from __future__ import annotations

import io
import re
from pathlib import Path

from PIL import Image, ImageOps
from pypdf import PdfReader, PdfWriter

from app.core.exceptions import AppError
from app.utils.file_handler import Upload, ok, save_bytes, save_zip

FMT = {"jpg": ("JPEG", ".jpg"), "jpeg": ("JPEG", ".jpg"), "png": ("PNG", ".png"), "webp": ("WEBP", ".webp")}
EXT2FMT = {".jpg": "jpg", ".jpeg": "jpg", ".png": "png", ".webp": "webp", ".gif": "png", ".bmp": "png"}
Image.MAX_IMAGE_PIXELS = 120_000_000


def _kb(n: int) -> str:
    return f"{n / 1024:,.1f} KB"


def _encode(img: Image.Image, fmt_key: str, quality: int) -> bytes:
    pil_fmt, _ = FMT[fmt_key]
    if pil_fmt == "JPEG" and img.mode in ("RGBA", "LA", "P"):
        bg = Image.new("RGB", img.size, "white")
        rgba = img.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[-1])
        img = bg
    elif pil_fmt == "JPEG" and img.mode != "RGB":
        img = img.convert("RGB")
    buf = io.BytesIO()
    kw = {"quality": quality, "optimize": True} if pil_fmt in ("JPEG", "WEBP") else {"optimize": True}
    img.save(buf, pil_fmt, **kw)
    return buf.getvalue()


def _finish(items: list[tuple[str, bytes]], rows: list[list], base: str, stats: list) -> dict:
    dl = save_bytes(items[0][1], items[0][0]) if len(items) == 1 else save_zip(items, base)
    return ok(stats=stats + [("Số ảnh", len(items))], tables=[{"title": "Kết quả từng ảnh", "columns": ["Ảnh", "Trước", "Sau", "Thay đổi"], "rows": rows, "total": len(rows)}], download=dl)


def _open(up: Upload) -> Image.Image:
    img = Image.open(up.path)
    img = ImageOps.exif_transpose(img)
    img.load()
    return img


def compress(ups: list[Upload], quality: int) -> dict:
    items, rows, before, after = [], [], 0, 0
    for up in ups:
        img = _open(up)
        key = EXT2FMT[up.ext]
        data = _encode(img, key, quality)
        orig = up.path.stat().st_size
        if len(data) >= orig:
            data = up.path.read_bytes()
        items.append((f"{up.stem}{FMT[key][1]}" if len(data) != orig else up.name, data))
        before += orig
        after += len(data)
        rows.append([up.name, _kb(orig), _kb(len(data)), f"{(1 - len(data) / orig) * 100:+.1f}%".replace("+", "−") if len(data) < orig else "giữ nguyên"])
    return _finish(items, rows, "anh_da_nen", [("Tổng trước", _kb(before)), ("Tổng sau", _kb(after)), ("Tiết kiệm", f"{(1 - after / before) * 100:.1f}%")])


def resize(ups: list[Upload], mode: str, width: int, height: int, percent: float, fmt: str, quality: int) -> dict:
    items, rows = [], []
    for up in ups:
        img = _open(up)
        w, h = img.size
        if mode == "percent":
            if percent <= 0:
                raise AppError("Phần trăm phải lớn hơn 0.")
            nw, nh = round(w * percent / 100), round(h * percent / 100)
        elif mode == "exact":
            if width <= 0 or height <= 0:
                raise AppError("Chế độ 'Kích thước chính xác' cần nhập cả chiều rộng và chiều cao.")
            nw, nh = width, height
        else:
            if width <= 0 and height <= 0:
                raise AppError("Hãy nhập chiều rộng hoặc chiều cao tối đa.")
            r = min(width / w if width > 0 else 1e9, height / h if height > 0 else 1e9)
            nw, nh = max(1, round(w * r)), max(1, round(h * r))
        if nw * nh > 60_000_000:
            raise AppError("Kích thước đầu ra quá lớn (tối đa 60 megapixel).")
        out = img.resize((max(nw, 1), max(nh, 1)), Image.LANCZOS)
        key = EXT2FMT[up.ext] if fmt == "keep" else fmt
        data = _encode(out, key, quality)
        items.append((f"{up.stem}_{nw}x{nh}{FMT[key][1]}", data))
        rows.append([up.name, f"{w}×{h}", f"{nw}×{nh}", _kb(len(data))])
    res = _finish(items, [[r[0], r[1], r[2], r[3]] for r in rows], "anh_da_doi_kich_thuoc", [])
    res["tables"][0]["columns"] = ["Ảnh", "Kích thước cũ", "Kích thước mới", "Dung lượng"]
    return res


def convert(ups: list[Upload], target: str, quality: int) -> dict:
    if target not in FMT:
        raise AppError("Định dạng đích phải là jpg, png hoặc webp.")
    items, rows = [], []
    for up in ups:
        img = _open(up)
        data = _encode(img, target, quality)
        items.append((f"{up.stem}{FMT[target][1]}", data))
        rows.append([up.name, up.ext.lstrip(".").upper(), FMT[target][0], _kb(len(data))])
    res = _finish(items, rows, "anh_da_chuyen_doi", [])
    res["tables"][0]["columns"] = ["Ảnh", "Từ", "Sang", "Dung lượng"]
    return res


def _reader(up: Upload) -> PdfReader:
    r = PdfReader(str(up.path))
    if r.is_encrypted:
        raise AppError(f"File '{up.name}' đang được mã hóa bằng mật khẩu – hãy gỡ mật khẩu trước.", 422)
    return r


def pdf_merge(ups: list[Upload]) -> dict:
    w, rows, total = PdfWriter(), [], 0
    for up in ups:
        r = _reader(up)
        for p in r.pages:
            w.add_page(p)
        rows.append([up.name, len(r.pages)])
        total += len(r.pages)
    buf = io.BytesIO()
    w.write(buf)
    return ok(stats=[("Số file", len(ups)), ("Tổng số trang", total)], tables=[{"title": "Thứ tự ghép", "columns": ["File", "Số trang"], "rows": rows, "total": len(rows)}], download=save_bytes(buf.getvalue(), "pdf_da_ghep.pdf"))


def parse_pages(spec: str, n: int) -> list[int]:
    pages: list[int] = []
    for part in [p.strip() for p in spec.split(",") if p.strip()]:
        m = re.fullmatch(r"(\d*)\s*-\s*(\d*)|(\d+)", part)
        if not m:
            raise AppError(f"Khoảng trang '{part}' sai cú pháp. Ví dụ đúng: 1-3, 5, 8-")
        if m.group(3):
            a = b = int(m.group(3))
        else:
            a, b = int(m.group(1) or 1), int(m.group(2) or n)
        if a < 1 or b > n or a > b:
            raise AppError(f"Khoảng trang '{part}' nằm ngoài phạm vi 1–{n} của file.")
        pages += list(range(a, b + 1))
    return pages


def pdf_split(up: Upload, spec: str, mode: str) -> dict:
    r = _reader(up)
    n = len(r.pages)

    def build(idx: list[int]) -> bytes:
        w = PdfWriter()
        for i in idx:
            w.add_page(r.pages[i - 1])
        b = io.BytesIO()
        w.write(b)
        return b.getvalue()

    if mode == "each":
        items = [(f"{up.stem}_trang_{i}.pdf", build([i])) for i in range(1, n + 1)]
        return ok(stats=[("Tổng số trang", n), ("Số file tạo ra", len(items))], download=save_zip(items, f"{up.stem}_tach"))
    if not spec.strip():
        raise AppError("Hãy nhập các trang cần tách, ví dụ: 1-3, 5, 8-")
    if mode == "ranges":
        items = []
        for part in [p.strip() for p in spec.split(",") if p.strip()]:
            idx = parse_pages(part, n)
            items.append((f"{up.stem}_{part.replace(' ', '')}.pdf", build(idx)))
        return ok(stats=[("Tổng số trang", n), ("Số file tạo ra", len(items))], download=save_zip(items, f"{up.stem}_tach"))
    idx = parse_pages(spec, n)
    return ok(stats=[("Tổng số trang", n), ("Số trang trích", len(idx))], download=save_bytes(build(idx), f"{up.stem}_trich.pdf"))
