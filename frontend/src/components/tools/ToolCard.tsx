import { Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { groupById } from '../../data/toolRegistry'
import { useFavorites } from '../../hooks/useLocalList'
import type { ToolMeta } from '../../types'
import { Icon } from '../common/Icon'

export default function ToolCard({ tool }: { tool: ToolMeta }) {
  const g = groupById(tool.group)!
  const { isFav, toggle } = useFavorites()
  const fav = isFav(tool.id)
  return (
    <Link to={`/tool/${tool.id}`} className="group relative flex flex-col gap-3 rounded-xl border border-line bg-ink-800/70 p-4 transition-colors hover:border-uv/70 hover:bg-ink-700">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: g.color + '22', color: g.color }}><Icon name={tool.icon} size={20} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[15px] font-bold leading-tight">{tool.name}</h3>
          <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-mute">{tool.desc}</p>
        </div>
        <button type="button" aria-label={fav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(tool.id) }} className={`rounded p-1 ${fav ? 'text-warn' : 'text-mute/50 hover:text-warn'}`}>
          <Star size={16} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="mt-auto flex items-center gap-2 text-xs text-mute">
        <span style={{ color: g.color }}>{g.short}</span>
        <span className="ml-auto" title={tool.runtime === 'local' ? 'Chạy hoàn toàn trên trình duyệt' : 'Xử lý bởi backend FastAPI, file tạm tự xóa'}>{tool.runtime === 'local' ? 'Local' : 'Server'}</span>
      </div>
    </Link>
  )
}
