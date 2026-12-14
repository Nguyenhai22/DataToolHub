import type {Field,Result} from '../types'

export const repairField:Field={
  name:'repair',type:'checkbox',label:'Sửa lỗi cú pháp trước khi định dạng',
  hint:'Xem lại bản đề xuất trước khi dùng. Bỏ chọn để chỉ định dạng.'
}
export function review(original:string,changes:string[],warnings:string[]=[]):Partial<Result>{
  if(!changes.length)return warnings.length?{warnings}:{}
  return {correction:{original,changes:[...new Set(changes)]},warnings}
}

const sqlWords:Record<string,string>={
  SELCT:'SELECT',SELET:'SELECT',SLECT:'SELECT',SELEC:'SELECT',SELETC:'SELECT',SELLECT:'SELECT',SELCET:'SELECT',SLEECT:'SELECT',SELECTT:'SELECT',
  FORM:'FROM',FRM:'FROM',FOM:'FROM',FRO:'FROM',FROMM:'FROM',
  WHRE:'WHERE',WERE:'WHERE',WHER:'WHERE',WHEER:'WHERE',WEHRE:'WHERE',WHREE:'WHERE',
  GORUP:'GROUP',GRUOP:'GROUP',GROP:'GROUP',GRUP:'GROUP',GROPU:'GROUP',
  ODER:'ORDER',ORDRE:'ORDER',ORER:'ORDER',OREDR:'ORDER',HVAING:'HAVING',HAVNG:'HAVING',
  JION:'JOIN',JONI:'JOIN',JOIIN:'JOIN',JOIM:'JOIN',INER:'INNER',LETF:'LEFT',RIGTH:'RIGHT',
  DISTICT:'DISTINCT',DISTNCT:'DISTINCT',DISTINC:'DISTINCT',DISITNCT:'DISTINCT',
  LIMT:'LIMIT',LIIMT:'LIMIT',DECS:'DESC',ASCC:'ASC',ADN:'AND',ANND:'AND',
  ISERT:'INSERT',INSRT:'INSERT',INSET:'INSERT',UPDTE:'UPDATE',UPADTE:'UPDATE',DELET:'DELETE',
  VALEUS:'VALUES',VALUSE:'VALUES',VLAUES:'VALUES',UNOIN:'UNION',UNIOIN:'UNION',
  GROUPBY:'GROUP BY',ORDERBY:'ORDER BY',LEFTJOIN:'LEFT JOIN',RIGHTJOIN:'RIGHT JOIN',INNERJOIN:'INNER JOIN',
}
const daxFunctions:Record<string,string>={
  SUMM:'SUM',SMU:'SUM',SUMXX:'SUMX',SMUX:'SUMX',SUN:'SUM',
  CALCULTE:'CALCULATE',CALCULAT:'CALCULATE',CALCUALTE:'CALCULATE',CACULATE:'CALCULATE',CALCLUATE:'CALCULATE',
  CALCUATE:'CALCULATE',CALCULATEE:'CALCULATE',CALCULATETABEL:'CALCULATETABLE',FILTR:'FILTER',FILER:'FILTER',FITLER:'FILTER',FLITER:'FILTER',
  DIVDE:'DIVIDE',DIVIED:'DIVIDE',DIVID:'DIVIDE',DVIDE:'DIVIDE',DVIIDE:'DIVIDE',
  AVERGE:'AVERAGE',AVARAGE:'AVERAGE',AVG:'AVERAGE',AVRAGE:'AVERAGE',DISTICTCOUNT:'DISTINCTCOUNT',
  DISCTINCTCOUNT:'DISTINCTCOUNT',DISTINCTCOUT:'DISTINCTCOUNT',COUNTROW:'COUNTROWS',COUNTROSW:'COUNTROWS',
  COUTN:'COUNT',COUNTT:'COUNT',IFF:'IF',SWICH:'SWITCH',SWTICH:'SWITCH',ISBALNK:'ISBLANK',BLANKK:'BLANK',
  RELAED:'RELATED',SELCTEDVALUE:'SELECTEDVALUE',VLAUES:'VALUES',VALUSE:'VALUES',SUMARIZE:'SUMMARIZE',
}
type Token={raw:string;value:string;at:number;kind:'word'|'symbol'|'protected'|'trivia'}
const punct:Record<string,string>={'（':'(','）':')','，':',','；':';','＝':'=','＜':'<','＞':'>','≥':'>=','≤':'<=','≠':'<>','＋':'+','＊':'*','−':'-','÷':'/','×':'*','！':'!','［':'[','］':']'}
const isWord=(s:string)=>/^[\p{L}\p{N}_@$#]/u.test(s)
function scan(src:string,dax:boolean,dialect:string,changes:string[]){
  const tokens:Token[]=[]
  let i=0
  const mysql=['mysql','mariadb'].includes(dialect)
  const word=/[\p{L}\p{M}\p{N}_@$#]+/uy
  const space=/\s+/y
  const dollar=/\$(?:[A-Za-z_]\w*)?\$/y
  while(i<src.length){
    const at=i,c=src[i],n=src[i+1]
    const put=(kind:Token['kind'],value=src.slice(at,i))=>tokens.push({kind,at,value,raw:src.slice(at,i)})
    space.lastIndex=i
    if(space.test(src)){i=space.lastIndex;put('trivia');continue}
    if(src.startsWith('--',i)||(dax&&src.startsWith('//',i))||(mysql&&c==='#')){
      const end=src.indexOf('\n',i)
      i=end<0?src.length:end;put('trivia');continue
    }
    if(c==='/'&&n==='*'){
      i+=2
      let depth=1
      while(i<src.length&&depth){
        if(src.startsWith('*/',i)){depth--;i+=2}
        else if(src.startsWith('/*',i)&&['postgresql','transactsql'].includes(dialect)){depth++;i+=2}
        else i++
      }
      if(depth)throw Error('Chú thích /* chưa kết thúc. Hãy bổ sung */ ở vị trí mong muốn.')
      put('trivia');continue
    }
    dollar.lastIndex=i
    const tag=!dax&&c==='$'&&dollar.exec(src)
    if(tag){
      const end=src.indexOf(tag[0],dollar.lastIndex)
      if(end<0)throw Error('Thiếu dấu đóng '+tag[0])
      i=end+tag[0].length;put('protected');continue
    }
    const bracket=c==='['||c==='［'
    if(bracket||"'\"“‘\u0060".includes(c)){
      const close=bracket?(c==='['?']':'］'):c==='“'?'”':c==='‘'?'’':c
      const quote=bracket?'[':c==='“'?'"':c==='‘'?"'":c
      const endQuote=bracket?']':quote
      let closed=false
      i++
      while(i<src.length){
        if(src[i]===close){
          if(src[i+1]===close){i+=2;continue}
          closed=true;break
        }
        if(src[i]==='\\'&&!dax&&(mysql||dialect==='bigquery'||(dialect==='postgresql'&&/[eE]/.test(src[at-1]??''))))i++
        i++
      }
      if(i>src.length)throw Error('Chuỗi kết thúc bằng dấu gạch chéo ngược. Hãy kiểm tra ký tự cuối.')
      let body=src.slice(at+1,i)
      if(closed)i++
      if(!closed&&/[\r\n]/.test(body))throw Error('Chuỗi hoặc tên chưa đóng qua nhiều dòng. Hãy kiểm tra vị trí '+(at+1)+'.')
      let suffix=''
      if(!closed){
        if(bracket&&dax){
          const tail=body.match(/[)};,\s]+$/)?.[0]??''
          if(tail){i-=tail.length;body=body.slice(0,-tail.length)}
        }else if(!dax&&body.endsWith(';')){suffix=';';body=body.slice(0,-1)}
        else if(dax&&body.endsWith(')')){const tail=body.match(/\)+$/)![0];i-=tail.length;body=body.slice(0,-tail.length)}
        changes.push('Bổ sung dấu đóng '+endQuote)
      }
      if(quote!==c){
        changes.push('Chuẩn hóa dấu nháy hoặc ngoặc toàn chiều rộng')
        body=body.split(endQuote).join(endQuote+endQuote)
      }
      put('protected',quote+body+endQuote+suffix);continue
    }
    word.lastIndex=i
    if(word.test(src)){i=word.lastIndex;put('word');continue}
    i++
    if(punct[c])changes.push('Chuẩn hóa ký tự '+c+' → '+punct[c])
    put('symbol',punct[c]??c)
  }
  return tokens
}

