export const families = {
  baseline: {last:'Naïve · Kỳ gần nhất', mean:'Trung bình lịch sử', drift:'Drift · Biến động bình quân'},
  moving: {sma:'SMA · Trung bình trượt', wma:'WMA · Trọng số tuyến tính', median:'Trung vị trượt'},
  trend: {linear:'Hồi quy tuyến tính', exponential:'Xu hướng hàm mũ', log:'Xu hướng logarit', ar:'AR(1)', arima:'ARIMA(1,1,0) có hằng số'},
  smooth: {ses:'San bằng mũ đơn', holt:'Holt · Xu hướng tuyến tính', damped:'Holt · Xu hướng giảm dần'},
  seasonal: {repeat:'Naïve mùa vụ', phase:'Trung bình theo mùa', add:'Holt-Winters cộng', mult:'Holt-Winters nhân'},
  sparse: {croston:'Croston', sba:'Syntetos–Boylan (SBA)', tsb:'Teunter–Syntetos–Babai (TSB)'},
  ensemble: {blend:'Tổ hợp trung bình', robust:'Tổ hợp trung vị'},
}
export type Family=keyof typeof families
export const names:Record<string,string>=Object.assign({},...Object.values(families))
export type Settings={window:number;period:number;alpha:number;beta:number;gamma:number;phi:number;floor:boolean}
export const sum=(a:number[])=>a.reduce((s,x)=>s+x,0)
const avg=(a:number[])=>sum(a)/a.length
const median=(a:number[])=>{
  const b=[...a].sort((x,y)=>x-y)
  return (b[Math.floor((b.length-1)/2)]+b[Math.floor(b.length/2)])/2
}
function regression(x:number[],y:number[]){
  const center=avg(x),level=avg(y)
  let cross=0,squares=0
  for(let i=0;i<x.length;i++){
    cross+=(x[i]-center)*(y[i]-level)
    squares+=(x[i]-center)**2
  }
  const slope=squares?cross/squares:0
  return (v:number)=>level+slope*(v-center)
}

function project(id:string,a:number[],h:number,p:Settings):number[]{
  const n=a.length,last=a[n-1]
  const {window:w,period:m,alpha,beta,gamma,phi}=p
  const steps=(f:(step:number)=>number)=>Array.from({length:h},(_,i)=>f(i+1))
  const constant=(x:number)=>Array<number>(h).fill(x)
  if(!n)throw Error('Thiếu dữ liệu lịch sử.')
  if(id==='last')return constant(last)
  if(id==='mean')return constant(avg(a))
  if(n<2)throw Error('Cần ít nhất hai kỳ huấn luyện.')
  if(id==='drift')return steps(k=>last+k*(last-a[0])/(n-1))
  if(Object.hasOwn(families.moving,id)){
    if(n<w)throw Error('Cửa sổ dài hơn tập huấn luyện.')
    const tail=a.slice(-w)
    return steps(()=>{
      const v=id==='median'?median(tail):id==='wma'?sum(tail.map((x,i)=>x*(i+1)))*2/(w*(w+1)):avg(tail)
      tail.shift()
      tail.push(v)
      return v
    })
  }
  if(id==='linear'||id==='exponential'||id==='log'){
    if(id==='exponential'&&a.some(x=>x<=0))throw Error('Xu hướng hàm mũ cần mọi giá trị dương.')
    const time=(i:number)=>id==='log'?Math.log(i):i
    const fit=regression(a.map((_,i)=>time(i+1)),id==='exponential'?a.map(Math.log):a)
    return steps(k=>id==='exponential'?Math.exp(fit(n+k)):fit(time(n+k)))
  }
  if(id==='ar'||id==='arima'){
    const values=id==='ar'?a:a.slice(1).map((x,i)=>x-a[i])
    if(values.length<4)throw Error('Cần ít nhất '+(id==='ar'?4:5)+' kỳ huấn luyện.')
    const fit=regression(values.slice(0,-1),values.slice(1))
    let state=values[values.length-1],level=last
    return steps(()=>{
      state=fit(state)
      level=id==='ar'?state:level+state
      return level
    })
  }
  if(Object.hasOwn(families.smooth,id)){
    let level=a[0],trend=id==='ses'?0:a[1]-a[0]
    const decay=id==='damped'?phi:1
    for(const x of a.slice(1)){
      const old=level
      level=alpha*x+(1-alpha)*(level+decay*trend)
      if(id!=='ses')trend=beta*(level-old)+(1-beta)*decay*trend
    }
    return steps(()=>{trend*=decay;level+=trend;return level})
  }
  if(Object.hasOwn(families.seasonal,id)){
    if(id==='repeat'&&n<m)throw Error('Cần thêm '+(m-n)+' kỳ huấn luyện để đủ một mùa ('+m+' kỳ).')
    if(id==='repeat')return steps(k=>a[n-m+(k-1)%m])
    if(n<2*m)throw Error('Cần thêm '+(2*m-n)+' kỳ huấn luyện để đủ hai mùa ('+(2*m)+' kỳ).')
    if(id==='phase'){
      const totals=Array<number>(m).fill(0),counts=[...totals]
      a.forEach((x,i)=>{totals[i%m]+=x;counts[i%m]++})
      return steps(k=>{const j=(n+k-1)%m;return totals[j]/counts[j]})
    }
    const mult=id==='mult'
    if(mult&&a.some(x=>x<=0))throw Error('Holt-Winters nhân cần mọi giá trị dương.')
    let level=avg(a.slice(0,m)),trend=(avg(a.slice(m,2*m))-level)/m
    const season=a.slice(0,m).map(x=>mult?x/level:x-level)
    for(let i=m;i<n;i++){
      const prev=level,s=season[i%m]
      level=alpha*(mult?a[i]/s:a[i]-s)+(1-alpha)*(level+trend)
      if(mult&&level<=0)throw Error('Mức nền không dương. Hãy thử Holt-Winters cộng.')
      trend=beta*(level-prev)+(1-beta)*trend
      season[i%m]=gamma*(mult?a[i]/level:a[i]-level)+(1-gamma)*s
    }
    return steps(k=>{
      const s=season[(n+k-1)%m]
      return mult?(level+k*trend)*s:level+k*trend+s
    })
  }
  if(Object.hasOwn(families.sparse,id)){
    if(a.some(x=>x<0))throw Error('Nhu cầu gián đoạn không nhận số âm.')
    const start=a.findIndex(x=>x>0)
    if(start<0)return constant(0)
    let size=a[start],gap=start+1,prob=1/gap,prior=start
    for(let i=start+1;i<n;i++){
      prob=beta*Number(a[i]>0)+(1-beta)*prob
      if(a[i]>0){
        size=alpha*a[i]+(1-alpha)*size
        gap=alpha*(i-prior)+(1-alpha)*gap
        prior=i
      }
    }
    return constant(id==='tsb'?size*prob:size/gap*(id==='sba'?1-alpha/2:1))
  }
  if(id==='blend'||id==='robust'){
    const members=['last','linear','ses'].map(key=>project(key,a,h,p))
    return steps(k=>(id==='blend'?avg:median)(members.map(row=>row[k-1])))
  }
  throw Error('Mô hình không tồn tại.')
}

