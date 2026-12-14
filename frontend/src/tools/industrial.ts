import type { Field, Result, ToolSpec, Values } from '../types'
import { nf, parseCsv, toCsv } from '../utils/format'

const inputs: Field[] = [
  { name:'file', label:'File CSV, TSV hoặc Excel', type:'file', optional:true, accept:'.csv,.tsv,.xlsx' },
  { name:'sheet', label:'Tên sheet Excel (tùy chọn)', type:'text', showIf:v=>/\.xlsx$/i.test(v.file?.name??'') },
  { name:'data', label:'Dữ liệu CSV/TSV', type:'textarea', loadFile:true, rows:8, showIf:v=>!v.file },
]
const field=(name:string,label:string):Field=>({name,label,type:'text',half:true})
type Cells = (string|number|null)[]

async function readTable(v:Values, keys:string[]) {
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

function number(value:unknown,label:string,min?:number) {
  const raw=String(value??'').trim()
  const n=raw?Number(raw):NaN
  if(!Number.isFinite(n)||(min!==undefined&&n<min)) throw new Error(`${label}: cần số hợp lệ${min===undefined?'':` từ ${min} trở lên`}.`)
  return n
}
function sum(values:number[]) { return values.reduce((a,b)=>a+b,0) }
function quantile(sorted:number[],q:number) {
  const position=(sorted.length-1)*q, lower=Math.floor(position)
  return sorted[lower]+(sorted[Math.ceil(position)]-sorted[lower])*(position-lower)
}
function output(id:string,columns:string[],rows:Cells[],result:Result={}):Result {
  // Guard text cells interpreted as formulas by spreadsheet applications.
  const safe=rows.map(row=>row.map(value=>typeof value==='string'&&/^[\s]*[=+\-@]/.test(value)?"'"+value:value))
  const warnings=result.productionChart&&rows.length>40?[...(result.warnings??[]),'Biểu đồ hiển thị 40 nhóm đầu. File CSV chứa toàn bộ kết quả.']:result.warnings
  return {...result,warnings,tables:[{title:'Báo cáo chi tiết',columns,rows:rows.slice(0,250),total:rows.length},...result.tables??[]],
    download:{filename:`${id}.csv`,blob:new Blob([toCsv(columns,safe)],{type:'text/csv;charset=utf-8'})}}
}
const view=(labels:string[],series:{name:string; values:(number|null)[]}[],unit:string,stack=false,target?:number):Result['productionChart']=>
  ({labels:labels.slice(0,40),series:series.map(s=>({...s,values:s.values.slice(0,40)})),unit,stack,target})

const study:ToolSpec={
  fields:[...inputs,field('group','Cột công đoạn hoặc nhóm'),field('seconds','Cột thời gian (giây)'),
    {name:'rating',label:'Đánh giá tốc độ (%)',type:'number',half:true,min:0},
    {name:'allowance',label:'Phụ cấp trên thời gian bình thường (%)',type:'number',half:true,min:0},
    {name:'basis',label:'Cơ sở thời gian chuẩn',type:'select',options:[{value:'avg',label:'Trung bình'},{value:'median',label:'Trung vị'},{value:'p90',label:'P90'},{value:'trim',label:'Loại 10% mỗi đầu'}]}],
  defaults:{group:'station',seconds:'seconds',rating:100,allowance:0,basis:'avg'},
  sample:{data:'station,seconds\nCắt,31\nCắt,28\nCắt,35\nCắt,32\nDán,49\nDán,44\nDán,45\nĐóng gói,33\nĐóng gói,39'},
  help:['Nạp mỗi lần bấm giờ thành một dòng. Chọn cột công đoạn, máy hoặc ca để nhóm.','Thời gian chuẩn = thời gian đại diện × hệ số tốc độ × (1 + phụ cấp). Cỡ mẫu ước tính theo xấp xỉ chuẩn, giả định các lần đo độc lập.','P90 dùng nội suy tuyến tính. Độ lệch chuẩn mẫu cần ít nhất hai lần đo.'],
  async run(v) {
    const rating=number(v.rating??100,'Đánh giá tốc độ',0)/100,allowance=number(v.allowance??0,'Phụ cấp',0)/100
    const groups=new Map<string,number[]>()
    const measurements:Cells[]=[]
    for(const {line,values:[group,raw]} of await readTable(v,['group','seconds'])) {
      const seconds=number(raw,`Dòng ${line} · thời gian`,0)
      const bucket=groups.get(group||'(Trống)')??[]
      if(measurements.length<2000)measurements.push([group||'(Trống)',bucket.length+1,seconds])
      bucket.push(seconds);groups.set(group||'(Trống)',bucket)
    }
    const items=[...groups].map(([group,values])=>{
      const sorted=[...values].sort((a,b)=>a-b), count=sorted.length, avg=sum(sorted)/count
      const stdev=count>1?Math.sqrt(sum(sorted.map(x=>(x-avg)**2))/(count-1)):null
      return {group,count,min:sorted[0],max:sorted[count-1],avg,median:quantile(sorted,.5),p90:quantile(sorted,.9),stdev}
    })
    return output('time-study',['Nhóm','Count','Min (s)','Max (s)','Avg (s)','Median (s)','P90 (s)','StdDev mẫu (s)'],
      items.map(o=>[o.group,o.count,o.min,o.max,o.avg,o.median,o.p90,o.stdev]),{
        tables:[{title:'Lần đo theo nhóm',columns:['Nhóm','Lần đo','Giây'],rows:measurements,total:sum(items.map(o=>o.count))},
          {title:'Độ biến động và cỡ mẫu',columns:['Nhóm','CV (%)','P95','P99','IQR','Ngoại lệ IQR','Cỡ mẫu ước tính (95%, sai số ±5% TB)','Bình thường (s)','Chuẩn (s)'],rows:items.map(o=>{
            const a=[...groups.get(o.group)!].sort((a,b)=>a-b)
            const q=(p:number)=>quantile(a,p),lo=q(.25),hi=q(.75),d=hi-lo
            const cv=o.avg&&o.stdev!=null?o.stdev/o.avg:null
            const trim=Math.floor(a.length*.1)
            const typical=v.basis==='trim'?sum(a.slice(trim,a.length-trim))/(a.length-2*trim):v.basis==='median'?o.median:v.basis==='p90'?o.p90:o.avg
            return [o.group,cv===null?null:100*cv,q(.95),q(.99),d,a.filter(x=>x<lo-1.5*d||x>hi+1.5*d).length,cv===null?null:Math.max(2,Math.ceil((1.96*cv/.05)**2)),typical*rating,typical*rating*(1+allowance)]
          })}],
        stats:[['Lần đo',nf(sum(items.map(o=>o.count)))],['Nhóm',nf(items.length)]],
        productionChart:view(items.map(o=>o.group),[{name:'Trung bình',values:items.map(o=>o.avg)},{name:'P90',values:items.map(o=>o.p90)}],'Giây'),
      })
  },
}

const yamazumi:ToolSpec={
  fields:[...inputs,field('station','Cột trạm'),field('kind','Cột loại thao tác'),field('seconds','Cột thời gian (giây)'),
    {name:'takt',label:'Takt time (giây/sản phẩm)',type:'number',min:.01,step:.01,half:true}],
  defaults:{station:'station',kind:'type',seconds:'seconds',takt:60},
  sample:{data:'station,type,seconds\nTrạm 1,Thao tác,37\nTrạm 1,Di chuyển,9\nTrạm 2,Thao tác,51\nTrạm 2,Chờ,16\nTrạm 3,Thao tác,42\nTrạm 3,Kiểm tra,6'},
  help:['Mỗi dòng là một thao tác cho một sản phẩm. Thời gian cùng trạm và cùng loại được cộng lại.','Dùng đường takt để tìm trạm vượt nhịp. Hiệu suất cân bằng = tổng thời gian / (số trạm × chu kỳ trạm lâu nhất).'],
  async run(v) {
    const takt=number(v.takt,'Takt time',.01), stations=new Map<string,Map<string,number>>()
    const tasks:{name:string;seconds:number;source:string}[]=[]
    const types=new Set<string>()
    for(const {line,values:[station,kind,raw]} of await readTable(v,['station','kind','seconds'])) {
      if(!station||!kind) throw new Error(`Dòng ${line}: cần tên trạm và loại thao tác.`)
      const value=number(raw,`Dòng ${line} · thời gian`,0)
      if(tasks.length<=500)tasks.push({name:kind,seconds:value,source:station})
      const parts=stations.get(station)??new Map<string,number>()
      parts.set(kind,(parts.get(kind)??0)+value);stations.set(station,parts);types.add(kind)
    }
    const items=[...stations].map(([station,parts])=>({station,parts,total:sum([...parts.values()])}))
    const max=items.reduce((best,item)=>item.total>best.total?item:best)
    const labels=items.map(item=>item.station), categories=[...types]
    const efficiency=max.total?100*sum(items.map(item=>item.total))/(items.length*max.total):null
    return output('yamazumi',['Trạm',...categories,'Tổng giây','Lệch takt (s)','Trạng thái'],items.map(item=>[
      item.station,...categories.map(type=>item.parts.get(type)??0),item.total,item.total-takt,item.total>takt?'Vượt takt':'Đạt',
    ]),{
      ...(tasks.length<=500&&labels.length<=100?{balance:{names:labels,takt,tasks:tasks.map(t=>({...t,station:labels.indexOf(t.source)}))}}:{warnings:['Mô phỏng kéo thả hỗ trợ tối đa 500 thao tác và 100 trạm.']}),
      tables:[{title:'Tải và thời gian chờ',columns:['Trạm','Tải theo takt (%)','Chờ theo chu kỳ (s)','Cần giảm (s)'],rows:items.map(i=>[i.station,100*i.total/takt,max.total-i.total,Math.max(0,i.total-takt)])}],
      stats:[['Mất cân bằng',efficiency===null?'—':nf(100-efficiency)+'%'],['Smoothness Index',nf(Math.sqrt(sum(items.map(i=>(max.total-i.total)**2))))+' s'],['Trạm chậm nhất',max.station],['Chu kỳ nút thắt',nf(max.total)+' s'],['Trạm vượt takt',nf(items.filter(item=>item.total>takt).length)],['Hiệu suất cân bằng',efficiency===null?'—':nf(efficiency)+'%']],
      productionChart:view(labels,categories.map(name=>({name,values:items.map(item=>item.parts.get(name)??0)})),'Giây',true,takt),
    })
  },
}

const shiftCapacity:ToolSpec={
  fields:[
    {name:'minutes',label:'Thời lượng ca (phút)',type:'number',min:0,half:true},
    {name:'down',label:'Thời gian dừng dự kiến (phút)',type:'number',min:0,half:true},
    {name:'cycle',label:'Chu kỳ một máy (giây/sản phẩm)',type:'number',min:.01,half:true},
    {name:'machines',label:'Số máy',type:'number',min:0,half:true},
    {name:'workers',label:'Số người',type:'number',min:0,half:true},
    {name:'crew',label:'Số người cần cho một máy',type:'number',min:1,half:true},
    {name:'yield',label:'Tỷ lệ đạt (%)',type:'number',min:0,max:100,half:true},
  ],
  sample:{minutes:480,down:50,cycle:42,machines:5,workers:7,crew:2,yield:96},
  help:['Giả định các máy giống nhau, chạy song song và dùng cùng chu kỳ. Mỗi máy cần đủ số người quy định.','Sản lượng mỗi máy được làm tròn xuống theo số chu kỳ hoàn tất. Sản lượng đạt là ước tính từ tỷ lệ đạt.'],
  run(v) {
    const minutes=number(v.minutes,'Thời lượng ca',0), down=number(v.down,'Thời gian dừng',0), cycle=number(v.cycle,'Chu kỳ',.01)
    const machines=number(v.machines,'Số máy',0), workers=number(v.workers,'Số người',0), crew=number(v.crew,'Số người/máy',1)
    const quality=number(v.yield,'Tỷ lệ đạt',0)
    if(down>minutes||quality>100||![machines,workers,crew].every(Number.isInteger)) throw new Error('Thời gian dừng không được vượt thời lượng ca, tỷ lệ đạt tối đa 100% và số máy/người phải là số nguyên.')
    const staffed=Math.floor(workers/crew), active=Math.min(machines,staffed), net=minutes-down
    const gross=Math.floor(net*60/cycle)*active, good=Math.floor(gross*quality/100)
    return output('shift-capacity',['Phút chạy','Máy khả dụng','Máy đủ người','Máy chạy','Sản lượng thô','Sản lượng đạt ước tính'],
      [[net,machines,staffed,active,gross,good]],{
        tables:[{title:'Mô phỏng tăng ca với nhân lực hiện tại',columns:['Tăng ca (phút)','Sản lượng đạt','Tăng thêm'],rows:[0,30,60,90,120].map(m=>{
          const n=Math.floor(Math.floor((net+m)*60/cycle)*active*quality/100)
          return [m,n,n-good]
        })}],
        stats:[['Máy chạy',nf(active)],['Thời gian khả dụng',nf(net)+' phút'],['Sản lượng thô',nf(gross)],['Sản lượng đạt ước tính',nf(good)]],
        warnings:staffed<machines?['Nhân lực giới hạn số máy có thể chạy.']:[],
        productionChart:view(['Ca làm việc'],[{name:'Sản lượng thô',values:[gross]},{name:'Sản lượng đạt',values:[good]}],'Sản phẩm'),
      })
  },
}

const capacityDemand:ToolSpec={
  fields:[...inputs,field('period','Cột ngày, kỳ hoặc ca'),field('capacity','Cột công suất'),field('demand','Cột nhu cầu')],
  defaults:{period:'shift',capacity:'capacity',demand:'demand'},
  sample:{data:'shift,capacity,demand\n2026-12-01 Ca 1,850,900\n2026-12-01 Ca 2,780,740\n2026-12-02 Ca 1,820,980\n2026-12-02 Ca 2,810,800'},
  help:['Công suất và nhu cầu cần cùng đơn vị và cùng phạm vi sản phẩm. Dòng cùng kỳ được cộng.','Thiếu từng kỳ được cộng riêng. Công suất dư ở kỳ khác không tự bù thiếu.'],
  async run(v) {
    const periods=new Map<string,[number,number]>()
    for(const {line,values:[period,a,b]} of await readTable(v,['period','capacity','demand'])) {
      if(!period) throw new Error(`Dòng ${line}: kỳ không được trống.`)
      const [capacity,demand]=periods.get(period)??[0,0]
      periods.set(period,[capacity+number(a,`Dòng ${line} · công suất`,0),demand+number(b,`Dòng ${line} · nhu cầu`,0)])
    }
    const items=[...periods].map(([period,[capacity,demand]])=>({period,capacity,demand,gap:capacity-demand}))
    return output('capacity-demand',['Kỳ','Công suất','Nhu cầu','Dư (+) / Thiếu (−)','Tải yêu cầu (%)'],items.map(item=>[
      item.period,item.capacity,item.demand,item.gap,item.capacity?100*item.demand/item.capacity:null,
    ]),{
      tables:[{title:'Độ nhạy công suất',columns:['Điều chỉnh (%)','Kỳ thiếu','Sản lượng thiếu','Sản lượng dư'],rows:[-20,-10,0,10,20,30].map(change=>{
        const gaps=items.map(item=>item.capacity*(1+change/100)-item.demand)
        return [change,gaps.filter(g=>g<0).length,sum(gaps.map(g=>Math.max(0,-g))),sum(gaps.map(g=>Math.max(0,g)))]
      })}],
      stats:[['Kỳ thiếu công suất',nf(items.filter(item=>item.gap<0).length)],['Tổng thiếu theo từng kỳ',nf(sum(items.map(item=>Math.max(0,-item.gap))))],['Chênh lệch ròng',nf(sum(items.map(item=>item.gap)))]],
      productionChart:view(items.map(item=>item.period),[{name:'Công suất',values:items.map(item=>item.capacity)},{name:'Nhu cầu',values:items.map(item=>item.demand)}],'Sản phẩm'),
    })
  },
}

const kpi:ToolSpec={
  fields:[...inputs,field('group','Cột phân nhóm'),field('before','Cột giá trị kỳ gốc'),field('after','Cột giá trị kỳ mới')],
  defaults:{group:'machine',before:'before',after:'after'},
  sample:{data:'machine,before,after\nM01,620,720\nM02,810,725\nM03,500,590\nM04,120,0'},
  help:['Dùng cho KPI cộng được như sản lượng, doanh thu hoặc phút dừng. Hai cột kỳ phải cùng đơn vị.','Đóng góp của nhóm = kỳ mới − kỳ gốc. Khi mức thay đổi ròng bằng 0, tỷ trọng đóng góp để trống.'],
  async run(v) {
    const groups=new Map<string,[number,number]>()
    for(const {line,values:[group,a,b]} of await readTable(v,['group','before','after'])) {
      const key=group||'(Trống)',[before,after]=groups.get(key)??[0,0]
      groups.set(key,[before+number(a,`Dòng ${line} · kỳ gốc`),after+number(b,`Dòng ${line} · kỳ mới`)])
    }
    const items=[...groups].map(([group,[before,after]])=>({group,before,after,delta:after-before})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))
    const before=sum(items.map(s=>s.before)), after=sum(items.map(s=>s.after)), delta=after-before
    return output('kpi-breakdown',['Nhóm','Kỳ gốc','Kỳ mới','Thay đổi','Thay đổi (%)','Đóng góp vào thay đổi ròng (%)'],items.map(s=>[
      s.group,s.before,s.after,s.delta,s.before?100*s.delta/Math.abs(s.before):null,delta?100*s.delta/delta:null,
    ]),{
      tables:[{title:'Ảnh hưởng theo chiều thay đổi',columns:['Hướng','Số nhóm','Tổng tác động'],rows:[1,-1,0].map(sign=>{
        const bucket=items.filter(s=>Math.sign(s.delta)===sign)
        return [sign===0?'Không đổi':sign>0?'Tăng':'Giảm',bucket.length,sum(bucket.map(s=>s.delta))]
      })}],
      stats:[['Kỳ gốc',nf(before)],['Kỳ mới',nf(after)],['Thay đổi ròng',nf(delta)],['Thay đổi (%)',before?nf(100*delta/Math.abs(before))+'%':'—']],
      productionChart:view(items.map(s=>s.group),[{name:'Đóng góp',values:items.map(s=>s.delta)}],'Chênh lệch'),
    })
  },
}

