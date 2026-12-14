import {jsonrepair} from 'jsonrepair'
import {parse as readJson,stringify as writeJson,isLosslessNumber} from 'lossless-json'
import {repairField,review} from '../repair'
import yaml from 'js-yaml'
import { postJson } from '../../services/toolServices'
import type { ToolSpec } from '../../types'
import { lines, toCsv } from '../../utils/format'
import { pad } from '../../utils/format'

function parseJson(text: string): any {
  try { return JSON.parse(text) } catch (e) {
    const msg = (e as Error).message
    const m = msg.match(/position (\d+)/)
    if (m) { const pre = text.slice(0, +m[1]).split('\n'); throw new Error(`JSON không hợp lệ tại dòng ${pre.length}, cột ${pre[pre.length - 1].length + 1}: ${msg.replace(/ in JSON at position.*/, '').replace(/\(line.*\)/, '').trim()}`) }
    throw new Error(`JSON không hợp lệ: ${msg}`)
  }
}
const sortKeys = (x: any): any => (Array.isArray(x) ? x.map(sortKeys) : x && typeof x === 'object' && !isLosslessNumber(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortKeys(x[k])])) : x)
const flatten = (o: any, p = '', out: Record<string, any> = {}) => {
  if (o && typeof o === 'object' && !Array.isArray(o)) { for (const [k, v] of Object.entries(o)) flatten(v, p ? `${p}.${k}` : k, out) }
  else out[p || 'value'] = Array.isArray(o) ? JSON.stringify(o) : o
  return out
}

const jsonFmt: ToolSpec = {
  live: true,
  fields: [{ name: 'text', label: 'JSON', type: 'textarea', rows: 14, loadFile: true },
    { name: 'mode', label: 'Chế độ', type: 'select', half: true, options: [{ value: 'format', label: 'Format (làm đẹp)' }, { value: 'minify', label: 'Minify (nén)' }, { value: 'validate', label: 'Chỉ kiểm tra' }] },
    { name: 'indent', label: 'Thụt lề', type: 'select', half: true, options: [{ value: '2', label: '2 khoảng trắng' }, { value: '4', label: '4 khoảng trắng' }, { value: 'tab', label: 'Tab' }] },
    {...repairField,showIf:v=>v.mode!=='validate'},
    { name: 'sort', label: 'Sắp xếp khóa A→Z', type: 'checkbox' }],
  defaults: { mode: 'format', indent: '2',repair:true },
  sample: { text: '{"may":"M01","trang_thai":{"dang_in":true,"file":"poster_a3.pdf"},"thoi_gian":[12.5,30,45],"ghi_chu":null}' },
  help: ['Dán JSON vào ô bên trái.', 'Lỗi cú pháp được chỉ rõ dòng và cột.', 'Chọn Minify để nén gọn khi cần gửi qua API.'],
  run: (v) => {
    const t = String(v.text ?? '').trim()
    if (!t) return {}
    let code=t
    const changes:string[]=[]
    try { parseJson(t) } catch(error){
      if(!v.repair||v.mode==='validate')throw error
      try{
        code=jsonrepair(t)
        parseJson(code)
      }catch{throw Error((error as Error).message+' · Chưa thể sửa tự động.')}
      changes.push('Đã tạo JSON hợp lệ. Hãy đối chiếu các khóa, giá trị và dấu phân cách với bản gốc.')
      changes.push('Lỗi ban đầu · '+(error as Error).message)
    }
    let o:unknown
    try{o=readJson(code)}catch(e){throw Error('Kiểm tra khóa trùng hoặc cấu trúc JSON. '+(e as Error).message)}
    if (v.sort) o = sortKeys(o)
    const kind = isLosslessNumber(o)?'number':o===null?'null':Array.isArray(o) ? `mảng ${o.length} phần tử` : typeof o === 'object' && o ? `đối tượng ${Object.keys(o).length} khóa` : typeof o
    if (v.mode === 'validate') return { text: `✓ JSON hợp lệ (${kind}).` }
    return { ...review(t,changes),text:writeJson(o,null,v.mode==='minify'?undefined:v.indent==='tab'?'\t':Number(v.indent)||2),textLang:'json',stats:[['Kiểu gốc',kind]] }
  },
}

