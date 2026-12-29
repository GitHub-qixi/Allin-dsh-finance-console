import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KEY, readLocal, exportCatalog, importCatalog, merge, normalize } from '../src/store.js'
import { safeUrl } from '../shared/sites.js'
import { PLATFORMS } from '../shared/platforms.js'
import { readQueue, registerTools } from '../host/apps.js'
import { catalog } from '../host/catalog.js'
import { createMailer } from '../host/mailer.js'
import { financeRoute } from '../index.js'

function storage() {
  const values = new Map()
  return { getItem:key => values.get(key) ?? null, setItem:(key,value) => values.set(key,value) }
}

test('修正旧版预置企业入口，保留网址定制、备注、收藏、流程绑定及之后的人工修改', () => {
  const local=storage()
  const {data}=readLocal(local)
  data.seen=data.seen.filter(key=>!key.startsWith('upgrade:'))
  const old={jdy:'www.jdy.com',ydz:'ydz.yonyou.com',ccb:'ebank.ccb.com',cmb:'ebank.cmbchina.com',boc:'ebsnew.boc.cn',abc:'ebank.abchina.com'}
  for(const entry of data.entries) if(old[entry.siteId]) entry.url='https://'+old[entry.siteId]+'/'
  const boc=data.entries.find(e=>e.siteId==='boc')
  boc.note='华东分行'
  boc.favorite=true
  data.apps.push({id:'bank-flow',name:'月检',steps:['核对流水'],entryId:boc.id})
  data.entries.push({id:'my-bank',siteId:'ccb',name:'建设银行企业网银',url:'https://company.example.invalid/'})
  local.setItem(KEY,JSON.stringify(data))
  const updated=readLocal(local).data
  for(const id of Object.keys(old)){
    assert.equal(updated.entries.find(s=>s.siteId===id).url,PLATFORMS.find(s=>s.siteId===id).url)
  }
  assert.equal(updated.entries.find(s=>s.id==='my-bank').url,'https://company.example.invalid/')
  const changed=updated.entries.find(s=>s.id===updated.apps.at(-1).entryId)
  assert.equal(changed.note,'华东分行')
  assert.equal(changed.favorite,true)
  changed.url='https://ebsnew.boc.cn/'
  local.setItem(KEY,JSON.stringify(updated))
  assert.equal(readLocal(local).data.entries.find(s=>s.id===changed.id).url,changed.url)
})
function file(t) {
  const dir = mkdtempSync(join(tmpdir(),'finance-apps-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return join(dir,'host-apps.json')
}

test('新安装无演示凭据或虚假历史，旧数据清除账号和密码后保留绑定、去重标记和自定义步骤', () => {
  const local = storage()
  const { data } = readLocal(local)
  assert.ok(data.entries.length >= 15)
  assert.ok(data.entries.every(s=>!s.lastOpenedAt && !('password' in s) && !('account' in s)))
  local.setItem(KEY,JSON.stringify({version:1,entries:[{
    id:'custom-1',name:'客户门户',url:'https://example.org',account:'old-account',password:'old-secret',
  }],apps:[{ id:'keep',entryId:'custom-1',name:'自定义流程',steps:['检查凭证'] }]}))
  local.setItem(KEY+'.hostimports',JSON.stringify(['host-1']))
  local.setItem(KEY+'.skill.zhangwuyou','1')
  const upgraded=readLocal(local)
  assert.equal(upgraded.migrated,true)
  assert.equal(upgraded.data.apps[0].entryId,'custom-1')
  assert.deepEqual(upgraded.data.apps[0].steps,['检查凭证'])
  assert.ok(upgraded.data.seen.includes('queue:host-1'))
  assert.ok(upgraded.data.seen.includes('skill:zhangwuyou:工商年报总览'))
  assert.doesNotMatch(local.getItem(KEY),/old-account|old-secret|"password"|"account"/)
  assert.deepEqual(readLocal(local).data,upgraded.data)
})

test('损坏的浏览器存储不覆盖；导出和导入均使用白名单，重复合并不会创建副本', () => {
  const local=storage()
  local.setItem(KEY,'{not json')
  assert.equal(readLocal(local).blocked,true)
  assert.equal(local.getItem(KEY),'{not json')
  const raw={ entries:[{id:'site',name:'S',url:'example.org',account:'aaa',password:'bbb'}],
    apps:[{ id:'app',name:'A',entryId:'site',steps:['step'],password:'hidden' }],customers:[{email:'client@example.org'}] }
  const exported=exportCatalog(raw)
  assert.doesNotMatch(exported,/aaa|bbb|hidden|client@|password|account/)
  const base=normalize({entries:[],apps:[]})
  const first=importCatalog(base,raw)
  assert.deepEqual(importCatalog(first,raw),first)
  assert.equal(first.entries[0].id,first.apps[0].entryId)
  assert.throws(()=>importCatalog(base,{...raw,entries:[]}),/对应平台/)
})

test('升级时忽略受损的旧去重标记，保留改过的演示备注，未来版本保留原文', () => {
  const local=storage()
  local.setItem(KEY+'.hostimports','bad')
  local.setItem(KEY,JSON.stringify({ version:1, entries:[{ id:'site-demo-kdzwy', siteId:'kdzwy',
    note:'自定说明', account:'legacy-user', password:'legacy-pass', createdAt:300, lastOpenedAt:100,
    url:'https://vip3.kdzwy.com/guanjia' }], apps:[] }))
  const upgrade=readLocal(local)
  assert.equal(upgrade.migrated,true)
  assert.doesNotMatch(local.getItem(KEY),/legacy-/)
  assert.equal(upgrade.data.entries[0].note,'自定说明')
  assert.equal(upgrade.data.entries[0].lastOpenedAt,0)
  const future=JSON.stringify({ version:3, entries:[], apps:[], extra:'keep' })
  local.setItem(KEY,future)
  assert.equal(readLocal(local).blocked,true)
  assert.equal(local.getItem(KEY),future)
})

test('旧企业申报演示不再误入个人所得税入口，保留用户自定步骤', () => {
  const local=storage()
  local.setItem(KEY,JSON.stringify({ version:1,
    entries:[{ id:'site-demo-etax',name:'电子税务局',siteId:'etax',url:'https://etax.chinatax.gov.cn' }],
    apps:[{ id:'app-demo-vat',name:'增值税申报',entryId:'site-demo-etax',steps:['登录电子税务局（企业业务）','内部复核'] }],
  }))
  const {data}=readLocal(local)
  const vat=data.apps[0]
  assert.equal(data.entries.find(s=>s.id===vat.entryId).siteId,'chinatax')
  assert.equal(vat.steps[1],'内部复核')
})

test('合并跨平台流程重建每一个平台的绑定并保留只读模式',() => {
  const entries=[{id:'a',name:'A',url:'a.example.org'},{id:'b',name:'B',url:'b.example.org'}]
  const apps=[{id:'x',name:'AB',steps:['test'],entryId:'a',extraEntryIds:['b','a','b'],readOnly:true}]
  const imported=importCatalog({entries:[],apps:[]},JSON.parse(exportCatalog({entries,apps})))
  assert.equal(imported.apps[0].readOnly,true)
  assert.equal(imported.apps[0].entryId,imported.entries[0].id)
  assert.deepEqual(imported.apps[0].extraEntryIds,[imported.entries[1].id])
  assert.throws(()=>importCatalog(imported,{entries:entries.slice(0,1),apps}),/对应平台/)
})

test('平台网址拒绝非网页协议、内嵌凭据和常见会话参数', () => {
  assert.equal(safeUrl('example.org/ledger#/home'),'https://example.org/ledger#/home')
  for (const url of ['javascript:alert(1)','file:///a','https://username:pwd@host.test/','https://x.org/?Password=abc',
    'https://x.org/?access_token=test','https://x.org/#/login?sessionId=example','https://x.org/#token=secret',
    'https://kdzwy.com/zwy/start?siId=xx','https://x.org/?dbId=1','https://x.org/?accessToken=t',
    'data:text/html,foo','https://bad domain.org']) assert.equal(safeUrl(url),'',url)
})

test('DSH 技能目录支持普通技能及附带流程，不调用禁止模型读取的技能；删除流程不会轮询复活',async () => {
  const skills=await catalog({list:async()=>[
    {name:'zhangwuyou',provider:'finance-console'},
    {name:'finance-reconcile',provider:'finance-console'},
    {name:'elsewhere',provider:'filesystem'},
    {name:'disabled',provider:'finance-console',invocation:{modelInvocable:false}},
  ]})
  assert.equal(skills.length,2)
  assert.equal(skills[0].apps.length,6)
  assert.equal(skills[1].apps,undefined)
  const first=merge({entries:[],apps:[]},{skills})
  assert.ok(first.apps.every(a=>a.skill==='zhangwuyou' && a.entryId===first.entries[0].id))
  assert.equal(first.entries.length,1)
  first.apps.pop()
  assert.deepEqual(merge(first,{skills}),first)
  assert.equal(merge(first,{skills,restore:true}).apps.length,6)
})

test('旧应用队列移除凭据，模型工具拒绝账号输入，保持同名去重，损坏的文件不覆盖',async t=>{
  const path=file(t)
  writeFileSync(path,JSON.stringify([{ id:'old', name:'旧应用', siteName:'旧平台', account:'login', password:'secret',steps:['保留'] }]))
  assert.equal(readQueue(path)[0].steps[0],'保留')
  assert.doesNotMatch(readFileSync(path,'utf8'),/login|secret/)
  const tools={}
  const ctx={ effect:fn=>fn(),inject:(_,fn)=>fn(ctx),tools:{ register:d=>{tools[d.name]=d} } }
  registerTools(ctx,path)
  const discover = tools.finance_platform_list
  assert.ok((await discover.execute()).platforms.length >= 19)
  const found = await discover.execute({ query:'发票' })
  assert.ok(found.platforms.some(p => p.url === 'https://inv-veri.chinatax.gov.cn/'))
  assert.deepEqual((await discover.execute({query:'无该平台'})).platforms,[])
  const create=tools.finance_app_create
  assert.equal('account' in create.parameters.properties,false)
  const args={name:'新流程',siteName:'新平台',steps:['核对',''] }
  await assert.rejects(create.execute({...args,account:'private'}))
  await assert.rejects(create.execute({...args,siteUrl:'javascript:alert(1)'}))
  await create.execute(args)
  await create.execute(args)
  assert.equal((await tools.finance_app_list.execute()).apps.length,2)
  const first=merge({entries:[],apps:[]},{queue:readQueue(path)})
  first.apps.pop()
  assert.deepEqual(merge(first,{queue:readQueue(path)}),first)
  writeFileSync(path,'!bad!')
  await assert.rejects(create.execute(args))
  assert.equal(readFileSync(path,'utf8'),'!bad!')
})

test('工作台路由拒绝非 JSON 写入，错误不返回服务端密钥',async t => {
  const path=file(t)
  const desk={ snapshot:()=>({customers:[]}),command:async()=>{throw new Error('private-data')} }
  const route=financeRoute(desk,path,()=>null)
  const url='http://localhost/api/finance-console'
  const get=await route.fetch(new Request(url))
  assert.equal(get.headers.get('cache-control'),'no-store')
  assert.equal((await route.fetch(new Request(url,{method:'POST',body:'{}'}))).status,400)
  const res=await route.fetch(new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:'{"action":"test"}'}))
  assert.equal(res.status,500)
  assert.doesNotMatch(await res.text(),/private-data/)
})

