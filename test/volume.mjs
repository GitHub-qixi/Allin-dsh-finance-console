import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { openWorkbench } from './harness.mjs'

// Local lab comparison. No external origins, customer data or sent mail.
const viewport={width:1280,height:840}
const {browser,page,desk,close,start,errors,click,dialog}=await openWorkbench({
  ...viewport,email:false,date:'2026-12-28T06:15:00Z',
})
const size=300
async function transition(tab) {
  return page.evaluate(async tab=>{
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const button=tab==='全局搜索' ? document.querySelector('.fc-find') :
      [...document.querySelectorAll('[role=tab]')].find(n=>n.textContent.trim()===tab)
    await next()
    const start=performance.now()
    button.click()
    await next()
    await next()
    return {ms:Math.round(performance.now()-start),rows:document.querySelectorAll('.fc-row,[cmdk-item]').length,
      elements:document.querySelectorAll('.fc *').length}
  },tab)
}
async function sweep() {
  const records={}
  for(const tab of ['客户管理','催单与续约','工作台','全局搜索']) {
    const result=await transition(tab)
    if(tab!=='工作台') {
      assert.ok(result.rows>0,tab)
      records[tab]=result
    }
  }
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  return records
}
try {
  for(let i=1;i<=size;i++) {
    const {id}=await desk.command('saveCustomer',{name:'示例企业'+String(i).padStart(3,'0'),owner:'负责人'+i%12,service:'代账服务'})
    for(const [title,type] of [['核实年费','payment'],['服务续约','renewal']]){
      await desk.command('savePlan',{customerId:id,title,type,target:'inbox',due:'2027-02-28',lead:7,interval:3})
    }
  }
  await start()
  await page.getByText('300',{exact:true}).waitFor()
  await sweep()
  const runs=[]
  for(let i=0;i<5;i++) runs.push(await sweep())
  const timings={}
  for(const name of Object.keys(runs[0])){
    const series=runs.map(r=>r[name].ms).sort((a,b)=>a-b)
    const {elements,rows}=runs[0][name]
    timings[name]={series,median:series[2],rows,elements}
  }
  const session=await page.context().newCDPSession(page)
  const events=[]
  session.on('Tracing.dataCollected',part=>events.push(...part.value))
  await session.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,toplevel',transferMode:'ReportEvents'})
  await sweep()
  const complete=once(session,'Tracing.tracingComplete')
  await session.send('Tracing.end')
  await complete
  await session.detach()
  const trace={}
  for(const name of ['RunTask','Layout','UpdateLayoutTree','FunctionCall','EventDispatch']){
    const times=events.filter(e=>e.name===name && e.dur).map(e=>e.dur/1000)
    trace[name]={peak:Math.round(Math.max(0,...times)),total:Math.round(times.reduce((a,b)=>a+b,0)),over50:times.filter(ms=>ms>50).length}
  }
  await click('客户管理')
  assert.equal(await page.locator('.fc-row').count(),40)
  await click('再显示 40 项')
  assert.equal(await page.locator('.fc-row').count(),80)
  await page.getByLabel('搜索客户、负责人、服务').fill('示例企业001')
  await page.getByText('示例企业001',{exact:true}).waitFor()
  assert.equal(await page.locator('.fc-row').count(),1)
  await click('催单与续约')
  await click('再显示 40 项')
  assert.equal(await page.locator('.fc-row').count(),80)
  await page.getByLabel('搜索跟进记录').fill('示例企业001')
  assert.equal(await page.locator('.fc-row').count(),2)
  await page.getByRole('button',{name:/^全局搜索/}).click()
  const previous=await dialog.getByRole('option').count()
  await dialog.getByRole('button',{name:/显示更多结果/}).click()
  assert.ok(await dialog.getByRole('option').count()>previous)
  await dialog.getByRole('combobox').fill('示例企业001')
  await dialog.getByRole('option',{selected:true}).getByText('示例企业001',{exact:true}).waitFor()
  await page.keyboard.press('Enter')
  await dialog.getByText('客户联系人').waitFor()
  assert.deepEqual(errors,[])
  const summary={browser:browser.version(),viewport,customers:size,plans:size*2,timings,trace}
  console.log(JSON.stringify(summary))
  writeFileSync('test-results/volume.json',JSON.stringify(summary,null,2))
} finally {await close()}
