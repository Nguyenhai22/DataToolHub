import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const types = { csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf' }
const localOnly = process.argv.includes('--local')
let passed = 0
try {
  const { TOOLS } = await server.ssrLoadModule('/src/data/toolRegistry.ts')
  const { specs } = await server.ssrLoadModule('/src/tools/index.ts')
  const { sampleValues } = await server.ssrLoadModule('/src/tools/sampleValues.ts')
  assert.deepEqual(Object.keys(specs).sort(), TOOLS.map(({ id }) => id).sort())

  for (const { id, runtime } of TOOLS) {
    // Metadata Viewer uses the browser's image decoder and is exercised in the browser.
    if (id === 'metadata-viewer' || (localOnly && runtime === 'server')) continue
    try {
      const spec = specs[id]
      assert.ok(spec.sample || spec.sampleFiles?.length, 'missing sample')
      const values = await sampleValues(spec, async (name) => {
        const bytes = await readFile(new URL(`./public/samples/${name}`, import.meta.url))
        return new File([bytes], name, { type: types[name.split('.').at(-1)] })
      })
      const result = await spec.run(values)
      assert.ok(result.text || result.stats?.length || result.tables?.length || result.download || result.chart, 'empty result')
      if (result.download?.url) {
        const response = await fetch(result.download.url)
        assert.ok(response.ok, `download HTTP ${response.status}`)
        assert.ok((await response.arrayBuffer()).byteLength, 'empty download')
      }
      passed++
    } catch (error) {
      console.error(id, error.message)
      process.exitCode = 1
    }
  }
  const audit = specs['join-cardinality-audit']
  const auditInput = await sampleValues(audit)
  assert.deepEqual(audit.run(auditInput).stats.slice(2, 6).map(([, value]) => value), ['5', '6', '7', '1'])
  const composite = audit.run({
    ...auditInput,
    leftKeys: 'id,region', rightKeys: 'key,area',
    left: 'id,region\n001,"north,west"\n001,\n1,"north,west"',
    right: 'key,area\n001,"north,west"\n001,"north,west"\n001,',
  })
  assert.deepEqual(composite.stats.slice(2, 5).map(([, value]) => value), ['2', '4', '5'])
  assert.throws(() => audit.run({ ...auditInput, left: 'customer_id\n"unterminated' }))
  const contract = specs['ndjson-contract-checker']
  const contractInput = await sampleValues(contract)
  assert.deepEqual(contract.run(contractInput).stats.map(([, value]) => value), ['5', '1', '4', '5'])
  const invalid = contract.run({ ...contractInput, contract: '{"id":"integer","note":"string?"}', records: '{"id":1}\n\n{"id":9007199254740993,"note":null}' })
  assert.deepEqual(invalid.tables[0].rows.map(([line, field]) => [line, field]), [[3, 'id'], [3, 'note']])
  const sampleReport = async (id) => {
    const spec = specs[id]
    return spec.run(await sampleValues(spec))
  }
  const study = await sampleReport('time-study-analyzer')
  assert.deepEqual(study.tables[0].rows[0].slice(1,6), [4,28,35,31.5,31.5])
  const yamazumi = await sampleReport('yamazumi-builder')
  assert.equal(yamazumi.productionChart.target,60)
  assert.equal(yamazumi.tables[0].rows[1].at(-2),7)
  const shift = await sampleReport('shift-capacity-calculator')
  assert.deepEqual(shift.tables[0].rows[0], [430,5,3,3,1842,1768])
  const demand = await sampleReport('capacity-demand-planner')
  assert.equal(Number(demand.stats[1][1]),210)
  const kpi = await sampleReport('kpi-change-breakdown')
  assert.equal(kpi.tables[0].rows.reduce((total,row)=>total+row[3],0),-15)
  const mix = await sampleReport('rate-vs-mix-analyzer')
  assert.ok(Math.abs(mix.tables[0].rows.reduce((total,row)=>total+row[7],0) - 100*(50/1100-26/1000)) < 1e-10)
  const takt = await sampleReport('takt-time-calculator')
  assert.deepEqual(takt.tables[0].rows[0], [26100,580,45,50,522,58])
  const little = await sampleReport('wip-lead-time-calculator')
  assert.deepEqual(little.tables[0].rows[0], [60,24,2.5])
  const littleSpec=specs['wip-lead-time-calculator']
  assert.deepEqual(littleSpec.run({target:'time',unit:'giờ',wip:60,rate:24}).tables[0].rows[0], [60,24,2.5])
  assert.throws(()=>littleSpec.run({target:'rate',unit:'giờ',wip:60,time:0}))
  const variance = await sampleReport('actual-standard-variance')
  assert.deepEqual(variance.tables[0].rows[0].slice(0,4), ['Dán',560,480,80])
  assert.ok(variance.tables[0].rows.some(row=>row[2]===0&&row[4]===null))
  const freshness = await sampleReport('partition-freshness-audit')
  assert.deepEqual(freshness.tables[0].rows.map(row=>row[1]), [2,0,1,2,0])
  const freshnessSpec=specs['partition-freshness-audit']
  await assert.rejects(()=>freshnessSpec.run({...freshnessSpec.defaults,...freshnessSpec.sample,start:'2026-02-30'}))
  console.log(`Passed: ${passed}`)
} finally {
  await server.close()
}
