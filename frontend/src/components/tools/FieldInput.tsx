import { Upload } from 'lucide-react'
import { useRef } from 'react'
import type { Field, Values } from '../../types'
import FileUploader from './FileUploader'

export default function FieldInput({ f, v, set }: { f: Field; v: Values; set: (name: string, val: any) => void }) {
  const val = v[f.name]
  const loader = useRef<HTMLInputElement>(null)
  const id = `f-${f.name}`
  const opts = typeof f.options === 'function' ? f.options(v) : f.options ?? []
  const label = f.type !== 'checkbox' && (
    <div className="flex items-center justify-between">
      <label htmlFor={id} className="label">{f.label}</label>
      {f.loadFile && (
        <>
          <button type="button" className="mb-1.5 flex items-center gap-1 text-xs text-uv-soft hover:underline" onClick={() => loader.current?.click()}><Upload size={13} /> Mở file…</button>
          <input ref={loader} hidden type="file" accept=".csv,.tsv,.txt,.sql,.json,.log" onChange={async (e) => { const file = e.target.files?.[0]; if (file) set(f.name, await file.text()); e.target.value = '' }} />
        </>
      )}
    </div>
  )
  return (
    <div>
      {label}
      {f.type === 'text' && <input id={id} className={`input ${f.mono ? 'font-mono' : ''}`} value={val ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />}
      {f.type === 'number' && <input id={id} type="number" className="input" value={val ?? ''} min={f.min} max={f.max} step={f.step ?? 'any'} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value === '' ? '' : Number(e.target.value))} />}
      {f.type === 'textarea' && <textarea id={id} rows={f.rows ?? 8} spellCheck={false} className={`input resize-y ${f.mono === false ? '' : 'font-mono text-[13px] leading-relaxed'}`} value={val ?? ''} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />}
      {f.type === 'select' && <select id={id} className="input" value={val ?? ''} onChange={(e) => set(f.name, e.target.value)}>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
      {f.type === 'checkbox' && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm"><input id={id} type="checkbox" className="h-4 w-4 accent-uv" checked={!!val} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>
      )}
      {f.type === 'file' && <FileUploader value={val ?? null} onChange={(x) => set(f.name, x)} multiple={f.multiple} accept={f.accept} />}
      {f.hint && <p className="mt-1.5 text-xs leading-snug text-mute">{f.hint}</p>}
    </div>
  )
}
