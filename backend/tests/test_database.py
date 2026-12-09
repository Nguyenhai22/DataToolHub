import pytest
from fastapi.testclient import TestClient

from app.core.database import select_statement
from app.core.exceptions import AppError
from app.main import app


def test_database_workspace_is_local_and_requires_session():
    local = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 44000))
    assert local.get("/api/database/mongodb/schema").status_code == 401
    assert local.get("/api/database/mongodb/schema", headers={"origin": "https://outside.example"}).status_code == 403
    remote = TestClient(app, base_url="http://localhost", client=("192.0.2.10", 44000))
    assert remote.get("/api/database/mongodb/schema").status_code == 403


def test_read_query_validation_handles_quoted_semicolons_and_comments():
    assert select_statement("SELECT ';' AS item; -- end") == "SELECT ';' AS item"
    assert select_statement("WITH recent AS (SELECT 1) SELECT * FROM recent").startswith("WITH")
    for statement in ("", "DELETE FROM sales", "SELECT 1; SELECT 2", "SET ROLE reader; SELECT 1"):
        with pytest.raises(AppError):
            select_statement(statement)
