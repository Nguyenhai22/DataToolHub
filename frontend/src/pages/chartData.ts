import type { EChartsOption } from 'echarts'
import { boxPanels, chartColors, type Row } from './chartOptions'

export type ChartTable = { headers: string[]; rows: Row[] }
export type Swatch = { key: string; name: string; color: string; type?: 'line'|'bar'|'scatter'; scaled?: boolean }
export type SeriesAppearance = {
  width?: number
  dash?: 'solid'|'dashed'|'dotted'
  smooth?: boolean
  points?: boolean
  connectGaps?: boolean
  step?: false|'start'|'middle'|'end'
  fill?: boolean
  marker?: 'circle'|'rect'|'roundRect'|'diamond'|'triangle'
  markerSize?: number
  opacity?: number
  radius?: number
}

const formatCell = (value: unknown): string => {
  if (value == null) return ''
  if (typeof value === 'number') return Number(value.toPrecision(12)).toString()
  return String(value)
}

export function chartTable(id: string, option: EChartsOption, rows: Row[], columns: Record<string, number>): ChartTable {
  if (id === 'box') {
    const split=columns.facet>=0
    return {
      headers: [...(split?['Biểu đồ']:[]),'Nhóm','Count','Min','Max','Avg','Median','StdDev mẫu','Q1','Q3','Râu dưới','Râu trên','Ngoại lệ'],
      rows: boxPanels(rows,columns.y,columns.g,columns.facet).flatMap(({name,stats})=>stats.map(s=>[
        ...(split?[name]:[]),s.group,s.count,s.min,s.max,s.avg,s.median,s.stdev,s.q1,s.q3,s.low,s.high,s.outliers.length,
      ].map(formatCell))),
    }
  }
  const result: Row[]=[]
  let width=0
  const axis = (value: any): string[] => (Array.isArray(value)?value[0]:value)?.data??[]
  const x=axis(option.xAxis), y=axis(option.yAxis)
  const series=Array.isArray(option.series)?option.series:[]
  const append=(name:string,label:string,value:unknown)=>{
    const values=Array.isArray(value)?value:[value]
    width=Math.max(width,values.length)
    result.push([name,label,...values.map(formatCell)])
  }
  const tree=(name:string,items:any[],parent='')=>{
    items.forEach((item,i)=>{
      if(item==null) return
      if(typeof item==='object'&&!Array.isArray(item)) {
        const path=parent ? parent+' / '+(item.name??i+1) : item.name??String(i+1)
        if(item.value!=null) append(name,path,item.value)
        if(Array.isArray(item.children)) tree(name,item.children,path)
      } else if(Array.isArray(item) && ['heat','partition','cohort','correlation'].includes(id)) {
        append(name,`${x[item[0]]??item[0]} / ${y[item[1]]??item[1]}`,item[2])
      } else append(name,(Array.isArray(item) && item.length>1?(id==='ohlc'||id==='candle'||id==='volume'?x[i]:undefined):x[i]??y[i])??String(i+1),item)
    })
  }
  series.forEach((item:any,i)=>{
    const name=item.name||`Chuỗi ${i+1}`
    if(Array.isArray(item.links)) {
      item.links.forEach((link:any)=>append(name,`${link.source} → ${link.target}`,link.value))
    } else if(Array.isArray(item.data)) tree(name,item.data)
  })
  const dimensions:Record<string,string[]> = {
    scatter:['X','Y'],bubble:['X','Y','Kích thước'],matrix:['X','Y'],hex:['Tâm X','Tâm Y','Count'],
    calendar:['Ngày','Giá trị'],gantt:['Chỉ số công việc','Bắt đầu (UTC ms)','Kết thúc (UTC ms)'],
    ohlc:['Chỉ số kỳ','Mở','Đóng','Thấp','Cao'],candle:['Mở','Đóng','Thấp','Cao'],
    volume:['Mở / Khối lượng','Đóng','Thấp','Cao'],geoBubble:['Kinh độ','Vĩ độ','Trọng số'],
    geoPoint:['Kinh độ','Vĩ độ'],geoHeat:['Kinh độ','Vĩ độ','Trọng số'],density:['Giá trị X','Mật độ'],ecdf:['Giá trị X','Tỷ lệ tích lũy'],
  }
  return {headers:['Chuỗi','Nhãn',...Array.from({length:width},(_,i)=>dimensions[id]?.[i]??(width===1?'Giá trị':`Giá trị ${i+1}`))],rows:result}
}

