"""Sinh file mẫu cho frontend/public/samples (chạy: python scripts/generate_samples.py)."""
import random
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "samples"
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)
prods = ["Poster A3", "Decal 10x10", "Tem UV", "Card visit", "Banner"]


def sales(q: int, n=40):
    base = datetime(2026, 3 * (q - 1) + 1, 1)
    return pd.DataFrame({
        "Ma_SP": [f"A{random.randint(1, 30):03d}" for _ in range(n)],
        "San_pham": [random.choice(prods) for _ in range(n)],
        "So_luong": [random.randint(1, 200) for _ in range(n)],
        "Don_gia": [random.choice([8500, 12000, 35000, 52000]) for _ in range(n)],
        "Ngay": [(base + timedelta(days=random.randint(0, 89))).strftime("%Y-%m-%d") for _ in range(n)],
    })


for q in (1, 2):
    df = sales(q)
    df.to_csv(OUT / f"sample_sales_q{q}.csv", index=False, encoding="utf-8-sig")
    df.to_excel(OUT / f"sample_sales_q{q}.xlsx", index=False)
with pd.ExcelWriter(OUT / "sample_sales_workbook.xlsx") as w:
    for q in (1, 2, 3):
        sales(q, 25).to_excel(w, sheet_name=f"Q{q}", index=False)

dirty = pd.DataFrame({
    "ID": [1, 2, 3, 4, 5, 5, 7, 8, 9, 10, 11, 12],
    "San_pham": ["Poster A3", "Decal 10x10", "Tem UV", "poster a3 ", "Banner", "Banner", "Card visit", "Tem UV", None, "Banner", "Poster A3", "Decal 10x10"],
    "Trang_thai": ["OK", "NG", "OK", "OK", "pass", "pass", "OK", "NG", "OK", "", "OK", "OK"],
    "So_luong": [12, 15, 14, 13, 16, 16, 9999, 11, "abc", 12, 14, 13],
    "Don_gia": [35000, 12000, 8500, 35000, 52000, 52000, 8500, 8500, 12000, None, 35000, 12000.5],
    "Ngay": ["2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08", "2026-01-09", "2026-01-09", "2026-01-11", "2026-01-12", "khong ro", "2026-01-14", "2026-01-15", "2026-01-16"],
})
dirty.to_csv(OUT / "sample_dirty.csv", index=False, encoding="utf-8-sig")

a = pd.DataFrame({"ID": [1, 2, 3, 4, 5], "Ten": ["A", "B", "C", "D", "E"], "So_luong": [10, 20, 30, 40, 50], "Trang_thai": ["OK", "OK", "NG", "OK", "OK"]})
b = pd.DataFrame({"ID": [1, 2, 3, 5, 6], "Ten": ["A", "B", "C", "E", "F"], "So_luong": [10, 25, 30, 55, 60], "Trang_thai": ["OK", "OK", "OK", "OK", "NG"]})
a.to_csv(OUT / "sample_compare_a.csv", index=False)
b.to_csv(OUT / "sample_compare_b.csv", index=False)
pd.DataFrame({"ID": [1001, 1002, 1003, 1005, 1006, 1009, 1010], "Ngay": pd.to_datetime(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-05", "2026-01-06", "2026-01-09", "2026-01-10"]).strftime("%Y-%m-%d")}).to_csv(OUT / "sample_sequence.csv", index=False)

# Log máy in UV
for m in ("M01", "M02"):
    rows, t = [], datetime(2026, 11, 3, 6, 0)
    for i in range(24):
        dur = random.randint(8, 95)
        rows.append({"machine": m, "file_name": f"job_{random.randint(100, 999)}_{random.choice(['poster', 'decal', 'banner'])}.pdf", "start_time": t.strftime("%Y-%m-%d %H:%M:%S"), "end_time": (t + timedelta(minutes=dur)).strftime("%Y-%m-%d %H:%M:%S")})
        t += timedelta(minutes=dur + random.randint(5, 60))
    pd.DataFrame(rows).to_csv(OUT / f"uv_log_{m}.csv", index=False)

# Log nhiều máy – cột khác nhau để thấy cảnh báo
pd.DataFrame({"Thời gian": ["2026-11-03 06:00:00", "2026-11-03 06:30:00", "2026-11-03 07:10:00"], "Trạng thái": ["RUN", "RUN", "STOP"], "Mã lỗi": ["", "", "E12"], "Nhiệt độ": [41.2, 42.0, 39.8]}).to_csv(OUT / "machine_log_M01.csv", index=False, encoding="utf-8-sig")
pd.DataFrame({"Thời gian": ["2026-11-03 06:05:00", "2026-11-03 06:45:00"], "Trạng thái": ["RUN", "RUN"], "Mã lỗi": ["", ""], "Tốc độ": [120, 118]}).to_csv(OUT / "machine_log_M02.csv", index=False, encoding="utf-8-sig")
pd.DataFrame({"Time": ["2026-11-03 06:00:00"] * 8, "Product": ["poster a3", "Poster  A3", "POSTER A3", "decal 10x10", "Decal 10X10", "Tem UV", "tem uv", "Banner"],
              "Status": ["ok", "Pass", "đạt", "NG", "không đạt", "1", "fail", "OK"], "Defect_Code": ["", "", "", "e12", " E-05", "e12", "", ""]}).to_csv(OUT / "qc_sample.csv", index=False, encoding="utf-8-sig")

# Ảnh & PDF
img = Image.new("RGB", (1600, 1000))
d = ImageDraw.Draw(img)
for y in range(1000):
    d.line([(0, y), (1600, y)], fill=(40 + y // 8, 20, 110 + y // 12))
for _ in range(500):
    x, y, r = random.randint(0, 1600), random.randint(0, 1000), random.randint(3, 40)
    d.ellipse([x, y, x + r, y + r], outline=(random.randint(120, 255), random.randint(60, 200), 255))
d.text((60, 60), "DataToolHub sample", fill=(255, 255, 255))
img.save(OUT / "sample_photo.png")
img.save(OUT / "sample_photo.jpg", quality=95)
pages = [Image.new("RGB", (595, 842), (255, 255, 255)) for _ in range(4)]
for i, p in enumerate(pages, 1):
    ImageDraw.Draw(p).text((240, 400), f"File A - Trang {i}", fill=(0, 0, 0))
pages[0].save(OUT / "sample_a.pdf", save_all=True, append_images=pages[1:])
pb = [Image.new("RGB", (595, 842), (245, 240, 255)) for _ in range(2)]
for i, p in enumerate(pb, 1):
    ImageDraw.Draw(p).text((240, 400), f"File B - Trang {i}", fill=(0, 0, 0))
pb[0].save(OUT / "sample_b.pdf", save_all=True, append_images=pb[1:])
print("OK", len(list(OUT.iterdir())), "file")