export function predict(id:string,a:number[],h:number,p:Settings){
  const out=project(id,a,h,p)
  if(out.some(x=>!Number.isFinite(x)))throw Error('Dự báo vượt phạm vi số. Hãy giảm số kỳ hoặc đổi mô hình.')
  return p.floor?out.map(x=>Math.max(0,x)):out
}
export function errors(actual:number[],pred:number[]){
  const delta=pred.map((x,i)=>x-actual[i])
  const absolute=sum(delta.map(Math.abs)),scale=sum(actual.map(Math.abs))
  return {
    mae:absolute/actual.length,
    rmse:Math.sqrt(avg(delta.map(x=>x*x))),
    wape:scale?100*absolute/scale:null,
    smape:avg(delta.map((x,i)=>200*Math.abs(x)/(Math.abs(actual[i])+Math.abs(pred[i])||1))),
    bias:avg(delta),
  }
}
export type Metric='mae'|'rmse'|'smape'
export type Candidate={id:string;name:string;test:number[];future:number[];scores:ReturnType<typeof errors>}
export function compare(ids:string[],a:number[],hold:number,h:number,p:Settings,metric:Metric){
  if(hold<1||hold>a.length-2)throw Error('Hãy giữ ít nhất 1 kỳ kiểm tra và 2 kỳ huấn luyện.')
  const train=a.slice(0,-hold),actual=a.slice(-hold)
  const ranked:Candidate[]=[],skipped:string[][]=[]
  for(const id of ids){
    try{
      const test=predict(id,train,hold,p)
      const scores=errors(actual,test)
      if(!Object.values(scores).every(x=>x===null||Number.isFinite(x)))throw Error('Sai số vượt phạm vi số.')
      const future=predict(id,a,h,p)
      ranked.push({id,name:names[id],test,future,scores})
    }catch(e){skipped.push([names[id],(e as Error).message])}
  }
  if(!ranked.length)throw Error([...new Set(skipped.map(x=>x[1]))].join(' '))
  ranked.sort((x,y)=>x.scores[metric]-y.scores[metric])
  return {ranked,skipped}
}