export function repairCode(src:string,dax=false,dialect='sql'){
  const changes:string[]=[]
  const all=scan(src,dax,dialect,changes)
  const list=all.filter(t=>t.kind!=='trivia')
  const stack:string[]=[]
  const regional=dax&&list.some(t=>t.value===';')
  const openers:number[]=[]
  const missing=new Set<number>()
  let unmatched=0
  if(!dax)for(let j=list.length-1;j>=0;j--){
    if(list[j].value===';')unmatched=0
    if(list[j].value===')')unmatched++
    if(list[j].value==='('){
      if(unmatched)unmatched--
      else missing.add(j)
    }
  }
  let clause=''
  let variable=''
  const replace=(t:Token,value:string,explanation?:string)=>{
    changes.push(explanation??(t.value+' → '+value))
    t.value=value
  }
  for(let i=0;i<list.length;i++){
    const t=list[i],prev=list[i-1],next=list[i+1]
    const before=prev?.value.toUpperCase()??'',after=next?.value.toUpperCase()??''
    const u=t.value.toUpperCase()
    if(t.kind==='word'&&before!=='.'&&after!=='.'){
      if(dax){
        if(after==='('&&Object.hasOwn(daxFunctions,u))replace(t,daxFunctions[u])
        else if(['RETUN','RETRUN','RETUR','REUTRN'].includes(u)&&clause==='VAR')replace(t,'RETURN')
        else if(u==='VAR'){
          clause='VAR'
          variable=after
        }else if(u==='RETURN')clause='RETURN'
        else if(clause==='VAR'&&u===variable&&before===')'&&!stack.length&&prev&&
          /\n/.test(src.slice(prev.at+prev.raw.length,t.at))&&!next)replace(t,'RETURN '+t.value,'Thêm RETURN trước biến kết quả')
        else if(['AND','OR'].includes(u)&&after!=='('&&before&&after&& !['=','(',','].includes(before))replace(t,u==='AND'?'&&':'||')
      }else{
        const fix=Object.hasOwn(sqlWords,u)?sqlWords[u]:''
        const start=!prev||[';','(','UNION','ALL'].includes(before)
        const operand=before&& !['SELECT',',','AS','(','=','AND','OR','WHERE','ON','BY','FROM','JOIN','UPDATE','SET','INTO'].includes(before)
        if(fix&&(
          (['SELECT','INSERT','UPDATE','DELETE'].includes(fix)&&start)||
          (fix==='DISTINCT'&&before==='SELECT')||
          (['GROUP','ORDER'].includes(fix)&&after==='BY')||
          (['LEFT','RIGHT','INNER'].includes(fix)&&after==='JOIN')||
          (fix==='FROM'&&(clause==='SELECT'||before==='DELETE')&&(operand||before===',')&&next&&(isWord(after)||next.kind==='protected'||after==='(')&& !['FROM','AS','WHERE','ORDER','GROUP'].includes(after))||
          (fix==='VALUES'&&after==='(')||
          (fix==='LIMIT'&&operand&&/^\d/.test(after))||
          (['DESC','ASC'].includes(fix)&&clause==='ORDER'&&operand)||
          (['JOIN','LEFT JOIN','RIGHT JOIN','INNER JOIN','WHERE','HAVING','AND','UNION','ORDER BY','GROUP BY'].includes(fix)&&operand&&clause&&after&& !['=',',','FROM','AS','WHERE',';'].includes(after))
        ))replace(t,fix)
        if(['SELECT','FROM','WHERE','GROUP','ORDER','HAVING','SET','ON','DELETE'].includes(t.value.toUpperCase()))clause=t.value.toUpperCase()
        if(['GROUP','ORDER'].includes(u)&&['BI','YB','BYY'].includes(after)&&list[i+2])replace(next,'BY')
        if(['GROUP','ORDER'].includes(u)&&['GROUP','ORDER'].includes(clause)&&operand&&
          next?.kind==='word'&&!['BY','BI','YB','BYY','FROM','AS','WHERE','LIMIT','GROUP','ORDER','HAVING','ROWS','RANGE','ASC','DESC'].includes(after)&&
          before!=='WITHIN'&&before!=='PARTITION')replace(t,u+' BY','Thêm BY sau '+u)
      }
    }
    if(!dax&&['FROM','WHERE','GROUP','ORDER','HAVING'].includes(t.value.toUpperCase())){
      if(prev?.value===',')replace(prev,'','Bỏ dấu phẩy thừa')
      let count=0
      while(openers.length&&missing.has(openers[openers.length-1])){
        const start=openers[openers.length-1]
        if(list[start+1]?.value.toUpperCase()==='SELECT'||list[start-1]?.value.toUpperCase()==='EXTRACT')break
        openers.pop();stack.pop();count++
      }
      if(count)replace(t,')'.repeat(count)+' '+t.value,'Đóng ngoặc trước '+t.value)
    }
    if(regional&&t.value===','&&prev&&next&&/^\d+$/.test(before)&&/^\d+$/.test(after)&&prev.at+prev.raw.length===t.at&&next.at===t.at+1){
      replace(t,'.','Đổi dấu phẩy thập phân thành dấu chấm')
    }
    if(dax&&stack.length){
      const call=list[openers[openers.length-1]-1]?.value.toUpperCase()
      const common=['IF','IFERROR','DIVIDE','SUMX','FILTER','CALCULATE','SWITCH','ROUND','DATE','AND','OR','COALESCE']
      if(t.value===';')replace(t,',','Chuẩn hóa dấu phân cách đối số thành dấu phẩy')
      if(common.includes(call)&&t.value===','&&[',',';'].includes(after)&&!['IF','SWITCH'].includes(call)){
        replace(t,'','Bỏ dấu phẩy lặp')
      }
      if(prev&&common.includes(call)){
        const literal=(token:Token)=>/^(?:\d+$|\[|")/.test(token.value)
        const space=src.slice(prev.at+prev.raw.length,t.at)
        if((literal(prev)||before===')')&&literal(t)&&/^\s+$/.test(space)){
          // Attach the missing separator to the preceding token, outside literals.
          replace(prev,prev.value+',','Thêm dấu phẩy giữa hai đối số')
        }
      }
    }
    const symbol=t.value
    if(symbol==='('||(dax&&symbol==='{')){
      stack.push(symbol==='('?')':'}')
      openers.push(i)
    }
    if(symbol===')'||(dax&&symbol==='}')){
      openers.pop()
      const close=stack.pop()
      if(!close)replace(t,'','Loại dấu đóng thừa '+symbol)
      else if(close!==symbol)replace(t,close)
    }
    if(symbol===','&&(!next||after===')'||after==='}'||(!dax&&[',','FROM','WHERE','ORDER','GROUP','HAVING','LIMIT',';'].includes(after)))){
      replace(t,'','Bỏ dấu phẩy thừa')
    }
    if(!dax&&symbol===';'){
      if(stack.length){replace(t,stack.reverse().join('')+';','Đóng ngoặc trước dấu chấm phẩy');stack.length=0;openers.length=0}
      clause=''
    }
    if(!next||t.kind!=='symbol'||next.kind!=='symbol')continue
    const pair=symbol+next.value
    const replacement=pair==='=<'?'<=':pair==='=>'&&(dax||['sql','mysql','mariadb','transactsql','sqlite'].includes(dialect))?'>=':
      pair==='!='&&dax?'<>':pair==='=='&&!dax&&dialect!=='sqlite'?'=':
      ['>=','<=','<>','!='].includes(pair)&&next.at>t.at+1?pair:''
    if(replacement&&before!=='<'&&list[i+2]?.value!=='>'&&src.slice(t.at+1,next.at).trim()===''){
      replace(t,replacement,pair+' → '+replacement);next.value='';i++
    }
  }
  if(stack.length){
    const last=[...list].reverse().find(t=>t.value)
    if(last){
      if(last.value===',')last.value=''
      last.value+=stack.reverse().join('')
      changes.push('Bổ sung '+stack.length+' dấu đóng ngoặc')
    }
  }
  return {code:all.map(t=>t.value).join(''),changes}
}