const mix:ToolSpec={
  fields:[...inputs,field('group','Cột phân nhóm'),field('events0','Tử số kỳ gốc'),field('total0','Mẫu số kỳ gốc'),field('events1','Tử số kỳ mới'),field('total1','Mẫu số kỳ mới')],
  defaults:{group:'product',events0:'bad_before',total0:'total_before',events1:'bad_after',total1:'total_after'},
  sample:{data:'product,bad_before,total_before,bad_after,total_after\nA,10,800,12,600\nB,16,200,30,400\nC,0,0,8,100'},
  help:['Tỷ lệ chung = tổng tử số / tổng mẫu số. Mỗi tử số nằm trong khoảng 0 đến mẫu số.','Phân rã đối xứng: hiệu ứng tỷ lệ dùng tỷ trọng trung bình hai kỳ; hiệu ứng cơ cấu dùng tỷ lệ trung bình hai kỳ. Nhóm chỉ có ở một kỳ dùng tỷ lệ quan sát cho cả hai kỳ, nên phần thay đổi của nhóm đó thuộc cơ cấu.'],
  async run(v) {
    const groups=new Map<string,number[]>()
    for(const {line,values:[group,...raw]} of await readTable(v,['group','events0','total0','events1','total1'])) {
      const values=raw.map((x,i)=>number(x,`Dòng ${line} · ${['tử số kỳ gốc','mẫu số kỳ gốc','tử số kỳ mới','mẫu số kỳ mới'][i]}`,0))
      if(values[0]>values[1]||values[2]>values[3]) throw new Error(`Dòng ${line}: tử số không được lớn hơn mẫu số.`)
      const key=group||'(Trống)', old=groups.get(key)??[0,0,0,0]
      groups.set(key,old.map((x,i)=>x+values[i]))
    }
    const rows=[...groups]
    const total0=sum(rows.map(([,r])=>r[1])),total1=sum(rows.map(([,r])=>r[3]))
    if(!total0||!total1) throw new Error('Tổng mẫu số của mỗi kỳ phải lớn hơn 0.')
    const rate0=sum(rows.map(([,r])=>r[0]))/total0,rate1=sum(rows.map(([,r])=>r[2]))/total1
    const items=rows.map(([group,[a,n,b,m]])=>{
      const r0=n?a/n:m?b/m:0,r1=m?b/m:r0,w0=n/total0,w1=m/total1
      const rate=100*(r1-r0)*(w0+w1)/2, mix=100*(w1-w0)*(r0+r1)/2
      return {group,rate,mix,total:rate+mix,r0:n?100*r0:null,r1:m?100*r1:null,w0:100*w0,w1:100*w1,onePeriod:!!n!==!!m}
    }).sort((a,b)=>Math.abs(b.total)-Math.abs(a.total))
    return output('rate-vs-mix',['Nhóm','Tỷ lệ gốc (%)','Tỷ lệ mới (%)','Tỷ trọng gốc (%)','Tỷ trọng mới (%)','Hiệu ứng tỷ lệ (đpt)','Hiệu ứng cơ cấu (đpt)','Tổng (đpt)'],
      items.map(x=>[x.group,x.r0,x.r1,x.w0,x.w1,x.rate,x.mix,x.total]),{
        stats:[['Tỷ lệ kỳ gốc',nf(rate0*100)+'%'],['Tỷ lệ kỳ mới',nf(rate1*100)+'%'],['Thay đổi',nf(100*(rate1-rate0))+' đpt'],['Do tỷ lệ',nf(sum(items.map(x=>x.rate)))+' đpt'],['Do cơ cấu',nf(sum(items.map(x=>x.mix)))+' đpt']],
        warnings:items.some(x=>x.onePeriod)?['Có nhóm chỉ xuất hiện ở một kỳ. Toàn bộ phần thay đổi của các nhóm này được gán cho cơ cấu.']:[],
        productionChart:view(items.map(x=>x.group),[{name:'Do tỷ lệ',values:items.map(x=>x.rate)},{name:'Do cơ cấu',values:items.map(x=>x.mix)}],'Điểm phần trăm',true),
      })
  },
}