const jsonCsv: ToolSpec = {
  live: true,
  fields: [{ name: 'text', label: 'JSON Array (mảng các object)', type: 'textarea', rows: 12, loadFile: true }],
  sample: { text: '[{"may":"M01","file":"a.pdf","thoi_gian":{"phut":32,"giay":10}},{"may":"M02","file":"b.pdf","thoi_gian":{"phut":18,"giay":40},"loi":"keo giay"}]' },
  help: ['Dán một mảng JSON các object (hoặc một object đơn).', 'Object lồng nhau được làm phẳng với khóa dạng a.b; mảng được giữ dạng chuỗi JSON.', 'Dùng nút CSV trên bảng để tải file.'],
  run: (v) => {
    const t = String(v.text ?? '').trim()
    if (!t) return {}
    let o = parseJson(t)
    if (!Array.isArray(o)) o = [o]
    if (!o.length) throw new Error('Mảng rỗng – không có dữ liệu để chuyển.')
    const flat = o.map((x: any, i: number) => { if (x === null || typeof x !== 'object') throw new Error(`Phần tử ${i + 1} không phải object.`); return flatten(x) })
    const cols = [...new Set(flat.flatMap((r: any) => Object.keys(r)))] as string[]
    const rows = flat.map((r: any) => cols.map((c) => r[c] ?? null))
    return { text: toCsv(cols, rows).replace(/^\ufeff/, ''), textLang: 'csv', stats: [['Số dòng', String(rows.length)], ['Số cột', String(cols.length)]], tables: [{ title: 'bang_json', columns: cols, rows: rows.slice(0, 200), total: rows.length }] }
  },
}

const yamlJson: ToolSpec = {
  live: true,
  fields: [{ name: 'dir', label: 'Chiều chuyển', type: 'select', half: true, options: [{ value: 'y2j', label: 'YAML → JSON' }, { value: 'j2y', label: 'JSON → YAML' }] }, { name: 'text', label: 'Nội dung', type: 'textarea', rows: 14, loadFile: true }],
  defaults: { dir: 'y2j' },
  sample: { dir: 'y2j', text: 'may:\n  - ten: M01\n    dang_in: true\n    nhiet_do: 42.5\n  - ten: M02\n    dang_in: false\n' },
  help: ['Chọn chiều chuyển rồi dán nội dung.', 'Lỗi YAML được báo kèm dòng/cột.'],
  run: (v) => {
    const t = String(v.text ?? '').trim()
    if (!t) return {}
    if (v.dir === 'y2j') { try { return { text: JSON.stringify(yaml.load(t), null, 2), textLang: 'json' } } catch (e) { const y = e as yaml.YAMLException; throw new Error(`YAML không hợp lệ${y.mark ? ` tại dòng ${y.mark.line + 1}, cột ${y.mark.column + 1}` : ''}: ${y.reason ?? y.message}`) } }
    return { text: yaml.dump(parseJson(t), { indent: 2, lineWidth: 100 }), textLang: 'yaml' }
  },
}

