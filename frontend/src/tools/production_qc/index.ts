import type { Result, ToolSpec } from '../../types'
import { fmtDT, parseDateTime, parseDurationMinutes, parseHM, splitPair } from '../../utils/datetime'
import { fmtDuration, lines, nf, pad, ymd } from '../../utils/format'
import { fileF, fmtF, serverSpec, sheetF } from '../_shared'

const S = 'File gửi tới backend, tự xóa sau khi xử lý. Báo cáo chi tiết tải về dạng Excel nhiều sheet.'

const printTime: ToolSpec = {
  live: true,
  fields: [{ name: 'input', label: 'Thời gian in (mỗi dòng một lệnh)', type: 'textarea', rows: 10, placeholder: '01:30:25\n45m\n2026-11-05 08:00:00 - 2026-11-05 09:12:30' }],
  sample: { input: '01:30:25\n00:45:10\n2h 15m\n2026-11-05 08:00:00 - 2026-11-05 09:12:30\n38m\n03:05:00\nabc' },
  help: ['Mỗi dòng là một lệnh in: HH:MM:SS, 1h30m, 45m, số phút, hoặc cặp “bắt đầu - kết thúc”.', 'Dòng không đọc được sẽ được báo cáo kèm số dòng và bị bỏ qua.', 'Kết quả cập nhật ngay khi bạn gõ.'],
  run: (v) => {
    const ls = lines(v.input)
    if (!ls.length) return {}
    const rows: any[][] = [], bad: string[] = [], vals: number[] = []
    ls.forEach((l, i) => { try { const m = parseDurationMinutes(l); vals.push(m); rows.push([i + 1, l, +m.toFixed(2), fmtDuration(m)]) } catch (e) { bad.push(`Dòng ${i + 1}: ${(e as Error).message}`) } })
    if (!vals.length) throw new Error(bad.join('\n'))
    const total = vals.reduce((a, b) => a + b, 0)
    return { warnings: bad, stats: [['Số lệnh in', String(vals.length)], ['Tổng', `${fmtDuration(total)} (${nf(total)} phút)`], ['Trung bình', fmtDuration(total / vals.length)], ['Ngắn nhất', fmtDuration(Math.min(...vals))], ['Dài nhất', fmtDuration(Math.max(...vals))]], tables: [{ title: 'Chi tiết từng lệnh', columns: ['Dòng', 'Nhập', 'Phút', 'HH:MM:SS'], rows }] }
  },
}

type Shift = { name: string; s: number; e: number }
const shiftFor = (shifts: Shift[], m: number, dayOffset: (n: number) => void) => {
  for (const sh of shifts) {
    const wrap = sh.s >= sh.e
    const inside = sh.s === sh.e ? true : wrap ? m >= sh.s || m < sh.e : m >= sh.s && m < sh.e
    if (inside) { dayOffset(wrap && m < sh.e && sh.s !== sh.e ? -1 : 0); return sh }
  }
  return null
}

