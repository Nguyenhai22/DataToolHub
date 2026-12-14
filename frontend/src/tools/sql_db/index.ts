import { repairField, repairCode, review } from '../repair'
import { format } from 'sql-formatter'
import type { Result, ToolSpec } from '../../types'
import { lines, parseCsv } from '../../utils/format'

type Lang = 'sql' | 'mysql' | 'postgresql' | 'transactsql' | 'sqlite' | 'bigquery' | 'mariadb'
const fmt = (sql: string, language: Lang = 'sql', keywordCase: 'upper' | 'lower' | 'preserve' = 'upper') => format(sql, { language, keywordCase, tabWidth: 4 })
const sqlOut = (text: string, extra: Partial<Result> = {}): Result => ({ text, textLang: 'sql', ...extra })
const quoteVal = (x: string) => {
  const s = x.trim()
  if (/^-?\d+(\.\d+)?$/.test(s) || /^(null|true|false|current_timestamp|now\(\))$/i.test(s) || /^'.*'$/s.test(s)) return s
  return `'${s.replace(/'/g, "''")}'`
}
const list = (t: string) => (t || '').split(/[,\n;\t]/).map((x) => x.trim()).filter(Boolean)

const formatter: ToolSpec = {
  live: true,
  fields: [
    { name: 'sql', label: 'Câu lệnh SQL', type: 'textarea', rows: 12, loadFile: true, placeholder: 'select a,b from t where x=1' },
    { name: 'dialect', label: 'Dialect', type: 'select', half: true, options: [{ value: 'sql', label: 'SQL chuẩn' }, { value: 'mysql', label: 'MySQL' }, { value: 'mariadb', label: 'MariaDB' }, { value: 'postgresql', label: 'PostgreSQL' }, { value: 'transactsql', label: 'SQL Server (T-SQL)' }, { value: 'sqlite', label: 'SQLite' }, { value: 'bigquery', label: 'BigQuery' }] },
    repairField,
    { name: 'kw', label: 'Từ khóa', type: 'select', half: true, options: [{ value: 'upper', label: 'IN HOA' }, { value: 'lower', label: 'chữ thường' }, { value: 'preserve', label: 'Giữ nguyên' }] },
  ],
  defaults:{repair:true},
  sample: { sql: "select o.id,c.name,sum(oi.qty*oi.price) as total from orders o inner join customers c on c.id=o.customer_id left join order_items oi on oi.order_id=o.id where o.status='DONE' and o.created_at>='2026-01-01' group by o.id,c.name having sum(oi.qty*oi.price)>1000 order by total desc limit 20;" },
  help: ['Dán câu lệnh SQL vào ô bên trái (hoặc “Mở file…” để nạp file .sql).', 'Chọn dialect đúng với CSDL để xử lý dấu nháy và từ khóa chính xác.', 'Kết quả cập nhật ngay – bấm Copy để dùng.'],
  run: (v) => {
    if (!String(v.sql).trim()) return {}
    const {code,changes}=v.repair?repairCode(v.sql,false,v.dialect):{code:v.sql,changes:[]}
    const warning=changes.length?['Đối chiếu tên bảng, điều kiện và dialect trước khi chạy. Công cụ không thực thi truy vấn.']:[]
    try { return sqlOut(fmt(code, v.dialect, v.kw),review(v.sql,changes,warning)) } catch (e) { throw new Error(`SQL không format được: ${(e as Error).message.split('\n')[0]}`) }
  },
}