const regexTool: ToolSpec = {
  live: true,
  fields: [{ name: 'pattern', label: 'Biểu thức Regex (không cần dấu /)', type: 'text', mono: true, placeholder: '(\\d{4})-(\\d{2})-(\\d{2})' }, { name: 'flags', label: 'Cờ', type: 'text', half: true, mono: true, placeholder: 'gi' },
    { name: 'text', label: 'Chuỗi cần kiểm tra', type: 'textarea', rows: 8, mono: true }, { name: 'repl', label: 'Chuỗi thay thế (tuỳ chọn, dùng $1, $2…)', type: 'text', mono: true }],
  defaults: { flags: 'g' },
  sample: { pattern: '(\\d{4})-(\\d{2})-(\\d{2})', flags: 'g', text: 'Bắt đầu 2026-11-05, kết thúc 2026-11-07. Báo cáo ngày 2026-12-01.', repl: '$3/$2/$1' },
  help: ['Nhập pattern và chuỗi cần thử – các kết quả khớp, nhóm bắt (group) hiện ngay.', 'Cờ phổ biến: g (toàn bộ), i (không phân biệt hoa/thường), m (nhiều dòng).', 'Nhập chuỗi thay thế để xem kết quả replace.'],
  run: (v) => {
    if (!v.pattern || !v.text) return {}
    let re: RegExp
    try { re = new RegExp(v.pattern, v.flags.includes('g') ? v.flags : v.flags + 'g') } catch (e) { throw new Error(`Regex không hợp lệ: ${(e as Error).message.replace(/^Invalid regular expression: /, '')}`) }
    const rows: any[][] = []
    let m: RegExpExecArray | null, guard = 0
    while ((m = re.exec(v.text)) && guard++ < 2000) { rows.push([rows.length + 1, m.index, m[0], ...(m.length > 1 ? [m.slice(1).map((x) => x ?? '∅').join(' | ')] : [''])]); if (m[0] === '') re.lastIndex++ }
    const out: any = { stats: [['Số kết quả khớp', String(rows.length)]], tables: [{ title: 'Các kết quả khớp', columns: ['#', 'Vị trí', 'Chuỗi khớp', 'Nhóm bắt'], rows }] }
    if (v.repl !== undefined && v.repl !== '') out.text = String(v.text).replace(re, v.repl)
    return out
  },
}

const pyFmt: ToolSpec = {
  fields: [{ name: 'code', label: 'Code Python', type: 'textarea', rows: 14, loadFile: true }, { name: 'line_length', label: 'Độ dài dòng tối đa', type: 'number', half: true, min: 40, max: 200 }],
  defaults: { line_length: 88 }, actionLabel: 'Format bằng Black',
  sample: { code: "import os,sys\ndef f( a,b ):\n    return {'a':a,\n 'b':b}\nclass  A :\n  def g(self,x): return x*2" },
  help: ['Dán code Python và bấm “Format bằng Black”.', 'Lỗi cú pháp được trả về kèm dòng/cột (“Cannot parse: dòng:cột”).', 'Công cụ cần backend; code chỉ xử lý trong bộ nhớ, không lưu file.'],
  run: async (v) => { if (!String(v.code).trim()) throw new Error('Hãy nhập code Python.'); const r = await postJson('/api/dev/python-format', { code: v.code, line_length: Number(v.line_length) || 88 }); return { ...r, textLang: 'py' } },
}

const b64: ToolSpec = {
  live: true,
  fields: [{ name: 'mode', label: 'Chế độ', type: 'select', half: true, options: [{ value: 'enc', label: 'Mã hóa (Encode)' }, { value: 'dec', label: 'Giải mã (Decode)' }] }, { name: 'url', label: 'Base64 an toàn cho URL (-_ )', type: 'checkbox', half: true }, { name: 'text', label: 'Nội dung', type: 'textarea', rows: 10 }],
  defaults: { mode: 'enc' }, sample: { mode: 'enc', text: 'Máy in UV số 3 – hoàn thành lệnh in #1024' },
  help: ['Mã hóa hỗ trợ đầy đủ tiếng Việt (UTF-8).', 'Giải mã báo lỗi nếu chuỗi không phải Base64 hợp lệ.'],
  run: (v) => {
    const t = String(v.text ?? '')
    if (!t) return {}
    if (v.mode === 'enc') { const b = btoa(Array.from(new TextEncoder().encode(t), (c) => String.fromCharCode(c)).join('')); return { text: v.url ? b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b } }
    try { let s = t.trim().replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return { text: new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))) } } catch { throw new Error('Chuỗi không phải Base64 hợp lệ (hoặc nội dung giải mã không phải văn bản UTF-8).') }
  },
}

