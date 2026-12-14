/** Engine nhỏ cho DAX: tokenizer, formatter, checker, doc. */
export type Tok = { k: 'str' | 'ref' | 'id' | 'num' | 'op' | 'lp' | 'rp' | 'comma' | 'cm'; v: string; at: number }

export function tokenize(src: string): { toks: Tok[]; errors: { at: number; msg: string }[] } {
  const toks: Tok[] = [], errors: { at: number; msg: string }[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i], n = src[i + 1]
    if (/\s/.test(c)) { i++; continue }
    if ((c === '/' && n === '/') || (c === '-' && n === '-')) { let j = i; while (j < src.length && src[j] !== '\n') j++; toks.push({ k: 'cm', v: src.slice(i, j).trim(), at: i }); i = j; continue }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); if (e < 0) { errors.push({ at: i, msg: 'Comment /* … */ chưa được đóng.' }); break } toks.push({ k: 'cm', v: src.slice(i, e + 2), at: i }); i = e + 2; continue }
    if (c === '"') { let j = i + 1; for (; j < src.length; j++) { if (src[j] === '"') { if (src[j + 1] === '"') j++; else break } } if (j >= src.length) { errors.push({ at: i, msg: 'Chuỗi mở bằng " chưa được đóng.' }); break } toks.push({ k: 'str', v: src.slice(i, j + 1), at: i }); i = j + 1; continue }
    if (c === "'" || /[\p{L}_]/u.test(c)) {
      let j = i
      if (c === "'") {
        j = src.indexOf("'", i + 1)
        while(j>=0&&src[j+1]==="'")j=src.indexOf("'",j+2)
        if (j < 0) { errors.push({ at: i, msg: "Tên bảng mở bằng ' chưa được đóng." }); break }
        j++
      } else while (j < src.length && /[\p{L}\p{N}_.]/u.test(src[j])) j++
      if (src[j] === '[') { const e = src.indexOf(']', j); if (e < 0) { errors.push({ at: j, msg: 'Thiếu dấu “]” đóng tên cột.' }); break } toks.push({ k: 'ref', v: src.slice(i, e + 1), at: i }); i = e + 1 } else { toks.push({ k: c === "'" ? 'ref' : 'id', v: src.slice(i, j), at: i }); i = j }
      continue
    }
    if (c === '[') { const e = src.indexOf(']', i); if (e < 0) { errors.push({ at: i, msg: 'Thiếu dấu “]” đóng tên cột/measure.' }); break } toks.push({ k: 'ref', v: src.slice(i, e + 1), at: i }); i = e + 1; continue }
    if (/\d/.test(c) || (c === '.' && /\d/.test(n))) { let j = i; while (j < src.length && /[\d.eE]/.test(src[j])) j++; toks.push({ k: 'num', v: src.slice(i, j), at: i }); i = j; continue }
    if (c === '(' || c === '{') { toks.push({ k: 'lp', v: c, at: i }); i++; continue }
    if (c === ')' || c === '}') { toks.push({ k: 'rp', v: c, at: i }); i++; continue }
    if (c === ',' || c === ';') { toks.push({ k: 'comma', v: c, at: i }); i++; continue }
    const two = c + n
    if (['&&', '||', '<>', '>=', '<=', '==', '=='].includes(two)) { toks.push({ k: 'op', v: two, at: i }); i += 2; continue }
    if ('=<>+-*/^&%'.includes(c)) { toks.push({ k: 'op', v: c, at: i }); i++; continue }
    errors.push({ at: i, msg: `Ký tự lạ “${c}”.` }); i++
  }
  return { toks, errors }
}

type Node = { t: 'tok'; v: string; k: Tok['k'] } | { t: 'call'; name: string; open: string; close: string; args: Node[][] }

function parse(toks: Tok[]): Node[] {
  let p = 0
  const seq = (): Node[] => {
    const out: Node[] = []
    while (p < toks.length && toks[p].k !== 'rp' && toks[p].k !== 'comma') {
      const t = toks[p++]
      if (t.k === 'lp') {
        const prev = out[out.length - 1]
        const name = prev && prev.t === 'tok' && prev.k === 'id' ? (out.pop() as { v: string }).v : ''
        const args: Node[][] = []
        while (p < toks.length && toks[p].k !== 'rp') { args.push(seq()); if (toks[p]?.k === 'comma') p++ }
        p++
        out.push({ t: 'call', name, open: t.v, close: t.v === '{' ? '}' : ')', args: args.filter((a, i) => a.length || args.length > 1 || i > 0) })
      } else out.push({ t: 'tok', v: t.v, k: t.k })
    }
    return out
  }
  const all: Node[] = []
  while (p < toks.length) { all.push(...seq()); if (p < toks.length) p++ }
  return all
}

