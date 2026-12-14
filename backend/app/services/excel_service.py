"""Nhóm 01 – Excel & CSV: ghép, chuyển đổi, trích cột, lọc, xóa trùng, đổi tên hàng loạt."""
from __future__ import annotations

import datetime as dt
import re
from pathlib import Path

import pandas as pd

from app.core.exceptions import AppError
from app.utils.file_handler import (
    EXCEL_EXT, Upload, fmt_n, ok, preview, read_table, require_columns, save_df, save_zip,
    split_list, sheet_names,
)


def merge_tables(ups: list[Upload], sheet: str, add_source: bool, fmt: str, base: str) -> dict:
    frames, warns, per_file = [], [], []
    for up in ups:
        df = read_table(up, sheet or None)
        per_file.append([up.name, len(df), len(df.columns)])
        frames.append((up, df))
    first_cols = list(frames[0][1].columns)
    for up, df in frames[1:]:
        miss = [c for c in first_cols if c not in df.columns]
        extra = [c for c in df.columns if c not in first_cols]
        if miss or extra:
            warns.append(f"'{up.name}' khác cấu trúc file đầu tiên – thiếu cột: {', '.join(miss) or '—'}; cột thừa: {', '.join(extra) or '—'}.")
    parts = []
    for up, df in frames:
        d = df.copy()
        if add_source:
            d.insert(0, "_nguon_file", up.name)
        parts.append(d)
    out = pd.concat(parts, ignore_index=True, sort=False)
    before = sum(r[1] for r in per_file)
    return ok(
        stats=[("Số file", len(ups)), ("Tổng dòng trước", fmt_n(before)), ("Tổng dòng sau", fmt_n(len(out))), ("Số cột", len(out.columns))],
        tables=[{"title": "Chi tiết từng file", "columns": ["File", "Số dòng", "Số cột"], "rows": per_file, "total": len(per_file)}, preview(out, "Xem trước kết quả")],
        warnings=warns, download=save_df(out, base, fmt),
    )


def convert(up: Upload, sheet: str, target: str) -> dict:
    df = read_table(up, sheet or None)
    dl = save_df(df, up.stem, target)
    return ok(stats=[("Số dòng", fmt_n(len(df))), ("Số cột", len(df.columns)), ("Định dạng xuất", target.upper())], tables=[preview(df, "Xem trước")], download=dl)


def extract_columns(up: Upload, sheet: str, cols: str, fmt: str, rename: str) -> dict:
    df = read_table(up, sheet or None)
    wanted = split_list(cols)
    if not wanted:
        raise AppError("Hãy nhập ít nhất một tên cột cần trích xuất.")
    require_columns(df, wanted, f"'{up.name}'")
    out = df[wanted].copy()
    names = split_list(rename)
    if names:
        if len(names) != len(wanted):
            raise AppError(f"Số tên mới ({len(names)}) phải bằng số cột trích xuất ({len(wanted)}).")
        out.columns = names
    return ok(stats=[("Dòng", fmt_n(len(out))), ("Cột trước", len(df.columns)), ("Cột sau", len(out.columns))], tables=[preview(out)], download=save_df(out, f"{up.stem}_cot", fmt))


def remove_duplicates(up: Upload, sheet: str, subset: str, keep: str, ignore_case: bool, fmt: str) -> dict:
    df = read_table(up, sheet or None)
    cols = split_list(subset) or list(df.columns)
    require_columns(df, cols, f"'{up.name}'")
    key = df[cols].astype(str).apply(lambda s: s.str.strip())
    if ignore_case:
        key = key.apply(lambda s: s.str.lower())
    if keep == "complete":
        priority = df.replace(r"^\s*$", pd.NA, regex=True).notna().sum(axis=1).sort_values(ascending=False, kind="stable")
        dup = key.loc[priority.index].duplicated().reindex(df.index)
    elif keep in ("first", "last", "none"):
        dup = key.duplicated(keep=False if keep == "none" else keep)
    else:
        raise AppError("Cách giữ dòng trùng không hợp lệ.")
    out, removed = df[~dup], df[dup]
    return ok(
        stats=[("Dòng trước", fmt_n(len(df))), ("Dòng sau", fmt_n(len(out))), ("Đã xóa", fmt_n(len(removed))), ("Khóa so sánh", ", ".join(cols))],
        tables=[preview(out, "Dữ liệu sau khi xóa trùng"), preview(removed, "Các dòng đã bị xóa"), preview(df, "Trước khi xóa trùng")],
        download=save_df(out, f"{up.stem}_khong_trung", fmt),
    )


