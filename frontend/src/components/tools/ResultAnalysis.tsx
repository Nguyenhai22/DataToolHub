import {lazy,Suspense,useMemo,useState} from 'react'
import type {TableData} from '../../types'
import {downloadBlob,toCsv} from '../../utils/format'
import {CopyButton} from '../common/CopyButton'
import {filterRows,filterOps,type RowFilter} from '../../pages/chartAnalysis'
const Chart=lazy(()=>import('./AnalysisChart'))
const fmt=(x:number)=>Number.isFinite(x)?x.toLocaleString('vi-VN',{maximumFractionDigits:4}):'—'
const number=(s:string)=>s?.trim()?Number(s):NaN

export function describe(values:number[],method:string){
  const a=values.filter(Number.isFinite).sort((a,b)=>a-b),n=a.length
  if(!n)return null
  const q=(arr:number[],p:number)=>{
    const rank=(arr.length-1)*p,i=Math.floor(rank)
    return arr[i]+(arr[Math.ceil(rank)]-arr[i])*(rank-i)
  }
  const mean=a.reduce((s,x)=>s+x/n,0)
  const sd=n>1?Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/(n-1)):NaN
  const median=q(a,.5),iqr=q(a,.75)-q(a,.25)
  const mad=q(a.map(x=>Math.abs(x-median)).sort((a,b)=>a-b),.5)
  const [lo,hi]=method==='IQR'?[q(a,.25)-1.5*iqr,q(a,.75)+1.5*iqr]:
    method==='MAD'?[median-3.5*mad/.67449,median+3.5*mad/.67449]:[mean-3*sd,mean+3*sd]
  const outside=(x:number)=>Number.isFinite(x)&&(x<lo||x>hi)
  return {outside,stats:{'Số hợp lệ':n,'Trung bình':mean,'Trung vị':median,'Độ lệch mẫu':sd,'CV (%)':mean?100*sd/Math.abs(mean):NaN,
    Min:a[0],P10:q(a,.1),P25:q(a,.25),P75:q(a,.75),P90:q(a,.9),P95:q(a,.95),P99:q(a,.99),Max:a[n-1],IQR:iqr,MAD:mad,
    'Cận dưới':lo,'Cận trên':hi,'Ngoại lệ':a.filter(outside).length}}
}

export function OeeScenario({base}:{base:number[]}){
  const [ratios,set]=useState(base)
  const [goal,target]=useState(85)
  const score=(a:number[])=>100*a.reduce((p,x)=>p*x,1)
  const result=score(ratios)
  return <section className="rounded-xl border border-line p-4 space-y-3 text-sm">
    <div className="flex flex-wrap justify-between items-center gap-2"><b>Mô phỏng OEE</b><button type="button" className="btn-ghost" onClick={()=>{set(base);target(85)}}>Đặt lại</button></div>
    <label className="flex gap-2 items-center">Mục tiêu (%)<input className="input !w-24" type="number" min={0} max={100} value={goal} onChange={e=>target(Math.max(0,Math.min(100,+e.target.value)))}/></label>
    {['Availability','Performance','Quality'].map((name,i)=>{
      const other=score(ratios.filter((_,j)=>j!==i))
      return <label className="block" key={name}>{name} · {fmt(ratios[i]*100)}%
        <input className="block w-full accent-violet-500" type="range" min="0" max="100" step=".1" value={ratios[i]*100} onChange={e=>set(ratios.map((x,j)=>i===j?+e.target.value/100:x))}/>
        <span className="text-mute text-xs">Chỉ đổi yếu tố này cần {goal>other?'trên 100% (không khả thi)':fmt(goal?goal*100/other:0)+'%'} · Tăng 1 điểm % giúp OEE tăng {fmt(other*Math.min(.01,1-ratios[i]))} điểm %</span>
      </label>
    })}
    <div className="h-2 rounded bg-ink-700"><div className="h-full rounded bg-uv" style={{width:result+'%'}}/></div>
    <b className={result>=goal?'text-ok':'text-warn'}>{fmt(score(base))}% → {fmt(result)}% · {result>=goal?'Đạt mục tiêu':'Thiếu '+fmt(goal-result)+' điểm %'}</b>
  </section>
}