const flat = (ns: Node[], upper: boolean): string => {
  let s = ''
  ns.forEach((n, i) => {
    const prev = ns[i - 1]
    const unary = prev && prev.t === 'tok' && prev.k === 'op' && false
    const piece = n.t === 'tok' ? n.v : `${upper ? n.name.toUpperCase() : n.name}${n.name ? ' ' : ''}${n.open}${n.args.length ? ' ' + n.args.map((a) => flat(a, upper)).join(', ') + ' ' : ''}${n.close}`
    const isUnary = n.t === 'tok' && n.k === 'op' && (n.v === '-' || n.v === '+') && (!prev || (prev.t === 'tok' && prev.k === 'op'))
    const afterUnary = prev && prev.t === 'tok' && prev.k === 'op' && (prev.v === '-' || prev.v === '+') && (i < 2 || (ns[i - 2].t === 'tok' && (ns[i - 2] as { k: string }).k === 'op'))
    s += (i && !afterUnary && !unary ? ' ' : '') + piece
    void isUnary
  })
  return s
}

const render = (ns: Node[], ind: string, width: number, upper: boolean): string => {
  const parts: string[] = []
  ns.forEach((n) => {
    if (n.t === 'tok') return void parts.push(n.v)
    const one = flat([n], upper)
    if (one.length + ind.length <= width || !n.args.length) return void parts.push(one)
    const inner = ind + '    '
    parts.push(`${upper ? n.name.toUpperCase() : n.name}${n.name ? ' ' : ''}${n.open}\n${n.args.map((a) => inner + render(a, inner, width, upper)).join(',\n')}\n${ind}${n.close}`)
  })
  return parts.reduce((s, p, i) => s + (i && !(/^[-+]$/.test(parts[i - 1]) && (i < 2 || /^[-+*/=<>&|^]+$/.test(parts[i - 2]))) ? ' ' : '') + p, '')
}

export function formatDax(src: string, width = 60, upper = false): string {
  const { toks, errors } = tokenize(src)
  if (errors.length) throw new Error(errors[0].msg)
  const out: string[] = []
  let cur: Tok[] = []
  const flush = () => { if (cur.length) { out.push(formatBlock(cur, width, upper)); cur = [] } }
  // tách nhiều measure: token id/ref đứng đầu dòng theo sau là "=" ở độ sâu 0 sau một dòng trống
  const blocks = src.split(/\n\s*\n/)
  if (blocks.length > 1) return blocks.filter((b) => b.trim()).map((b) => formatDax(b, width, upper)).join('\n\n')
  cur = toks
  flush()
  return out.join('\n\n')
}

function formatBlock(toks: Tok[], width: number, upper: boolean): string {
  let head = ''
  let body = toks
  const eq = toks.findIndex((t) => t.k === 'op' && t.v === '=')
  if (eq > 0 && toks[0].v.toUpperCase()!=='VAR' && toks.slice(0, eq).every((t) => t.k === 'id' || t.k === 'ref' || t.k === 'str' || t.v === '%')) { head = toks.slice(0, eq).map((t) => t.v).join(' ') + ' ='; body = toks.slice(eq + 1) }
  const lead: string[] = []
  while (body[0]?.k === 'cm') lead.push(body.shift()!.v)
  // VAR / RETURN
  const segs: { kw: string; toks: Tok[] }[] = []
  let curSeg: { kw: string; toks: Tok[] } = { kw: '', toks: [] }
  const isKw = (t: Tok, w: string) => t.k === 'id' && t.v.toUpperCase() === w
  let depth = 0
  for (const t of body) {
    if (t.k === 'lp') depth++; if (t.k === 'rp') depth--
    if (depth === 0 && (isKw(t, 'VAR') || isKw(t, 'RETURN'))) { segs.push(curSeg); curSeg = { kw: t.v.toUpperCase(), toks: [] } } else curSeg.toks.push(t)
  }
  segs.push(curSeg)
  const lines: string[] = []
  for (const s of segs) {
    const ns = parse(s.toks.filter((t) => t.k !== 'cm'))
    if (s.kw === 'VAR') {
      const eqI = s.toks.findIndex((t) => t.k === 'op' && t.v === '=')
      const name = s.toks.slice(0, eqI).map((t) => t.v).join(' ')
      lines.push(`VAR ${name} = ${render(parse(s.toks.slice(eqI + 1).filter((t) => t.k !== 'cm')), '', width, upper)}`)
    } else if (s.kw === 'RETURN') lines.push('RETURN', '    ' + render(ns, '    ', width, upper))
    else if (ns.length) lines.push(render(ns, '', width, upper))
  }
  return [...lead, head, ...lines].filter((l, i) => l !== '' || i > 0).join('\n').replace(/^\n/, '')
}