_COND = re.compile(r"^\s*(?P<col>.+?)\s+(?P<op>==|!=|>=|<=|>|<|(?:top|bottom|between)\b|percentile >=|percentile <=|not contains|contains|startswith|endswith|not in|in|is not null|is null|not null)\s*(?P<val>.*?)\s*$", re.I)


def _num(x):
    try:
        return float(str(x).replace(",", "."))
    except ValueError:
        return None


def _mask(df: pd.DataFrame, line_no: int, line: str) -> pd.Series:
    m = _COND.match(line)
    if not m:
        raise AppError(f"Điều kiện dòng {line_no} sai cú pháp: '{line}'. Dùng dạng: Cột toán_tử giá_trị (vd: Status == OK).")
    col, op, val = m["col"].strip(), m["op"].lower(), m["val"].strip().strip("'\"")
    if col not in df.columns:
        raise AppError(f"Điều kiện dòng {line_no}: cột '{col}' không tồn tại. Các cột hiện có: {', '.join(map(str, df.columns))}")
    s = df[col]
    txt = s.astype(str).str.strip()
    if op in ("top", "bottom", "between", "percentile >=", "percentile <="):
        numbers = pd.to_numeric(s, errors="coerce")
        if numbers.notna().sum() == 0:
            raise AppError(f"Điều kiện dòng {line_no} cần cột số.")
        try:
            if op == "between":
                lo, hi = map(float, val.split("|"))
                if not lo <= hi:
                    raise ValueError
                return numbers.between(lo, hi)
            if op in ("top", "bottom"):
                count = int(val)
                if count <= 0:
                    raise ValueError
                return numbers.rank(method="first", ascending=op == "bottom") <= count
            p = float(val) / 100
            if not 0 <= p <= 1:
                raise ValueError
            cutoff = numbers.quantile(p)
            return numbers >= cutoff if op.endswith(">=") else numbers <= cutoff
        except ValueError as exc:
            raise AppError(f"Giá trị không hợp lệ ở điều kiện dòng {line_no}.") from exc
    if op == "is null":
        return s.isna() | (txt == "")
    if op in ("not null", "is not null"):
        return s.notna() & (txt != "")
    if op in ("contains", "not contains"):
        r = txt.str.contains(val, case=False, regex=False, na=False)
        return ~r if op.startswith("not") else r
    if op in ("startswith", "endswith"):
        return txt.str.lower().str.startswith(val.lower()) if op == "startswith" else txt.str.lower().str.endswith(val.lower())
    if op in ("in", "not in"):
        vals = [v.strip().lower() for v in re.split(r"[|,]", val) if v.strip()]
        r = txt.str.lower().isin(vals)
        return ~r if op == "not in" else r
    if op in ("==", "!="):
        nv = _num(val)
        sn = pd.to_numeric(s, errors="coerce")
        r = (sn == nv) if (nv is not None and sn.notna().any()) else (txt.str.lower() == val.lower())
        return ~r if op == "!=" else r
    nv = _num(val)
    if nv is not None:
        sn = pd.to_numeric(s, errors="coerce")
    else:
        try:
            nv = pd.to_datetime(val)
        except Exception as e:  # noqa: BLE001
            raise AppError(f"Điều kiện dòng {line_no}: giá trị '{val}' không phải số hoặc ngày để so sánh '{op}'.") from e
        sn = pd.to_datetime(s, errors="coerce")
    return {">": sn > nv, "<": sn < nv, ">=": sn >= nv, "<=": sn <= nv}[op]


