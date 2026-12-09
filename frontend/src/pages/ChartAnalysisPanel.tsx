import { useId, useMemo } from 'react'
import { filterOps, filterSuggestions, MAX_CHART_FILTERS, references, type FilterOp, type Reference, type RowFilter } from './chartAnalysis'
import type { Row } from './chartOptions'

type FilterProps={
  headers:string[];rows:Row[];draft:RowFilter[];applied:number;filtered:number;wide?:boolean;
  update:(filter:RowFilter)=>void;add:()=>void;remove:(id:number)=>void;apply:()=>void;reset:()=>void;error:string;
}
type Props={
  filters?:FilterProps
  reference:Reference;setReference:(mode:Reference)=>void;target:string;setTarget:(value:string)=>void;
  color:string;setColor:(value:string)=>void;line:{label:string;value:number;axis:string}|null;
}
function FilterValue({rule,rows,update}:{rule:RowFilter;rows:Row[];update:FilterProps['update']}) {
  const listId=useId()
  const values=useMemo(()=>filterSuggestions(rows,rule.column,rule.value),[rows,rule.column,rule.value])
  return <>
    <input className="input" aria-label="Giá trị lọc" placeholder="Chọn hoặc nhập" list={listId}
      value={rule.value} onChange={e=>update({...rule,value:e.target.value})} />
    <datalist id={listId}>{values.map(value=><option key={value} value={value}/>)}</datalist>
  </>
}

export function ChartRowFilters(props:FilterProps) {
  return <section className="space-y-3" aria-label="Bộ lọc biểu đồ">
      <div>
        <h2 className="font-semibold">Lọc dữ liệu đầu vào</h2>
        <p className="text-xs text-mute">{props.filtered.toLocaleString('vi-VN')} / {props.rows.length.toLocaleString('vi-VN')} dòng · {props.applied}/{MAX_CHART_FILTERS} bộ lọc đang áp dụng</p>
      </div>
      <form className="space-y-2" onSubmit={event=>{event.preventDefault();props.apply()}}>
        <div className={props.wide?'grid gap-2 sm:grid-cols-2 2xl:grid-cols-3':'space-y-2'}>
        {props.draft.map((rule,i)=>{
          const blank=rule.op==='blank'||rule.op==='filled'
          return <div key={rule.id} className="space-y-2 rounded-lg border border-line p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-mute">{i===0?'Điều kiện':'Và điều kiện'}</span>
              <button type="button" className="rounded px-2 text-xs text-mute hover:text-bad" onClick={()=>props.remove(rule.id)}>Bỏ</button>
            </div>
            <select className="input" aria-label="Cột lọc" value={rule.column} onChange={e=>props.update({...rule,column:Number(e.target.value),value:''})}>
              {props.headers.map((h,index)=><option value={index} key={index}>{index+1}. {h||'(Không tên)'}</option>)}
            </select>
            <div className={blank?'':'grid grid-cols-2 gap-2'}>
              <select className="input" aria-label="Điều kiện lọc" value={rule.op} onChange={e=>props.update({...rule,op:e.target.value as FilterOp})}>
                {filterOps.map(([key,name])=><option key={key} value={key}>{name}</option>)}
              </select>
              {!blank&&<FilterValue rule={rule} rows={props.rows} update={props.update} />}
            </div>
          </div>
        })}
        </div>
        {props.error&&<p role="alert" className="text-xs text-bad">{props.error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" disabled={props.draft.length>=MAX_CHART_FILTERS||!props.headers.length} onClick={props.add}>Thêm bộ lọc ({props.draft.length}/{MAX_CHART_FILTERS})</button>
          {!!(props.draft.length||props.applied)&&<>
            <button type="submit" className="btn-primary">Áp dụng lọc</button>
            <button type="button" className="btn-ghost" onClick={props.reset}>Xóa bộ lọc</button>
          </>}
        </div>
      </form>
    </section>
}

export default function ChartAnalysisPanel(props:Props) {
  return <div className="space-y-4">
    {props.filters&&<ChartRowFilters {...props.filters}/>}
    <section className="space-y-2 border-t border-line pt-3">
      <h2 className="font-semibold">Đường tham chiếu</h2>
      <label className="block text-xs">Cách tính
        <select className="input mt-1" value={props.reference} onChange={e=>props.setReference(e.target.value as Reference)}>
          {references.map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      {props.reference==='target'&&<label className="block text-xs">Giá trị mục tiêu
        <input type="number" step="any" className="input mt-1" value={props.target} onChange={e=>props.setTarget(e.target.value)} />
      </label>}
      {props.reference!=='off'&&<label className="flex items-center gap-2 text-xs">Màu đường
        <input type="color" className="h-7 w-9 cursor-pointer bg-transparent" value={props.color} onChange={e=>props.setColor(e.target.value)} />
      </label>}
      {props.line?<p className="text-xs text-mute">{props.line.label} trên trục {props.line.axis}: <strong className="text-fg">{props.line.value.toLocaleString('vi-VN',{maximumFractionDigits:4})}</strong></p>:
        <p className="text-xs text-mute">Dùng giá trị đang vẽ trên trục số của biểu đồ cột, đường hoặc điểm.</p>}
    </section>
  </div>
}
