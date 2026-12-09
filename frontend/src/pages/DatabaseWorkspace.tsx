import { useEffect, useState } from 'react'
import { BarChart3, ChevronLeft, ChevronRight, Database, Download, Play, RefreshCw } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { currentDatabase, databaseSchema, loginDatabase, logoutDatabase, runDatabaseQuery, type DatabaseSchema, type DatabaseTable, type Engine, type QueryResult } from '../services/database'
import { transferToChart } from '../tools/chartTransfer'
import { downloadBlob, toCsv } from '../utils/format'

const mysqlExample = "SELECT '2026-12-01' AS ngay, 100 AS san_luong\nUNION ALL SELECT '2026-12-02', 112\nUNION ALL SELECT '2026-12-03', 124;";
const mongoExample = '{}'
const quote = (name:string,delimiter:string) => delimiter + name.replaceAll(delimiter,delimiter+delimiter) + delimiter
const size = 50
const chartRowLimit = 100_000

export default function DatabaseWorkspace() {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
    return (
      <section className="card space-y-4 p-5">
        <h1 className="text-xl font-semibold">Kết nối cơ sở dữ liệu</h1>
        <p>Mở DataToolHub trên máy bạn để đăng nhập MySQL hoặc MongoDB qua backend local.</p>
        <a className="btn-primary inline-flex" href={`http://localhost:5173/database${window.location.search}`}>
          Mở kết nối cơ sở dữ liệu local
        </a>
      </section>
    )
  }
  return <LocalDatabaseWorkspace />
}

