export const WORKFLOWS = [
  {
    id: 'da',
    title: 'Data Analyst',
    description: 'Từ dữ liệu nguồn đến báo cáo Power BI.',
    steps: [
      ['csv-merger', 'Gộp dữ liệu nguồn'],
      ['data-profiler', 'Khảo sát dữ liệu'],
      ['duplicate-remover', 'Loại bản ghi trùng'],
      ['join-cardinality-audit', 'Phát hiện JOIN làm tăng dòng'],
      ['calendar-table-generator', 'Tạo bảng ngày'],
      ['dax-generator', 'Tạo chỉ số báo cáo'],
    ],
  },
  {
    id: 'de',
    title: 'Data Engineer',
    description: 'Chuẩn bị dữ liệu đầu vào và kiểm tra kết quả pipeline.',
    steps: [
      ['ndjson-validator', 'Kiểm tra dữ liệu JSON Lines'],
      ['ndjson-contract-checker', 'Kiểm tra dữ liệu theo quy tắc pipeline'],
      ['create-table-generator', 'Tạo schema từ CSV'],
      ['duplicate-checker', 'Kiểm tra khóa trùng'],
      ['data-compare', 'Đối soát đầu vào và đầu ra'],
      ['cron-generator', 'Chuẩn bị lịch chạy'],
    ],
  },
] as const
