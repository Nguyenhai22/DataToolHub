# DataToolHub

Bộ **73 công cụ** cho Data Analyst, Data Engineer và Industrial Engineering. **100% non-AI** – không ML, không LLM, không API bên ngoài. Giao diện Dark Mode, mã nguồn mở (MIT).

- **Local (48 tool):** chạy hoàn toàn trên trình duyệt, gồm đo thời gian và cân bằng chuyền, công suất sản xuất, phân rã KPI, SQL và kiểm tra dữ liệu. Dữ liệu không rời máy bạn.
- **Server (25 tool):** xử lý file qua FastAPI – Excel/CSV merge, filter, dedupe; Data Quality; UV Log Analyzer; ảnh & PDF… File tạm tự xóa.

## Chạy local

Trên Windows, mở `run_datatoolhub.bat` để cài thư viện vào môi trường riêng của dự án và khởi động cả frontend lẫn backend.

```bash
# Backend (Python 3.10+)
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # tuỳ chọn
uvicorn app.main:app --reload --port 8000

# Frontend (Node 18+) – terminal khác
cd frontend
npm install
cp .env.example .env                                   # VITE_API_URL=http://localhost:8000
npm run dev                                            # http://localhost:5173
```

Chỉ cần dùng tool Local? Chạy frontend là đủ, không cần backend.

## Vẽ biểu đồ

Mở **Vẽ biểu đồ** từ trang chủ. Nạp CSV, TSV, Excel (.xlsx) hoặc JSON dạng mảng đối tượng, rồi đặt các cột cho loại biểu đồ đã chọn. Trang có dữ liệu mẫu, phóng to và tải ảnh PNG. Các biểu đồ địa lý dùng file ranh giới GeoJSON tải lên, với tên vùng trong `properties.name`. Dữ liệu được đọc và xử lý trong trình duyệt.

Dùng **Cột công thức** để tạo chỉ số mới theo từng dòng, chẳng hạn `[Doanh thu] - [Mục tiêu]` hoặc `IFERROR(ROUND([OK] / [Tổng] * 100, 2), 0)`. Cột mới xuất hiện trong bảng và bộ chọn trục. Có thể dùng cột đã tính trong công thức tiếp theo.

## Kết nối cơ sở dữ liệu

Mở **Kết nối cơ sở dữ liệu** trên thanh bên. Với **MySQL**, nhập host, cổng, tên cơ sở dữ liệu và tài khoản đọc trên web, rồi bấm **Đăng nhập và kết nối**. Máy chạy backend phải truy cập được DB. Bật **Yêu cầu TLS và xác minh chứng chỉ** nếu máy chủ dùng chứng chỉ hợp lệ. Mật khẩu MySQL chỉ nằm trong bộ nhớ của backend trong phiên. Phiên bị hủy khi ngắt kết nối hoặc khi không dùng trong 30 phút.

### MongoDB

Chọn **MongoDB** rồi nhập chuỗi kết nối `mongodb://` hoặc Atlas `mongodb+srv://` và tên database. Dùng tài khoản có quyền đọc. Chọn collection và nhập bộ lọc JSON, ví dụ `{"status":"OK"}`, hoặc dùng `{}` để lấy các tài liệu đầu tiên. Kết quả có thể tải CSV hoặc đưa vào trang biểu đồ. Tài liệu và mảng lồng nhau được giữ dưới dạng JSON trong ô.

Chức năng này chỉ nhận yêu cầu local. Có thể chọn 100, 500, 1.000, 5.000, 10.000 dòng hoặc Tất cả. DataToolHub đặt giới hạn truy vấn 5 giây trên máy chủ nếu có hỗ trợ. Với MySQL hoặc MariaDB thiếu biến cấu hình tương thích, ứng dụng giới hạn thời gian chờ đọc ở kết nối. Khi đạt giới hạn dòng, dung lượng hoặc độ dài ô, giao diện sẽ báo rõ. Trang biểu đồ nhận tối đa 100.000 dòng đầu của kết quả.

## Kiểm thử

```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest -q
cd frontend && npm run build        # type-check + build
```

Khi backend đang chạy, dùng `node smoke-tools.mjs` trong thư mục `frontend` với Node 20+ để chạy dữ liệu mẫu và kiểm tra các file kết quả. Thêm `--local` để chỉ kiểm tra các công cụ cục bộ chạy được trong Node. Metadata Viewer dùng bộ giải mã ảnh của trình duyệt và cần kiểm tra trên giao diện.

## Bảo mật & quản lý file (backend)

| Cơ chế | Cách làm |
|---|---|
| Validation file | Allowlist đuôi theo loại tool + kiểm tra magic bytes (đuôi giả bị từ chối), chặn file thực thi (PE/ELF/Mach-O) |
| Giới hạn dung lượng | `MAX_FILE_MB` (mặc định 50MB/file), kiểm tra khi streaming |
| Cleanup | File upload xóa ngay khi request xong; file kết quả xóa ngay sau khi tải; tác vụ nền xóa file quá `TEMP_TTL_SECONDS` (300s); dọn sạch khi khởi động |
| Báo lỗi chi tiết | `core/exceptions.py` dịch lỗi Pandas/Python → tiếng Việt cụ thể (cột nào, dòng nào, sheet nào) |
| CORS | Chỉ domain trong `CORS_ORIGINS`, chỉ GET/POST |

## Triển khai

- **Frontend:** Vercel (`frontend/vercel.json` đã có rewrite SPA) hoặc GitHub Pages (`VITE_BASE=/ten-repo/ npm run build`; build tự tạo `404.html`). Đặt `VITE_API_URL` trỏ tới backend.
- **Backend:** Render / Railway / VPS: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Đặt `CORS_ORIGINS=https://domain-frontend-cua-ban`.
- **Nội bộ nhà máy:** chạy cả hai trên máy chủ nội bộ – dữ liệu sản xuất không ra Internet.

## Thêm công cụ mới

1. Khai báo metadata trong `frontend/src/data/toolRegistry.ts` (id, nhóm, tên, mô tả, icon, local/server).
2. Thêm spec cùng `id` vào `frontend/src/tools/<nhóm>/index.ts` (khai báo `fields` + hàm `run` + `help` + `sample`).
3. Tool server: thêm endpoint trong `backend/app/api/routers/`, logic trong `backend/app/services/`, dùng `serverSpec(endpoint, fields, …)` ở frontend.

Xem thêm `docs/`.