export default function ResultAnalysis({t}:{t:TableData}){
  const {columns:headers}=t
  const source=useMemo(()=>t.rows.map(r=>headers.map((_,i)=>String(r[i]??''))),[t,headers])
  const [compare,split]=useState(false)
  const [mode,show]=useState('Bảng')
  const [query,search]=useState('')
  const [sort,order]=useState({index:-1,sign:1})
  const [method,choose]=useState('IQR')
  const [metric,measure]=useState(()=>['Lần đo theo nhóm','Nhật ký dừng máy'].includes(t.title??'')?2:t.title==='Bảng Pareto'?3:Math.max(0,headers.findIndex((_,i)=>source.some(r=>Number.isFinite(number(r[i]))))))
  const [picked,pick]=useState<{column:number,value:string}|null>(null)
  const [rules,filter]=useState<RowFilter[]>([])
  const [limit,more]=useState(100)
  const [printing,printMode]=useState(false)
  const [only,restrict]=useState(false)
  const [logic,setLogic]=useState('AND')
  const filtered=useMemo(()=>{
    const base=query?source.filter(r=>r.some(c=>c.toLowerCase().includes(query.toLowerCase()))):source
    const active=rules.filter(r=>r.value.trim()||['blank','filled'].includes(r.op))
    if(!active.length)return base
    return logic==='AND'?filterRows(base,active):base.filter(r=>active.some(rule=>filterRows([r],[rule]).length))
  },[source,query,rules,logic])
  const stats=useMemo(()=>mode==='Thống kê'?describe(filtered.map(r=>number(r[metric])),method):null,[filtered,metric,method,mode])
  const rows=useMemo(()=>{
    let a=filtered
    if(mode==='Biểu đồ'&&picked)a=a.filter(r=>r[picked.column]===picked.value)
    if(stats&&only)a=a.filter(r=>stats.outside(number(r[metric])))
    const {index:i,sign}=sort
    const collator=new Intl.Collator('vi',{numeric:true})
    return i<0?a:[...a].sort((a,b)=>sign*((number(a[i])-number(b[i]))||collator.compare(a[i],b[i])))
  },[filtered,sort,mode,picked,stats,only,metric])
  const title=t.title??'Bảng kết quả'
  const total=t.total??source.length
  function reset(){search('');filter([]);pick(null);restrict(false);order({index:-1,sign:1});more(100)}
  function exportRows(){
    const safe=(s:string)=>/^[\s]*[=+@-]/.test(s)&&!Number.isFinite(number(s))?"'"+s:s
    downloadBlob(new Blob([toCsv(headers.map(safe),rows.map(r=>r.map(safe)))],{type:'text/csv;charset=utf-8'}),title+'.csv')
  }
  function excel(){
    const cell=(s:string)=>'<Cell><Data ss:Type="'+(/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)&&s.length<16?'Number':'String')+'">'+s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')+'</Data></Cell>'
    const body=[headers,...rows].map(r=>'<Row>'+r.map(cell).join('')+'</Row>').join('')
    const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Data"><Table>'+body+'</Table></Worksheet></Workbook>'
    downloadBlob(new Blob([xml],{type:'application/vnd.ms-excel'}),title+'.xml')
  }
  return <section className="min-w-0 rounded-xl border border-line bg-ink-900/40 p-3 space-y-3 text-sm overflow-auto fullscreen:bg-ink-900">
    <div className="flex flex-wrap gap-2 items-center"><strong className="mr-auto">{title}</strong>
      <button type="button" className="btn-ghost" onClick={e=>document.fullscreenElement?document.exitFullscreen():e.currentTarget.closest('section')?.requestFullscreen?.()}>Toàn màn hình</button>
    </div>
    {total>source.length&&<p className="text-xs text-warn">Chỉ phân tích {fmt(source.length)} / {fmt(total)} dòng có trong bản xem trước.</p>}
    {!!source.length&&<><div className="flex flex-wrap gap-1">{['Bảng','Biểu đồ','Thống kê'].map(m=><button type="button" key={m} className={mode===m?'btn-primary':'btn-ghost'} aria-pressed={mode===m} onClick={()=>{show(m);pick(null);restrict(false)}}>{m}</button>)}</div>
    <div className="flex flex-wrap gap-2">
      <input className="input flex-1 min-w-28" placeholder="Tìm trong bảng…" value={query} onChange={e=>{search(e.target.value);pick(null)}}/>
      <button type="button" className="btn-ghost" disabled={rules.length>=5} onClick={()=>filter([...rules,{id:Date.now(),column:0,op:'contains',value:''}])}>+ Điều kiện</button>
      {rules.length>1&&<select aria-label="Kết hợp điều kiện" className="input !w-auto" value={logic} onChange={e=>setLogic(e.target.value)}><option>AND</option><option>OR</option></select>}
      <button type="button" className="btn-ghost" onClick={reset}>Đặt lại</button>
    </div>
    {rules.map(rule=>{
      const update=(patch:Partial<RowFilter>)=>{filter(rules.map(r=>r===rule?{...r,...patch}:r));pick(null)}
      return <div key={rule.id} className="flex gap-1">
        <select className="input min-w-0" aria-label="Cột lọc" value={rule.column} onChange={e=>update({column:+e.target.value})}>{headers.map((h,i)=><option key={i} value={i}>{h}</option>)}</select>
        <select className="input min-w-0" aria-label="Phép lọc" value={rule.op} onChange={e=>update({op:e.target.value as RowFilter['op']})}>{filterOps.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
        {!['blank','filled'].includes(rule.op)&&<input className="input min-w-0" aria-label="Giá trị lọc" value={rule.value} onChange={e=>update({value:e.target.value})}/>}
        <button type="button" className="btn-ghost" aria-label="Xóa điều kiện" onClick={()=>filter(rules.filter(r=>r!==rule))}>×</button>
      </div>
    })}
    {mode==='Biểu đồ'&&<Suspense fallback="Đang tải…"><Chart title={title} headers={headers} rows={filtered} onPick={(column,value)=>pick({column,value})}/>
      <button type="button" className="btn-ghost" onClick={()=>split(!compare)}>{compare?'Ẩn biểu đồ thứ hai':'+ Biểu đồ đối chiếu'}</button>
      {compare&&<Chart title={title+' · 2'} headers={headers} rows={filtered} onPick={(column,value)=>pick({column,value})}/>}
      {picked&&<button type="button" className="btn-ghost" onClick={()=>pick(null)}>{headers[picked.column]} · {picked.value} ×</button>}
    </Suspense>}
    {mode==='Thống kê'&&<>
      <div className="grid grid-cols-2 gap-2"><label>Cột phân tích<select className="input" value={metric} onChange={e=>measure(+e.target.value)}>{headers.map((h,i)=><option value={i} key={i}>{h}</option>)}</select></label>
      <label>Ngưỡng ngoại lệ<select className="input" value={method} onChange={e=>choose(e.target.value)}><option value="IQR">1,5 × IQR</option><option value="MAD">Z hiệu chỉnh ±3,5 (MAD)</option><option>Z-score ±3</option></select></label></div>
      {stats?<><dl className="grid grid-cols-3 gap-1">{Object.entries(stats.stats).map(([k,v])=><div key={k} className="rounded bg-ink-700 p-2"><dt className="text-xs text-mute">{k}</dt><dd>{fmt(v)}</dd></div>)}</dl>
      <label><input type="checkbox" checked={only} onChange={e=>restrict(e.target.checked)}/> Chỉ xem ngoại lệ</label></>:<p>Không có số hợp lệ. Chọn cột khác để phân tích.</p>}
    </>}
    </>}
    <div className="flex flex-wrap gap-2 items-center"><span className="mr-auto text-xs text-mute">{fmt(rows.length)} / {fmt(source.length)} dòng</span><CopyButton label="Copy bảng" text={[headers,...rows].map(r=>r.join('\t')).join('\n')}/><button type="button" className="btn-ghost" onClick={exportRows}>CSV</button>
      <button type="button" className="btn-ghost" onClick={excel}>Excel XML</button>
      <button type="button" className="btn-ghost" onClick={e=>{const panel=e.currentTarget.closest('section')!;panel.classList.add('print-analysis');printMode(true);requestAnimationFrame(()=>requestAnimationFrame(()=>{try{window.print()}finally{panel.classList.remove('print-analysis');printMode(false)}}))}}>In / PDF</button></div>
    <div className="overflow-auto max-h-[400px]"><table className="w-full text-left whitespace-nowrap text-xs">
      <thead className="sticky top-0 bg-ink-700 text-uv-soft"><tr>{headers.map((h,i)=><th key={i}><button type="button" className="p-2" onClick={()=>order({index:i,sign:sort.index===i?-sort.sign:1})}>{h} {i===sort.index?sort.sign>0?'↑':'↓':'↕'}</button></th>)}</tr></thead>
      <tbody>{rows.slice(0,printing?rows.length:limit).map((r,i)=><tr key={i} className="odd:bg-ink-900 hover:bg-ink-600">{r.map((c,j)=><td className={'max-w-[300px] truncate p-2 '+(j===metric&&stats?.outside(number(c))?'text-warn bg-warn/10':title==='Khác giá trị (cùng khóa)'&&['Giá trị A','Giá trị B'].includes(headers[j])?'text-warn bg-warn/10':'')} key={j} title={c}>{c||'∅'}</td>)}</tr>)}</tbody>
    </table>{!rows.length&&<p className="p-2">Không có dòng nào.</p>}</div>
    {rows.length>limit&&<button type="button" className="btn-ghost" onClick={()=>more(limit+100)}>Xem thêm</button>}
  </section>
}
