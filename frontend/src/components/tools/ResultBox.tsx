import { AlertTriangle, Download, FileDown, XCircle } from 'lucide-react'
import { lazy, Suspense } from 'react'
import type { Result, TableData } from '../../types'
import { downloadBlob, toCsv } from '../../utils/format'
import { CopyButton } from '../common/CopyButton'
import ParetoChart from './ParetoChart'

const ProductionChart = lazy(() => import('./ProductionChart'))

function DataTable({ t }: { t: TableData }) {
  const tsv = [t.columns, ...t.rows].map((r) => r.map((c) => (c == null ? '' : String(c))).join('\t')).join('\n')
  const shown = t.rows.length, total = t.total ?? shown
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-ink-700/50 px-3 py-2">
        <span className="text-sm font-medium">{t.title ?? 'Bảng kết quả'}</span>
        <span className="text-xs text-mute">{total > shown ? `hiển thị ${shown.toLocaleString('vi-VN')} / ${total.toLocaleString('vi-VN')} dòng` : `${total.toLocaleString('vi-VN')} dòng`}</span>
        <span className="ml-auto flex gap-1.5">
          <CopyButton text={tsv} label="Copy bảng" />
          <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => downloadBlob(new Blob([toCsv(t.columns, t.rows)], { type: 'text/csv;charset=utf-8' }), `${(t.title ?? 'bang').replace(/\s+/g, '_')}.csv`)}><FileDown size={14} /> CSV</button>
        </span>
      </div>
      <div className="max-h-[380px] overflow-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead className="sticky top-0 bg-ink-700"><tr>{t.columns.map((c, i) => <th key={i} className="whitespace-nowrap border-b border-line px-3 py-2 font-medium text-uv-soft">{c}</th>)}</tr></thead>
          <tbody>
            {t.rows.length === 0 && <tr><td className="px-3 py-4 text-mute" colSpan={t.columns.length || 1}>Không có dòng nào.</td></tr>}
            {t.rows.map((r, i) => (
              <tr key={i} className="odd:bg-ink-900/40 hover:bg-ink-600/50">
                {r.map((c, j) => <td key={j} className="max-w-[320px] truncate whitespace-nowrap border-b border-line/40 px-3 py-1.5 font-mono text-[12.5px]" title={c == null ? '' : String(c)}>{c == null ? <span className="text-mute/50">∅</span> : typeof c === 'number' ? c.toLocaleString('vi-VN', { maximumFractionDigits: 6 }) : String(c)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function ResultBox({ result, error, busy }: { result: Result | null; error: string | null; busy: boolean }) {
  const empty = !result || (!result.text && !result.stats?.length && !result.tables?.length && !result.download && !result.chart && !result.productionChart && !result.warnings?.length)
  return (
    <div className="space-y-4" aria-live="polite">
      {error && (
        <div className="flex gap-3 rounded-xl border border-bad/50 bg-bad/10 p-4"><XCircle className="mt-0.5 shrink-0 text-bad" size={18} /><p className="whitespace-pre-wrap text-sm leading-relaxed">{error}</p></div>
      )}
      {!error && empty && !busy && <div className="grid min-h-[180px] place-items-center rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">Kết quả sẽ hiện ở đây.<br />Nhập dữ liệu hoặc bấm “Nạp dữ liệu mẫu” để thử ngay.</div>}
      {busy && <div className="h-1 overflow-hidden rounded bg-ink-700"><div className="h-full w-1/3 animate-pulse rounded bg-uv" /></div>}
      {!error && result && (
        <>
          {result.warnings?.map((w, i) => <div key={i} className="flex gap-3 rounded-xl border border-warn/40 bg-warn/10 p-3"><AlertTriangle className="mt-0.5 shrink-0 text-warn" size={17} /><p className="text-sm leading-relaxed">{w}</p></div>)}
          {result.download && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ok/40 bg-ok/10 p-3">
              <Download size={18} className="text-ok" /><span className="min-w-0 flex-1 truncate text-sm">{result.download.filename}</span>
              {result.download.url
                ? <a className="btn-primary !bg-ok !text-ink-950 hover:!bg-ok/80" href={result.download.url} download>Tải file kết quả</a>
                : <button className="btn-primary" onClick={() => downloadBlob(result.download!.blob!, result.download!.filename)}>Tải file kết quả</button>}
            </div>
          )}
          {!!result.stats?.length && (
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {result.stats.map(([k, v]) => <div key={k} className="rounded-lg border border-line bg-ink-900/60 px-3 py-2"><dt className="text-xs text-mute">{k}</dt><dd className="mt-0.5 break-words font-display text-lg font-bold leading-tight">{v}</dd></div>)}
            </dl>
          )}
          {result.chart && <div className="rounded-lg border border-line bg-ink-900/60 p-3"><ParetoChart data={result.chart} /></div>}
          {result.productionChart && <div className="min-w-0 rounded-lg border border-line bg-ink-900/60 p-2">
            <Suspense fallback={<p role="status">Đang mở biểu đồ…</p>}><ProductionChart data={result.productionChart} /></Suspense>
          </div>}
          {result.text != null && result.text !== '' && (
            <div className="overflow-hidden rounded-lg border border-line">
              <div className="flex items-center gap-2 border-b border-line bg-ink-700/50 px-3 py-2">
                <span className="text-sm font-medium">Kết quả</span>
                <span className="ml-auto flex gap-1.5">
                  <CopyButton text={result.text} />
                  <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => downloadBlob(new Blob([result.text!], { type: 'text/plain;charset=utf-8' }), `ketqua.${result.textLang === 'md' ? 'md' : result.textLang ?? 'txt'}`)}><FileDown size={14} /> Tải</button>
                </span>
              </div>
              <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap break-words bg-ink-900 p-4 font-mono text-[13px] leading-relaxed">{result.text}</pre>
            </div>
          )}
          {result.tables?.map((t, i) => <DataTable key={i} t={t} />)}
        </>
      )}
    </div>
  )
}
