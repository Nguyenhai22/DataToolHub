import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Maximize2, Minimize2, Sigma, Upload } from 'lucide-react'
import * as echarts from 'echarts/core'
import {
  BarChart, BoxplotChart, CandlestickChart, CustomChart, FunnelChart, GaugeChart, RadarChart, HeatmapChart,
  LineChart, MapChart, PieChart, SankeyChart, ScatterChart, SunburstChart, TreemapChart,
} from 'echarts/charts'
import {
  CalendarComponent, DataZoomComponent, GeoComponent, GridComponent, LegendComponent,
  MarkLineComponent, TitleComponent, TooltipComponent, VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { parseCsv } from '../utils/format'
import { aggregations, BOX_PANEL_HEIGHT, catalog, chartColors, fieldsFor, makeChart, multiAxisCharts, type Row } from './chartOptions'
import { chartTable, styleSeries, type ChartTable, type SeriesAppearance, type Swatch } from './chartData'
import { applyAxisSettings, axisControls, type AxisSettings } from './chartAxes'
import { pendingChartInput, transferToChart } from '../tools/chartTransfer'
import { calculateColumn } from './chartFormula'
import ChartFormulaPanel from './ChartFormulaPanel'
import ChartAnalysisPanel, { ChartRowFilters } from './ChartAnalysisPanel'
import ChartSeriesControls from './ChartSeriesControls'
import {applyTrend,trends} from './trend'
import { filterRows, MAX_CHART_FILTERS, referenceLine, type Reference, type RowFilter } from './chartAnalysis'

echarts.use([
  BarChart, BoxplotChart, CandlestickChart, CustomChart, FunnelChart, GaugeChart, RadarChart, HeatmapChart,
  LineChart, MapChart, PieChart, SankeyChart, ScatterChart, SunburstChart, TreemapChart,
  CalendarComponent, DataZoomComponent, GeoComponent, GridComponent, LegendComponent,
  MarkLineComponent, TitleComponent, TooltipComponent, VisualMapComponent, CanvasRenderer,
])

type Sheet = { name: string; rows: Row[] }
const sampleHeader = ['Ngày','Nhóm','Kênh','Doanh thu','Mục tiêu','Khách hàng','Kinh độ','Vĩ độ','Bắt đầu','Kết thúc','Mở','Đóng','Thấp','Cao','Khối lượng','Vùng','Ca']
const sampleRows: Row[] = Array.from({length:36},(_,i)=>{
  const month=1+Math.floor(i/12), date='2026-'+String(month).padStart(2,'0')+'-'+String(i%12+1).padStart(2,'0')
  const amount=100+(i*83)%700, open=85+(i*7)%45, close=open+(i%5-2)*3
  const region=i%2?'Khu B':'Khu A'
  return [date,['Thiết bị','Vật tư','Dịch vụ'][i%3],['Trực tuyến','Cửa hàng'][i%2],String(amount),String(180+(i*47)%400),'KH-'+(i<12?i%7:i%11),String(105.4+(i%2)*.8+(i%5)*.06),String(20.5+(i%7)*.11),
    date+'T08:00:00Z',date+'T'+String(9+i%8).padStart(2,'0')+':00:00Z',String(open),String(close),String(Math.min(open,close)-3),String(Math.max(open,close)+4),String(1000+(i*137)%1400),region,`Ca ${1+Math.floor(i/3)%3}`]
})
const sample = {name:'Bán hàng mẫu', rows:[sampleHeader,...sampleRows]}
const sampleMap = {
  type:'FeatureCollection',
  features:[105.2,106].map((lon,i)=>({type:'Feature',properties:{name:i?'Khu B':'Khu A'},geometry:{type:'Polygon',coordinates:[[[lon,20.3],[lon+.8,20.3],[lon+.8,21.4],[lon,21.4],[lon,20.3]]]}})),
}
const sampleMapName = 'datatoolhub-demo-regions'
const chartName = (id: string) => catalog.flatMap(g=>g.charts).find(([key])=>key===id)?.[1] ?? id
const count = catalog.reduce((n,g)=>n+g.charts.length,0)
const MAX_BYTES = 20*1024*1024
const MAX_ROWS = 100_000
const NO_FILTERS: RowFilter[] = []

function readDelimited(text:string, separator:string, name:string) {
  text=text.replace(/^\ufeff/,'')
  const candidates=separator!=='auto'?[separator]:name.toLowerCase().endsWith('.tsv')?['\t']:[',',';','\t']
  let best:Row[]|undefined
  let lastError:unknown
  for (const delimiter of candidates) {
    try {
      const rows=parseCsv(text,delimiter,true)
      if (!rows.length||rows.some(r=>r.length!==rows[0].length)) throw new Error('Số cột giữa các dòng không đồng nhất.')
      if (!best || rows[0].length>best[0].length) best=rows
    } catch(error) { lastError=error }
  }
  if (!best) throw lastError
  return best
}
function readJson(text:string):Row[] {
  const records:unknown=JSON.parse(text.replace(/^\ufeff/,''))
  if (!Array.isArray(records)||!records.length||records.some(r=>r===null||typeof r!=='object'||Array.isArray(r))) throw new Error('JSON cần là mảng các đối tượng.')
  const headers=[...new Set(records.flatMap(r=>Object.keys(r)))]
  return [headers,...records.map(r=>headers.map(h=>Object.prototype.hasOwnProperty.call(r,h)?stringCell(r[h]):''))]
}
function stringCell(v:unknown) {
  if (v==null) return ''
  if (v instanceof Date) { const s=v.toISOString(); return s.endsWith('T00:00:00.000Z')?s.slice(0,10):s }
  return typeof v==='object'?JSON.stringify(v):String(v)
}

function suggested(id:string, headers:string[], rows:Row[], demo:boolean) {
  const numeric=headers.flatMap((_,i)=>{
    const cells=rows.slice(0,100).map(r=>r[i]).filter(v=>v?.trim())
    return cells.length&&cells.every(v=>Number.isFinite(Number(v)))?[i]:[]
  })
  const namedTime=headers.findIndex(h=>/ngày|date|time|month|tháng/i.test(h))
  const byName=(s:string)=>headers.indexOf(s)
  const demoKeys:Record<string,string[]> = {
    candle:['Ngày','Mở','Đóng','Thấp','Cao'], ohlc:['Ngày','Mở','Đóng','Thấp','Cao'], volume:['Ngày','Mở','Đóng','Thấp','Cao','Khối lượng'],
    gantt:['Nhóm','Bắt đầu','Kết thúc'], interval:['Nhóm','Bắt đầu','Kết thúc'], timeline:['Nhóm','Bắt đầu'],
    geoFill:['Vùng','Doanh thu'], geoPoint:['Kinh độ','Vĩ độ'], geoBubble:['Kinh độ','Vĩ độ','Doanh thu'], geoHeat:['Kinh độ','Vĩ độ','Doanh thu'],
    cohort:['Khách hàng','Ngày'], calendar:['Ngày','Doanh thu'],
    band:['Ngày','Thấp','Cao'],error:['Ngày','Thấp','Cao'],bullet:['Ngày','Doanh thu','Mục tiêu'],box:['Doanh thu','Nhóm'],
  }
  const byTime=['line','multi','step','area','stackArea','combo','spark','run','control','latency','heat','partition']
  const needsTwoNumbers=['scatter','bubble','matrix','correlation','hex']
  return Object.fromEntries(fieldsFor(id).map(([key],i)=>{
    if(key==='facet') return [key,-1]
    const exact=demoKeys[id]?.[i]
    if(demo && exact) return [key,byName(exact)]
    if(demo) {
      if(needsTwoNumbers.includes(id)) return [key,byName({x:'Doanh thu',y:'Mục tiêu',z:'Khối lượng'}[key]??'')]
      return [key,byName(key==='x'?(byTime.includes(id)?'Ngày':'Nhóm'):key==='g'?'Kênh':key==='z'?'Mục tiêu':'Doanh thu')]
    }
    if (key==='x') return [key,needsTwoNumbers.includes(id)?numeric[0]??-1:byTime.includes(id)&&namedTime>=0?namedTime:0]
    if(key==='g' && !['candle','ohlc','volume'].includes(id)) return [key,headers.length>1?1:-1]
    const n=key==='z'?2:key==='y'&&needsTwoNumbers.includes(id)?1:0
    return [key,numeric[n]??numeric[0]??-1]
  }))
}

export default function ChartStudio() {
  const [incoming]=useState(pendingChartInput)
  const [sheets,setSheets]=useState<Sheet[]>(()=>[incoming??sample])
  const [sheetIndex,setSheetIndex]=useState(0)
  const [demo,setDemo]=useState(!incoming)
  const [id,setId]=useState('column')
  const [columns,setColumns]=useState<Record<string,number>>(()=>
    incoming ? suggested('column',incoming.rows[0],incoming.rows.slice(1),false) : {x:1,y:3})
  const [extraX,setExtraX]=useState<number[]>([])
  const [extraY,setExtraY]=useState<number[]>([])
  const [legend,setLegend]=useState(-1)
  const [showTable,setShowTable]=useState(true)
  const [showValues,setShowValues]=useState(false)
  const [tableMode,setTableMode]=useState<'chart'|'source'>('chart')
  const [plotted,setPlotted]=useState<ChartTable>({headers:[],rows:[]})
  const [swatches,setSwatches]=useState<Swatch[]>([])
  const [palettes,setPalettes]=useState<Record<string,string[]>>({})
  const [seriesColors,setSeriesColors]=useState<Record<string,Record<string,string>>>({})
  const [seriesAppearance,setSeriesAppearance]=useState<Record<string,Record<string,SeriesAppearance>>>({})
  const [computed,setComputed]=useState<Record<number,{name:string;formula:string;values:string[];missing:number}[]>>({})
  const [formulaName,setFormulaName]=useState('')
  const [formula,setFormula]=useState('')
  const [formulaError,setFormulaError]=useState('')
  const [formulaOpen,setFormulaOpen]=useState(false)
  const [editIndex,setEditIndex]=useState<number|null>(null)
  const [settingsTab,setSettingsTab]=useState<'data'|'axes'|'analysis'|'style'>('data')
  const filterSequence=useRef(0)
  const formulaPanel=useRef<HTMLDivElement>(null)
  const [filters,setFilters]=useState<Record<number,RowFilter[]>>({})
  const [filterDrafts,setFilterDrafts]=useState<Record<number,RowFilter[]>>({})
  const [filterError,setFilterError]=useState('')
  const [filterPanelOpen,setFilterPanelOpen]=useState(false)
  const [trend,setTrend]=useState('off')
  const [reference,setReference]=useState<Reference>('off')
  const [referenceTarget,setReferenceTarget]=useState('')
  const [referenceColor,setReferenceColor]=useState('#ffbb62')
  const [referenceInfo,setReferenceInfo]=useState<ReturnType<typeof referenceLine>>(null)
  const [showLegend,setShowLegend]=useState(true)
  const [showGrid,setShowGrid]=useState(true)
  const [axisDrafts,setAxisDrafts]=useState<Record<string,AxisSettings>>({})
  const [axisSettings,setAxisSettings]=useState<Record<string,AxisSettings>>({})
  const [axes,setAxes]=useState(()=>axisControls({}))
  const [axisError,setAxisError]=useState('')
  const [query,setQuery]=useState('')
  const [page,setPage]=useState(0)
  const [aggregation,setAggregation]=useState('sum')
  const [title,setTitle]=useState('')
  const [separator,setSeparator]=useState('auto')
  const [mapName,setMapName]=useState('')
  const [mapFile,setMapFile]=useState('')
  const [error,setError]=useState('')
  const [drawError,setDrawError]=useState('')
  const [busy,setBusy]=useState(false)
  const [expanded,setExpanded]=useState(false)
  const [boxPanelCount,setBoxPanelCount]=useState(0)
  const canvas=useRef<HTMLDivElement>(null)
  const chartPanel=useRef<HTMLElement>(null)
  const expandButton=useRef<HTMLButtonElement>(null)
  const chart=useRef<echarts.ECharts>()
  const sheet=sheets[sheetIndex]
  const calculated=computed[sheetIndex]
  const {headers,rows:allRows}=useMemo(()=>{
    const [headers,...rows]=sheet.rows
    if(!calculated?.length) return {headers,rows}
    return {
      headers:[...headers,...calculated.map(column=>column.name)],
      rows:rows.map((row,index)=>[
        ...headers.map((_,column)=>row[column]??''),
        ...calculated.map(column=>column.values[index]),
      ]),
    }
  },[sheet,calculated])
  const activeFilters=filters[sheetIndex]??NO_FILTERS
  const filterDraft=filterDrafts[sheetIndex]??NO_FILTERS
  const rows=useMemo(()=>filterRows(allRows,activeFilters),[allRows,activeFilters])
  const fields=useMemo(()=>fieldsFor(id),[id])
  const multi=multiAxisCharts.has(id)
  const point=id==='scatter'||id==='bubble'
  const grouped=['grouped','stack','percent','multi','stackArea'].includes(id)
  const activeLegend=grouped ? columns.g??-1 : legend
  const additional=(values:number[],primary:number)=>values.filter(v=>v!==primary)
  const table=tableMode==='chart'?plotted:{headers,rows}
  const displayedRows=useMemo(()=>{
    const term=query.trim().toLocaleLowerCase('vi')
    return term?table.rows.filter(row=>row.some(value=>value.toLocaleLowerCase('vi').includes(term))):table.rows
  },[table.rows,query])
  const palette=palettes[id]??chartColors
  const axisDraft=axisDrafts[id]??{}
  const appliedAxes=axisSettings[id]
  const pageSize=25
  const pageCount=Math.max(1,Math.ceil(displayedRows.length/pageSize))
  const currentPage=Math.min(page,pageCount-1)
  useEffect(()=>{if(incoming) transferToChart(undefined)},[incoming])
  useEffect(()=>{
    if(!canvas.current) return
    const element=canvas.current
    const instance=echarts.init(element)
    chart.current=instance
    let width=element.clientWidth, height=element.clientHeight
    const observer=new ResizeObserver(()=>{
      const nextWidth=element.clientWidth, nextHeight=element.clientHeight
      if(nextWidth===width&&nextHeight===height) return
      width=nextWidth; height=nextHeight
      instance.resize()
    })
    observer.observe(element)
    return ()=>{observer.disconnect();instance.dispose();chart.current=undefined}
  },[])
  useEffect(()=>{
    if(!expanded) return
    const previousOverflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    expandButton.current?.focus({preventScroll:true})
    const keys=(event:KeyboardEvent)=>{
      if(event.key==='Escape') {event.preventDefault();setExpanded(false);return}
      if(event.key!=='Tab')return
      const controls=chartPanel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled])')
      if(!controls?.length)return
      const first=controls[0],last=controls[controls.length-1]
      if(!chartPanel.current?.contains(document.activeElement)||document.activeElement===(event.shiftKey?first:last)) {
        event.preventDefault()
        ;(event.shiftKey?last:first).focus()
      }
    }
    window.addEventListener('keydown',keys)
    return ()=>{
      document.body.style.overflow=previousOverflow
      window.removeEventListener('keydown',keys)
      expandButton.current?.focus({preventScroll:true})
    }
  },[expanded])
  useEffect(()=>{
    const instance=chart.current
    if (!instance) return
    instance.clear()
    try {
      if(fields.some(([key,,optional])=>!optional && !(columns[key]>=0))) throw new Error('Hãy chọn đầy đủ các cột cần thiết.')
      if(!rows.length) throw new Error(activeFilters.length?'Không có dòng nào khớp bộ lọc.':'Cần ít nhất một dòng dữ liệu.')
      const active=demo&&!mapName&&id.startsWith('geo')?sampleMapName:mapName
      if(active===sampleMapName && !echarts.getMap(active)) echarts.registerMap(active,sampleMap as any)
      const mapping=multi ? {
        x:[columns.x,...(!point?additional(extraX,columns.x):[])],
        y:[...new Set([columns.y,...additional(extraY,columns.y)].filter(index=>index>=0))],
        legend:activeLegend,
        headers,
      } : undefined
      const option=makeChart(id,rows,columns,aggregation,title.trim()||chartName(id),active,mapping,palette)
      setBoxPanelCount(id==='box'&&columns.facet>=0&&Array.isArray(option.grid)?option.grid.length:0)
      setAxes(axisControls(option))
      try {
        if(appliedAxes) applyAxisSettings(option,appliedAxes)
        if(id==='box'&&columns.facet>=0&&Array.isArray(option.yAxis)&&option.yAxis[0]?.type==='value') {
          const {min,max,axisLabel,name,interval}=option.yAxis[0]
          option.yAxis=option.yAxis.map(axis=>axis.type==='value'?{...axis,min,max,axisLabel,name,interval}:axis)
        }
        setAxisError('')
      } catch(e) {setAxisError((e as Error).message)}
      setReferenceInfo(id==='box'?null:referenceLine(option,reference,referenceTarget,referenceColor))
      if(!showLegend&&option.legend) {
        const legends=Array.isArray(option.legend)?option.legend:[option.legend]
        for(const legend of legends) legend.show=false
      }
      if(!showGrid) for(const axes of [option.xAxis,option.yAxis]) {
        for(const axis of Array.isArray(axes)?axes:axes?[axes]:[]) axis.splitLine={...axis.splitLine,show:false}
      }
      const nextSwatches=styleSeries(option,seriesColors[id]??{},palette,showValues,seriesAppearance[id])
      if(['column','line','step','area','multi','run','control','combo'].includes(id))applyTrend(option,trend)
      instance.setOption(option)
      setSwatches(nextSwatches)
      setPlotted(chartTable(id,option,rows,columns))
      setDrawError('')
    } catch(e) {
      setDrawError((e as Error).message)
      setAxes(axisControls({}))
      setAxisError('')
      setPlotted({headers:[],rows:[]})
      setSwatches([])
      setReferenceInfo(null)
      setBoxPanelCount(0)
    }
  },[rows,columns,fields,id,aggregation,title,mapName,demo,headers,multi,point,activeLegend,extraX,extraY,showValues,palette,seriesColors,seriesAppearance,appliedAxes,activeFilters,reference,referenceTarget,referenceColor,showLegend,showGrid,trend])

  function selectChart(next:string) {
    setId(next)
    setColumns(suggested(next,headers,rows,demo))
    setExtraX([]);setExtraY([]);setLegend(-1)
    setPage(0);setQuery('')
  }
  function loadSheets(next:Sheet[],isDemo:boolean) {
    if(!next.length||!next[0].rows.length) throw new Error('File không có tiêu đề cột.')
    setSheets(next);setSheetIndex(0);setDemo(isDemo)
    setComputed({});setFormula('');setFormulaName('');setFormulaError('')
    setEditIndex(null);setFilters({});setFilterDrafts({});setFilterError('')
    setExtraX([]);setExtraY([]);setLegend(-1);setQuery('');setPage(0)
    const [keys,...data]=next[0].rows
    setColumns(suggested(id,keys,data,isDemo))
  }
  function addFormula(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name=formulaName.trim()
    setFormulaError('')
    try {
      if(editIndex!==null&&calculated) {
        const [inputHeaders,...raw]=sheet.rows
        const nextHeaders=[...inputHeaders]
        const nextRows=raw.map(row=>inputHeaders.map((_,index)=>row[index]??''))
        const next=calculated.map((column,index)=>{
          const expression=index===editIndex?formula:column.formula
          const result=calculateColumn(expression,nextHeaders,nextRows)
          nextHeaders.push(column.name)
          nextRows.forEach((row,i)=>row.push(result.values[i]))
          return {name:column.name,formula:expression,...result}
        })
        setComputed(current=>({...current,[sheetIndex]:next}))
      } else {
        if(!name||headers.includes(name)) throw new Error('Nhập tên cột mới chưa có trong bảng.')
        if((calculated?.length??0)>=20) throw new Error('Mỗi bảng hỗ trợ tối đa 20 cột công thức.')
        const result=calculateColumn(formula,headers,allRows)
        setComputed(current=>({...current,[sheetIndex]:[...(current[sheetIndex]??[]),{name,formula,...result}]}))
        if(multi&&fields.some(([key])=>key==='y')&&result.values.some(value=>value.trim()&&Number.isFinite(Number(value)))) {
          setColumns(current=>({...current,y:headers.length}))
        }
      }
      setTableMode('source');setShowTable(true);setQuery('');setPage(0)
      resetFormulaDraft()
    } catch(e) {setFormulaError((e as Error).message)}
  }
  function resetFormulaDraft() {
    setEditIndex(null);setFormulaName('');setFormula('');setFormulaError('')
  }
  function openFormula(index?:number) {
    resetFormulaDraft()
    if(index!==undefined&&calculated?.[index]) {
      setEditIndex(index);setFormulaName(calculated[index].name);setFormula(calculated[index].formula)
    }
    setFormulaOpen(true)
    requestAnimationFrame(()=>{formulaPanel.current?.scrollIntoView({block:'nearest'});formulaPanel.current?.querySelector('input')?.focus({preventScroll:true})})
  }
  function removeLastFormula() {
    if(!calculated?.length) return
    const index=headers.length-1
    setComputed(current=>({...current,[sheetIndex]:current[sheetIndex].slice(0,-1)}))
    const defaults=suggested(id,headers.slice(0,-1),rows,demo)
    setColumns(current=>Object.fromEntries(Object.entries(current).map(([key,value])=>[key,value===index?defaults[key]??-1:value])))
    setExtraX(current=>current.filter(value=>value!==index))
    setExtraY(current=>current.filter(value=>value!==index))
    setLegend(current=>current===index?-1:current)
    setFilters(current=>({...current,[sheetIndex]:(current[sheetIndex]??[]).filter(rule=>rule.column!==index)}))
    setFilterDrafts(current=>({...current,[sheetIndex]:(current[sheetIndex]??[]).filter(rule=>rule.column!==index)}))
    resetFormulaDraft()
  }
  function applyFilters() {
    const invalid=filterDraft.find(rule=>{
      if(rule.op==='blank'||rule.op==='filled') return false
      if(!rule.value.trim()) return true
      return ['gt','ge','lt','le'].includes(rule.op)&&!Number.isFinite(Number(rule.value))
    })
    if(invalid) {setFilterError('Nhập giá trị cho từng điều kiện. Phép so sánh lớn/nhỏ cần một số.');return}
    setFilters(current=>({...current,[sheetIndex]:filterDraft}))
    setFilterError('');setPage(0)
  }
  const filterControls={
    headers,rows:allRows,draft:filterDraft,applied:activeFilters.length,filtered:rows.length,error:filterError,
    update:(rule:RowFilter)=>setFilterDrafts(current=>({...current,[sheetIndex]:(current[sheetIndex]??[]).map(item=>item.id===rule.id?rule:item)})),
    add:()=>{
      const rule:RowFilter={id:++filterSequence.current,column:Math.max(0,columns.x??0),op:'eq',value:''}
      setFilterDrafts(current=>{
        const currentDraft=current[sheetIndex]??NO_FILTERS
        return currentDraft.length>=MAX_CHART_FILTERS?current:{...current,[sheetIndex]:[...currentDraft,rule]}
      })
    },
    remove:(key:number)=>setFilterDrafts(current=>({...current,[sheetIndex]:(current[sheetIndex]??[]).filter(rule=>rule.id!==key)})),
    apply:applyFilters,
    reset:()=>{setFilters(current=>({...current,[sheetIndex]:NO_FILTERS}));setFilterDrafts(current=>({...current,[sheetIndex]:NO_FILTERS}));setFilterError('');setPage(0)},
  }
  async function upload(file:File) {
    setBusy(true);setError('')
    try {
      if(file.size>MAX_BYTES) throw new Error('File vượt quá 20 MB.')
      const name=file.name
      const lower=name.toLowerCase()
      let next:Sheet[]
      if(lower.endsWith('.xlsx')) {
        const { default: read }=await import('read-excel-file/browser')
        const sheets=await read(file)
        next=sheets.map(s=>({name:s.sheet,rows:s.data.map(r=>r.map(stringCell))})).filter(s=>s.rows.length>0)
      } else {
        const text=await file.text()
        next=[{name,rows:lower.endsWith('.json')?readJson(text):readDelimited(text,separator,name)}]
      }
      if(next.some(s=>s.rows.length>MAX_ROWS+1)) throw new Error('Mỗi bảng hỗ trợ tối đa 100.000 dòng dữ liệu.')
      loadSheets(next,false)
    } catch(e) {setError((e as Error).message)}
    finally {setBusy(false)}
  }
  async function loadMap(file:File) {
    setError('')
    try {
      if(file.size>MAX_BYTES) throw new Error('GeoJSON vượt quá 20 MB.')
      const data=JSON.parse(await file.text())
      if(data?.type!=='FeatureCollection'||!Array.isArray(data.features)||!data.features.length||data.features.some((f:any)=>!f?.geometry||!['Polygon','MultiPolygon'].includes(f.geometry.type)||!Array.isArray(f.geometry.coordinates))) throw new Error('Cần GeoJSON FeatureCollection chứa Polygon hoặc MultiPolygon.')
      const key='user-map-'+file.name+'-'+Date.now()
      echarts.registerMap(key,data)
      setMapFile(file.name)
      setMapName(key)
    } catch(e) {setError((e as Error).message)}
  }
  const download=()=>{
    if(!chart.current||drawError) return
    const a=document.createElement('a')
    a.href=chart.current.getDataURL({type:'png',pixelRatio:2,backgroundColor:'#111027'})
    a.download=(title.trim()||id)+'.png';a.click()
  }
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Vẽ biểu đồ từ dữ liệu</h1>
        <p className="mt-2 text-sm text-mute">{count} loại biểu đồ · CSV, TSV, Excel (.xlsx), JSON</p>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <aside aria-label="Cấu hình biểu đồ" className="panel min-w-0 p-4">
          <div className="mb-4 grid grid-cols-4 gap-1 rounded-lg bg-ink-900 p-1" role="group" aria-label="Mục cấu hình">
            {([['data','Dữ liệu'],['axes','Trục X/Y'],['analysis','Phân tích'],['style','Hiển thị']] as const).map(([key,label])=>
              <button key={key} type="button" aria-pressed={settingsTab===key} onClick={()=>setSettingsTab(key)}
                className={`rounded-md px-1 py-2 text-xs font-semibold hover:text-fg ${settingsTab===key?'bg-ink-600 text-fg':'text-mute'}`}>{label}</button>
            )}
          </div>
          {error && <p role="alert" className="mb-3 rounded bg-bad/10 p-2 text-sm text-bad">{error}</p>}
          {settingsTab==='data'&&<div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <label className="btn-primary cursor-pointer focus-within:outline focus-within:outline-2">
              <Upload size={16} /> {busy?'Đang đọc…':'Tải file'}
              <input aria-label="Tải file dữ liệu" type="file" className="sr-only" disabled={busy} accept=".csv,.tsv,.xlsx,.json,.txt" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value=''}} />
            </label>
            <button type="button" disabled={busy} className="btn-ghost" onClick={()=>{loadSheets([sample],true);setError('');setMapFile('');setMapName('')}}>Dữ liệu mẫu</button>
          </div>
          <p className="break-words text-xs text-mute">{sheet.name} · {allRows.length.toLocaleString('vi-VN')} dòng · {headers.length} cột</p>
          <button type="button" className="btn-ghost w-full justify-start" aria-expanded={formulaOpen} onClick={()=>openFormula()}>
            <Sigma size={16} className="text-uv-soft"/> Thêm cột công thức {calculated?.length? `(${calculated.length})`:''}
          </button>
          <details className="rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer text-xs text-mute">Tùy chọn đọc CSV/TSV</summary>
          <label className="mt-2 block text-sm">Dấu phân cách
            <select className="input mt-1" value={separator} onChange={e=>setSeparator(e.target.value)}>
              <option value="auto">Tự nhận diện</option><option value=",">Dấu phẩy</option><option value=";">Dấu chấm phẩy</option><option value={'\t'}>Tab</option>
            </select>
          </label>
          </details>
          {sheets.length>1 && <label className="block text-sm">Trang tính
            <select className="input mt-1" value={sheetIndex} onChange={e=>{
              const index=Number(e.target.value),[h,...r]=sheets[index].rows
              setSheetIndex(index);setColumns(suggested(id,h,r,demo))
              resetFormulaDraft();setFilterError('')
              setExtraX([]);setExtraY([]);setLegend(-1);setQuery('');setPage(0)
            }}>{sheets.map((s,i)=><option key={i} value={i}>{s.name}</option>)}</select>
          </label>}
          <label className="block text-sm">Loại biểu đồ
            <select className="input mt-1" value={id} onChange={e=>selectChart(e.target.value)}>
              {catalog.map(({group,charts})=><optgroup key={group} label={group}>{charts.map(([id,name])=><option key={id} value={id}>{name}</option>)}</optgroup>)}
            </select>
          </label>
          {fields.map(([key,label,optional])=><label className="block text-sm" key={key}>{multi&&key==='g'?'Chú giải · Phân nhóm':multi&&key==='x'?'Trục X chính · '+label:multi&&key==='y'?'Trục Y chính · '+label:label}
            <select className="input mt-1" value={columns[key]??-1} onChange={e=>setColumns(c=>({...c,[key]:Number(e.target.value)}))}>
              <option value={-1}>{optional?'Bỏ trống':'Chọn cột'}</option>
              {headers.map((h,i)=><option key={i} value={i}>{i+1}. {h||'(Không tên)'}</option>)}
            </select>
          </label>)}
          {id==='box'&&<p className="text-xs text-mute">Chọn Máy cho trục X và Ca để tách biểu đồ. Các biểu đồ tách dùng chung thang Y để dễ so sánh.</p>}
          {multi && <div className="space-y-3 border-t border-line pt-3">
            {!grouped&&<label className="block text-sm">Chú giải · Phân nhóm
              <select className="input mt-1" value={legend} onChange={e=>setLegend(Number(e.target.value))}>
                <option value={-1}>Theo tên chỉ số Y</option>
                {headers.map((h,i)=><option key={i} value={i}>{i+1}. {h||'(Không tên)'}</option>)}
              </select>
            </label>}
            {(point?['Y']:['X','Y']).map(axis=>{
              const primary=axis==='X'?columns.x:columns.y
              const selected=axis==='X'?extraX:extraY
              const set=axis==='X'?setExtraX:setExtraY
              return <details key={axis} className="rounded-lg border border-line">
                <summary className="cursor-pointer px-3 py-2 text-sm">Thêm cột trục {axis} ({additional(selected,primary).length})</summary>
                <div className="max-h-44 space-y-2 overflow-auto px-3 pb-3">
                  {headers.map((header,index)=>index===primary?null:<label key={index} className="flex gap-2 text-sm">
                    <input type="checkbox" checked={selected.includes(index)} onChange={e=>set(values=>e.target.checked?[...values,index]:values.filter(i=>i!==index))} />
                    <span className="break-all">{index+1}. {header||'(Không tên)'}</span>
                  </label>)}
                </div>
              </details>
            })}
          </div>}
          {!['hist','box','violin','density','ecdf','strip','scatter','bubble','hex','matrix','correlation','cohort','candle','ohlc','volume','gantt','interval','timeline','dumbbell','slope','bullet','error','band','run','control','latency','nulls','geoPoint','geoBubble','geoHeat'].includes(id) && <label className="block text-sm">Phép tổng hợp
            <select className="input mt-1" value={aggregation} onChange={e=>setAggregation(e.target.value)}>
              {aggregations.map(([k,name])=><option key={k} value={k}>{name}</option>)}
            </select>
          </label>}
          {id.startsWith('geo') && <label className="block text-sm">Ranh giới GeoJSON
            <input type="file" className="input mt-1" accept=".geojson,.json" onChange={e=>{const f=e.target.files?.[0];if(f)void loadMap(f);e.target.value=''}} />
            <span className="mt-1 block text-xs text-mute">{mapFile||(demo?'Đang dùng ranh giới minh họa':'Dùng Polygon/MultiPolygon với tên vùng trong properties.name.')}</span>
          </label>}
          </div>}
          {settingsTab==='analysis'&&['column','line','step','area','multi','run','control','combo'].includes(id)&&<label className="block text-xs">Xu hướng chuỗi đầu theo thứ tự trục X
            <select value={trend} className="input mt-1" onChange={e=>setTrend(e.target.value)}>{Object.entries(trends).map(([k,name])=><option key={k} value={k}>{name}</option>)}</select>
            {trend.startsWith('ma')&&<span className="text-mute">Cần đủ số kỳ liên tục trong cửa sổ.</span>}
          </label>}
          {settingsTab==='analysis'&&<ChartAnalysisPanel filters={filterPanelOpen?undefined:filterControls}
            reference={reference} setReference={setReference} target={referenceTarget} setTarget={setReferenceTarget} color={referenceColor} setColor={setReferenceColor} line={referenceInfo} />}
          {settingsTab==='style'&&<div className="space-y-4">
          <label className="block text-sm">Tiêu đề
            <input className="input mt-1" placeholder={chartName(id)} value={title} onChange={e=>setTitle(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showLegend} onChange={e=>setShowLegend(e.target.checked)} /> Hiện chú giải</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showGrid} onChange={e=>setShowGrid(e.target.checked)} /> Hiện đường lưới</label>
          </div>}
          {settingsTab==='axes'&&((axes.x||axes.y||axes.bars)?<section aria-label="Thang đo và khoảng cách X/Y">
            <form className="space-y-3" onSubmit={event=>{
              event.preventDefault()
              setAxisSettings(current=>({...current,[id]:axisDraft}))
            }}>
              <p className="text-xs text-mute">Để trống để chia trục tự động.</p>
              {(['x','y','y2'] as const).map(direction=>{
                const kind=axes[direction]
                if(!kind) return null
                const axis=direction==='y2'?'Y phụ':direction.toUpperCase()
                const count=direction==='x'?axes.xCount:direction==='y2'?axes.y2Count:axes.yCount
                const fields=['min','max','step'] as const
                return <fieldset key={direction} className="grid grid-cols-2 gap-2 rounded-lg border border-line px-3 pb-3">
                  <legend className="px-1 text-sm font-semibold">Trục {axis}</legend>
                  <p className="col-span-2 text-xs text-mute">{kind==='category'?`Danh mục · ${count} mục`:kind==='time'?'Ngày giờ':'Giá trị số'}</p>
                  {fields.map(key=><label key={key} className={key==='step'||kind==='time'?'col-span-2 text-xs':'text-xs'}>
                    {key==='step'?(kind==='category'?'Bước nhãn (số mục)':kind==='time'?'Bước chia (ngày)':'Bước chia'):kind==='category'?(key==='min'?'Mục đầu':'Mục cuối'):key==='min'?'Min':'Max'}
                    <input className="input mt-1" type={kind==='time'&&key!=='step'?'datetime-local':'number'}
                      aria-label={`Trục ${axis} ${key==='step'?'bước chia':key}`}
                      step={kind==='category'?1:kind==='time'&&key!=='step'?60:'any'}
                      min={kind==='category'?1:undefined} max={kind==='category'&&key!=='step'?count:undefined}
                      placeholder={kind==='time'&&key!=='step'?undefined:key==='min'&&kind==='category'?'1':key==='max'&&kind==='category'?String(count):'Tự động'}
                      value={axisDraft[direction]?.[key]??''} onChange={event=>{
                        const value=event.target.value
                        setAxisDrafts(current=>({...current,[id]:{...current[id],[direction]:{...current[id]?.[direction],[key]:value}}}))
                      }} />
                  </label>)}
                  <label className="text-xs">Tên trục
                    <input className="input mt-1" aria-label={`Tên trục ${axis}`} maxLength={60} placeholder="Tự động" value={axisDraft[direction]?.name??''} onChange={e=>{
                      const name=e.target.value
                      setAxisDrafts(current=>({...current,[id]:{...current[id],[direction]:{...current[id]?.[direction],name}}}))
                    }} />
                  </label>
                  <label className="text-xs">Góc nhãn (°)
                    <input className="input mt-1" aria-label={`Góc nhãn trục ${axis}`} type="number" min={-90} max={90} placeholder="Tự động" value={axisDraft[direction]?.rotation??''} onChange={e=>{
                      const rotation=e.target.value
                      setAxisDrafts(current=>({...current,[id]:{...current[id],[direction]:{...current[id]?.[direction],rotation}}}))
                    }} />
                  </label>
                </fieldset>
              })}
              {axes.bars&&<label className="block text-xs">Khoảng cách nhóm cột (%)
                <input type="number" min={0} max={90} step="any" className="input mt-1" placeholder="Tự động" value={axisDraft.barGap??''} onChange={event=>{
                  const value=event.target.value
                  setAxisDrafts(current=>({...current,[id]:{...current[id],barGap:value}}))
                }} />
              </label>}
              {axisError&&<p role="alert" className="text-xs text-warn">{axisError}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="btn-primary">Áp dụng</button>
                <button type="button" className="btn-ghost" onClick={()=>{
                  setAxisDrafts(current=>({...current,[id]:{}}))
                  setAxisSettings(current=>({...current,[id]:{}}))
                }}>Tự động</button>
              </div>
            </form>
          </section>:<p className="text-sm text-mute">Loại biểu đồ này không có trục X/Y để chỉnh.</p>)}
          {settingsTab==='style'&&<div className="mt-4 space-y-3 rounded-lg border border-line p-3">
            <h2 className="text-sm font-semibold">Bảng màu</h2>
              <div className="flex flex-wrap gap-1">
                {palette.map((color,i)=><input key={i} type="color" aria-label={`Màu bảng màu ${i+1}`} title={`Màu bảng màu ${i+1}`} value={color} className="h-7 w-7 cursor-pointer rounded border border-line bg-ink-900" onChange={e=>{
                  const next=[...palette];next[i]=e.target.value
                  setPalettes(current=>({...current,[id]:next}))
                }} />)}
              </div>
            <ChartSeriesControls key={id} swatches={swatches} styles={seriesAppearance[id]??{}}
              setStyle={(key,style)=>setSeriesAppearance(current=>({...current,[id]:{...current[id],[key]:style}}))}
              setColor={(key,color)=>setSeriesColors(current=>({...current,[id]:{...current[id],[key]:color}}))}
              reset={key=>{
                setSeriesAppearance(current=>({...current,[id]:Object.fromEntries(Object.entries(current[id]??{}).filter(([name])=>name!==key))}))
                setSeriesColors(current=>({...current,[id]:Object.fromEntries(Object.entries(current[id]??{}).filter(([name])=>name!==key))}))
              }} />
            <button type="button" className="btn-ghost" onClick={()=>{
              setPalettes(current=>({...current,[id]:chartColors}))
              setSeriesColors(current=>({...current,[id]:{}}))
              setSeriesAppearance(current=>({...current,[id]:{}}))
            }}>Đặt lại toàn bộ kiểu</button>
          </div>}
        </aside>
        <div className="min-w-0 space-y-5">
          {formulaOpen&&<div ref={formulaPanel}><ChartFormulaPanel headers={editIndex===null?headers:headers.slice(0,sheet.rows[0].length+editIndex)} rows={allRows}
            columns={calculated} name={formulaName} formula={formula} error={formulaError}
            setName={setFormulaName} setFormula={setFormula} onSubmit={addFormula} removeLast={removeLastFormula} close={()=>setFormulaOpen(false)}
            editIndex={editIndex} edit={openFormula} cancelEdit={resetFormulaDraft} /></div>}
          <section ref={chartPanel} aria-label={expanded?'Biểu đồ toàn màn hình':'Biểu đồ'} role={expanded?'dialog':undefined} aria-modal={expanded||undefined}
            className={expanded?'fixed !inset-0 z-[100] !m-0 flex h-[100dvh] w-screen flex-col overflow-hidden bg-ink-950 p-2 sm:p-3':'panel overflow-hidden p-3 sm:p-4'}>
            <div className={`mb-3 flex shrink-0 flex-wrap items-center justify-end gap-2 ${expanded?'border-b border-line pb-2':''}`}>
              {!expanded&&<button type="button" className="btn-ghost mr-auto" aria-expanded={formulaOpen} onClick={()=>openFormula()}><Sigma size={16}/> Thêm cột công thức</button>}
              {expanded&&<span className="mr-auto hidden min-w-0 truncate px-1 text-sm font-semibold sm:block">{title.trim()||chartName(id)}</span>}
              <button type="button" className={filterPanelOpen?'btn-primary':'btn-ghost'} aria-expanded={filterPanelOpen} aria-controls="chart-filter-panel" onClick={()=>setFilterPanelOpen(open=>!open)}>
                Bộ lọc ({activeFilters.length}/{MAX_CHART_FILTERS})
              </button>
              <label className="btn-ghost cursor-pointer"><input type="checkbox" checked={showValues} onChange={e=>setShowValues(e.target.checked)} /> {id==='box'?'Hiện Median':'Hiện nhãn giá trị'}</label>
              {expanded&&<label className="btn-ghost cursor-pointer"><input type="checkbox" checked={showLegend} onChange={e=>setShowLegend(e.target.checked)} /> Chú giải</label>}
              <button type="button" className="btn-ghost" disabled={!!drawError} onClick={download}><Download size={16}/> PNG</button>
              <button ref={expandButton} type="button" className="btn-ghost" onClick={()=>setExpanded(v=>!v)} title={expanded?'Thu nhỏ (Esc)':'Phóng to biểu đồ'}>{expanded?<Minimize2 size={16}/>:<Maximize2 size={16}/>} {expanded?'Thu nhỏ':'Phóng to'}</button>
            </div>
            {filterPanelOpen&&<div id="chart-filter-panel" className={`mb-3 rounded-lg border border-line bg-ink-900 p-3 ${expanded?'max-h-[35dvh] shrink-0 overflow-auto':''}`}>
              <ChartRowFilters {...filterControls} wide />
            </div>}
            {drawError&&<p role="alert" className="rounded-lg bg-warn/10 px-4 py-3 text-sm text-warn">{drawError}</p>}
            <div className={expanded?'min-h-0 flex-1 overflow-y-auto':undefined}>
              <div ref={canvas} role="img" aria-label={chartName(id)}
                className={expanded?'h-full w-full':'h-[min(70vh,720px)] min-h-[360px] w-full'}
                style={boxPanelCount?{height:95+boxPanelCount*BOX_PANEL_HEIGHT}:undefined} />
            </div>
          </section>
          <section className="panel overflow-hidden" aria-label="Bảng dữ liệu">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
              <div>
                <div role="group" aria-label="Loại bảng" className="flex flex-wrap gap-1">
                  {(['chart','source'] as const).map(mode=><button type="button" key={mode} className={tableMode===mode?'btn-primary':'btn-ghost'} aria-pressed={tableMode===mode} onClick={()=>{setTableMode(mode);setPage(0);setQuery('');setShowTable(true)}}>
                    {mode==='chart'?(id==='box'?'Thống kê Box Plot':'Giá trị biểu đồ'):activeFilters.length?'Dữ liệu nguồn đã lọc':'Dữ liệu nguồn'}
                  </button>)}
                </div>
                <p className="mt-1 text-xs text-mute">{displayedRows.length.toLocaleString('vi-VN')} / {table.rows.length.toLocaleString('vi-VN')} dòng</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {showTable&&<input type="search" aria-label="Tìm trong bảng" placeholder="Tìm trong bảng" className="input w-auto" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} />}
                <button type="button" className="btn-ghost" aria-expanded={showTable} onClick={()=>setShowTable(v=>!v)}>{showTable?'Ẩn bảng':'Hiện bảng'}</button>
              </div>
            </div>
            {showTable&&<><div className="max-h-[450px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-ink-800"><tr><th className="border-b border-line px-4 py-2">#</th>{table.headers.map((h,i)=><th key={i} className="whitespace-nowrap border-b border-line px-4 py-2">{h||'(Không tên)'}</th>)}</tr></thead>
                <tbody>{displayedRows.slice(currentPage*pageSize,(currentPage+1)*pageSize).map((r,i)=><tr key={i} className="odd:bg-ink-900/50">
                  <td className="px-4 py-2 text-mute">{currentPage*pageSize+i+1}</td>
                  {table.headers.map((_,j)=><td key={j} className="max-w-72 truncate whitespace-nowrap px-4 py-2 text-fg" title={r[j]}>{r[j]??''}</td>)}
                </tr>)}</tbody>
              </table>
            </div>
            {!displayedRows.length&&<p className="px-4 py-3 text-sm text-mute">Không tìm thấy dòng phù hợp.</p>}
            {tableMode==='chart'&&id==='box'&&<p className="px-4 py-2 text-xs text-mute">StdDev mẫu dùng mẫu số n − 1. Ô trống hoặc không phải số được bỏ qua. Min và Max tính trên toàn bộ giá trị hợp lệ, kể cả ngoại lệ.</p>}
            <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-2">
              <button type="button" className="btn-ghost" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Trước</button>
              <span className="text-xs text-mute">Trang {currentPage+1} / {pageCount}</span>
              <button type="button" className="btn-ghost" disabled={currentPage+1>=pageCount} onClick={()=>setPage(currentPage+1)}>Sau</button>
            </div></>}
          </section>
          <details className="panel">
            <summary className="cursor-pointer px-4 py-3 font-semibold">Danh mục {count} biểu đồ</summary>
            <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 2xl:grid-cols-3">
              {catalog.map(({group,charts})=><div key={group}>
                <h2 className="mb-2 text-sm font-semibold">{group}</h2>
                <div className="flex flex-wrap gap-1.5">
                  {charts.map(([key,name])=><button type="button" key={key} aria-pressed={key===id} onClick={()=>selectChart(key)} className={`chip hover:text-fg ${key===id?'!border-uv !text-fg':''}`}>{name}</button>)}
                </div>
              </div>)}
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}
