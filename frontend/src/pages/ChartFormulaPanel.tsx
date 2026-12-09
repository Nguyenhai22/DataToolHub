import { useMemo, useRef, useState } from 'react'
import { calculateColumn, columnReference, formulaGroups, formulaTemplate } from './chartFormula'

type Props = {
  headers: string[]
  rows: string[][]
  columns?: {name:string;formula:string;missing:number}[]
  name: string
  formula: string
  error: string
  setName: (name:string)=>void
  setFormula: (formula:string)=>void
  onSubmit: (event:React.FormEvent<HTMLFormElement>)=>void
  removeLast: ()=>void
  close: ()=>void
  editIndex: number|null
  edit: (index:number)=>void
  cancelEdit: ()=>void
}
const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('đ','d')

export default function ChartFormulaPanel(props:Props) {
  const {headers,rows,columns,name,formula,error,setName,setFormula,onSubmit,removeLast,close}=props
  const [search,setSearch]=useState('')
  const editor=useRef<HTMLTextAreaElement>(null)
  const {a,b,text,suggestions}=useMemo(()=>{
    const sample=rows.slice(0,40)
    const available=headers.map((header,index)=>({
      header,index,ref:columnReference(header,index,headers),
      numeric:sample.some(row=>row[index]?.trim()!==''&&Number.isFinite(Number(row[index])))
        &&sample.every(row=>!row[index]?.trim()||Number.isFinite(Number(row[index]))),
    }))
    const nums=available.filter(column=>column.numeric)
    const first=nums[0]?.ref??available[0]?.ref??'C1'
    return {a:first,b:nums[1]?.ref??nums[0]?.ref??available[1]?.ref??first,text:available.find(column=>!column.numeric)?.ref??first,suggestions:available}
  },[headers,rows])
  const preview=useMemo(()=>{
    if(!formula.trim()) return undefined
    try{return calculateColumn(formula,headers,rows.slice(0,4)).values}
    catch{return undefined}
  },[formula,headers,rows])
  const term=normalize(search.trim())
  const filtered=suggestions.filter(column=>normalize(`C${column.index+1} ${column.header}`).includes(term))
  const selectTemplate=(title:string,expression:string)=>{
    setFormula(expression)
    if(!name.trim()) setName(title)
    editor.current?.focus()
  }
  const insert=(value:string)=>{
    const field=editor.current
    if(!field) return
    const start=field.selectionStart??formula.length,end=field.selectionEnd??start
    const next=formula.slice(0,start)+value+formula.slice(end)
    if(next.length>500) return
    setFormula(next)
    requestAnimationFrame(()=>{field.focus();field.setSelectionRange(start+value.length,start+value.length)})
  }
  return <section className="panel space-y-4 p-4 sm:p-5" aria-label="Cột công thức">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-display text-xl font-bold">Cột công thức</h2><p className="text-xs text-mute">Tính từng dòng trước khi biểu đồ gộp nhóm.</p></div>
      <button type="button" className="btn-ghost" onClick={close}>Đóng</button>
    </div>
    <form className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" onSubmit={onSubmit}>
      <div className="min-w-0 space-y-3">
        <label className="block text-sm">Tên cột mới
          <input className="input mt-1" value={name} maxLength={100} onChange={e=>setName(e.target.value)} placeholder="Ví dụ: Tỷ lệ đạt" readOnly={props.editIndex!==null} required />
        </label>
        <label className="block text-sm">Công thức
          <textarea ref={editor} className="input mt-1 font-mono" rows={3} value={formula} maxLength={500} onChange={e=>setFormula(e.target.value)} placeholder={a+' - '+b} required />
        </label>
        <div className="flex flex-wrap gap-1.5" aria-label="Mẫu công thức">
          {[
            ['Chênh lệch',a+' - '+b],
            ['Tỷ lệ (%)','IFERROR(ROUND('+a+' / '+b+' * 100, 2), 0)'],
            ['Tổng','SUM('+a+', '+b+')'],
            ['Đạt / Không đạt',formulaTemplate('IF',a,b,text)],
          ].map(([title,expression])=><button type="button" key={title} className="chip hover:text-fg" onClick={()=>selectTemplate(title,expression)}>{title}</button>)}
        </div>
        {preview&&<div aria-label="Xem trước công thức" className="flex flex-wrap items-center gap-2 text-xs text-mute">Xem trước
          {preview.map((value,i)=><code key={i} className="max-w-40 truncate rounded bg-ink-700 px-2 py-1 text-fg" title={value}>{value||'∅'}</code>)}
        </div>}
        {error&&<p role="alert" className="text-sm text-bad">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary">{props.editIndex===null?'Thêm cột công thức':'Lưu công thức'}</button>
          {props.editIndex!==null&&<button type="button" className="btn-ghost" onClick={props.cancelEdit}>Hủy sửa</button>}
        </div>
      </div>
      <div className="min-w-0 space-y-3">
        <label className="block text-sm">Tìm và chèn cột
          <input type="search" className="input mt-1" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tên cột hoặc C1, C2…" />
        </label>
        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-auto">
          {filtered.map(({header,index,ref})=><button type="button" key={index} title={ref} className="chip max-w-full hover:text-fg" onClick={()=>insert(ref)}>
            <span className="shrink-0 font-mono text-uv-soft">C{index+1}</span><span className="truncate">{header||'(Không tên)'}</span>
          </button>)}
          {!filtered.length&&<p className="text-xs text-mute">Không có cột phù hợp.</p>}
        </div>
        <label className="block text-sm">Gợi ý hàm Excel
          <select className="input mt-1" value="" onChange={e=>{if(e.target.value) selectTemplate(e.target.value,formulaTemplate(e.target.value,a,b,text))}}>
            <option value="">Chọn hàm để nạp ví dụ</option>
            {formulaGroups.map(group=><optgroup key={group.name} label={group.name}>{group.functions.map(fn=><option key={fn}>{fn}</option>)}</optgroup>)}
          </select>
        </label>
        <p className="text-xs text-mute">Dùng dấu chấm cho số thập phân. Phân cách đối số bằng dấu phẩy hoặc chấm phẩy.</p>
      </div>
    </form>
    {!!columns?.length&&<div className="flex flex-wrap items-start justify-between gap-3 border-t border-line pt-3">
      <ul className="min-w-0 space-y-2">
        {columns.map((column,index)=><li key={column.name} className="break-words text-xs">
          <strong>{column.name}</strong><code className="ml-2 text-mute">{column.formula}</code>
          {!!column.missing&&<span className="ml-2 text-warn">{column.missing.toLocaleString('vi-VN')} dòng trống</span>}
          <button type="button" className="ml-2 text-uv-soft underline" onClick={()=>props.edit(index)}>Sửa <span className="sr-only">{column.name}</span></button>
        </li>)}
      </ul>
      <button type="button" className="btn-ghost" onClick={removeLast}>Xóa cột công thức cuối</button>
    </div>}
  </section>
}
