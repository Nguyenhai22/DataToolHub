import type { ToolSpec } from '../../types'
import { fileF, serverSpec, sheetF } from '../_shared'

const S = 'File gửi tới backend, tự xóa sau khi xử lý. Báo cáo chi tiết tải về dạng Excel nhiều sheet.'
const dirty = [{ label: 'File mẫu', href: 'sample_dirty.csv' }]

export const dataQualitySpecs: Record<string, ToolSpec> = {
  'data-profiler': serverSpec('/api/quality/profiler', [fileF(), sheetF], {
    sampleFiles: dirty, help: ['Chọn file bảng (Excel/CSV).', 'Nhận về: số dòng, số cột, dòng trùng, và thống kê từng cột (kiểu, NULL, duy nhất, min/max/trung bình, giá trị phổ biến).', S],
  }),
  'null-checker': serverSpec('/api/quality/null-check', [fileF(), sheetF], {
    sampleFiles: dirty, help: ['Chọn file cần kiểm tra.', 'Ô rỗng hoặc chỉ có khoảng trắng đều được tính là NULL.', 'Báo cáo liệt kê số dòng Excel có NULL để bạn tìm sửa nhanh.', S],
  }),
  'duplicate-checker': serverSpec('/api/quality/duplicate-check', [fileF(), sheetF, { name: 'keys', label: 'Cột khóa (để trống = mọi cột)', type: 'text', placeholder: 'ID' }, { name: 'ignore_case', label: 'Bỏ qua khác biệt hoa/thường', type: 'checkbox' }], {
    sample: { keys: 'ID' }, sampleFiles: dirty, help: ['Nhập cột khóa chính (hoặc tổ hợp khóa, cách nhau dấu phẩy).', 'Kết quả nhóm các bản ghi trùng và ghi rõ số dòng Excel.', S],
  }),
  'data-type-checker': serverSpec('/api/quality/type-check', [fileF(), sheetF, { name: 'expected', label: 'Kiểu mong đợi (tuỳ chọn, mỗi dòng “Cột:kiểu”)', type: 'textarea', rows: 4, placeholder: 'So_luong:int\nDon_gia:float\nNgay:date', hint: 'Kiểu hợp lệ: int, float, date, text.' }], {
    sample: { expected: 'So_luong:int\nDon_gia:float\nNgay:date' }, sampleFiles: dirty,
    help: ['Không nhập gì: tool tự nhận diện kiểu từng cột.', 'Nhập kiểu mong đợi: tool liệt kê từng ô sai (cột, dòng Excel, giá trị).', S],
  }),
  'data-compare': serverSpec('/api/quality/compare', [fileF(false, 'File A (bản gốc)'), { name: 'file_b', label: 'File B (bản cần so sánh)', type: 'file', accept: '.xlsx,.xlsm,.xls,.csv,.tsv,.txt,.log' }, sheetF, { name: 'keys', label: 'Cột khóa (Primary Key)', type: 'text', placeholder: 'ID', hint: 'Có thể nhiều cột, cách nhau dấu phẩy.' },
    {name:'atol',label:'Sai số tuyệt đối',type:'number',min:0,step:0.00000001,half:true},
    {name:'rtol_pct',label:'Sai số tương đối (%)',type:'number',min:0,step:0.00001,half:true,hint:'Chấp nhận nếu |A − B| ≤ sai số tuyệt đối + |B| × tỷ lệ. Nhập cả hai bằng 0 để so sánh chính xác.'}], {
    defaults:{atol:1e-8,rtol_pct:.001},sample: { keys: 'ID' }, sampleFiles: [{ label: 'File A', href: 'sample_compare_a.csv' }, { label: 'File B', href: 'sample_compare_b.csv' }],
    help: ['Chọn File A và File B, nhập cột khóa có ở cả hai file.', 'Kết quả: bản ghi chỉ có ở A, chỉ có ở B, và từng ô khác giá trị (khóa, cột, giá trị A/B).', S],
  }),
  'missing-record-finder': serverSpec('/api/quality/missing-records', [fileF(), sheetF, { name: 'column', label: 'Cột dãy số / ngày giờ', type: 'text', placeholder: 'ID' }, { name: 'step', label: 'Bước nhảy', type: 'text', half: true, placeholder: '1', hint: 'Số: bước nhảy (1, 5…). Ngày giờ: 1 = ngày, H = giờ, M = phút.' }], {
    sample: { column: 'ID', step: '1' }, sampleFiles: [{ label: 'File mẫu', href: 'sample_sequence.csv' }],
    help: ['Chọn cột là dãy số liên tục (mã phiếu, số thứ tự) hoặc ngày giờ.', 'Tool dựng dãy đầy đủ từ nhỏ nhất đến lớn nhất rồi liệt kê giá trị bị thiếu và độ phủ.', S],
  }),
  'outlier-detector': serverSpec('/api/quality/outliers', [fileF(), sheetF, { name: 'columns', label: 'Cột cần kiểm tra (để trống = mọi cột số)', type: 'text', placeholder: 'So_luong, Don_gia' },
    { name: 'method', label: 'Phương pháp', type: 'select', half: true, options: [{ value: 'iqr', label: 'IQR (Q1 − k·IQR, Q3 + k·IQR)' }, { value: 'zscore', label: 'Z-score (|z| > ngưỡng)' }] },
    { name: 'threshold', label: 'Ngưỡng k', type: 'number', half: true, step: 0.1, min: 0.1, hint: 'IQR thường 1.5; Z-score thường 3.' }], {
    defaults: { threshold: 1.5 }, sample: { columns: 'So_luong' }, sampleFiles: dirty,
    help: ['Chọn file và (tuỳ chọn) các cột số cần kiểm tra.', 'Đổi ngưỡng k để siết chặt hoặc nới lỏng.', 'Kết quả ghi rõ dòng Excel, giá trị và hướng (cao/thấp).', S],
  }),
}