export function styleSeries(option: EChartsOption, overrides: Record<string,string>, palette: string[], showValues: boolean, appearances: Record<string,SeriesAppearance>={}): Swatch[] {
  const swatches:Swatch[]=[]
  const series=Array.isArray(option.series)?option.series:[]
  const add=(key:string,name:string,color:string,type?:Swatch['type'],scaled?:boolean)=>{
    const selected=overrides[key]??color
    if(!swatches.some(s=>s.key===key)) swatches.push({key,name,color:selected,type,scaled})
    return selected
  }
  series.forEach((s:any,i)=>{
    const fallback=palette[i%palette.length]??chartColors[0]
    const name=s.name||`Chuỗi ${i+1}`
    const boxMedian=typeof s.id==='string'&&s.id.startsWith('box-median-')
    const boxOutlier=typeof s.id==='string'&&s.id.startsWith('box-outlier-')
    const boxDistribution=typeof s.id==='string'&&s.id.startsWith('box-distribution-')
    if(boxMedian) {
      s.label={show:showValues,position:'top',distance:6,color:'#f2efff',fontWeight:'bold',backgroundColor:'#17142c',
        padding:[2,4],borderRadius:3,formatter:({value}:{value:[number,number]})=>value[1].toLocaleString('vi-VN',{maximumFractionDigits:9})}
      s.labelLayout={hideOverlap:true}
      return
    }
    const key=boxOutlier?'box:outliers':boxDistribution?'box:distribution':`${i}:${name}`
    const appearance=appearances[key]
    if(['pie','funnel','treemap','sunburst','map'].includes(s.type)&&Array.isArray(s.data)) {
      s.data=s.data.map((item:any,j:number)=>{
        const color=add(`${i}:segment:${item.name??j}`,String(item.name??j+1),palette[j%palette.length])
        return {...item,itemStyle:{...item.itemStyle,color,areaColor:color}}
      })
    } else if(!['heatmap','custom','candlestick'].includes(s.type)) {
      const type=['line','bar','scatter'].includes(s.type)?s.type as Swatch['type']:undefined
      const color=add(key,name,s.itemStyle?.color??fallback,type,typeof s.symbolSize==='function')
      s.itemStyle={...s.itemStyle,color}
      if(s.type==='line') s.lineStyle={...s.lineStyle,color}
      if(s.areaStyle) s.areaStyle={...s.areaStyle,color}
    }
    if(appearance) {
      if(s.type==='line') {
        const {width,dash,smooth,points,connectGaps,step,fill}=appearance
        if(width!==undefined) s.lineStyle={...s.lineStyle,width}
        if(dash!==undefined) s.lineStyle={...s.lineStyle,type:dash}
        if(smooth!==undefined) s.smooth=smooth
        if(points!==undefined) s.showSymbol=points
        if(connectGaps!==undefined) s.connectNulls=connectGaps
        if(step!==undefined) s.step=step
        if(fill!==undefined) s.areaStyle=fill?{...s.areaStyle,color:s.lineStyle?.color,opacity:s.areaStyle?.opacity??.25}:undefined
        if(appearance.opacity!==undefined) {
          s.lineStyle={...s.lineStyle,opacity:appearance.opacity/100}
          if(s.areaStyle) s.areaStyle={...s.areaStyle,opacity:(s.areaStyle.opacity??.7)*appearance.opacity/100}
        }
      }
      if(s.type==='bar') {
        if(appearance.width!==undefined) s.barWidth=`${appearance.width}%`
        if(appearance.radius!==undefined) s.itemStyle={...s.itemStyle,borderRadius:appearance.radius}
      }
      if(['line','bar','scatter'].includes(s.type)&&appearance.opacity!==undefined) {
        s.itemStyle={...s.itemStyle,opacity:appearance.opacity/100}
      }
      if(s.type==='line'||s.type==='scatter') {
        if(appearance.marker!==undefined) s.symbol=appearance.marker
        if(appearance.markerSize!==undefined) {
          const size=appearance.markerSize
          const original=s.symbolSize
          s.symbolSize=typeof original==='function'?(value:unknown,params:unknown)=>original(value,params)*size/100:size
        }
      }
    }
    if(showValues&&!boxOutlier&&['bar','line','scatter','pie','funnel','heatmap','treemap','sunburst','map'].includes(s.type)) {
      s.label={...s.label,show:true,position:s.type==='bar'&&option.yAxis&&!Array.isArray(option.yAxis)&&option.yAxis.type==='category'?'right':(['bar','line','scatter'].includes(s.type)?'top':'inside'),color:'#f2efff',formatter:({value}:any)=>{
        const number=Array.isArray(value)?value[s.type==='heatmap'?value.length-1:1]:value
        return typeof number==='number'?number.toLocaleString('vi-VN',{maximumFractionDigits:3}):''
      }}
      s.labelLayout={hideOverlap:true}
    }
  })
  return swatches
}
