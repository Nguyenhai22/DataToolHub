import { FileUp, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { fmtBytes } from '../../utils/format'

const MAX = 50 * 1024 * 1024

export default function FileUploader({ value, onChange, multiple, accept }: { value: File[] | File | null; onChange: (v: File[] | File | null) => void; multiple?: boolean; accept?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [err, setErr] = useState('')
  const list: File[] = Array.isArray(value) ? value : value ? [value] : []

  const add = (fl: FileList | null) => {
    if (!fl) return
    const incoming = Array.from(fl)
    const big = incoming.find((f) => f.size > MAX)
    setErr(big ? `“${big.name}” vượt giới hạn 50MB.` : '')
    const ok = incoming.filter((f) => f.size <= MAX)
    if (!ok.length) return
    onChange(multiple ? [...list, ...ok] : ok[0])
  }
  const remove = (i: number) => { const n = list.filter((_, k) => k !== i); onChange(multiple ? n : null) }

  return (
    <div>
      <div
        role="button" tabIndex={0} onClick={() => ref.current?.click()} onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            ref.current?.click()
          }
        }}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files) }}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${drag ? 'border-uv bg-uv/10' : 'border-line hover:border-uv/60'}`}
      >
        <FileUp size={22} className="text-uv-soft" />
        <p className="text-sm">Kéo thả hoặc <span className="text-uv-soft underline">chọn {multiple ? 'nhiều file' : 'file'}</span></p>
        <p className="text-xs text-mute">Tối đa 50MB/file{accept ? ` · ${accept}` : ''}</p>
      </div>
      <input ref={ref} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      {err && <p className="mt-2 text-xs text-bad">{err}</p>}
      {list.length > 0 && (
        <ul className="mt-2 space-y-1">
          {list.map((f, i) => (
            <li key={f.name + i} className="flex items-center gap-2 rounded-lg bg-ink-900 px-3 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-xs text-mute">{fmtBytes(f.size)}</span>
              <button type="button" onClick={() => remove(i)} aria-label={`Bỏ ${f.name}`} className="text-mute hover:text-bad"><X size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