const shiftCalc: ToolSpec = {
  fields: [
    { name: 'shifts', label: 'Định nghĩa ca (Tên, giờ bắt đầu, giờ kết thúc)', type: 'textarea', rows: 4, placeholder: 'Ca 1, 06:00, 14:00', hint: 'Ca qua ngày: giờ kết thúc nhỏ hơn giờ bắt đầu (vd 22:00 → 06:00). Phần sau 0h được tính về ngày bắt đầu ca.' },
    { name: 'input', label: 'Các lượt chạy máy (bắt đầu - kết thúc)', type: 'textarea', rows: 8, placeholder: '2026-11-05 05:30 - 2026-11-05 07:10' },
    { name: 'group', label: 'Tổng hợp theo', type: 'select', half: true, options: [{ value: 'shift', label: 'Ngày – Ca' }, { value: 'hour', label: 'Giờ' }] },
  ],
  defaults: { shifts: 'Ca 1, 06:00, 14:00\nCa 2, 14:00, 22:00\nCa 3, 22:00, 06:00' },
  sample: { shifts: 'Ca 1, 06:00, 14:00\nCa 2, 14:00, 22:00\nCa 3, 22:00, 06:00', input: '2026-11-05 05:30 - 2026-11-05 07:10\n2026-11-05 13:00 - 2026-11-05 15:30\n2026-11-05 21:00 - 2026-11-06 02:30\n2026-11-06 05:00 - 2026-11-06 06:45', group: 'shift' },
  help: ['Khai báo các ca (mỗi dòng: Tên, bắt đầu, kết thúc).', 'Nhập các lượt chạy máy dạng “bắt đầu - kết thúc”. Lượt chạy vắt qua nhiều ca/ngày sẽ được cắt đúng ranh giới.', 'Ca đêm qua ngày được tính cho ngày bắt đầu ca.'],
  actionLabel: 'Tính phân bổ',
  run: (v) => {
    const shifts: Shift[] = lines(v.shifts).map((l, i) => {
      const p = l.split(',').map((x) => x.trim())
      const s = parseHM(p[1] ?? ''), e = parseHM(p[2] ?? '')
      if (p.length !== 3 || s == null || e == null) throw new Error(`Định nghĩa ca dòng ${i + 1} sai: “${l}”. Dạng đúng: Ca 1, 06:00, 14:00`)
      return { name: p[0], s, e }
    })
    if (!shifts.length) throw new Error('Hãy khai báo ít nhất một ca.')
    const ls = lines(v.input)
    if (!ls.length) throw new Error('Hãy nhập ít nhất một lượt chạy máy.')
    const buckets = new Map<string, { mins: number; jobs: Set<number>; date: string; label: string }>()
    const warn: string[] = []
    ls.forEach((l, idx) => {
      const pair = splitPair(l)
      const a = pair && parseDateTime(pair[0]), b = pair && parseDateTime(pair[1])
      if (!a || !b) return void warn.push(`Dòng ${idx + 1}: không đọc được “${l}”.`)
      if (b <= a) return void warn.push(`Dòng ${idx + 1}: thời gian kết thúc phải sau thời gian bắt đầu.`)
      if (b.getTime() - a.getTime() > 7 * 86400000) return void warn.push(`Dòng ${idx + 1}: lượt chạy dài hơn 7 ngày – bỏ qua.`)
      for (let t = new Date(a); t < b; t = new Date(t.getTime() + 60000)) {
        let key: string, date: string, label: string
        if (v.group === 'hour') { date = ymd(t); label = `${pad(t.getHours())}:00`; key = `${date} ${label}` }
        else {
          let off = 0
          const sh = shiftFor(shifts, t.getHours() * 60 + t.getMinutes(), (n) => (off = n))
          const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + off)
          date = ymd(d); label = sh ? sh.name : '(Ngoài ca)'; key = `${date}|${label}`
        }
        const cur = buckets.get(key) ?? { mins: 0, jobs: new Set<number>(), date, label }
        cur.mins += 1; cur.jobs.add(idx); buckets.set(key, cur)
      }
    })
    if (!buckets.size) throw new Error(warn.join('\n') || 'Không có dữ liệu hợp lệ.')
    const rows = [...buckets.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([, b]) => [b.date, b.label, b.jobs.size, b.mins, +(b.mins / 60).toFixed(2)])
    const total = rows.reduce((s, r) => s + (r[3] as number), 0)
    return { warnings: warn, stats: [['Số lượt chạy', String(ls.length - warn.length)], ['Tổng thời gian', `${fmtDuration(total)} (${nf(total / 60)} giờ)`], ['Số nhóm', String(rows.length)]], tables: [{ title: v.group === 'hour' ? 'Theo giờ' : 'Theo ngày – ca', columns: ['Ngày', v.group === 'hour' ? 'Giờ' : 'Ca', 'Số lượt', 'Phút', 'Giờ'], rows }] }
  },
}