const urlCodec: ToolSpec = {
  live: true,
  fields: [{ name: 'mode', label: 'Chế độ', type: 'select', half: true, options: [{ value: 'enc', label: 'Mã hóa' }, { value: 'dec', label: 'Giải mã' }] }, { name: 'scope', label: 'Phạm vi', type: 'select', half: true, options: [{ value: 'comp', label: 'Thành phần (encodeURIComponent)' }, { value: 'full', label: 'Cả URL (encodeURI)' }] }, { name: 'text', label: 'Nội dung', type: 'textarea', rows: 8 }],
  defaults: { mode: 'enc', scope: 'comp' }, sample: { mode: 'dec', scope: 'full', text: 'https://api.example.com/search?q=m%C3%A1y%20in%20UV&status=OK&page=2' },
  help: ['Chọn mã hóa hoặc giải mã. Với URL có query, kết quả kèm bảng tham số.', 'Chuỗi % sai định dạng sẽ báo lỗi.'],
  run: (v) => {
    const t = String(v.text ?? '')
    if (!t) return {}
    let out: string
    try { out = v.mode === 'enc' ? (v.scope === 'full' ? encodeURI(t) : encodeURIComponent(t)) : v.scope === 'full' ? decodeURI(t) : decodeURIComponent(t) } catch { throw new Error('Chuỗi chứa mã % không hợp lệ (ví dụ “%E0%A4%A” bị cắt dở).') }
    const q = (v.mode === 'dec' ? out : t).split('?')[1]
    const rows = q ? [...new URLSearchParams(q.split('#')[0])].map(([k, val]) => [k, val]) : []
    return { text: out, tables: rows.length ? [{ title: 'Tham số query', columns: ['Khóa', 'Giá trị'], rows }] : [] }
  },
}

