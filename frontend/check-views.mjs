import {preview} from 'vite'
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
const server=await preview({preview:{host:'127.0.0.1',port:4298,strictPort:true}})
const browser=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+mkdtempSync(join(tmpdir(),'hubtest-')),'about:blank'],{windowsHide:true})
const timeout=setTimeout(()=>{browser.kill();process.exit(2)},90000)
try{
  const port=await new Promise(resolve=>browser.stderr.on('data',d=>{
    const m=String(d).match(/DevTools listening on ws:\/\/127.0.0.1:(\d+)/)
    if(m)resolve(m[1])
  }))
  const page=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(p=>p.type==='page')
  const socket=new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(r=>socket.onopen=r)
  let id=0
  const callbacks=new Map()
  socket.onmessage=e=>{
    const data=JSON.parse(e.data)
    if(data.id)callbacks.get(data.id)?.(data.result)
    if(data.method==='Runtime.exceptionThrown')console.error(data.params.exceptionDetails.exception?.description)
  }
  function send(method,params={}){
    return new Promise(resolve=>{callbacks.set(++id,resolve);socket.send(JSON.stringify({method,params,id}))})
  }
  await send('Runtime.enable')
  async function run(expression){return (await send('Runtime.evaluate',{expression,returnByValue:true})).result?.value}
  async function click(name,i=0){
    for(let n=0;n<25;n++){
      if(await run("[...document.querySelectorAll('button')].filter(b=>b.innerText.trim()==="+JSON.stringify(name)+"&&!b.disabled)["+i+"]?.click()===undefined && [...document.querySelectorAll('button')].some(b=>b.innerText.trim()==="+JSON.stringify(name)+")"))return
      await pause(200)
    }
    throw Error(name+' '+await run('document.body.innerText.slice(-500)'))
  }
  for(const [tool,i] of [['time-study-analyzer',1],['downtime-analyzer',0],['oee-calculator',0],['oee-calculator',1],['yamazumi-builder',0],['kpi-change-breakdown',0]]){
    await send('Page.navigate',{url:'http://127.0.0.1:4298/tool/'+tool})
    await pause(650)
    await click('Nạp dữ liệu mẫu')
    await pause(500)
    if(!await run("document.body.innerText.includes('Thống kê') && !!document.querySelector('table')"))await click('Xử lý')
    await pause(500)
    if(tool==='yamazumi-builder'){
      await run("document.querySelector('details:has(summary)').open=true")
      await click('Gợi ý phân bổ')
    }
    await click('Biểu đồ',i)
    await pause(900)
    const count=await run("document.querySelectorAll('[role=img] svg path').length")
    if(!count)throw Error(tool+' '+await run('document.body.innerText.slice(-900)'))
    if(tool==='oee-calculator'&&i===1){
      await run("(()=>{const s=document.querySelector('select:has(option[value=radar])');s.value='radar';s.dispatchEvent(new Event('change',{bubbles:true}))})()")
      await pause(300)
      if(!await run("document.querySelectorAll('[role=img] svg path').length"))throw Error('radar')
    }
    await click('Thống kê',i)
    await pause(150)
    if(!await run("document.body.innerText.includes('Cận dưới')"))throw Error(tool+' stats')
    console.log(tool,count)
  }
  for(const [lang,field,input,expected] of [
    ['sql','sql','selct id frm sales whre id == 3','SELECT'],
    ['dax','code','M = DIVDE([X]; [Y]','DIVIDE'],
    ['json','text',"{name:'Lan',}",'"name"']
  ]){
    await send('Page.navigate',{url:'http://127.0.0.1:4298/tool/'+lang+'-formatter'})
    await pause(700)
    await run(`(()=>{
      const field=document.getElementById('f-${field}')
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,${JSON.stringify(input)})
      field.dispatchEvent(new Event('input',{bubbles:true}))
    })()`)
    await pause(700)
    const output=await run("document.querySelector('[aria-label=\"Kết quả\"] pre:last-child')?.textContent")
    const texts=await run("Array.from(document.querySelectorAll('[aria-label=\"Kết quả\"] pre'),p=>p.textContent)")
    if(!texts?.includes(input)||!texts.at(-1).includes(expected))throw Error(lang+' preview '+output)
    await run("document.querySelector('#f-repair').click()")
    await pause(500)
    if(await run("document.body.innerText.includes('Bản sửa đề xuất')"))throw Error(lang+' toggle')
    console.log(lang+' preview and toggle passed')
  }
  await send('Page.navigate',{url:'http://127.0.0.1:4298/tool/forecast-compare'})
  await pause(700)
  await click('Nạp dữ liệu mẫu')
  await pause(250)
  await click('Chạy dự báo')
  await pause(1100)
  for(const tab of ['Tương lai','Kiểm tra','Sai số']){
    await click(tab)
    await pause(300)
    if(!await run("document.querySelector('[aria-label=\"Dự báo · "+tab+"\"] canvas')?.width"))throw Error('Forecast view '+tab)
  }
  console.log('Forecast chart and validation views passed')
  socket.close()
}finally{
  clearTimeout(timeout)
  browser.kill()
  server.httpServer.close()
}
