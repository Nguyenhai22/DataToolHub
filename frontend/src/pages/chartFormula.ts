type Row = string[]
type Value = string | number | boolean | null
type Expression = (row: Row)=>Value
type Token =
  | {kind:'number';value:number}
  | {kind:'column'|'word'|'symbol'|'text';value:string}
  | {kind:'end'}

const numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const finite=(value:number)=>Number.isFinite(value)?value:NaN
const error=(value:Value)=>typeof value==='number'&&!Number.isFinite(value)
const asNumber=(value:Value):number=>typeof value==='number'?value:typeof value==='boolean'?Number(value):typeof value==='string'&&numeric.test(value.trim())?finite(Number(value)):NaN
const asText=(value:Value)=>value===null?'':typeof value==='boolean'?(value?'TRUE':'FALSE'):String(value)
const truth=(value:Value)=>typeof value==='string'&&!numeric.test(value.trim())
  ? !['','FALSE'].includes(value.trim().toUpperCase())
  : !!asNumber(value)
export const columnReference=(name:string,index:number,headers:string[])=>name&&headers.indexOf(name)===headers.lastIndexOf(name)?'['+name.replaceAll(']',']]')+']':'C'+(index+1)

function tokenize(raw:string):Token[] {
  const tokens:Token[]=[]
  let rest=raw.trim().replace(/^=\s*/,'')
  while(rest.length) {
    const text=rest.trimStart()
    if(!text) break
    const column=text.match(/^\[(?:[^\]]|\]\])+\]/)
    const literal=text.match(/^"(?:[^"]|"")*"/)
    const number=text.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i)
    const word=text.match(/^[A-Za-z_][A-Za-z_0-9]*(?:\.[A-Za-z_][A-Za-z_0-9]*)*/)
    const symbol=text.match(/^(?:<=|>=|<>|!=|==|[+\-*/^%(),;&=<>])/)
    if(column) tokens.push({kind:'column',value:column[0].slice(1,-1).replaceAll(']]',']')})
    else if(literal) tokens.push({kind:'text',value:literal[0].slice(1,-1).replaceAll('""','"')})
    else if(number) tokens.push({kind:'number',value:Number(number[0])})
    else if(word) tokens.push({kind:'word',value:word[0].toUpperCase()})
    else if(symbol) tokens.push({kind:'symbol',value:symbol[0]})
    else throw new Error('Ký tự không hợp lệ trong công thức: “'+text[0]+'”.')
    rest=text.slice((column??literal??number??word??symbol)![0].length)
  }
  return [...tokens,{kind:'end'}]
}

