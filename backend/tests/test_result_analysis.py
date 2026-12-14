from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def post(route, contents, **fields):
    name = "files" if route.endswith("uv-log") else "file"
    response = client.post("/api/" + route, files={name: ("test.csv", contents.encode(), "text/csv")}, data=fields)
    assert response.status_code == 200, response.text
    result = response.json()
    assert client.get(result["download"]["url"]).status_code == 200
    return result["tables"]


def test_profile_outliers_and_pairs():
    tables = post("quality/profiler", "a,b,c\n1,2,0\n2,4,0\n3,6,0\n4,8,0\n99,198,0")
    prof = dict(zip(tables[0]["columns"], tables[0]["rows"][0]))
    assert prof["Ngoại lệ IQR"] == 1
    assert tables[-1]["rows"] == [["a", "b", 1]]


def test_filters_and_dedupe():
    data = "id,x,y\n1,1,\n1,3,yes\n2,4,ok\n3,2,ok"
    rows = post("excel/remove-duplicates", data, subset="id", keep="complete")
    assert rows[0]["rows"][0][1] == 3
    for rule in ("top 2", "percentile >= 60", "between 3|4"):
        rows = post("excel/filter", data, conditions="x " + rule)
        assert [r[1] for r in rows[0]["rows"]] == [3, 4]
        assert rows[1]["total"] == 4


def test_uv_gap_with_nested_jobs():
    data = "start,end\n2026-01-01 08:00,2026-01-01 09:00\n2026-01-01 08:10,2026-01-01 08:15\n2026-01-01 09:10,2026-01-01 09:20"
    tables = post("production/uv-log", data, start_col="start", end_col="end")
    assert [row[4] for row in tables[2]["rows"]] == [None, -50, 10]


def test_comparison_tolerance():
    for tolerance, expected in ((0, 1), (0.5, 0)):
        response = client.post("/api/quality/compare", files={
            "file": ("a.csv", b"id,value\n1,100", "text/csv"),
            "file_b": ("b.csv", b"id,value\n1,100.25", "text/csv"),
        }, data={"keys": "id", "atol": tolerance, "rtol_pct": 0})
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["tables"][0]["total"] == expected
        assert client.get(result["download"]["url"]).status_code == 200