const numericField=(name:string,label:string):Field=>({name,label,type:'number',min:0,half:true})

const takt:ToolSpec={
  fields:[numericField('minutes','Thời lượng ca (phút)'),numericField('breaks','Nghỉ và dừng kế hoạch (phút)'),
    numericField('demand','Nhu cầu (sản phẩm)'),{...numericField('cycle','Chu kỳ thực tế (giây/sản phẩm)'),optional:true}],
  defaults:{breaks:0},
  sample:{minutes:480,breaks:45,demand:580,cycle:50},
  help:['Takt time = số giây làm việc khả dụng / nhu cầu.','Nếu nhập chu kỳ thực tế, công cụ ước tính công suất của một luồng sản xuất và lượng thiếu trong ca.'],
  run(v){
    const minutes=number(v.minutes,'Thời lượng ca',0), breaks=number(v.breaks,'Thời gian nghỉ',0), demand=number(v.demand,'Nhu cầu',1)
    if(breaks>=minutes||!Number.isInteger(demand)) throw Error('Thời gian nghỉ phải nhỏ hơn ca và nhu cầu phải là số nguyên dương.')
    const seconds=(minutes-breaks)*60, target=seconds/demand
    if(!Number.isFinite(seconds)||!Number.isFinite(3600/target)) throw Error('Kết quả vượt phạm vi số hỗ trợ.')
    const cycle=String(v.cycle??'').trim()?number(v.cycle,'Chu kỳ',.001):null
    const capacity=cycle===null?null:Math.floor(seconds/cycle)
    if(capacity!==null&&!Number.isFinite(capacity)) throw Error('Công suất vượt phạm vi số hỗ trợ.')
    return output('takt-time',['Giây khả dụng','Nhu cầu','Takt (s/sp)','Chu kỳ thực tế (s/sp)','Công suất ước tính','Sản lượng thiếu'],
      [[seconds,demand,target,cycle,capacity,capacity===null?null:Math.max(0,demand-capacity)]],{
        stats:[['Takt time',nf(target,3)+' s/sp'],['Nhịp cần đạt',nf(3600/target)+' sp/giờ'],...(capacity===null?[]:[['Sản lượng thiếu',nf(Math.max(0,demand-capacity))] as [string,string]])],
        warnings:cycle!==null&&cycle>target?['Chu kỳ thực tế chậm hơn nhịp cần đáp ứng.']:[],
      })
  },
}

