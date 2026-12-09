import pymysql
import pytest
from fastapi.testclient import TestClient

from app.api.routers import mysql
from app.main import app


@pytest.mark.parametrize("unsupported", [
    (),
    ("SET SESSION MAX_EXECUTION_TIME",),
    ("SET SESSION MAX_EXECUTION_TIME", "SET SESSION max_statement_time"),
])
def test_mysql_login_query_schema_logout(monkeypatch, unsupported):
    executed = []

    class Cursor:
        connection = None
        description = [("code",), ("qty",)]

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            pass

        def execute(self, statement, params=None):
            executed.append((statement, params))
            if any(statement.startswith(prefix) for prefix in unsupported):
                raise pymysql.OperationalError(1193, "Unknown system variable")

        def fetchone(self):
            return (1,)

        def fetchall(self):
            return [("factory", "orders", "code", "varchar")]

        def __iter__(self):
            return iter([("0002", 17), ("0003", 18)])

    class Connection:
        open = True

        def cursor(self, *_args):
            return Cursor()

        def close(self):
            self.open = False

    def connect(**kwargs):
        assert kwargs["database"] == "factory"
        assert kwargs["password"] == "test-only"
        assert not kwargs["local_infile"]
        assert kwargs["read_timeout"] == 5
        return Connection()

    monkeypatch.setattr(mysql.pymysql, "connect", connect)
    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 40000))
    endpoint = "/api/database/mysql"
    assert client.get(endpoint + "/schema").status_code == 401
    credentials = {"host":"127.0.0.1", "database":"factory", "username":"reader", "password":"test-only"}
    login = client.post(endpoint + "/login", json=credentials)
    assert login.status_code == 200
    assert "test-only" not in login.text
    headers = {"X-DataToolHub-Session": login.json()["token"]}
    assert client.get(endpoint + "/schema", headers=headers).json()["tables"][0]["name"] == "orders"
    result = client.post(endpoint + "/query", headers=headers, json={"query":"SELECT code, qty FROM orders", "limit":1})
    assert result.json() == {"columns":["code","qty"],"rows":[["0002","17"]],"truncated":True,"cells_truncated":False}
    for limit in (5000, 10000, None):
        result = client.post(endpoint + "/query", headers=headers, json={"query":"SELECT code, qty FROM orders", "limit":limit})
        assert result.status_code == 200
        assert result.json()["rows"] == [["0002", "17"], ["0003", "18"]]
        assert result.json()["truncated"] is False
    assert any(statement == "START TRANSACTION READ ONLY" for statement, _ in executed)
    assert ("SET SESSION MAX_EXECUTION_TIME = %s", (5000,)) in executed
    if unsupported:
        assert ("SET SESSION max_statement_time = %s", (5,)) in executed
    else:
        assert all("max_statement_time" not in statement for statement, _ in executed)
    for query in ("DELETE FROM orders", "SELECT 1; SELECT 2", "SELECT 1 INTO @value", "SELECT 1 /*!50000 INTO @value */"):
        assert client.post(endpoint + "/query", headers=headers, json={"query":query}).status_code == 400
    assert client.post(endpoint + "/logout", headers=headers).status_code == 200
    assert client.get(endpoint + "/schema", headers=headers).status_code == 401


def test_mysql_failed_login_does_not_echo_driver_message(monkeypatch):
    def fail(**_kwargs):
        raise pymysql.OperationalError(1045, "private driver details")

    monkeypatch.setattr(mysql.pymysql, "connect", fail)
    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 40000))
    response = client.post("/api/database/mysql/login", json={
        "host":"localhost", "database":"factory", "username":"reader", "password":"test-only",
    })
    assert response.status_code == 401
    assert "private driver details" not in response.text
