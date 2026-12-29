import {test} from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {createDesk} from '../host/followup.js'
import {financeChannels} from '../host/im-provider.js'
import {createChannels} from '../host/channels.js'
import {inspectionPreview} from '../shared/followup.js'

const platforms=['weixin','wecom','qq','feishu','lark','dingtalk','telegram','discord','slack']
const day='2026-12-12'
function setup(t,{mail=true,group=false,file=':memory:'}={}) {
  let now=new Date(day+'T01:00:00Z')
  const sent=[]
  const channels=platforms.map(id=>({id,label:id,total:1,online:1,
    accounts:[{platform:id,id:id+'_account',connected:true,receiveEnabled:true,proxyUrl:'never-share'}]}))
  const groups=channels.map(c=>({accountId:c.accounts[0].id,platform:c.id,label:c.label,sessions:[
    {sessionId:'unique-'+c.id,chatId:'private-chat-id-'+c.id,kind:group?'group':'dm',channel:c.accounts[0].id,title:'测试会话'},
  ]}))
  const manager={
    list:()=>channels,channelSessions:()=>groups,
    sessions:{get:key=>groups.flatMap(g=>g.sessions).find(s=>[s.channel,s.kind,s.chatId].join(':')===key)},
    running:new Map(channels.map(c=>[c.accounts[0].id,{send:async(chat,text)=>sent.push({chat,text})}])),
  }
  const im=financeChannels(manager)
  const bridge=createChannels(()=>im,10)
  const desk=createDesk(file,{configured:mail,send:async(address,msg)=>{
    sent.push({address,...msg});return {status:'sent',detail:''}
  }},()=>now,bridge)
  t.after(()=>desk.close())
  const ready=desk.command('saveCustomer',{name:'公司',contact:'客户',email:'customer@example.invalid',
    ownerEmail:'owner@example.invalid',note:'private-note'})
  const plan={type:'renewal',title:'续约',target:'customer',customerRev:1,confirmed:true,due:day,lead:0,interval:7}
  const save=async(overrides={})=>desk.command('savePlan',{...plan,customerId:(await ready).id,...overrides})
  const inspect=()=>desk.command('inspect',{...inspectionPreview(desk.snapshot()),confirmed:true,groupConfirmed:true})
  return {manager,desk,save,ready,sent,inspect,groups,channels,routes:bridge.list().sessions,advance:()=>{now=new Date('2026-12-13T01:00:00Z')}}
}