const little:ToolSpec={
  fields:[
    {name:'target',label:'Đại lượng cần tính',type:'select',options:[{value:'wip',label:'WIP'},{value:'rate',label:'Throughput'},{value:'time',label:'Lead time'}]},
    {name:'unit',label:'Đơn vị thời gian',type:'select',half:true,options:[{value:'phút',label:'Phút'},{value:'giờ',label:'Giờ'},{value:'ngày',label:'Ngày'}]},
    {...numericField('wip','WIP trung bình (sản phẩm)'),showIf:v=>v.target!=='wip'},
    {...numericField('rate','Throughput (sản phẩm mỗi đơn vị thời gian)'),showIf:v=>v.target!=='rate'},
    {...numericField('time','Lead time (theo đơn vị đã chọn)'),showIf:v=>v.target!=='time'},
  ],
  defaults:{target:'wip',unit:'giờ'},
  sample:{target:'wip',unit:'giờ',rate:24,time:2.5},
  help:['Dùng định luật Little: WIP = throughput × lead time. Chọn hai đại lượng đã biết và cùng đơn vị thời gian.','Áp dụng cho cùng phạm vi quy trình và luồng tương đối ổn định. WIP là giá trị trung bình, có thể là số thập phân.'],
  run(v){
    const target=v.target as 'wip'|'rate'|'time'
    if(!['wip','rate','time'].includes(target)) throw Error('Hãy chọn đại lượng cần tính.')
    const known={wip:0,rate:0,time:0}
    for(const key of ['wip','rate','time'] as const) if(key!==target) known[key]=number(v[key],{wip:'WIP',rate:'Throughput',time:'Lead time'}[key],0)
    const divisor=target==='rate'?known.time:known.rate
    if(target!=='wip'&&divisor===0) throw Error('Đại lượng dùng làm mẫu số phải lớn hơn 0.')
    known[target]=target==='wip'?known.rate*known.time:known.wip/divisor
    if(!Number.isFinite(known[target])) throw Error('Kết quả vượt phạm vi số hỗ trợ.')
    const unit=String(v.unit)
    return output('wip-lead-time',['WIP (sp)',`Throughput (sp/${unit})`,`Lead time (${unit})`],[[known.wip,known.rate,known.time]],{
      stats:[['WIP',nf(known.wip)+' sp'],['Throughput',nf(known.rate)+' sp/'+unit],['Lead time',nf(known.time)+' '+unit]],
    })
  },
}