const level = (p: number) => (p >= 85 ? 'Đẳng cấp thế giới (≥ 85%)' : p >= 60 ? 'Chấp nhận được (60–85%)' : 'Cần cải thiện (< 60%)')
const oee: ToolSpec = {
  live: true,
  fields: [
    { name: 'planned', label: 'Thời gian sản xuất kế hoạch (phút)', type: 'number', half: true, min: 0 },
    { name: 'down', label: 'Thời gian dừng máy (phút)', type: 'number', half: true, min: 0 },
    { name: 'cycle', label: 'Chu kỳ chuẩn (giây / sản phẩm)', type: 'number', half: true, min: 0 },
    { name: 'total', label: 'Tổng sản phẩm đã làm', type: 'number', half: true, min: 0 },
    { name: 'reject', label: 'Sản phẩm lỗi (NG)', type: 'number', half: true, min: 0 },
  ],
  sample: { planned: 480, down: 62, cycle: 12, total: 1850, reject: 37 },
  help: ['Availability = (kế hoạch − dừng máy) / kế hoạch.', 'Performance = (chu kỳ chuẩn × tổng SP) / thời gian chạy thực.', 'Quality = (tổng SP − lỗi) / tổng SP. OEE = A × P × Q.', 'Điền số liệu một ca hoặc một ngày – kết quả cập nhật ngay.'],
  run: (v) => {
    const n = (k: string) => (v[k] === '' || v[k] == null ? NaN : Number(v[k]))
    const [planned, down, cycle, total, reject] = ['planned', 'down', 'cycle', 'total', 'reject'].map(n)
    if ([planned, down, cycle, total, reject].some(Number.isNaN)) return {}
    if (planned <= 0) throw new Error('Thời gian kế hoạch phải lớn hơn 0.')
    if (down > planned) throw new Error(`Thời gian dừng máy (${down}) không thể lớn hơn thời gian kế hoạch (${planned}).`)
    if (reject > total) throw new Error(`Số SP lỗi (${reject}) không thể lớn hơn tổng SP (${total}).`)
    const run = planned - down
    if (run <= 0) throw new Error('Thời gian chạy thực bằng 0 – không tính được Performance.')
    const A = run / planned, P = (cycle * total) / 60 / run, Q = total > 0 ? (total - reject) / total : 0, O = A * Math.min(P, 1) * Q
    const w: string[] = []
    if (P > 1) w.push(`Performance = ${(P * 100).toFixed(1)}% > 100%: chu kỳ chuẩn có thể đang nhập quá cao hoặc đếm sản lượng sai. OEE được tính với Performance giới hạn 100%.`)
    const pc = (x: number) => `${(x * 100).toFixed(2)}%`
    return { oee:[A,Math.min(P,1),Q], warnings: w, stats: [['OEE', pc(O)], ['Availability', pc(A)], ['Performance', pc(Math.min(P, 1))], ['Quality', pc(Q)], ['Thời gian chạy', `${nf(run)} phút`], ['Đánh giá', level(O * 100)]], tables: [{ title: 'Phân tích tổn thất', columns: ['Nhóm tổn thất', 'Quy đổi (phút)'], rows: [['Dừng máy (Availability)', +down.toFixed(1)], ['Giảm tốc độ (Performance)', +Math.max(0, run - Math.min(P, 1) * run).toFixed(1)], ['Sản phẩm lỗi (Quality)', +(Math.min(P, 1) * run * (1 - Q)).toFixed(1)], ['Thời gian tạo giá trị', +(O * planned).toFixed(1)]] },{title:'Thành phần OEE',columns:['Thành phần','Tỷ lệ (%)'],rows:[['Availability',100*A],['Performance',100*Math.min(P,1)],['Quality',100*Q],['OEE',100*O]]}] }
  },
}

