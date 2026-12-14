"""Nhóm 05 – Data Quality."""
from __future__ import annotations

import re
import warnings as pywarn

import numpy as np
import pandas as pd

from app.core.exceptions import AppError
from app.utils.file_handler import Upload, fmt_n, ok, preview, read_table, require_columns, save_df, save_sheets, split_list


def _to_dt(s: pd.Series) -> pd.Series:
    """Ưu tiên ISO (YYYY-MM-DD); nếu không phải thì đọc dạng ngày/tháng/năm."""
    s = s.astype(str)
    with pywarn.catch_warnings():
        pywarn.simplefilter("ignore")
        iso = pd.to_datetime(s, errors="coerce", format="ISO8601")
        if iso.notna().mean() >= 0.5:
            return iso
        return pd.to_datetime(s, errors="coerce", dayfirst=True)


def _blank_to_na(df: pd.DataFrame) -> pd.DataFrame:
    return df.replace(r"^\s*$", np.nan, regex=True)


def profile(up: Upload, sheet: str) -> dict:
    df = read_table(up, sheet or None)
    rows = []
    for c in df.columns:
        s = _blank_to_na(df[[c]])[c]
        r = {"Cột": c, "Kiểu": str(df[c].dtype), "Có giá trị": int(s.notna().sum()), "NULL/trống": int(s.isna().sum()), "% NULL": round(s.isna().mean() * 100, 2), "Duy nhất": int(s.nunique())}
        if pd.api.types.is_numeric_dtype(df[c]):
            r.update({"Min": df[c].min(), "Max": df[c].max(), "Trung bình": round(float(df[c].mean()), 4) if s.notna().any() else None, "Trung vị": df[c].median(), "Độ lệch chuẩn": round(float(df[c].std()), 4) if s.notna().sum() > 1 else None})
        if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s) and s.notna().any():
            values = s.dropna().astype(float)
            q1, q3, p90, p95, p99 = values.quantile([.25, .75, .90, .95, .99])
            margin = 1.5 * (q3 - q1)
            r.update({"P25": q1, "P75": q3, "P90": p90, "P95": p95, "P99": p99,
                      "Ngoại lệ IQR": int(((values < q1-margin) | (values > q3+margin)).sum()),
                      "Độ lệch": values.skew(), "Độ nhọn dư": values.kurt()})
        counts = s.value_counts()
        probabilities = counts / max(1, counts.sum())
        r["Entropy (bit)"] = float(-(probabilities * np.log2(probabilities)).sum())
        top = counts.head(1)
        r["Giá trị phổ biến"] = f"{top.index[0]} ({top.iloc[0]})" if len(top) else None
        rows.append(r)
    prof = pd.DataFrame(rows)
    dups = int(df.duplicated().sum())
    sheets = {"Profile": prof, "Mau": df.head(1000)}
    tables = [preview(prof, "Thống kê theo cột", 500), preview(df, "Dữ liệu mẫu", 100)]
    nums = df.select_dtypes(include="number").iloc[:, :30]
    if nums.shape[1] > 1:
        corr = nums.corr(min_periods=2)
        pairs = pd.DataFrame([(a, b, corr.loc[a, b]) for i, a in enumerate(nums) for b in nums.columns[i+1:]],
                             columns=["Biến X", "Biến Y", "Pearson r"]).dropna()
        sheets["Pearson"] = pairs
        tables.append(preview(pairs, "Tương quan Pearson (tối đa 30 cột số đầu)", 500))
    return ok(
        stats=[("Số dòng", fmt_n(len(df))), ("Số cột", len(df.columns)), ("Dòng trùng hoàn toàn", fmt_n(dups)), ("Bộ nhớ", f"{df.memory_usage(deep=True).sum() / 1024:,.0f} KB")],
        tables=tables, download=save_sheets(sheets, f"{up.stem}_profile"),
    )


