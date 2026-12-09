import type { Option, ToolSpec } from '../../types'
import { parseDateTime, parseDurationMinutes, parseHM, splitPair } from '../../utils/datetime'
import { fmtDuration, lines, nf, ymd } from '../../utils/format'

const num = (v: any) => (v === '' || v == null ? NaN : Number(v))

const pct: ToolSpec = {
  live: true,
  fields: [{ name: 'mode', label: 'Phép tính', type: 'select', options: [{ value: 'of', label: 'A là bao nhiêu % của B?' }, { value: 'x', label: 'X% của B là bao nhiêu?' }, { value: 'chg', label: 'Tăng/giảm % từ A đến B' }, { value: 'up', label: 'Tăng B thêm X%' }, { value: 'down', label: 'Giảm B đi X%' }] },
    { name: 'a', label: 'A / X', type: 'number', half: true }, { name: 'b', label: 'B', type: 'number', half: true }],
  defaults: { mode: 'of' }, sample: { mode: 'chg', a: 480, b: 540 },
  help: ['Chọn phép tính, nhập hai số – kết quả cập nhật ngay.', 'Chia cho 0 sẽ báo lỗi rõ ràng.'],
  run: (v) => {
    const a = num(v.a), b = num(v.b)
    if (Number.isNaN(a) || Number.isNaN(b)) return {}
    const r = (label: string, val: string, extra: [string, string][] = []) => ({ stats: [[label, val], ...extra] as [string, string][] })
    if (v.mode === 'of') { if (b === 0) throw new Error('B bằng 0 – không thể tính tỷ lệ.'); return r(`${nf(a)} chiếm`, `${nf((a / b) * 100, 4)}%`) }
    if (v.mode === 'x') return r(`${nf(a)}% của ${nf(b)}`, nf((a / 100) * b, 4))
    if (v.mode === 'chg') { if (a === 0) throw new Error('A bằng 0 – không thể tính % thay đổi.'); const d = b - a; return r(d >= 0 ? 'Tăng' : 'Giảm', `${nf(Math.abs((d / a) * 100), 4)}%`, [['Chênh lệch', nf(d, 4)]]) }
    if (v.mode === 'up') return r(`${nf(b)} tăng ${nf(a)}%`, nf(b * (1 + a / 100), 4), [['Phần tăng thêm', nf(b * (a / 100), 4)]])
    return r(`${nf(b)} giảm ${nf(a)}%`, nf(b * (1 - a / 100), 4), [['Phần giảm đi', nf(b * (a / 100), 4)]])
  },
}

