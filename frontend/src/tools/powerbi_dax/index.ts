import {repairField,repairCode,review} from '../repair'
import type { Field, ToolSpec } from '../../types'
import { pad, ymd } from '../../utils/format'
import { checkDax, docDax, formatDax, tokenize } from './dax'

const daxOut = (text: string) => ({ text, textLang: 'dax' })

const daxFormatter: ToolSpec = {
  live: true,
  fields: [{ name: 'code', label: 'Công thức DAX', type: 'textarea', rows: 12, loadFile: true }, repairField, { name: 'width', label: 'Độ rộng dòng tối đa', type: 'number', half: true, min: 30, max: 160 }, { name: 'upper', label: 'Tên hàm viết HOA', type: 'checkbox', half: true }],
  defaults: { width: 60,repair:true },
  sample: { code: 'Doanh thu YoY % = VAR _Hien_tai = SUMX(Sales, Sales[Qty]*Sales[Price]) VAR _Nam_truoc = CALCULATE(SUMX(Sales, Sales[Qty]*Sales[Price]), SAMEPERIODLASTYEAR(DimDate[Date])) RETURN DIVIDE(_Hien_tai - _Nam_truoc, _Nam_truoc, 0)' },
  help: ['Dán measure hoặc cột tính toán DAX (nhiều measure cách nhau một dòng trống).', 'Công thức được ngắt dòng theo cấu trúc hàm khi vượt độ rộng; VAR/RETURN tách dòng riêng.', 'Bật sửa lỗi để khôi phục dấu ngoặc, toán tử, tên hàm và dấu phân cách. Kiểm tra lại tên trường trong mô hình Power BI.'],
  run: (v) => {
    if(!String(v.code??'').trim())return {}
    const {code,changes}=v.repair?repairCode(v.code,true):{code:String(v.code),changes:[]}
    const issues=checkDax(code)
    const error=issues.find(r=>r[0]==='Lỗi')
    if(error)throw Error('Dòng '+error[1]+', cột '+error[2]+' · '+error[3])
    const warnings=issues.filter(r=>r[0]==='Cảnh báo'&&!r[3].includes('==')).map(r=>'Dòng '+r[1]+' · '+r[3])
    const keep=tokenize(code).toks.some(t=>t.k==='cm'||t.v.includes('\n\n'))
    if(keep)warnings.push('Giữ bố cục để bảo toàn chú thích và chuỗi nhiều dòng.')
    return {...daxOut(keep?code:formatDax(code, Number(v.width)||60,!!v.upper)),...review(v.code,changes,[...new Set(warnings)].slice(0,10))}
  },
}