const math:Record<string,(a:number,b:number)=>number>={
  '+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>b===0?NaN:a/b,
  '^':(a,b)=>a**b,'%':(a,b)=>b===0?NaN:a%b,
}
const comparisons:Record<string,(n:number)=>boolean>={
  '=':n=>n===0,'==':n=>n===0,'<>':n=>n!==0,'!=':n=>n!==0,'<':n=>n<0,'>':n=>n>0,'<=':n=>n<=0,'>=':n=>n>=0,
}
function operate(operator:string,a:Value,b:Value):Value {
  if(error(a)||error(b)) return NaN
  if(operator==='&') return asText(a)+asText(b)
  const x=asNumber(a), y=asNumber(b)
  if(Object.prototype.hasOwnProperty.call(comparisons,operator)) {
    return comparisons[operator](Number.isFinite(x)&&Number.isFinite(y)?Math.sign(x-y):asText(a).localeCompare(asText(b),'vi',{sensitivity:'accent'}))
  }
  return finite(math[operator](x,y))
}
type Fn={min:number;max:number;run:(values:Value[])=>Value}
const fn=(min:number,max:number,run:Fn['run']):Fn=>({min,max,run})
const numbers=(values:Value[])=>values.map(asNumber).filter(Number.isFinite)
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0)
const average=(values:number[])=>sum(values)/values.length
const rounding=(a:number,d:number,mode:'round'|'up'|'down')=>{
  if(!Number.isInteger(d)||Math.abs(d)>12) return NaN
  const factor=10**d, scaled=Math.abs(a)*factor
  const integer=mode==='up'?Math.ceil(scaled):mode==='down'?Math.floor(scaled):Math.round(scaled+Number.EPSILON*scaled)
  return Math.sign(a)*integer/factor
}
const takeText=(value:Value,start:number,length:number)=>{
  if(!Number.isInteger(start)||!Number.isInteger(length)||start<0||length<0) return NaN
  return Array.from(asText(value)).slice(start,start+length).join('')
}
const functions:Record<string,Fn>={
  SUM:fn(1,30,values=>sum(numbers(values))),
  AVERAGE:fn(1,30,values=>average(numbers(values))),
  COUNT:fn(1,30,values=>numbers(values).length),
  COUNTA:fn(1,30,values=>values.filter(value=>value!==null&&value!=='').length),
  MIN:fn(1,30,values=>Math.min(...numbers(values))),
  MAX:fn(1,30,values=>Math.max(...numbers(values))),
  MEDIAN:fn(1,30,values=>{
    const a=numbers(values).sort((x,y)=>x-y)
    const i=(a.length-1)/2
    return (a[Math.floor(i)]+a[Math.ceil(i)])/2
  }),
  'STDEV.S':fn(2,30,values=>{
    const a=numbers(values)
    if(a.length<2) return NaN
    const avg=average(a)
    return Math.sqrt(sum(a.map(x=>(x-avg)**2))/(a.length-1))
  }),
  ABS:fn(1,1,([a])=>Math.abs(asNumber(a))),
  INT:fn(1,1,([a])=>Math.floor(asNumber(a))),
  SQRT:fn(1,1,([a])=>Math.sqrt(asNumber(a))),
  POWER:fn(2,2,([a,b])=>asNumber(a)**asNumber(b)),
  MOD:fn(2,2,([a,b])=>{const x=asNumber(a),y=asNumber(b);return x-y*Math.floor(x/y)}),
  ROUND:fn(1,2,([a,d=0])=>rounding(asNumber(a),asNumber(d),'round')),
  ROUNDUP:fn(1,2,([a,d=0])=>rounding(asNumber(a),asNumber(d),'up')),
  ROUNDDOWN:fn(1,2,([a,d=0])=>rounding(asNumber(a),asNumber(d),'down')),
  AND:fn(1,30,values=>values.every(truth)),
  OR:fn(1,30,values=>values.some(truth)),
  NOT:fn(1,1,([a])=>!truth(a)),
  ISNUMBER:fn(1,1,([a])=>Number.isFinite(asNumber(a))),
  ISBLANK:fn(1,1,([a])=>a===null||a===''),
  VALUE:fn(1,1,([a])=>asNumber(a)),
  TRIM:fn(1,1,([a])=>asText(a).trim().replace(/ +/g,' ')),
  UPPER:fn(1,1,([a])=>asText(a).toLocaleUpperCase('vi')),
  LOWER:fn(1,1,([a])=>asText(a).toLocaleLowerCase('vi')),
  LEN:fn(1,1,([a])=>Array.from(asText(a)).length),
  LEFT:fn(1,2,([a,n=1])=>takeText(a,0,asNumber(n))),
  RIGHT:fn(1,2,([a,n=1])=>{
    const length=asNumber(n),text=Array.from(asText(a))
    return takeText(a,Math.max(0,text.length-length),length)
  }),
  MID:fn(3,3,([a,start,n])=>takeText(a,asNumber(start)-1,asNumber(n))),
  CONCAT:fn(1,30,values=>values.map(asText).join('')),
  SUBSTITUTE:fn(3,3,([a,from,to])=>asText(from)===''?asText(a):asText(a).replaceAll(asText(from),()=>asText(to))),
}

export const formulaGroups=[
  {name:'Tính tổng hợp',functions:['SUM','AVERAGE','COUNT','COUNTA','MIN','MAX','MEDIAN','STDEV.S']},
  {name:'Tính số',functions:['ROUND','ROUNDUP','ROUNDDOWN','ABS','INT','SQRT','POWER','MOD','VALUE']},
  {name:'Điều kiện',functions:['IF','IFERROR','AND','OR','NOT','ISBLANK','ISNUMBER']},
  {name:'Văn bản',functions:['TRIM','UPPER','LOWER','LEN','LEFT','RIGHT','MID','CONCAT','SUBSTITUTE']},
]
export function formulaTemplate(name:string,a:string,b:string,text:string) {
  if(name==='IF') return 'IF('+a+' >= '+b+', "Đạt", "Không đạt")'
  if(name==='IFERROR') return 'IFERROR('+a+' / '+b+', 0)'
  if(name==='ROUND'||name==='ROUNDUP'||name==='ROUNDDOWN') return name+'('+a+', 2)'
  if(name==='AND'||name==='OR') return name+'('+a+' > 0, '+b+' > 0)'
  if(name==='NOT') return 'NOT('+a+' = 0)'
  if(name==='LEFT'||name==='RIGHT') return name+'('+text+', 3)'
  if(name==='MID') return 'MID('+text+', 2, 3)'
  if(name==='SUBSTITUTE') return 'SUBSTITUTE('+text+', "-", " ")'
  if(name==='CONCAT') return 'CONCAT('+text+', "-", '+a+')'
  if(['TRIM','UPPER','LOWER','LEN','ISBLANK'].includes(name)) return name+'('+text+')'
  if(['ABS','INT','SQRT','VALUE','ISNUMBER'].includes(name)) return name+'('+a+')'
  return name+'('+a+', '+b+')'
}

