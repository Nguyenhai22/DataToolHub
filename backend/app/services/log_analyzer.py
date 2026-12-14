"""Nhóm 06 – Production Data: UV Log Analyzer, Machine Log Merger, QC Data Cleaner."""
from __future__ import annotations

import re
import warnings as pywarn

import pandas as pd

from app.core.exceptions import AppError
from app.utils.file_handler import Upload, fmt_n, norm_key, ok, preview, read_table, save_df, save_sheets, split_list, strip_accents

ALIASES = {
    "machine": ["machine", "machine_name", "may", "ten_may", "may_in", "printer", "printer_name", "device"],
    "start": ["start_time", "start", "begin", "begin_time", "bat_dau", "gio_bat_dau", "thoi_gian_bat_dau", "print_start"],
    "end": ["end_time", "end", "finish", "finish_time", "ket_thuc", "gio_ket_thuc", "thoi_gian_ket_thuc", "print_end"],
    "file": ["file_name", "filename", "file", "job", "job_name", "ten_file", "document"],
    "duration": ["duration", "print_time", "thoi_gian_in", "elapsed", "time_print"],
}


def _find(df: pd.DataFrame, requested: str, role: str, required: bool = True):
    if requested:
        if requested in df.columns:
            return requested
        raise AppError(f"Cột '{requested}' ({role}) không tồn tại. Các cột hiện có: {', '.join(map(str, df.columns))}", 422)
    nk = {norm_key(c): c for c in df.columns}
    for a in ALIASES[role]:
        if a in nk:
            return nk[a]
    if required:
        raise AppError(f"Không tự nhận diện được cột '{role}'. Hãy nhập tên cột thủ công. Các cột hiện có: {', '.join(map(str, df.columns))}", 422)
    return None


def _dt(s: pd.Series) -> pd.Series:
    with pywarn.catch_warnings():
        pywarn.simplefilter("ignore")
        return pd.to_datetime(s.astype(str), errors="coerce", dayfirst=False)


def _minutes(s: pd.Series) -> pd.Series:
    num = pd.to_numeric(s, errors="coerce")
    if num.notna().mean() > 0.9:
        return num
    return pd.to_timedelta(s.astype(str), errors="coerce").dt.total_seconds() / 60