const T = [
  ['total', 'Tổng (SUM)'], ['avg', 'Trung bình (AVERAGE)'], ['count', 'Đếm dòng (COUNTROWS)'], ['distinct', 'Đếm duy nhất (DISTINCTCOUNT)'], ['ytd', 'Lũy kế năm (YTD)'], ['mtd', 'Lũy kế tháng (MTD)'], ['qtd', 'Lũy kế quý (QTD)'],
  ['sply', 'Cùng kỳ năm trước'], ['yoy', 'Tăng trưởng YoY %'], ['mom', 'Tăng trưởng MoM %'], ['pct', '% trên tổng'], ['running', 'Lũy kế (Running total)'], ['topn', 'Top N'], ['calc', 'CALCULATE có bộ lọc'], ['div', 'Chia an toàn (DIVIDE)'],
].map(([value, label]) => ({ value, label }))
const daxGen: ToolSpec = {
  live: true,
  fields: [
    { name: 'tpl', label: 'Mẫu công thức', type: 'select', options: T },
    { name: 'name', label: 'Tên measure', type: 'text', half: true, placeholder: 'Doanh thu' },
    { name: 'table', label: 'Bảng dữ liệu', type: 'text', half: true, placeholder: 'Sales' },
    { name: 'col', label: 'Cột giá trị', type: 'text', half: true, placeholder: 'Amount', showIf: (v) => ['total', 'avg', 'distinct', 'topn'].includes(v.tpl) },
    { name: 'dcol', label: 'Cột ngày của bảng Date', type: 'text', half: true, placeholder: 'DimDate[Date]', showIf: (v) => ['ytd', 'mtd', 'qtd', 'sply', 'yoy', 'mom', 'running'].includes(v.tpl) },
    { name: 'base', label: 'Measure nền', type: 'text', half: true, placeholder: '[Doanh thu]', showIf: (v) => ['ytd', 'mtd', 'qtd', 'sply', 'yoy', 'mom', 'pct', 'running', 'calc', 'topn'].includes(v.tpl) },
    { name: 'filter', label: 'Điều kiện lọc', type: 'text', placeholder: 'Sales[Status] = "OK"', showIf: (v) => v.tpl === 'calc' },
    { name: 'group', label: 'Cột nhóm', type: 'text', half: true, placeholder: 'Product[Name]', showIf: (v) => ['pct', 'topn'].includes(v.tpl) },
    { name: 'n', label: 'N', type: 'number', half: true, min: 1, showIf: (v) => v.tpl === 'topn' },
    { name: 'num', label: 'Tử số', type: 'text', half: true, placeholder: '[Doanh thu]', showIf: (v) => v.tpl === 'div' }, { name: 'den', label: 'Mẫu số', type: 'text', half: true, placeholder: '[Chi phí]', showIf: (v) => v.tpl === 'div' },
  ],
  defaults: { tpl: 'total', n: 10 },
  sample: { tpl: 'yoy', name: 'Doanh thu YoY %', dcol: 'DimDate[Date]', base: '[Doanh thu]' },
  help: ['Chọn mẫu, điền bảng/cột/measure nền – công thức DAX được dựng và format ngay.', 'Mẫu thời gian (YTD, YoY…) yêu cầu bảng Date đã đánh dấu “Mark as date table”.'],
  run: (v) => {
    const n = String(v.name || 'Measure mới').trim(), t = String(v.table || 'Table').trim(), c = String(v.col || 'Column').trim()
    const d = String(v.dcol || 'DimDate[Date]').trim(), b = String(v.base || '[Measure]').trim(), g = String(v.group || `${t}[Group]`).trim()
    const col = `${t}[${c}]`
    const e: Record<string, string> = {
      total: `SUM ( ${col} )`, avg: `AVERAGE ( ${col} )`, count: `COUNTROWS ( ${t} )`, distinct: `DISTINCTCOUNT ( ${col} )`,
      ytd: `TOTALYTD ( ${b}, ${d} )`, mtd: `TOTALMTD ( ${b}, ${d} )`, qtd: `TOTALQTD ( ${b}, ${d} )`, sply: `CALCULATE ( ${b}, SAMEPERIODLASTYEAR ( ${d} ) )`,
      yoy: `VAR _Hien_tai = ${b}\nVAR _Nam_truoc = CALCULATE ( ${b}, SAMEPERIODLASTYEAR ( ${d} ) )\nRETURN\n    DIVIDE ( _Hien_tai - _Nam_truoc, _Nam_truoc )`,
      mom: `VAR _Hien_tai = ${b}\nVAR _Thang_truoc = CALCULATE ( ${b}, DATEADD ( ${d}, -1, MONTH ) )\nRETURN\n    DIVIDE ( _Hien_tai - _Thang_truoc, _Thang_truoc )`,
      pct: `DIVIDE ( ${b}, CALCULATE ( ${b}, ALLSELECTED ( ${g} ) ) )`,
      running: `CALCULATE ( ${b}, FILTER ( ALL ( ${d.replace(/\[.*$/, '')} ), ${d} <= MAX ( ${d} ) ) )`,
      topn: `CALCULATE ( ${b}, TOPN ( ${v.n || 10}, ALLSELECTED ( ${g} ), ${b}, DESC ) )`,
      calc: `CALCULATE ( ${b}, ${v.filter || `${t}[Status] = "OK"`} )`,
      div: `DIVIDE ( ${v.num || '[Tử số]'}, ${v.den || '[Mẫu số]'}, 0 )`,
    }
    return daxOut(formatDax(`${n} = ${e[v.tpl]}`, 70))
  },
}

