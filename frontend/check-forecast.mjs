import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true},appType:'custom'})
try {
  const {forecastSpecs}=await server.ssrLoadModule('/src/tools/forecast/index.ts')
  const {predict,errors,names,compare}=await server.ssrLoadModule('/src/tools/forecast/models.ts')
  const run=(mode,values={})=>{
    const spec=forecastSpecs['forecast-'+mode]
    return spec.run({...spec.defaults,...spec.sample,...values})
  }
  const p={window:2,period:3,alpha:.5,beta:.2,gamma:.3,phi:.8,floor:false}
  assert.equal(Object.keys(forecastSpecs).length,11)
  assert.equal(Object.keys(names).length,23)
  for(const id of Object.keys(names)){
    const result=predict(id,Array(12).fill(7),4,p)
    assert.equal(result.length,4)
    assert.ok(result.every(x=>Math.abs(x-(id==='sba'?5.25:7))<1e-8),id)
  }
  for(const key of Object.keys(forecastSpecs)){
    const r=await run(key.slice(9))
    assert.equal(r.forecast.future[0],'2026-01')
    assert.equal(r.forecast.ranked[0].future.length,6)
    assert.equal((await r.download.blob.text()).trim().split('\n').length,7)
  }
  assert.equal((await run('compare')).forecast.ranked.length,23)
  assert.deepEqual(predict('linear',[1,3,5,7],2,p),[9,11])
  assert.deepEqual(predict('arima',[1,3,5,7,9],2,p),[11,13])
  assert.deepEqual(predict('repeat',[1,4,2,1,4],4,p),[2,1,4,2])
  assert.deepEqual(predict('sma',[1,2,4],2,p),[3,3.5])
  assert.deepEqual(predict('croston',[0,4,0,4],2,p),[2,2])
  assert.equal(errors([0,0],[0,1]).wape,null)
  assert.equal(errors([0,0],[0,0]).smape,0)
  const test=compare(['linear'],[1,2,3,4,999,2000],2,3,p,'mae')
  assert.deepEqual(test.ranked[0].test,[5,6])
  assert.equal(test.ranked[0].scores.bias,-1494)
  const stock=await run('stock',{data:'10,10,10,10',stock:25,lead:2,safety:3,model:'last'})
  assert.equal(stock.tables[0].rows[2][2],-5)
  assert.equal(stock.stats.find(([k])=>k==='Điểm đặt hàng')[1],'23')
  const plan=await run('capacity',{data:'10,10,10,10',capacity:8,backlog:4,model:'last'})
  assert.equal(plan.tables[0].rows[2][5],10)
  const sorted=await run('baseline',{data:'period,value\n2024-03,3\n2024-01,1\n2024-02,2'})
  assert.deepEqual(sorted.forecast.data,[1,2,3])
  assert.equal(sorted.forecast.future[0],'2024-04')
  await assert.rejects(run('compare',{data:'period,value\n2024-01,1\n2024-03,2\n2024-04,3'}),/không đều/)
  await assert.rejects(run('compare',{data:'period,value\n2024-01,1\n2024-01,2\n2024-02,3'}),/Trùng kỳ/)
  await assert.rejects(run('seasonal',{data:'1,2,3,4',model:'mult'}),/hai mùa/)
  await assert.rejects(run('compare',{hold:48}),/huấn luyện/)
  console.log('Forecast checks passed for 11 tools and 23 models')
}finally{await server.close()}
