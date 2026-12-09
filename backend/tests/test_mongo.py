from contextlib import contextmanager

import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from app.api.routers import mongo
from app.core.exceptions import AppError
from app.main import app


def test_mongo_login_collection_filter_table_and_logout(monkeypatch):
    filters = []

    class Collection:
        @contextmanager
        def find(self, criteria, **options):
            filters.append((criteria, options))
            yield iter([
                {"_id": ObjectId("64f000000000000000000001"), "qty": 5},
                {"qty": 7, "info": {"ok": True}},
            ])

    class Database:
        def list_collection_names(self, **options):
            assert options["authorizedCollections"] is True
            return ["production"]

        def __getitem__(self, name):
            assert name == "production"
            return Collection()

    @contextmanager
    def connection(settings):
        assert settings.database == "factory"
        yield Database()

    monkeypatch.setattr(mongo, "mongo_database", connection)
    client = TestClient(app, base_url="http://localhost", client=("127.0.0.1", 40000))
    root = "/api/database/mongodb"
    login = client.post(root + "/login", json={"database":"factory","uri":"mongodb://user:test-only@localhost"})
    assert login.status_code == 200
    assert "test-only" not in login.text
    headers = {"X-DataToolHub-Session": login.json()["token"]}
    assert client.get(root + "/schema", headers=headers).json()["tables"][0]["name"] == "production"
    result = client.post(root + "/query", headers=headers, json={
        "collection":"production", "filter":'{"qty":{"$gte":5}}', "limit":2,
    })
    assert result.json() == {
        "columns": ["_id", "qty", "info"],
        "rows": [["64f000000000000000000001", "5", None], [None, "7", '{"ok": true}']],
        "truncated": False, "cells_truncated": False,
    }
    assert filters[0][0] == {"qty":{"$gte":5}}
    assert filters[0][1]["max_time_ms"] == 5000
    limited = client.post(root + "/query", headers=headers, json={"collection":"production","limit":1})
    assert limited.json()["truncated"] is True and len(limited.json()["rows"]) == 1
    all_rows = client.post(root + "/query", headers=headers, json={"collection":"production","limit":None})
    assert all_rows.status_code == 200 and len(all_rows.json()["rows"]) == 2
    assert filters[-1][1]["limit"] == 0
    assert client.post(root + "/logout", headers=headers).status_code == 200
    assert client.get(root + "/schema", headers=headers).status_code == 401


def test_mongo_filter_and_uri_validation():
    assert mongo.validated_uri("mongodb://localhost:27017") == "mongodb://localhost:27017"
    assert mongo.parse_filter('{"_id":{"$oid":"64f000000000000000000001"}}')["_id"] == ObjectId("64f000000000000000000001")
    for raw in ("[]", '{"$or":[{"$where":"true"}]}', '{"_id":{"$oid":"invalid"}}'):
        with pytest.raises(AppError):
            mongo.parse_filter(raw)
    for uri in ("http://localhost", "mongodb://localhost/?tlsCAFile=x", "mongodb+srv://example.com/?tls=false"):
        with pytest.raises(AppError):
            mongo.validated_uri(uri)