def null_check(up: Upload, sheet: str) -> dict:
    df = _blank_to_na(read_table(up, sheet or None))
    summary = pd.DataFrame({"Cột": df.columns, "Số NULL/trống": [int(df[c].isna().sum()) for c in df.columns], "% NULL": [round(df[c].isna().mean() * 100, 2) for c in df.columns]})
    bad = df[df.isna().any(axis=1)].copy()
    bad.insert(0, "Dòng (Excel)", bad.index + 2)
    total = int(df.isna().sum().sum())
    return ok(
        stats=[("Số dòng", fmt_n(len(df))), ("Tổng ô NULL/trống", fmt_n(total)), ("Dòng có NULL", fmt_n(len(bad)))],
        tables=[preview(summary[summary["Số NULL/trống"] > 0] if total else summary, "Cột có NULL", 500), preview(bad, "Các dòng có NULL")],
        warnings=[] if total else ["Không tìm thấy ô NULL hoặc trống."], download=save_sheets({"Tom_tat": summary, "Dong_co_NULL": bad}, f"{up.stem}_null_report"),
    )


def duplicate_check(up: Upload, sheet: str, keys: str, ignore_case: bool) -> dict:
    df = read_table(up, sheet or None)
    cols = split_list(keys) or list(df.columns)
    require_columns(df, cols, f"'{up.name}'")
    key = df[cols].astype(str).apply(lambda s: s.str.strip())
    if ignore_case:
        key = key.apply(lambda s: s.str.lower())
    mask = key.duplicated(keep=False)
    dup = df[mask].copy()
    dup.insert(0, "Dòng (Excel)", dup.index + 2)
    dup.insert(1, "Nhóm trùng", key[mask].groupby(list(key.columns)).ngroup().add(1))
    dup = dup.sort_values(["Nhóm trùng", "Dòng (Excel)"])
    return ok(stats=[("Khóa kiểm tra", ", ".join(cols)), ("Số dòng", fmt_n(len(df))), ("Dòng thuộc nhóm trùng", fmt_n(len(dup))), ("Số nhóm trùng", fmt_n(dup["Nhóm trùng"].nunique() if len(dup) else 0))],
              tables=[preview(dup, "Bản ghi trùng")], warnings=[] if len(dup) else ["Không có bản ghi trùng."], download=save_df(dup, f"{up.stem}_trung", "xlsx"))


def _kind_share(s: pd.Series) -> dict:
    s = s.dropna()
    s = s[s.astype(str).str.strip() != ""]
    if s.empty:
        return {"kind": "rỗng", "n": 0}
    num = pd.to_numeric(s, errors="coerce")
    dtv = _to_dt(s)
    pn, pd_ = num.notna().mean(), dtv.notna().mean()
    if pn >= 0.9:
        kind = "int" if (num.dropna() % 1 == 0).all() else "float"
    elif pd_ >= 0.9:
        kind = "date"
    else:
        kind = "text"
    return {"kind": kind, "n": len(s), "num": pn, "date": pd_}


def type_check(up: Upload, sheet: str, expected: str) -> dict:
    df = read_table(up, sheet or None)
    rows = []
    for c in df.columns:
        k = _kind_share(df[c])
        rows.append([c, k["kind"], k["n"], f"{k.get('num', 0) * 100:.1f}%", f"{k.get('date', 0) * 100:.1f}%"])
    bad_rows: list[list] = []
    for i, line in enumerate([l for l in expected.splitlines() if l.strip()], 1):
        m = re.match(r"^\s*(.+?)\s*:\s*(int|float|date|text)\s*$", line, re.I)
        if not m:
            raise AppError(f"Kiểu mong đợi dòng {i} sai cú pháp: '{line}'. Dùng dạng: Tên_cột:int | float | date | text.")
        col, typ = m[1], m[2].lower()
        require_columns(df, [col], f"'{up.name}'")
        s = df[col]
        valid_mask = s.notna() & (s.astype(str).str.strip() != "")
        if typ in ("int", "float"):
            num = pd.to_numeric(s, errors="coerce")
            bad = valid_mask & (num.isna() | ((num % 1 != 0) if typ == "int" else False))
        elif typ == "date":
            bad = valid_mask & _to_dt(s).isna()
        else:
            bad = pd.Series(False, index=df.index)
        for idx in df.index[bad][:500]:
            bad_rows.append([col, int(idx) + 2, str(s[idx]), typ])
    bad_df = pd.DataFrame(bad_rows, columns=["Cột", "Dòng (Excel)", "Giá trị sai", "Mong đợi"])
    summary = pd.DataFrame(rows, columns=["Cột", "Kiểu nhận diện", "Số ô có giá trị", "% là số", "% là ngày"])
    return ok(stats=[("Số cột", len(df.columns)), ("Ô sai định dạng", fmt_n(len(bad_df)))], tables=[preview(summary, "Kiểu dữ liệu theo cột", 500), preview(bad_df, "Ô sai định dạng (theo kiểu mong đợi)")],
              warnings=[f"Phát hiện {len(bad_df)} ô sai kiểu mong đợi."] if len(bad_df) else [], download=save_sheets({"Kieu_du_lieu": summary, "O_sai": bad_df}, f"{up.stem}_type_check"))


