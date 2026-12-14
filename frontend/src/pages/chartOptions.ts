import type { EChartsOption } from 'echarts'

export type Row = string[]
export const catalog = [
  ['So sánh', 'column:Cột đứng', 'bar:Thanh ngang', 'grouped:Cột nhóm', 'stack:Cột chồng', 'percent:Cột chồng 100%', 'lollipop:Lollipop', 'dumbbell:Dumbbell', 'pareto:Pareto', 'bullet:Bullet', 'gauge:Đồng hồ (%)', 'radar:Radar (%)'],
  ['Xu hướng', 'line:Đường', 'multi:Nhiều đường', 'step:Đường bậc thang', 'area:Vùng', 'stackArea:Vùng chồng', 'combo:Đường và cột', 'spark:Sparkline', 'run:Run chart', 'control:Control chart', 'latency:Phân vị độ trễ'],
  ['Cơ cấu', 'pie:Tròn', 'donut:Donut', 'treemap:Treemap', 'sunburst:Sunburst', 'waffle:Waffle'],
  ['Phân phối', 'hist:Histogram', 'box:Box plot', 'violin:Violin plot', 'density:Density plot', 'ecdf:ECDF', 'strip:Strip plot'],
  ['Quan hệ', 'scatter:Scatter', 'bubble:Bubble', 'hex:Hexbin', 'matrix:Ma trận scatter', 'correlation:Heatmap tương quan'],
  ['Sai lệch', 'waterfall:Waterfall', 'slope:Slope chart', 'error:Error bar', 'band:Dải tin cậy'],
  ['Luồng và ma trận', 'funnel:Funnel', 'sankey:Sankey', 'alluvial:Alluvial', 'heat:Heatmap', 'calendar:Calendar heatmap', 'cohort:Cohort retention', 'partition:Heatmap phân vùng', 'nulls:Tỷ lệ trống theo nhóm'],
  ['Địa lý', 'geoPoint:Bản đồ điểm', 'geoBubble:Bản đồ bong bóng', 'geoFill:Bản đồ tô vùng', 'geoHeat:Bản đồ mật độ'],
  ['Lịch trình và tài chính', 'timeline:Timeline', 'gantt:Gantt', 'interval:Biểu đồ khoảng', 'ohlc:OHLC', 'candle:Candlestick', 'volume:Giá và khối lượng'],
].map(([group, ...entries]) => ({ group, charts: entries.map(entry => entry.split(':')) }))

type Field = [string, string, boolean?]
const x: Field = ['x', 'Cột nhóm hoặc thời gian']
const y: Field = ['y', 'Cột giá trị']
const z: Field = ['z', 'Giá trị thứ hai']
const g: Field = ['g', 'Cột phân nhóm']
const start: Field = ['y', 'Thời điểm bắt đầu']
const end: Field = ['z', 'Thời điểm kết thúc']
const financial: Field[] = [x, ['y', 'Giá mở'], ['z', 'Giá đóng'], ['g', 'Giá thấp'], ['w', 'Giá cao']]
export function fieldsFor(id: string): Field[] {
  if (['candle','ohlc','volume'].includes(id)) return id === 'volume' ? [...financial, ['v','Khối lượng']] : financial
  if (['gantt','interval'].includes(id)) return [['x','Tên công việc'], start, end]
  if (id === 'timeline') return [['x','Tên sự kiện'], ['y','Thời điểm']]
  if (id === 'cohort') return [['x','Mã người dùng'], ['y','Ngày sự kiện']]
  if (id === 'geoFill') return [['x','Tên vùng trùng GeoJSON'], y]
  if (id.startsWith('geo')) return [['x','Kinh độ'], ['y','Vĩ độ'], ...(id === 'geoPoint' ? [] : [['z','Trọng số'] as Field])]
  if (['grouped','stack','percent','multi','stackArea','sunburst','sankey','alluvial','heat','partition'].includes(id)) return [x, ['g', 'Nhóm phụ hoặc đích'], ['y','Giá trị',true]]
  if (id==='box') return [y,['g','Nhóm trên trục X (ví dụ: Máy)',true],['facet','Tách biểu đồ theo (ví dụ: Ca)',true]]
  if (['hist','violin','density','ecdf','strip'].includes(id)) return [y]
  if (['matrix','correlation'].includes(id)) return [x,y,['z','Cột số thứ ba',true]]
  if (['scatter','hex','bubble'].includes(id)) return [['x','Giá trị X'],y,...(id === 'bubble' ? [['z','Kích thước'] as Field] : [])]
  if (['error','band'].includes(id)) return [x,['y','Cận dưới'],['z','Cận trên']]
  if (['dumbbell','combo','slope','bullet'].includes(id)) return [x,y,z]
  if (id === 'nulls') return [x,['y','Cột cần kiểm tra trống']]
  if (id === 'calendar') return [['x','Ngày (YYYY-MM-DD)'],['y','Giá trị',true]]
  if (['run','control','latency'].includes(id)) return [x,y]
  return [x,['y','Giá trị (bỏ trống để đếm)',true]]
}

