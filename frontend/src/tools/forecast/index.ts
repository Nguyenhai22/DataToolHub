import type {Field,Result,TableData,ToolSpec,Values} from '../../types'
import {nf,toCsv} from '../../utils/format'
import {compare,families,names,sum,type Family,type Settings} from './models'
import {series} from './series'

type Mode=Family|'compare'|'stock'|'capacity'|'scenario'
const options=(obj:Record<string,string>)=>Object.entries(obj).map(([value,label])=>({value,label}))
const numeric=(name:string,label:string,min:number,max:number,step=1):Field=>({name,label,type:'number',half:true,min,max,step})
const familyIds=(key:Family)=>Object.keys(families[key])
const choices=(mode:Mode)=>Object.hasOwn(families,mode)?familyIds(mode as Family):Object.keys(names)
const descriptions:Record<Mode,string>={
  compare:'So sánh tất cả mô hình đủ điều kiện. Đổi tiêu chí để ưu tiên sai số tuyệt đối, sai số lớn hoặc sai số tương đối.',
  baseline:'Naïve giữ giá trị cuối. Drift kéo dài mức thay đổi từ kỳ đầu đến kỳ cuối. Dùng làm mốc đánh giá mô hình khác.',
  moving:'Dự báo từng bước và đưa giá trị vừa dự báo vào cửa sổ kế tiếp. WMA đặt trọng số lớn hơn ở các kỳ gần nhất.',
  trend:'Hồi quy theo thời gian, AR(1) theo mức hoặc ARIMA(1,1,0) trên sai phân bậc một. Hệ số AR được ước tính bằng bình phương tối thiểu.',
  smooth:'Alpha điều chỉnh mức nền, beta điều chỉnh xu hướng. Phi càng nhỏ thì xu hướng của Holt giảm dần càng nhanh.',
  seasonal:'Chọn số kỳ trong một mùa, chẳng hạn 7 cho tuần theo ngày hoặc 12 cho năm theo tháng. Holt-Winters cần hai mùa huấn luyện.',
  sparse:'Dành cho linh kiện hoặc mặt hàng ít phát sinh đơn. Giữ lại các kỳ có nhu cầu bằng 0. Dự báo là nhu cầu bình quân mỗi kỳ.',
  ensemble:'Kết hợp Naïve, hồi quy tuyến tính và san bằng mũ đơn bằng trung bình hoặc trung vị của ba dự báo tại mỗi kỳ.',
  stock:'Ước tính nhu cầu trong thời gian chờ hàng. Giả định không có đơn về khác và nhu cầu chưa đáp ứng được chuyển sang kỳ sau.',
  capacity:'Giả định công suất cố định, đơn tồn chuyển sang kỳ sau. Công suất dư của kỳ trước không chuyển tiếp.',
  scenario:'Điều chỉnh dự báo theo hai tỷ lệ do bạn nhập. Đây là kịch bản giả định, không phải khoảng tin cậy.',
}
const sample=(mode:Mode)=>['period,value',...Array.from({length:48},(_,i)=>{
  const date=new Date(Date.UTC(2022,i,1)).toISOString().slice(0,7)
  const base=120+i*2+((i*17)%11)-5
  const seasonal=[-20,-10,6,10,22,26,14,0,-12,-8,12,38][i%12]
  const y=mode==='sparse'?(i%5===0||i%9===0?4+i%7:0):mode==='trend'?base:mode==='moving'||mode==='baseline'?110+i%8*3:base+seasonal
  return date+','+y
})].join('\n')
function fieldsFor(mode:Mode):Field[]{
  const models=choices(mode)
  const relevant=(...ids:string[])=>(v:Values)=>ids.some(id=>models.includes(id)&&(v.model==='auto'||v.model===id))
  const fields:Field[]=[
    {name:'file',label:'CSV, TSV hoặc Excel (.xlsx)',type:'file',optional:true,accept:'.csv,.tsv,.xlsx'},
    {name:'sheet',label:'Tên sheet (để trống lấy sheet đầu)',type:'text',optional:true,showIf:v=>/\.xlsx$/i.test(v.file?.name??'')},
    {name:'data',label:'Lịch sử theo kỳ',type:'textarea',rows:7,showIf:v=>!v.file,
      placeholder:'period,value\n2025-01,120\n2025-02,138\n2025-03,132',
      hint:'Dán bảng có tiêu đề hoặc dãy số như 10, 12, 15, 11. Dãy số được đánh kỳ 1, 2, 3…'},
    {name:'date',label:'Cột thời gian',type:'text',half:true,optional:true},
    {name:'value',label:'Cột giá trị',type:'text',half:true},
    {name:'unit',label:'Tần suất của bảng',type:'select',options:options({index:'Theo thứ tự dòng',day:'Ngày · YYYY-MM-DD',week:'Tuần · YYYY-MM-DD',month:'Tháng · YYYY-MM',quarter:'Quý · YYYY-Q1',year:'Năm · YYYY'})},
    numeric('horizon','Số kỳ dự báo',1,365),
    {...numeric('hold','Số kỳ cuối để kiểm tra',0,365),hint:'0 = tự chọn 20% lịch sử, tối đa 30 kỳ.'},
    {name:'model',label:'Mô hình',type:'select',options:[{value:'auto',label:'Tự chọn trong '+models.length+' mô hình'},...models.map(value=>({value,label:names[value]}))]},
    {name:'metric',label:'Xếp hạng theo sai số nhỏ nhất',type:'select',options:options({mae:'MAE · Sai số tuyệt đối',rmse:'RMSE · Phạt mạnh sai số lớn',smape:'sMAPE · Sai số đối xứng (%)'}),showIf:v=>v.model==='auto'},
    {...numeric('window','Cửa sổ trượt (kỳ)',1,365),showIf:relevant(...familyIds('moving'))},
    {...numeric('period','Chu kỳ mùa vụ (kỳ)',2,366),showIf:relevant(...familyIds('seasonal'))},
  ]
  const tune=relevant(...familyIds('smooth'),...familyIds('sparse'),...familyIds('ensemble'),'add','mult')
  fields.push({name:'tune',type:'checkbox',label:'Tùy chỉnh hệ số san bằng',showIf:tune})
  for(const [name,label,visible] of [
    ['alpha','α · Mức nền',tune],
    ['beta','β · Xu hướng / xác suất TSB',relevant('tsb','holt','damped','add','mult')],
    ['gamma','γ · Mùa vụ',relevant('add','mult')],
    ['phi','φ · Giảm xu hướng',relevant('damped')],
  ] as const)fields.push({...numeric(name,label,0,1,.01),showIf:v=>v.tune&&visible(v)})
  if(mode==='stock')fields.push(numeric('stock','Tồn đầu kỳ',0,1e12,.01),numeric('safety','Tồn an toàn',0,1e12,.01),numeric('lead','Thời gian chờ hàng (kỳ)',1,365))
  else if(mode==='capacity')fields.push(numeric('capacity','Công suất mỗi kỳ',0,1e12,.01),numeric('backlog','Đơn tồn đầu kỳ',0,1e12,.01))
  else if(mode==='scenario')fields.push(numeric('down','Mức giảm (%)',0,100,.1),numeric('up','Mức tăng (%)',0,1000,.1))
  if(!['stock','capacity','sparse'].includes(mode))fields.push({name:'floor',label:'Giới hạn dự báo thấp nhất bằng 0',type:'checkbox'})
  return fields
}

