import {useState} from 'react'
import type {Result} from '../../types'
import {nf} from '../../utils/format'
type Plan=NonNullable<Result['balance']>

export function measureLine(loads:number[]){
  const cycle=loads.reduce((m,x)=>Math.max(m,x),0)
  const work=loads.reduce((s,x)=>s+x,0)
  return [cycle,cycle?100*work/(loads.length*cycle):null,cycle*loads.length-work,cycle?Math.floor(3600/cycle):null]
}

export default function BalanceScenario({plan}:{plan:Plan}){
  const {names,tasks}=plan
  const [takt,setTakt]=useState(plan.takt)
  const [count,resize]=useState(names.length)
  const [assign,set]=useState(()=>tasks.map(t=>t.station))
  function loads(n:number[],size:number){
    const a=Array<number>(size).fill(0)
    tasks.forEach(({seconds},i)=>a[n[i]]+=seconds)
    return a
  }
  const current=loads(assign,count)
  const before=measureLine(loads(tasks.map(t=>t.station),names.length))
  const after=measureLine(current)
  function move(i:number,to:number){
    if(!Number.isInteger(i)||i<0||i>=tasks.length)return
    set(assign.map((s,j)=>i===j?to:s))
  }
  function auto(){
    const a=Array<number>(count).fill(0)
    const next=[...assign]
    tasks.map((_,i)=>i).sort((a,b)=>tasks[b].seconds-tasks[a].seconds).forEach(i=>{
      const target=a.indexOf(Math.min(...a))
      next[i]=target
      a[target]+=tasks[i].seconds
    })
    set(next)
  }
  return <details className="rounded-xl border border-line p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Mô phỏng cân bằng chuyền · Trước và sau</summary>
    <p className="text-xs text-mute my-3">Kéo thao tác sang trạm khác hoặc chọn trạm đích. Gợi ý xếp việc dài trước vào trạm ít tải nhất, giả định các thao tác độc lập và mỗi trạm có một người. Kiểm tra thứ tự kỹ thuật trước khi áp dụng.</p>
    <div className="flex flex-wrap gap-2 items-end">
      <label>Takt (giây)<input className="input !w-24 ml-1" value={takt} type="number" min=".01" step=".01" onChange={e=>setTakt(Math.max(.01,+e.target.value))}/></label>
      <button type="button" className="btn-ghost" disabled={count<=1} onClick={()=>{resize(count-1);set(assign.map(i=>Math.min(i,count-2)))}}>− Trạm</button>
      <button type="button" className="btn-ghost" disabled={count>=100} onClick={()=>resize(count+1)}>+ Trạm</button>
      <button type="button" className="btn-primary" onClick={auto}>Gợi ý phân bổ</button>
      <button type="button" className="btn-ghost" onClick={()=>{resize(names.length);set(tasks.map(t=>t.station));setTakt(plan.takt)}}>Đặt lại</button>
    </div>
    <table className="w-full my-3 text-right"><thead><tr><th className="text-left">Chỉ số</th><th>Gốc</th><th>Mô phỏng</th></tr></thead>
      <tbody>{['Chu kỳ (s)','Hiệu suất (%)','Chờ (s/chu kỳ)','Sản phẩm/giờ'].map((name,i)=><tr key={i}><td className="text-left">{name}</td>{[before[i],after[i]].map((v,j)=><td key={j}>{v===null?'—':nf(v)}</td>)}</tr>)}</tbody></table>
    <div className="space-y-2 max-h-96 overflow-auto">{current.map((load,i)=><div key={i} className="rounded-lg bg-ink-700 p-2" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('application/x-task-index');if(id)move(+id,i)}}>
      <div className="flex justify-between"><b>{names[i]??'Trạm mới '+(i+1)}</b><span className={load>takt?'text-warn':'text-ok'}>{nf(load)} s · {nf(load/takt*100)}%</span></div>
      <div className="h-1 rounded bg-ink-900 my-2"><div className={load>takt?'h-full bg-warn':'h-full bg-ok'} style={{width:Math.min(load/takt*100,100)+'%'}}/></div>
      {tasks.map((t,j)=>assign[j]===i&&<label key={j} draggable onDragStart={e=>e.dataTransfer.setData('application/x-task-index',String(j))} className="cursor-grab flex items-center justify-between gap-2 py-1 text-xs">⠿ {t.name} · {nf(t.seconds)} s
        <select className="input !w-32 !py-1" value={i} onChange={e=>move(j,+e.target.value)}>{current.map((_,k)=><option key={k} value={k}>{names[k]??'Trạm mới '+(k+1)}</option>)}</select></label>)}
    </div>)}</div>
  </details>
}