def uv_log(ups: list[Upload], sheet: str, machine_col: str, start_col: str, end_col: str, file_col: str, duration_col: str) -> dict:
    parts, warns = [], []
    for up in ups:
        df = read_table(up, sheet or None)
        mc = _find(df, machine_col, "machine", required=False)
        sc = _find(df, start_col, "start", required=not (duration_col or _find(df, "", "duration", required=False)))
        ec = _find(df, end_col, "end", required=False) if sc else None
        fc = _find(df, file_col, "file", required=False)
        dc = _find(df, duration_col, "duration", required=False) if (duration_col or not (sc and ec)) else None
        out = pd.DataFrame({"Máy": df[mc].astype(str).str.strip() if mc else up.stem}, index=df.index)
        out["File in"] = df[fc].astype(str) if fc else ""
        if sc:
            out["Bắt đầu"] = _dt(df[sc])
        if sc and ec:
            out["Kết thúc"] = _dt(df[ec])
            out["Phút"] = (out["Kết thúc"] - out["Bắt đầu"]).dt.total_seconds() / 60
        elif dc:
            out["Phút"] = _minutes(df[dc])
        else:
            raise AppError(f"File '{up.name}': cần cột thời gian kết thúc hoặc cột thời lượng.", 422)
        bad = out["Phút"].isna() | (out["Phút"] < 0)
        if bad.any():
            warns.append(f"'{up.name}': bỏ {int(bad.sum())} dòng có thời gian không hợp lệ (trống hoặc kết thúc < bắt đầu) – ví dụ dòng Excel {int(out.index[bad][0]) + 2}.")
        parts.append(out[~bad])
    data = pd.concat(parts, ignore_index=True)
    if data.empty:
        raise AppError("Không còn dòng hợp lệ nào để phân tích.", 422)
    data["Ngày"] = data["Bắt đầu"].dt.date.astype(str) if "Bắt đầu" in data else "—"
    agg = {"Số lệnh in": ("Phút", "count"), "Tổng phút": ("Phút", "sum"), "TB phút": ("Phút", "mean"), "Min phút": ("Phút", "min"), "Max phút": ("Phút", "max")}
    by_day = data.groupby(["Máy", "Ngày"]).agg(**agg).round(2).reset_index()
    by_machine = data.groupby("Máy").agg(**agg).round(2).reset_index()
    by_machine["Tổng giờ"] = (by_machine["Tổng phút"] / 60).round(2)
    sheets = {"Theo_may": by_machine, "Theo_may_ngay": by_day}
    tables = [preview(by_machine, "Tổng hợp theo máy", 200), preview(by_day, "Theo máy / ngày", 500)]
    if "Bắt đầu" in data:
        runs = data.dropna(subset=["Bắt đầu"]).sort_values(["Máy", "Bắt đầu"]).copy()
        if "Kết thúc" not in runs:
            runs["Kết thúc"] = runs["Bắt đầu"] + pd.to_timedelta(runs["Phút"], unit="m")
        else:
            runs["Kết thúc"] = runs["Kết thúc"].fillna(runs["Bắt đầu"] + pd.to_timedelta(runs["Phút"], unit="m"))
        last_end = runs.groupby("Máy")["Kết thúc"].cummax().groupby(runs["Máy"]).shift()
        runs["Khoảng cách (phút)"] = ((runs["Bắt đầu"] - last_end).dt.total_seconds() / 60).round(2)
        runs["Giờ bắt đầu"] = runs["Bắt đầu"].dt.hour
        runs = runs[["Máy", "Bắt đầu", "Kết thúc", "Phút", "Khoảng cách (phút)", "Giờ bắt đầu", "File in"]]
        tables.append(preview(runs, "Lịch chạy UV", 500))
        sheets["Lich_chay"] = runs
    if data["File in"].str.strip().ne("").any():
        by_file = data.groupby(["Máy", "File in"]).agg(**agg).round(2).reset_index().sort_values("Tổng phút", ascending=False)
        sheets["Theo_file_in"] = by_file
        tables.append(preview(by_file, "Theo file in (top theo thời gian)", 200))
    return ok(stats=[("Số máy", data["Máy"].nunique()), ("Số lệnh in", fmt_n(len(data))), ("Tổng giờ in", f"{data['Phút'].sum() / 60:,.2f}"), ("TB phút / lệnh", f"{data['Phút'].mean():,.2f}")], tables=tables, warnings=warns, download=save_sheets(sheets, "uv_log_phan_tich"))


def merge_logs(ups: list[Upload], sheet: str, time_col: str, fmt: str) -> dict:
    frames, warns, base = [], [], None
    for up in ups:
        df = read_table(up, sheet or None)
        df.columns = [norm_key(c) or f"cot_{i}" for i, c in enumerate(df.columns)]
        df.insert(0, "source_machine", up.stem)
        if base is None:
            base = set(df.columns)
        elif set(df.columns) != base:
            miss, extra = sorted(base - set(df.columns)), sorted(set(df.columns) - base)
            warns.append(f"'{up.name}' khác chuẩn cột file đầu – thiếu: {', '.join(miss) or '—'}; thừa: {', '.join(extra) or '—'}.")
        frames.append(df)
    out = pd.concat(frames, ignore_index=True, sort=False)
    if time_col:
        tc = norm_key(time_col)
        if tc not in out.columns:
            raise AppError(f"Cột thời gian '{time_col}' không tồn tại sau khi chuẩn hóa tên cột. Các cột: {', '.join(out.columns)}", 422)
        out[tc] = _dt(out[tc])
        bad = int(out[tc].isna().sum())
        if bad:
            warns.append(f"{bad} dòng có '{tc}' không đọc được thành ngày giờ.")
        out = out.sort_values(tc, kind="stable").reset_index(drop=True)
    stats = [("Số máy/file", len(ups)), ("Tổng dòng", fmt_n(len(out))), ("Số cột chuẩn hóa", len(out.columns))]
    return ok(stats=stats, tables=[preview(out)], warnings=warns, download=save_df(out, "log_da_gop", fmt))