const dateCalc: ToolSpec = {
  live: true,
  fields: [{ name: 'mode', label: 'Phép tính', type: 'select', options: [{ value: 'diff', label: 'Khoảng cách giữa hai ngày' }, { value: 'add', label: 'Cộng/trừ ngày' }] },
    { name: 'd1', label: 'Ngày bắt đầu', type: 'text', half: true, placeholder: '2026-11-05 hoặc 05/11/2026' }, { name: 'd2', label: 'Ngày kết thúc', type: 'text', half: true, showIf: (v) => v.mode === 'diff' },
    { name: 'n', label: 'Số ngày (âm = lùi)', type: 'number', half: true, showIf: (v) => v.mode === 'add' }, { name: 'work', label: 'Chỉ tính ngày làm việc (T2–T6)', type: 'checkbox', half: true, showIf: (v) => v.mode === 'add' },
    { name: 'sat', label: 'Thứ Bảy là ngày làm việc', type: 'checkbox', half: true }, { name: 'hol', label: 'Ngày nghỉ lễ (mỗi dòng một ngày, tuỳ chọn)', type: 'textarea', rows: 3, placeholder: '2026-09-02' }],
  defaults: { mode: 'diff', sat: false }, sample: { mode: 'diff', d1: '2026-11-01', d2: '2026-12-31', hol: '2026-11-20' },
  help: ['Nhập ngày dạng YYYY-MM-DD hoặc DD/MM/YYYY.', 'Ngày làm việc loại Chủ nhật (và Thứ Bảy nếu không tick), cùng các ngày nghỉ lễ bạn nhập.', 'Khoảng cách tính cả ngày đầu và ngày cuối trong số ngày làm việc.'],
  run: (v) => {
    const a = parseDateTime(String(v.d1 ?? '')); if (!String(v.d1 ?? '').trim()) return {}
    if (!a) throw new Error('Ngày bắt đầu không hợp lệ. Dùng YYYY-MM-DD hoặc DD/MM/YYYY.')
    const hol = new Set(lines(v.hol).map((l) => { const d = parseDateTime(l); if (!d) throw new Error(`Ngày nghỉ “${l}” không hợp lệ.`); return ymd(d) }))
    const isWork = (d: Date) => d.getDay() !== 0 && (v.sat || d.getDay() !== 6) && !hol.has(ymd(d))
    const dn = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
    if (v.mode === 'add') {
      const n = num(v.n); if (Number.isNaN(n)) return {}
      let d = new Date(a)
      if (v.work) { const step = n < 0 ? -1 : 1; let left = Math.abs(Math.trunc(n)); while (left > 0) { d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step); if (isWork(d)) left-- } } else d = new Date(a.getFullYear(), a.getMonth(), a.getDate() + Math.trunc(n))
      return { stats: [['Ngày kết quả', ymd(d)], ['Thứ', dn[d.getDay()]]] }
    }
    const b = parseDateTime(String(v.d2 ?? '')); if (!String(v.d2 ?? '').trim()) return {}
    if (!b) throw new Error('Ngày kết thúc không hợp lệ.')
    const [s, e] = a <= b ? [a, b] : [b, a]
    const days = Math.round((e.getTime() - s.getTime()) / 86400000)
    let work = 0
    for (let d = new Date(s); d <= e; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) if (isWork(d)) work++
    let months = (e.getFullYear() - s.getFullYear()) * 12 + e.getMonth() - s.getMonth(); if (e.getDate() < s.getDate()) months--
    return { stats: [['Số ngày', String(days)], ['Số tuần', `${Math.floor(days / 7)} tuần ${days % 7} ngày`], ['Số tháng đủ', String(months)], ['Ngày làm việc', String(work)]], warnings: a > b ? ['Ngày bắt đầu sau ngày kết thúc – đã tự đảo thứ tự.'] : [] }
  },
}

const timeDur: ToolSpec = {
  live: true,
  fields: [{ name: 'input', label: 'Các khoảng thời gian (mỗi dòng “bắt đầu - kết thúc”)', type: 'textarea', rows: 8, placeholder: '08:00 - 17:30\n22:00 - 06:00', hint: 'Giờ HH:MM (kết thúc nhỏ hơn bắt đầu = qua nửa đêm) hoặc ngày giờ đầy đủ.' }],
  sample: { input: '08:00 - 11:45\n13:00 - 17:30\n22:00 - 06:00\n2026-11-05 23:30 - 2026-11-06 01:10\n9:75 - 10:00' },
  help: ['Mỗi dòng một khoảng thời gian.', 'Giờ-phút thuần: nếu kết thúc nhỏ hơn bắt đầu, tool hiểu là qua nửa đêm.', 'Dòng sai định dạng được báo số dòng.'],
  run: (v) => {
    const ls = lines(v.input); if (!ls.length) return {}
    const rows: any[][] = [], bad: string[] = []; let total = 0
    ls.forEach((l, i) => {
      const p = splitPair(l); if (!p) return void bad.push(`Dòng ${i + 1}: cần dạng “bắt đầu - kết thúc”.`)
      let m: number
      const a = parseDateTime(p[0]), b = parseDateTime(p[1]), ha = parseHM(p[0]), hb = parseHM(p[1])
      if (a && b) { m = (b.getTime() - a.getTime()) / 60000; if (m < 0) return void bad.push(`Dòng ${i + 1}: kết thúc trước bắt đầu.`) } else if (ha != null && hb != null) m = hb >= ha ? hb - ha : hb + 1440 - ha
      else return void bad.push(`Dòng ${i + 1}: “${l}” có giờ không hợp lệ.`)
      total += m; rows.push([i + 1, l, +m.toFixed(2), fmtDuration(m), nf(m / 60, 2)])
    })
    if (!rows.length) throw new Error(bad.join('\n'))
    return { warnings: bad, stats: [['Tổng', `${fmtDuration(total)} (${nf(total / 60)} giờ)`], ['Số khoảng', String(rows.length)]], tables: [{ title: 'Chi tiết', columns: ['Dòng', 'Khoảng', 'Phút', 'HH:MM:SS', 'Giờ'], rows }] }
  },
}