def filter_data(up: Upload, sheet: str, conditions: str, logic: str, fmt: str) -> dict:
    df = read_table(up, sheet or None)
    lines = [(i + 1, l) for i, l in enumerate(conditions.splitlines()) if l.strip()]
    if not lines:
        raise AppError("Hãy nhập ít nhất một điều kiện lọc.")
    masks = [_mask(df, i, l) for i, l in lines]
    mask = masks[0]
    for m in masks[1:]:
        mask = (mask | m) if logic == "or" else (mask & m)
    out = df[mask.fillna(False)]
    return ok(stats=[("Dòng trước", fmt_n(len(df))), ("Dòng sau", fmt_n(len(out))), ("Điều kiện", f"{len(lines)} ({logic.upper()})")], tables=[preview(out, "Sau khi lọc"), preview(df, "Trước khi lọc")], download=save_df(out, f"{up.stem}_loc", fmt))


def merge_sheets(up: Upload, sheets: str, add_col: bool, fmt: str) -> dict:
    if up.ext not in EXCEL_EXT:
        raise AppError("Tool này chỉ dùng cho file Excel (.xlsx, .xls).")
    avail = sheet_names(up)
    want = split_list(sheets) or avail
    for s in want:
        if s not in avail:
            raise AppError(f"Sheet '{s}' không tồn tại. Sheet hiện có: {', '.join(avail)}")
    frames, warns, rows = [], [], []
    base_cols = None
    for s in want:
        df = read_table(up, s)
        rows.append([s, len(df), len(df.columns)])
        if base_cols is None:
            base_cols = list(df.columns)
        elif list(df.columns) != base_cols:
            warns.append(f"Sheet '{s}' có tiêu đề khác sheet '{want[0]}' – các cột sẽ được ghép theo tên cột.")
        if add_col:
            df.insert(0, "_nguon_sheet", s)
        frames.append(df)
    out = pd.concat(frames, ignore_index=True, sort=False)
    return ok(stats=[("Số sheet", len(want)), ("Tổng dòng", fmt_n(len(out)))], tables=[{"title": "Chi tiết từng sheet", "columns": ["Sheet", "Số dòng", "Số cột"], "rows": rows, "total": len(rows)}, preview(out)], warnings=warns, download=save_df(out, f"{up.stem}_gop_sheet", fmt))


def bulk_rename(ups: list[Upload], pattern: str, find: str, replace: str, case: str, start: int) -> dict:
    today = dt.date.today().strftime("%Y%m%d")
    rows, entries, used = [], [], set()
    for i, up in enumerate(ups):
        stem = up.stem
        if find:
            stem = stem.replace(find, replace)
        n = re.sub(r"\{n(?::(\d+))?\}", lambda m: str(start + i).zfill(int(m.group(1) or 1)), pattern or "{name}")
        new = n.replace("{name}", stem).replace("{date}", today).replace("{ext}", up.ext.lstrip("."))
        new = re.sub(r'[\\/:*?"<>|]+', "_", new).strip() or f"file_{i + 1}"
        new = new.lower() if case == "lower" else new.upper() if case == "upper" else new
        full, k = f"{new}{up.ext}", 1
        while full.lower() in used:
            k += 1
            full = f"{new}_{k}{up.ext}"
        used.add(full.lower())
        rows.append([up.name, full])
        entries.append((full, up.path))
    return ok(stats=[("Số file", len(ups))], tables=[{"title": "Tên cũ → tên mới", "columns": ["Tên cũ", "Tên mới"], "rows": rows, "total": len(rows)}], download=save_zip(entries, "file_da_doi_ten"), warnings=["File gốc của bạn không bị thay đổi – kết quả là bản sao đã đổi tên trong file ZIP."])