export const chartColors = ['#9a82ff','#43d5aa','#ffbb62','#67b4ff','#f681ab','#c3df70','#b6a7e0']
const ink = '#b9b5d4'
const num = (s: string) => s?.trim() ? Number(s) : NaN
const mean = (a: number[]) => a.reduce((s,v) => s+v,0)/a.length
const quantile = (a: number[], q: number) => {
  const i = (a.length - 1) * q
  return a[Math.floor(i)] + (a[Math.ceil(i)] - a[Math.floor(i)]) * (i % 1)
}
const unique = (a: string[]) => [...new Set(a)]
const format = (n: number) => Number(n.toPrecision(7))
const date = (s: string) => { const t = Date.parse(s); return Number.isFinite(t) ? t : NaN }
const day = (t: number) => new Date(t).toISOString().slice(0,10)
const label = (s: string) => s || '(Trống)'
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => {
  const entities: Record<string,string> = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
  return entities[character]
})
export const aggregations = [['sum','Tổng'],['count','Đếm dòng'],['distinct','Đếm duy nhất'],['avg','Trung bình'],['median','Trung vị'],['p95','P95'],['min','Nhỏ nhất'],['max','Lớn nhất']]
export const multiAxisCharts = new Set(['column','bar','grouped','stack','percent','line','multi','step','area','stackArea','scatter','bubble'])
export type ChartMapping = { x: number[]; y: number[]; legend: number; headers: string[] }
function aggregate(raw: string[], op: string) {
  if (op === 'count') return raw.length
  if (op === 'distinct') return new Set(raw.filter(v=>v?.trim())).size
  const a = raw.map(num).filter(Number.isFinite)
  if (!a.length) return null
  if (op === 'avg') return mean(a)
  if (op === 'median' || op === 'p95') return quantile(a.sort((a,b)=>a-b),op === 'median' ? .5 : .95)
  if (op === 'min') return a.reduce((result,value)=>Math.min(result,value))
  if (op === 'max') return a.reduce((result,value)=>Math.max(result,value))
  return a.reduce((s,v)=>s+v,0)
}

export function boxStatistics(rows: Row[], valueColumn: number, groupColumn: number) {
  const groups=new Map<string,number[]>()
  for(const row of rows) {
    const value=num(row[valueColumn])
    if(!Number.isFinite(value)) continue
    const group=groupColumn>=0?label(row[groupColumn]??''):'Toàn bộ'
    const values=groups.get(group)
    if(values) values.push(value)
    else groups.set(group,[value])
  }
  return [...groups].map(([group,values])=>{
    values.sort((a,b)=>a-b)
    const count=values.length, avg=mean(values)
    const q1=quantile(values,.25),median=quantile(values,.5),q3=quantile(values,.75)
    const iqr=q3-q1, low=q1-1.5*iqr, high=q3+1.5*iqr
    const inside=values.filter(v=>v>=low && v<=high), outliers=values.filter(v=>v<low||v>high)
    const stdev=count>1?Math.sqrt(values.reduce((s,v)=>s+(v-avg)**2,0)/(count-1)):null
    return {group,count,min:values[0],max:values[count-1],avg,median,stdev,q1,q3,low:inside[0],high:inside[inside.length-1],outliers}
  })
}

export const BOX_PANEL_HEIGHT=330
export const BOX_PANEL_LIMIT=12
export function boxPanels(rows:Row[],valueColumn:number,groupColumn:number,facetColumn:number) {
  if(!(facetColumn>=0)) return [{name:'',stats:boxStatistics(rows,valueColumn,groupColumn)}]
  const partitions=new Map<string,Row[]>()
  for(const row of rows) {
    if(!Number.isFinite(num(row[valueColumn]))) continue
    const key=label(row[facetColumn]??'')
    const partition=partitions.get(key)
    if(partition) partition.push(row)
    else partitions.set(key,[row])
  }
  if(partitions.size>BOX_PANEL_LIMIT) throw new Error(`Cột tách tạo hơn ${BOX_PANEL_LIMIT} biểu đồ. Hãy lọc bớt nhóm hoặc chọn cột khác.`)
  return [...partitions].map(([name,data])=>({name,stats:boxStatistics(data,valueColumn,groupColumn)}))
}

