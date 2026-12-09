import type { Edge, Node } from '@xyflow/react'

export const shapes = [
  ['start','Bắt đầu / Kết thúc'],['process','Bước xử lý'],['decision','Điều kiện'],
  ['data','Đầu vào / Đầu ra'],['database','Cơ sở dữ liệu'],['document','Tài liệu'],
  ['subprocess','Quy trình con'],['manual','Thao tác thủ công'],['event','Sự kiện'],['note','Ghi chú'],
  ['hexagon','Chuẩn bị'],['delay','Chờ / Trì hoãn'],['connector','Điểm tiếp nối'],['offpage','Nối sang trang'],['display','Màn hình'],
] as const
export type Shape = typeof shapes[number][0]
export type TextAlign='left'|'center'|'right'
export type TextVertical='top'|'middle'|'bottom'
export type BlockData = {
  label:string;shape:Shape;fill:string;border:string;text:string;fontSize:number
  bold:boolean;italic:boolean;align:TextAlign;vertical:TextVertical;font:'sans'|'mono'|'serif';borderWidth:number;opacity:number
}
export type FlowNode = Node<BlockData,'block'>
export type Port = 'top'|'right'|'bottom'|'left'
export const ports = [['top','Trên'],['right','Phải'],['bottom','Dưới'],['left','Trái']] as const
export type Bend = {x:number;y:number}
export type Anchor = {port:Port;offset:number}
export type BoxBounds = Bend & {width:number;height:number}
export type EdgeKind = 'default'|'straight'|'step'|'smoothstep'
export type LinkData = {
  color:string;width:number;dash:boolean;arrow:boolean
  labelSize:number;labelColor:string;labelBackground:string;labelBox:boolean;labelBold:boolean;animated:boolean
  autoPorts?:boolean;bend?:Bend;renderType?:EdgeKind;sourceOffset?:number;targetOffset?:number
}
export type FlowEdge = Edge<LinkData>
export type Diagram = {name:string;nodes:FlowNode[];edges:FlowEdge[]}
export const linkStyle:LinkData={color:'#a8a2cb',width:2,dash:false,arrow:true,labelSize:12,labelColor:'#f2efff',labelBackground:'#24203c',labelBox:true,labelBold:false,animated:false}
export const blockColors:Record<Shape,string>={
  start:'#225147',process:'#362869',decision:'#674b28',data:'#24496c',database:'#263e6b',
  document:'#503663',subprocess:'#473871',manual:'#65434b',event:'#205262',note:'#504729',
  hexagon:'#3a526e',delay:'#634333',connector:'#2e4d50',offpage:'#4a346f',display:'#305a6b',
}
export const emptyDiagram:Diagram={name:'Lưu đồ mới',nodes:[],edges:[]}
export function node(id:string,shape:Shape,label:string,x:number,y:number):FlowNode {
  return {id,type:'block',position:{x,y}, data:{shape,label,fill:blockColors[shape],border:'#9b87d9',text:'#f2efff',fontSize:14,
    bold:false,italic:false,align:'center',vertical:'middle',font:'sans',borderWidth:2,opacity:100},
    width:168,height:76}
}
export function edge(id:string,source:string,target:string,label=''):FlowEdge {
  return {id,source,target,sourceHandle:'bottom',targetHandle:'top',label,type:'smoothstep',data:{...linkStyle,autoPorts:true}}
}
export function automaticPorts(source:FlowNode,target:FlowNode):{sourceHandle:Port;targetHandle:Port} {
  const sw=source.width??168, sh=source.height??76, tw=target.width??168, th=target.height??76
  const dx=target.position.x+tw/2-source.position.x-sw/2
  const dy=target.position.y+th/2-source.position.y-sh/2
  if(Math.abs(dx)/(sw+tw)>Math.abs(dy)/(sh+th)) return dx>=0?{sourceHandle:'right',targetHandle:'left'}:{sourceHandle:'left',targetHandle:'right'}
  return dy>=0?{sourceHandle:'bottom',targetHandle:'top'}:{sourceHandle:'top',targetHandle:'bottom'}
}
export function anchorPoint(box:BoxBounds,{port,offset}:Anchor):Bend {
  if(port==='top'||port==='bottom') return {x:box.x+box.width*offset,y:box.y+(port==='bottom'?box.height:0)}
  return {x:box.x+(port==='right'?box.width:0),y:box.y+box.height*offset}
}
export function nearestAnchor(box:BoxBounds,point:Bend):Anchor {
  const fraction=(value:number)=>Math.round(Math.max(0,Math.min(1,value))*100)/100
  const candidates=ports.map(([port])=>{
    const horizontal=port==='top'||port==='bottom'
    const anchor={port,offset:fraction(horizontal?(point.x-box.x)/box.width:(point.y-box.y)/box.height)}
    const p=anchorPoint(box,anchor)
    return { anchor,distance:(p.x-point.x)**2+(p.y-point.y)**2 }
  })
  return candidates.reduce((best,item)=>item.distance<best.distance?item:best).anchor
}
export function orthogonalPath(from:Bend,to:Bend,source:Port,target:Port,bend:Bend) {
  const out=(point:Bend,port:Port):Bend=>({
    x:point.x+(port==='right'?18:port==='left'?-18:0),
    y:point.y+(port==='bottom'?18:port==='top'?-18:0),
  })
  const a=out(from,source),b=out(to,target)
  if((source==='left'||source==='right')&&(target==='left'||target==='right')) {
    return `M ${from.x} ${from.y} H ${a.x} V ${bend.y} H ${bend.x} V ${b.y} H ${b.x} H ${to.x}`
  }
  if((source==='top'||source==='bottom')&&(target==='top'||target==='bottom')) {
    return `M ${from.x} ${from.y} V ${a.y} H ${bend.x} V ${bend.y} H ${b.x} V ${b.y} V ${to.y}`
  }
  if(source==='left'||source==='right') return `M ${from.x} ${from.y} H ${a.x} V ${bend.y} H ${bend.x} V ${b.y} H ${b.x} V ${to.y}`
  return `M ${from.x} ${from.y} V ${a.y} H ${bend.x} V ${bend.y} H ${b.x} V ${b.y} H ${to.x}`
}
const templatesData = [
  {name:'Pipeline ETL',steps:[['start','Lịch chạy ETL'],['database','Nguồn dữ liệu'],['process','Chuẩn hóa và làm sạch'],['decision','Đạt kiểm tra chất lượng?'],['database','Nạp kho dữ liệu'],['document','Ghi lỗi và cảnh báo']]},
  {name:'Phân tích KPI',steps:[['start','Nhận câu hỏi nghiệp vụ'],['data','Lấy dữ liệu nguồn'],['process','Tính chỉ số'],['decision','Kết quả khớp đối soát?'],['document','Xuất báo cáo'],['process','Rà soát công thức']]},
  {name:'Kiểm tra chất lượng',steps:[['start','Nhận mẫu'],['manual','Đo và ghi nhận'],['process','So với tiêu chuẩn'],['decision','Mẫu đạt?'],['document','Ghi kết quả đạt'],['event','Cách ly và báo lỗi']]},
  {name:'Xử lý sự cố dữ liệu',steps:[['event','Nhận cảnh báo'],['database','Đọc log và phân vùng'],['process','Khoanh vùng sự cố'],['decision','Có thể chạy lại?'],['subprocess','Chạy lại và đối soát'],['note','Chuyển người phụ trách']]},
] as const
export const templates=templatesData.map(({name,steps}):Diagram=>{
  const nodes=steps.map(([shape,label],i)=>node('n'+i,shape,label,i===5?420:130,i===5?485:30+i*114))
  const edges=[edge('e0','n0','n1'),edge('e1','n1','n2'),edge('e2','n2','n3'),edge('e3','n3','n4','Có'),
    {...edge('e4','n3','n5','Không'),sourceHandle:'right',targetHandle:'top',data:{...linkStyle,autoPorts:false}}]
  return {name,nodes,edges}
})

