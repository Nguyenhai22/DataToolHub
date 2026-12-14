import type { GroupMeta, Runtime, ToolMeta } from '../types'

export const GROUPS: GroupMeta[] = [
  { id: 'excel_csv', name: 'Excel & CSV', short: 'Excel/CSV', desc: 'Ghép, chuyển đổi, lọc và làm sạch dữ liệu bảng.', color: '#3ddc97', icon: 'FileSpreadsheet' },
  { id: 'sql_db', name: 'SQL & Database', short: 'SQL', desc: 'Viết, tạo, kiểm tra và tối ưu thao tác SQL.', color: '#5ca8ff', icon: 'Database' },
  { id: 'powerbi_dax', name: 'Power BI & DAX', short: 'Power BI', desc: 'DAX, Power Query (M) và bảng ngày tháng chuẩn.', color: '#ffc93c', icon: 'BarChart3' },
  { id: 'developer_text', name: 'Python & Developer', short: 'Developer', desc: 'JSON, YAML, Regex, Base64, Cron, Timestamp.', color: '#b79cff', icon: 'Code' },
  { id: 'data_quality', name: 'Data Quality', short: 'Chất lượng', desc: 'Profiling, NULL, trùng lặp, so sánh, bất thường.', color: '#ff8a5c', icon: 'ShieldCheck' },
  { id: 'production_qc', name: 'Production & QC', short: 'Sản xuất', desc: 'Log máy in UV, ca làm việc, OEE, dừng máy, QC.', color: '#ff5ca8', icon: 'Factory' },
  { id: 'image_file', name: 'Image & File', short: 'Ảnh/PDF', desc: 'Nén, đổi cỡ, đổi định dạng ảnh; ghép/tách PDF.', color: '#3ee6d4', icon: 'Image' },
  { id: 'calculators', name: 'Calculator & Converter', short: 'Tính toán', desc: 'Phần trăm, ngày, giờ làm, dung lượng, đơn vị.', color: '#a3e635', icon: 'Calculator' },
  { id: 'line_balance', name: 'Đo thời gian và cân bằng chuyền', short: 'Cân bằng chuyền', desc: 'Đo chu kỳ theo trạm, kiểm tra takt time và phát hiện nút thắt.', color: '#60d6fb', icon: 'Timer' },
  { id: 'production_capacity', name: 'Công suất và luồng sản xuất', short: 'Công suất', desc: 'Tính khả năng đáp ứng theo người, máy, ca và nhu cầu.', color: '#62dfaa', icon: 'Gauge' },
  { id: 'kpi_diagnostics', name: 'Phân tích nguyên nhân KPI', short: 'Nguyên nhân KPI', desc: 'Giải thích biến động theo nhóm, tỷ lệ và cơ cấu.', color: '#fcb879', icon: 'Activity' },
]