const daxCheck: ToolSpec = {
  live: true,
  fields: [{ name: 'code', label: 'Công thức DAX cần kiểm tra', type: 'textarea', rows: 12, loadFile: true }],
  sample: { code: 'Doanh thu = SUMX(Sales; Sales[Qty] * Sales[Price]\nTong = CALCULATE ( SUM ( Sales[Amount] ), FILTR ( Sales, Sales[Status] == "OK" ), )\nVAR x = 1' },
  help: ['Dán công thức DAX.', 'Kiểm tra: ngoặc ( ) { } [ ], chuỗi/comment chưa đóng, dấu phẩy thừa hoặc thiếu đối số, VAR thiếu RETURN, tên hàm có thể gõ sai.', 'Mỗi vấn đề kèm số dòng và cột.'],
  run: (v) => {
    if (!String(v.code).trim()) return {}
    const r = checkDax(v.code)
    if (!r.length) return { text: '✓ Không phát hiện lỗi cú pháp cơ bản.' }
    return { stats: [['Lỗi', String(r.filter((x) => x[0] === 'Lỗi').length)], ['Cảnh báo', String(r.filter((x) => x[0] === 'Cảnh báo').length)], ['Gợi ý', String(r.filter((x) => x[0] === 'Gợi ý').length)]], tables: [{ title: 'Vấn đề phát hiện', columns: ['Mức', 'Dòng', 'Cột', 'Nội dung'], rows: r }] }
  },
}

// ---------- Power Query (M) ----------
function splitTopM(s: string, sep = ','): string[] {
  const out: string[] = []; let d = 0, cur = '', q = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) { cur += ch; if (ch === '"') { if (s[i + 1] === '"') { cur += '"'; i++ } else q = false } continue }
    if (ch === '"') { q = true; cur += ch; continue }
    if ('([{'.includes(ch)) d++
    if (')]}'.includes(ch)) d--
    if (ch === sep && d === 0) { out.push(cur); cur = '' } else cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out.map((x) => x.trim())
}
function breakM(expr: string, ind: string, width: number): string {
  const e = expr.trim()
  if (e.length + ind.length <= width) return e
  const m = e.match(/^([#\w."]+)\(([\s\S]*)\)$/)
  const l = e.match(/^\{([\s\S]*)\}$/)
  const inner = (m ? m[2] : l ? l[1] : null)
  if (inner == null) return e
  let d = 0; const body = m ? m[2] : inner
  for (const ch of body) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) { d--; if (d < 0) return e } }
  const parts = splitTopM(body)
  if (parts.length < 2 && !l) return m ? `${m[1]}(\n${ind}    ${breakM(parts[0], ind + '    ', width)}\n${ind})` : e
  const sub = ind + '    '
  const items = parts.map((p) => sub + breakM(p, sub, width)).join(',\n')
  return m ? `${m[1]}(\n${items}\n${ind})` : `{\n${items}\n${ind}}`
}
function formatM(src: string, width: number): string {
  const s = src.trim()
  const lm = s.match(/^let\b([\s\S]*)\bin\b([\s\S]*)$/)
  if (!lm) { if (!s) return ''; throw new Error('Không tìm thấy cấu trúc “let … in …”. Mã M của một truy vấn đầy đủ phải có dạng: let Buoc1 = …, Buoc2 = … in Buoc2') }
  // tìm "in" ở độ sâu 0
  const body = s.slice(3)
  let d = 0, q = false, cut = -1
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (q) { if (ch === '"') { if (body[i + 1] === '"') i++; else q = false } continue }
    if (ch === '"') { q = true; continue }
    if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--
    if (d === 0 && /\sin\s/.test(body.slice(i - 1, i + 3)) && body.slice(i, i + 2) === 'in') { cut = i; break }
  }
  if (cut < 0) throw new Error('Thiếu từ khóa “in” ở cuối khối let.')
  const steps = splitTopM(body.slice(0, cut))
  const result = body.slice(cut + 2).trim()
  const lines = steps.map((st, i) => {
    const k = st.indexOf('=')
    if (k < 1) throw new Error(`Bước ${i + 1} không có dấu “=”: “${st.slice(0, 40)}”.`)
    const name = st.slice(0, k).trim(), expr = st.slice(k + 1).trim()
    return `    ${name} = ${breakM(expr, '    ', width)}${i < steps.length - 1 ? ',' : ''}`
  })
  return `let\n${lines.join('\n')}\nin\n    ${result}`
}
const pqFormatter: ToolSpec = {
  live: true,
  fields: [{ name: 'code', label: 'Mã Power Query (M)', type: 'textarea', rows: 12, loadFile: true }, { name: 'width', label: 'Độ rộng dòng tối đa', type: 'number', half: true, min: 40, max: 200 }],
  defaults: { width: 80 },
  sample: { code: 'let Source = Csv.Document(File.Contents("C:\\logs\\M01.csv"),[Delimiter=",", Columns=4, Encoding=65001, QuoteStyle=QuoteStyle.None]), Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars=true]), Typed = Table.TransformColumnTypes(Promoted,{{"start_time", type datetime}, {"end_time", type datetime}, {"file_name", type text}}), Filtered = Table.SelectRows(Typed, each [file_name] <> null) in Filtered' },
  help: ['Dán mã M từ Advanced Editor (có let … in).', 'Mỗi bước một dòng; lời gọi hàm/danh sách quá dài được ngắt theo từng đối số.', 'Thiếu “in” hoặc bước không có “=” sẽ báo lỗi cụ thể.'],
  run: (v) => (String(v.code).trim() ? { text: formatM(v.code, Number(v.width) || 80), textLang: 'm' } : {}),
}