test('邮件配置失败不发送，拒绝多地址，SMTP 认证和不明故障分开记录',async()=>{
  assert.equal(createMailer({}).configured,false)
  assert.deepEqual(createMailer({}).missing,['FINANCE_SMTP_HOST','FINANCE_SMTP_USER','FINANCE_SMTP_PASS'])
  const env={ FINANCE_SMTP_HOST:'example.invalid', FINANCE_SMTP_USER:'sender@example.invalid', FINANCE_SMTP_PASS:'secret',
    FINANCE_SMTP_PORT:'587' }
  assert.deepEqual(createMailer({...env,FINANCE_SMTP_USER:'local-login',FINANCE_SMTP_PORT:'xyz'}).missing,
    ['FINANCE_SMTP_FROM','FINANCE_SMTP_PORT'])
  assert.deepEqual(createMailer({...env,FINANCE_SMTP_PORT:'65536'}).missing,['FINANCE_SMTP_PORT'])
  let code='EAUTH'
  const sender=createMailer(env, options=>{
    assert.ok(options.requireTLS)
    assert.equal(options.secure,false)
    return {sendMail:async()=>{throw Object.assign(new Error('secret'),{code})}}
  })
  const message={ subject:'test', text:'hello' }
  const result=await sender.send('a@example.invalid',message,'1')
  assert.equal(result.status,'failed')
  assert.doesNotMatch(result.detail,/secret/)
  code='ETIMEDOUT'
  assert.equal((await sender.send('a@example.invalid',message,'2')).status,'unknown')
  assert.equal((await sender.send('a@example.invalid,b@example.invalid',message,'3')).status,'failed')
})