const defaults={unit:'month',date:'period',value:'value',model:'auto',metric:'mae',hold:0,horizon:6,window:4,period:12,
  alpha:.35,beta:.15,gamma:.2,phi:.9,tune:false,floor:false,stock:550,safety:80,lead:3,capacity:190,backlog:0,down:10,up:20}
function plan(mode:Mode,v:Values,future:string[],pred:number[],stats:[string,string][]):TableData|null{
  if(mode==='stock'){
    if(v.lead>pred.length)throw Error('Số kỳ dự báo phải bao phủ thời gian chờ hàng.')
    const lead=sum(pred.slice(0,v.lead))
    stats.push(['Nhu cầu chờ hàng',nf(lead)],['Điểm đặt hàng',nf(lead+v.safety)])
    let balance=v.stock
    const rows=pred.map((value,i)=>{
      balance-=value
      return [future[i],value,balance,Math.max(0,-balance),balance<0?'Thiếu hàng':balance<v.safety?'Dưới tồn an toàn':'Đủ']
    })
    stats.push(['Kỳ đầu thiếu hàng',rows.find(r=>Number(r[2])<0)?.[0]?.toString()??'Chưa thiếu'])
    return {title:'Tồn kho nếu chưa nhập thêm',columns:['Kỳ','Nhu cầu','Tồn ròng','Thiếu lũy kế','Trạng thái'],rows}
  }
  if(mode==='capacity'){
    let pending=v.backlog
    const rows=pred.map((value,i)=>{
      const demand=pending+value,done=Math.min(demand,v.capacity)
      pending=demand-done
      return [future[i],value,demand,done,v.capacity-done,pending]
    })
    stats.push(['Tồn cuối kế hoạch',nf(pending)],['Số kỳ còn tồn',String(rows.filter(r=>Number(r[5])>0).length)])
    return {title:'Kế hoạch công suất',columns:['Kỳ','Nhu cầu mới','Gồm đơn tồn','Đáp ứng','Công suất dư','Đơn tồn cuối kỳ'],rows}
  }
  if(mode==='scenario'){
    const low=1-v.down/100,high=1+v.up/100
    stats.push(['Tổng khi giảm',nf(sum(pred)*low)],['Tổng khi tăng',nf(sum(pred)*high)])
    return {title:'Kịch bản nhu cầu',columns:['Kỳ','Giảm '+v.down+'%','Cơ sở','Tăng '+v.up+'%'],rows:pred.map((x,i)=>[future[i],x*low,x,x*high])}
  }
  return null
}