const FUNCS = 'ABS ADDCOLUMNS ALL ALLEXCEPT ALLSELECTED AND AVERAGE AVERAGEX BLANK CALCULATE CALCULATETABLE CALENDAR CALENDARAUTO CEILING CLOSINGBALANCEMONTH CLOSINGBALANCEYEAR COALESCE CONCATENATE CONCATENATEX CONTAINS COUNT COUNTA COUNTAX COUNTBLANK COUNTROWS COUNTX CROSSJOIN CURRENCY DATE DATEADD DATEDIFF DATESBETWEEN DATESINPERIOD DATESMTD DATESQTD DATESYTD DATEVALUE DAY DISTINCT DISTINCTCOUNT DIVIDE EARLIER EDATE EOMONTH EXCEPT EXP FILTER FIND FIRSTDATE FIXED FLOOR FORMAT GENERATE GENERATESERIES GROUPBY HASONEVALUE HOUR IF IFERROR INT INTERSECT ISBLANK ISFILTERED ISINSCOPE ISNUMBER ISTEXT KEEPFILTERS LASTDATE LEFT LEN LN LOG LOOKUPVALUE LOWER MAX MAXX MID MIN MINUTE MINX MOD MONTH NATURALINNERJOIN NATURALLEFTOUTERJOIN NEXTDAY NEXTMONTH NOT NOW OPENINGBALANCEMONTH OR PARALLELPERIOD PATH PATHITEM PERCENTILEX.INC POWER PREVIOUSDAY PREVIOUSMONTH PREVIOUSQUARTER PREVIOUSYEAR PRODUCT PRODUCTX QUARTER RANK.EQ RANKX RELATED RELATEDTABLE REMOVEFILTERS REPLACE REPT RIGHT ROUND ROUNDDOWN ROUNDUP ROW SAMEPERIODLASTYEAR SEARCH SECOND SELECTCOLUMNS SELECTEDVALUE SIGN SQRT STARTOFMONTH STARTOFQUARTER STARTOFYEAR STDEV.P STDEV.S SUBSTITUTE SUM SUMMARIZE SUMMARIZECOLUMNS SUMX SWITCH TIME TOPN TOTALMTD TOTALQTD TOTALYTD TREATAS TRIM TRUE FALSE UNION UPPER USERELATIONSHIP USERNAME VALUE VALUES VAR WEEKDAY WEEKNUM XIRR YEAR YEARFRAC'.split(' ')
const lev = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length] }

