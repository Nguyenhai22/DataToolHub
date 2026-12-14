import type { Values } from '../../types'
import {readTable} from '../../utils/readTable'

function point(raw:string,line:number){
  const value=Number(raw)
  if(!raw.trim()||!Number.isFinite(value))throw Error('Dòng '+line+' thiếu số hợp lệ. Dùng dấu chấm cho phần thập phân.')
  return value
}
function periodKey(label:string,unit:string){
  if(unit==='year'&&/^\d{4}$/.test(label))return Number(label)
  if(unit==='quarter'&&/^\d{4}-Q[1-4]$/i.test(label))return Number(label.slice(0,4))*4+Number(label.slice(-1))-1
  if(!/^\d{4}-\d\d(-\d\d)?$/.test(label))throw Error('Kỳ không hợp lệ “'+label+'”. Kiểm tra định dạng thời gian.')
  const full=label.length===7?label+'-01':label
  const d=new Date(full+'T00:00:00Z')
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==full)throw Error('Ngày không hợp lệ “'+label+'”.')
  if(unit==='year')return d.getUTCFullYear()
  if(unit==='quarter')return d.getUTCFullYear()*4+Math.floor(d.getUTCMonth()/3)
  if(unit==='month')return d.getUTCFullYear()*12+d.getUTCMonth()
  if(label.length!==10)throw Error('Ngày và tuần cần định dạng YYYY-MM-DD.')
  return +d/86400000
}
function labelFor(key:number,unit:string){
  if(unit==='year')return String(key)
  if(unit==='quarter')return Math.floor(key/4)+'-Q'+(key%4+1)
  if(unit==='month')return Math.floor(key/12)+'-'+String(key%12+1).padStart(2,'0')
  return new Date(key*86400000).toISOString().slice(0,10)
}
export async function series(v:Values,h:number){
  const raw=String(v.data??'').trim()
  const dateKey=String(v.date??'').trim()
  const plain=!v.file&&raw&&/^[\s0-9eE.,;+\-]+$/.test(raw)&&!/\d{4}-\d\d/.test(raw)
  let data:number[],labels:string[],future:string[]
  if(plain){
    if(/[,;]\s*[,;]|^[,;]|[,;]$/.test(raw))throw Error('Chuỗi có kỳ trống. Bổ sung số liệu trước khi dự báo.')
    data=raw.split(/[,;]\s*|\s+/).map((x,i)=>point(x,i+1))
    labels=data.map((_,i)=>String(i+1))
    future=Array.from({length:h},(_,i)=>String(data.length+i+1))
  }else{
    const dated=v.unit!=='index'
    if(!dateKey&&dated)throw Error('Chọn cột thời gian hoặc dùng “Theo thứ tự dòng”.')
    const rows=await readTable(v,dateKey?['date','value']:['value'])
    const records=rows.map(({values,line},i)=>{
      const label=dateKey?values[0]:String(i+1)
      if(!label)throw Error('Dòng '+line+' thiếu kỳ.')
      return {key:dated?periodKey(label,v.unit):i,label,value:point(values[values.length-1],line)}
    }).sort((a,b)=>a.key-b.key)
    const step=v.unit==='week'?7:1
    for(let i=1;i<records.length;i++){
      const delta=records[i].key-records[i-1].key
      if(delta!==step)throw Error((delta===0?'Trùng kỳ tại ':'Khoảng cách kỳ không đều trước ')+records[i].label+'. Cần một giá trị cho mỗi kỳ.')
    }
    data=records.map(r=>r.value)
    labels=records.map(r=>dated?labelFor(r.key,v.unit):r.label)
    future=Array.from({length:h},(_,i)=>dated?labelFor((records.at(-1)?.key??0)+step*(i+1),v.unit):'T+'+(i+1))
  }
  if(data.length<3||data.length>100000)throw Error('Cần từ 3 đến 100.000 kỳ dữ liệu.')
  return {data,labels,future,plain:!!plain}
}