const work: ToolSpec = {
  live: true,
  fields: [{ name: 'input', label: 'Ca làm (mỗi dòng “giờ vào - giờ ra”)', type: 'textarea', rows: 7, placeholder: '07:55 - 17:40' },
    { name: 'brk', label: 'Nghỉ trưa mỗi ca (phút)', type: 'number', half: true, min: 0 }, { name: 'std', label: 'Giờ chuẩn mỗi ca', type: 'number', half: true, min: 0, step: 0.5 },
    { name: 'mult', label: 'Hệ số lương tăng ca', type: 'number', half: true, step: 0.1, hint: 'Tuỳ chọn – để tính “giờ quy đổi”.' }],
  defaults: { brk: 60, std: 8, mult: 1.5 }, sample: { input: '07:55 - 17:40\n08:00 - 17:00\n13:00 - 22:30\n22:00 - 06:30', brk: 60, std: 8, mult: 1.5 },
  help: ['Nhập giờ vào – giờ ra mỗi ca (ca đêm qua nửa đêm được hỗ trợ).', 'Giờ làm = thời gian ở lại − nghỉ trưa; phần vượt giờ chuẩn là tăng ca.', 'Giờ quy đổi = giờ chuẩn + tăng ca × hệ số.'],
  run: (v) => {
    const ls = lines(v.input); if (!ls.length) return {}
    const brk = num(v.brk) || 0, std = num(v.std) || 8, mult = num(v.mult) || 1
    const rows: any[][] = [], bad: string[] = []; let tw = 0, to = 0
    ls.forEach((l, i) => {
      const p = splitPair(l), a = p && parseHM(p[0]), b = p && parseHM(p[1])
      if (!p || a == null || b == null) return void bad.push(`Dòng ${i + 1}: “${l}” cần dạng HH:MM - HH:MM.`)
      const stay = b > a ? b - a : b + 1440 - a, worked = Math.max(0, stay - brk) / 60, ot = Math.max(0, worked - std)
      tw += worked; to += ot; rows.push([i + 1, l, +worked.toFixed(2), +Math.min(worked, std).toFixed(2), +ot.toFixed(2)])
    })
    if (!rows.length) throw new Error(bad.join('\n'))
    return { warnings: bad, stats: [['Tổng giờ làm', nf(tw)], ['Giờ chuẩn', nf(tw - to)], ['Giờ tăng ca', nf(to)], ['Giờ quy đổi', nf(tw - to + to * mult)]], tables: [{ title: 'Chi tiết từng ca', columns: ['Ca', 'Khoảng', 'Giờ làm', 'Giờ chuẩn', 'Tăng ca'], rows }] }
  },
}

const sizeUnits = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
const dataSize: ToolSpec = {
  live: true,
  fields: [{ name: 'val', label: 'Giá trị', type: 'number', half: true, min: 0 }, { name: 'unit', label: 'Đơn vị', type: 'select', half: true, options: sizeUnits.map((u) => ({ value: u, label: u })) }, { name: 'base', label: 'Hệ cơ số', type: 'select', half: true, options: [{ value: '1024', label: '1024 (nhị phân – KiB, MiB)' }, { value: '1000', label: '1000 (thập phân – như ổ cứng)' }] }],
  defaults: { unit: 'MB', base: '1024' }, sample: { val: 2.5, unit: 'GB', base: '1024' },
  help: ['Nhập giá trị và đơn vị gốc.', 'Hệ điều hành thường dùng 1024; nhà sản xuất ổ cứng dùng 1000 – nên bạn thấy dung lượng “hao hụt”.'],
  run: (v) => { const n = num(v.val); if (Number.isNaN(n)) return {}; const b = Number(v.base), bytes = n * b ** sizeUnits.indexOf(v.unit); return { tables: [{ title: 'Quy đổi', columns: ['Đơn vị', 'Giá trị'], rows: sizeUnits.map((u, i) => [u, bytes / b ** i]) }] } },
}