function spec(mode:Mode):ToolSpec{
  const fields=fieldsFor(mode)
  return {
    defaults:{...defaults,floor:['stock','capacity','sparse','scenario'].includes(mode)},fields,
    sample:{data:sample(mode)},actionLabel:'Chạy dự báo',
    help:[descriptions[mode],'Mỗi dòng đại diện một kỳ. Với bảng có ngày, hệ thống sắp tăng dần và báo kỳ bị thiếu hoặc trùng. Với dãy số, nhập từ cũ đến mới.',
      'Các kỳ kiểm tra được giữ riêng. Mỗi mô hình dự báo toàn bộ đoạn này từ cùng một mốc. Sau khi xếp hạng, mô hình được tính lại trên toàn bộ lịch sử.',
      'Bias dương nghĩa là dự báo cao hơn thực tế. WAPE để trống nếu toàn bộ giá trị kiểm tra bằng 0. Sai số kiểm tra không đảm bảo kết quả tương lai.'],
    async run(input):Promise<Result>{
      const v:Values={...defaults,...input}
      for(const field of fields){
        if(field.type!=='number')continue
        if(field.showIf&&!field.showIf(v)){v[field.name]=defaults[field.name as keyof typeof defaults];continue}
        const x=v[field.name]
        if(x===''||!Number.isFinite(Number(x))||Number(x)<field.min!||Number(x)>field.max!||(field.step===1&&!Number.isInteger(Number(x))))
          throw Error(field.label+' cần '+(field.step===1?'số nguyên ':'giá trị ')+'từ '+field.min+' đến '+field.max+'.')
        v[field.name]=Number(x)
      }
      const {data,labels,future,plain}=await series(v,v.horizon)
      const hold=v.hold||Math.min(30,Math.max(1,Math.round(data.length*.2)))
      if(['sparse','stock','capacity','scenario'].includes(mode)&&data.some(x=>x<0))throw Error('Nhu cầu không được âm.')
      const p:Settings={window:v.window,period:v.period,alpha:v.alpha,beta:v.beta,gamma:v.gamma,phi:v.phi,floor:v.floor}
      const ids=v.model==='auto'?choices(mode):[v.model]
      const {ranked,skipped}=compare(ids,data,hold,v.horizon,p,v.metric)
      const best=ranked[0],test=data.slice(-hold),warnings:string[]=[]
      if(plain)warnings.push('Dãy số được xử lý theo thứ tự nhập. Kỳ đầu tiên là 1.')
      if(skipped.length)warnings.push('Bỏ qua '+skipped.length+' mô hình không phù hợp. Xem lý do ở bảng cuối.')
      if(hold<3)warnings.push('Có ít hơn 3 kỳ kiểm tra. Thứ hạng có thể thay đổi nhiều khi thêm dữ liệu.')
      if(best.future.some(x=>x<0))warnings.push('Dự báo có giá trị âm. Nếu đây là nhu cầu, hãy bật giới hạn thấp nhất bằng 0.')
      const stats:[string,string][]=[
        ['Mô hình được chọn',best.name],['Huấn luyện / kiểm tra',(data.length-hold)+' / '+hold],
        ['Kỳ tới',nf(best.future[0])],['Tổng '+v.horizon+' kỳ',nf(sum(best.future))],
        ['MAE kiểm tra',nf(best.scores.mae)],['RMSE kiểm tra',nf(best.scores.rmse)],
      ]
      const extra=plan(mode,v,future,best.future,stats)
      const board={title:'Xếp hạng trên '+hold+' kỳ cuối',columns:['Mô hình','MAE','RMSE','WAPE (%)','sMAPE (%)','Bias'],rows:ranked.map(({name,scores:s})=>[name,s.mae,s.rmse,s.wape,s.smape,s.bias])}
      const forecast={title:'Dự báo theo kỳ',columns:['Kỳ',...ranked.map(r=>r.name)],rows:future.map((label,i)=>[label,...ranked.map(r=>r.future[i])])}
      const history={title:'Đối chiếu trên tập kiểm tra',columns:['Kỳ','Thực tế',...ranked.map(r=>r.name)],rows:test.map((x,i)=>[labels[data.length-hold+i],x,...ranked.map(r=>r.test[i])])}
      const tables:TableData[]=[...(extra?[extra]:[]),forecast,board,history]
      if(skipped.length)tables.push({title:'Mô hình đã bỏ qua',columns:['Mô hình','Lý do'],rows:skipped})
      const safe=forecast.rows.map(([label,...values])=>[/^[=+@-]/.test(String(label))?"'"+label:label,...values])
      return {stats,warnings,tables,forecast:{labels,data,future,hold,ranked},
        download:{filename:'forecast-'+mode+'.csv',blob:new Blob([toCsv(forecast.columns,safe)],{type:'text/csv;charset=utf-8'})}}
    },
  }
}
export const forecastSpecs:Record<string,ToolSpec>=Object.fromEntries((Object.keys(descriptions) as Mode[]).map(mode=>['forecast-'+mode,spec(mode)]))