test('按实际的九类 IM 适配器逐项路由，频道不依赖 SMTP，不暴露内部账号配置或其他客户信息',async t=>{
  const {desk,save,sent,inspect,routes}=setup(t,{mail:false})
  assert.equal(routes.length,9)
  for (const route of routes) await save({title:'续约-'+route.platform,routes:{customer:route}})
  assert.equal(Object.hasOwn(desk.snapshot(),'im'),false)
  assert.doesNotMatch(JSON.stringify(desk.snapshot()),/never-share|private-chat-id/)
  assert.doesNotMatch(JSON.stringify(desk.channels()),/never-share|private-chat-id/)
  await desk.tick()
  await inspect()
  assert.equal(sent.length,9)
  for (const {chat,text} of sent) {
    assert.match(text,new RegExp('续约-'+chat.slice(16)+'\\b'))
    assert.doesNotMatch(text,/private-note|负责人|invalid|邮件/)
  }
  assert.equal(desk.snapshot().history.filter(h=>h.status==='sent' && h.channelLabel).length,9)
})
test('群聊额外授权，频道和邮件可分开通知；同会话、防伪、客户停发、过期会话',async t=>{
  const {desk,save,sent,inspect,routes,groups}=setup(t,{group:true})
  const route=routes[0]
  await assert.rejects(save({routes:{customer:route}}),/群聊/)
  await assert.rejects(save({routes:{customer:{...route,label:'冒充'}}}),/变更/)
  await assert.rejects(save({routes:{customer:{...route,id:'fake'}}}),/有效/)
  await assert.rejects(save({target:'both',routes:{customer:route,owner:route}}),/同一个/)
  await save({target:'both',routes:{customer:route},groupConfirmed:true})
  await assert.rejects(desk.command('inspect',{...inspectionPreview(desk.snapshot()),confirmed:true}),/群聊/)
  await inspect()
  assert.equal(sent.length,2)
  assert.equal(sent[1].address,'owner@example.invalid')
  const customer=desk.snapshot().customers[0]
  const {paused}=await desk.command('saveCustomer',{...customer,stopMail:true})
  assert.equal(paused,1)
  groups[0].sessions[0].muted=true
  assert.ok(!desk.channels().sessions.some(s=>s.id===route.id))
})
test('改绑、离线、静音不外发，不自动回退到邮件，未知结果暂停且不泄露异常',async t=>{
  const {desk,save,sent,inspect,routes,groups,manager,channels}=setup(t)
  for (const route of routes.slice(0,5)) await save({title:route.platform,routes:{customer:route}})
  groups[0].sessions[0].sessionId='rotated'
  groups[1].sessions[0].muted=true
  groups[2].sessions[0].detached=true
  channels[3].accounts[0].connected=false
  manager.running.get(groups[4].accountId).send=async()=>{ throw Error('sensitive-text') }
  const counts=await inspect()
  assert.equal(counts.failed,4)
  assert.equal(counts.unknown,1)
  assert.equal(sent.length,0)
  assert.equal(desk.snapshot().plans.filter(p=>p.status==='paused').length,1)
  assert.doesNotMatch(JSON.stringify(desk.snapshot()),/sensitive-text/)
  channels[3].accounts[0].connected=true
  const row=desk.snapshot().history.find(r=>r.routeId===routes[3].id)
  const plan=desk.snapshot().plans.find(p=>p.id===row.plan)
  const retry={id:row.id,rev:plan.rev,customerRev:1,confirmed:true}
  assert.equal(await desk.command('retry',retry),'sent')
  await assert.rejects(desk.command('retry',retry),/明确失败/)
  assert.equal(sent.length,1)
})
test('客户到期用频道、逾期交给负责人邮箱，按天防重',async t=>{
  const {save,sent,inspect,routes,advance}=setup(t)
  await save({target:'handoff',routes:{customer:routes[1]}})
  await inspect()
  advance()
  await inspect()
  await inspect()
  assert.deepEqual(sent.map(s=>s.chat||s.address),['private-chat-id-wecom','owner@example.invalid'])
})
test('单封邮件绑定已确认的客户资料，禁止改地址、重复、停发、换行注入和未授权发送',async t=>{
  const {ready,desk,sent}=setup(t)
  const {id}=await ready
  const data={id,rev:1,requestId:'test-0001-send',subject:'对账',text:'消息正文',address:'ignored@example.invalid'}
  const send=(params={})=>desk.command('sendLetter',{...data,confirmed:true,...params})
  await assert.rejects(send({confirmed:false}),/确认/)
  await assert.rejects(send({subject:'one\nBcc:bad'}),/格式/)
  assert.equal(await send(),'sent')
  await assert.rejects(send(),/相同邮件/)
  await assert.rejects(send({requestId:'test-0002-send'}),/相同邮件/)
  assert.deepEqual(sent,[{address:'customer@example.invalid',subject:'对账',text:'消息正文'}])
  const state=desk.snapshot()
  assert.doesNotMatch(JSON.stringify(state),/消息正文/)
  assert.equal(state.history[0].directCustomer,id)
  assert.equal(state.plans.length,0)
  await desk.command('saveCustomer',{...state.customers[0],stopMail:true})
  await assert.rejects(send(),/已更新/)
  await assert.rejects(send({rev:2}),/已停发/)
})
test('自动巡检离线期间不占用同日名额，同日恢复后只发一次',async t=>{
  const {desk,save,sent,channels,routes}=setup(t,{mail:false})
  await save({routes:{customer:routes[0]}})
  channels[0].accounts[0].connected=false
  await desk.tick()
  assert.equal(desk.snapshot().history.length,0)
  assert.notEqual(desk.snapshot().settings.lastAuto,day)
  channels[0].accounts[0].connected=true
  await desk.tick()
  await desk.tick()
  assert.equal(sent.length,1)
  assert.equal(desk.snapshot().settings.lastAuto,day)
})

test('共用数据库时拦截旧版的邮件误投及错误重试，保持新版可巡检和改回邮件',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'finance-versions-'))
  const file=join(dir,'desk.sqlite')
  const {desk,save,sent,routes,channels,inspect}=setup(t,{file})
  const other=new DatabaseSync(file)
  t.after(()=>{other.close();rmSync(dir,{recursive:true,force:true,maxRetries:3})})
  const {id}=await save({routes:{customer:routes[0]}})
  const read=()=>desk.snapshot().plans.find(p=>p.id===id)
  const plan=read()
  // 0.5.x stores a pending envelope and advances only rev and lastDay
  // in one transaction, before dispatching to the SMTP transport.
  other.exec('BEGIN IMMEDIATE')
  try {
    other.prepare('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?)').run(
      'old-host',id,day,'customer',Date.now(),plan.title,'公司','pending','')
    const data=JSON.stringify({...plan,rev:plan.rev+1,lastDay:day})
    assert.throws(()=>other.prepare('UPDATE plans SET data=? WHERE id=?').run(data,id),/新版/)
  } finally { other.exec('ROLLBACK') }
  assert.equal(desk.snapshot().history.length,0)
  channels[0].accounts[0].connected=false
  await inspect()
  assert.equal(desk.snapshot().history[0].status,'failed')
  assert.throws(()=>other.prepare("UPDATE receipts SET status='pending' WHERE plan=?").run(id),/原会话/)
  channels[0].accounts[0].connected=true
  await desk.command('retry',{id:desk.snapshot().history[0].id,rev:read().rev,customerRev:1,confirmed:true})
  assert.deepEqual(sent.map(m=>m.chat),['private-chat-id-weixin'])
  await save({...read(),routes:{}})
  assert.deepEqual(read().routes,{})
  await save({...read(),title:'改回邮件后仍可编辑'})
  assert.equal(read().title,'改回邮件后仍可编辑')
})
