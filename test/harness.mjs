import { readFileSync, mkdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { registerTools } from '../host/apps.js'
import { build } from 'esbuild'
import { chromium, firefox, webkit } from 'playwright'
import { createDesk } from '../host/followup.js'
import { financeRoute } from '../index.js'
import { KEY } from '../src/store.js'

// Local, in-memory Host. All browser traffic is intercepted before navigation.
export async function openWorkbench({email=true,width=1250,height=920,engine='chromium',date,send,channels,secure=false}={}) {
  const outbound = []
  const network = {offline:false,skills:true,apps:true}
  const requests = []
  const mailer = {
    configured:email, missing:email?[]:['FINANCE_SMTP_HOST','FINANCE_SMTP_USER','FINANCE_SMTP_PASS'],
    verify:async()=>email,
    send:async(address,message)=>{outbound.push({address,message});return send ? send(address,message) : {status:'sent',detail:''}},
  }
  const desk=createDesk(':memory:',mailer,date && (()=>new Date(date)),channels)
  const queue='test-results/queue-'+randomUUID()+'.json'
  const tools={}
  const ctx={effect:fn=>fn(),inject:(_,fn)=>fn(ctx),tools:{ register:def=>{tools[def.name]=def} }}
  registerTools(ctx,queue)
  const route=financeRoute(desk,queue,()=>({list:async()=>[
    {name:'zhangwuyou',provider:'finance-console',description:'测试技能'},
    {name:'finance-reconcile',provider:'finance-console',description:'核对票据'},
  ]}))
  const fixture=(await build({entryPoints:['test/fixture.jsx'],bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}})).outputFiles[0].text
  const browser=await ({chromium,firefox,webkit})[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH}:{})
  const page=await browser.newPage({locale:'zh-CN',viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(6500)
  page.setDefaultNavigationTimeout(30000)
  const folder=engine==='chromium' ? 'test-results' : 'test-results/'+engine
  mkdirSync(folder,{recursive:true})
  await page.context().route('**/*',async r=>{
    const req=r.request()
    const {pathname,hostname}=new URL(req.url())
    if (hostname!=='finance.invalid') return r.abort()
    if (pathname==='/') return r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>独立试用 · 财税工作台</title><style>body{margin:0} #mount{height:100vh}</style><div id="mount"></div><script src="/fixture.js"></script><script src="/client.js"></script></html>'})
    if (pathname==='/fixture.js') return r.fulfill({contentType:'application/javascript',body:fixture})
    if (pathname==='/client.js') return r.fulfill({contentType:'application/javascript',body:readFileSync('client.js')})
    if (pathname===route.path) {
      const view = new URL(req.url()).searchParams.get('view')
      requests.push({method:req.method(),view,action:req.postDataJSON()?.action})
      if (network.offline || (view && network[view]===false)) return r.fulfill({status:503,json:{error:'测试服务断开'}})
      const result=await route.fetch(new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()}))
      return r.fulfill({status:result.status,contentType:'application/json',body:await result.text()})
    }
    return r.fulfill({status:404})
  })
  const control=(root,name)=>['button','tab','radio','menuitem'].map(role=>root.getByRole(role,{name,exact:true})).reduce((a,b)=>a.or(b)).first()
  const btn=name=>control(page,name)
  const click=name=>btn(name).click()
  const dialog=page.getByRole('dialog')
  const label=name=>dialog.getByLabel(name,{exact:true})
  const shot=name=>page.screenshot({path:folder+'/'+name+'.png',animations:'disabled'})
  const back=async()=>{await page.evaluate(()=>window.back());await page.locator('.fc').waitFor()}
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY)
  const snapshot=()=>page.evaluate(()=>window.observed)
  const start=async()=>{
    await page.goto((secure?'https':'http')+'://finance.invalid/')
    await page.locator('.fc').waitFor()
  }
  const close=async()=>{ await browser.close(); await desk.close(); rmSync(queue,{force:true}) }
  return {browser,page,desk,outbound,network,requests,errors,control,btn,click,dialog,label,shot,back,stored,snapshot,start,close,tools}
}