const generator: ToolSpec = {
  live: true,
  fields: [
    { name: 'type', label: 'Loại câu lệnh', type: 'select', half: true, options: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].map((x) => ({ value: x, label: x })) },
    { name: 'table', label: 'Tên bảng', type: 'text', half: true, placeholder: 'customers' },
    { name: 'columns', label: 'Các cột (phân tách bằng dấu phẩy)', type: 'text', placeholder: 'id, name, email', showIf: (v) => v.type === 'SELECT' || v.type === 'INSERT', hint: 'SELECT: để trống = *.' },
    { name: 'values', label: 'Giá trị – mỗi dòng một bản ghi (phân tách bằng dấu phẩy)', type: 'textarea', rows: 5, placeholder: "1, Nguyễn Văn A, a@x.vn", showIf: (v) => v.type === 'INSERT' },
    { name: 'sets', label: 'Cột cần cập nhật – mỗi dòng “cột = giá trị”', type: 'textarea', rows: 4, placeholder: "status = DONE\nupdated_at = NOW()", showIf: (v) => v.type === 'UPDATE' },
    { name: 'where', label: 'Điều kiện WHERE', type: 'text', placeholder: "id = 10 AND status = 'NEW'", showIf: (v) => v.type !== 'INSERT' },
    { name: 'order', label: 'ORDER BY', type: 'text', half: true, placeholder: 'created_at DESC', showIf: (v) => v.type === 'SELECT' },
    { name: 'limit', label: 'LIMIT', type: 'number', half: true, min: 1, showIf: (v) => v.type === 'SELECT' },
    { name: 'allowNoWhere', label: 'Cho phép UPDATE/DELETE không có WHERE (nguy hiểm)', type: 'checkbox', showIf: (v) => v.type === 'UPDATE' || v.type === 'DELETE' },
  ],
  defaults: { type: 'SELECT' },
  sample: { type: 'SELECT', table: 'orders', columns: 'id, customer_id, total', where: "status = 'DONE'", order: 'created_at DESC', limit: 50 },
  help: ['Chọn loại câu lệnh rồi điền form – câu SQL được dựng và format ngay.', 'Giá trị chữ tự được đặt trong nháy đơn và escape; số, NULL, NOW() giữ nguyên.', 'UPDATE/DELETE thiếu WHERE sẽ bị chặn để tránh sửa/xóa toàn bảng.'],
  run: (v) => {
    const t = String(v.table ?? '').trim()
    if (!t) return {}
    const cols = list(v.columns), w = String(v.where ?? '').trim()
    let sql = ''
    if (v.type === 'SELECT') sql = `SELECT ${cols.length ? cols.join(', ') : '*'} FROM ${t}${w ? ` WHERE ${w}` : ''}${v.order ? ` ORDER BY ${v.order}` : ''}${v.limit ? ` LIMIT ${v.limit}` : ''};`
    else if (v.type === 'INSERT') {
      if (!cols.length) throw new Error('INSERT cần danh sách cột.')
      const rows = lines(v.values)
      if (!rows.length) throw new Error('INSERT cần ít nhất một dòng giá trị.')
      const body = rows.map((r, i) => { const c = parseCsv(r, ',')[0] ?? []; if (c.length !== cols.length) throw new Error(`Dòng giá trị ${i + 1} có ${c.length} giá trị nhưng khai báo ${cols.length} cột.`); return `(${c.map(quoteVal).join(', ')})` })
      sql = `INSERT INTO ${t} (${cols.join(', ')}) VALUES ${body.join(', ')};`
    } else if (v.type === 'UPDATE') {
      const sets = lines(v.sets).map((l, i) => { const k = l.indexOf('='); if (k < 1) throw new Error(`Dòng SET ${i + 1} phải có dạng “cột = giá trị”.`); return `${l.slice(0, k).trim()} = ${quoteVal(l.slice(k + 1))}` })
      if (!sets.length) throw new Error('UPDATE cần ít nhất một cột để cập nhật.')
      if (!w && !v.allowNoWhere) throw new Error('UPDATE thiếu WHERE – câu lệnh sẽ cập nhật TOÀN BỘ bảng. Nhập điều kiện hoặc tick “Cho phép…”.')
      sql = `UPDATE ${t} SET ${sets.join(', ')}${w ? ` WHERE ${w}` : ''};`
    } else {
      if (!w && !v.allowNoWhere) throw new Error('DELETE thiếu WHERE – câu lệnh sẽ xóa TOÀN BỘ bảng. Nhập điều kiện hoặc tick “Cho phép…”.')
      sql = `DELETE FROM ${t}${w ? ` WHERE ${w}` : ''};`
    }
    return sqlOut(fmt(sql))
  },
}

