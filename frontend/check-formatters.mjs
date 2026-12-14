import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true},appType:'custom'})
try {
  const {specs}=await server.ssrLoadModule('/src/tools/index.ts')
  const {initialValues}=await server.ssrLoadModule('/src/tools/sampleValues.ts')
  const run=(lang,input,options={})=>{
    const spec=specs[lang+'-formatter']
    return spec.run({...initialValues(spec),[{sql:'sql',dax:'code',json:'text'}[lang]]:input,...options})
  }
  const sql=run('sql',"selct id,, sum(price), form sales whre qty => 2 orderby id desc;")
  assert.match(sql.text.replace(/\s+/g,' '),/SELECT id, SUM\s*\(\s*price\s*\) FROM sales WHERE qty >= 2 ORDER BY id DESC;/i)
  assert.ok(sql.correction.original.startsWith('selct'))
  assert.match(run('sql','selct sum(qty frm sales;').text.replace(/\s/g,''),/SELECTSUM\(qty\)FROMsales;/i)
  assert.match(run('sql','select a from t where a =< 5)').text,/a <= 5/)
  assert.match(run('sql',"SELECT 'whre == selct', a FROM t -- form == \n WHERE name = 'O''Brien'").text,/'whre == selct'/)
  for(const s of ["SELECT 'a,,b' FROM t","select form from t","select t.whre from t","select name from t where val <> '“quote”'","select $tag$selct ( whre$tag$ from t"]){
    assert.equal(run('sql',s,{dialect:'postgresql'}).correction,undefined,s)
  }
  assert.equal(run('sql','selct x frm t',{repair:false}).correction,undefined)
  assert.match(run('sql','SELECT region, SUM(qty) FROM t GROUP region ORDER region').text.replace(/\s+/g,' '),/GROUP BY region ORDER BY region/i)
  assert.match(run('sql',"SELECT * FROM t WHERE name = 'Linh").text,/'Linh'/)
  assert.equal(run('sql','SELECT a FROM t WHERE a <=> b',{dialect:'mysql'}).correction,undefined)
  const dax=run('dax','Test = CALCULTE(SUMM(Sales[Qty]); Sales[Type] != “A”')
  assert.match(dax.text.replace(/\s/g,''),/CALCULATE\(SUM\(Sales\[Qty\]\),Sales\[Type\]<>"A"\)/)
  assert.match(run('dax','M = DIVDE([A]; [B]; 0))').text,/DIVIDE/)
  assert.match(run('dax','M = SUM(Sales[Qty)').text,/Sales\[Qty\]/)
  assert.match(run('dax','M = VAR x = SUM(Sales[Qty]) RETUN x').text,/RETURN/)
  assert.match(run('dax','Doanh thu YoY % = DIVIDE([A], [B])').text,/^Doanh thu YoY % =/)
  assert.match(run('dax','M = VAR x = SUM(Sales[Qty])\nx').text,/RETURN/)
  assert.match(run('dax','M = IF([A] > 0 "Có" "Không")').text,/0, "Có", "Không"/)
  assert.match(run('dax','M = DIVIDE([Sales],, [Count])').text,/\[Sales\], \[Count\]/)
  assert.match(run('dax','M = DIVIDE([Sales] [Count])').text,/\[Sales\], \[Count\]/)
  assert.match(run('dax','M = IF([A] == 1, "SUMM(,)", "x")').text,/== 1, "SUMM\(,\)"/)
  assert.match(run('dax',"M = SUMM('O''Brien'[Revenue]) // SUMM").text,/SUM\('O''Brien'\[Revenue\]\) \/\/ SUMM/)
  assert.throws(()=>run('dax','M = SUM([Qty]',{repair:false}))
  assert.match(run('dax','M = DIVIDE(1,5; 2)').text,/1\.5, 2/)
  const json=run('json',"{a:'test', b: [true false,], // comment\n id:9007199254740993,")
  assert.match(json.text,/9007199254740993/)
  assert.deepEqual(JSON.parse(json.text).b,[true,false])
  assert.equal(run('json','{"z":1.20,"a":2}',{mode:'minify',sort:true}).text,'{"a":2,"z":1.20}')
  assert.throws(()=>run('json','{a:1}',{mode:'validate'}))
  assert.throws(()=>run('json','{a:1}',{repair:false}))
  assert.equal(run('json','{"str":"a,//b"}').correction,undefined)
  assert.equal(run('json','{“name”: “Linh”, active: True,}',{mode:'minify'}).text,'{"name":"Linh","active":true}')
  assert.deepEqual(JSON.parse(run('json','{"a":1 "b":[2,3').text),{a:1,b:[2,3]})
  console.log('Formatter checks passed')
} finally {await server.close()}
