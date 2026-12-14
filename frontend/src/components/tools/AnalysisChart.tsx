import {useEffect,useRef,useState} from 'react'
import {applyTrend,trends} from '../../pages/trend'
import * as echarts from 'echarts'
import {aggregations,catalog,fieldsFor,makeChart,chartColors,type Row} from '../../pages/chartOptions'
import {references,referenceLine,type Reference} from '../../pages/chartAnalysis'

type Props={headers:string[],rows:Row[],title:string,onPick:(column:number,value:string)=>void}
const presets:Record<string,[string,number,number,number?,number?]>={
  'Lần đo theo nhóm':['box',1,2,1,0],
  'Độ nhạy công suất':['line',0,2],
  'Nhật ký dừng máy':['column',1,2],
  'Kiểu dữ liệu theo trường':['stack',0,2,1,1],
  'Bảng Pareto':['bubble',2,7,3],
  'Thành phần OEE':['gauge',0,1],
  'Phân tích tổn thất':['donut',0,1],
  'Theo máy / ngày':['heat',1,3,2,0],
  'Thống kê theo cột':['bar',0,4],
  'Khác biệt theo cột':['pareto',0,1],
  'Vi phạm quy tắc':['column',1,-1],
  'Khóa trùng hoặc không khớp':['bar',0,4],
  'Tải và thời gian chờ':['bar',0,1],
  'Mô phỏng tăng ca với nhân lực hiện tại':['line',0,1],
  'Tương quan Pearson (tối đa 30 cột số đầu)':['heat',0,2,1,1],
  'Lịch chạy UV':['gantt',0,1,2],
}
function defaults(headers:string[],rows:Row[],title:string){
  const numeric=headers.findIndex((_,i)=>i>0&&rows.some(r=>r[i]?.trim()&&Number.isFinite(Number(r[i]))))
  const [id,x,y,z=2,g=1]=title==='Khác giá trị (cùng khóa)'?['column',Math.max(0,headers.indexOf('Cột')),-1]:(Object.hasOwn(presets,title)?presets[title]:undefined)??(headers.includes('Kỳ gốc')?['waterfall',0,3]:
    headers.includes('Định mức')?['dumbbell',0,1,2]:headers.includes('Nhu cầu')&&headers[0]==='Kỳ'?['combo',0,1,2]:['column',0,numeric])
  return {id,cols:{x,y,z:z<headers.length?z:0,g:g<headers.length?g:0,facet:-1,v:0,w:0} as Record<string,number>,op:y<0?'count':'sum',ref:'off' as Reference}
}