const joinBuilder: ToolSpec = {
  live: true,
  fields: [
    { name: 'from', label: 'Bảng chính (kèm alias)', type: 'text', placeholder: 'customers c' },
    { name: 'joins', label: 'Các JOIN – mỗi dòng “KIỂU | bảng alias | điều kiện”', type: 'textarea', rows: 5, placeholder: 'LEFT | orders o | c.id = o.customer_id', hint: 'KIỂU: INNER, LEFT, RIGHT, FULL, CROSS (CROSS không cần điều kiện).' },
    { name: 'select', label: 'Các cột SELECT', type: 'text', placeholder: 'c.id, c.name, o.total' },
    { name: 'where', label: 'WHERE (tuỳ chọn)', type: 'text', placeholder: "o.status = 'DONE'" },
  ],
  sample: { from: 'customers c', joins: 'LEFT | orders o | c.id = o.customer_id\nLEFT | order_items oi | oi.order_id = o.id\nINNER | products p | p.id = oi.product_id', select: 'c.name, o.id AS order_id, p.name AS product, oi.qty', where: "o.status = 'DONE'" },
  help: ['Nhập bảng chính và các bảng cần JOIN theo dạng “KIỂU | bảng alias | điều kiện”.', 'Cột SELECT để trống sẽ dùng *.', 'Sai kiểu JOIN hoặc thiếu điều kiện ON sẽ báo đúng dòng.'],
  run: (v) => {
    if (!String(v.from).trim()) return {}
    const parts = lines(v.joins).map((l, i) => {
      const p = l.split('|').map((x) => x.trim()), type = (p[0] || '').toUpperCase()
      if (!['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS'].includes(type)) throw new Error(`JOIN dòng ${i + 1}: kiểu “${p[0]}” không hợp lệ (INNER, LEFT, RIGHT, FULL, CROSS).`)
      if (!p[1]) throw new Error(`JOIN dòng ${i + 1}: thiếu tên bảng.`)
      if (type !== 'CROSS' && !p[2]) throw new Error(`JOIN dòng ${i + 1}: thiếu điều kiện ON.`)
      return type === 'CROSS' ? `CROSS JOIN ${p[1]}` : `${type} JOIN ${p[1]} ON ${p[2]}`
    })
    return sqlOut(fmt(`SELECT ${String(v.select).trim() || '*'} FROM ${v.from.trim()} ${parts.join(' ')}${String(v.where).trim() ? ` WHERE ${v.where.trim()}` : ''};`))
  },
}

