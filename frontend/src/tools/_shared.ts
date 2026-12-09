import { postFiles } from '../services/toolServices'
import type { Field, ToolSpec } from '../types'

export const TABLE_ACCEPT = '.xlsx,.xlsm,.xls,.csv,.tsv,.txt,.log'

export const fileF = (multiple = false, label?: string, accept = TABLE_ACCEPT): Field => ({
  name: multiple ? 'files' : 'file',
  label: label ?? (multiple ? 'Các file dữ liệu' : 'File dữ liệu'),
  type: 'file', multiple, accept,
})
export const sheetF: Field = { name: 'sheet', label: 'Tên sheet (tùy chọn)', type: 'text', half: true, hint: 'Để trống = sheet đầu tiên. Bỏ qua với CSV.', placeholder: 'Sheet1' }
export const fmtF: Field = { name: 'fmt', label: 'Định dạng xuất', type: 'select', half: true, options: [{ value: 'xlsx', label: 'Excel (.xlsx)' }, { value: 'csv', label: 'CSV (UTF-8)' }] }

export function serverSpec(endpoint: string, fields: Field[], extra: Omit<ToolSpec, 'fields' | 'run'>): ToolSpec {
  return { fields, run: (v) => postFiles(endpoint, fields, v), actionLabel: 'Xử lý trên backend', ...extra }
}