const variance:ToolSpec={
  fields:[...inputs,field('group','Cột nhóm'),field('actual','Cột thực tế'),field('standard','Cột định mức'),
    numericField('threshold','Ngưỡng lệch tuyệt đối (%)')],
  defaults:{group:'station',actual:'actual',standard:'standard',threshold:10},
  sample:{data:'station,actual,standard\nCắt,430,400\nCắt,210,200\nDán,560,480\nKiểm tra,135,150\nĐóng gói,40,0'},
  help:['Cộng số liệu cùng nhóm trước khi tính. Chênh lệch = thực tế − định mức.','Tỷ lệ lệch = chênh lệch / |định mức|. Nếu định mức bằng 0, tỷ lệ để trống và nhóm được đánh dấu riêng.'],
  async run(v){
    const threshold=number(v.threshold,'Ngưỡng lệch',0),groups=new Map<string,[number,number]>()
    for(const {line,values:[name,a,b]} of await readTable(v,['group','actual','standard'])){
      const key=name||'(Trống)',[actual,standard]=groups.get(key)??[0,0]
      groups.set(key,[actual+number(a,`Dòng ${line} · thực tế`),standard+number(b,`Dòng ${line} · định mức`)])
    }
    const rows=[...groups].map(([name,[actual,standard]])=>{
      const diff=actual-standard, pct=standard?100*diff/Math.abs(standard):null
      return {name,actual,standard,diff,pct,status:pct===null?'Định mức bằng 0':Math.abs(pct)>threshold?'Vượt ngưỡng':'Trong ngưỡng'}
    }).sort((a,b)=>Math.abs(b.diff)-Math.abs(a.diff))
    return output('actual-vs-standard',['Nhóm','Thực tế','Định mức','Thực tế − Định mức','Lệch (%)','Trạng thái'],
      rows.map(r=>[r.name,r.actual,r.standard,r.diff,r.pct,r.status]),{
        stats:[['Nhóm vượt ngưỡng',nf(rows.filter(r=>r.status==='Vượt ngưỡng').length)],['Nhóm định mức bằng 0',nf(rows.filter(r=>r.pct===null).length)],['Chênh lệch ròng',nf(sum(rows.map(r=>r.diff)))]],
        productionChart:view(rows.map(r=>r.name),[{name:'Thực tế',values:rows.map(r=>r.actual)},{name:'Định mức',values:rows.map(r=>r.standard)}],'Giá trị'),
      })
  },
}