def compare(a: Upload, b: Upload, sheet: str, keys: str, atol: float = 1e-8, rtol_pct: float = 0.001) -> dict:
    da, db = read_table(a, sheet or None), read_table(b, sheet or None)
    ks = split_list(keys)
    if not ks:
        raise AppError("Hãy nhập cột khóa (Primary Key) để so sánh, vd: ID hoặc Ma_SP, Ngay.")
    require_columns(da, ks, "File A")
    require_columns(db, ks, "File B")
    warns = []
    for lbl, d in (("A", da), ("B", db)):
        n = int(d.duplicated(ks).sum())
        if n:
            warns.append(f"File {lbl} có {n} dòng trùng khóa – chỉ giữ dòng đầu tiên của mỗi khóa.")
    da, db = da.drop_duplicates(ks), db.drop_duplicates(ks)
    m = da.merge(db, on=ks, how="outer", suffixes=("__A", "__B"), indicator=True)
    only_a = da.merge(db[ks], on=ks, how="left", indicator=True).query("_merge == 'left_only'").drop(columns="_merge")
    only_b = db.merge(da[ks], on=ks, how="left", indicator=True).query("_merge == 'left_only'").drop(columns="_merge")
    common = [c for c in da.columns if c in db.columns and c not in ks]
    diffs = []
    both = m[m["_merge"] == "both"]
    for c in common:
        x, y = both[f"{c}__A"], both[f"{c}__B"]
        xn, yn = pd.to_numeric(x, errors="coerce"), pd.to_numeric(y, errors="coerce")
        if xn.notna().sum() == x.notna().sum() and yn.notna().sum() == y.notna().sum() and x.notna().any():
            same = np.isclose(xn.fillna(np.nan), yn.fillna(np.nan), equal_nan=True, atol=atol, rtol=rtol_pct / 100)
        else:
            same = (x.astype(str).str.strip() == y.astype(str).str.strip()) | (x.isna() & y.isna())
        for idx in both.index[~np.asarray(same)]:
            diffs.append({**{k: both.at[idx, k] for k in ks}, "Cột": c, "Giá trị A": x[idx], "Giá trị B": y[idx]})
    diff_df = pd.DataFrame(diffs, columns=ks + ["Cột", "Giá trị A", "Giá trị B"])
    differences = diff_df["Cột"].value_counts().rename_axis("Tên cột").reset_index(name="Số ô khác")
    diff_df["B − A (số)"] = pd.to_numeric(diff_df["Giá trị B"], errors="coerce").astype(float) - pd.to_numeric(diff_df["Giá trị A"], errors="coerce").astype(float)
    for lbl, d in (("A", da), ("B", db)):
        extra = [c for c in d.columns if c not in (db.columns if lbl == "A" else da.columns)]
        if extra:
            warns.append(f"Cột chỉ có ở File {lbl}: {', '.join(extra)} (không so sánh).")
    return ok(
        stats=[("Dòng File A", fmt_n(len(da))), ("Dòng File B", fmt_n(len(db))), ("Chỉ có ở A", fmt_n(len(only_a))), ("Chỉ có ở B", fmt_n(len(only_b))), ("Ô khác giá trị", fmt_n(len(diff_df))), ("Khóa", ", ".join(ks))],
        tables=[preview(diff_df, "Khác giá trị (cùng khóa)"), preview(only_a, "Chỉ có ở File A"), preview(only_b, "Chỉ có ở File B"), preview(differences, "Khác biệt theo cột")], warnings=warns,
        download=save_sheets({"Khac_gia_tri": diff_df, "Chi_co_o_A": only_a, "Chi_co_o_B": only_b, "Theo_cot": differences}, "so_sanh_du_lieu"),
    )