const OPS = [['csv', 'Nhập file CSV'], ['excel', 'Nhập sheet Excel'], ['folder', 'Gộp mọi CSV trong thư mục'], ['remove', 'Xóa cột'], ['select', 'Chọn cột'], ['rename', 'Đổi tên cột'], ['filter', 'Lọc dòng'], ['type', 'Đổi kiểu dữ liệu'], ['add', 'Thêm cột tính toán'], ['group', 'Nhóm & tổng hợp'], ['dedupe', 'Xóa dòng trùng'], ['sort', 'Sắp xếp'], ['unpivot', 'Unpivot cột'], ['replace', 'Thay thế giá trị']].map(([value, label]) => ({ value, label }))
const mq = (s: string) => `"${s.replace(/"/g, '""')}"`
const mlist = (t: string) => `{${t.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).map(mq).join(', ')}}`
const on = (...o: string[]) => (v: Record<string, any>) => o.includes(v.op)
const pqF: Field[] = [
  { name: 'op', label: 'Thao tác', type: 'select', options: OPS },
  { name: 'path', label: 'Đường dẫn file / thư mục', type: 'text', placeholder: 'C:\\Data\\log.csv', showIf: on('csv', 'excel', 'folder') },
  { name: 'sheet', label: 'Tên sheet', type: 'text', half: true, showIf: on('excel') }, { name: 'delim', label: 'Dấu phân cách', type: 'text', half: true, placeholder: ',', showIf: on('csv', 'folder') },
  { name: 'cols', label: 'Danh sách cột (phân tách bằng dấu phẩy)', type: 'text', showIf: on('remove', 'select', 'dedupe', 'unpivot', 'group') },
  { name: 'pairs', label: 'Đổi tên – mỗi dòng “tên cũ => tên mới”', type: 'textarea', rows: 3, showIf: on('rename') },
  { name: 'col', label: 'Cột', type: 'text', half: true, showIf: on('filter', 'sort', 'replace', 'group') },
  { name: 'cmp', label: 'Phép so sánh', type: 'select', half: true, options: ['=', '<>', '>', '<', '>=', '<=', 'chứa', 'khác rỗng'].map((x) => ({ value: x, label: x })), showIf: on('filter') },
  { name: 'val', label: 'Giá trị', type: 'text', half: true, showIf: on('filter') }, { name: 'isnum', label: 'Giá trị là số', type: 'checkbox', half: true, showIf: on('filter') },
  { name: 'types', label: 'Kiểu – mỗi dòng “cột:kiểu” (text, number, int, date, datetime, duration, bool)', type: 'textarea', rows: 4, showIf: on('type') },
  { name: 'newcol', label: 'Tên cột mới / cột tổng hợp', type: 'text', half: true, showIf: on('add', 'group') }, { name: 'expr', label: 'Biểu thức (M, dùng [Cột])', type: 'text', half: true, placeholder: '[end_time] - [start_time]', showIf: on('add') },
  { name: 'agg', label: 'Hàm tổng hợp', type: 'select', half: true, options: [{ value: 'sum', label: 'Tổng' }, { value: 'avg', label: 'Trung bình' }, { value: 'count', label: 'Đếm dòng' }, { value: 'min', label: 'Nhỏ nhất' }, { value: 'max', label: 'Lớn nhất' }], showIf: on('group') },
  { name: 'aggcol', label: 'Cột để tổng hợp', type: 'text', half: true, showIf: on('group') },
  { name: 'order', label: 'Thứ tự', type: 'select', half: true, options: [{ value: 'asc', label: 'Tăng dần' }, { value: 'desc', label: 'Giảm dần' }], showIf: on('sort') },
  { name: 'find', label: 'Tìm', type: 'text', half: true, showIf: on('replace') }, { name: 'with', label: 'Thay bằng', type: 'text', half: true, showIf: on('replace') },
]
const mType: Record<string, string> = { text: 'type text', number: 'type number', int: 'Int64.Type', date: 'type date', datetime: 'type datetime', duration: 'type duration', bool: 'type logical' }
const pqGen: ToolSpec = {
  live: true,
  fields: pqF,
  defaults: { op: 'csv', delim: ',', cmp: '=', agg: 'sum', order: 'asc' },
  sample: { op: 'group', cols: 'machine, ngay', newcol: 'Tong_phut', agg: 'sum', aggcol: 'minutes' },
  help: ['Chọn thao tác rồi điền tham số – mã M đầy đủ (let … in) được tạo ngay.', 'Với thao tác biến đổi, bước đầu “Source” là chỗ bạn thay bằng tên bước trước đó trong Advanced Editor.', 'Dán vào Power BI: Transform data → Advanced Editor.'],
  run: (v) => {
    const need = (k: string, label: string) => { if (!String(v[k] ?? '').trim()) throw new Error(`Hãy nhập “${label}”.`); return String(v[k]).trim() }
    let src = 'Source', step = '', first = ''
    const op = v.op as string
    if (op === 'csv') { const p = need('path', 'Đường dẫn file'); first = `Source = Csv.Document(File.Contents(${mq(p)}), [Delimiter=${mq(v.delim || ',')}, Encoding=65001, QuoteStyle=QuoteStyle.Csv]),\n    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars=true])`; step = '#"Promoted Headers"' }
    else if (op === 'excel') { const p = need('path', 'Đường dẫn file'), s = need('sheet', 'Tên sheet'); first = `Source = Excel.Workbook(File.Contents(${mq(p)}), null, true),\n    Sheet = Source{[Item=${mq(s)}, Kind="Sheet"]}[Data],\n    #"Promoted Headers" = Table.PromoteHeaders(Sheet, [PromoteAllScalars=true])`; step = '#"Promoted Headers"' }
    else if (op === 'folder') { const p = need('path', 'Đường dẫn thư mục'); first = `Source = Folder.Files(${mq(p)}),\n    #"Only CSV" = Table.SelectRows(Source, each Text.EndsWith([Name], ".csv", Comparer.OrdinalIgnoreCase)),\n    #"Parsed" = Table.AddColumn(#"Only CSV", "Data", each Table.PromoteHeaders(Csv.Document([Content], [Delimiter=${mq(v.delim || ',')}, Encoding=65001]), [PromoteAllScalars=true])),\n    #"Combined" = Table.Combine(#"Parsed"[Data])`; step = '#"Combined"' }
    else {
      const prev = 'Source'
      const m: Record<string, () => [string, string]> = {
        remove: () => ['Removed Columns', `Table.RemoveColumns(${prev}, ${mlist(need('cols', 'Danh sách cột'))})`],
        select: () => ['Selected Columns', `Table.SelectColumns(${prev}, ${mlist(need('cols', 'Danh sách cột'))})`],
        rename: () => ['Renamed Columns', `Table.RenameColumns(${prev}, {${String(v.pairs).split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => { const [a, b] = l.split('=>'); if (!b) throw new Error(`Dòng đổi tên ${i + 1} phải có dạng “tên cũ => tên mới”.`); return `{${mq(a.trim())}, ${mq(b.trim())}}` }).join(', ')}})`],
        filter: () => { const c = need('col', 'Cột'), x = String(v.val ?? ''); const lit = v.isnum ? (Number.isFinite(Number(x)) && x.trim() !== '' ? x.trim() : (() => { throw new Error('Giá trị không phải số hợp lệ.') })()) : mq(x); const body = v.cmp === 'chứa' ? `Text.Contains([${c}], ${lit}, Comparer.OrdinalIgnoreCase)` : v.cmp === 'khác rỗng' ? `[${c}] <> null and [${c}] <> ""` : `[${c}] ${v.cmp} ${lit}`; return ['Filtered Rows', `Table.SelectRows(${prev}, each ${body})`] },
        type: () => ['Changed Type', `Table.TransformColumnTypes(${prev}, {${String(v.types).split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => { const [a, b] = l.split(':'); if (!b || !mType[b.trim()]) throw new Error(`Dòng kiểu ${i + 1} phải dạng “cột:kiểu” với kiểu thuộc: ${Object.keys(mType).join(', ')}.`); return `{${mq(a.trim())}, ${mType[b.trim()]}}` }).join(', ')}})`],
        add: () => ['Added Custom', `Table.AddColumn(${prev}, ${mq(need('newcol', 'Tên cột mới'))}, each ${need('expr', 'Biểu thức')})`],
        group: () => { const f: Record<string, string> = { sum: 'List.Sum', avg: 'List.Average', count: '', min: 'List.Min', max: 'List.Max' }; const nm = mq(need('newcol', 'Tên cột tổng hợp')); const agg = v.agg === 'count' ? 'Table.RowCount(_)' : `${f[v.agg]}([${need('aggcol', 'Cột để tổng hợp')}])`; return ['Grouped Rows', `Table.Group(${prev}, ${mlist(need('cols', 'Cột nhóm'))}, {{${nm}, each ${agg}, type nullable number}})`] },
        dedupe: () => ['Removed Duplicates', `Table.Distinct(${prev}${String(v.cols).trim() ? `, ${mlist(v.cols)}` : ''})`],
        sort: () => ['Sorted Rows', `Table.Sort(${prev}, {{${mq(need('col', 'Cột'))}, Order.${v.order === 'desc' ? 'Descending' : 'Ascending'}}})`],
        unpivot: () => ['Unpivoted', `Table.UnpivotOtherColumns(${prev}, ${mlist(need('cols', 'Các cột giữ nguyên'))}, "Thuoc_tinh", "Gia_tri")`],
        replace: () => ['Replaced Value', `Table.ReplaceValue(${prev}, ${mq(String(v.find ?? ''))}, ${mq(String(v.with ?? ''))}, Replacer.ReplaceText, {${mq(need('col', 'Cột'))}})`],
      }
      const [n, e] = m[op](); first = `Source = <TênBướcTrước>,\n    #"${n}" = ${e}`; step = `#"${n}"`; src = ''
    }
    void src
    return { text: formatM(`let\n    ${first}\nin\n    ${step}`, 90), textLang: 'm' }
  },
}

