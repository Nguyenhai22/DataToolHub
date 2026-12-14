import type { ToolSpec } from '../../types'
import { parseCsv, toCsv } from '../../utils/format'

function countKeys(text: string, keys: string, delimiter: string, label: string) {
  let records: string[][]
  try {
    records = parseCsv(text.replace(/^\ufeff/, ''), delimiter, true)
  } catch (error) {
    throw new Error(`Bảng ${label}: ${(error as Error).message}`)
  }
  const [header, ...rows] = records
  if (!header) throw new Error(`Bảng ${label} chưa có tiêu đề.`)
  const columns = header.map((name) => name.trim())
  const names = keys.split(',').map((key) => key.trim())
  if (names.some((name) => !name) || new Set(names).size !== names.length) {
    throw new Error(`Nhập danh sách cột khóa khác nhau cho bảng ${label}.`)
  }
  const indices = names.map((name) => {
    const index = columns.indexOf(name)
    if (index === -1 || index !== columns.lastIndexOf(name)) {
      throw new Error(`Cột khóa “${name}” bị thiếu hoặc xuất hiện nhiều lần trong bảng ${label}.`)
    }
    return index
  })
  const counts = new Map<string, number>()
  let blanks = 0
  rows.forEach((row, index) => {
    if (row.length !== columns.length) throw new Error(`Bảng ${label}, bản ghi ${index + 2}: cần ${columns.length} cột, nhận được ${row.length}.`)
    const values = indices.map((i) => row[i])
    if (values.some((value) => value === '')) {
      blanks++
      return
    }
    const key = JSON.stringify(values)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  })
  return { counts, blanks, size: rows.length, arity: indices.length }
}

export const joinAudit: ToolSpec = {
  fields: [
    { name: 'left', label: 'Bảng A (CSV/TSV)', type: 'textarea', rows: 6, loadFile: true },
    { name: 'right', label: 'Bảng B (CSV/TSV)', type: 'textarea', rows: 6, loadFile: true },
    { name: 'leftKeys', label: 'Cột khóa bảng A', type: 'text', half: true },
    { name: 'rightKeys', label: 'Cột khóa bảng B', type: 'text', half: true },
    { name: 'delimiter', label: 'Dấu phân cách của hai bảng', type: 'select', options: [
      { value: ',', label: 'Dấu phẩy' }, { value: ';', label: 'Chấm phẩy' }, { value: '\t', label: 'Tab' },
    ] },
  ],
  sample: { left: 'customer_id,amount\n001,50\n001,30\n002,25\n003,90', right: 'id,segment\n001,A\n001,B\n002,C\n004,D', leftKeys: 'customer_id', rightKeys: 'id' },
  help: [
    'Nạp hai bảng có tiêu đề. Với khóa ghép, nhập tên cột cách nhau bằng dấu phẩy theo cùng thứ tự ở hai bảng.',
    'Khóa được so sánh chính xác dưới dạng chuỗi, giữ số 0 đầu, khoảng trắng và chữ hoa/thường. Ô rỗng trong khóa được coi là NULL.',
    'Dùng số dòng LEFT JOIN và cột “Dòng tăng trong LEFT JOIN” để tìm khóa có thể làm sai tổng báo cáo. Kết quả chỉ đếm số dòng, không tạo bảng JOIN.',
  ],
  run: (v) => {
    const a = countKeys(v.left, v.leftKeys, v.delimiter, 'A')
    const b = countKeys(v.right, v.rightKeys, v.delimiter, 'B')
    if (a.arity !== b.arity) throw new Error('Hai bảng phải có cùng số cột khóa.')
    let inner = 0, unmatchedA = a.blanks, unmatchedB = b.blanks, manyToMany = 0
    const relations=new Map<string,number[]>()
    const details: [string, number, number, number, number][] = []
    for (const key of new Set([...a.counts.keys(), ...b.counts.keys()])) {
      const left = a.counts.get(key) ?? 0
      const right = b.counts.get(key) ?? 0
      const matched = left * right
      const relation=!left?'Chỉ B':!right?'Chỉ A':(left===1?'1':'N')+':'+(right===1?'1':'N')
      const tally=relations.get(relation)??[0,0,0,0]
      relations.set(relation,[tally[0]+1,tally[1]+left,tally[2]+right,tally[3]+matched])
      inner += matched
      if (!right) unmatchedA += left
      if (!left) unmatchedB += right
      if (left > 1 && right > 1) manyToMany++
      if (left !== 1 || right !== 1) details.push([key, left, right, matched, left * Math.max(0, right - 1)])
    }
    details.sort((a, b) => b[4] - a[4] || b[3] - a[3])
    const columns = ['Khóa', 'Dòng A', 'Dòng B', 'Dòng INNER JOIN', 'Dòng tăng trong LEFT JOIN']
    return {
      stats: [
        ['Dòng bảng A', String(a.size)], ['Dòng bảng B', String(b.size)],
        ['INNER JOIN', String(inner)], ['LEFT JOIN', String(inner + unmatchedA)],
        ['FULL OUTER JOIN', String(inner + unmatchedA + unmatchedB)], ['Khóa nhiều–nhiều', String(manyToMany)],
        ['Dòng A không khớp', String(unmatchedA)], ['Dòng B không khớp', String(unmatchedB)],
        ['Dòng có khóa rỗng (A / B)', `${a.blanks} / ${b.blanks}`],
      ],
      tables: [{ title: 'Khóa trùng hoặc không khớp', columns, rows: details.slice(0, 200), total: details.length },{title:'Quan hệ khóa không rỗng',columns:['Quan hệ','Số khóa','Dòng A','Dòng B','INNER JOIN'],rows:[...relations].map(([k,v])=>[k,...v])}],
      download: { filename: 'join-audit.csv', blob: new Blob([toCsv(columns, details)], { type: 'text/csv;charset=utf-8' }) },
    }
  },
}

