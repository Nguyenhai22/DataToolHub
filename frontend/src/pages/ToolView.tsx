import { ChevronRight, Star } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import ToolWorkspace from '../components/tools/ToolWorkspace'
import { groupById, toolById } from '../data/toolRegistry'
import { useFavorites, useRecents } from '../hooks/useLocalList'
import { specs } from '../tools'
import NotFound from './NotFound'

export default function ToolView() {
  const { toolId } = useParams()
  const meta = toolById(toolId), spec = toolId ? specs[toolId] : undefined
  const { isFav, toggle } = useFavorites()
  const { push } = useRecents()
  useEffect(() => { if (meta) { push(meta.id); document.title = `${meta.name} – DataToolHub` } }, [meta?.id]) // eslint-disable-line
  if (!meta || !spec) return <NotFound />
  const g = groupById(meta.group)!
  return (
    <div className="mx-auto w-full">
      <nav className="mb-4 flex items-center gap-1.5 text-sm text-mute" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-fg">Dashboard</Link><ChevronRight size={14} /><Link to={`/?group=${g.id}`} className="hover:text-fg">{g.name}</Link>
      </nav>
      <header className="mb-6 flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl" style={{ background: g.color + '22', color: g.color }}><Icon name={meta.icon} size={28} /></span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{meta.name}</h1>
          <p className="mt-1 max-w-2xl text-mute">{meta.desc}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="chip" style={{ color: g.color }}>{g.name}</span>
            {meta.runtime==='server'&&<span className="chip">Xử lý qua backend · file tạm tự xóa</span>}
          </div>
        </div>
        <button onClick={() => toggle(meta.id)} className={`btn-ghost !p-2.5 ${isFav(meta.id) ? '!text-warn' : ''}`} aria-label="Yêu thích"><Star size={18} fill={isFav(meta.id) ? 'currentColor' : 'none'} /></button>
      </header>
      <ToolWorkspace key={meta.id} spec={spec} meta={meta} />
    </div>
  )
}
