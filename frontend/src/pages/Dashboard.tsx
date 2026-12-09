import { ArrowUpRight, BarChart3, Search } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/common/Icon'
import ToolCard from '../components/tools/ToolCard'
import { GROUPS, TOOLS, groupById, toolById } from '../data/toolRegistry'
import { WORKFLOWS } from '../data/workflows'
import { useFavorites, useRecents } from '../hooks/useLocalList'

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()

export default function Dashboard() {
  const [sp, setSp] = useSearchParams()
  const q = sp.get('q') ?? '', group = sp.get('group') ?? '', favOnly = sp.get('fav') === '1'
  const runtimeParam = sp.get('runtime')
  const runtime = runtimeParam === 'local' || runtimeParam === 'server' ? runtimeParam : ''
  const inputRef = useRef<HTMLInputElement>(null)
  const { favorites } = useFavorites()
  const { recents } = useRecents()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) { e.preventDefault(); inputRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filtered = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    return TOOLS.filter((t) => {
      if (group && t.group !== group) return false
      if (runtime && t.runtime !== runtime) return false
      if (favOnly && !favorites.includes(t.id)) return false
      const hay = norm(`${t.name} ${t.desc} ${t.keywords ?? ''} ${groupById(t.group)?.name ?? ''}`)
      return words.every((w) => hay.includes(w))
    })
  }, [q, group, runtime, favOnly, favorites])

  const browsing = !q && !group && !favOnly && !runtime
  const setQ = (v: string) => { const n = new URLSearchParams(sp); v ? n.set('q', v) : n.delete('q'); setSp(n, { replace: true }) }
  const local = TOOLS.filter((t) => t.runtime === 'local').length
  const favTools = favorites.map(toolById).filter(Boolean) as typeof TOOLS
  const recentTools = recents.map(toolById).filter(Boolean) as typeof TOOLS

  return (
    <div className="mx-auto w-full">
      <section className="pb-10 pt-4">
        <h1 className="animate-sweep bg-[linear-gradient(100deg,#e9e7ff_35%,#b79cff_47%,#ffffff_50%,#b79cff_53%,#e9e7ff_65%)] bg-[length:250%_100%] bg-clip-text font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-transparent sm:text-6xl">
          Công cụ cho công việc dữ liệu
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-mute">{TOOLS.length} công cụ chuẩn bị dữ liệu, viết SQL, xây dựng báo cáo và kiểm tra pipeline. {local} công cụ chạy trực tiếp trong trình duyệt.</p>
        <div className="mt-6">
          <Link to="/charts" className="btn-primary"><BarChart3 size={18} /> Vẽ biểu đồ từ dữ liệu <ArrowUpRight size={16} /></Link>
        </div>
        <div className="relative mt-5 max-w-4xl">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-mute" size={20} />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm công cụ: “ghép excel”, “oee”, “regex”…" aria-label="Tìm công cụ" className="w-full rounded-xl border border-line bg-ink-800 py-4 pl-12 pr-24 text-base placeholder:text-mute/70 focus:border-uv focus:outline-none" />
          <kbd className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rounded border border-line px-2 py-0.5 font-mono text-xs text-mute">Ctrl K</kbd>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Nơi xử lý dữ liệu">
          <span className="mr-1 text-xs text-mute">Nơi xử lý</span>
          {([['', 'Tất cả'], ['local', 'Trình duyệt'], ['server', 'Máy chủ']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={runtime === value}
              className={`chip hover:text-fg ${runtime === value ? '!border-uv !text-fg' : ''}`}
              onClick={() => {
                const next = new URLSearchParams(sp)
                if (value) next.set('runtime', value)
                else next.delete('runtime')
                setSp(next)
              }}>
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {GROUPS.map((g) => (
            <button key={g.id} onClick={() => { const n = new URLSearchParams(sp); group === g.id ? n.delete('group') : n.set('group', g.id); setSp(n) }} className={`chip transition-colors hover:text-fg ${group === g.id ? '!border-uv !text-fg' : ''}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />{g.short}
            </button>
          ))}
        </div>
      </section>

      {browsing ? (
        <div className="space-y-10">
          <section aria-labelledby="workflow-title">
            <h2 id="workflow-title" className="mb-4 font-display text-xl font-bold">Quy trình theo vai trò</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {WORKFLOWS.map((workflow) => (
                <article key={workflow.id} className="panel p-5">
                  <h3 className="font-display text-lg font-bold">{workflow.title}</h3>
                  <p className="mt-1 text-sm text-mute">{workflow.description}</p>
                  <ol className="mt-4 divide-y divide-line">
                    {workflow.steps.map(([id, action]) => (
                      <li key={id}>
                        <Link to={`/tool/${id}`} className="group flex items-center justify-between gap-3 py-2.5 text-sm hover:text-uv">
                          <span>{action}<span className="ml-2 inline-block text-xs text-mute">{toolById(id)?.name}</span></span>
                          <ArrowUpRight size={15} className="shrink-0 text-mute group-hover:text-uv" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ol>
                </article>
              ))}
            </div>
          </section>
          {favTools.length > 0 && <Section title="Công cụ yêu thích">{favTools.map((t) => <ToolCard key={t.id} tool={t} />)}</Section>}
          {recentTools.length > 0 && <Section title="Dùng gần đây">{recentTools.map((t) => <ToolCard key={t.id} tool={t} />)}</Section>}
          {GROUPS.map((g) => (
            <Section key={g.id} title={g.name} desc={g.desc} icon={<span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: g.color + '26', color: g.color }}><Icon name={g.icon} size={17} /></span>}>
              {TOOLS.filter((t) => t.group === g.id).map((t) => <ToolCard key={t.id} tool={t} />)}
            </Section>
          ))}
        </div>
      ) : (
        <Section title={favOnly ? 'Yêu thích' : groupById(group)?.name ?? (q ? `Kết quả cho “${q}”` : 'Công cụ theo nơi xử lý')} desc={`${filtered.length} công cụ`}>
          {filtered.map((t) => <ToolCard key={t.id} tool={t} />)}
          {!filtered.length && <p className="col-span-full rounded-xl border border-dashed border-line p-8 text-center text-mute">Không có công cụ khớp. Thử từ khóa khác, ví dụ “excel”, “sql”, “log”.</p>}
        </Section>
      )}
    </div>
  )
}

function Section({ title, desc, icon, children }: { title: string; desc?: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-4 flex items-center gap-3">{icon}<h2 className="font-display text-xl font-bold">{title}</h2>{desc && <p className="text-sm text-mute">{desc}</p>}</div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{children}</div>
    </section>
  )
}