const types = new Set(['string', 'number', 'integer', 'boolean', 'object', 'array', 'null'])

function jsonType(value: unknown): string {
  if (value === null) return 'null'
  if (Array.isArray(value)) return 'array'
  return typeof value
}

export const ndjsonContract: ToolSpec = {
  fields: [
    { name: 'contract', label: 'Quy tắc trường cấp đầu', type: 'textarea', rows: 5, mono: true },
    { name: 'records', label: 'Dữ liệu NDJSON / JSON Lines', type: 'textarea', rows: 10, mono: true, loadFile: true },
    { name: 'strict', label: 'Báo lỗi nếu có trường ngoài quy tắc', type: 'checkbox' },
  ],
  sample: {
    contract: '{"event_id":"string","amount":"number","attempt":"integer?","tags":"array?"}',
    records: '{"event_id":"001","amount":25,"attempt":1}\n{"event_id":"002","amount":"12"}\n{"amount":8,"debug":true}\n{"event_id":"004","amount":9,"attempt":null}\n{"event_id":',
    strict: true,
  },
  help: [
    'Khai báo JSON theo dạng {"tên_trường":"kiểu"}. Các kiểu hỗ trợ: string, number, integer, boolean, object, array, null.',
    'Thêm ? sau kiểu nếu trường có thể vắng mặt. Trường có mặt vẫn phải đúng kiểu; null là kiểu riêng. Kiểu integer chỉ nhận số nguyên trong vùng an toàn của JavaScript.',
    'Mỗi dòng phải là một JSON object. Công cụ bỏ qua dòng trống, giữ số dòng gốc khi báo lỗi và cho tải toàn bộ báo cáo.',
  ],
  run: (v) => {
    let contract: unknown
    try { contract = JSON.parse(v.contract) } catch { throw new Error('Quy tắc phải là JSON hợp lệ.') }
    if (!contract || jsonType(contract) !== 'object') throw new Error('Quy tắc phải là JSON object.')
    const rules = Object.entries(contract).map(([field, rule]) => {
      const kind = typeof rule === 'string' ? rule.replace(/\?$/, '') : ''
      if (!types.has(kind)) throw new Error(`Kiểu của trường “${field}” không được hỗ trợ.`)
      return { field, kind, optional: rule.endsWith('?') }
    })
    if (!rules.length) throw new Error('Hãy khai báo ít nhất một trường.')
    const known = new Set(rules.map(({ field }) => field))
    const issues: [number, string, string, string][] = []
    let total = 0, failed = 0
    String(v.records).replace(/^\ufeff/, '').split(/\r?\n/).forEach((line, index) => {
      if (!line.trim()) return
      total++
      const before = issues.length
      let record: unknown
      try { record = JSON.parse(line) } catch {
        issues.push([index + 1, '', 'JSON sai cú pháp', 'object'])
        failed++
        return
      }
      if (jsonType(record) !== 'object') {
        issues.push([index + 1, '', jsonType(record), 'object'])
        failed++
        return
      }
      const fields = record as Record<string, unknown>
      for (const { field, kind, optional } of rules) {
        if (!Object.prototype.hasOwnProperty.call(fields, field)) {
          if (!optional) issues.push([index + 1, field, 'Thiếu trường', kind])
          continue
        }
        const value = fields[field]
        const actual = jsonType(value)
        const valid = kind === 'integer' ? Number.isSafeInteger(value) : actual === kind && (kind !== 'number' || Number.isFinite(value))
        if (!valid) issues.push([index + 1, field, actual === 'number' ? 'Số không đạt yêu cầu' : actual, kind])
      }
      if (v.strict) for (const field of Object.keys(fields)) {
        if (!known.has(field)) issues.push([index + 1, field, 'Trường ngoài quy tắc', ''])
      }
      if (issues.length > before) failed++
    })
    if (!total) throw new Error('Hãy nhập ít nhất một dòng dữ liệu.')
    const columns = ['Dòng gốc', 'Trường', 'Phát hiện', 'Kiểu yêu cầu']
    return {
      stats: [['Bản ghi', String(total)], ['Đạt', String(total - failed)], ['Không đạt', String(failed)], ['Lỗi', String(issues.length)]],
      tables: [{ title: 'Vi phạm quy tắc', columns, rows: issues.slice(0, 200), total: issues.length },{title:'Tần suất vi phạm',columns:['Trường','Số lỗi'],rows:[...issues.reduce((m,r)=>m.set(r[1],(m.get(r[1])??0)+1),new Map<string,number>())]}],
      download: { filename: 'ndjson-contract.csv', blob: new Blob([toCsv(columns, issues)], { type: 'text/csv;charset=utf-8' }) },
    }
  },
}