const ESC: Record<string, [string, (s: string) => string, (s: string) => string]> = {
  sql: ['SQL (nháy đơn)', (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "''"), (s) => s.replace(/''/g, "'").replace(/\\\\/g, '\\')],
  json: ['Chuỗi JSON', (s) => JSON.stringify(s).slice(1, -1), (s) => JSON.parse(`"${s}"`)],
  csv: ['Ô CSV', (s) => (/[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s), (s) => (s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1).replace(/""/g, '"') : s)],
  html: ['HTML', (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'), (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')],
  regex: ['Regex', (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), (s) => s.replace(/\\([.*+?^${}()|[\]\\])/g, '$1')],
  js: ['JavaScript / Python (nháy đơn)', (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t'), (s) => s.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\'/g, "'").replace(/\\\\/g, '\\')],
}
const escaper: ToolSpec = {
  live: true,
  fields: [{ name: 'target', label: 'Đích', type: 'select', half: true, options: Object.entries(ESC).map(([value, [label]]) => ({ value, label })) }, { name: 'mode', label: 'Chiều', type: 'select', half: true, options: [{ value: 'esc', label: 'Escape' }, { value: 'unesc', label: 'Unescape' }] }, { name: 'text', label: 'Nội dung', type: 'textarea', rows: 10 }],
  defaults: { target: 'sql', mode: 'esc' }, sample: { target: 'sql', mode: 'esc', text: "Khách hàng O'Brien đặt \"Poster A3\" (SL: 10)" },
  help: ['Chọn nơi sẽ dùng chuỗi (SQL, JSON, CSV, HTML, Regex, JS) rồi dán nội dung.', 'Unescape đảo ngược quá trình; chuỗi JSON sai định dạng sẽ báo lỗi.'],
  run: (v) => { if (!String(v.text)) return {}; try { return { text: ESC[v.target][v.mode === 'esc' ? 1 : 2](v.text) } } catch { throw new Error('Không unescape được – chuỗi không đúng định dạng của đích đã chọn.') } },
}

const OFFS = [['0', 'UTC'], ['420', 'UTC+7 (Việt Nam)'], ['480', 'UTC+8'], ['540', 'UTC+9'], ['-300', 'UTC−5'], ['60', 'UTC+1']].map(([value, label]) => ({ value, label }))
const tsTool: ToolSpec = {
  live: true,
  fields: [{ name: 'mode', label: 'Chiều chuyển', type: 'select', half: true, options: [{ value: 'ts2dt', label: 'Timestamp → Datetime' }, { value: 'dt2ts', label: 'Datetime → Timestamp' }] }, { name: 'off', label: 'Múi giờ', type: 'select', half: true, options: OFFS },
    { name: 'text', label: 'Giá trị (mỗi dòng một giá trị)', type: 'textarea', rows: 8, placeholder: '1762300800\n1762300800123' }],
  defaults: { mode: 'ts2dt', off: '420' }, sample: { mode: 'ts2dt', off: '420', text: '1762300800\n1762300800123\n0' },
  help: ['Timestamp 10 chữ số = giây, 13 chữ số = mili-giây (tự nhận).', 'Datetime nhập dạng YYYY-MM-DD HH:MM:SS hoặc DD/MM/YYYY HH:MM theo múi giờ đã chọn.', 'Mỗi dòng xử lý độc lập; dòng sai được báo số dòng.'],
  run: (v) => {
    const ls = lines(v.text)
    if (!ls.length) return {}
    const off = Number(v.off), rows: any[][] = [], bad: string[] = []
    const f = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
    ls.forEach((l, i) => {
      if (v.mode === 'ts2dt') { if (!/^-?\d+(\.\d+)?$/.test(l)) return void bad.push(`Dòng ${i + 1}: “${l}” không phải số.`); const n = Number(l), ms = Math.abs(n) >= 1e11 ? n : n * 1000; rows.push([l, Math.abs(n) >= 1e11 ? 'mili-giây' : 'giây', f(new Date(ms)) + ' UTC', f(new Date(ms + off * 60000))]) }
      else { const m = l.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/) ?? (() => { const x = l.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/); return x ? [x[0], x[3], x[2], x[1], x[4], x[5], x[6]] : null })(); if (!m) return void bad.push(`Dòng ${i + 1}: “${l}” không đúng định dạng ngày giờ.`); const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)) - off * 60000; rows.push([l, Math.floor(ms / 1000), ms, new Date(ms).toISOString()]) }
    })
    if (!rows.length) throw new Error(bad.join('\n'))
    return { warnings: bad, tables: [{ title: 'Kết quả', columns: v.mode === 'ts2dt' ? ['Nhập', 'Đơn vị', 'UTC', 'Theo múi giờ chọn'] : ['Nhập', 'Giây', 'Mili-giây', 'ISO UTC'], rows }] }
  },
}