type Row = [string, string, string, string, string, Runtime, string?]
// [id, group, name, desc, icon, runtime, keywords]
const rows: Row[] = [
  ['excel-merger', 'excel_csv', 'Excel Merger', 'Ghép nhiều file Excel thành một file.', 'Combine', 'server', 'gộp nối xlsx'],
  ['csv-merger', 'excel_csv', 'CSV Merger', 'Ghép nhiều file CSV, cảnh báo lệch cấu trúc.', 'Merge', 'server', 'gộp nối'],
  ['excel-to-csv', 'excel_csv', 'Excel to CSV', 'Chuyển Excel sang CSV (UTF-8).', 'FileSpreadsheet', 'server', 'xlsx csv'],
  ['csv-to-excel', 'excel_csv', 'CSV to Excel', 'Chuyển CSV sang Excel.', 'Sheet', 'server', 'xlsx csv'],
  ['column-extractor', 'excel_csv', 'Column Extractor', 'Trích xuất và đổi tên các cột được chọn.', 'Columns3', 'server', 'cột'],
  ['duplicate-remover', 'excel_csv', 'Duplicate Remover', 'Xóa bản ghi trùng theo điều kiện.', 'CopyMinus', 'server', 'trùng lặp dedupe'],
  ['data-filter', 'excel_csv', 'Data Filter', 'Lọc dữ liệu theo nhiều điều kiện AND/OR.', 'Filter', 'server', 'lọc where'],
  ['sheet-merger', 'excel_csv', 'Sheet Merger', 'Ghép nhiều sheet trong một workbook.', 'Layers', 'server', 'sheet workbook'],
  ['bulk-file-renamer', 'excel_csv', 'Bulk File Renamer', 'Đổi tên hàng loạt file theo quy tắc.', 'PenLine', 'server', 'rename đổi tên'],

  ['sql-formatter', 'sql_db', 'SQL Formatter', 'Sửa lỗi thường gặp và định dạng SQL theo dialect.', 'AlignLeft', 'local', 'format đẹp'],
  ['sql-generator', 'sql_db', 'SQL Generator', 'Tạo SELECT, INSERT, UPDATE, DELETE bằng form.', 'Database', 'local', 'select insert update delete'],
  ['sql-join-builder', 'sql_db', 'SQL JOIN Builder', 'Tạo câu lệnh JOIN giữa nhiều bảng.', 'GitMerge', 'local', 'join'],
  ['create-table-generator', 'sql_db', 'CREATE TABLE Generator', 'Sinh CREATE TABLE từ dữ liệu CSV.', 'TableProperties', 'local', 'ddl schema'],
  ['sql-duplicate-finder', 'sql_db', 'SQL Duplicate Finder', 'Sinh truy vấn tìm bản ghi trùng.', 'Copy', 'local', 'trùng group by having'],
  ['schema-viewer', 'sql_db', 'Schema Viewer', 'Xem cấu trúc bảng và các trường từ DDL.', 'ListTree', 'local', 'ddl cột'],
  ['sql-query-analyzer', 'sql_db', 'SQL Query Analyzer', 'Kiểm tra cú pháp cơ bản và cảnh báo truy vấn.', 'ShieldCheck', 'local', 'lint kiểm tra'],
  ['sql-in-generator', 'sql_db', 'SQL IN Generator', "Chuyển danh sách thành IN ('a','b').", 'ListChecks', 'local', 'in list'],

  ['dax-formatter', 'powerbi_dax', 'DAX Formatter', 'Sửa tên hàm, toán tử, dấu ngoặc và định dạng DAX.', 'AlignLeft', 'local', 'measure format'],
  ['dax-generator', 'powerbi_dax', 'DAX Generator', 'Tạo công thức DAX theo mẫu và tham số.', 'Sigma', 'local', 'measure ytd yoy'],
  ['dax-syntax-checker', 'powerbi_dax', 'DAX Syntax Checker', 'Kiểm tra ngoặc, dấu phẩy và cú pháp cơ bản.', 'SpellCheck', 'local', 'kiểm tra'],
  ['power-query-formatter', 'powerbi_dax', 'Power Query Formatter', 'Định dạng mã M (let … in).', 'AlignLeft', 'local', 'm code'],
  ['power-query-generator', 'powerbi_dax', 'Power Query Generator', 'Tạo mã M theo thao tác được chọn.', 'Workflow', 'local', 'm code'],
  ['calendar-table-generator', 'powerbi_dax', 'Calendar Table Generator', 'Tạo bảng ngày tháng chuẩn (DAX, M, SQL, CSV).', 'CalendarRange', 'local', 'dim date'],
  ['dax-doc-generator', 'powerbi_dax', 'DAX Doc Generator', 'Tạo tài liệu mô tả Measure (Markdown).', 'BookText', 'local', 'tài liệu document'],

  ['json-formatter', 'developer_text', 'JSON Formatter', 'Sửa cú pháp, định dạng, nén và kiểm tra JSON.', 'Braces', 'local', 'validate'],
  ['json-to-csv', 'developer_text', 'JSON to CSV', 'Chuyển JSON Array sang bảng CSV.', 'FileJson', 'local', 'flatten'],
  ['yaml-json-converter', 'developer_text', 'YAML / JSON Converter', 'Chuyển đổi qua lại giữa YAML và JSON.', 'ArrowLeftRight', 'local', 'yml'],
  ['regex-tester', 'developer_text', 'Regex Tester', 'Kiểm tra biểu thức chính quy, thay thế.', 'Regex', 'local', 'biểu thức'],
  ['python-formatter', 'developer_text', 'Python Code Formatter', 'Định dạng Python bằng Black.', 'FileCode', 'server', 'black'],
  ['base64-codec', 'developer_text', 'Base64 Encoder/Decoder', 'Mã hóa và giải mã Base64 (UTF-8).', 'Binary', 'local', 'encode decode'],
  ['url-codec', 'developer_text', 'URL Encoder/Decoder', 'Mã hóa/giải mã chuỗi URL, phân tích query.', 'Link', 'local', 'percent query'],
  ['text-escaper', 'developer_text', 'Text Escaper', 'Chuyển text thường sang chuỗi an toàn cho SQL/JSON/CSV…', 'Quote', 'local', 'escape unescape'],
  ['timestamp-converter', 'developer_text', 'Timestamp Converter', 'Đổi Unix Timestamp ⇄ Datetime.', 'Clock', 'local', 'epoch unix'],
  ['cron-generator', 'developer_text', 'Cron Generator', 'Tạo và giải thích biểu thức Cron.', 'CalendarClock', 'local', 'lịch chạy schedule'],
  ['ndjson-validator', 'developer_text', 'NDJSON Validator', 'Kiểm tra JSON theo từng dòng và xuất thành mảng JSON.', 'FileJson', 'local', 'jsonl json lines pipeline etl'],

  ['data-profiler', 'data_quality', 'Data Profiler', 'Thống kê tổng quan: số dòng, kiểu, phân phối.', 'ScanSearch', 'server', 'profile thống kê'],
  ['null-checker', 'data_quality', 'NULL Checker', 'Tìm giá trị NULL, ô trống và xuất báo cáo.', 'CircleOff', 'server', 'trống missing'],
  ['duplicate-checker', 'data_quality', 'Duplicate Checker', 'Kiểm tra bản ghi / khóa chính trùng.', 'Copy', 'server', 'trùng primary key'],
  ['data-type-checker', 'data_quality', 'Data Type Checker', 'Kiểm tra kiểu dữ liệu và định dạng từng cột.', 'Type', 'server', 'kiểu format'],
  ['data-compare', 'data_quality', 'Data Compare', 'So sánh hai tập dữ liệu theo khóa.', 'GitCompare', 'server', 'diff khác biệt'],
  ['missing-record-finder', 'data_quality', 'Missing Record Finder', 'Tìm bản ghi thiếu trong dãy số/ngày (Gap Analysis).', 'SearchX', 'server', 'gap thiếu'],
  ['outlier-detector', 'data_quality', 'Outlier Detector', 'Phát hiện dữ liệu bất thường (IQR, Z-score).', 'Activity', 'server', 'bất thường'],

  ['uv-log-analyzer', 'production_qc', 'UV Log Analyzer', 'Phân tích log máy in UV theo máy / ngày / file in.', 'Printer', 'server', 'máy in log'],
  ['print-time-calculator', 'production_qc', 'Print Time Calculator', 'Tổng, trung bình, min/max thời gian in.', 'Timer', 'local', 'thời gian in'],
  ['machine-log-merger', 'production_qc', 'Machine Log Merger', 'Ghép và chuẩn hóa log từ nhiều máy.', 'Server', 'server', 'gộp log'],
  ['shift-calculator', 'production_qc', 'Shift Calculator', 'Phân bổ dữ liệu theo giờ/ca, kể cả ca qua ngày.', 'SunMoon', 'local', 'ca làm việc'],
  ['oee-calculator', 'production_qc', 'OEE Calculator', 'Tính Availability, Performance, Quality, OEE.', 'Gauge', 'local', 'hiệu suất thiết bị'],
  ['downtime-analyzer', 'production_qc', 'Downtime Analyzer', 'Pareto nguyên nhân dừng máy.', 'BarChart3', 'local', 'pareto dừng máy'],
  ['qc-data-cleaner', 'production_qc', 'QC Data Cleaner', 'Chuẩn hóa tên sản phẩm, mã lỗi, trạng thái OK/NG.', 'Sparkles', 'server', 'làm sạch'],

  ['image-compressor', 'image_file', 'Image Compressor', 'Nén ảnh JPG/PNG/WebP hàng loạt.', 'ImageDown', 'server', 'giảm dung lượng'],
  ['image-resizer', 'image_file', 'Image Resizer', 'Đổi kích thước ảnh hàng loạt.', 'Scaling', 'server', 'resize'],
  ['image-format-converter', 'image_file', 'Image Format Converter', 'Chuyển đổi qua lại JPG, PNG, WebP.', 'RefreshCw', 'server', 'convert'],
  ['pdf-merger', 'image_file', 'PDF Merger', 'Ghép nhiều file PDF.', 'FilePlus2', 'server', 'gộp pdf'],
  ['pdf-splitter', 'image_file', 'PDF Splitter', 'Tách file PDF theo trang.', 'Scissors', 'server', 'tách pdf'],
  ['metadata-viewer', 'image_file', 'Metadata Viewer', 'Xem thông tin ảnh / EXIF (chạy local).', 'FileSearch', 'local', 'exif'],

  ['percentage-calculator', 'calculators', 'Percentage Calculator', 'Tính tỷ lệ phần trăm và tăng/giảm.', 'Percent', 'local', 'phần trăm'],
  ['date-calculator', 'calculators', 'Date Calculator', 'Khoảng cách ngày và ngày làm việc.', 'CalendarDays', 'local', 'ngày'],
  ['time-duration-calculator', 'calculators', 'Time Duration Calculator', 'Chênh lệch thời gian (giờ/phút).', 'Hourglass', 'local', 'giờ phút'],
  ['working-hours-calculator', 'calculators', 'Working Hours Calculator', 'Tính giờ làm và tăng ca.', 'Briefcase', 'local', 'tăng ca overtime'],
  ['data-size-converter', 'calculators', 'Data Size Converter', 'Chuyển KB, MB, GB, TB.', 'HardDrive', 'local', 'dung lượng byte'],
  ['unit-converter', 'calculators', 'Unit Converter', 'Chuyển đơn vị đo lường (dài, khối lượng, nhiệt độ…).', 'Ruler', 'local', 'đơn vị'],
  ['join-cardinality-audit', 'sql_db', 'Join Cardinality Audit', 'Dự đoán số dòng JOIN và tìm khóa gây nhân bản dữ liệu.', 'GitMerge', 'local', 'fanout many to many cardinality khóa ghép tăng dòng'],
  ['ndjson-contract-checker', 'data_quality', 'NDJSON Contract Checker', 'Kiểm tra trường bắt buộc, kiểu dữ liệu và trường dư trước khi nạp pipeline.', 'ShieldCheck', 'local', 'data contract schema jsonl etl validate'],
  ['time-study-analyzer', 'line_balance', 'Time Study Analyzer', 'Thống kê lần đo, chu kỳ, P90 và độ lệch chuẩn theo công đoạn.', 'Timer', 'local', 'bấm giờ cycle time ie'],
  ['yamazumi-builder', 'line_balance', 'Yamazumi Builder', 'Vẽ tải thao tác theo trạm, tìm trạm vượt takt và tính hiệu suất cân bằng.', 'BarChart3', 'local', 'takt cân bằng chuyền bottleneck'],
  ['shift-capacity-calculator', 'production_capacity', 'Shift Capacity Calculator', 'Ước tính sản lượng theo thời gian ca, số máy, nhân lực và tỷ lệ đạt.', 'Gauge', 'local', 'capacity năng lực sản xuất'],
  ['capacity-demand-planner', 'production_capacity', 'Capacity vs Demand Planner', 'Đối chiếu công suất với nhu cầu theo kỳ, tìm ca dư hoặc thiếu.', 'CalendarRange', 'local', 'planning năng suất nhu cầu'],
  ['kpi-change-breakdown', 'kpi_diagnostics', 'KPI Change Breakdown', 'Xếp hạng các nhóm đóng góp vào mức tăng giảm KPI.', 'BarChart3', 'local', 'đóng góp biến động sản lượng downtime'],
  ['rate-vs-mix-analyzer', 'kpi_diagnostics', 'Rate vs Mix Analyzer', 'Tách thay đổi tỷ lệ chung thành hiệu ứng tỷ lệ và hiệu ứng cơ cấu.', 'Activity', 'local', 'điểm phần trăm tỷ lệ lỗi cơ cấu'],
  ['takt-time-calculator', 'line_balance', 'Takt Time Calculator', 'Tính nhịp cần đạt, so chu kỳ thực tế và ước tính sản lượng thiếu.', 'Timer', 'local', 'nhịp sản xuất cân bằng chuyền'],
  ['wip-lead-time-calculator', 'production_capacity', 'WIP & Lead Time Calculator', 'Tính tồn trong quy trình, tốc độ xử lý hoặc thời gian hoàn thành theo định luật Little.', 'Hourglass', 'local', 'throughput wip lead time little'],
  ['actual-standard-variance', 'kpi_diagnostics', 'Actual vs Standard Variance', 'So thực tế với định mức theo nhóm và đánh dấu chênh lệch vượt ngưỡng.', 'GitCompare', 'local', 'thực tế kế hoạch variance hiệu suất'],
  ['partition-freshness-audit', 'data_quality', 'Partition & Freshness Audit', 'Tìm ngày thiếu phân vùng, ngày ít dòng và ngày cuối có dữ liệu.', 'CalendarRange', 'local', 'pipeline phân vùng ngày thiếu freshness etl'],
]

export const TOOLS: ToolMeta[] = rows.map(([id, group, name, desc, icon, runtime, keywords], i) => ({ id, no: i + 1, group, name, desc, icon, runtime, keywords }))
export const toolById = (id?: string) => TOOLS.find((t) => t.id === id)
export const groupById = (id?: string) => GROUPS.find((g) => g.id === id)