OK_SET = {"ok", "pass", "passed", "good", "dat", "p", "1", "true", "tot", "okay"}
NG_SET = {"ng", "fail", "failed", "bad", "khong dat", "ko dat", "k dat", "f", "0", "false", "loi", "reject"}


def _squash(x) -> str:
    return re.sub(r"\s+", " ", str(x)).strip()


def qc_clean(up: Upload, sheet: str, status_col: str, product_col: str, code_col: str, mapping: str, fmt: str) -> dict:
    df = read_table(up, sheet or None)
    rules: dict[str, str] = {}
    for i, line in enumerate([l for l in mapping.splitlines() if l.strip()], 1):
        if "=>" not in line:
            raise AppError(f"Quy tắc dòng {i} sai cú pháp: '{line}'. Dùng dạng: tên cũ => tên chuẩn.")
        a, b = line.split("=>", 1)
        rules[strip_accents(_squash(a)).lower()] = _squash(b)
    changes: list[list] = []
    warns: list[str] = []

    def apply(col: str, fn):
        if col not in df.columns:
            raise AppError(f"Cột '{col}' không tồn tại. Các cột hiện có: {', '.join(map(str, df.columns))}", 422)
        old = df[col].copy()
        df[col] = old.map(lambda x: x if pd.isna(x) else fn(x))
        diff = df.loc[old.astype(str) != df[col].astype(str), col]
        for (o, n), cnt in pd.DataFrame({"o": old[diff.index].astype(str), "n": diff.astype(str)}).value_counts().items():
            changes.append([col, o, n, int(cnt)])

    if product_col:
        apply(product_col, lambda x: rules.get(strip_accents(_squash(x)).lower(), _squash(x)))
    if code_col:
        apply(code_col, lambda x: rules.get(strip_accents(_squash(x)).lower(), _squash(x).upper()))
    if status_col:
        def norm_status(x):
            k = strip_accents(_squash(x)).lower()
            return "OK" if k in OK_SET else "NG" if k in NG_SET else rules.get(k, _squash(x))
        apply(status_col, norm_status)
        unknown = df[status_col].dropna().astype(str)
        unknown = unknown[~unknown.isin(["OK", "NG"])]
        if len(unknown):
            warns.append(f"{len(unknown)} ô trạng thái không nhận diện được OK/NG (vd: '{unknown.iloc[0]}'). Thêm quy tắc dạng 'giá trị => OK' để xử lý.")
    if not (product_col or code_col or status_col):
        raise AppError("Hãy nhập ít nhất một cột cần chuẩn hóa (sản phẩm, mã lỗi hoặc trạng thái).")
    ch = pd.DataFrame(changes, columns=["Cột", "Giá trị cũ", "Giá trị mới", "Số ô đổi"]).sort_values("Số ô đổi", ascending=False) if changes else pd.DataFrame(columns=["Cột", "Giá trị cũ", "Giá trị mới", "Số ô đổi"])
    return ok(stats=[("Số dòng", fmt_n(len(df))), ("Số kiểu thay đổi", len(ch)), ("Tổng ô đã đổi", fmt_n(int(ch["Số ô đổi"].sum()) if len(ch) else 0))], tables=[preview(ch, "Nhật ký thay đổi", 300), preview(df, "Dữ liệu sau chuẩn hóa")], warnings=warns, download=save_df(df, f"{up.stem}_da_chuan_hoa", fmt))