const downtime: ToolSpec = {
  live: true,
  fields: [{ name: 'input', label: 'Nguyên nhân dừng máy, số phút (mỗi dòng một sự kiện)', type: 'textarea', rows: 10, placeholder: 'Kẹt giấy, 25\nThay mực UV, 40',hint:'Hoặc nhập theo mẫu 2026-04-01 08:00, M01, Kẹt giấy, 25' },
    {name:'failures',label:'Mỗi dòng là một sự cố, số phút là thời gian sửa chữa',type:'checkbox',optional:true},
    {name:'uptime',label:'Tổng thời gian vận hành của các máy (phút)',type:'number',optional:true,min:0,showIf:v=>v.failures}],
  sample: { input: 'Kẹt giấy, 25\nThay mực UV, 40\nChờ vật tư, 55\nKẹt giấy, 18\nHiệu chỉnh màu, 35\nLỗi đèn UV, 120\nThay mực UV, 22\nChờ vật tư, 30\nVệ sinh đầu in, 15\nLỗi đèn UV, 80\nMất điện, 10' },
  help: ['Mỗi dòng: Nguyên nhân, số phút (cách nhau dấu phẩy, chấm phẩy hoặc Tab).', 'Các sự kiện cùng nguyên nhân được cộng dồn.', 'Biểu đồ Pareto: cột tím = nhóm chiếm ~80% tổng thời gian dừng cần xử lý trước.'],
  run: (v): Result => {
    const ls = lines(v.input)
    if (!ls.length) return {}
    const events:(string|number|null)[][]=[]
    const m = new Map<string, { min: number; n: number }>(), bad: string[] = []
    ls.forEach((l, i) => {
      const p = l.split(/[,;\t]/).map((x) => x.trim())
      const val = Number((p[p.length - 1] ?? '').replace(',', '.'))
      if (p.length < 2 || !p[0] || !Number.isFinite(val) || val < 0) return void bad.push(`Dòng ${i + 1}: cần dạng “Nguyên nhân, số phút” – nhận được “${l}”.`)
      const dated=p.length>=4&&/^\d{4}-\d{1,2}-\d{1,2}/.test(p[0])
      const date=dated?parseDateTime(p[0]):null
      const cause=p.slice(dated?2:0,-1).join(', ')
      if(!p.at(-1)||!cause||(dated&&(!date||!p[1])))return void bad.push('Kiểm tra ngày, máy, nguyên nhân và số phút ở dòng '+(i+1))
      events.push([i+1,cause,val,date?p[1]:null,date?ymd(date):null,date&&p[0].includes(':')?date.getHours():null,date?fmtDT(date):null])
      const c=m.get(cause)??{min:0,n:0}
      c.min+=val;c.n++;m.set(cause,c)
    })
    if (!m.size) throw new Error(bad.join('\n'))
    const sorted = [...m.entries()].sort((a, b) => b[1].min - a[1].min)
    const total = sorted.reduce((s, [, c]) => s + c.min, 0)
    if (!total) throw new Error('Cần ít nhất một lần dừng có thời lượng dương để tính tỷ trọng.')
    let cum = 0
    const rows = sorted.map(([k, c], i) => { const before = cum; cum += c.min; return [i + 1, k, c.n, +c.min.toFixed(1), +((c.min / total) * 100).toFixed(1), +((cum / total) * 100).toFixed(1), before < total * 0.8 ? 'A (ưu tiên)' : 'B/C'] })
    const vital = rows.filter((r) => r[6] === 'A (ưu tiên)').length
    const reliability:[string,string][]=[]
    if(v.failures){
      reliability.push(['MTTR',nf(total/events.length)+' phút'])
      if(v.uptime!=null&&String(v.uptime).trim()&&Number(v.uptime)>=0)reliability.push(['MTBF',nf(Number(v.uptime)/events.length)+' phút'])
    }
    return { warnings: bad, stats: [...reliability,['Tổng dừng máy', `${nf(total)} phút (${nf(total / 60)} giờ)`], ['Số nguyên nhân', String(rows.length)], ['Nhóm chiếm ~80%', `${vital} nguyên nhân`]], chart: { labels: sorted.map(([k]) => k), bars: sorted.map(([, c]) => c.min), line: rows.map((r) => r[5] as number) }, tables: [{ title: 'Bảng Pareto', columns: ['#', 'Nguyên nhân', 'Số lần', 'Phút', '% tổng', '% tích lũy', 'Nhóm','Phút/lần'], rows:rows.map((r,i)=>[...r,sorted[i][1].min/sorted[i][1].n]) },{title:'Nhật ký dừng máy',columns:['Dòng','Nguyên nhân','Phút','Máy','Ngày','Giờ','Bắt đầu'],rows:events.slice(0,2000),total:events.length}] }
  },
}

