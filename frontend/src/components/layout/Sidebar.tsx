import { BarChart3, Database, Home, Star, Workflow, X } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { GROUPS, TOOLS, toolById } from '../../data/toolRegistry'
import { useFavorites } from '../../hooks/useLocalList'
import { Icon } from '../common/Icon'

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={34} height={34} />
      <span className="font-display text-xl font-extrabold tracking-tight">DataToolHub</span>
    </Link>
  )
}

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { pathname } = useLocation()
  const [sp] = useSearchParams()
  const { favorites } = useFavorites()
  const toolId = pathname.startsWith('/tool/') ? pathname.split('/')[2] : undefined
  const activeGroup = toolId ? toolById(toolId)?.group : pathname === '/' ? sp.get('group') ?? '' : ''
  const item = (active: boolean) => `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${active ? 'bg-ink-600 text-fg' : 'text-mute hover:bg-ink-700 hover:text-fg'}`
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-ink-900 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-16 items-center justify-between px-5"><Logo /><button className="lg:hidden" onClick={onClose} aria-label="Đóng menu"><X size={20} /></button></div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-6" onClick={onClose}>
          <Link to="/" className={item(pathname === '/' && !activeGroup)}><Home size={17} /> Tất cả công cụ <span className="ml-auto text-xs text-mute">{TOOLS.length}</span></Link>
          <Link to="/charts" className={item(pathname === '/charts')}><BarChart3 size={17} /> Vẽ biểu đồ</Link>
          <Link to="/flowcharts" className={item(pathname === '/flowcharts')}><Workflow size={17} /> Vẽ quy trình lưu đồ</Link>
          <Link to="/database" className={item(pathname === '/database')}><Database size={17} /> Kết nối cơ sở dữ liệu</Link>
          <Link to="/?fav=1" className={item(sp.get('fav') === '1')}><Star size={17} /> Yêu thích <span className="ml-auto text-xs text-mute">{favorites.length}</span></Link>
          <p className="px-3 pb-1 pt-5 text-xs text-mute">Nhóm công cụ</p>
          {GROUPS.map((g) => (
            <Link key={g.id} to={`/?group=${g.id}`} className={item(activeGroup === g.id)}>
              <span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: g.color + '26', color: g.color }}><Icon name={g.icon} size={14} /></span>
              {g.name}
              <span className="ml-auto text-xs text-mute">{TOOLS.filter((t) => t.group === g.id).length}</span>
            </Link>
          ))}
        </nav>
        <div className="border-t border-line px-5 py-3 text-xs leading-relaxed text-mute">
          <p className="mb-1 font-semibold text-fg">Thông Tin</p>
          <p>Nguyễn Hữu Hải</p>
          <a className="break-all hover:text-fg hover:underline" href="mailto:huuhails22@gmail.com">huuhails22@gmail.com</a>
        </div>
      </aside>
    </>
  )
}