const snake = (s: string, i: number) => (s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || `cot_${i + 1}`)
const createTable: ToolSpec = {
  live: true,
  fields: [
    { name: 'csv', label: 'Dữ liệu CSV (dòng đầu là tiêu đề)', type: 'textarea', rows: 9, loadFile: true, placeholder: 'ma_sp,ten,so_luong,don_gia,ngay\nA1,Poster,10,12.5,2026-01-05', hint: 'Excel: hãy lưu sang CSV hoặc dùng tool “Excel to CSV”.' },
    { name: 'table', label: 'Tên bảng', type: 'text', half: true, placeholder: 'san_pham' },
    { name: 'dialect', label: 'CSDL', type: 'select', half: true, options: [{ value: 'mysql', label: 'MySQL' }, { value: 'postgresql', label: 'PostgreSQL' }, { value: 'sqlserver', label: 'SQL Server' }] },
    { name: 'pk', label: 'Thêm cột id tự tăng làm khóa chính', type: 'checkbox' },
  ],
  sample: { csv: 'ma_sp,Tên sản phẩm,so_luong,don_gia,ngay_nhap,thoi_gian,dat\nA001,Poster A3,120,35000.5,2026-01-05,2026-01-05 08:30:00,true\nA002,Decal 10x10,80,12000,2026-01-06,2026-01-06 09:10:00,false\nA003,Tem UV,,8500,2026-01-07,2026-01-07 10:00:00,true', table: 'san_pham', dialect: 'mysql', pk: true },
  help: ['Dán CSV (hoặc “Mở file…”). Tool đọc tối đa 1000 dòng để suy luận kiểu dữ liệu.', 'Cột có ô trống sẽ là NULL; cột đầy đủ là NOT NULL.', 'Kiểu: INT/BIGINT, DECIMAL, DATE, DATETIME/TIMESTAMP, BOOLEAN, VARCHAR(n), TEXT.'],
  run: (v) => {
    const rows = parseCsv(String(v.csv ?? '').trim())
    if (rows.length < 1) return {}
    const head = rows[0], data = rows.slice(1, 1001)
    const names = head.map(snake)
    const dup = names.find((n, i) => names.indexOf(n) !== i)
    if (dup) throw new Error(`Tên cột “${dup}” bị trùng sau khi chuẩn hóa – hãy đổi tên cột tiêu đề.`)
    const d = v.dialect as string
    const T = { int: d === 'postgresql' ? 'INTEGER' : 'INT', big: 'BIGINT', dec: 'DECIMAL(18,4)', date: 'DATE', dt: d === 'postgresql' ? 'TIMESTAMP' : d === 'sqlserver' ? 'DATETIME2' : 'DATETIME', bool: d === 'postgresql' ? 'BOOLEAN' : d === 'sqlserver' ? 'BIT' : 'TINYINT(1)', text: d === 'sqlserver' ? 'NVARCHAR(MAX)' : 'TEXT' }
    const defs = head.map((_, c) => {
      const vals = data.map((r, i) => (r.length > c ? r[c].trim() : (() => { throw new Error(`Dòng dữ liệu ${i + 2} có ${r.length} cột, tiêu đề có ${head.length} cột.`) })())).filter((x, _i, a) => x !== '' || a.length >= 0)
      const nonEmpty = vals.filter((x) => x !== ''), nullable = nonEmpty.length < vals.length
      let type: string
      if (!nonEmpty.length) type = d === 'sqlserver' ? 'NVARCHAR(255)' : 'VARCHAR(255)'
      else if (nonEmpty.every((x) => /^-?\d+$/.test(x) && !/^-?0\d/.test(x))) type = nonEmpty.some((x) => Math.abs(Number(x)) > 2147483647) ? T.big : T.int
      else if (nonEmpty.every((x) => /^-?\d+([.,]\d+)?$/.test(x) && !/^-?0\d/.test(x))) type = T.dec
      else if (nonEmpty.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))) type = T.date
      else if (nonEmpty.every((x) => /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(x))) type = T.dt
      else if (nonEmpty.every((x) => /^(true|false|yes|no)$/i.test(x))) type = T.bool
      else { const mx = Math.max(...nonEmpty.map((x) => x.length)); const n = [20, 50, 100, 255, 500, 1000].find((k) => mx * 1.5 <= k); type = n ? `${d === 'sqlserver' ? 'NVARCHAR' : 'VARCHAR'}(${n})` : T.text }
      return `    ${names[c]} ${type}${nullable ? ' NULL' : ' NOT NULL'}`
    })
    const t = String(v.table || 'ten_bang').trim()
    const idCol = d === 'postgresql' ? '    id SERIAL PRIMARY KEY' : d === 'sqlserver' ? '    id INT IDENTITY(1,1) PRIMARY KEY' : '    id INT AUTO_INCREMENT PRIMARY KEY'
    return sqlOut(`CREATE TABLE ${t} (\n${[...(v.pk ? [idCol] : []), ...defs].join(',\n')}\n);`, { stats: [['Số cột', String(head.length)], ['Dòng dùng để suy luận', String(data.length)]] })
  },
}

const dupFinder: ToolSpec = {
  live: true,
  fields: [
    { name: 'table', label: 'Tên bảng', type: 'text', half: true, placeholder: 'orders' }, { name: 'columns', label: 'Cột xác định trùng', type: 'text', half: true, placeholder: 'customer_id, order_date' },
    { name: 'id', label: 'Cột khóa chính (để sinh câu lệnh xóa trùng)', type: 'text', placeholder: 'id' },
  ],
  sample: { table: 'orders', columns: 'customer_id, order_date', id: 'id' },
  help: ['Nhập bảng và các cột dùng để xác định bản ghi trùng.', 'Nhận 3 câu lệnh: đếm nhóm trùng, liệt kê chi tiết, và (nếu có cột khóa chính) câu xóa các bản sao – hãy SELECT kiểm tra trước khi chạy DELETE.'],
  run: (v) => {
    const t = String(v.table).trim(), cols = list(v.columns)
    if (!t || !cols.length) return {}
    const c = cols.join(', '), id = String(v.id).trim()
    const parts = [`-- 1) Nhóm bản ghi trùng\nSELECT ${c}, COUNT(*) AS so_lan FROM ${t} GROUP BY ${c} HAVING COUNT(*) > 1 ORDER BY so_lan DESC;`,
      `-- 2) Chi tiết các dòng trùng\nSELECT t.* FROM ${t} t INNER JOIN (SELECT ${c} FROM ${t} GROUP BY ${c} HAVING COUNT(*) > 1) d ON ${cols.map((k) => `t.${k} = d.${k}`).join(' AND ')} ORDER BY ${cols.map((k) => `t.${k}`).join(', ')};`]
    if (id) parts.push(`-- 3) Các bản sao sẽ bị xóa (giữ dòng có ${id} nhỏ nhất)\nSELECT * FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ${c} ORDER BY ${id}) AS rn FROM ${t}) x WHERE rn > 1;\n-- Sau khi kiểm tra kết quả ở trên mới chạy:\n-- DELETE FROM ${t} WHERE ${id} IN (SELECT ${id} FROM (SELECT ${id}, ROW_NUMBER() OVER (PARTITION BY ${c} ORDER BY ${id}) AS rn FROM ${t}) x WHERE rn > 1);`)
    return sqlOut(parts.map((p) => { const [cm, ...rest] = p.split('\n'); return `${cm}\n${rest.filter((r) => r.startsWith('--')).join('\n')}${rest.filter((r) => r.startsWith('--')).length ? '\n' : ''}${fmt(rest.filter((r) => !r.startsWith('--')).join('\n'))}` }).join('\n\n'))
  },
}

