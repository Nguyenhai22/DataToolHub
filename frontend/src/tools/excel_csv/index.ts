import type { ToolSpec } from '../../types'
import { fileF, fmtF, serverSpec, sheetF } from '../_shared'

const ON_SERVER = 'File được gửi tới backend, xử lý xong sẽ tự xóa khỏi server (khi bạn tải kết quả hoặc sau 5 phút). File gốc không bị thay đổi.'

export const excelCsvSpecs: Record<string, ToolSpec> = {
  'excel-merger': serverSpec('/api/excel/merge', [fileF(true, 'Các file Excel (.xlsx/.xls)'), sheetF, fmtF, { name: 'add_source', label: 'Thêm cột “_nguon_file” ghi tên file gốc', type: 'checkbox' }], {
    defaults: { add_source: true },
    sampleFiles: [{ label: 'Q1.xlsx', href: 'sample_sales_q1.xlsx' }, { label: 'Q2.xlsx', href: 'sample_sales_q2.xlsx' }],
    help: ['Chọn từ 2 file Excel trở lên (kéo thả được).', 'Nhập tên sheet nếu muốn lấy sheet cụ thể, hoặc để trống để lấy sheet đầu.', 'Bấm Xử lý để xem tổng dòng trước/sau và cảnh báo nếu cấu trúc cột các file không đồng nhất.', ON_SERVER],
  }),
  'csv-merger': serverSpec('/api/excel/merge', [fileF(true, 'Các file CSV', '.csv,.tsv,.txt'), fmtF, { name: 'add_source', label: 'Thêm cột “_nguon_file” ghi tên file gốc', type: 'checkbox' }], {
    defaults: { add_source: true, fmt: 'csv' },
    sampleFiles: [{ label: 'Q1.csv', href: 'sample_sales_q1.csv' }, { label: 'Q2.csv', href: 'sample_sales_q2.csv' }],
    help: ['Chọn từ 2 file CSV trở lên – tự nhận dấu phân cách (, ; hoặc Tab) và mã hóa UTF-8/UTF-16/CP1258.', 'Cột khác nhau giữa các file sẽ được cảnh báo cụ thể theo tên file.', ON_SERVER],
  }),
  'excel-to-csv': serverSpec('/api/excel/convert', [fileF(false, 'File Excel', '.xlsx,.xlsm,.xls'), sheetF, { name: 'target', label: 'Xuất', type: 'select', half: true, options: [{ value: 'csv', label: 'CSV (UTF-8 có BOM, mở được trong Excel)' }] }], {
    defaults: { target: 'csv' }, sampleFiles: [{ label: 'File mẫu .xlsx', href: 'sample_sales_q1.xlsx' }],
    help: ['Chọn file Excel và (tuỳ chọn) tên sheet cần chuyển.', 'Kết quả CSV mã hóa UTF-8 có BOM nên tiếng Việt hiển thị đúng khi mở lại bằng Excel.', ON_SERVER],
  }),
  'csv-to-excel': serverSpec('/api/excel/convert', [fileF(false, 'File CSV', '.csv,.tsv,.txt'), { name: 'target', label: 'Xuất', type: 'select', half: true, options: [{ value: 'xlsx', label: 'Excel (.xlsx)' }] }], {
    defaults: { target: 'xlsx' }, sampleFiles: [{ label: 'File mẫu .csv', href: 'sample_sales_q1.csv' }],
    help: ['Chọn file CSV – dấu phân cách và mã hóa được tự nhận diện.', 'Lỗi cấu trúc (số cột không khớp) sẽ báo rõ dòng bị lỗi.', ON_SERVER],
  }),
  'column-extractor': serverSpec('/api/excel/extract-columns', [fileF(), sheetF, fmtF, { name: 'columns', label: 'Cột cần trích xuất (phân tách bằng dấu phẩy)', type: 'text', placeholder: 'Ma_SP, So_luong, Ngay' }, { name: 'rename', label: 'Tên mới cho các cột (tuỳ chọn, cùng thứ tự)', type: 'text', placeholder: 'Mã SP, Số lượng, Ngày' }], {
    sample: { columns: 'Ma_SP, So_luong, Ngay' }, sampleFiles: [{ label: 'File mẫu', href: 'sample_sales_q1.csv' }],
    help: ['Chọn file rồi nhập tên các cột cần giữ lại (đúng chính tả; tool sẽ gợi ý nếu sai hoa/thường).', 'Muốn đổi tên cột, nhập danh sách tên mới cùng thứ tự.', ON_SERVER],
  }),
  'duplicate-remover': serverSpec('/api/excel/remove-duplicates', [fileF(), sheetF, fmtF,
    { name: 'subset', label: 'Cột làm khóa xét trùng (để trống = mọi cột)', type: 'text', placeholder: 'Ma_SP, Ngay' },
    { name: 'keep', label: 'Giữ lại', type: 'select', half: true, options: [{ value: 'first', label: 'Dòng đầu tiên' }, { value: 'last', label: 'Dòng cuối cùng' }, { value:'complete',label:'Dòng có nhiều ô đã điền nhất' }, { value: 'none', label: 'Không giữ (xóa mọi dòng trùng)' }] },
    { name: 'ignore_case', label: 'Bỏ qua khác biệt hoa/thường', type: 'checkbox' }], {
    sample: { subset: 'ID' }, sampleFiles: [{ label: 'File mẫu', href: 'sample_dirty.csv' }],
    help: ['Chọn file và nhập cột làm khóa (để trống để so sánh toàn bộ dòng).', 'Khoảng trắng đầu/cuối được bỏ qua khi so sánh.', 'Kết quả hiển thị cả các dòng đã bị xóa để bạn kiểm tra lại.', ON_SERVER],
  }),
  'data-filter': serverSpec('/api/excel/filter', [fileF(), sheetF, fmtF,
    { name: 'conditions', label: 'Điều kiện lọc (mỗi dòng một điều kiện)', type: 'textarea', rows: 5, placeholder: 'Trang_thai == OK\nSo_luong >= 10\nSan_pham contains Poster', hint: 'Toán tử: == != > < >= <= contains, not contains, startswith, endswith, in (a|b|c), not in, is null, not null, top 10, bottom 5, percentile >= 90, between 10|50.' },
    { name: 'logic', label: 'Kết hợp các điều kiện', type: 'select', half: true, options: [{ value: 'and', label: 'AND – thỏa mọi điều kiện' }, { value: 'or', label: 'OR – thỏa một trong các điều kiện' }] }], {
    sample: { conditions: 'Trang_thai == OK\nSo_luong >= 10' }, sampleFiles: [{ label: 'File mẫu', href: 'sample_dirty.csv' }],
    help: ['Chọn file, viết mỗi điều kiện một dòng theo dạng: Tên_cột toán_tử giá_trị.', 'Sai tên cột hay sai cú pháp sẽ báo rõ điều kiện ở dòng nào.', ON_SERVER],
  }),
  'sheet-merger': serverSpec('/api/excel/merge-sheets', [fileF(false, 'Workbook Excel', '.xlsx,.xlsm,.xls'), fmtF, { name: 'sheets', label: 'Các sheet cần ghép (để trống = tất cả)', type: 'text', placeholder: 'Q1, Q2, Q3' }, { name: 'add_col', label: 'Thêm cột “_nguon_sheet”', type: 'checkbox' }], {
    defaults: { add_col: true }, sampleFiles: [{ label: 'Workbook mẫu (3 sheet)', href: 'sample_sales_workbook.xlsx' }],
    help: ['Chọn workbook có nhiều sheet cùng cấu trúc.', 'Để trống ô sheet để ghép tất cả; tiêu đề lệch nhau sẽ được cảnh báo.', ON_SERVER],
  }),
  'bulk-file-renamer': serverSpec('/api/excel/bulk-rename', [fileF(true, 'Các file cần đổi tên (mọi loại, trừ file thực thi)', ''),
    { name: 'pattern', label: 'Mẫu tên mới', type: 'text', mono: true, placeholder: '{n:3}_{name}', hint: 'Dùng {name} tên gốc, {n} hoặc {n:3} số thứ tự (3 chữ số), {date} yyyymmdd. Đuôi file được giữ nguyên.' },
    { name: 'find', label: 'Tìm trong tên gốc', type: 'text', half: true }, { name: 'replace', label: 'Thay bằng', type: 'text', half: true },
    { name: 'start', label: 'Số thứ tự bắt đầu', type: 'number', half: true }, { name: 'case', label: 'Chữ hoa/thường', type: 'select', half: true, options: [{ value: 'keep', label: 'Giữ nguyên' }, { value: 'lower', label: 'chữ thường' }, { value: 'upper', label: 'CHỮ HOA' }] }], {
    defaults: { pattern: '{n:3}_{name}', start: 1 }, sampleFiles: [{ label: 'File mẫu', href: 'sample_sales_q1.csv' }, { label: 'File mẫu 2', href: 'sample_sales_q2.csv' }],
    help: ['Chọn nhiều file, nhập mẫu tên mới và xem bảng “tên cũ → tên mới”.', 'Trình duyệt không được phép sửa tên file gốc, nên kết quả là file ZIP chứa bản sao đã đổi tên.', 'Tên trùng sẽ tự thêm hậu tố _2, _3…'],
  }),
}
