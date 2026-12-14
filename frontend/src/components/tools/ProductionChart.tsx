import { useEffect, useRef, useState } from 'react'
import { init, use } from 'echarts/core'
import { BarChart, LineChart, ScatterChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ProductionChartData } from '../../types'

use([BarChart,LineChart,ScatterChart,DataZoomComponent,GridComponent,LegendComponent,MarkLineComponent,TooltipComponent,CanvasRenderer])

export default function ProductionChart({data}:{data:ProductionChartData}) {
  const [mode,setMode]=useState('bar')
  const container=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const element=container.current
    if(!element) return
    const chart=init(element)
    chart.setOption({
      animation:false,color:['#ae99ff','#53d9ab','#ffbf68','#79baff','#fa85a7'],
      textStyle:{color:'#c9c4df'},
      tooltip:{trigger:'axis',renderMode:'html',confine:true,enterable:false,transitionDuration:0,extraCssText:'pointer-events:none;'},
      legend:{top:6,left:'center',type:'scroll',textStyle:{color:'#d9d4ef'}},
      grid:{top:62,left:75,right:24,bottom:78},
      xAxis:{type:'category',data:data.labels,axisLabel:{hideOverlap:true,rotate:data.labels.length>5?25:0}},
      yAxis:{type:'value',name:data.unit,splitLine:{lineStyle:{color:'#2b2a5c'}}},
      dataZoom:data.labels.length>12?[{type:'inside',startValue:0,endValue:11}]:undefined,
      series:data.series.map((item,i)=>({type:mode==='area'?'line':mode,name:item.name,data:item.values,areaStyle:mode==='area'?{opacity:.18}:undefined,stack:data.stack&&mode!=='scatter'?'total':undefined,
        markLine:i===0&&data.target!==undefined?{symbol:'none',lineStyle:{color:'#ffb547',width:2},label:{formatter:'Takt {c}',color:'#ffcb84'},data:[{yAxis:data.target}]}:undefined,
      })),
    })
    const observer=new ResizeObserver(()=>chart.resize())
    observer.observe(element)
    return ()=>{observer.disconnect();chart.dispose()}
  },[data,mode])
  return <><div className="flex flex-wrap gap-1">{['Cột','Đường','Vùng','Điểm'].map((label,i)=>{
    const key=['bar','line','area','scatter'][i]
    return <button type="button" key={key} className={key===mode?'btn-primary':'btn-ghost'} onClick={()=>setMode(key)}>{label}</button>
  })}</div><div ref={container} role="img" aria-label={`Biểu đồ kết quả theo ${data.unit}`} className="h-80 w-full" /></>
}
