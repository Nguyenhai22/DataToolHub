import assert from 'node:assert/strict'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true},appType:'custom'})
try{
  const {describe}=await server.ssrLoadModule('/src/components/tools/ResultAnalysis.tsx')
  const {measureLine}=await server.ssrLoadModule('/src/components/tools/BalanceScenario.tsx')
  const {trendValues}=await server.ssrLoadModule('/src/pages/trend.ts')
  const {industrialSpecs}=await server.ssrLoadModule('/src/tools/industrial.ts')
  const {referenceLine}=await server.ssrLoadModule('/src/pages/chartAnalysis.ts')
  const time=industrialSpecs['time-study-analyzer']
  const r=await time.run({...time.defaults,data:'station,seconds\nA,30\nB,60\nA,10',rating:120,allowance:10})
  assert.deepEqual(r.tables[1].rows,[['A',1,30],['B',1,60],['A',2,10]])
  assert.ok(Math.abs(r.tables[2].rows[0].at(-1)-26.4)<1e-8)
  assert.equal(describe([1,2,3,4,90,NaN],'IQR').stats['Ngoại lệ'],1)
  assert.equal(describe([1,2,3,4,90],'MAD').outside(90),true)
  assert.equal(describe([NaN],'IQR'),null)
  assert.deepEqual(measureLine([30,60]),[60,75,30,60])
  assert.deepEqual(trendValues([2,null,6],'linear'),[2,4,6])
  assert.deepEqual(trendValues([1,2,3,4,5,6,7,8],'ma7'),[null,null,null,null,null,null,4,5])
  const chart={series:[{type:'line',data:[10,20]}],yAxis:{type:'value'}}
  assert.equal(referenceLine(chart,'p95','','blue').value,19.5)
  console.log('Analysis checks passed')
}finally{await server.close()}
