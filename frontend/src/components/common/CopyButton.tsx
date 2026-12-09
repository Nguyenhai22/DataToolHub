import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(text) } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove()
    }
    setDone(true); setTimeout(() => setDone(false), 1500)
  }
  return (
    <button type="button" onClick={copy} className="btn-ghost !px-2.5 !py-1 text-xs">
      {done ? <Check size={14} className="text-ok" /> : <Copy size={14} />} {done ? 'Đã copy' : label}
    </button>
  )
}
