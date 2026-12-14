import type { Values } from '../types'
import { parseCsv } from './format'

export async function readTable(v:Values, keys:string[]) {
  let rows:string[][]
  const file=v.file as File|null
  if(file && file.size>20*1024*1024) throw new Error('File vượt quá 20 MB.')
  if(file && /\.xlsx$/i.test(file.name)) {
    const {readSheet}=await import('read-excel-file/browser')
    const excel=await readSheet(file,String(v.sheet??'').trim()||1)
    rows=excel.map(row=>row.map(cell=>cell==null?'':cell instanceof Date?cell.toISOString().replace(/T00:00:00\.000Z$/,''):String(cell)))
  } else {
    const text=(file?await file.text():String(v.data??'')).replace(/^\ufeff/,'')
    if(!text.trim()) throw new Error('Hãy tải file hoặc nhập dữ liệu mẫu.')
    const candidates=[',',';','\t'].flatMap(separator=>{
      try {return [parseCsv(text,separator,true)]} catch {return []}
    })
    rows=candidates.filter(table=>table.length&&table.every(row=>row.length===table[0].length)).sort((a,b)=>b[0].length-a[0].length)[0]??[]
  }
  if(rows.length<2) throw new Error('Cần tiêu đề và ít nhất một dòng dữ liệu có đủ cột.')
  const [header,...body]=rows
  const columns=header.map(value=>value.trim())
  const indices=keys.map(key=>{
    const name=String(v[key]??'').trim()
    const i=columns.indexOf(name)
    if(i<0||columns.lastIndexOf(name)!==i) throw new Error(`Cột “${name||key}” bị thiếu hoặc trùng tên.`)
    return i
  })
  return body.flatMap((row,i)=>row.every(value=>!value.trim())?[]:[{line:i+2,values:indices.map(index=>(row[index]??'').trim())}])
}
