import { useState } from 'react'
import type { SeriesAppearance, Swatch } from './chartData'

type Props={
  swatches:Swatch[]
  styles:Record<string,SeriesAppearance>
  setStyle:(key:string,style:SeriesAppearance)=>void
  setColor:(key:string,color:string)=>void
  reset:(key:string)=>void
}

export default function ChartSeriesControls({swatches,styles,setStyle,setColor,reset}:Props) {
  const [selected,setSelected]=useState('')
  const item=swatches.find(s=>s.key===selected)??swatches[0]
  if(!item) return null
  const appearance=styles[item.key]??{}
  const update=(value:Partial<SeriesAppearance>)=>setStyle(item.key,{...appearance,...value})
  const numeric=(label:string,property:'width'|'opacity'|'radius'|'markerSize',min:number,max:number)=>{
    return <label className="min-w-0 text-xs">{label}
      <input className="input mt-1" type="number" min={min} max={max} step="any" value={appearance[property]??''} placeholder="Tự động" onChange={e=>{
        const text=e.target.value, value=Number(text)
        if(text==='') update({[property]:undefined})
        else if(Number.isFinite(value)&&value>=min&&value<=max) update({[property]:value})
      }} />
    </label>
  }
  return <section className="space-y-3 border-t border-line pt-3" aria-label="Kiểu từng chuỗi">
    <label className="block text-sm">Chuỗi hoặc mục cần chỉnh
      <select className="input mt-1" value={item.key} onChange={e=>setSelected(e.target.value)}>
        {swatches.map((s,i)=><option key={s.key} value={s.key}>{i+1}. {s.name}{s.type==='line'?' · Đường':s.type==='bar'?' · Cột':s.type==='scatter'?' · Điểm':''}</option>)}
      </select>
    </label>
    <label className="flex items-center justify-between gap-2 text-sm">
      Màu {item.type==='line'?'đường':item.type==='bar'?'cột':item.type==='scatter'?'điểm':'mục'}
      <input type="color" className="h-8 w-10 cursor-pointer rounded border border-line bg-ink-900" value={item.color} onChange={e=>setColor(item.key,e.target.value)} />
    </label>
    {item.type&&<div className="grid grid-cols-2 gap-2">
      {item.type==='line'&&<>
        {numeric('Độ dày (px)','width',1,16)}
        <label className="text-xs">Kiểu nét
          <select className="input mt-1" value={appearance.dash??''} onChange={e=>update({dash:(e.target.value||undefined) as SeriesAppearance['dash']})}>
            <option value="">Tự động</option><option value="solid">Liền</option><option value="dashed">Đứt</option><option value="dotted">Chấm</option>
          </select>
        </label>
        <label className="text-xs">Dạng đường
          <select className="input mt-1" value={appearance.smooth===undefined?'':String(appearance.smooth)} onChange={e=>update({smooth:e.target.value===''?undefined:e.target.value==='true'})}>
            <option value="">Tự động</option><option value="true">Làm cong</option><option value="false">Giữ thẳng</option>
          </select>
        </label>
        <label className="text-xs">Điểm đánh dấu
          <select className="input mt-1" value={appearance.points===undefined?'':String(appearance.points)} onChange={e=>update({points:e.target.value===''?undefined:e.target.value==='true'})}>
            <option value="">Tự động</option><option value="true">Hiện</option><option value="false">Ẩn</option>
          </select>
        </label>
        <label className="text-xs">Bậc thang
          <select className="input mt-1" value={appearance.step===false?'false':appearance.step??''} onChange={e=>{
            const value=e.target.value
            update({step:value==='false'?false:(value||undefined) as SeriesAppearance['step']})
          }}>
            <option value="">Tự động</option><option value="false">Tắt</option><option value="start">Đầu đoạn</option><option value="middle">Giữa đoạn</option><option value="end">Cuối đoạn</option>
          </select>
        </label>
        <label className="text-xs">Qua ô trống
          <select className="input mt-1" value={appearance.connectGaps===undefined?'':String(appearance.connectGaps)} onChange={e=>update({connectGaps:e.target.value===''?undefined:e.target.value==='true'})}>
            <option value="">Tự động</option><option value="true">Nối đường</option><option value="false">Ngắt đường</option>
          </select>
        </label>
        <label className="text-xs">Tô vùng dưới đường
          <select className="input mt-1" value={appearance.fill===undefined?'':String(appearance.fill)} onChange={e=>update({fill:e.target.value===''?undefined:e.target.value==='true'})}>
            <option value="">Tự động</option><option value="true">Có</option><option value="false">Không</option>
          </select>
        </label>
      </>}
      {item.type==='bar'&&<>
        {numeric('Độ rộng cột (%)','width',1,100)}
        {numeric('Bo góc (px)','radius',0,40)}
      </>}
      {(item.type==='line'||item.type==='scatter')&&<>
        <label className="text-xs">Hình điểm
          <select className="input mt-1" value={appearance.marker??''} onChange={e=>update({marker:(e.target.value||undefined) as SeriesAppearance['marker']})}>
            <option value="">Tự động</option><option value="circle">Tròn</option><option value="rect">Vuông</option><option value="roundRect">Vuông bo góc</option><option value="diamond">Thoi</option><option value="triangle">Tam giác</option>
          </select>
        </label>
        {numeric(item.scaled?'Tỷ lệ cỡ điểm (%)':'Cỡ điểm (px)','markerSize',item.scaled?10:1,item.scaled?300:60)}
      </>}
      {numeric('Độ đậm (%)','opacity',0,100)}
    </div>}
    <button type="button" className="btn-ghost" onClick={()=>reset(item.key)}>Đặt lại chuỗi này</button>
  </section>
}