// ---- Cron ----
const RANGES = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 6]] as const
function expand(field: string, [lo, hi]: readonly [number, number], name: string): Set<number> {
  const out = new Set<number>()
  for (const part of field.split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/)
    if (!m) throw new Error(`Trường ${name}: “${part}” không hợp lệ.`)
    const step = m[2] ? Number(m[2]) : 1
    if (step < 1) throw new Error(`Trường ${name}: bước nhảy phải ≥ 1.`)
    let a = lo, b = hi
    if (m[1] !== '*') { const [x, y] = m[1].split('-').map(Number); a = x; b = y ?? (m[2] ? hi : x) }
    if (a < lo || b > hi || a > b) throw new Error(`Trường ${name}: giá trị ${m[1]} ngoài phạm vi ${lo}–${hi}.`)
    for (let i = a; i <= b; i += step) out.add(i)
  }
  return out
}
function describe(f: string[]): string {
  const [mi, h, dom, mo, dow] = f
  const days = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
  const t = mi.startsWith('*/') ? `mỗi ${mi.slice(2)} phút` : mi === '*' ? 'mỗi phút' : h === '*' ? `phút thứ ${mi} của mỗi giờ` : h.startsWith('*/') ? `phút ${mi} mỗi ${h.slice(2)} giờ` : /^\d+$/.test(mi) && /^\d+$/.test(h) ? `lúc ${pad(+h)}:${pad(+mi)}` : `phút ${mi}, giờ ${h}`
  const d = dow !== '*' ? `vào ${dow.split(',').map((x) => (/^\d$/.test(x) ? days[+x] : x)).join(', ')}` : dom !== '*' ? `vào ngày ${dom} hàng tháng` : 'hằng ngày'
  return `Chạy ${t}, ${d}${mo !== '*' ? `, tháng ${mo}` : ''}.`
}
function nextRuns(f: string[], n: number): Date[] {
  const sets = f.map((x, i) => expand(x, RANGES[i], ['phút', 'giờ', 'ngày', 'tháng', 'thứ'][i]))
  const out: Date[] = []
  const d = new Date(); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1)
  const domStar = f[2] === '*', dowStar = f[4] === '*'
  for (let i = 0; i < 600000 && out.length < n; i++, d.setMinutes(d.getMinutes() + 1)) {
    if (!sets[0].has(d.getMinutes()) || !sets[1].has(d.getHours()) || !sets[3].has(d.getMonth() + 1)) continue
    const a = sets[2].has(d.getDate()), b = sets[4].has(d.getDay())
    if (domStar && dowStar ? true : domStar ? b : dowStar ? a : a || b) out.push(new Date(d))
  }
  return out
}
const cron: ToolSpec = {
  live: true,
  fields: [
    { name: 'preset', label: 'Mẫu nhanh', type: 'select', options: [{ value: 'custom', label: 'Tự nhập biểu thức' }, { value: 'every', label: 'Mỗi N phút' }, { value: 'hourly', label: 'Mỗi giờ tại phút X' }, { value: 'daily', label: 'Hằng ngày lúc HH:MM' }, { value: 'weekly', label: 'Hằng tuần' }, { value: 'monthly', label: 'Hằng tháng' }] },
    { name: 'n', label: 'N (phút)', type: 'number', half: true, min: 1, max: 59, showIf: (v) => v.preset === 'every' }, { name: 'mm', label: 'Phút', type: 'number', half: true, min: 0, max: 59, showIf: (v) => ['hourly', 'daily', 'weekly', 'monthly'].includes(v.preset) },
    { name: 'hh', label: 'Giờ', type: 'number', half: true, min: 0, max: 23, showIf: (v) => ['daily', 'weekly', 'monthly'].includes(v.preset) },
    { name: 'dow', label: 'Thứ (0=CN … 6=T7, nhiều giá trị cách nhau dấu phẩy)', type: 'text', half: true, showIf: (v) => v.preset === 'weekly' }, { name: 'dom', label: 'Ngày trong tháng', type: 'number', half: true, min: 1, max: 31, showIf: (v) => v.preset === 'monthly' },
    { name: 'expr', label: 'Biểu thức Cron (5 trường: phút giờ ngày tháng thứ)', type: 'text', mono: true, showIf: (v) => v.preset === 'custom', placeholder: '*/15 6-22 * * 1-5' },
  ],
  defaults: { preset: 'custom', expr: '*/15 6-22 * * 1-5', n: 15, mm: 0, hh: 7, dow: '1-5', dom: 1 },
  sample: { preset: 'custom', expr: '0 7 * * 1-5' },
  help: ['Chọn mẫu nhanh hoặc tự nhập 5 trường: phút giờ ngày-trong-tháng tháng thứ.', 'Hỗ trợ *, danh sách (1,3), khoảng (1-5), bước nhảy (*/10).', 'Bảng dưới liệt kê 8 lần chạy tiếp theo theo giờ máy tính của bạn.'],
  run: (v) => {
    const p = v.preset
    const expr = p === 'every' ? `*/${v.n || 1} * * * *` : p === 'hourly' ? `${v.mm || 0} * * * *` : p === 'daily' ? `${v.mm || 0} ${v.hh || 0} * * *` : p === 'weekly' ? `${v.mm || 0} ${v.hh || 0} * * ${v.dow || '*'}` : p === 'monthly' ? `${v.mm || 0} ${v.hh || 0} ${v.dom || 1} * *` : String(v.expr ?? '').trim()
    if (!expr) return {}
    const f = expr.split(/\s+/)
    if (f.length !== 5) throw new Error(`Biểu thức cần đúng 5 trường (phút giờ ngày tháng thứ), hiện có ${f.length}.`)
    const runs = nextRuns(f, 8)
    return { text: expr, stats: [['Giải thích', describe(f)]], tables: [{ title: 'Các lần chạy tiếp theo', columns: ['#', 'Thời điểm', 'Thứ'], rows: runs.map((d, i) => [i + 1, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`, ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()]]) }], warnings: runs.length ? [] : ['Không có lần chạy nào trong ~1 năm tới (ngày/tháng có thể không tồn tại).'] }
  },
}

const ndjson: ToolSpec = {
  fields: [{ name: 'text', label: 'NDJSON / JSON Lines', type: 'textarea', rows: 12, mono: true, loadFile: true }],
  sample: { text: '{"event_id":9007199254740993,"status":"ok"}\n{"event_id":9007199254740994,"status":"retry"}' },
  help: ['Dán dữ liệu hoặc tải file UTF-8. Mỗi dòng chứa một giá trị JSON.', 'Dòng trống được bỏ qua. Kết quả giữ nguyên cách biểu diễn số và thứ tự bản ghi.'],
  run: (v) => {
    const records: string[] = []
    const types=new Map<string,Map<string,number>>()
    const source = String(v.text ?? '').replace(/^\ufeff/, '').split(/\r?\n/)
    for (const [index, line] of source.entries()) {
      const record = line.replace(/^[ \t\r]+|[ \t\r]+$/g, '')
      if (!record) continue
      try {
        const parsed=JSON.parse(record)
        const fields=parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?Object.entries(parsed):[['(gốc)',parsed]]
        for(const [field,value] of fields){
          const kind=value===null?'null':Array.isArray(value)?'array':typeof value
          const counts=types.get(field)??new Map<string,number>()
          counts.set(kind,(counts.get(kind)??0)+1)
          types.set(field,counts)
        }
      } catch (error) {
        throw new Error(`JSON không hợp lệ tại dòng ${index + 1}. ${(error as Error).message}`)
      }
      records.push(record)
    }
    if (!records.length) throw new Error('Hãy nhập ít nhất một dòng JSON.')
    return {
      text: `[\n  ${records.join(',\n  ')}\n]`,
      textLang: 'json',
      stats: [['Số bản ghi hợp lệ', String(records.length)]],
      tables:[{title:'Kiểu dữ liệu theo trường',columns:['Trường','Kiểu','Số lần','Tỷ lệ trên tổng (%)'],rows:[...types].flatMap(([k,counts])=>[...counts].map(([kind,n])=>[k,kind,n,n*100/records.length]))}],
    }
  },
}

export const developerSpecs: Record<string, ToolSpec> = {
  'json-formatter': jsonFmt, 'json-to-csv': jsonCsv, 'yaml-json-converter': yamlJson, 'regex-tester': regexTool, 'python-formatter': pyFmt,
  'base64-codec': b64, 'url-codec': urlCodec, 'text-escaper': escaper, 'timestamp-converter': tsTool, 'cron-generator': cron,
  'ndjson-validator': ndjson,
}
