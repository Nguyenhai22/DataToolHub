import { useEffect, useRef, useState } from 'react'
import { createContext, useCallback, useContext, useMemo, type CSSProperties } from 'react'
import { Background, BackgroundVariant, ConnectionMode, Controls, Handle, MarkerType, MiniMap, NodeChangeset, NodeResizeControl, NodeToolbar, Position, ReactFlow,
  getNodesBounds, getViewportForBounds, type Connection, type NodeProps, type ReactFlowInstance } from '@xyflow/react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Download, FolderOpen, Link2, Maximize, Maximize2, Minimize2, Minus, Plus, Redo2, Trash2, Undo2, Workflow } from 'lucide-react'
import { toPng } from 'html-to-image'
import { arrange, automaticPorts, blockColors, edge, emptyDiagram, linkStyle, node, parseDiagram, ports, shapes, templates,
  type BlockData, type Diagram, type EdgeKind, type FlowEdge, type FlowNode, type LinkData, type Shape } from './flowModel'
import FlowAdjustableEdge, { BendEditor, type Change } from './FlowAdjustableEdge'
import '@xyflow/react/dist/style.css'
import './flowStudio.css'

const storageKey='datatoolhub-flow-v1'
const start=()=>{
  try { const saved=localStorage.getItem(storageKey);if(saved) return parseDiagram(saved) } catch {}
  return emptyDiagram
}
const newId=()=>crypto.randomUUID()
const stem=(name:string)=>name.trim().replace(/[<>:"/\\|?*]/g,'-')||'luu-do'

const ResizeHistory=createContext<{start:()=>void;end:(id:string,width:number,height:number)=>void}|null>(null)
const quickColors=['#362869','#24496c','#225147','#674b28','#65434b','#503663']
const fonts={sans:'system-ui, sans-serif',mono:'ui-monospace, monospace',serif:'Georgia, serif'}
function NumberControl({label,value,min,max,onChange}:{label:string;value:number;min:number;max:number;onChange:(v:number)=>void}) {
  return <label className="min-w-0 text-xs">{label}
    <input className="input mt-1" type="number" min={min} max={max} step={1} key={value} defaultValue={value}
      onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
      onBlur={e=>{
        const raw=e.target.value
        const next=raw===''||!Number.isFinite(Number(raw))?value:Math.max(min,Math.min(max,Math.round(Number(raw))))
        e.target.value=String(next)
        if(next!==value)onChange(next)
      }} />
  </label>
}
function Block({id,data,selected}:NodeProps<FlowNode>) {
  const resizing=useContext(ResizeHistory)
  const beginResize=useCallback(()=>resizing?.start(),[resizing])
  const finishResize=useCallback((_:unknown,size:{width:number;height:number})=>resizing?.end(id,size.width,size.height),[id,resizing])
  return <div className={'flow-block'+(selected?' flow-selected':'')}>
    {selected&&(['top-left','bottom-right'] as const).map(position=><NodeResizeControl key={position} position={position}
      minWidth={90} minHeight={48} maxWidth={600} maxHeight={400} color="#b493ff"
      onResizeStart={beginResize} onResizeEnd={finishResize} />)}
    <div className={'flow-shape flow-'+data.shape} style={{background:data.border,opacity:data.opacity/100,'--flow-border':data.borderWidth+'px'} as CSSProperties}>
      <div className={'flow-shape flow-inner flow-'+data.shape} style={{background:data.fill}} />
      <span className="flow-label" style={{color:data.text,fontSize:data.fontSize,fontFamily:fonts[data.font],fontWeight:data.bold?700:400,
        fontStyle:data.italic?'italic':'normal',textAlign:data.align,justifyContent:'stretch',
        alignContent:data.vertical==='top'?'start':data.vertical==='bottom'?'end':'center'}}>{data.label}</span>
    </div>
    <Handle id="top" type="target" position={Position.Top} />
    <Handle id="left" type="target" position={Position.Left} />
    <Handle id="right" type="source" position={Position.Right} />
    <Handle id="bottom" type="source" position={Position.Bottom} />
  </div>
}

const nodeTypes={block:Block}
const editableEdges={adjustable:FlowAdjustableEdge}
const colors=[['fill','Nền'],['border','Viền'],['text','Chữ']] as const
const edgeTypes=[['smoothstep','Gấp khúc bo góc'],['default','Cong'],['straight','Thẳng'],['step','Gấp khúc']] as const
type Selection={kind:'node'|'edge';id:string}

export default function FlowStudio() {
  const [diagram,setDiagram]=useState(start)
  const [selection,setSelection]=useState<Selection>()
  const [past,setPast]=useState<Diagram[]>([])
  const [future,setFuture]=useState<Diagram[]>([])
  const [snap,setSnap]=useState(true)
  const [showMap,setShowMap]=useState(true)
  const [notice,setNotice]=useState('')
  const [exporting,setExporting]=useState(false)
  const [uploading,setUploading]=useState(false)
  const [template,setTemplate]=useState('')
  const [destination,setDestination]=useState('')
  const [zoom,setZoom]=useState(100)
  const [fullscreen,setFullscreen]=useState(false)
  const [connecting,setConnecting]=useState(false)
  const [connectionSource,setConnectionSource]=useState<string>()
  const pointerSource=useRef<{id:string;x:number;y:number}>()
  const connectionPreview=useRef<SVGLineElement>(null)
  const recentConnection=useRef(0)
  const instance=useRef<ReactFlowInstance<FlowNode,FlowEdge>>()
  const surface=useRef<HTMLDivElement>(null)
  const fullscreenButton=useRef<HTMLButtonElement>(null)
  const file=useRef<HTMLInputElement>(null)
  const drag=useRef<Diagram>()
  const resize=useRef<Diagram>()
  const latestDiagram=useRef(diagram)
  useEffect(()=>{latestDiagram.current=diagram},[diagram])
  const editLabel=useRef<HTMLTextAreaElement>(null)
  const selectedNode=selection?.kind==='node'?diagram.nodes.find(n=>n.id===selection.id):undefined
  const selectedEdge=selection?.kind==='edge'?diagram.edges.find(e=>e.id===selection.id):undefined
  const nodeById=new Map(diagram.nodes.map(n=>[n.id,n]))
  function resolvedPorts(line:FlowEdge) {
    const source=nodeById.get(line.source), target=nodeById.get(line.target)
    return line.data?.autoPorts!==false&&source&&target?automaticPorts(source,target):
      {sourceHandle:line.sourceHandle??'bottom',targetHandle:line.targetHandle??'top'}
  }
  const selectedPorts=selectedEdge?resolvedPorts(selectedEdge):undefined

  useEffect(()=>{
    const timeout=setTimeout(()=>{
      try { localStorage.setItem(storageKey,JSON.stringify(diagram)) }
      catch { setNotice('Không thể tự lưu. Hãy xuất JSON để giữ sơ đồ.') }
    },200)
    return ()=>clearTimeout(timeout)
  },[diagram])

  useEffect(()=>{
    if(!fullscreen)return
    const overflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    fullscreenButton.current?.focus({preventScroll:true})
    return ()=>{
      document.body.style.overflow=overflow
      fullscreenButton.current?.focus({preventScroll:true})
    }
  },[fullscreen])

  function commit(next:Diagram) {
    setPast(old=>[...old.slice(-39),diagram]);setFuture([]);setDiagram(next)
  }
  function undo() {
    const previous=past.at(-1)
    if(!previous)return
    setFuture(old=>[diagram,...old]);setPast(old=>old.slice(0,-1));setDiagram(previous);setSelection(undefined)
  }
  function redo() {
    if(!future.length)return
    setPast(old=>[...old,diagram]);setFuture(old=>old.slice(1));setDiagram(future[0]);setSelection(undefined)
  }
  function fit() { requestAnimationFrame(()=>{void instance.current?.fitView({padding:.2,duration:180})}) }
  function zoomTo(value:number) {void instance.current?.zoomTo(Math.max(.1,Math.min(3,value)),{duration:120})}
  function add(shape:Shape) {
    if(diagram.nodes.length>=250){setNotice('Đã đạt giới hạn 250 khối.');return}
    const rect=surface.current?.getBoundingClientRect()
    const world=rect&&instance.current?.screenToFlowPosition({x:rect.left+rect.width/2-84,y:rect.top+rect.height/2-38})
    const offset=(diagram.nodes.length%4)*18
    const created=node(newId(),shape,shapes.find(([id])=>id===shape)![1],(world?.x??20)+offset,(world?.y??20)+offset)
    created.zIndex=Math.max(0,...diagram.nodes.map(n=>n.zIndex??0))+1
    commit({...diagram,nodes:[...diagram.nodes,created]})
    setSelection({kind:'node',id:created.id});setNotice('')
  }
  function connect(connection:Connection,autoPorts=false) {
    if(diagram.edges.length>=500){setNotice('Đã đạt giới hạn 500 đường nối.');return}
    if(connection.source===connection.target) return
    const existing=diagram.edges.find(e=>e.source===connection.source&&e.target===connection.target&&
      (autoPorts?e.data?.autoPorts!==false:e.data?.autoPorts===false&&e.sourceHandle===connection.sourceHandle&&e.targetHandle===connection.targetHandle))
    if(existing) return existing.id
    const line:FlowEdge={...edge(newId(),connection.source,connection.target),...connection,data:{...linkStyle,autoPorts}}
    commit({...diagram,edges:[...diagram.edges,line]})
    return line.id
  }
  function finishConnection(source:string,target:string) {
    const a=nodeById.get(source), b=nodeById.get(target)
    if(!a||!b||source===target)return
    const linked=connect({source,target,...automaticPorts(a,b)},true)
    if(linked) {
      recentConnection.current=performance.now()
      setConnecting(false);setConnectionSource(undefined);setSelection({kind:'edge',id:linked})
    }
  }
  function saveBend(id:string,change:Change) {
    commit({...diagram,edges:diagram.edges.map(line=>{
      if(line.id!==id)return line
      const data={...linkStyle,...line.data}
      if(change.kind==='bend') return {...line,data:{...data,bend:change.point}}
      const handles=resolvedPorts(line)
      const handle=change.kind==='source'?'sourceHandle':'targetHandle'
      const offset=change.kind==='source'?'sourceOffset':'targetOffset'
      return {...line,...handles,[handle]:change.anchor.port,data:{...data,autoPorts:false,[offset]:change.anchor.offset}}
    })})
  }
  function changeNodes(changes:NodeChangeset<FlowNode>) {
    const positions=[...changes.getByType('position'),...changes.getByType('dimensions')]
    if(positions.length) setDiagram(current=>({...current,nodes:new NodeChangeset<FlowNode>(positions).applyTo(current.nodes)}))
  }
  function updateNode(update:(n:FlowNode)=>FlowNode) {
    if(selectedNode) commit({...diagram,nodes:diagram.nodes.map(n=>n.id===selectedNode.id?update(n):n)})
  }
  function updateEdge(update:(e:FlowEdge)=>FlowEdge) {
    if(selectedEdge) commit({...diagram,edges:diagram.edges.map(e=>e.id===selectedEdge.id?update(e):e)})
  }
  const blockStyle=(values:Partial<BlockData>)=>updateNode(n=>({...n,data:{...n.data,...values}}))
  const connectionStyle=(values:Partial<LinkData>)=>updateEdge(e=>({...e,data:{...linkStyle,...e.data,...values}}))
  function remove() {
    if(selectedNode) commit({...diagram,nodes:diagram.nodes.filter(n=>n.id!==selectedNode.id),edges:diagram.edges.filter(e=>e.source!==selectedNode.id&&e.target!==selectedNode.id)})
    else if(selectedEdge) commit({...diagram,edges:diagram.edges.filter(e=>e.id!==selectedEdge.id)})
    setSelection(undefined)
  }
  function duplicate() {
    if(!selectedNode||diagram.nodes.length>=250)return
    const clone={...selectedNode,id:newId(),position:{x:selectedNode.position.x+30,y:selectedNode.position.y+30},zIndex:Math.max(0,...diagram.nodes.map(n=>n.zIndex??0))+1}
    commit({...diagram,nodes:[...diagram.nodes,clone]});setSelection({kind:'node',id:clone.id})
  }
  function layer(front:boolean) {
    if(!selectedNode||diagram.nodes.length<2)return
    const ordered=diagram.nodes.filter(n=>n.id!==selectedNode.id).sort((a,b)=>(a.zIndex??0)-(b.zIndex??0))
    if(front) ordered.push(selectedNode)
    else ordered.unshift(selectedNode)
    const levels=new Map(ordered.map((n,index)=>[n.id,index]))
    commit({...diagram,nodes:diagram.nodes.map(n=>({...n,zIndex:levels.get(n.id)}))})
  }
  function nudge(x:number,y:number) {
    const step=snap?16:8
    updateNode(n=>({...n,position:{x:n.position.x+x*step,y:n.position.y+y*step}}))
  }
  const resizeHistory=useMemo(()=>({
    start:()=>{resize.current=latestDiagram.current},
    end:(id:string,width:number,height:number)=>{
      const before=resize.current
      resize.current=undefined
      const original=before?.nodes.find(n=>n.id===id)
      if(before&&original&&(original.width!==width||original.height!==height)){
        setDiagram(current=>({...current,nodes:current.nodes.map(n=>n.id===id?{...n,width,height}:n)}))
        setPast(old=>[...old.slice(-39),before]);setFuture([])
      }
    },
  }),[])
  useEffect(()=>{
    const shortcuts=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){
        if(connecting){setConnecting(false);setConnectionSource(undefined);pointerSource.current=undefined}
        else if(fullscreen)setFullscreen(false)
        return
      }
      const target=event.target as HTMLElement
      if(target.matches('input,textarea,select,button,[contenteditable]'))return
      if(event.key==='Delete'&&selection){event.preventDefault();remove()}
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.shiftKey?redo():undo()}
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y'){event.preventDefault();redo()}
    }
    window.addEventListener('keydown',shortcuts)
    return ()=>window.removeEventListener('keydown',shortcuts)
  })
  function layout(horizontal:boolean){
    const nodes=arrange(diagram,horizontal)
    commit({...diagram,nodes});fit()
  }
  function loadTemplate(){
    const item=templates[Number(template)]
    if(!item||template==='')return
    commit(item);setSelection(undefined);setNotice('Đã nạp mẫu. Có thể dùng Hoàn tác để quay lại.');fit()
  }
  function download(url:string,name:string) {
    const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click()
  }
  function saveJson(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(diagram,null,2)],{type:'application/json'}))
    download(url,stem(diagram.name)+'.json');setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  async function importJson(value:File){
    setUploading(true)
    try{
      if(value.size>1_000_000)throw Error('File JSON vượt quá 1 MB.')
      const imported=parseDiagram(await value.text())
      commit(imported);setSelection(undefined);setNotice('Đã mở file lưu đồ.');fit()
    }catch(e){setNotice((e as Error).message)}
    finally{setUploading(false)}
  }
  async function savePng(){
    const viewport=surface.current?.querySelector<HTMLElement>('.react-flow__viewport')
    if(!viewport||!diagram.nodes.length)return
    setExporting(true);setNotice('')
    try{
      const bounds=getNodesBounds(instance.current?.getNodes()??diagram.nodes)
      const scale=Math.min(1,3200/Math.max(bounds.width+100,bounds.height+100))
      const width=Math.ceil((bounds.width+100)*scale),height=Math.ceil((bounds.height+100)*scale)
      const position=getViewportForBounds(bounds,width,height,scale,scale,.1)
      download(await toPng(viewport,{width,height,pixelRatio:1,backgroundColor:'#100e26',
        filter:el=>!(el instanceof Element)||!el.matches('.react-flow__handle,.react-flow__resize-control,.flow-bend'),
        style:{width:width+'px',height:height+'px',transform:'translate('+position.x+'px,'+position.y+'px) scale('+position.zoom+')'}}),stem(diagram.name)+'.png')
    }catch{setNotice('Không thể xuất PNG. Bạn có thể lưu sơ đồ bằng JSON.')}
    finally{setExporting(false)}
  }

  return <div className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="flex items-center gap-3 font-display text-3xl font-extrabold"><Workflow className="text-uv-soft"/>Vẽ quy trình lưu đồ</h1>
        <p className="mt-1 text-sm text-mute">Lăn chuột để thu phóng, kéo nền để di chuyển và kéo góc của khối để đổi cỡ.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={()=>{
          commit(emptyDiagram);setSelection(undefined);setNotice('Đã tạo lưu đồ mới. Có thể dùng Hoàn tác để quay lại.')
        }}><Plus size={16}/> Lưu đồ mới</button>
        <input ref={file} type="file" className="hidden" accept=".json,application/json" onChange={e=>{const value=e.target.files?.[0];e.target.value='';if(value)void importJson(value)}} />
        <button type="button" className="btn-ghost" disabled={uploading} onClick={()=>file.current?.click()}><FolderOpen size={16}/> Mở JSON</button>
        <button type="button" className="btn-ghost" onClick={saveJson}><Download size={16}/> JSON</button>
        <button type="button" className="btn-primary" disabled={exporting||!diagram.nodes.length} onClick={()=>void savePng()}><Download size={16}/> {exporting?'Đang xuất…':'PNG'}</button>
      </div>
    </header>
    <div className="grid items-stretch gap-3 sm:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[215px_minmax(0,1fr)_245px]">
      <aside className="panel space-y-4 p-3" aria-label="Thư viện khối">
        <label className="block text-sm">Mẫu quy trình
          <select className="input mt-1" value={template} onChange={e=>setTemplate(e.target.value)}>
            <option value="">Chọn mẫu</option>{templates.map((item,i)=><option key={item.name} value={i}>{item.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn-ghost w-full" disabled={template===''} onClick={loadTemplate}>Dùng mẫu</button>
        <div className="space-y-2 border-t border-line pt-3">
          <h2 className="text-sm font-semibold">Thêm khối</h2>
          <div className="grid grid-cols-2 gap-1.5 xl:grid-cols-1">
            {shapes.map(([kind,label])=><button key={kind} type="button" className="btn-ghost w-full justify-start text-left" onClick={()=>add(kind)}>
              <span aria-hidden="true" className={'flow-shape flow-'+kind+' h-4 w-5 shrink-0'} style={{background:blockColors[kind]}}/><span className="flex-1 text-xs">{label}</span><Plus size={13}/>
            </button>)}
          </div>
        </div>
      </aside>
      <section className={fullscreen?'fixed inset-0 z-[100] flex h-[100dvh] w-screen flex-col overflow-hidden bg-ink-950':'panel min-w-0 overflow-hidden'}
        aria-label={fullscreen?'Lưu đồ toàn màn hình':'Vùng vẽ lưu đồ'} role={fullscreen?'dialog':undefined} aria-modal={fullscreen||undefined}>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line p-2">
          <button type="button" className="btn-ghost !p-2" aria-label="Hoàn tác" title="Hoàn tác" disabled={!past.length} onClick={undo}><Undo2 size={16}/></button>
          <button type="button" className="btn-ghost !p-2" aria-label="Làm lại" title="Làm lại" disabled={!future.length} onClick={redo}><Redo2 size={16}/></button>
          <button type="button" className="btn-ghost !p-2" aria-label="Vừa khung" title="Vừa khung" onClick={fit}><Maximize size={16}/></button>
          <button type="button" className="btn-ghost !p-2" aria-label="Thu nhỏ" onClick={()=>zoomTo(zoom/125)}><Minus size={15}/></button>
          <button type="button" className="btn-ghost !px-2" title="Về 100%" onClick={()=>zoomTo(1)}>{zoom}%</button>
          <button type="button" className="btn-ghost !p-2" aria-label="Phóng to" onClick={()=>zoomTo(zoom/80)}><Plus size={15}/></button>
          <button type="button" className="btn-ghost !px-2" disabled={!diagram.nodes.length} onClick={()=>layout(false)}>Xếp dọc</button>
          <button type="button" className="btn-ghost !px-2" disabled={!diagram.nodes.length} onClick={()=>layout(true)}>Xếp ngang</button>
          <button type="button" className={connecting?'btn-primary':'btn-ghost'} aria-pressed={connecting} disabled={diagram.nodes.length<2} onClick={()=>{
            setConnecting(!connecting);setConnectionSource(undefined);setSelection(undefined);pointerSource.current=undefined
          }}><Link2 size={16}/> Nối A → B</button>
          {fullscreen&&<>
            <select className="input w-auto" aria-label="Thêm khối" value="" onChange={event=>{if(event.target.value)add(event.target.value as Shape)}}>
              <option value="">Thêm khối…</option>{shapes.map(([id,name])=><option key={id} value={id}>{name}</option>)}
            </select>
            <button type="button" className="btn-ghost" disabled={exporting||!diagram.nodes.length} onClick={()=>void savePng()}><Download size={16}/> PNG</button>
          </>}
          <span className="ml-auto text-xs text-mute">{diagram.nodes.length} khối · {diagram.edges.length} đường</span>
          <button ref={fullscreenButton} type="button" className={fullscreen?'btn-ghost':'btn-primary'} onClick={()=>setFullscreen(value=>!value)}
            title={fullscreen?'Thoát toàn màn hình (Esc)':'Mở lưu đồ toàn màn hình'}>
            {fullscreen?<Minimize2 size={16}/>:<Maximize2 size={16}/>} {fullscreen?'Thoát toàn màn hình':'Toàn màn hình'}
          </button>
        </div>
        {notice&&<p className="border-b border-line px-3 py-2 text-xs text-warn" role="status">{notice}</p>}
        {connecting&&<p role="status" className="border-b border-line px-3 py-2 text-xs text-uv-soft">
          {connectionSource?`Đã chọn ${nodeById.get(connectionSource)?.data.label||'khối A'}. Bấm khối B để nối.`:'Bấm khối A rồi bấm khối B, hoặc kéo từ thân khối A sang khối B.'}
        </p>}
        <div ref={surface} className={`flow-surface relative ${fullscreen?'min-h-0 flex-1':'h-[62vh] min-h-[430px] xl:h-[72vh]'} ${connecting?'flow-connect-mode':''}`}
          style={{'--flow-inverse-zoom':100/Math.max(zoom,10)} as CSSProperties}
          onPointerDownCapture={event=>{
            if(!connecting||event.button!==0)return
            const id=(event.target as Element).closest('.react-flow__node')?.getAttribute('data-id')
            const bounds=event.currentTarget.getBoundingClientRect()
            pointerSource.current=id?{id,x:event.clientX-bounds.left,y:event.clientY-bounds.top}:undefined
            if(id) {
              event.preventDefault()
              event.stopPropagation()
              event.currentTarget.setPointerCapture(event.pointerId)
            }
          }}
          onPointerMoveCapture={event=>{
            const origin=pointerSource.current,line=connectionPreview.current
            if(!connecting||!origin||!line)return
            const bounds=event.currentTarget.getBoundingClientRect()
            const x=event.clientX-bounds.left,y=event.clientY-bounds.top
            if(Math.hypot(x-origin.x,y-origin.y)<3)return
            line.setAttribute('x1',String(origin.x));line.setAttribute('y1',String(origin.y))
            line.setAttribute('x2',String(x));line.setAttribute('y2',String(y))
            line.style.visibility='visible'
          }}
          onPointerUpCapture={event=>{
            if(connectionPreview.current)connectionPreview.current.style.visibility='hidden'
            if(!connecting||!pointerSource.current)return
            event.stopPropagation()
            const from=pointerSource.current.id
            pointerSource.current=undefined
            const to=document.elementFromPoint(event.clientX,event.clientY)?.closest('.react-flow__node')?.getAttribute('data-id')
            if(!to)return
            if(from!==to) finishConnection(from,to)
            else if(connectionSource&&connectionSource!==to) finishConnection(connectionSource,to)
            else setConnectionSource(to)
          }}
          onPointerCancelCapture={()=>{pointerSource.current=undefined;if(connectionPreview.current)connectionPreview.current.style.visibility='hidden'}}
          onPointerLeave={()=>{pointerSource.current=undefined;if(connectionPreview.current)connectionPreview.current.style.visibility='hidden'}}>
          <ResizeHistory.Provider value={resizeHistory}>
          <BendEditor.Provider value={saveBend}>
          <ReactFlow<FlowNode,FlowEdge> nodeTypes={nodeTypes} edgeTypes={editableEdges} connectionMode={ConnectionMode.Loose} className="dark" zIndexMode="manual"
            nodes={diagram.nodes.map(n=>({...n,selected:selectedNode?.id===n.id,className:connectionSource===n.id?'flow-connection-source':undefined}))}
            edges={diagram.edges.map(e=>{
              const data=e.data??linkStyle
              const selected=selectedEdge?.id===e.id
              return {...e,...resolvedPorts(e),type:selected||data.bend||data.sourceOffset!==undefined||data.targetOffset!==undefined?'adjustable':e.type,
                data:{...data,renderType:e.type as EdgeKind},animated:data.animated,selected,style:{stroke:data.color,strokeWidth:data.width,strokeDasharray:data.dash?'7 5':undefined},
                markerEnd:data.arrow?{type:MarkerType.ArrowClosed,color:data.color}:undefined,
                labelStyle:{fill:data.labelColor,fontSize:data.labelSize,fontWeight:data.labelBold?700:400},
                labelShowBg:data.labelBox,labelBgStyle:{fill:data.labelBackground},labelBgPadding:[5,3],labelBgBorderRadius:4}
            })}
            onInit={value=>{instance.current=value}} onNodesChange={changeNodes} onConnect={value=>{connect(value)}}
            onNodeDragStart={()=>{drag.current=diagram}} onNodeDragStop={(_,moved)=>{
              const previous=drag.current;drag.current=undefined
              const start=previous?.nodes.find(n=>n.id===moved.id)
              if(previous&&start&&(start.position.x!==moved.position.x||start.position.y!==moved.position.y)){
                setPast(old=>[...old.slice(-39),previous]);setFuture([])
              }
            }}
            onNodeClick={(_,n)=>{if(!connecting&&performance.now()-recentConnection.current>250)setSelection({kind:'node',id:n.id})}}
            onEdgeClick={(_,e)=>{if(!connecting)setSelection({kind:'edge',id:e.id})}}
            onNodeDoubleClick={(_,n)=>{setSelection({kind:'node',id:n.id});requestAnimationFrame(()=>editLabel.current?.focus())}}
            onMove={(_,viewport)=>setZoom(Math.round(viewport.zoom*100))}
            onPaneClick={()=>{if(!connecting)setSelection(undefined)}} snapToGrid={snap} snapGrid={[16,16]} fitView minZoom={.1} maxZoom={3}
            zoomOnScroll panOnDrag={!connecting} nodesDraggable={!connecting} nodesConnectable={!connecting}
            deleteKeyCode={null} nodesFocusable edgesFocusable proOptions={{hideAttribution:true}}>
            <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#554a7b" />
            <Controls showInteractive={false}/>
            {showMap&&diagram.nodes.length>0&&<MiniMap pannable zoomable nodeColor={n=>(n.data as FlowNode['data']).fill} />}
            {selectedNode&&<NodeToolbar nodeId={selectedNode.id} position={Position.Top} offset={12} isVisible className="nodrag nopan flex items-center gap-1 rounded-lg border border-line bg-ink-900 p-1.5 shadow-xl">
              {quickColors.map((color,i)=><button key={color} type="button" title={`Màu nhanh ${i+1}`} aria-label={`Màu nhanh ${i+1}`} className="h-6 w-6 rounded border border-white/30" style={{background:color}}
                onClick={()=>updateNode(n=>({...n,data:{...n.data,fill:color}}))} />)}
              <button type="button" className="btn-ghost !p-1" title="Đưa lên trên" aria-label="Đưa lên trên" onClick={()=>layer(true)}><ArrowUp size={14}/></button>
              <button type="button" className="btn-ghost !p-1" title="Đưa xuống dưới" aria-label="Đưa xuống dưới" onClick={()=>layer(false)}><ArrowDown size={14}/></button>
            </NodeToolbar>}
          </ReactFlow>
          </BendEditor.Provider>
          </ResizeHistory.Provider>
          {connecting&&<svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full">
            <line ref={connectionPreview} stroke="#bea2ff" strokeWidth={2} strokeDasharray="5 4" style={{visibility:'hidden'}} />
          </svg>}
          {!diagram.nodes.length&&<p className="pointer-events-none absolute inset-x-4 top-12 text-center text-sm text-mute">Chọn một mẫu hoặc thêm khối để bắt đầu.</p>}
        </div>
      </section>
      <aside className="panel min-w-0 space-y-4 p-3 sm:col-span-2 xl:col-span-1 xl:max-h-[calc(72vh+3rem)] xl:overflow-y-auto" aria-label="Thuộc tính lưu đồ">
        <label className="block text-sm">Tên lưu đồ<input className="input mt-1" value={diagram.name} maxLength={80} onChange={e=>setDiagram({...diagram,name:e.target.value})}/></label>
        <div className="flex flex-wrap gap-3 text-xs">
          <label><input type="checkbox" checked={snap} onChange={e=>setSnap(e.target.checked)}/> Bám lưới</label>
          <label><input type="checkbox" checked={showMap} onChange={e=>setShowMap(e.target.checked)}/> Bản đồ nhỏ</label>
        </div>
        {selectedNode&&<section className="space-y-3 border-t border-line pt-3">
          <h2 className="font-semibold">Chỉnh khối</h2>
          <label className="block text-xs">Nội dung<textarea ref={editLabel} className="input mt-1" rows={3} value={selectedNode.data.label} maxLength={160} onChange={e=>updateNode(n=>({...n,data:{...n.data,label:e.target.value}}))}/></label>
          <label className="block text-xs">Hình khối<select className="input mt-1" value={selectedNode.data.shape} onChange={e=>{
            const shape=e.target.value as Shape;updateNode(n=>({...n,data:{...n.data,shape}}))
          }}>{shapes.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
          <div className="flex flex-wrap gap-3">
            {colors.map(([key,label])=><label key={key} className="grid gap-1 text-xs">{label}<input type="color" value={selectedNode.data[key]} onChange={e=>updateNode(n=>({...n,data:{...n.data,[key]:e.target.value}}))}/></label>)}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([['width','Rộng',90,600],['height','Cao',48,400]] as const).map(([key,label,min,max])=><label key={key} className="text-xs">{label} (px)
              <input className="input mt-1" type="number" min={min} max={max} key={selectedNode.id+'-'+key+'-'+selectedNode[key]} defaultValue={selectedNode[key]} onBlur={e=>{
                const value=Math.round(Math.min(max,Math.max(min,Number(e.target.value)||min)));e.target.value=String(value)
                if(value!==selectedNode[key])updateNode(n=>({...n,[key]:value}))
              }}/></label>)}
            <NumberControl label="Cỡ chữ (px)" value={selectedNode.data.fontSize} min={6} max={72} onChange={fontSize=>blockStyle({fontSize})} />
            <NumberControl label="Độ dày viền (px)" value={selectedNode.data.borderWidth} min={0} max={12} onChange={borderWidth=>blockStyle({borderWidth})} />
          </div>
          <details open className="rounded-lg border border-line p-2">
            <summary className="cursor-pointer text-xs font-semibold">Định dạng chữ và khối</summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-xs">Kiểu chữ
                <select className="input mt-1" value={selectedNode.data.font} onChange={e=>blockStyle({font:e.target.value as BlockData['font']})}>
                  <option value="sans">Không chân</option><option value="serif">Có chân</option><option value="mono">Đơn cách</option>
                </select>
              </label>
              <NumberControl label="Độ đậm khối (%)" value={selectedNode.data.opacity} min={10} max={100} onChange={opacity=>blockStyle({opacity})}/>
              <label className="text-xs">Căn ngang
                <select className="input mt-1" value={selectedNode.data.align} onChange={e=>blockStyle({align:e.target.value as BlockData['align']})}>
                  <option value="left">Trái</option><option value="center">Giữa</option><option value="right">Phải</option>
                </select>
              </label>
              <label className="text-xs">Căn dọc
                <select className="input mt-1" value={selectedNode.data.vertical} onChange={e=>blockStyle({vertical:e.target.value as BlockData['vertical']})}>
                  <option value="top">Trên</option><option value="middle">Giữa</option><option value="bottom">Dưới</option>
                </select>
              </label>
              <label className="text-xs"><input type="checkbox" checked={selectedNode.data.bold} onChange={e=>blockStyle({bold:e.target.checked})}/> In đậm</label>
              <label className="text-xs"><input type="checkbox" checked={selectedNode.data.italic} onChange={e=>blockStyle({italic:e.target.checked})}/> In nghiêng</label>
            </div>
          </details>
          <button type="button" className="btn-ghost" onClick={duplicate}><Copy size={15}/> Nhân bản</button>
          <div className="space-y-2 border-t border-line pt-3">
            <p className="text-xs font-semibold">Di chuyển khối</p>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="btn-ghost !p-2" aria-label="Dịch trái" onClick={()=>nudge(-1,0)}><ArrowLeft size={15}/></button>
              <button type="button" className="btn-ghost !p-2" aria-label="Dịch lên" onClick={()=>nudge(0,-1)}><ArrowUp size={15}/></button>
              <button type="button" className="btn-ghost !p-2" aria-label="Dịch xuống" onClick={()=>nudge(0,1)}><ArrowDown size={15}/></button>
              <button type="button" className="btn-ghost !p-2" aria-label="Dịch phải" onClick={()=>nudge(1,0)}><ArrowRight size={15}/></button>
            </div>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="btn-ghost !px-2" onClick={()=>layer(true)}>Lên trên</button>
              <button type="button" className="btn-ghost !px-2" onClick={()=>layer(false)}>Xuống dưới</button>
            </div>
          </div>
          {diagram.nodes.length>1&&<div className="space-y-2 border-t border-line pt-3">
            <label className="block text-xs">Nối tới khối
              <select className="input mt-1" value={destination===selectedNode.id?'':destination} onChange={e=>setDestination(e.target.value)}>
                <option value="">Chọn khối đích</option>
                {diagram.nodes.filter(n=>n.id!==selectedNode.id).map((n,i)=><option key={n.id} value={n.id}>{i+1}. {n.data.label||'Khối trống'}</option>)}
              </select>
            </label>
            <button type="button" className="btn-ghost" disabled={destination===selectedNode.id||!diagram.nodes.some(n=>n.id===destination)}
              onClick={()=>{finishConnection(selectedNode.id,destination);setDestination('')}}>Tạo đường nối</button>
          </div>}
        </section>}
        {selectedEdge&&<section className="space-y-3 border-t border-line pt-3">
          <h2 className="font-semibold">Chỉnh đường nối</h2>
          <div className="space-y-2 rounded-lg border border-line p-2">
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={selectedEdge.data?.autoPorts!==false} onChange={e=>{
                const autoPorts=e.target.checked
                updateEdge(line=>({...line,...selectedPorts,data:{...linkStyle,...line.data,autoPorts,
                  sourceOffset:autoPorts?undefined:line.data?.sourceOffset,targetOffset:autoPorts?undefined:line.data?.targetOffset}}))
              }}/> Tự chọn cạnh khi di chuyển khối
            </label>
            {selectedEdge.data?.autoPorts===false&&<div className="grid grid-cols-2 gap-2">
              {([['sourceHandle','Cạnh đi'],['targetHandle','Cạnh đến']] as const).map(([key,label])=>
                <label className="text-xs" key={key}>{label}<select className="input mt-1" value={selectedPorts?.[key]} onChange={e=>updateEdge(line=>({...line,[key]:e.target.value}))}>
                  {ports.map(([port,name])=><option key={port} value={port}>{name}</option>)}
                </select></label>)}
              <NumberControl label="Vị trí đầu (%)" value={Math.round((selectedEdge.data?.sourceOffset??.5)*100)} min={0} max={100}
                onChange={value=>connectionStyle({sourceOffset:value/100})}/>
              <NumberControl label="Vị trí cuối (%)" value={Math.round((selectedEdge.data?.targetOffset??.5)*100)} min={0} max={100}
                onChange={value=>connectionStyle({targetOffset:value/100})}/>
            </div>}
            <p className="text-xs text-mute">Kéo hai tay nắm ở đầu đường để đổi điểm bám. Kéo dấu tím ở giữa để đổi điểm gấp.</p>
            {selectedEdge.data?.bend&&<button type="button" className="btn-ghost !py-1" onClick={()=>connectionStyle({bend:undefined})}>Đặt lại đường đi</button>}
          </div>
          <label className="block text-xs">Nhãn đường nối<input className="input mt-1" value={String(selectedEdge.label??'')} maxLength={100} onChange={e=>updateEdge(line=>({...line,label:e.target.value}))}/></label>
          <label className="block text-xs">Dạng đường<select className="input mt-1" value={selectedEdge.type} onChange={e=>updateEdge(line=>({...line,type:e.target.value}))}>
            {edgeTypes.map(([type,label])=><option key={type} value={type}>{label}</option>)}
          </select></label>
          <label className="flex items-center justify-between text-xs">Màu đường<input type="color" value={selectedEdge.data?.color??linkStyle.color} onChange={e=>updateEdge(line=>({...line,data:{...linkStyle,...line.data,color:e.target.value}}))}/></label>
          <div className="flex flex-wrap gap-1.5" aria-label="Màu đường nhanh">
            {['#a8a2cb','#79baff','#53d9ab','#ffbf68','#fa85a7'].map((color,i)=><button type="button" key={color} className="h-6 w-6 rounded border border-white/30"
              aria-label={`Màu đường ${i+1}`} style={{background:color}} onClick={()=>updateEdge(line=>({...line,data:{...linkStyle,...line.data,color}}))} />)}
          </div>
          <label className="block text-xs">Độ dày · {selectedEdge.data?.width??linkStyle.width}px<input className="mt-1 w-full" type="range" min={1} max={8} value={selectedEdge.data?.width??linkStyle.width} onChange={e=>updateEdge(line=>({...line,data:{...linkStyle,...line.data,width:Number(e.target.value)}}))}/></label>
          <div className="flex flex-wrap gap-3 text-xs">
            <label><input type="checkbox" checked={selectedEdge.data?.dash??false} onChange={e=>updateEdge(line=>({...line,data:{...linkStyle,...line.data,dash:e.target.checked}}))}/> Nét đứt</label>
            <label><input type="checkbox" checked={selectedEdge.data?.arrow??true} onChange={e=>updateEdge(line=>({...line,data:{...linkStyle,...line.data,arrow:e.target.checked}}))}/> Mũi tên</label>
            <label><input type="checkbox" checked={selectedEdge.data?.animated??false} onChange={e=>connectionStyle({animated:e.target.checked})}/> Chuyển động</label>
          </div>
          <details open className="rounded-lg border border-line p-2">
            <summary className="cursor-pointer text-xs font-semibold">Định dạng nhãn đường</summary>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <NumberControl label="Cỡ nhãn (px)" value={selectedEdge.data?.labelSize??linkStyle.labelSize} min={6} max={48} onChange={labelSize=>connectionStyle({labelSize})}/>
              <label className="grid gap-1 text-xs">Màu chữ<input type="color" value={selectedEdge.data?.labelColor??linkStyle.labelColor} onChange={e=>connectionStyle({labelColor:e.target.value})}/></label>
              <label className="grid gap-1 text-xs">Màu nền nhãn<input type="color" value={selectedEdge.data?.labelBackground??linkStyle.labelBackground} onChange={e=>connectionStyle({labelBackground:e.target.value})}/></label>
              <div className="space-y-1 text-xs">
                <label className="block"><input type="checkbox" checked={selectedEdge.data?.labelBox??true} onChange={e=>connectionStyle({labelBox:e.target.checked})}/> Hiện nền</label>
                <label className="block"><input type="checkbox" checked={selectedEdge.data?.labelBold??false} onChange={e=>connectionStyle({labelBold:e.target.checked})}/> In đậm</label>
              </div>
            </div>
          </details>
        </section>}
        {(selectedNode||selectedEdge)?<button type="button" className="btn-ghost text-bad" onClick={remove}><Trash2 size={15}/> Xóa mục đã chọn</button>:
          <p className="border-t border-line pt-3 text-xs text-mute">Chọn một khối hoặc đường nối để xem thuộc tính.</p>}
      </aside>
    </div>
  </div>
}