export function compileFormula(raw:string,headers:string[]):Expression {
  if(!raw.trim()||raw.length>500) throw new Error('Nhập công thức từ 1 đến 500 ký tự.')
  const tokens=tokenize(raw)
  let position=0
  const peek=()=>tokens[position]
  function take(symbol:string) {
    const token=peek()
    if(token.kind!=='symbol'||token.value!==symbol) return false
    position++
    return true
  }
  function expect(symbol:string) {
    if(!take(symbol)) throw new Error('Thiếu dấu “'+symbol+'” trong công thức.')
  }
  function readColumn(index:number):Expression {
    if(index<0||index>=headers.length) throw new Error('Tham chiếu cột không tồn tại.')
    return row=>row[index]===''||row[index]===undefined?null:row[index]
  }
  function atom():Expression {
    const token=peek()
    if(take('(')) {
      const expr=comparison()
      expect(')')
      return expr
    }
    if(token.kind==='number'||token.kind==='text') {
      position++
      if(token.kind==='number'&&!Number.isFinite(token.value)) throw new Error('Hằng số nằm ngoài phạm vi số hỗ trợ.')
      return ()=>token.value
    }
    if(token.kind==='column') {
      position++
      const first=headers.indexOf(token.value)
      if(first<0) throw new Error('Không tìm thấy cột “'+token.value+'”.')
      if(first!==headers.lastIndexOf(token.value)) throw new Error('Tên cột “'+token.value+'” bị trùng. Hãy chèn cột theo số thứ tự.')
      return readColumn(first)
    }
    if(token.kind==='word') {
      position++
      const name=token.value
      if(/^C\d+$/.test(name)) return readColumn(Number(name.slice(1))-1)
      if(name==='TRUE'||name==='FALSE') return ()=>name==='TRUE'
      const special=name==='IF'||name==='IFERROR'
      const functionInfo=Object.prototype.hasOwnProperty.call(functions,name)?functions[name]:undefined
      if(!special&&!functionInfo) throw new Error('Hàm “'+name+'” chưa được hỗ trợ.')
      expect('(')
      const args=[comparison()]
      while(take(',')||take(';')) args.push(comparison())
      expect(')')
      const min=name==='IF'?3:name==='IFERROR'?2:functionInfo!.min
      const max=special?min:functionInfo!.max
      if(args.length<min||args.length>max) throw new Error('Số đối số của '+name+' chưa đúng.')
      if(name==='IF') return row=>{const test=args[0](row);return error(test)?NaN:args[truth(test)?1:2](row)}
      if(name==='IFERROR') return row=>{const value=args[0](row);return error(value)?args[1](row):value}
      return row=>{
        const values=args.map(expr=>expr(row))
        if(values.some(error)) return NaN
        const value=functionInfo!.run(values)
        return typeof value==='number'?finite(value):value
      }
    }
    throw new Error('Cần một giá trị, tên cột trong dấu [ ] hoặc một hàm.')
  }
  function unary():Expression {
    if(take('+')) { const expr=unary();return row=>asNumber(expr(row)) }
    if(take('-')) { const expr=unary();return row=>-asNumber(expr(row)) }
    const left=atom()
    if(!take('^')) return left
    const right=unary()
    return row=>operate('^',left(row),right(row))
  }
  function chain(next:()=>Expression,operators:string[]):Expression {
    let expr=next()
    while(true) {
      const token=peek()
      if(token.kind!=='symbol'||!operators.includes(token.value)) return expr
      position++
      const left=expr,right=next()
      expr=row=>operate(token.value,left(row),right(row))
    }
  }
  const additive=()=>chain(()=>chain(unary,['*','/','%']),['+','-'])
  const concatenate=()=>chain(additive,['&'])
  const comparison=()=>chain(concatenate,Object.keys(comparisons))
  const expression=comparison()
  if(peek().kind!=='end') throw new Error('Còn ký tự hoặc biểu thức chưa được xử lý.')
  return expression
}

export function calculateColumn(raw:string,headers:string[],rows:Row[]) {
  const expression=compileFormula(raw,headers)
  let missing=0
  const values=rows.map(row=>{
    const result=expression(row)
    if(result===null||result===''||error(result)) { missing++;return '' }
    return asText(result)
  })
  return {values,missing}
}