const UNITS: Record<string, Record<string, number>> = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, inch: 0.0254, ft: 0.3048, yard: 0.9144, mile: 1609.344 },
  mass: { mg: 1e-6, g: 0.001, kg: 1, tấn: 1000, oz: 0.0283495, lb: 0.45359237 },
  area: { 'cm²': 1e-4, 'm²': 1, 'km²': 1e6, ha: 1e4, 'ft²': 0.092903, acre: 4046.856 },
  volume: { ml: 0.001, l: 1, 'm³': 1000, 'gal (US)': 3.785411784, 'fl oz': 0.0295735 },
  speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  time: { giây: 1, phút: 60, giờ: 3600, ngày: 86400, tuần: 604800 },
  pressure: { Pa: 1, kPa: 1000, bar: 1e5, psi: 6894.757, atm: 101325 },
  temp: { '°C': 1, '°F': 1, K: 1 },
}
const CAT = [['length', 'Chiều dài'], ['mass', 'Khối lượng'], ['area', 'Diện tích'], ['volume', 'Thể tích'], ['speed', 'Tốc độ'], ['time', 'Thời gian'], ['pressure', 'Áp suất'], ['temp', 'Nhiệt độ']]
const unitOpts = (v: Record<string, any>): Option[] => Object.keys(UNITS[v.cat] ?? UNITS.length).map((u) => ({ value: u, label: u }))
const toC = (x: number, u: string) => (u === '°F' ? ((x - 32) * 5) / 9 : u === 'K' ? x - 273.15 : x)
const fromC = (x: number, u: string) => (u === '°F' ? (x * 9) / 5 + 32 : u === 'K' ? x + 273.15 : x)
const unitConv: ToolSpec = {
  live: true,
  fields: [{ name: 'cat', label: 'Loại đại lượng', type: 'select', options: CAT.map(([value, label]) => ({ value, label })) }, { name: 'val', label: 'Giá trị', type: 'number' },
    { name: 'from', label: 'Từ', type: 'select', half: true, options: unitOpts }, { name: 'to', label: 'Sang', type: 'select', half: true, options: unitOpts }],
  defaults: { cat: 'length', from: 'mm', to: 'inch' }, sample: { cat: 'length', val: 100, from: 'mm', to: 'inch' },
  help: ['Chọn loại đại lượng rồi đơn vị nguồn/đích (danh sách đơn vị đổi theo loại).', 'Bảng kết quả hiển thị quy đổi sang mọi đơn vị cùng loại.'],
  run: (v) => {
    const n = num(v.val), tbl = UNITS[v.cat]
    if (Number.isNaN(n) || !tbl) return {}
    if (!tbl[v.from] || !tbl[v.to]) return {}
    const conv = (u: string) => (v.cat === 'temp' ? fromC(toC(n, v.from), u) : (n * tbl[v.from]) / tbl[u])
    return { stats: [[`${nf(n, 6)} ${v.from}`, `${nf(conv(v.to), 8)} ${v.to}`]], tables: [{ title: 'Mọi đơn vị', columns: ['Đơn vị', 'Giá trị'], rows: Object.keys(tbl).map((u) => [u, +conv(u).toPrecision(10)]) }] }
  },
}
void parseDurationMinutes

export const calculatorSpecs: Record<string, ToolSpec> = {
  'percentage-calculator': pct, 'date-calculator': dateCalc, 'time-duration-calculator': timeDur, 'working-hours-calculator': work, 'data-size-converter': dataSize, 'unit-converter': unitConv,
}
