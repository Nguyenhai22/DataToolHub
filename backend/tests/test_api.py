import io

import pandas as pd
from fastapi.testclient import TestClient

from app.core import cleanup_task
from app.core.config import OUTPUT_DIR, UPLOAD_DIR
from app.main import app

c = TestClient(app)


def csv(text, name="a.csv"):
    return (name, text.encode(), "text/csv")


def test_health():
    assert c.get("/api/health").json()["status"] == "ok"


def test_merge_and_download_cleanup():
    r = c.post("/api/excel/merge", files=[("files", csv("a,b\n1,2\n3,4")), ("files", csv("a,b\n5,6", "b.csv"))])
    assert r.status_code == 200, r.text
    j = r.json()
    assert dict(j["stats"])["Tổng dòng sau"] == "3"
    d = c.get(j["download"]["url"])
    assert d.status_code == 200
    df = pd.read_excel(io.BytesIO(d.content))
    assert len(df) == 3
    assert c.get(j["download"]["url"]).status_code == 404  # đã tự xóa
    assert not list(UPLOAD_DIR.glob("*"))


def test_filter_error_detail():
    r = c.post("/api/excel/filter", files={"file": csv("Name,Qty\nx,1\ny,20")}, data={"conditions": "Product_Name == x"})
    assert r.status_code == 400 and "Product_Name" in r.json()["error"]["message"] and "dòng 1" in r.json()["error"]["message"]
    r = c.post("/api/excel/filter", files={"file": csv("Name,Qty\nx,1\ny,20")}, data={"conditions": "Qty > 5"})
    assert dict(r.json()["stats"])["Dòng sau"] == "1"


def test_bad_csv_line():
    r = c.post("/api/quality/profiler", files={"file": csv("a,b,c\n1,2,3\n1,2,3,4,5\n")})
    assert r.status_code in (200, 422)


def test_executable_rejected():
    r = c.post("/api/excel/convert", files={"file": ("x.csv", b"MZ\x90\x00\x03\x00", "text/csv")})
    assert r.status_code == 415


def test_wrong_extension():
    r = c.post("/api/excel/convert", files={"file": ("x.exe", b"hello", "application/octet-stream")})
    assert r.status_code == 415


def test_uv_log():
    data = "machine,file_name,start_time,end_time\nM1,a.pdf,2026-11-01 08:00:00,2026-11-01 09:30:00\nM1,b.pdf,2026-11-01 10:00:00,2026-11-01 10:30:00\nM2,c.pdf,2026-11-01 23:00:00,2026-11-02 01:00:00\n"
    r = c.post("/api/production/uv-log", files={"files": csv(data)})
    assert r.status_code == 200, r.text
    assert dict(r.json()["stats"])["Số máy"] == "2"


def test_quality_tools():
    f = csv("id,v,d\n1,10,2026-01-01\n2,11,2026-01-02\n4,9999,2026-01-04\n4,,2026-01-04\n")
    for ep in ("profiler", "null-check", "duplicate-check", "type-check"):
        assert c.post(f"/api/quality/{ep}", files={"file": f}).status_code == 200, ep
    assert c.post("/api/quality/outliers", files={"file": f}, data={"columns": "v"}).status_code == 200
    r = c.post("/api/quality/missing-records", files={"file": f}, data={"column": "id"})
    assert dict(r.json()["stats"])["Số bản ghi thiếu"] == "1"
    r = c.post("/api/quality/compare", files={"file": f, "file_b": csv("id,v,d\n1,10,2026-01-01\n2,12,2026-01-02\n")}, data={"keys": "id"})
    assert r.status_code == 200 and dict(r.json()["stats"])["Ô khác giá trị"] == "1"


def test_pdf_and_image():
    from PIL import Image
    from pypdf import PdfWriter
    buf = io.BytesIO(); Image.new("RGB", (400, 300), "red").save(buf, "PNG")
    r = c.post("/api/files/image-resize", files={"files": ("a.png", buf.getvalue(), "image/png")}, data={"mode": "fit", "width": "100"})
    assert r.status_code == 200, r.text
    r = c.post("/api/files/image-compress", files={"files": ("a.png", buf.getvalue(), "image/png")})
    assert r.status_code == 200, r.text
    w = PdfWriter()
    for _ in range(3):
        w.add_blank_page(100, 100)
    b = io.BytesIO(); w.write(b)
    pdf = ("a.pdf", b.getvalue(), "application/pdf")
    assert c.post("/api/files/pdf-split", files={"file": pdf}, data={"pages": "1-2", "mode": "extract"}).status_code == 200
    assert c.post("/api/files/pdf-split", files={"file": pdf}, data={"pages": "9", "mode": "extract"}).status_code == 400
    assert c.post("/api/files/pdf-merge", files=[("files", pdf), ("files", pdf)]).status_code == 200


def test_python_format():
    assert c.post("/api/dev/python-format", json={"code": "x=1", "line_length": 88}).json()["text"] == "x = 1\n"


def test_purge_ttl():
    p = OUTPUT_DIR / ("a" * 32 + "__x.txt"); p.write_text("x")
    assert cleanup_task.purge(0) >= 1 and not p.exists()