def missing_records(up: Upload, sheet: str, column: str, step: str) -> dict:
    df = read_table(up, sheet or None)
    require_columns(df, [column], f"'{up.name}'")
    s = df[column].dropna()
    num = pd.to_numeric(s, errors="coerce")
    if num.notna().mean() >= 0.95:
        vals = sorted(set(num.dropna().astype(int)))
        stp = max(int(float(step or 1)), 1)
        full = range(vals[0], vals[-1] + 1, stp)
        have = set(vals)
        miss = [v for v in full if v not in have]
        total, kind = len(list(full)), "số"
    else:
        dts = _to_dt(s)
        if dts.notna().mean() < 0.95:
            raise AppError(f"Cột '{column}' không phải dãy số hoặc ngày giờ liên tục nên không thể tìm bản ghi thiếu.")
        freq = {"1": "D", "H": "h", "M": "min"}.get(step.strip().upper() if step else "1", step or "D")
        dts = dts.dropna().dt.normalize() if freq == "D" else dts.dropna()
        full = pd.date_range(dts.min(), dts.max(), freq=freq)
        miss = [str(x) for x in full.difference(pd.DatetimeIndex(dts.unique()))]
        total, kind = len(full), "thời gian"
    mdf = pd.DataFrame({column: miss})
    return ok(stats=[("Kiểu khóa", kind), ("Số bản ghi mong đợi", fmt_n(total)), ("Số bản ghi thiếu", fmt_n(len(miss))), ("Độ phủ", f"{(1 - len(miss) / total) * 100:.2f}%" if total else "—")],
              tables=[preview(mdf, "Giá trị bị thiếu", 500)], warnings=[] if miss else ["Dãy dữ liệu đầy đủ, không có bản ghi thiếu."], download=save_df(mdf, f"{up.stem}_thieu", "xlsx"))


def outliers(up: Upload, sheet: str, columns: str, method: str, threshold: float) -> dict:
    df = read_table(up, sheet or None)
    cols = split_list(columns)
    if cols:
        require_columns(df, cols, f"'{up.name}'")
        for c in cols:
            if pd.to_numeric(df[c], errors="coerce").notna().sum() == 0:
                raise AppError(f"Cột '{c}' không phải kiểu số nên không thể tìm giá trị bất thường.")
    else:
        cols = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
        if not cols:
            raise AppError("Không có cột số nào trong file để phân tích.")
    rows, bounds = [], []
    for c in cols:
        s = pd.to_numeric(df[c], errors="coerce")
        if method == "zscore":
            mu, sd = s.mean(), s.std()
            lo, hi = mu - threshold * sd, mu + threshold * sd
        else:
            q1, q3 = s.quantile(0.25), s.quantile(0.75)
            iqr = q3 - q1
            lo, hi = q1 - threshold * iqr, q3 + threshold * iqr
        bad = s[(s < lo) | (s > hi)]
        bounds.append([c, round(float(lo), 4), round(float(hi), 4), len(bad)])
        rows += [[c, int(i) + 2, float(v), "thấp" if v < lo else "cao"] for i, v in bad.items()]
    odf = pd.DataFrame(rows, columns=["Cột", "Dòng (Excel)", "Giá trị", "Hướng"])
    bdf = pd.DataFrame(bounds, columns=["Cột", "Ngưỡng dưới", "Ngưỡng trên", "Số bất thường"])
    return ok(stats=[("Phương pháp", "IQR" if method != "zscore" else "Z-score"), ("Ngưỡng", threshold), ("Giá trị bất thường", fmt_n(len(odf)))], tables=[preview(bdf, "Ngưỡng theo cột", 200), preview(odf, "Giá trị bất thường", 500)],
              download=save_sheets({"Nguong": bdf, "Bat_thuong": odf}, f"{up.stem}_outliers"))
