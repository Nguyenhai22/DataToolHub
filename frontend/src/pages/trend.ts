import type {EChartsOption} from 'echarts'

export const trends:Record<string,string>={off:'Không thêm',ma7:'Trung bình động 7 kỳ',ma14:'Trung bình động 14 kỳ',ma30:'Trung bình động 30 kỳ',linear:'Hồi quy tuyến tính theo thứ tự kỳ',total:'Tổng lũy kế'}

export function trendValues(series:unknown[],mode:string){
  const values=series.map(point=>{
    const v=point&&typeof point==='object'&&'value' in point?point.value:point
    return typeof v==='number'&&Number.isFinite(v)?v:null
  })
  if(mode==='linear'){
    const points=values.flatMap((y,x)=>y===null?[]:[{x,y}])
    if(points.length<2)return []
    const mx=points.reduce((s,p)=>s+p.x,0)/points.length
    const my=points.reduce((s,p)=>s+p.y,0)/points.length
    const slope=points.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0)/points.reduce((s,p)=>s+(p.x-mx)**2,0)
    return values.map((_,i)=>my+slope*(i-mx))
  }
  let sum=0
  if(mode==='total')return values.map(v=>v===null?null:sum+=v)
  const window=Number(mode.slice(2))
  return values.map((_,i)=>{
    if(i+1<window)return null
    const segment=values.slice(i+1-window,i+1)
    return segment.includes(null)?null:segment.reduce<number>((s,x)=>s+(x??0),0)/window
  })
}

export function applyTrend(option:EChartsOption,mode:string){
  if(mode==='off')return
  const x=Array.isArray(option.xAxis)?option.xAxis[0]:option.xAxis
  if(x?.type!=='category'||!Array.isArray(option.series))return
  const first=option.series.find(s=>s.type==='line'||s.type==='bar')
  if(!first||!('data' in first)||!Array.isArray(first.data))return
  const data=trendValues(first.data,mode)
  if(!data.some(v=>v!==null))return
  option.series.push({type:'line',name:trends[mode],data,showSymbol:false,lineStyle:{width:2,type:'dashed'},itemStyle:{color:'#ffbd70'}})
  return true
}
