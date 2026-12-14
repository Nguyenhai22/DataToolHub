import { ChevronDown, Download, FlaskConical, Info, Loader2, Play, RotateCcw, ScrollText } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Result, ToolMeta, ToolSpec, Values } from '../../types'
import { initialValues, sampleValues } from '../../tools/sampleValues'
import FieldInput from './FieldInput'
import ResultBox from './ResultBox'

const stamp = () => new Date().toLocaleTimeString('vi-VN')

export default function ToolWorkspace({ spec, meta }: { spec: ToolSpec; meta: ToolMeta }) {
  const [values, setValues] = useState<Values>(() => initialValues(spec))
  const [loadingSample, setLoadingSample] = useState(false)
  const [resultId, setResultId] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const [help, setHelp] = useState(true)
  const run = useRef(0)

  const addLog = (m: string) => setLog((l) => [`[${stamp()}] ${m}`, ...l].slice(0, 30))
  const replaceInput = (next: React.SetStateAction<Values>) => {
    run.current++
    setBusy(false)
    setResult(null)
    setError(null)
    setValues(next)
  }
  const set = (name: string, val: any) => replaceInput((v) => ({ ...v, [name]: val }))

  const exec = useCallback(async (manual: boolean) => {
    const id = ++run.current
    setBusy(true); setError(null)
    const t0 = performance.now()
    if (manual) addLog(meta.runtime === 'server' ? 'Gửi dữ liệu tới backend…' : 'Đang xử lý trên trình duyệt…')
    try {
      const r = await spec.run(values)
      if (id !== run.current) return
      setResultId(id)
      setResult(r)
      if (manual) addLog(`Hoàn tất sau ${((performance.now() - t0) / 1000).toFixed(2)}s${r.download ? ' – file kết quả sẵn sàng.' : '.'}`)
    } catch (e) {
      if (id !== run.current) return
      const msg = e instanceof Error ? e.message : String(e)
      setError(msg); setResult(null)
      if (manual) addLog(`Lỗi: ${msg.split('\n')[0]}`)
    } finally {
      if (id === run.current) setBusy(false)
    }
  }, [spec, values, meta.runtime])

  useEffect(() => {
    if (!spec.live) return
    const t = setTimeout(() => exec(false), 220)
    return () => clearTimeout(t)
  }, [values, spec.live, exec])

  const visible = useMemo(() => spec.fields.filter((f) => !f.showIf || f.showIf(values)), [spec.fields, values])
  const base = import.meta.env.BASE_URL
  const loadSample = async () => {
    setLoadingSample(true)
    try {
      const next = await sampleValues(spec, async (name) => {
        const response = await fetch(`${base}samples/${name}`)
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error(name)
        const blob = await response.blob()
        return new File([blob], name, { type: blob.type })
      })
      replaceInput(next)
      addLog('Đã nạp dữ liệu mẫu.')
    } catch {
      setError('Không tải được dữ liệu mẫu. Hãy thử lại hoặc chọn file từ máy.')
    } finally {
      setLoadingSample(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-5" aria-label="Dữ liệu đầu vào">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold">Đầu vào</h2>
            <span className="ml-auto flex flex-wrap gap-2">
              {(spec.sample || spec.sampleFiles?.length) && <button type="button" className="btn-ghost !py-1.5 text-xs" disabled={loadingSample || busy} onClick={loadSample}><FlaskConical size={14} /> {loadingSample ? 'Đang nạp mẫu…' : 'Nạp dữ liệu mẫu'}</button>}
              {spec.sampleFiles?.map((s) => <a key={s.href} className="btn-ghost !py-1.5 text-xs" href={`${base}samples/${s.href}`} download><Download size={14} /> {s.label}</a>)}
              <button type="button" className="btn-ghost !py-1.5 text-xs" disabled={loadingSample} onClick={() => replaceInput(initialValues(spec))}><RotateCcw size={14} /> Xóa</button>
            </span>
          </div>
          <fieldset disabled={loadingSample} className="grid min-w-0 grid-cols-2 gap-4">
            {visible.map((f) => <div key={f.name} className={f.half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}><FieldInput f={f} v={values} set={set} /></div>)}
          </fieldset>
          {!spec.live && (
            <button type="button" className="btn-primary mt-5 w-full !py-2.5" disabled={busy || loadingSample} onClick={() => exec(true)}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} {busy ? 'Đang xử lý…' : spec.actionLabel ?? 'Xử lý'}
            </button>
          )}
        </section>
        <section className="panel p-5" aria-label="Kết quả">
          <h2 className="mb-4 font-display text-lg font-bold">Kết quả</h2>
          <ResultBox key={resultId} result={result} error={error} busy={busy} />
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel">
          <button className="flex w-full items-center gap-2 px-5 py-3 text-left" onClick={() => setHelp(!help)} aria-expanded={help}>
            <Info size={16} className="text-uv-soft" /><span className="font-medium">Hướng dẫn sử dụng</span><ChevronDown size={16} className={`ml-auto transition-transform ${help ? 'rotate-180' : ''}`} />
          </button>
          {help && <ol className="list-decimal space-y-1.5 px-9 pb-4 text-sm leading-relaxed text-mute">{spec.help.map((h, i) => <li key={i}>{h}</li>)}</ol>}
        </section>
        <section className="panel px-5 py-3">
          <div className="flex items-center gap-2"><ScrollText size={16} className="text-uv-soft" /><span className="font-medium">Log trạng thái</span></div>
          <ul className="mt-2 max-h-28 space-y-1 overflow-auto font-mono text-xs text-mute">{log.length ? log.map((l, i) => <li key={i}>{l}</li>) : <li>Chưa có thao tác nào.</li>}</ul>
        </section>
      </div>
    </div>
  )
}
