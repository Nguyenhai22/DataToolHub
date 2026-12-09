import { pad } from './format'

/** Đọc "2026-11-05 08:30[:00]" hoặc "05/11/2026 08:30" (dd/mm/yyyy) thành Date giờ địa phương. */
export function parseDateTime(s: string): Date | null {
  s = s.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  let y: number, mo: number, d: number, h: number, mi: number, se: number
  if (m) [y, mo, d, h, mi, se] = [+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)]
  else {
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
    if (!m) return null
    ;[y, mo, d, h, mi, se] = [+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)]
  }
  const dt = new Date(y, mo - 1, d, h, mi, se)
  return dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null
}

export const fmtDT = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`

/** "08:30" -> số phút trong ngày (0..1439) */
export function parseHM(s: string): number | null {
  const m = s.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!m || +m[1] > 24 || +m[2] > 59) return null
  return +m[1] * 60 + +m[2]
}

/** Tách "a - b", "a → b", "a ; b", "a , b" (có khoảng trắng quanh dấu gạch) thành 2 vế. */
export function splitPair(line: string): [string, string] | null {
  const m = line.split(/\s+(?:-|–|→|->|to|đến)\s+|\s*[;→]\s*|\s*,\s*/i)
  return m.length === 2 ? [m[0], m[1]] : null
}

/** Chuỗi thời lượng -> phút. Hỗ trợ HH:MM[:SS], 1h30m, 45m, 30s, số thuần (= phút), hoặc cặp "start - end". */
export function parseDurationMinutes(raw: string): number {
  const s = raw.trim()
  const pair = splitPair(s)
  if (pair) {
    const a = parseDateTime(pair[0]), b = parseDateTime(pair[1])
    if (a && b) {
      const diff = (b.getTime() - a.getTime()) / 60000
      if (diff < 0) throw new Error('thời gian kết thúc nhỏ hơn thời gian bắt đầu')
      return diff
    }
    const ha = parseHM(pair[0]), hb = parseHM(pair[1])
    if (ha != null && hb != null) return (hb - ha + 1440) % 1440 || (hb === ha ? 0 : 0)
  }
  let m = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/)
  if (m) return m[3] != null ? +m[1] * 60 + +m[2] + +m[3] / 60 : +m[1] * 60 + +m[2]
  m = s.match(/^(?:(\d+(?:[.,]\d+)?)\s*(?:h|giờ|gio))?\s*(?:(\d+(?:[.,]\d+)?)\s*(?:m|min|p|phút|phut))?\s*(?:(\d+(?:[.,]\d+)?)\s*(?:s|sec|giây|giay))?$/i)
  if (m && (m[1] || m[2] || m[3])) return +(m[1] ?? 0).toString().replace(',', '.') * 60 + +(m[2] ?? 0).toString().replace(',', '.') + +(m[3] ?? 0).toString().replace(',', '.') / 60
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return +s.replace(',', '.')
  throw new Error(`không hiểu “${s}”`)
}