function splitTop(s: string): string[] {
  const out: string[] = []; let d = 0, cur = '', q = ''
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = ''; continue }
    if (ch === "'" || ch === '"' || ch === '`') { q = ch; cur += ch; continue }
    if (ch === '(') d++; if (ch === ')') d--
    if (ch === ',' && d === 0) { out.push(cur); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out.map((x) => x.trim()).filter(Boolean)
}
const unq = (s: string) => s.replace(/^[`"[]|[`"\]]$/g, '').replace(/[`"\]]/g, '')

const schemaViewer: ToolSpec = {
  live: true,
  fields: [{ name: 'ddl', label: 'Câu lệnh CREATE TABLE (một hoặc nhiều bảng)', type: 'textarea', rows: 14, loadFile: true }],
  sample: { ddl: "CREATE TABLE customers (\n  id INT AUTO_INCREMENT PRIMARY KEY,\n  name VARCHAR(100) NOT NULL,\n  email VARCHAR(255) NULL,\n  created_at DATETIME DEFAULT CURRENT_TIMESTAMP\n);\n\nCREATE TABLE orders (\n  id INT NOT NULL,\n  customer_id INT NOT NULL,\n  total DECIMAL(18,2) DEFAULT 0,\n  status VARCHAR(20) DEFAULT 'NEW',\n  PRIMARY KEY (id),\n  FOREIGN KEY (customer_id) REFERENCES customers(id)\n);" },
  help: ['Dán một hoặc nhiều câu CREATE TABLE (xuất từ MySQL, PostgreSQL, SQL Server…).', 'Bảng kết quả liệt kê từng trường: kiểu, NULL, mặc định, khóa chính/ngoại.', 'Chỉ đọc DDL dán vào – không kết nối tới cơ sở dữ liệu.'],
  run: (v) => {
    const sql = String(v.ddl ?? '').replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    if (!sql.trim()) return {}
    const re = /create\s+(?:or\s+replace\s+)?(?:temporary\s+)?table\s+(?:if\s+not\s+exists\s+)?([`"[\]\w.]+)\s*\(/gi
    const rows: any[][] = []; let m: RegExpExecArray | null, tables = 0
    while ((m = re.exec(sql))) {
      let depth = 1, i = re.lastIndex
      while (i < sql.length && depth) { if (sql[i] === '(') depth++; else if (sql[i] === ')') depth--; i++ }
      if (depth) throw new Error(`Bảng ${m[1]}: thiếu dấu ngoặc đóng “)”.`)
      tables++
      const name = unq(m[1]), cols: any[][] = [], pks = new Set<string>(), fks = new Map<string, string>()
      for (const part of splitTop(sql.slice(re.lastIndex, i - 1))) {
        let k = part.match(/^(?:constraint\s+\S+\s+)?primary\s+key\s*\(([^)]*)\)/i)
        if (k) { k[1].split(',').forEach((x) => pks.add(unq(x.trim().split(/\s/)[0]))); continue }
        k = part.match(/^(?:constraint\s+\S+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+([`"[\]\w.]+)\s*\(([^)]*)\)/i)
        if (k) { fks.set(unq(k[1].trim()), `${unq(k[2])}(${k[3].trim()})`); continue }
        if (/^(unique|key|index|constraint|check|fulltext|foreign|primary)\b/i.test(part)) continue
        const c = part.match(/^([`"[\]\w]+)\s+([\w]+(?:\s*\([^)]*\))?(?:\s+unsigned)?)(.*)$/is)
        if (!c) continue
        const rest = c[3], ref = rest.match(/references\s+([`"[\]\w.]+)\s*\(([^)]*)\)/i), def = rest.match(/default\s+('(?:[^']|'')*'|\([^)]*\)|[^\s,]+)/i)
        if (/primary\s+key/i.test(rest)) pks.add(unq(c[1]))
        if (ref) fks.set(unq(c[1]), `${unq(ref[1])}(${ref[2].trim()})`)
        cols.push([unq(c[1]), c[2].trim().toUpperCase(), /not\s+null/i.test(rest) || /primary\s+key/i.test(rest) ? 'NOT NULL' : 'NULL', def ? def[1] : '', /auto_increment|identity|serial/i.test(rest + c[2]) ? 'tự tăng' : ''])
      }
      cols.forEach((c, idx) => rows.push([name, idx + 1, c[0], c[1], c[2], c[3], [pks.has(c[0]) ? 'PK' : '', fks.has(c[0]) ? `FK → ${fks.get(c[0])}` : '', c[4]].filter(Boolean).join(', ')]))
    }
    if (!tables) throw new Error('Không tìm thấy câu lệnh CREATE TABLE nào. Dạng cần có: CREATE TABLE ten_bang ( ... );')
    return { stats: [['Số bảng', String(tables)], ['Tổng số trường', String(rows.length)]], tables: [{ title: 'Cấu trúc bảng', columns: ['Bảng', '#', 'Trường', 'Kiểu', 'NULL', 'Mặc định', 'Khóa / Ghi chú'], rows }] }
  },
}

const KNOWN = ['select', 'insert', 'update', 'delete', 'with', 'create', 'alter', 'drop', 'truncate', 'merge', 'set', 'use', 'declare', 'begin', 'commit', 'rollback', 'exec', 'execute', 'call', 'show', 'describe', 'desc', 'explain', 'replace', 'grant', 'revoke', 'if', 'print']
const TYPOS: Record<string, string> = { slect: 'SELECT', selct: 'SELECT', selec: 'SELECT', form: 'FROM', frm: 'FROM', wehre: 'WHERE', wher: 'WHERE', whre: 'WHERE', grop: 'GROUP', gruop: 'GROUP', ordr: 'ORDER', oder: 'ORDER', inner_join: 'INNER JOIN', limt: 'LIMIT', distint: 'DISTINCT', havin: 'HAVING' }
const lev = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length] }

