import type { EChartsOption } from 'echarts'
import type { Row } from './chartOptions'

export const filterOps=[['eq','Bằng'],['ne','Khác'],['contains','Chứa'],['gt','Lớn hơn'],['ge','Lớn hơn hoặc bằng'],['lt','Nhỏ hơn'],['le','Nhỏ hơn hoặc bằng'],['blank','Ô trống'],['filled','Có giá trị']] as const
export type FilterOp=typeof filterOps[number][0]
export type RowFilter={id:number;column:number;op:FilterOp;value:string}
export const MAX_CHART_FILTERS=5

export function filterSuggestions(rows:Row[],column:number,query:string) {
  const matches=new Map<string,string>()
  const term=normalize(query)
  for(const row of rows) {
    const value=row[column]?.trim()
    if(!value)continue
    const key=normalize(value)
    if(!key.includes(term)||matches.has(key))continue
    matches.set(key,value)
    if(matches.size===80)break
  }
  return [...matches.values()].sort((a,b)=>a.localeCompare(b,'vi',{numeric:true}))
}
export const references=[['off','Tắt'],['mean','Trung bình'],['median','Trung vị'],['p90','P90'],['p95','P95'],['p99','P99'],['min','Nhỏ nhất'],['max','Lớn nhất'],['upper','TB + 3σ mẫu'],['lower','TB − 3σ mẫu'],['target','Mục tiêu']] as const
export type Reference=typeof references[number][0]

const normalize=(text:string)=>text.trim().toLocaleLowerCase('vi')
const numeric=(text:string)=>text.trim()===''?NaN:Number(text)

export function filterRows(rows:Row[],filters:RowFilter[]) {
  if(!filters.length) return rows
  return rows.filter(row=>filters.every(({column,op,value})=>{
    const cell=row[column]??'', a=normalize(cell), b=normalize(value)
    if(op==='blank') return !a
    if(op==='filled') return !!a
    if(op==='contains') return a.includes(b)
    if(op==='eq'||op==='ne') return op==='eq'?a===b:a!==b
    const n=numeric(cell), limit=numeric(value)
    if(!Number.isFinite(n)||!Number.isFinite(limit)) return false
    if(op==='gt') return n>limit
    if(op==='ge') return n>=limit
    if(op==='lt') return n<limit
    return n<=limit
  }))
}

export function referenceLine(option:EChartsOption,mode:Reference,target:string,color:string) {
  if(mode==='off') return null
  const primary=(axis:EChartsOption['xAxis']|EChartsOption['yAxis'])=>Array.isArray(axis)?axis[0]:axis
  const direction=primary(option.yAxis)?.type==='value'?'yAxis':primary(option.xAxis)?.type==='value'?'xAxis':undefined
  type MarkSeries = {
    type?:string; data?:unknown[]; xAxisIndex?:number; yAxisIndex?:number;
    markLine?:{ data?:unknown[] }
  }
  const series=(Array.isArray(option.series)?option.series:[]) as MarkSeries[]
  const eligible=series.filter(s=>['bar','line','scatter'].includes(s.type??'')&&
    (direction==='xAxis'?(s.xAxisIndex??0)===0:(s.yAxisIndex??0)===0))
  if(!direction||!eligible.length) return null
  const dimension=direction==='xAxis'?0:1
  const values=eligible.flatMap(s=>(s.data??[]).flatMap(item=>{
    const data=item!==null&&typeof item==='object'&&!Array.isArray(item)&&'value' in item?item.value:item
    const value=Array.isArray(data)?data[dimension]:data
    return typeof value==='number'&&Number.isFinite(value)?[value]:[]
  }))
  if(!values.length) return null
  let value=numeric(target)
  if(mode==='mean') value=values.reduce((sum,n)=>sum+n/values.length,0)
  if(mode==='upper'||mode==='lower') {
    if(values.length<2)return null
    const mean=values.reduce((s,x)=>s+x/values.length,0)
    value=mean+(mode==='upper'?3:-3)*Math.sqrt(values.reduce((s,x)=>s+(x-mean)**2,0)/(values.length-1))
  }
  if(mode==='median'||mode==='p90'||mode==='p95'||mode==='p99'||mode==='min'||mode==='max') {
    values.sort((a,b)=>a-b)
    const rank=(values.length-1)*({median:.5,p90:.9,p95:.95,p99:.99,min:0,max:1}[mode]), floor=Math.floor(rank)
    value=values[floor]+(values[Math.ceil(rank)]-values[floor])*(rank-floor)
  }
  if(!Number.isFinite(value)) return null
  const label=references.find(([key])=>key===mode)![1]
  const first=eligible[0]
  first.markLine={...first.markLine,data:[
    ...(first.markLine?.data??[]),
    {[direction]:value,name:label,symbol:'none',lineStyle:{color,type:'dashed',width:2},
      label:{show:true,position:'insideEndTop',color,formatter:`${label}: ${value.toLocaleString('vi-VN',{maximumFractionDigits:4})}`}},
  ]}
  return {label,value,axis:direction==='xAxis'?'X':'Y'}
}