const color=(value:unknown,fallback:string)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
function bounded(value:unknown,fallback:number,min:number,max:number){
  return typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback
}
export function parseDiagram(raw:string):Diagram {
  const value:unknown=JSON.parse(raw)
  if(!isObject(value)||!Array.isArray(value.nodes)||!Array.isArray(value.edges)||value.nodes.length>250||value.edges.length>500) throw Error('File lưu đồ chưa hợp lệ hoặc vượt giới hạn 250 khối / 500 đường.')
  const ids=new Set<string>()
  const nodes=value.nodes.map((x):FlowNode=>{
    if(!isObject(x)||typeof x.id!=='string'||!x.id||x.id.length>100||ids.has(x.id)||!isObject(x.position)||!isObject(x.data)) throw Error('File có khối sai cấu trúc hoặc trùng mã.')
    ids.add(x.id)
    const data=x.data
    const shape=shapes.find(([kind])=>kind===data.shape)?.[0]??'process'
    const n=node(x.id,shape,typeof x.data.label==='string'?x.data.label.slice(0,160):'Khối mới',
      bounded(x.position.x,0,-100000,100000),bounded(x.position.y,0,-100000,100000))
    const style=isObject(x.style)?x.style:{}
    const width=bounded(style.width??x.width,168,90,600),height=bounded(style.height??x.height,76,48,400)
    return {...n,width,height,zIndex:Math.round(bounded(x.zIndex,0,0,1000)),data:{...n.data,
      fill:color(data.fill,n.data.fill),border:color(data.border,n.data.border),text:color(data.text,n.data.text),
      fontSize:bounded(data.fontSize,14,6,72),bold:data.bold===true,italic:data.italic===true,
      align:data.align==='left'||data.align==='right'?data.align:'center',
      vertical:data.vertical==='top'||data.vertical==='bottom'?data.vertical:'middle',
      font:data.font==='mono'||data.font==='serif'?data.font:'sans',
      borderWidth:bounded(data.borderWidth,2,0,12),opacity:bounded(data.opacity,100,10,100),
    }}
  })
  const edgeIds=new Set<string>()
  const edges=value.edges.map((x):FlowEdge=>{
    if(!isObject(x)||typeof x.id!=='string'||!x.id||x.id.length>100||edgeIds.has(x.id)||typeof x.source!=='string'||typeof x.target!=='string'||!ids.has(x.source)||!ids.has(x.target)) throw Error('File có đường nối trùng mã hoặc trỏ đến khối không tồn tại.')
    edgeIds.add(x.id)
    const d=isObject(x.data)?x.data:{}
    const bend=isObject(d.bend)&&typeof d.bend.x==='number'&&typeof d.bend.y==='number'&&Number.isFinite(d.bend.x)&&Number.isFinite(d.bend.y)
      ? {x:bounded(d.bend.x,0,-100000,100000),y:bounded(d.bend.y,0,-100000,100000)}:undefined
    return {...edge(x.id,x.source,x.target,typeof x.label==='string'?x.label.slice(0,100):''),
      sourceHandle:ports.find(([port])=>port===x.sourceHandle)?.[0]??'bottom',
      targetHandle:ports.find(([port])=>port===x.targetHandle)?.[0]??'top',
      type:typeof x.type==='string'&&['default','straight','step','smoothstep'].includes(x.type)?x.type:'smoothstep',
      data:{color:color(d.color,linkStyle.color),width:bounded(d.width,2,1,8),dash:d.dash===true,arrow:d.arrow!==false,
        labelSize:bounded(d.labelSize,12,6,48),labelColor:color(d.labelColor,linkStyle.labelColor),
        labelBackground:color(d.labelBackground,linkStyle.labelBackground),labelBox:d.labelBox!==false,labelBold:d.labelBold===true,
        animated:d.animated===true,autoPorts:d.autoPorts!==false,bend,
        sourceOffset:typeof d.sourceOffset==='number'?bounded(d.sourceOffset,.5,0,1):undefined,
        targetOffset:typeof d.targetOffset==='number'?bounded(d.targetOffset,.5,0,1):undefined}}
  })
  return {name:typeof value.name==='string'?value.name.slice(0,80):emptyDiagram.name,nodes,edges}
}
export function arrange(diagram:Diagram,horizontal:boolean):FlowNode[] {
  const depth=new Map(diagram.nodes.map(n=>[n.id,0])), waiting=new Map(diagram.nodes.map(n=>[n.id,0]))
  const outgoing=new Map<string,string[]>()
  for(const e of diagram.edges) {
    waiting.set(e.target,(waiting.get(e.target)??0)+1)
    outgoing.set(e.source,[...(outgoing.get(e.source)??[]),e.target])
  }
  const queue=diagram.nodes.filter(n=>waiting.get(n.id)===0).map(n=>n.id)
  for(const id of queue) for(const target of outgoing.get(id)??[]) {
    depth.set(target,Math.max(depth.get(target)??0,(depth.get(id)??0)+1))
    const left=(waiting.get(target)??1)-1
    waiting.set(target,left)
    if(left===0) queue.push(target)
  }
  const max=Math.max(0,...depth.values())
  const layers=new Map<number,FlowNode[]>()
  for(const n of diagram.nodes) {
    const level=waiting.get(n.id)?max+1:depth.get(n.id)??0
    layers.set(level,[...(layers.get(level)??[]),n])
  }
  let main=32
  const result:FlowNode[]=[]
  for(const [,nodes] of [...layers].sort(([a],[b])=>a-b)) {
    let cross=32
    for(const n of nodes) {
      result.push({...n,position:horizontal?{x:main,y:cross}:{x:cross,y:main}})
      cross+=(horizontal?n.height??76:n.width??168)+55
    }
    main+=Math.max(...nodes.map(n=>horizontal?n.width??168:n.height??76))+75
  }
  return result
}
