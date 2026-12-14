import {useEffect,useRef,useState} from 'react'
import {init,use,type ECharts} from 'echarts/core'
import {LineChart,BarChart} from 'echarts/charts'
import {GridComponent,TooltipComponent,DataZoomComponent,MarkLineComponent} from 'echarts/components'
import {CanvasRenderer} from 'echarts/renderers'
import {Download,Maximize2} from 'lucide-react'
import type {Result} from '../../types'
import {nf} from '../../utils/format'

use([LineChart,BarChart,GridComponent,TooltipComponent,DataZoomComponent,MarkLineComponent,CanvasRenderer])
type Data=NonNullable<Result['forecast']>
const colors=['#4adbc1','#b195ff','#ffb96c']
const modes=['Tương lai','Kiểm tra','Sai số']
export default function ForecastChart({data}:{data:Data}){
  const {labels,data:history,future,hold,ranked}=data
  const [mode,setMode]=useState(0)
  const [primary,select]=useState(0)
  const [secondary,compare]=useState(-1)
  const el=useRef<HTMLDivElement>(null)
  const ref=useRef<ECharts>()
  const first=ranked[primary],second=ranked[secondary]
  const cut=mode===0?history.length:history.length-hold
  const line=mode===0?first.future:first.test
  const begin=mode===2?cut:Math.max(0,cut-180)
  useEffect(()=>{
    const chart=init(el.current!)
    ref.current=chart
    const observer=new ResizeObserver(()=>chart.resize())
    observer.observe(el.current!)
    return ()=>{observer.disconnect();chart.dispose()}
  },[])
  useEffect(()=>{
    const x=mode===0?[...labels.slice(begin),...future]:labels.slice(begin)
    const actual=history.slice(begin)
    const offset=cut-begin
    const chosen=second?[first,second]:[first]
    const traces=chosen.map((candidate,i)=>{
      const values=mode===0?candidate.future:candidate.test
      const series=mode===2?values.map((v,j)=>v-actual[j]):[
        ...Array(offset-1).fill(null),actual[offset-1],...values,
      ]
      return {name:candidate.name,type:mode===2?'bar':'line',data:series,
        showSymbol:values.length<25,symbol:'circle',symbolSize:5,
        itemStyle:{color:colors[i+1]},lineStyle:{width:2.5,type:'dashed'},
        markLine:mode!==2&&i===0?{symbol:'none',silent:true,lineStyle:{color:'#928eae',type:'dotted'},
          label:{show:false},data:[{xAxis:offset-1}]}:undefined}
    })
    ref.current!.setOption({
      animation:false,backgroundColor:'#111027',grid:{left:12,right:24,top:25,bottom:62,containLabel:true},
      textStyle:{color:'#bebcd8'},tooltip:{trigger:'axis',renderMode:'richText',confine:true,valueFormatter:(n:number)=>nf(n)},
      xAxis:{type:'category',data:x,boundaryGap:mode===2,axisLabel:{hideOverlap:true}},
      yAxis:{type:'value',scale:mode!==2,splitLine:{lineStyle:{color:'#302d4c'}}},
      dataZoom:[{type:'inside',startValue:Math.max(0,offset-30),endValue:x.length-1,zoomOnMouseWheel:'ctrl'},
        {type:'slider',height:18,bottom:10,borderColor:'#39365a',textStyle:{color:'#bebcd8'},showDetail:false}],
      series:mode===2?traces:[{name:'Thực tế',type:'line',showSymbol:false,data:actual,itemStyle:{color:colors[0]},lineStyle:{width:2.5}},...traces],
    },true)
  },[history,labels,future,mode,first,second,cut,begin])
  function save(){
    const link=document.createElement('a')
    link.href=ref.current!.getDataURL({type:'png',pixelRatio:2})
    link.download='forecast-'+first.id+'-'+mode+'.png'
    link.click()
  }
  return <section className="rounded-xl border border-line bg-ink-900 p-3 space-y-3 fullscreen:overflow-auto">
    <div className="flex flex-wrap items-center gap-1">
      {modes.map((text,i)=><button key={text} type="button" aria-pressed={mode===i} className={(mode===i?'btn-primary':'btn-ghost')+' !px-2.5 !py-1.5 text-xs'} onClick={()=>setMode(i)}>{text}</button>)}
      <button type="button" className="btn-ghost ml-auto !p-2" aria-label="Tải biểu đồ dự báo PNG" onClick={save}><Download size={15}/></button>
      <button type="button" className="btn-ghost !p-2" aria-label="Toàn màn hình dự báo" onClick={e=>document.fullscreenElement?document.exitFullscreen():e.currentTarget.closest('section')?.requestFullscreen?.()}><Maximize2 size={15}/></button>
    </div>
    <div className="grid gap-2 sm:grid-cols-2 text-xs">
      <label style={{color:colors[1]}}>● Mô hình chính
        <select className="input mt-1" value={primary} onChange={e=>{select(+e.target.value);if(+e.target.value===secondary)compare(-1)}}>
          {ranked.map((r,i)=><option key={r.id} value={i}>{i+1}. {r.name}</option>)}
        </select>
      </label>
      {ranked.length>1&&<label style={{color:colors[2]}}>● Đối chiếu
        <select className="input mt-1" value={secondary} onChange={e=>compare(+e.target.value)}>
          <option value="-1">Không đối chiếu</option>
          {ranked.map((r,i)=>i!==primary&&<option key={r.id} value={i}>{i+1}. {r.name}</option>)}
        </select>
      </label>}
    </div>
    <p className="text-xs text-mute">{mode!==2&&<span style={{color:colors[0]}}>● Thực tế · </span>}
      {mode===0?'Nét đứt là dự báo '+line.length+' kỳ tiếp theo.':mode===1?'Nét đứt là dự báo từ trước '+hold+' kỳ cuối.':'Dự báo trừ thực tế. Cột dương cho biết dự báo cao hơn thực tế.'}
    </p>
    <div className="w-full h-80" role="img" aria-label={'Dự báo · '+modes[mode]} ref={el}/>
    <div className="text-xs space-y-1">
      {[first,second].map((r,i)=>r&&<div key={r.id} className="flex flex-wrap gap-x-3" style={{color:colors[i+1]}}>
        <span>MAE {nf(r.scores.mae)}</span><span>RMSE {nf(r.scores.rmse)}</span><span>Bias {nf(r.scores.bias)}</span>
      </div>)}
      <p className="text-mute">{begin>0&&mode!==2?'Biểu đồ lấy tối đa 180 kỳ trước mốc dự báo. ':''}Đổi mô hình ở đây chỉ thay đổi biểu đồ. Chọn trong Đầu vào rồi chạy lại để cập nhật kế hoạch.</p>
    </div>
  </section>
}