const dayMs=86_400_000
function isoDay(value:string,label:string){
  const text=value.trim()
  const instant=/^\d{4}-\d{2}-\d{2}$/.test(text)?Date.parse(text):NaN
  if(!Number.isFinite(instant)||new Date(instant).toISOString().slice(0,10)!==text) throw Error(`${label}: cần ngày hợp lệ dạng YYYY-MM-DD.`)
  return instant
}
const freshness:ToolSpec={
  fields:[...inputs,field('day','Cột ngày phân vùng'),field('start','Ngày đầu kỳ (YYYY-MM-DD)'),field('end','Ngày cuối kỳ (YYYY-MM-DD)'),
    numericField('minimum','Số dòng tối thiểu mỗi ngày'),{name:'weekdays',label:'Chỉ kiểm tra thứ Hai đến thứ Sáu',type:'checkbox'}],
  defaults:{day:'date',minimum:1},
  sample:{data:'date,machine\n2026-12-01,M01\n2026-12-01,M02\n2026-12-03,M01\n2026-12-04,M01\n2026-12-04,M02',start:'2026-12-01',end:'2026-12-05',minimum:2},
  help:['Mỗi dòng là một bản ghi. Cột phân vùng phải dùng YYYY-MM-DD. Công cụ đếm số dòng theo ngày trong khoảng đã định.','Ngày có 0 dòng được đánh dấu thiếu. Ngày có dòng nhưng dưới ngưỡng được đánh dấu thiếu số lượng.'],
  async run(v){
    const first=isoDay(String(v.start??''),'Ngày đầu'),last=isoDay(String(v.end??''),'Ngày cuối')
    const minimum=number(v.minimum,'Số dòng tối thiểu',1)
    if(!Number.isInteger(minimum)||last<first||(last-first)/dayMs>=3660) throw Error('Ngưỡng phải là số nguyên dương. Chọn khoảng ngày tăng dần, tối đa 3.660 ngày.')
    const counts=new Map<number,number>()
    let outside=0
    for(const {line,values:[value]} of await readTable(v,['day'])){
      const day=isoDay(value,`Dòng ${line}`)
      if(day<first||day>last) {outside++;continue}
      counts.set(day,(counts.get(day)??0)+1)
    }
    const items=[]
    for(let day=first;day<=last;day+=dayMs){
      const date=new Date(day), weekday=date.getUTCDay()
      if(v.weekdays&&(weekday===0||weekday===6))continue
      const count=counts.get(day)??0
      items.push({date:date.toISOString().slice(0,10),count,status:count===0?'Thiếu phân vùng':count<minimum?'Dưới ngưỡng':'Đạt'})
    }
    if(!items.length) throw Error('Khoảng đã chọn không có ngày cần kiểm tra.')
    const latest=items.filter(item=>item.count>0).at(-1)?.date
    return output('partition-freshness',['Ngày','Số dòng','Ngưỡng tối thiểu','Trạng thái'],items.map(item=>[item.date,item.count,minimum,item.status]),{
      stats:[['Ngày thiếu',nf(items.filter(item=>item.count===0).length)],['Ngày dưới ngưỡng',nf(items.filter(item=>item.count>0&&item.count<minimum).length)],['Ngày cuối có dữ liệu',latest??'—']],
      warnings:outside?[`Bỏ qua ${nf(outside)} dòng ngoài khoảng ngày.`]:[],
      productionChart:view(items.map(item=>item.date),[{name:'Số dòng',values:items.map(item=>item.count)},{name:'Ngưỡng',values:items.map(()=>minimum)}],'Dòng'),
    })
  },
}

export const industrialSpecs:Record<string,ToolSpec>={
  'time-study-analyzer':study,'yamazumi-builder':yamazumi,'shift-capacity-calculator':shiftCapacity,
  'capacity-demand-planner':capacityDemand,'kpi-change-breakdown':kpi,'rate-vs-mix-analyzer':mix,
  'takt-time-calculator':takt,'wip-lead-time-calculator':little,'actual-standard-variance':variance,'partition-freshness-audit':freshness,
}