export function checkDax(src: string): [string, number, number, string][] {
  const pos = (at: number) => { const pre = src.slice(0, at); const ln = pre.split('\n'); return [ln.length, ln[ln.length - 1].length + 1] as const }
  const out: [string, number, number, string][] = []
  const { toks, errors } = tokenize(src)
  errors.forEach((e) => out.push(['Lỗi', ...pos(e.at), e.msg]))
  const stack: Tok[] = []
  toks.forEach((t, i) => {
    if (t.k === 'lp') stack.push(t)
    if (t.k === 'rp') {
      const o = stack.pop()
      if (!o) out.push(['Lỗi', ...pos(t.at), `Dấu “${t.v}” thừa – không có dấu mở tương ứng.`])
      else if ((o.v === '(') !== (t.v === ')')) out.push(['Lỗi', ...pos(t.at), `Dấu “${t.v}” không khớp với “${o.v}” mở ở dòng ${pos(o.at)[0]}.`])
    }
    const nx = toks[i + 1]
    if (t.k === 'comma' && t.v === ';') out.push(['Cảnh báo', ...pos(t.at), 'Dấu “;” chỉ dùng với cài đặt vùng miền dùng dấu phẩy thập phân – Power BI Desktop (en-US) dùng dấu “,”.'])
    if (t.k === 'comma' && nx?.k === 'comma') out.push(['Lỗi', ...pos(nx.at), 'Hai dấu phân cách liên tiếp – thiếu đối số ở giữa.'])
    if (t.k === 'comma' && nx?.k === 'rp') out.push(['Lỗi', ...pos(t.at), 'Dấu phẩy thừa trước dấu đóng ngoặc.'])
    if (t.k === 'op' && t.v === '==') out.push(['Cảnh báo', ...pos(t.at), 'DAX dùng “=” để so sánh; “==” chỉ có nghĩa là bằng tuyệt đối (kiểu & giá trị) trong vài trường hợp.'])
    if (t.k === 'op' && nx && nx.k === 'op' && !'+-'.includes(nx.v) && !(t.v==='%' && nx.v==='=' && stack.length===0)) out.push(['Lỗi', ...pos(nx.at), `Hai toán tử liên tiếp “${t.v} ${nx.v}”.`])
    if (t.k === 'id' && nx?.k === 'lp' && nx.v === '(') {
      const u = t.v.toUpperCase()
      if (u.length<=40 && !FUNCS.includes(u) && !u.includes('.')) { const best = FUNCS.map((f) => [f, lev(u, f)] as const).sort((a, b) => a[1] - b[1])[0]; out.push(['Cảnh báo', ...pos(t.at), best[1] <= 2 ? `Hàm “${t.v}” không có trong danh sách hàm DAX phổ biến – ý bạn là ${best[0]}?` : `Hàm “${t.v}” không có trong danh sách hàm DAX phổ biến (có thể là hàm mới hoặc gõ sai).`]) }
    }
  })
  stack.forEach((o) => out.push(['Lỗi', ...pos(o.at), `Dấu “${o.v}” mở ở đây chưa được đóng.`]))
  const vars = toks.filter((t) => t.k === 'id' && t.v.toUpperCase() === 'VAR').length, rets = toks.filter((t) => t.k === 'id' && t.v.toUpperCase() === 'RETURN').length
  if (vars && !rets) out.push(['Lỗi', 1, 1, 'Có VAR nhưng thiếu RETURN.'])
  if (rets && !vars) out.push(['Lỗi', 1, 1, 'Có RETURN nhưng không có VAR.'])
  if (toks.length && !toks.some((t) => t.k === 'op' && t.v === '=')) out.push(['Gợi ý', 1, 1, 'Không thấy dấu “=” – measure thường có dạng:  Tên measure = biểu thức.'])
  return out.sort((a, b) => a[1] - b[1] || a[2] - b[2])
}

export function docDax(src: string) {
  const blocks = src.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  const names = new Set<string>()
  const meas = blocks.map((b) => {
    const comments = b.split('\n').filter((l) => /^\s*(\/\/|--)/.test(l)).map((l) => l.replace(/^\s*(\/\/|--)\s?/, '').trim())
    const code = b.split('\n').filter((l) => !/^\s*(\/\/|--)/.test(l)).join('\n')
    const m = code.match(/^\s*([^=]+?)\s*=\s*([\s\S]*)$/)
    if (!m) return null
    const name = m[1].trim().replace(/^\[|\]$/g, ''); names.add(name)
    return { name, expr: m[2].trim(), comments }
  }).filter(Boolean) as { name: string; expr: string; comments: string[] }[]
  return meas.map((m) => {
    const noStr = m.expr.replace(/"(?:[^"]|"")*"/g, '')
    const cols = [...new Set([...noStr.matchAll(/(?:'[^']+'|[A-Za-z_]\w*)\[[^\]]+\]/g)].map((x) => x[0]))]
    const tables = [...new Set(cols.map((c) => c.replace(/\[.*$/, '').replace(/'/g, '')))]
    const refs = [...new Set([...noStr.matchAll(/(?<![\w'\]])\[([^\]]+)\]/g)].map((x) => x[1]))]
    const funcs = [...new Set([...noStr.matchAll(/\b([A-Z][A-Z0-9.]*)\s*\(/g)].map((x) => x[1]))]
    return { ...m, cols, tables, refs, funcs }
  })
}
