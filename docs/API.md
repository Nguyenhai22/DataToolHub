# API (FastAPI) – Swagger tại `/docs`

Mọi endpoint nhận `multipart/form-data` (trừ `/api/dev/python-format` nhận JSON) và trả:

```json
{ "stats": [["Tên","Giá trị"]], "tables": [{"title":"…","columns":[],"rows":[],"total":0}], "warnings": [], "download": {"url":"/api/files/download/<token>","filename":"…"}, "text": null, "chart": null }
```

Lỗi: `{ "error": { "message": "Cột 'X' không tồn tại…", "hint": null } }` với mã 4xx.

| Nhóm | Endpoint |
|---|---|
| Excel/CSV | `POST /api/excel/{merge, convert, extract-columns, remove-duplicates, filter, merge-sheets, bulk-rename}` |
| Quality | `POST /api/quality/{profiler, null-check, duplicate-check, type-check, compare, missing-records, outliers}` |
| Production | `POST /api/production/{uv-log, merge-logs, qc-clean}` |
| Files | `POST /api/files/{image-compress, image-resize, image-convert, pdf-merge, pdf-split}`, `GET /api/files/download/{token}` |
| Dev | `POST /api/dev/python-format` |
| Health | `GET /api/health` |