export const productionSpecs: Record<string, ToolSpec> = {
  'uv-log-analyzer': serverSpec('/api/production/uv-log', [fileF(true, 'Log máy in UV (CSV/Excel, mỗi máy một file hoặc gộp)'), sheetF,
    { name: 'machine_col', label: 'Cột tên máy', type: 'text', half: true, placeholder: 'tự nhận diện', hint: 'Bỏ trống: lấy cột machine/máy; nếu không có, dùng tên file làm tên máy.' },
    { name: 'file_col', label: 'Cột tên file in', type: 'text', half: true, placeholder: 'tự nhận diện' },
    { name: 'start_col', label: 'Cột bắt đầu', type: 'text', half: true, placeholder: 'tự nhận diện' }, { name: 'end_col', label: 'Cột kết thúc', type: 'text', half: true, placeholder: 'tự nhận diện' },
    { name: 'duration_col', label: 'Cột thời lượng (nếu không có bắt đầu/kết thúc)', type: 'text', placeholder: 'tự nhận diện', hint: 'Số phút hoặc HH:MM:SS.' }], {
    sampleFiles: [{ label: 'Log máy M01', href: 'uv_log_M01.csv' }, { label: 'Log máy M02', href: 'uv_log_M02.csv' }],
    help: ['Chọn một hoặc nhiều file log (mỗi máy một file hoặc gộp chung).', 'Tên cột được tự nhận diện (machine/máy, start_time, end_time, file_name…); nhập tay nếu log của bạn dùng tên khác.', 'Kết quả: tổng hợp theo máy, theo máy/ngày và theo file in (số lệnh, tổng/TB/min/max phút).', S],
  }),
  'print-time-calculator': printTime,
  'machine-log-merger': serverSpec('/api/production/merge-logs', [fileF(true, 'Log từ nhiều máy'), sheetF, fmtF, { name: 'time_col', label: 'Cột thời gian để sắp xếp (tuỳ chọn)', type: 'text', placeholder: 'Thời gian' }], {
    defaults: {}, sample: { time_col: 'Thời gian' }, sampleFiles: [{ label: 'Log M01', href: 'machine_log_M01.csv' }, { label: 'Log M02', href: 'machine_log_M02.csv' }],
    help: ['Chọn từ 2 file log trở lên.', 'Tên cột được chuẩn hóa (bỏ dấu, chữ thường, gạch dưới) rồi ghép theo tên; thêm cột source_machine từ tên file.', 'Cột lệch giữa các máy được cảnh báo rõ theo từng file.', S],
  }),
  'shift-calculator': shiftCalc,
  'oee-calculator': oee,
  'downtime-analyzer': downtime,
  'qc-data-cleaner': serverSpec('/api/production/qc-clean', [fileF(), sheetF, fmtF,
    { name: 'product_col', label: 'Cột tên sản phẩm', type: 'text', half: true, placeholder: 'Product' }, { name: 'code_col', label: 'Cột mã lỗi', type: 'text', half: true, placeholder: 'Defect_Code' },
    { name: 'status_col', label: 'Cột trạng thái OK/NG', type: 'text', half: true, placeholder: 'Status' },
    { name: 'mapping', label: 'Quy tắc gộp tên (mỗi dòng “tên cũ => tên chuẩn”)', type: 'textarea', rows: 5, placeholder: 'poster a3 => Poster A3\ndecal 10x10 => Decal 10x10', hint: 'So khớp không phân biệt hoa/thường và dấu. Mã lỗi mặc định được viết HOA. Trạng thái: pass/đạt/1 → OK; fail/không đạt/0 → NG.' }], {
    sample: { product_col: 'Product', code_col: 'Defect_Code', status_col: 'Status', mapping: 'poster a3 => Poster A3\ndecal 10x10 => Decal 10 x 10' }, sampleFiles: [{ label: 'File mẫu', href: 'qc_sample.csv' }],
    help: ['Chọn file QC và nhập tên các cột cần chuẩn hóa.', 'Thêm quy tắc “tên cũ => tên chuẩn” để gộp các cách viết khác nhau của cùng một sản phẩm.', 'Nhật ký thay đổi cho biết giá trị nào đã đổi thành gì và bao nhiêu ô.', S],
  }),
}