const analyzer: ToolSpec = {
  live: true,
  fields: [{ name: 'sql', label: 'Câu truy vấn cần kiểm tra', type: 'textarea', rows: 12, loadFile: true }],
  sample: { sql: "SELCT * FROM orders o, customers c\nWHERE YEAR(o.created_at) = 2026 AND c.name LIKE '%an' AND o.note = NULL\n  AND o.id NOT IN (SELECT order_id FROM cancelled);\n\nDELETE FROM order_items;\nSELECT id, FROM products;" },
  help: ['Dán một hoặc nhiều câu SQL.', 'Tool kiểm tra: ngoặc/nháy, từ khóa gõ sai, SELECT *, UPDATE/DELETE thiếu WHERE, = NULL, LIKE bắt đầu bằng %, hàm bọc cột trong WHERE, NOT IN subquery, JOIN kiểu dấu phẩy, dấu phẩy thừa.', 'Đây là kiểm tra quy tắc cơ bản, không thay thế việc chạy EXPLAIN trên CSDL thật.'],
  run: (v) => {
    const src = String(v.sql ?? '')
    if (!src.trim()) return {}
    const issues: [string, number, string][] = []
    const lineOf = (i: number) => src.slice(0, i).split('\n').length
    // bỏ comment, che chuỗi (giữ nguyên độ dài để tính dòng đúng)
    let noC = '', masked = '', q = '', i = 0, qStart = 0
    while (i < src.length) {
      const ch = src[i], nx = src[i + 1]
      if (!q && ch === '-' && nx === '-') { while (i < src.length && src[i] !== '\n') { noC += ' '; masked += ' '; i++ } continue }
      if (!q && ch === '/' && nx === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; for (; i < end; i++) { const c = src[i] === '\n' ? '\n' : ' '; noC += c; masked += c } if (e < 0) issues.push(['Lỗi', lineOf(i), 'Comment /* … */ chưa được đóng.']); continue }
      if (q) { noC += ch; masked += ch === '\n' ? '\n' : ' '; if (ch === q) { if (nx === q) { noC += nx; masked += ' '; i++ } else q = '' } i++; continue }
      if (ch === "'" || ch === '"') { q = ch; qStart = i; noC += ch; masked += ' '; i++; continue }
      noC += ch; masked += ch; i++
    }
    if (q) issues.push(['Lỗi', lineOf(qStart), `Chuỗi mở bằng ${q} chưa được đóng.`])
    let depth = 0
    for (let k = 0; k < masked.length; k++) { if (masked[k] === '(') depth++; else if (masked[k] === ')') { depth--; if (depth < 0) { issues.push(['Lỗi', lineOf(k), 'Dấu “)” thừa – không có “(” tương ứng.']); depth = 0 } } }
    if (depth > 0) issues.push(['Lỗi', lineOf(masked.length), `Thiếu ${depth} dấu “)” đóng ngoặc.`])
    // theo từng câu lệnh
    let off = 0
    for (const stmt of masked.split(';')) {
      const m = stmt.match(/\S/)
      if (m) {
        const start = off + (m.index ?? 0), first = stmt.trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z_]/g, '')
        if (first && !KNOWN.includes(first)) { const best = KNOWN.map((k) => [k, lev(first, k)] as const).sort((a, b) => a[1] - b[1])[0]; issues.push(['Lỗi', lineOf(start), best[1] <= 2 ? `Câu lệnh bắt đầu bằng “${first.toUpperCase()}” – có phải ${best[0].toUpperCase()}?` : `Câu lệnh bắt đầu bằng từ không nhận diện được: “${first.toUpperCase()}”.`]) }
        if (/^\s*(update|delete)\b/i.test(stmt) && !/\bwhere\b/i.test(stmt)) issues.push(['Lỗi', lineOf(start), `${/^\s*update/i.test(stmt) ? 'UPDATE' : 'DELETE'} không có WHERE – sẽ tác động TOÀN BỘ bảng.`])
      }
      off += stmt.length + 1
    }
    const each = (re: RegExp, text: string, fn: (m: RegExpExecArray) => [string, string]) => { let x: RegExpExecArray | null; const r = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); while ((x = r.exec(text))) { const [lv, msg] = fn(x); issues.push([lv, lineOf(x.index), msg]) } }
    each(/\b[a-z_]+\b/i, masked, (m) => (TYPOS[m[0].toLowerCase()] ? ['Lỗi', `“${m[0]}” có vẻ gõ sai – ý bạn là ${TYPOS[m[0].toLowerCase()]}?`] : ['', '']))
    for (let k = issues.length - 1; k >= 0; k--) if (!issues[k][0]) issues.splice(k, 1)
    each(/\bselect\s+(distinct\s+)?\*/i, masked, () => ['Cảnh báo', 'SELECT * lấy mọi cột – nên liệt kê cột cần dùng để nhanh và ổn định hơn.'])
    each(/\b(where|and|or|on)\b[^;]*?(!=|<>|=)\s*null\b/i, masked, () => ['Lỗi', 'So sánh với NULL phải dùng IS NULL / IS NOT NULL (= NULL luôn cho kết quả không xác định).'])
    each(/\blike\s+(['"])%/i, noC, () => ['Cảnh báo', 'LIKE bắt đầu bằng % không dùng được index → quét toàn bảng.'])
    each(/\bwhere\b[^;]*?\b(date|year|month|day|upper|lower|trim|cast|convert|substring|substr|isnull|coalesce|ifnull)\s*\(\s*[\w.`"[\]]+/i, masked, (m) => ['Gợi ý', `Hàm ${m[1].toUpperCase()}() bọc quanh cột trong WHERE làm mất tác dụng index – hãy so sánh theo khoảng giá trị.`])
    each(/\bnot\s+in\s*\(\s*select\b/i, masked, () => ['Cảnh báo', 'NOT IN (subquery) trả sai nếu subquery có NULL – nên dùng NOT EXISTS.'])
    each(/\bfrom\s+[\w.`"[\]]+(?:\s+(?:as\s+)?\w+)?\s*,\s*[\w.`"[\]]+/i, masked, () => ['Gợi ý', 'JOIN kiểu dấu phẩy (FROM a, b) dễ gây tích Descartes – nên dùng INNER JOIN … ON.'])
    each(/,\s*(from|where|group\s+by|order\s+by|having|limit)\b/i, masked, (m) => ['Lỗi', `Dấu phẩy thừa trước ${m[1].toUpperCase()}.`])
    issues.sort((a, b) => a[1] - b[1])
    const rows = issues.map(([lv, ln, msg]) => [lv, ln, msg])
    const n = (l: string) => String(rows.filter((r) => r[0] === l).length)
    return { stats: [['Lỗi', n('Lỗi')], ['Cảnh báo', n('Cảnh báo')], ['Gợi ý', n('Gợi ý')]], warnings: rows.length ? [] : [], text: rows.length ? undefined : '✓ Không phát hiện vấn đề nào theo các quy tắc cơ bản.', tables: rows.length ? [{ title: 'Kết quả kiểm tra', columns: ['Mức', 'Dòng', 'Nội dung'], rows }] : [] }
  },
}

const inGen: ToolSpec = {
  live: true,
  fields: [
    { name: 'input', label: 'Danh sách giá trị (mỗi dòng/ô một giá trị, dán trực tiếp từ Excel)', type: 'textarea', rows: 10 },
    { name: 'quote', label: 'Kiểu giá trị', type: 'select', half: true, options: [{ value: 'auto', label: 'Tự nhận (số không nháy, chữ có nháy)' }, { value: 'string', label: 'Luôn là chuỗi (có nháy)' }, { value: 'number', label: 'Luôn là số (không nháy)' }] },
    { name: 'chunk', label: 'Tách mỗi nhóm tối đa (0 = không tách)', type: 'number', half: true, min: 0, hint: 'Oracle giới hạn 1000 giá trị mỗi IN.' },
    { name: 'unique', label: 'Loại giá trị trùng', type: 'checkbox' }, { name: 'upper', label: 'Chuyển thành CHỮ HOA', type: 'checkbox' },
    { name: 'prefix', label: 'Tiền tố (tuỳ chọn)', type: 'text', placeholder: 'ma_sp' },
  ],
  defaults: { unique: true, chunk: 0, quote: 'auto' },
  sample: { input: 'A001\nA002\nA003\nA002\nO\'Brien\n\nB100', quote: 'string', prefix: 'ma_sp' },
  help: ['Dán cột dữ liệu từ Excel hoặc danh sách ngăn cách bằng dấu phẩy/xuống dòng.', 'Dấu nháy đơn trong giá trị được escape tự động (O\'Brien → \'O\'\'Brien\').', 'Có tiền tố, kết quả là “ma_sp IN (…)” sẵn để dán vào WHERE.'],
  run: (v) => {
    let items = String(v.input ?? '').split(/[\r\n\t,;]+/).map((x) => x.trim()).filter(Boolean)
    if (!items.length) return {}
    if (v.upper) items = items.map((x) => x.toUpperCase())
    const before = items.length
    if (v.unique) items = [...new Set(items)]
    if (v.quote === 'number') { const bad = items.find((x) => !/^-?\d+(\.\d+)?$/.test(x)); if (bad) throw new Error(`“${bad}” không phải số nhưng bạn chọn kiểu “Luôn là số”.`) }
    const q = (x: string) => (v.quote === 'number' || (v.quote === 'auto' && /^-?\d+(\.\d+)?$/.test(x) && !/^-?0\d/.test(x)) ? x : `'${x.replace(/'/g, "''")}'`)
    const size = Number(v.chunk) > 0 ? Number(v.chunk) : items.length
    const out: string[] = []
    for (let i = 0; i < items.length; i += size) out.push(`${v.prefix ? `${v.prefix} ` : ''}IN (${items.slice(i, i + size).map(q).join(', ')})`)
    return sqlOut(out.join(v.prefix ? '\n OR ' : '\n'), { stats: [['Giá trị nhập', String(before)], ['Sau xử lý', String(items.length)], ['Số nhóm IN', String(out.length)]] })
  },
}

export const sqlSpecs: Record<string, ToolSpec> = {
  'sql-formatter': formatter, 'sql-generator': generator, 'sql-join-builder': joinBuilder, 'create-table-generator': createTable,
  'sql-duplicate-finder': dupFinder, 'schema-viewer': schemaViewer, 'sql-query-analyzer': analyzer, 'sql-in-generator': inGen,
}
