# Kiến trúc

```
Trình duyệt (React + Vite + Tailwind)
 ├─ toolRegistry.ts  → metadata 60 tool (Dashboard, Sidebar, tìm kiếm)
 ├─ tools/<nhóm>/    → ToolSpec: fields + run() + help + sample
 ├─ ToolWorkspace    → UI chuẩn: Input · Output · Log · Hướng dẫn
 └─ services/        → axios → FastAPI (chỉ tool Server)
FastAPI
 ├─ api/routers/     → endpoint (excel, quality, production, files, dev)
 ├─ services/        → logic Pandas / openpyxl / Pillow / pypdf
 ├─ utils/file_handler.py → upload an toàn, đọc bảng, ghi kết quả
 └─ core/            → config, exceptions (lỗi tiếng Việt), cleanup_task
```

## ToolSpec

`run(values)` trả `Result` gồm: `stats`, `tables`, `text`, `warnings`, `download`, `chart`. Tool Local trả kết quả tại chỗ (đặt `live: true` để chạy ngay khi gõ); tool Server gọi `postFiles(endpoint, fields, values)` và nhận cùng cấu trúc JSON từ backend.

## Luồng file (Server)

1. Frontend gửi multipart → router lưu vào `temp/uploads/<uuid>.<ext>` (kiểm tra đuôi, magic bytes, dung lượng).
2. Service đọc bằng Pandas, xử lý, ghi kết quả vào `temp/outputs/<uuid>__<tên>`.
3. Response JSON kèm `download.url`; upload bị xóa khi request kết thúc.
4. `GET /api/files/download/<token>` trả file rồi xóa ngay; `cleanup_task` xóa phần còn sót sau 5 phút.