function LocalDatabaseWorkspace() {
  const [params,setParams]=useSearchParams()
  const [engine,setEngine]=useState<Engine>(()=>params.get('engine')==='mongodb'?'mongodb':'mysql')
  const [activeDatabase,setActiveDatabase]=useState(()=>currentDatabase(engine))
  const [loginBusy,setLoginBusy]=useState(false)
  const [loginError,setLoginError]=useState('')
  const [status,setStatus]=useState<'loading'|'ready'|'unconfigured'|'offline'>('loading')
  const [limit,setLimit]=useState<number|null>(500)
  const [resultLimit,setResultLimit]=useState<number|null>(500)
  const [query,setQuery]=useState(engine==='mysql'?mysqlExample:mongoExample)
  const [collection,setCollection]=useState('')
  const [schema,setSchema]=useState<DatabaseSchema>()
  const [result,setResult]=useState<QueryResult>()
  const [filter,setFilter]=useState('')
  const [error,setError]=useState('')
  const [schemaError,setSchemaError]=useState('')
  const [reading,setReading]=useState(false)
  const [running,setRunning]=useState(false)
  const [page,setPage]=useState(0)
  const navigate=useNavigate()
  const count=result?.rows.length??0
  const pages=Math.max(1,Math.ceil(count/size))
  const results=result?.rows.slice(page*size,(page+1)*size)
  const names=schema?.tables.filter(table=>`${table.schema}.${table.name}`.toLowerCase().includes(filter.trim().toLowerCase()))
  const tablesBySchema=new Map<string,DatabaseTable[]>()
  for(const table of names??[]) {
    const tables=tablesBySchema.get(table.schema)
    if(tables) tables.push(table)
    else tablesBySchema.set(table.schema,[table])
  }
  const mysql=engine==='mysql'
  const example=mysql?mysqlExample:mongoExample
  const engineName=mysql?'MySQL':'MongoDB'

  async function refresh() {
    setReading(true);setSchemaError('')
    try {
      if (!currentDatabase(engine)) {setStatus('unconfigured');setSchema(undefined);return}
      setStatus('ready')
      try {setSchema(await databaseSchema(engine))}
      catch (e) {setSchema(undefined);setSchemaError((e as Error).message)}
    } catch(e) {setStatus('offline');setSchemaError((e as Error).message)}
    finally {setReading(false)}
  }

  useEffect(()=>{void refresh()},[engine])

  function changeEngine(next:Engine) {
    if(next===engine) return
    setStatus('loading');setSchema(undefined);setResult(undefined);setError('');setLoginError('');setFilter('')
    setCollection('')
    setQuery(next==='mysql'?mysqlExample:mongoExample)
    setActiveDatabase(currentDatabase(next))
    setEngine(next)
    setParams({engine:next},{replace:true})
  }

  async function connect(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form=event.currentTarget
    const data=new FormData(form)
    const password=form.elements.namedItem(mysql?'password':'uri')
    if(password instanceof HTMLInputElement) password.value=''
    setLoginBusy(true);setLoginError('')
    try {
      const name=await loginDatabase(engine,mysql?{
        host:String(data.get('host')??'').trim(),port:Number(data.get('port')),
        database:String(data.get('database')??'').trim(),username:String(data.get('username')??'').trim(),
        password:String(data.get('password')??''),tls:data.has('tls'),
      }:{uri:String(data.get('uri')??'').trim(),database:String(data.get('database')??'').trim()})
      setActiveDatabase(name)
      setResult(undefined);setError('')
      await refresh()
    } catch(e) {setLoginError((e as Error).message)}
    finally {setLoginBusy(false)}
  }

  async function disconnect() {
    setLoginBusy(true);setLoginError('')
    try {
      await logoutDatabase(engine)
      setActiveDatabase(undefined);setStatus('unconfigured');setSchema(undefined);setResult(undefined);setError('');setCollection('')
    } catch(e) {setLoginError((e as Error).message)}
    finally {setLoginBusy(false)}
  }

  async function execute() {
    if (!query.trim()||running||(!mysql&&!collection)) return
    setRunning(true);setError('');setResult(undefined);setPage(0)
    try {setResult(await runDatabaseQuery(engine,query,limit,collection));setResultLimit(limit)}
    catch(e) {setError((e as Error).message)}
    finally {setRunning(false)}
  }

  function selectTable(table:DatabaseTable) {
    if(!mysql) {setCollection(table.name);return}
    const delimiter=String.fromCharCode(96)
    setQuery(`SELECT *\nFROM ${quote(table.schema,delimiter)}.${quote(table.name,delimiter)};`)
  }

  function csv() {
    if (!result) return
    const safe=(value:string|null)=>value!==null&&(/^[\t\r\n]/.test(value)||/^\s*[=+@]/.test(value)||(/^\s*-/.test(value)&&!/^\s*-\d+(?:\.\d+)?(?:e[+-]?\d+)?\s*$/i.test(value)))?"'"+value:value
    const data=toCsv(result.columns.map(column=>safe(column)??''),result.rows.map(row=>row.map(safe)))
    downloadBlob(new Blob([data],{type:'text/csv;charset=utf-8'}),engine+'-results.csv')
  }

  function draw() {
    if (!result?.rows.length) return
    transferToChart({name:'Kết quả '+engineName,rows:[result.columns,...result.rows.slice(0,chartRowLimit).map(row=>row.map(cell=>cell??''))]})
    navigate('/charts')
  }

  return <div className="space-y-5">
    <header>
      <h1 className="flex items-center gap-3 font-display text-3xl font-extrabold sm:text-4xl"><Database className="text-uv-soft" /> Truy vấn cơ sở dữ liệu</h1>
      <p className="mt-2 text-sm text-mute">Đọc bảng MySQL hoặc tài liệu MongoDB, xuất CSV và vẽ biểu đồ từ kết quả.</p>
    </header>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Loại cơ sở dữ liệu">
      {(['mysql','mongodb'] as const).map(item=><button key={item} type="button" className={engine===item?'btn-primary':'btn-ghost'} aria-pressed={engine===item} disabled={reading||running||loginBusy} onClick={()=>changeEngine(item)}>{item==='mysql'?'MySQL':'MongoDB'}</button>)}
    </div>
    {!activeDatabase&&<form key={engine} onSubmit={event=>void connect(event)} className="panel space-y-3 p-4" autoComplete="off">
      <h2 className="font-semibold">Đăng nhập {engineName}</h2>
      <p className="text-sm text-mute">Dùng tài khoản {engineName} được cấp quyền đọc. Phiên hết hạn sau 30 phút không sử dụng.</p>
      {mysql?<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_2fr_2fr_2fr]">
        <label className="text-sm">Host<input className="input mt-1" name="host" defaultValue="127.0.0.1" maxLength={253} required /></label>
        <label className="text-sm">Cổng<input className="input mt-1" name="port" type="number" min={1} max={65535} defaultValue={3306} required /></label>
        <label className="text-sm">Cơ sở dữ liệu<input className="input mt-1" name="database" maxLength={64} required /></label>
        <label className="text-sm">Tài khoản<input className="input mt-1" name="username" maxLength={128} autoComplete="off" required /></label>
        <label className="text-sm">Mật khẩu<input className="input mt-1" name="password" type="password" maxLength={1024} autoComplete="off" /></label>
      </div>:<div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <label className="text-sm">Chuỗi kết nối MongoDB<input className="input mt-1" name="uri" type="password" maxLength={4096} placeholder="mongodb://127.0.0.1:27017 hoặc mongodb+srv://…" autoComplete="off" required /></label>
        <label className="text-sm">Tên database<input className="input mt-1" name="database" maxLength={63} required /></label>
      </div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {mysql&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tls" /> Yêu cầu TLS và xác minh chứng chỉ</label>}
        <button type="submit" className="btn-primary" disabled={loginBusy||reading}>{loginBusy?'Đang kết nối…':'Đăng nhập và kết nối'}</button>
      </div>
    </form>}
    {activeDatabase&&<div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="text-sm">Phiên {engineName} · <strong className="break-all">{activeDatabase}</strong></p>
      <button type="button" className="btn-ghost" disabled={loginBusy||running||reading} onClick={()=>void disconnect()}>Ngắt kết nối</button>
    </div>}
    {loginError&&<p role="alert" className="panel whitespace-pre-line p-3 text-sm text-bad">{loginError}</p>}
    <div className="grid items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="panel min-w-0 space-y-3 p-4" aria-label="Cấu trúc cơ sở dữ liệu">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold">{mysql?'Bảng':'Collections'}</h2>
          <button type="button" className="btn-ghost !px-2" disabled={reading} onClick={()=>void refresh()} aria-label="Làm mới kết nối" title="Làm mới kết nối"><RefreshCw size={16} className={reading?'animate-spin':''} /></button>
        </div>
        {schemaError&&<p role="alert" className="whitespace-pre-line text-sm text-bad">{schemaError}</p>}
        {schema&&<>
          <input className="input" value={filter} onChange={e=>setFilter(e.target.value)} placeholder={mysql?'Tìm bảng hoặc schema':'Tìm collection'} aria-label={mysql?'Tìm bảng hoặc schema':'Tìm collection'} />
          {schema.truncated&&<p className="text-xs text-warn">Danh mục hiển thị 1.000 {mysql?'cột':'collection'} đầu tiên.</p>}
          <div className="max-h-[520px] space-y-2 overflow-auto">
            {mysql?[...tablesBySchema].map(([name,tables])=><section key={name} className="space-y-2" aria-label={name}>
              <h3 className="sticky top-0 z-10 break-all rounded-md bg-ink-800 px-3 py-2 font-mono text-xs font-semibold text-uv-soft">{name}</h3>
              {tables.map(table=><details className="rounded-lg border border-line px-3 py-2" key={table.name}>
                <summary className="cursor-pointer break-all font-mono text-xs">{table.name}</summary>
                <ul className="my-2 space-y-1">
                  {table.columns.map(column=><li key={column.name} className="flex flex-wrap items-baseline gap-x-2 break-all text-xs"><span>{column.name}</span><span className="text-mute">{column.type}</span></li>)}
                </ul>
                <button type="button" className="btn-ghost !py-1" disabled={running} onClick={()=>selectTable(table)}>Tạo SELECT</button>
              </details>)}
            </section>):names?.map(table=><button key={table.name} type="button" className={`w-full break-all text-left ${collection===table.name?'btn-primary':'btn-ghost'}`} aria-pressed={collection===table.name} onClick={()=>selectTable(table)} disabled={running}>{table.name}</button>)}
            {!names?.length&&<p className="text-sm text-mute">{mysql?'Không có bảng phù hợp.':'Không có collection phù hợp.'}</p>}
          </div>
        </>}
      </aside>
      <section className="panel min-w-0 space-y-3 p-4" aria-label={mysql?'Trình soạn SQL':'Bộ lọc tài liệu'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="database-query" className="font-semibold">{mysql?'Câu truy vấn SQL':'Bộ lọc JSON'}</label>
          <button type="button" className="btn-ghost" disabled={running} onClick={()=>setQuery(example)}>{mysql?'Nạp truy vấn mẫu':'Xóa bộ lọc'}</button>
        </div>
        {!mysql&&<p className="text-sm text-mute">{collection?<>Collection: <strong className="break-all text-fg">{collection}</strong></>:'Chọn một collection ở bên trái. Bộ lọc {} lấy các tài liệu đầu tiên.'}</p>}
        <textarea id="database-query" className="input min-h-[240px] resize-y font-mono leading-6" spellCheck={false} maxLength={24_000} value={query} disabled={running} onChange={e=>setQuery(e.target.value)} />
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="text-sm">Giới hạn dòng
            <select className="input mt-1" value={limit??'all'} disabled={running} onChange={e=>setLimit(e.target.value==='all'?null:Number(e.target.value))}>
              {[100,500,1000,5000,10000].map(n=><option key={n} value={n}>{n.toLocaleString('vi-VN')}</option>)}
              <option value="all">Tất cả</option>
            </select>
          </label>
          <button type="button" className="btn-primary" disabled={running||status!=='ready'||!query.trim()||(!mysql&&!collection)} onClick={()=>void execute()}><Play size={16} /> {running?'Đang truy vấn…':mysql?'Chạy truy vấn':'Đọc tài liệu'}</button>
        </div>
        {error&&<p role="alert" className="whitespace-pre-line rounded-lg bg-bad/10 p-3 text-sm text-bad">{error}</p>}
      </section>
    </div>
    {result&&<section className="panel min-w-0 overflow-hidden" aria-label="Kết quả truy vấn">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
        <div>
          <h2 className="font-semibold">Kết quả truy vấn</h2>
          <p className="text-sm text-mute">{count.toLocaleString('vi-VN')} dòng · {result.columns.length} cột</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" onClick={csv}><Download size={16}/> Tải CSV</button>
          <button type="button" className="btn-primary" disabled={!count} onClick={draw}><BarChart3 size={16}/> {count>chartRowLimit?'Vẽ 100.000 dòng đầu':'Vẽ từ kết quả'}</button>
        </div>
      </div>
      {result.truncated&&<p className="px-4 py-2 text-sm text-warn">{resultLimit===null?'Kết quả đạt giới hạn dung lượng hoặc số cột.':'Kết quả đạt giới hạn số dòng, dung lượng hoặc số cột.'} Hãy thu hẹp truy vấn nếu cần xem tiếp.</p>}
      {result.cells_truncated&&<p className="px-4 py-2 text-sm text-warn">Một số ô dài được rút gọn sau 4.096 ký tự.</p>}
      <div className="max-h-[550px] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-ink-800"><tr><th className="px-3 py-2">#</th>{result.columns.map((column,i)=><th className="whitespace-nowrap px-3 py-2" key={i}>{column}</th>)}</tr></thead>
          <tbody>{results?.map((row,i)=><tr key={i} className="border-t border-line/60 odd:bg-ink-900/50">
            <td className="px-3 py-2 text-mute">{page*size+i+1}</td>
            {row.map((cell,j)=><td title={cell??'NULL'} className="max-w-80 truncate whitespace-nowrap px-3 py-2 font-mono text-xs" key={j}>{cell??<span className="text-mute">NULL</span>}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {!count&&<p className="px-4 py-3 text-sm text-mute">Truy vấn không trả về bản ghi.</p>}
      {pages>1&&<div className="flex items-center justify-end gap-3 border-t border-line p-3">
        <button type="button" className="btn-ghost" disabled={page===0} onClick={()=>setPage(i=>i-1)} aria-label="Trang trước"><ChevronLeft size={16}/></button>
        <span className="text-sm text-mute">{page+1} / {pages}</span>
        <button type="button" className="btn-ghost" disabled={page+1>=pages} onClick={()=>setPage(i=>i+1)} aria-label="Trang sau"><ChevronRight size={16}/></button>
      </div>}
    </section>}
  </div>
}