// ---------- Calendar ----------
const calendar: ToolSpec = {
  live: true,
  fields: [
    { name: 'from', label: 'Từ năm', type: 'number', half: true, min: 1900, max: 2200 }, { name: 'to', label: 'Đến năm', type: 'number', half: true, min: 1900, max: 2200 },
    { name: 'out', label: 'Xuất dạng', type: 'select', half: true, options: [{ value: 'dax', label: 'DAX (bảng tính toán)' }, { value: 'm', label: 'Power Query (M)' }, { value: 'sql', label: 'SQL (MySQL CTE đệ quy)' }, { value: 'table', label: 'Bảng dữ liệu (xem & tải CSV)' }] },
    { name: 'lang', label: 'Ngôn ngữ tên thứ/tháng', type: 'select', half: true, options: [{ value: 'vi', label: 'Tiếng Việt' }, { value: 'en', label: 'English' }] },
    { name: 'fy', label: 'Tháng đầu năm tài chính', type: 'number', half: true, min: 1, max: 12 }, { name: 'monday', label: 'Tuần bắt đầu từ Thứ Hai', type: 'checkbox', half: true },
    { name: 'name', label: 'Tên bảng', type: 'text', half: true, placeholder: 'DimDate' },
  ],
  defaults: { from: 2024, to: 2030, out: 'dax', lang: 'vi', fy: 1, monday: true, name: 'DimDate' },
  sample: { from: 2026, to: 2027, out: 'dax' },
  help: ['Chọn khoảng năm và dạng xuất.', 'DAX/M: dán vào Power BI (New table / Blank query). SQL: chạy trên MySQL 8+.', 'Sau khi tạo bảng: Table tools → Mark as date table, chọn cột Date.', 'Chọn “Bảng dữ liệu” để xem trước và tải CSV.'],
  run: (v) => {
    const a = Number(v.from), b = Number(v.to), fy = Number(v.fy) || 1
    if (!(a <= b)) throw new Error('“Từ năm” phải nhỏ hơn hoặc bằng “Đến năm”.')
    if (b - a > 100) throw new Error('Khoảng năm tối đa 100 năm.')
    const vi = v.lang === 'vi', nm = String(v.name || 'DimDate')
    const days = vi ? ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    const months = Array.from({ length: 12 }, (_, i) => (vi ? `Tháng ${i + 1}` : ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i]))
    if (v.out === 'dax') {
      const wk = v.monday ? 2 : 1
      return daxOut(formatDax(`${nm} = ADDCOLUMNS ( CALENDAR ( DATE ( ${a}, 1, 1 ), DATE ( ${b}, 12, 31 ) ), "Year", YEAR ( [Date] ), "Quarter", "Q" & QUARTER ( [Date] ), "Month Number", MONTH ( [Date] ), "Month Name", SWITCH ( MONTH ( [Date] ), ${months.map((m, i) => `${i + 1}, "${m}"`).join(', ')} ), "Year-Month", FORMAT ( [Date], "YYYY-MM" ), "Day", DAY ( [Date] ), "Weekday Number", WEEKDAY ( [Date], ${wk} ), "Weekday Name", SWITCH ( WEEKDAY ( [Date], 1 ), ${days.map((m, i) => `${i + 1}, "${m}"`).join(', ')} ), "Week Number", WEEKNUM ( [Date], ${v.monday ? 21 : 1} ), "Is Weekend", WEEKDAY ( [Date], 2 ) > 5, "Fiscal Year", YEAR ( [Date] ) + IF ( MONTH ( [Date] ) >= ${fy} && ${fy} > 1, 1, 0 ), "Fiscal Quarter", "Q" & ( INT ( MOD ( MONTH ( [Date] ) - ${fy} + 12, 12 ) / 3 ) + 1 ) )`, 70))
    }
    if (v.out === 'm') {
      return { text: formatM(`let Source = List.Dates(#date(${a},1,1), Number.From(#date(${b},12,31) - #date(${a},1,1)) + 1, #duration(1,0,0,0)), T = Table.FromList(Source, Splitter.SplitByNothing(), {"Date"}, null, ExtraValues.Error), Typed = Table.TransformColumnTypes(T, {{"Date", type date}}), Year = Table.AddColumn(Typed, "Year", each Date.Year([Date]), Int64.Type), Quarter = Table.AddColumn(Year, "Quarter", each "Q" & Text.From(Date.QuarterOfYear([Date])), type text), MonthNo = Table.AddColumn(Quarter, "Month Number", each Date.Month([Date]), Int64.Type), MonthName = Table.AddColumn(MonthNo, "Month Name", each Text.Proper(Date.MonthName([Date], "${vi ? 'vi-VN' : 'en-US'}")), type text), Day = Table.AddColumn(MonthName, "Day", each Date.Day([Date]), Int64.Type), Weekday = Table.AddColumn(Day, "Weekday Name", each Text.Proper(Date.DayOfWeekName([Date], "${vi ? 'vi-VN' : 'en-US'}")), type text), Week = Table.AddColumn(Weekday, "Week Number", each Date.WeekOfYear([Date], Day.${v.monday ? 'Monday' : 'Sunday'}), Int64.Type), IsWeekend = Table.AddColumn(Week, "Is Weekend", each Date.DayOfWeek([Date], Day.Monday) >= 5, type logical) in IsWeekend`, 90), textLang: 'm' }
    }
    if (v.out === 'sql') return sqlCal(nm, a, b)
    const rows: any[][] = []
    for (let d = new Date(a, 0, 1); d.getFullYear() <= b; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const m = d.getMonth() + 1, wd = d.getDay()
      rows.push([ymd(d), d.getFullYear(), `Q${Math.ceil(m / 3)}`, m, months[m - 1], `${d.getFullYear()}-${pad(m)}`, d.getDate(), days[wd], wd === 0 || wd === 6 ? 'Có' : 'Không', d.getFullYear() + (fy > 1 && m >= fy ? 1 : 0), `Q${Math.floor(((m - fy + 12) % 12) / 3) + 1}`])
    }
    return { stats: [['Số ngày', String(rows.length)]], tables: [{ title: nm, columns: ['Date', 'Year', 'Quarter', 'Month Number', 'Month Name', 'Year-Month', 'Day', 'Weekday Name', 'Is Weekend', 'Fiscal Year', 'Fiscal Quarter'], rows: rows.slice(0, 400), total: rows.length }], warnings: rows.length > 400 ? ['Bảng xem trước 400 dòng đầu; nút “CSV” tải đúng phần đang hiển thị. Dùng dạng DAX/M/SQL để tạo toàn bộ.'] : [] }
  },
}
const sqlCal = (name: string, a: number, b: number) => ({
  textLang: 'sql',
  text: `-- MySQL 8+ : tạo bảng ngày ${a}-${b}\nSET SESSION cte_max_recursion_depth = 40000;\nCREATE TABLE ${name.toLowerCase()} AS\nWITH RECURSIVE d AS (\n    SELECT DATE('${a}-01-01') AS dt\n    UNION ALL\n    SELECT dt + INTERVAL 1 DAY FROM d WHERE dt < '${b}-12-31'\n)\nSELECT dt AS date_key,\n       YEAR(dt) AS year,\n       QUARTER(dt) AS quarter,\n       MONTH(dt) AS month,\n       DATE_FORMAT(dt, '%Y-%m') AS year_month,\n       DAY(dt) AS day,\n       WEEKDAY(dt) + 1 AS weekday_iso,\n       WEEKOFYEAR(dt) AS iso_week,\n       WEEKDAY(dt) >= 5 AS is_weekend\nFROM d;`,
})

