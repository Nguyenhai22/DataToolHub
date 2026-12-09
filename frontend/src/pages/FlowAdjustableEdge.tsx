import { createContext, useContext, useRef, useState } from 'react'
import {
  BaseEdge, EdgeLabelRenderer, Position, getBezierPath, getSmoothStepPath, getStraightPath, useInternalNode, useReactFlow, type EdgeProps,
} from '@xyflow/react'
import { anchorPoint, nearestAnchor, orthogonalPath, type Anchor, type Bend, type FlowEdge, type FlowNode, type Port } from './flowModel'

type Handle = 'bend'|'source'|'target'
export type Change = {kind:'bend';point:Bend}|{kind:'source'|'target';anchor:Anchor}
export const BendEditor=createContext<(id:string,change:Change)=>void>(()=>{})
const wirePositions:Record<Port,Position>={top:Position.Top,right:Position.Right,bottom:Position.Bottom,left:Position.Left}

export default function FlowAdjustableEdge(props:EdgeProps<FlowEdge>) {
  const {id,data,selected,source,target,sourceX,sourceY,targetX,targetY,sourcePosition,targetPosition}=props
  const [draft,setDraft]=useState<Change>()
  const start=useRef<{x:number;y:number}>()
  const save=useContext(BendEditor)
  const flow=useReactFlow()
  const a=useInternalNode<FlowNode>(source),b=useInternalNode<FlowNode>(target)
  const bounds=(node:typeof a)=>node?{...node.internals.positionAbsolute,width:node.measured.width??node.width??168,height:node.measured.height??node.height??76}:undefined
  const sourceBox=bounds(a),targetBox=bounds(b)
  const fromAnchor=draft?.kind==='source'?draft.anchor:{port:sourcePosition as Port,offset:data?.sourceOffset??.5}
  const toAnchor=draft?.kind==='target'?draft.anchor:{port:targetPosition as Port,offset:data?.targetOffset??.5}
  const from=sourceBox?anchorPoint(sourceBox,fromAnchor):{x:sourceX,y:sourceY}
  const to=targetBox?anchorPoint(targetBox,toAnchor):{x:targetX,y:targetY}
  const kind=data?.renderType
  const points={sourceX:from.x,sourceY:from.y,targetX:to.x,targetY:to.y,sourcePosition:wirePositions[fromAnchor.port],targetPosition:wirePositions[toAnchor.port]}
  let [path,labelX,labelY]=kind==='straight'?getStraightPath(points):kind==='default'?getBezierPath(points):
    getSmoothStepPath({...points,borderRadius:kind==='step'?0:6})
  const bend=draft?.kind==='bend'?draft.point:data?.bend
  if(bend) {
    path=orthogonalPath(from,to,fromAnchor.port,toAnchor.port,bend)
    labelX=bend.x;labelY=bend.y
  }
  function move(kind:Handle,x:number,y:number):Change|undefined {
    const point=flow.screenToFlowPosition({x,y})
    if(kind==='bend') return {kind,point}
    const box=kind==='source'?sourceBox:targetBox
    return box?{kind,anchor:nearestAnchor(box,point)}:undefined
  }
  function handle(kind:Handle,point:Bend,label:string) {
    return <button key={kind} type="button" className={'nodrag nopan flow-bend flow-wire-'+kind} aria-label={label} title={label}
      style={{position:'absolute',transform:'translate(-50%, -50%) translate('+point.x+'px, '+point.y+'px) scale(var(--flow-inverse-zoom, 1))',pointerEvents:'all',touchAction:'none'}}
      onPointerDown={event=>{
        event.stopPropagation()
        if(event.button!==0)return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        start.current={x:event.clientX,y:event.clientY}
      }}
      onPointerMove={event=>{
        if(!start.current||Math.hypot(event.clientX-start.current.x,event.clientY-start.current.y)<3)return
        setDraft(move(kind,event.clientX,event.clientY))
      }}
      onPointerUp={event=>{
        event.stopPropagation()
        if(start.current&&Math.hypot(event.clientX-start.current.x,event.clientY-start.current.y)>=3){
          const change=move(kind,event.clientX,event.clientY)
          if(change)save(id,change)
        }
        start.current=undefined;setDraft(undefined)
      }}
      onPointerCancel={()=>{start.current=undefined;setDraft(undefined)}}
      onClick={event=>event.stopPropagation()} />
  }
  return <>
    <BaseEdge {...props} path={path} labelX={labelX} labelY={labelY+(selected?12:0)} />
    {selected&&<EdgeLabelRenderer>
      {handle('bend',{x:labelX,y:labelY},'Kéo điểm gấp')}
      {handle('source',from,'Kéo điểm đầu')}
      {handle('target',to,'Kéo điểm cuối')}
    </EdgeLabelRenderer>}
  </>
}