export function makeChart(id: string, rows: Row[], cols: Record<string, number>, op: string, title: string, mapName?: string, mapping?: ChartMapping, colors=chartColors): EChartsOption {
  const cell = (r: Row, key: string) => r[cols[key]] ?? ''
  const n = (r: Row, key: string) => num(cell(r,key))
  const finite = (data: number[][]) => data.filter(a=>a.every(Number.isFinite))
  const need = (count: number) => { if (!count) throw new Error('Không có dòng hợp lệ cho biểu đồ này. Kiểm tra cột số, ngày hoặc nhóm đã chọn.') }
  const tooltip = {
    trigger:'item' as const, renderMode:'html' as const, confine:true,
    enterable:false, showDelay:0, hideDelay:100, transitionDuration:0,
    extraCssText:'pointer-events:none !important;',
  }
  const base: EChartsOption = {
    backgroundColor:'#111027', color:colors, textStyle:{color:ink}, title:{text:title,left:20,top:12,textStyle:{color:'#f2efff',fontSize:17}},
    tooltip,
    legend:{type:'scroll',top:42,left:'center',width:'85%',textStyle:{color:ink}}, animation:false,
    grid:{top:88,left:65,right:40,bottom:75},
  }
  const cat = (data: string[]) => ({type:'category' as const,data,axisLabel:{color:ink,hideOverlap:true,rotate:data.length>8 ? 28 : 0},boundaryGap:true})
  const val = {type:'value' as const,axisLabel:{color:ink},splitLine:{lineStyle:{color:'#2c2946'}}}
  const time = {...val,type:'time' as const}
  const line = (data: any[], name = 'Giá trị', extra = {}) => ({type:'line',name,data,showSymbol:data.length<1000,...extra})
  const bar = (data: any[], name = 'Giá trị', extra = {}) => ({type:'bar',name,data,...extra})
  const cart = (xAxis: any, yAxis: any, series: any[], extra = {}) => {
    const axis = xAxis?.data?.length > 24 ? 'xAxisIndex' : yAxis?.data?.length > 24 ? 'yAxisIndex' : ''
    const length = axis === 'xAxisIndex' ? xAxis.data.length : axis ? yAxis.data.length : 0
    const dataZoom = axis && !['calendar','spark','cohort','heat','partition'].includes(id)
      ? [{ type: 'inside', [axis]: 0, startValue: 0, endValue: Math.min(39,length-1), filterMode: 'none' }]
      : undefined
    return {...base,xAxis,yAxis,series,dataZoom,...extra} as EChartsOption
  }
  const layer = (series: any[], extra = {}) => ({...base,series,...extra} as EChartsOption)
  if (mapping && multiAxisCharts.has(id)) {
    const {x,y,legend,headers}=mapping
    const name=(index:number)=>headers[index] || `Cột ${index+1}`
    const points=id==='scatter'||id==='bubble'
    const metrics=y.length?y:[-1]
    const legendValues=legend>=0?unique(rows.map(r=>r[legend]??'')):['']
    if(legendValues.length * metrics.length>100) throw new Error('Có hơn 100 chuỗi. Hãy chọn cột chú giải có ít nhóm hơn hoặc giảm số chỉ số Y.')
    const metricNames=metrics.map(i=>i<0?'Số dòng':name(i))
    const names=legendValues.flatMap(key=>metricNames.map(metric=>legend<0?metric:metrics.length===1?label(key):`${label(key)} · ${metric}`))
    const seriesNames=names.map((value,i)=>names.indexOf(value)===names.lastIndexOf(value)?value:`${value} (${i+1})`)
    const legendIndex=new Map(legendValues.map((v,i)=>[v,i]))
    const indexFor=(row:Row)=>legend<0?0:legendIndex.get(row[legend]??'')!
    if(points) {
      const datasets=names.map(()=>[] as number[][])
      for(const r of rows) {
        const xv=num(r[x[0]])
        const weight=id==='bubble'?num(r[cols.z]):1
        if(!Number.isFinite(xv)||!Number.isFinite(weight)||weight<0) continue
        const offset=indexFor(r)*metrics.length
        metrics.forEach((metric,i)=>{
          const yv=num(r[metric])
          if(Number.isFinite(yv)) datasets[offset+i].push(id==='bubble'?[xv,yv,weight]:[xv,yv])
        })
      }
      need(datasets.some(values=>values.length)?1:0)
      const maximum=datasets.reduce((max,data)=>data.reduce((m,r)=>Math.max(m,r[2]??0),max),0)
      if(id==='bubble'&&!maximum) throw new Error('Kích thước bong bóng cần ít nhất một giá trị dương.')
      return cart({...val,name:name(x[0]),scale:true},{...val,scale:true},datasets.map((data,i)=>({
        type:'scatter',name:seriesNames[i],data,symbolSize:id==='bubble'?(d:number[])=>Math.sqrt(d[2]/maximum)*42:7,
      })))
    }
    const categories=new Map<string,{parts:string[]; buckets:Map<number,Row[]>}>()
    for(const row of rows) {
      const parts=x.map(i=>row[i]??'')
      const key=JSON.stringify(parts)
      let category=categories.get(key)
      if(!category) {category={parts,buckets:new Map()};categories.set(key,category)}
      const i=indexFor(row)
      const bucket=category.buckets.get(i)
      if(bucket) bucket.push(row)
      else category.buckets.set(i,[row])
    }
    if(categories.size*names.length>250_000) throw new Error('Có quá nhiều tổ hợp trục X, chú giải và chỉ số. Hãy giảm số nhóm.')
    const data=[...categories.values()]
    if(data.every(({parts})=>/^\d{4}-\d{2}-\d{2}/.test(parts[0]))) data.sort((a,b)=>a.parts[0].localeCompare(b.parts[0]))
    const labels=data.map(({parts})=>parts.map(label).join(' / '))
    const collisions=new Set<string>(), seen=new Set<string>()
    for(const label of labels) {if(seen.has(label)) collisions.add(label);seen.add(label)}
    const categoriesLabels=labels.map((value,i)=>collisions.has(value)?`${value} (${i+1})`:value)
    const grid=data.map(({buckets})=>legendValues.flatMap((_,i)=>{
      const bucket=buckets.get(i)
      return metrics.map(j=>!bucket?null:j<0?bucket.length:aggregate(bucket.map(r=>r[j]??''),op))
    }))
    need(grid.some(row=>row.some(v=>v!==null))?1:0)
    if(id==='percent') for(const row of grid) {
      if(row.some(v=>(v??0)<0)) throw new Error('Biểu đồ chồng 100% cần giá trị không âm.')
      const total=row.reduce<number>((sum,value)=>sum+(value??0),0)
      if(total) row.forEach((value,i)=>{if(value!==null)row[i]=value/total*100})
    }
    const lines=['line','multi','step','area','stackArea'].includes(id)
    const stacked=['stack','percent','stackArea'].includes(id)?{stack:'total'}:{}
    const series=seriesNames.map((name,i)=>{
      const values=grid.map(row=>row[i])
      return lines?line(values,name,{...stacked,...(['area','stackArea'].includes(id)?{areaStyle:{opacity:.25}}:{}),...(id==='step'?{step:'end'}:{})}):bar(values,name,stacked)
    })
    const extra={tooltip:{...tooltip,trigger:'axis' as const}}
    if(id==='bar') return cart(val,{...cat(categoriesLabels),inverse:true,axisLabel:{color:ink,width:115,overflow:'truncate'}},series,{...extra,grid:{left:130,top:88,bottom:75,right:35}})
    return cart(cat(categoriesLabels),id==='percent'?{...val,max:100,axisLabel:{formatter:'{value}%'}}:val,series,extra)
  }
  const scale = (max: number, min=0) => ({min,max:max>min?max:min+1,calculable:true,right:8,top:60,textStyle:{color:ink},inRange:{color:['#282050',colors[0],colors[1]]}})
  const groups = new Map<string,Row[]>()
  for (const r of rows) {
    const key = label(cell(r,'x'))
    const bucket = groups.get(key)
    if (bucket) bucket.push(r)
    else groups.set(key,[r])
  }
  const chronological = ['line','multi','step','area','stackArea','combo','spark','run','control','latency','volume','ohlc','candle'].includes(id)
  const cats = [...groups.keys()]
  if (chronological && cats.every(s=>/^\d{4}-\d{2}-\d{2}/.test(s))) cats.sort()
  const measure = (rr: Row[], key='y') => aggregate(rr.map(r=>cell(r,key)), cols[key] < 0 ? 'count' : op)
  const values = cats.map(k=>measure(groups.get(k)!))
  const named = cats.flatMap((name,i) => values[i] === null ? [] : [{name,value:values[i]!}])
  const issue = (s: string): never => { throw new Error(s) }
  const positive = () => {
    need(named.length)
    if (named.some(d=>d.value<0)) issue('Biểu đồ tỷ trọng hoặc luồng cần giá trị không âm.')
    if (!named.some(d=>d.value>0)) issue('Cần ít nhất một giá trị dương.')
    return named
  }
  const custom = (data: any[], renderItem: any, extra = {}) => ({type:'custom',data,renderItem,...extra})
  const pointLine = (p: number[], q: number[], stroke=colors[0], lineWidth=2) => ({type:'line',shape:{x1:p[0],y1:p[1],x2:q[0],y2:q[1]},style:{stroke,lineWidth}})
  const dot = (p: number[], fill: string, r=4) => ({type:'circle',shape:{cx:p[0],cy:p[1],r},style:{fill}})
  const group = (...children: any[])=>({type:'group',children})
  const intervals = (data: number[][], mode: string) => custom(data, (_: any, a: any) => {
    const idx = a.value(0), low = a.value(1), high = a.value(2)
    const p = a.coord(mode==='error' ? [idx,low] : [low,idx])
    const q = a.coord(mode==='error' ? [idx,high] : [high,idx])
    if (mode==='error') return group(pointLine(p,q), ...[p,q].map(v=>pointLine([v[0]-5,v[1]],[v[0]+5,v[1]])))
    if (mode==='dumbbell') return group(pointLine(p,q),dot(p,colors[0]),dot(q,colors[1]))
    if (mode==='timeline') return dot(p,colors[0],5)
    return pointLine(p,q,colors[0],mode==='interval'?4:11)
  },{encode:mode==='error'?{x:0,y:[1,2]}:{x:[1,2],y:0}})

  if(id==='radar'||id==='gauge'){
    need(named.length)
    if(named.some(d=>d.value<0||d.value>100))issue('Hãy chọn tỷ lệ từ 0 đến 100 và kiểm tra phép tổng hợp.')
    if(id==='radar'){
      if(named.length<3||named.length>16)issue('Radar cần từ 3 đến 16 nhóm.')
      return layer([{type:'radar',data:[{value:named.map(d=>d.value),name:'Tỷ lệ (%)'}],areaStyle:{opacity:.22}}],{
        radar:{indicator:named.map(d=>({name:d.name,max:100})),radius:'52%',center:['50%','54%'],axisName:{color:ink},splitArea:{show:false}},
      })
    }
    if(named.length>4)issue('Đồng hồ hỗ trợ tối đa 4 nhóm. Hãy lọc bớt nhóm.')
    return layer(named.map(({name,value},i)=>({
      type:'gauge',center:[named.length===1?'50%':i%2?'75%':'25%',named.length<3?'56%':i<2?'32%':'76%'],
      radius:named.length===1?'72%':named.length===2?'42%':'32%',
      progress:{show:true,width:9},axisLine:{lineStyle:{width:9,color:[[1,'#393858']]}},
      axisTick:{show:false},splitLine:{show:false},axisLabel:{show:false},pointer:{show:false},
      title:{color:ink,fontSize:12,offsetCenter:[0,'75%']},detail:{color:colors[i],fontSize:18,offsetCenter:[0,'10%'],formatter:'{value}%'},
      data:[{value:+value.toFixed(2),name}]
    })))
  }
  if (id==='pie' || id==='donut' || id==='treemap' || id==='funnel') {
    const data=positive()
    if (id==='treemap') return layer([{type:'treemap',top:88,bottom:45,roam:true,data,breadcrumb:{show:true}}])
    if (id==='funnel') return layer([{type:'funnel',top:88,bottom:45,sort:'none',data}])
    return layer([{type:'pie',radius:id==='donut'?['36%','62%']:'62%',center:['50%','56%'],data,label:{color:ink}}])
  }
  if (id==='waffle') {
    const data=positive(), total=data.reduce((s,d)=>s+d.value,0)
    let cumulative=0, assigned=0
    const series=data.map((d,i)=>{
      cumulative+=d.value
      const target=Math.round(cumulative*100/total)
      const cells=Array.from({length:target-assigned},(_,j)=>[(j+assigned)%10,Math.floor((j+assigned)/10)])
      assigned=target
      return {type:'scatter',symbol:'roundRect',symbolSize:20,name:d.name,data:cells,itemStyle:{color:colors[i%colors.length]}}
    })
    return cart({...val,min:-1,max:10,show:false},{...val,min:-1,max:10,show:false},series)
  }
  if (['grouped','stack','percent','multi','stackArea','sunburst','sankey','alluvial','heat','partition'].includes(id)) {
    const keys = unique(rows.map(r=>label(cell(r,'g'))))
    const cells=new Map<string,Map<string,Row[]>>()
    for (const [k,rr] of groups) {
      const by=new Map<string,Row[]>()
      for (const r of rr) { const key=label(cell(r,'g')); const bucket=by.get(key); if (bucket) bucket.push(r); else by.set(key,[r]) }
      cells.set(k,by)
    }
    const summaries=new Map([...cells].map(([k,by])=>[k,new Map([...by].map(([l,rr])=>[l,measure(rr)]))]))
    const get=(k:string,l:string)=>summaries.get(k)?.get(l)??null
    const keyIndices = new Map(keys.map((key,index)=>[key,index]))
    const data = cats.flatMap((k,i)=>[...cells.get(k)!.keys()].flatMap(l=>{const v=get(k,l);return v===null?[]:[[i,keyIndices.get(l)!,v]]}))
    need(data.length)
    if (id==='heat'||id==='partition') return cart(cat(cats),cat(keys),[{type:'heatmap',data}],{visualMap:scale(data.reduce((m,d)=>Math.max(m,d[2]),0),data.reduce((m,d)=>Math.min(m,d[2]),0))})
    if (['percent','sunburst','sankey','alluvial'].includes(id) && data.some(d=>d[2]<0)) issue('Loại biểu đồ này cần giá trị không âm.')
    if (id==='sunburst') return layer([{type:'sunburst',radius:['8%','70%'],data:cats.map(k=>({name:k,children:[...cells.get(k)!.keys()].map(l=>({name:l,value:get(k,l)??0}))}))}])
    if (id==='sankey'||id==='alluvial') {
      const name=(v:string,side:string)=>side+' · '+v
      return layer([{type:'sankey',top:70,bottom:70,left:40,right:130,nodeWidth:id==='alluvial'?9:18,emphasis:{focus:'adjacency'},lineStyle:{color:'gradient',opacity:.55,curveness:id==='alluvial'?.65:.45},
        data:[...cats.map(k=>({name:name(k,'Nguồn'),depth:0})),...keys.map(k=>({name:name(k,'Đích'),depth:1}))],
        links:data.filter(d=>d[2]>0).map(([i,j,value])=>({source:name(cats[i],'Nguồn'),target:name(keys[j],'Đích'),value}))}])
    }
    if(cats.length*keys.length>250_000) issue('Có quá nhiều tổ hợp nhóm và nhóm phụ. Hãy lọc bớt giá trị hoặc chọn cột phân nhóm có ít giá trị hơn.')
    const totals=cats.map(k=>[...cells.get(k)!.keys()].reduce((s,l)=>s+(get(k,l)??0),0))
    const series=keys.map(k=>{
      const d=cats.map((c,i)=>id==='percent'?(totals[i] ? 100*(get(c,k)??0)/totals[i] : 0):get(c,k))
      return id==='multi'||id==='stackArea' ? line(d,k,id==='stackArea'?{stack:'total',areaStyle:{}}:{}) : bar(d,k,id==='grouped'?{}:{stack:'total'})
    })
    return cart(cat(cats),id==='percent'?{...val,max:100,axisLabel:{formatter:'{value}%'}}:val,series)
  }
  if (id==='box') {
    const panels=boxPanels(rows,cols.y,cols.g,cols.facet)
    need(panels.some(panel=>panel.stats.length)?1:0)
    const legend={...base.legend,data:['Phân phối','Ngoại lệ']}
    const series=panels.flatMap(({name,stats},index)=>{
      const axes={xAxisIndex:index,yAxisIndex:index}
      return [
      {...axes,id:`box-distribution-${index}`,type:'boxplot',name:'Phân phối',itemStyle:{color:colors[0]},data:stats.map(s=>[s.low,s.q1,s.median,s.q3,s.high]),tooltip:{
        formatter:(point:any)=>{
          const s=stats[point.dataIndex]
          if(!s) return ''
          return [name?`${name} · ${s.group}`:s.group,`Count: ${s.count}`,`Min: ${format(s.min)}`,`Max: ${format(s.max)}`,`Avg: ${format(s.avg)}`,`Median: ${format(s.median)}`,`StdDev mẫu: ${s.stdev===null?'—':format(s.stdev)}`].map(escapeHtml).join('<br>')
        },
      }},
      {...axes,id:`box-outlier-${index}`,type:'scatter',name:'Ngoại lệ',itemStyle:{color:colors[1]},
        data:stats.flatMap((s,i)=>s.outliers.map(v=>[i,v])),symbolSize:6},
      {...axes,id:`box-median-${index}`,type:'scatter',name:'Phân phối',data:stats.map((s,i)=>[i,s.median]),z:5,
        silent:true,symbolSize:1,itemStyle:{color:'transparent'},tooltip:{show:false}},
      ]
    })
    if(!(cols.facet>=0)) return cart(cat(panels[0].stats.map(s=>s.group)),val,series,{legend})
    const all=panels.flatMap(panel=>panel.stats)
    const min=all.reduce((low,s)=>Math.min(low,s.min),Infinity)
    const max=all.reduce((high,s)=>Math.max(high,s.max),-Infinity)
    const pad=(max-min||Math.abs(max)*.1||1)*.08
    return layer(series,{
      title:[base.title,...panels.map((panel,index)=>({text:panel.name,left:20,top:77+index*BOX_PANEL_HEIGHT,textStyle:{color:'#f2efff',fontSize:14}}))],
      legend,
      grid:panels.map((_,index)=>({top:105+index*BOX_PANEL_HEIGHT,height:225,left:65,right:40})),
      xAxis:panels.map((panel,index)=>({...cat(panel.stats.map(s=>s.group)),gridIndex:index})),
      yAxis:panels.map((_,index)=>({...val,min:min-pad,max:max+pad,gridIndex:index})),
      dataZoom:panels.flatMap((panel,index)=>panel.stats.length>24?[{type:'inside',xAxisIndex:index,startValue:0,endValue:Math.min(39,panel.stats.length-1),filterMode:'none'}]:[]),
    })
  }
  if (['hist','violin','density','ecdf','strip'].includes(id)) {
    const data=rows.map(r=>n(r,'y')).filter(Number.isFinite).sort((a,b)=>a-b)
    need(data.length)
    const lo=data[0], hi=data[data.length-1], bins=Math.min(40,Math.ceil(Math.sqrt(data.length))), step=(hi-lo)/bins || 1
    const counts=Array<number>(bins).fill(0)
    data.forEach(v=>counts[Math.min(bins-1,Math.floor((v-lo)/step))]++)
    if (id==='hist') return cart(cat(counts.map((_,i)=>lo===hi?String(lo):format(lo+i*step)+' – '+format(lo+(i+1)*step))),val,[bar(counts,'Tần suất',{barCategoryGap:0})])
    if (id==='ecdf') return cart(val,{...val,min:0,max:1},[line(data.map((v,i)=>[v,(i+1)/data.length]),'Tỷ lệ tích lũy',{step:'end',showSymbol:false})])
    if (id==='strip') return cart(val,{...val,min:-.5,max:.5,show:false},[{type:'scatter',symbolSize:6,data:data.map((v,i)=>[v,((i*37)%97)/120-.4])}])
    const bw=(hi-lo)/Math.max(3,Math.min(20,Math.sqrt(data.length))) || Math.max(.1,Math.abs(lo)*.05)
    const density=Array.from({length:61},(_,i)=>{
      const v=lo-3*bw+i*(hi-lo+6*bw)/60
      const weight=counts.reduce((s,c,j)=>s+c*Math.exp(-.5*((v-(lo===hi?lo:lo+(j+.5)*step))/bw)**2),0)
      return [v,weight/(data.length*bw*Math.sqrt(2*Math.PI))]
    })
    if (id==='density') return cart(val,val,[line(density,'Mật độ ước tính',{showSymbol:false,areaStyle:{opacity:.25}})])
    const max=Math.max(...density.map(d=>d[1]))
    return cart(val,{...val,show:false},[custom([[density[0][0],density[density.length-1][0],-1,1]],(_:any,a:any)=>({
      type:'polygon',shape:{points:[...density.map(([v,k])=>a.coord([v,k/max])),...density.slice().reverse().map(([v,k])=>a.coord([v,-k/max]))]},style:{fill:colors[0],opacity:.75},
    }),{encode:{x:[0,1],y:[2,3]}})])
  }
  if (['scatter','bubble','hex','matrix','correlation'].includes(id)) {
    const k=cols.z>=0?['x','y','z']:['x','y']
    const data=finite(rows.map(r=>(id==='matrix'||id==='correlation'?k:id==='bubble'?['x','y','z']:['x','y']).map(key=>n(r,key))))
    need(data.length)
    if (id==='correlation') {
      if (data.length<2) issue('Cần ít nhất hai dòng số đầy đủ để tính tương quan.')
      const covariance=(a:number[],b:number[])=>{const ma=mean(a),mb=mean(b);return a.reduce((s,v,i)=>s+(v-ma)*(b[i]-mb),0)}
      const columns=k.map((_,i)=>data.map(r=>r[i]))
      const pairs=columns.flatMap((a,i)=>columns.flatMap((b,j)=>{const d=Math.sqrt(covariance(a,a)*covariance(b,b));return d?[[i,j,format(covariance(a,b)/d)]]:[]}))
      need(pairs.length)
      const labels=k.map(key=>key.toUpperCase())
      return cart(cat(labels),cat(labels),[{type:'heatmap',data:pairs,label:{show:true,color:'#fff'}}],{visualMap:scale(1,-1)})
    }
    if (id==='matrix') {
      const size=k.length, pairs=k.flatMap((_,i)=>k.map((__,j)=>[i,j]))
      return {...base,grid:pairs.map(([i,j])=>({left:(7+j*88/size)+'%',top:(14+i*78/size)+'%',width:(74/size)+'%',height:(65/size)+'%'})),
        xAxis:pairs.map(([,j],i)=>({...val,gridIndex:i,axisLabel:{show:i>=size*(size-1)},name:k[j].toUpperCase()})),
        yAxis:pairs.map(([j],i)=>({...val,gridIndex:i,axisLabel:{show:i%size===0},name:k[j].toUpperCase()})),
        series:pairs.map(([i,j],index)=>({type:'scatter',xAxisIndex:index,yAxisIndex:index,symbolSize:4,data:data.map(r=>[r[j],r[i]])}))}
    }
    if (id==='hex') {
      const bounds=[0,1].map(i=>data.reduce(([lo,hi],v)=>[Math.min(lo,v[i]),Math.max(hi,v[i])],[Infinity,-Infinity]))
      const [sx,sy]=bounds.map(([l,h])=>(h-l)/22||1)
      const [[lx],[ly]]=bounds
      const bins=new Map<string,number[]>()
      for (const [a,b] of data) {
        const iy=Math.round((b-ly)/sy), ix=Math.round((a-lx)/sx-(iy%2)/2)
        const key=ix+':'+iy, bin=bins.get(key)
        if(bin) bin[2]++
        else bins.set(key,[lx+(ix+(iy%2)/2)*sx,ly+iy*sy,1])
      }
      return cart({...val,scale:true},{...val,scale:true},[custom([...bins.values()],(_:any,a:any)=>{
        const p=a.coord([a.value(0),a.value(1)]), [w,h]=a.size([sx,sy])
        return {type:'polygon',shape:{points:Array.from({length:6},(_,i)=>[p[0]+w*.57*Math.sin(i*Math.PI/3),p[1]+h*.67*Math.cos(i*Math.PI/3)])},style:{fill:a.visual('color')}}
      },{encode:{x:0,y:1,tooltip:[0,1,2]}})],{visualMap:{...scale(Math.max(...[...bins.values()].map(b=>b[2]))),dimension:2}})
    }
    const max=data.reduce((m,d)=>Math.max(m,d[2]??0),0)
    if(id==='bubble' && (max<=0 || data.some(d=>d[2]<0))) issue('Kích thước bong bóng phải không âm và có ít nhất một giá trị dương.')
    return cart({...val,scale:true},{...val,scale:true},[{type:'scatter',data,symbolSize:id==='bubble'?(d:any)=>d[2]===0?0:Math.max(3,Math.sqrt(d[2]/max)*48):7}])
  }
  if (id==='cohort') {
    const activity=new Map<string,Set<number>>()
    for (const r of rows) {
      const t=date(cell(r,'y')), user=cell(r,'x')
      if (!user || !Number.isFinite(t)) continue
      const d=new Date(t), month=d.getUTCFullYear()*12+d.getUTCMonth()
      const months=activity.get(user)??new Set<number>()
      months.add(month); activity.set(user,months)
    }
    need(activity.size)
    const cohorts=new Map<number,Map<number,number>>()
    let latest=-Infinity, earliest=Infinity
    for (const months of activity.values()) {
      const first=Math.min(...months)
      earliest=Math.min(earliest,first)
      const counts=cohorts.get(first)??new Map<number,number>()
      for(const month of months) {latest=Math.max(latest,month);counts.set(month-first,(counts.get(month-first)??0)+1)}
      cohorts.set(first,counts)
    }
    if(latest-earliest>119) issue('Biểu đồ cohort hỗ trợ khoảng thời gian tối đa 120 tháng.')
    const keys=[...cohorts.keys()].sort((a,b)=>a-b)
    const data=keys.flatMap((month,i)=>{const counts=cohorts.get(month)!;return Array.from({length:latest-month+1},(_,j)=>[j,i,format(100*(counts.get(j)??0)/counts.get(0)!)])})
    return cart(cat(Array.from({length:latest-earliest+1},(_,i)=>'M+'+i)),cat(keys.map(m=>Math.floor(m/12)+'-'+String(m%12+1).padStart(2,'0'))),[{type:'heatmap',data}],{visualMap:scale(100)})
  }
  if(id==='calendar') {
    const data=named.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.name)&&Number.isFinite(date(d.name))&&day(date(d.name))===d.name)
    need(data.length)
    const years=unique(data.map(d=>d.name.slice(0,4))).sort()
    if(years.length>8) issue('Chọn dữ liệu tối đa 8 năm để hiển thị lịch.')
    return layer(years.map((year,i)=>({type:'heatmap',coordinateSystem:'calendar',calendarIndex:i,data:data.filter(d=>d.name.startsWith(year)).map(d=>[d.name,d.value])})),{
      calendar:years.map((range,i)=>({range,top:(14+i*78/years.length)+'%',left:55,right:70,cellSize:['auto',Math.min(20,52/years.length)],dayLabel:{color:ink},monthLabel:{color:ink},yearLabel:{color:ink},itemStyle:{color:'#191730',borderColor:'#272345'}})),
      visualMap:{...scale(data.reduce((m,d)=>Math.max(m,d.value),0),data.reduce((m,d)=>Math.min(m,d.value),0)),dimension:1},
    })
  }
  if(id.startsWith('geo')) {
    if(!mapName) issue('Hãy nạp ranh giới GeoJSON để vẽ bản đồ.')
    if(id==='geoFill') {need(named.length);return layer([{type:'map',map:mapName,roam:true,data:named}],{visualMap:scale(named.reduce((m,d)=>Math.max(m,d.value),0),named.reduce((m,d)=>Math.min(m,d.value),0))})}
    const data=finite(rows.map(r=>id==='geoPoint'?[n(r,'x'),n(r,'y')]:[n(r,'x'),n(r,'y'),n(r,'z')])).filter(([lon,lat])=>Math.abs(lon)<=180&&Math.abs(lat)<=90)
    need(data.length)
    const max=data.reduce((m,r)=>Math.max(m,r[2]??0),0)
    if(id!=='geoPoint' && (max<=0||data.some(d=>d[2]<0))) issue('Trọng số vị trí phải không âm và có ít nhất một giá trị dương.')
    return layer([{type:id==='geoHeat'?'heatmap':'scatter',coordinateSystem:'geo',data,symbolSize:id==='geoBubble'?(d:any)=>Math.sqrt(d[2]/max)*42:7}],{
      geo:{map:mapName,roam:true,itemStyle:{areaColor:'#262044',borderColor:'#756d99'}},
      ...(id==='geoHeat'?{visualMap:{...scale(max),dimension:2}}:{}),
    })
  }
  if(['gantt','interval','timeline','error','band','dumbbell','slope','bullet'].includes(id)) {
    const categoryIndices=new Map(cats.map((label,index)=>[label,index]))
    const d=rows.flatMap(r=>{
      const timeMode=['gantt','interval','timeline'].includes(id), a=timeMode?date(cell(r,'y')):n(r,'y')
      const b=id==='timeline'?a:timeMode?date(cell(r,'z')):n(r,'z')
      return Number.isFinite(a)&&Number.isFinite(b)?[[categoryIndices.get(label(cell(r,'x')))!,a,b]]:[]
    })
    need(d.length)
    if(id==='slope') return cart(cat(['Kỳ 1','Kỳ 2']),val,d.map(([i,a,b])=>line([a,b],cats[i])))
    if(id==='band'||id==='error'||id==='gantt'||id==='interval') if(d.some(([,a,b])=>b<a)) issue('Có dòng có cận trên hoặc thời điểm kết thúc nhỏ hơn cận dưới hoặc thời điểm bắt đầu.')
    if(id==='band') {
      const by=new Map(d.map(([i,a,b])=>[i,[a,b]]))
      if(by.size!==d.length) issue('Dải tin cậy cần đúng một cặp cận cho mỗi nhãn.')
      const ordered=[...d].sort((a,b)=>a[0]-b[0])
      return cart(cat(cats),val,[custom(ordered, (p:any,a:any)=>p.dataIndexInside===0?{
        type:'polygon',shape:{points:[...ordered.map(([i,,b])=>a.coord([i,b])),...ordered.slice().reverse().map(([i,b])=>a.coord([i,b]))]},style:{fill:colors[0],opacity:.25},
      }:undefined,{encode:{x:0,y:[1,2]}}),line(cats.map((_,i)=>by.get(i)?.[0]??null),'Cận dưới'),line(cats.map((_,i)=>by.get(i)?.[1]??null),'Cận trên')])
    }
    if(id==='bullet') {
      const by=new Map(d.map(([i,a,b])=>[i,[a,b]]))
      if(by.size!==d.length) issue('Bullet chart cần đúng một giá trị và một mục tiêu cho mỗi nhãn.')
      return cart(val,cat(cats),[bar(cats.map((_,i)=>by.get(i)?.[0]??null),'Thực tế'),custom(d,(_:any,a:any)=>{const p=a.coord([a.value(2),a.value(0)]);return pointLine([p[0],p[1]-10],[p[0],p[1]+10],colors[2],3)},{encode:{x:2,y:0}})])
    }
    return id==='error'?cart(cat(cats),val,[intervals(d,id)]):cart(id==='dumbbell'?{...val,scale:true}:time,cat(cats),[intervals(d,id)])
  }
  if(['ohlc','candle','volume'].includes(id)) {
    const data=cats.flatMap(k=>groups.get(k)!.map(r=>[k,...['y','z','g','w',...(id==='volume'?['v']:[])].map(key=>n(r,key))] as [string,...number[]]))
      .filter(r=>r.slice(1).every(Number.isFinite))
    need(data.length)
    if(data.some(([,o,c,l,h,v])=>l>Math.min(o,c)||h<Math.max(o,c)||(v!==undefined&&v<0))) issue('Giá thấp/cao hoặc khối lượng không hợp lệ.')
    if(new Set(data.map(d=>d[0])).size!==data.length) issue('Biểu đồ tài chính cần một dòng cho mỗi kỳ.')
    const axis=cat(data.map(d=>d[0]))
    const prices=data.map(d=>d.slice(1,5))
    if(id==='ohlc') return cart(axis,{...val,scale:true},[custom(prices.map((p,i)=>[i,...p]),(_:any,a:any)=>{
      const i=a.value(0), l=a.coord([i,a.value(3)]), h=a.coord([i,a.value(4)]), o=a.coord([i,a.value(1)]), c=a.coord([i,a.value(2)])
      const color=a.value(2)>=a.value(1)?colors[1]:colors[4]
      return group(pointLine(l,h,color),pointLine([o[0]-6,o[1]],o,color),pointLine(c,[c[0]+6,c[1]],color))
    },{encode:{x:0,y:[1,2,3,4]}})])
    const series:any[]=[{type:'candlestick',name:'OHLC',data:prices,itemStyle:{color:colors[1],color0:colors[4],borderColor:colors[1],borderColor0:colors[4]}}]
    if(id==='volume') series.push(bar(data.map(d=>d[5]),'Khối lượng',{yAxisIndex:1,itemStyle:{opacity:.32}}))
    return cart(axis,id==='volume'?[{...val,scale:true},{...val,splitLine:{show:false}}]:{...val,scale:true},series)
  }
  if(id==='nulls') return cart(cat(cats),{...val,max:100,axisLabel:{formatter:'{value}%'}},[bar(cats.map(k=>{const rr=groups.get(k)!;return 100*rr.filter(r=>!cell(r,'y').trim()).length/rr.length}),'Tỷ lệ trống')])
  if(id==='latency') {
    const buckets=cats.map(k=>groups.get(k)!.map(r=>n(r,'y')).filter(Number.isFinite).sort((a,b)=>a-b))
    need(buckets.filter(b=>b.length).length)
    return cart(cat(cats),val,[.5,.95,.99].map(q=>line(buckets.map(b=>b.length?quantile(b,q):null),'P'+Math.round(q*100))))
  }
  if(id==='run'||id==='control') {
    const raw=rows.map(r=>({name:label(cell(r,'x')),value:n(r,'y')})).filter(d=>Number.isFinite(d.value))
    need(raw.length)
    if (raw.every(d=>/^\d{4}-\d{2}-\d{2}/.test(d.name))) raw.sort((a,b)=>a.name.localeCompare(b.name))
    const d=raw.map(r=>r.value), avg=mean(d)
    const sorted=[...d].sort((a,b)=>a-b)
    const center=id==='run'?quantile(sorted,.5):avg
    if(id==='control'&&d.length<2) issue('Control chart cần ít nhất hai điểm để tính khoảng biến động liên tiếp.')
    const sigma=d.slice(1).reduce((s,v,i)=>s+Math.abs(v-d[i]),0)/(d.length-1)/1.128
    const limits=id==='control'?[center-3*sigma,center+3*sigma]:[]
    return cart(cat(raw.map(r=>r.name)),{...val,scale:true},[line(d,'Quan sát',{markLine:{symbol:'none',data:[{name:id==='run'?'Trung vị':'Trung bình',yAxis:center},...limits.map((yAxis,i)=>({name:i?'UCL':'LCL',yAxis}))]}})])
  }
  need(named.length)
  if(id==='pareto') {
    const ranked=positive().sort((a,b)=>b.value-a.value), total=ranked.reduce((s,d)=>s+d.value,0)
    let sum=0
    return cart(cat(ranked.map(d=>d.name)),[val,{...val,max:100,axisLabel:{formatter:'{value}%'}}],[bar(ranked.map(d=>d.value)),line(ranked.map(d=>100*(sum+=d.value)/total),'Tích lũy',{yAxisIndex:1})])
  }
  if(id==='waterfall') {
    let sum=0
    const data=cats.flatMap((_,i)=>values[i]===null?[]:[[i,sum,sum+=values[i]!]])
    return cart(cat(cats),val,[custom(data,(_:any,a:any)=>{
      const p=a.coord([a.value(0),a.value(1)]), q=a.coord([a.value(0),a.value(2)]), w=Math.min(50,a.size([1,0])[0]*.6)
      return {type:'rect',shape:{x:p[0]-w/2,y:Math.min(p[1],q[1]),width:w,height:Math.max(1,Math.abs(p[1]-q[1]))},style:{fill:a.value(2)>=a.value(1)?colors[1]:colors[4]}}
    },{encode:{x:0,y:[1,2]}})])
  }
  if(id==='lollipop') return cart(cat(cats),val,[custom(cats.flatMap((_,i)=>values[i]===null?[]:[[i,values[i]]]),(_:any,a:any)=>{
    const p=a.coord([a.value(0),0]),q=a.coord([a.value(0),a.value(1)])
    return group(pointLine(p,q),dot(q,colors[0],6))
  },{encode:{x:0,y:1}})])
  if(id==='bar') return cart(val,{...cat(cats),inverse:true,axisLabel:{color:ink,width:115,overflow:'truncate'}},[bar(values)],{grid:{left:130,top:88,bottom:75,right:35}})
  if(id==='combo') {
    const second=cats.map(k=>measure(groups.get(k)!,'z'))
    need(second.filter(v=>v!==null).length)
    return cart(cat(cats),[val,{...val,splitLine:{show:false}}],[bar(values,'Giá trị thứ nhất'),line(second,'Giá trị thứ hai',{yAxisIndex:1})])
  }
  if(id==='column') return cart(cat(cats),val,[bar(values)])
  if(id==='spark') return cart({...cat(cats),show:false},{...val,show:false,scale:true},[line(values,'Giá trị',{showSymbol:false})],{legend:{show:false}})
  return cart(cat(cats),val,[line(values,'Giá trị',id==='step'?{step:'end'}:id==='area'?{areaStyle:{opacity:.3}}:{})])
}