export default function AnalysisChart({headers,rows,title,onPick}:Props){
  const schema=JSON.stringify(headers).split('').reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,0)
  const key='analysis-v2:'+JSON.stringify([title,schema])
  const [state,set]=useState(()=>{
    const base=defaults(headers,rows,title)
    try{
      const saved=JSON.parse(localStorage.getItem(key)??'null')
      if(saved?.cols&&catalog.some(group=>group.charts.some(([id])=>id===saved.id))&&Object.keys(base.cols).every(k=>Number.isInteger(saved.cols[k])))return saved as typeof base
    }catch{ /* Storage can be unavailable in private browsing. */ }
    return base
  })
  const {id,cols,op,ref}=state
  const [trend,setTrend]=useState('off')
  const canTrend=['column','line','step','area','multi','run','control','combo'].includes(id)
  const [target,setTarget]=useState('')
  const [error,setError]=useState('')
  const [notice,notify]=useState('')
  const [color,setColor]=useState(chartColors[0])
  const el=useRef<HTMLDivElement>(null)
  const chart=useRef<echarts.ECharts>()
  const pick=useRef(onPick)
  pick.current=onPick
  const linked=['bar','column','line','area','step','pie','donut','pareto','lollipop','treemap'].includes(id)
  useEffect(()=>{
    const node=el.current!
    const instance=echarts.init(node,undefined,{renderer:'svg'})
    chart.current=instance
    const observer=new ResizeObserver(()=>instance.resize())
    observer.observe(node)
    return ()=>{observer.disconnect(); instance.dispose()}
  },[])
  useEffect(()=>{
    const instance=chart.current!
    instance.off('click')
    instance.clear()
    try{
      if(!rows.length)throw Error('Không còn dòng sau khi lọc.')
      if(fieldsFor(id).some(([k,,optional])=>!optional&&!(cols[k]>=0&&cols[k]<headers.length)))throw Error('Chọn đủ các cột để vẽ.')

      const option=makeChart(id,rows,cols,['column','line','step','bar','area','pie','donut','stack','multi','grouped','heat','percent','treemap','gauge','radar'].includes(id)?op:'sum','',undefined,undefined,[color,...chartColors.slice(1)])
      const mark=referenceLine(option,ref,target,'#ffc368')
      const unavailable=canTrend&&trend!=='off'&&!applyTrend(option,trend)
      instance.setOption({...option,animation:false,backgroundColor:'#151529'})
      if(id==='bubble'||id==='scatter')instance.on('click',p=>{
        if(p.componentType!=='series'||!Array.isArray(p.value))return
        const point=p.value
        const r=rows.find(row=>Number(row[cols.x])===point[0]&&Number(row[cols.y])===point[1])
        if(r)pick.current(0,r[0])
      })
      if(linked)instance.on('click',p=>{
        if(p.componentType==='series'&&rows.some(r=>r[cols.x]===p.name))pick.current(cols.x,p.name)
      })
      setError(unavailable?'Không đủ kỳ liên tục để vẽ đường phân tích.':ref!=='off'&&!mark?'Không thể vẽ đường tham chiếu với dữ liệu hoặc kiểu biểu đồ này.':'')
    }catch(e){instance.clear();setError(e instanceof Error?e.message:'Không thể vẽ biểu đồ.')}
  },[rows,state,color,target,headers,linked,trend,canTrend])
  function saveImage(type:'svg'|'png'){
    const link=document.createElement('a')
    link.download='bieudo.'+type
    link.href=chart.current!.getDataURL({type:'svg'})
    if(type==='svg')return link.click()
    const img=new Image()
    img.onload=()=>{
      const canvas=document.createElement('canvas')
      canvas.width=img.width*2; canvas.height=img.height*2
      canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height)
      link.href=canvas.toDataURL()
      link.click()
    }
    img.src=link.href
  }
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-2 text-xs text-mute">
      <label>Kiểu hiển thị<select className="input" value={id} onChange={e=>set({...state,id:e.target.value})}>
        {catalog.filter(group=>group.group!=='Địa lý').map(group=><optgroup key={group.group} label={group.group}>{group.charts.map(([k,n])=><option key={k} value={k}>{n}</option>)}</optgroup>)}
      </select></label>
      {fieldsFor(id).filter(([k])=>k!=='facet').map(([k,name,optional])=><label key={k}>{name}
        <select className="input" value={cols[k]} onChange={e=>set({...state,cols:{...cols,[k]:Number(e.target.value)}})}>
          {(optional||cols[k]<0)&&<option value="-1">—</option>}
          {headers.map((h,i)=><option value={i} key={i}>{h}</option>)}
        </select></label>)}
      {['column','bar','line','area','step','pie','donut','treemap','grouped','stack','multi','heat','percent','gauge','radar'].includes(id)&&<label>Tổng hợp<select className="input" value={op} onChange={e=>set({...state,op:e.target.value})}>
        {aggregations.map(([k,name])=><option key={k} value={k}>{name}</option>)}
      </select></label>}
      {canTrend&&<label>Xu hướng chuỗi đầu<select className="input" value={trend} onChange={e=>setTrend(e.target.value)}>{Object.entries(trends).map(([k,n])=><option value={k} key={k}>{n}</option>)}</select></label>}
      <label>Tham chiếu<select className="input" value={ref} onChange={e=>set({...state,ref:e.target.value as Reference})}>
        {references.map(([k,name])=><option key={k} value={k}>{name}</option>)}
      </select></label>
      {ref==='target'&&<label>Mục tiêu<input className="input" type="number" value={target} onChange={e=>setTarget(e.target.value)}/></label>}
    </div>
    {error&&<p className="text-warn text-xs">{error}</p>}
    <div ref={el} className="h-[380px] w-full" role="img" aria-label={title}/>
    {linked&&<p className="text-xs text-mute">Chọn một nhóm trên biểu đồ để lọc bảng chi tiết.</p>}
    <div className="flex flex-wrap gap-2 items-center">
      <input aria-label="Màu chính" type="color" value={color} onChange={e=>setColor(e.target.value)}/>
      <button type="button" className="btn-ghost" onClick={()=>{try{localStorage.setItem(key,JSON.stringify({...state,ref:ref==='target'?'off':ref}));notify('Đã lưu kiểu và cột trên máy')}catch{notify('Không lưu được cấu hình')}}}>Lưu cấu hình</button>
      {(['svg','png'] as const).map(t=><button type="button" className="btn-ghost" key={t} onClick={()=>saveImage(t)}>{t.toUpperCase()}</button>)}
      <span className="text-xs">{notice}</span>
    </div>
  </div>
}