const docGen: ToolSpec = {
  live: true,
  fields: [{ name: 'code', label: 'Các measure (cách nhau một dòng trống; comment // phía trên dùng làm mô tả)', type: 'textarea', rows: 14, loadFile: true }],
  sample: { code: '// Tổng doanh thu theo đơn giá và số lượng\nDoanh thu = SUMX ( Sales, Sales[Qty] * Sales[Price] )\n\n// Doanh thu cùng kỳ năm trước\nDoanh thu LY = CALCULATE ( [Doanh thu], SAMEPERIODLASTYEAR ( DimDate[Date] ) )\n\n// Tăng trưởng so với năm trước\nDoanh thu YoY % = DIVIDE ( [Doanh thu] - [Doanh thu LY], [Doanh thu LY] )' },
  help: ['Dán các measure DAX, mỗi measure cách nhau một dòng trống.', 'Dòng comment (// hoặc --) ngay phía trên measure được dùng làm mô tả.', 'Kết quả là tài liệu Markdown: biểu thức, bảng/cột sử dụng, measure phụ thuộc, hàm DAX dùng.'],
  run: (v) => {
    if (!String(v.code).trim()) return {}
    const ms = docDax(v.code)
    if (!ms.length) throw new Error('Không nhận diện được measure nào. Mỗi measure phải có dạng: Tên = biểu thức.')
    const md = `# Tài liệu Measure\n\nTổng số: ${ms.length}\n\n| Measure | Mô tả | Bảng sử dụng | Phụ thuộc measure | Hàm DAX |\n|---|---|---|---|---|\n${ms.map((m) => `| ${m.name} | ${m.comments.join(' ') || '—'} | ${m.tables.join(', ') || '—'} | ${m.refs.join(', ') || '—'} | ${m.funcs.join(', ') || '—'} |`).join('\n')}\n\n${ms.map((m) => `## ${m.name}\n\n${m.comments.length ? m.comments.join(' ') + '\n\n' : ''}\`\`\`dax\n${m.name} =\n${formatDax(m.expr)}\n\`\`\`\n\n- Cột sử dụng: ${m.cols.join(', ') || '—'}\n- Measure phụ thuộc: ${m.refs.join(', ') || '—'}\n`).join('\n')}`
    return { text: md, textLang: 'md', stats: [['Số measure', String(ms.length)], ['Số bảng được dùng', String(new Set(ms.flatMap((m) => m.tables)).size)]] }
  },
}

export const powerbiSpecs: Record<string, ToolSpec> = {
  'dax-formatter': daxFormatter, 'dax-generator': daxGen, 'dax-syntax-checker': daxCheck, 'power-query-formatter': pqFormatter,
  'power-query-generator': pqGen, 'calendar-table-generator': calendar, 'dax-doc-generator': docGen,
}
