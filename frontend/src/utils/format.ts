export const nf = (n: number, d = 2) => (Number.isFinite(n) ? n.toLocaleString('vi-VN', { maximumFractionDigits: d }) : '—')
export const pad = (n: number, w = 2) => String(Math.trunc(n)).padStart(w, '0')
export const fmtDuration = (minutes: number) => {
  if (!Number.isFinite(minutes)) return '—'
  const neg = minutes < 0
  const s = Math.round(Math.abs(minutes) * 60)
  return `${neg ? '-' : ''}${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}
export const lines = (t: string) => (t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Parse CSV đơn giản, hỗ trợ dấu ngoặc kép. */
export function parseCsv(text: string, delim?: string, strict = false): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? ''
  const d = delim ?? (first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',')
  const out: string[][] = []
  let row: string[] = [], cur = '', q = false, closed = false, started = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (strict && !q && closed && c !== d && c !== '\r' && c !== '\n') {
      throw new Error(`Ký tự sau dấu ngoặc kép đóng ở bản ghi ${out.length + 1}.`)
    }
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') { q = false; closed = true }
      else cur += c
    } else if (c === '"') {
      if (strict && cur) throw new Error(`Dấu ngoặc kép sai vị trí ở bản ghi ${out.length + 1}.`)
      q = true; started = true
    }
    else if (c === d) { row.push(cur); cur = ''; closed = false; started = true }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      if (!strict || started) { row.push(cur); out.push(row) }
      row = []; cur = ''; closed = false; started = false
    } else { cur += c; started = true }
  }
  if (strict && q) throw new Error(`Thiếu dấu ngoặc kép đóng ở bản ghi ${out.length + 1}.`)
  if (cur !== '' || row.length || (strict && started)) { row.push(cur); out.push(row) }
  if (strict) return out
  return out.filter((r) => r.some((x) => x.trim() !== ''))
}
export function toCsv(columns: string[], rows: any[][]): string {
  const esc = (v: any) => { const s = v == null ? '' : String(v); return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return '\ufeff' + [columns, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')
}
export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`)
