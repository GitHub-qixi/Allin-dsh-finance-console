import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDesk } from '../host/followup.js'
import { clock, validDay, nextAnniversary, nextDay, daysUntil, isDue, inspectionPreview, scheduledNotice,
  collectionText, existingCollection, nextCollection, projectedReminder, statedMonth } from '../shared/followup.js'

const customer = { name:'测试公司', email:'client@example.invalid', ownerEmail:'owner@example.invalid',
  contact:'测试客户', owner:'财务负责人', note:'私密备注' }
const plan = { type:'renewal', title:'服务续约', due:'2027-01-07', lead:7, interval:3, target:'inbox' }

test('下次通知同时考虑当天自动巡检、人工巡检、停用、跨年、逾期转交及延期', () => {
  const today = '2026-12-31'
  const auto = { enabled:true,lastAuto:today }
  const renewal = { ...plan,due:today,target:'handoff',status:'active' }
  assert.deepEqual(scheduledNotice(renewal,today,auto),{day:'2027-01-01',target:'owner'})
  assert.equal(isDue(renewal,today),true,'仍可手动处理')
  assert.deepEqual(scheduledNotice(renewal,today,{...auto,enabled:false}),{day:today,target:'customer'})
  assert.deepEqual(scheduledNotice({...renewal,snooze:'2027-01-08'},today,auto),{day:'2027-01-08',target:'owner'})
  assert.deepEqual(scheduledNotice({...plan,lastDay:today},today,auto),{day:'2027-01-03',target:'inbox'})
})

async function setup(t, { target='inbox', send, file=':memory:', mail=true } = {}) {
  let time = new Date('2026-12-31T00:59:00Z')
  const outbox = []
  const mailer = {
    configured:mail,
    send:async (...args) => {
      outbox.push(args)
      return send ? send(...args) : { status:'sent',detail:'' }
    },
  }
  const create = () => createDesk(file,mailer,() => time)
  const desk = create()
  t.after(() => desk.close())
  const { id } = await desk.command('saveCustomer',customer)
  const data = { ...plan, target, customerId:id, confirmed:true, customerRev:1 }
  await desk.command('savePlan',data)
  return {
    desk, outbox, create, data,
    advance:ts => { time = new Date(ts) },
    task:() => desk.snapshot().plans[0],
    client:() => desk.snapshot().customers[0],
    scan:() => desk.command('inspect',{ ...inspectionPreview(desk.snapshot()), confirmed:true }),
  }
}

test('北京日期在 UTC 16 点切换，提前天数可跨年，闰日续约取次年二月末', () => {
  assert.deepEqual(clock(new Date('2026-12-31T16:00:00Z')), { day:'2027-01-01',time:'00:00' })
  assert.equal(nextDay(plan),'2026-12-31')
  assert.equal(daysUntil('2027-01-01','2026-12-29'),3)
  assert.equal(nextAnniversary('2028-02-29'),'2029-02-28')
  assert.equal(validDay('2027-02-29'),false)
  assert.equal(validDay('2028-02-29'),true)
  assert.equal(validDay('2027-13-40'),false)
  assert.equal(isDue({ ...plan,status:'active' },'2026-12-30'),false)
})

test('按时启动，双人各自收到独立内容，手动和自动巡检同日不重复', async t => {
  const { desk, outbox, advance, scan, task } = await setup(t, { target:'both' })
  await desk.tick()
  assert.equal(outbox.length,0)
  advance('2026-12-31T01:00:00Z')
  await desk.tick()
  await desk.tick()
  await scan()
  assert.equal(outbox.length,2)
  assert.equal(outbox[0][0],customer.email)
  assert.match(outbox[0][1].text,/测试客户/)
  assert.doesNotMatch(outbox[0][1].text,/负责人|私密备注|owner@/)
  assert.equal(outbox[1][0],customer.ownerEmail)
  assert.match(outbox[1][1].text,/财务负责人/)
  assert.equal(nextDay(task()),'2027-01-03')
  advance('2027-01-02T02:00:00Z')
  await desk.tick()
  assert.equal(outbox.length,2)
  advance('2027-01-10T02:00:00Z')
  await desk.tick()
  assert.equal(outbox.length,4)
  assert.equal(desk.snapshot().history.length,4)
})

test('可选逾期转交，到期前只发客户、逾期第一天只发负责人并按原间隔持续跟进', async t => {
  const { desk, task, advance, scan, outbox } = await setup(t,{ target:'handoff' })
  advance('2027-01-07T01:00:00Z')
  await desk.tick()
  assert.equal(nextDay(task()),'2027-01-08')
  advance('2027-01-08T01:00:00Z')
  const first=await scan()
  assert.equal(first.sent,1)
  assert.equal(nextDay(task()),'2027-01-11')
  advance('2027-01-09T01:00:00Z')
  await desk.tick()
  advance('2027-01-11T01:00:00Z')
  await desk.tick()
  assert.deepEqual(outbox.map(o=>o[0]),[customer.email,customer.ownerEmail,customer.ownerEmail])
  assert.match(outbox[1][1].text,/已过约定日期/)
  assert.doesNotMatch(outbox[0][1].text,/转交/)
})

test('同一 DSH_HOME 的两个进程共享领取记录，发送中禁止重复或改发', async t => {
  const dir = mkdtempSync(join(tmpdir(),'finance-desk-'))
  let release
  const file = join(dir,'test.sqlite')
  const deskA = await setup(t,{ target:'customer',file, send:() => new Promise(resolve => { release=resolve }) })
  const second = deskA.create()
  const job = deskA.scan()
  try {
    await assert.rejects(deskA.scan(),/正在巡检/)
    await second.command('inspect',{...inspectionPreview(second.snapshot()),confirmed:true})
    await assert.rejects(second.command('status',{...deskA.task(),status:'paused'}),/正在发送/)
    assert.equal(deskA.outbox.length,1)
  } finally {
    release({ status:'sent', detail:'' })
    await job
    await second.close()
  }
  const restarted=deskA.create()
  await restarted.command('inspect',{...inspectionPreview(restarted.snapshot()),confirmed:true})
  assert.equal(deskA.outbox.length,1)
  assert.equal(restarted.snapshot().history[0].status,'sent')
  await restarted.close()
  t.after(() => rmSync(dir,{recursive:true,force:true}))
})

test('仅工作台无需邮箱，推迟、暂停、恢复、完成和全局停用控制后续巡检', async t => {
  const { desk, task, client, outbox, advance, scan } = await setup(t,{mail:false})
  await desk.command('settings',{ enabled:false,time:'10:00',rev:0 })
  advance('2027-01-01T03:00:00Z')
  await desk.tick()
  assert.equal(desk.snapshot().history.length,0)
  await desk.command('snooze',{ ...task(),until:'2027-01-03' })
  await scan()
  assert.equal(desk.snapshot().history.length,0)
  advance('2027-01-03T03:00:00Z')
  assert.equal((await scan()).inbox,1)
  await desk.command('settings',{enabled:true,time:'10:00',rev:1})
  await desk.command('status',{ ...task(),status:'paused' })
  advance('2027-01-07T03:00:00Z')
  await desk.tick()
  assert.equal(desk.snapshot().history.length,1)
  await desk.command('status',{ ...task(),status:'active' })
  await scan()
  assert.equal(desk.snapshot().history.length,2)
  await desk.command('status',{ ...task(),status:'done' })
  advance('2027-03-01T03:00:00Z')
  await desk.tick()
  assert.equal(desk.snapshot().history.length,2)
  assert.equal(outbox.length,0)
  await assert.rejects(desk.command('deleteCustomer',client()),/先删除/)
  await desk.command('deletePlan',task())
  await desk.command('deleteCustomer',client())
  assert.equal(desk.snapshot().history.length,0)
  assert.equal(desk.snapshot().customers.length,0)
})

test('更换邮箱暂停关联的邮件计划，拒绝未确认和使用旧收件人版本的恢复',async t => {
  const { desk, task, client, outbox, scan } = await setup(t,{ target:'owner' })
  const previous=client()
  const current=task()
  const result=await desk.command('saveCustomer',{ ...previous,ownerEmail:'other@example.invalid' })
  assert.equal(result.paused,1)
  assert.equal(task().status,'paused')
  await scan()
  assert.equal(outbox.length,0)
  await assert.rejects(desk.command('saveCustomer',previous),/记录已更新/)
  await assert.rejects(desk.command('savePlan',current),/记录已更新/)
  await assert.rejects(desk.command('status',{ ...task(),status:'active',customerRev:1,confirmed:true }),/变更/)
  await assert.rejects(desk.command('status',{ ...task(),status:'active',customerRev:2 }),/确认/)
  await desk.command('status',{ ...task(),status:'active',customerRev:2,confirmed:true })
  await scan()
  assert.equal(outbox[0][0],'other@example.invalid')
})

test('失败只重试失败对象，结果未知暂停计划并禁止重试',async t => {
  let fail = true
  const { desk, task, scan, outbox } = await setup(t,{ target:'both',send:address => {
    if (address === customer.email) return { status:'sent',detail:'' }
    if (fail) return { status:'failed',detail:'未受理' }
    throw new Error('private connection failure')
  } })
  const counts = await scan()
  assert.equal(counts.failed,1)
  assert.equal(counts.sent,1)
  const [failed,sent] = desk.snapshot().history.sort((a,b) => a.status.localeCompare(b.status))
  const retry = id => desk.command('retry',{ id, rev:task().rev,customerRev:1,confirmed:true })
  await assert.rejects(retry(sent.id),/明确失败/)
  fail=false
  assert.equal(await retry(failed.id),'unknown')
  assert.equal(task().status,'paused')
  await assert.rejects(retry(failed.id),/明确失败/)
  await scan()
  assert.deepEqual(outbox.map(o=>o[0]),[customer.email,customer.ownerEmail,customer.ownerEmail])
  assert.doesNotMatch(JSON.stringify(desk.snapshot()),/private connection/)
})

test('计划校验、收件人、并发修改和发信配置均在 Host 确认',async t => {
  const { desk, data, task, client } = await setup(t,{mail:false})
  await assert.rejects(desk.command('savePlan',data),/相同/)
  await assert.rejects(desk.command('savePlan',{ ...task(),target:'customer',confirmed:true,customerRev:1 }),/发信邮箱/)
  await assert.rejects(desk.command('saveCustomer',{ ...client(), email:'a@example.org,evil@example.org' }),/邮箱格式/)
  await assert.rejects(desk.command('saveCustomer',{ ...client(), name:'Test\nBCC: test' }),/格式/)
  for (const overrides of [{due:'2026-02-30'},{lead:-1},{interval:0},{ interval:0.5 },{ type:'toString' },{target:'other'}]) {
    await assert.rejects(desk.command('savePlan',{...task(),...overrides}))
  }
  await assert.rejects(desk.command('settings',{ rev:0, enabled:true,time:'25:50' }))
  await assert.rejects(desk.command('inspect',{}),/确认/)
  await assert.rejects(desk.command('unknown',{}),/未识别/)
})

test('资料清单按收件进度只催缺项，全部收齐停止发送', async t => {
  const { desk, task, advance, outbox, scan } = await setup(t,{ target:'customer' })
  const documents = ['回单','报销单','回单',' 银行流水 ']
  await desk.command('savePlan',{ ...task(), type:'materials', documents, confirmed:true, customerRev:1 })
  assert.deepEqual(task().documents,['回单','报销单','银行流水'])
  await desk.command('received',{ ...task(), received:['回单'] })
  await scan()
  assert.doesNotMatch(outbox[0][1].text,/回单/)
  assert.match(outbox[0][1].text,/尚缺资料\n1. 报销单\n2. 银行流水/)
  await assert.rejects(desk.command('received',{ ...task(), received:['无效项目'] }))
  await desk.command('received',{ ...task(), received:task().documents })
  assert.equal(task().status,'done')
  await assert.rejects(desk.command('status',{ ...task(), status:'active', confirmed:true, customerRev:1 }),/已经收齐/)
  advance('2027-02-01T03:00:00Z')
  await desk.tick()
  assert.equal(outbox.length,1)
})

test('微信催收只列出缺件，区分所属月与截止日，修正收件后重新计算收齐日期', async t => {
  const { desk, task, advance, client } = await setup(t)
  const data = { ...task(), type:'materials', materialMonth:'2026-11', documents:['发票','银行回单'],
    title:'2026年12月内部跟进', message:'内部交接' }
  await assert.rejects(desk.command('savePlan',{...data,materialMonth:'2026-13'}),/所属月/)
  await desk.command('savePlan',data)
  await desk.command('received',{...task(),received:['银行回单']})
  const text=collectionText(task(),client())
  assert.match(text,/测试公司.*2026年11月.*2027-01-07[\s\S]*发票/)
  assert.doesNotMatch(text,/银行回单|内部|私密|负责人|@/)
  assert.match(collectionText({...task(),materialMonth:''},client()),/2026年12月/)
  assert.equal(collectionText({...task(),status:'paused'},client()),'')
  await desk.command('received',{...task(),received:task().documents})
  assert.equal(task().receivedDay,'2026-12-31')
  assert.equal(collectionText(task(),client()),'')
  advance('2027-01-05T03:00:00Z')
  await desk.command('savePlan',{...task(),receivedDay:'2027-01-02'})
  assert.equal(task().receivedDay,'2026-12-31')
  await desk.command('received',{...task(),received:[]})
  assert.equal(task().receivedDay,undefined)
  assert.equal(task().status,'done')
  await desk.command('received',{...task(),received:task().documents})
  assert.equal(task().receivedDay,'2027-01-05')
})

test('日历按未完成时的间隔推算，考虑暂停、延期、停用自动巡检及逾期转交',()=>{
  const p={...plan,status:'active',due:'2027-01-31',interval:2}
  const first='2027-01-28'
  const days=['2027-01-27','2027-01-28','2027-01-29','2027-01-30','2027-01-31','2027-02-01','2027-02-02']
  const shown=(overrides={},enabled=true)=>days.filter(d=>projectedReminder({...p,...overrides},first,d,enabled))
  assert.deepEqual(shown(),['2027-01-28','2027-01-30','2027-02-01'])
  assert.deepEqual(shown({interval:1}),days.slice(1))
  assert.deepEqual(shown({status:'paused'}),[])
  assert.deepEqual(shown({status:'done'}),[])
  assert.deepEqual(shown({},false),[first])
  assert.deepEqual(shown({target:'handoff',interval:3}),['2027-01-28','2027-01-31','2027-02-01'])
  assert.deepEqual(shown({target:'handoff',interval:7}),['2027-01-28','2027-02-01'])
})

test('下月催收识别跨年、闰月末和跨期做账，绝不复制投递授权、收件或上期状态',()=>{
  const plan={ type:'materials',id:'old',title:'11月资料',customerId:'company',target:'customer',
    materialMonth:'2026-11',due:'2026-12-31',lead:3,interval:1,documents:['回单'],received:['回单'],
    status:'done',message:'旧话术',confirmed:true,lastDay:'2026-12-28',receivedDay:'2026-12-29' }
  assert.deepEqual(nextCollection(plan),{type:'materials',customerId:'company',previousPlanId:'old',materialMonth:'2026-12',
    title:'2026年12月资料催收',due:'2027-01-31',lead:3,interval:1,documents:['回单'],target:'inbox'})
  for(const [due,next] of [['2027-01-31','2027-02-28'],['2028-01-31','2028-02-29'],
    ['2028-02-29','2028-03-31'],['2027-02-12','2027-03-12'],['2027-04-30','2027-05-31']]){
    assert.equal(nextCollection({...plan,due}).due,next)
  }
  assert.equal(nextCollection({...plan,materialMonth:''}).materialMonth,'')
  assert.equal(nextCollection({...plan,due:'9998-12-31'}),null)
  assert.equal(statedMonth({...plan,materialMonth:'',title:'2026年1月资料'}),'2026-01')
  assert.equal(statedMonth({...plan,materialMonth:'',title:'0000年1月资料'}),'')
  assert.equal(statedMonth({...plan,materialMonth:'',title:'12月资料'}),'')
})

test('跨月草稿只关联同一客户的收齐计划，修改日期后仍可找到，两个窗口不能重复安排',async t=>{
  const { desk,task }=await setup(t)
  await desk.command('savePlan',{...task(),type:'materials',documents:['回单'],materialMonth:'2026-12'})
  const parentId=task().id
  const draft=nextCollection(task())
  await assert.rejects(desk.command('savePlan',draft),/原计划已变更/)
  await desk.command('received',{...task(),received:['回单']})
  const other=await desk.command('saveCustomer',{name:'另一家企业'})
  await assert.rejects(desk.command('savePlan',{...draft,customerId:other.id}),/原计划已变更/)
  await desk.command('savePlan',{...draft,due:'2027-02-09',title:'一月银行回单'})
  assert.equal(task().previousPlanId,parentId)
  assert.equal(existingCollection(desk.snapshot().plans,draft)?.id,task().id)
  await assert.rejects(desk.command('savePlan',draft),/下月计划已存在/)
  await desk.command('received',{...task(),received:['回单']})
  await assert.rejects(desk.command('savePlan',draft),/下月计划已存在/)
  await desk.command('deletePlan',task())
  await desk.command('savePlan',draft)
  assert.equal(task().previousPlanId,parentId)
  assert.equal(task().status,'active')
  assert.deepEqual(task().received,[])
})

test('兼容手动建立的同名下月计划，避免串联同名客户、其他月份或别的清单',()=>{
  const next=nextCollection({...plan,type:'materials',customerId:'c1',id:'p1',materialMonth:'2026-12',documents:['回单']})
  const manual={...next,previousPlanId:undefined,id:'manual'}
  const others=[{...manual,customerId:'c2'},{...manual,materialMonth:'2027-02'},{...manual,title:'其他清单'},
    {...manual,due:'2027-01-12'},{...manual,previousPlanId:'another'}]
  assert.equal(existingCollection(others,next),undefined)
  assert.equal(existingCollection([...others,manual],next),manual)
  assert.equal(existingCollection([manual,{...next,id:'linked'}],next).id,'linked')
})

test('手动巡检只发预览过的计划，跳过其他窗口修改或新增的通知，跨日须重新预览', async t => {
  const { desk, task, client, advance, outbox, data, scan } = await setup(t,{ target:'customer' })
  const preview = () => ({ ...inspectionPreview(desk.snapshot()), confirmed:true })
  const before = preview()
  await desk.command('savePlan',{ ...task(), title:'更新后的标题', customerRev:1, confirmed:true })
  await desk.command('savePlan',{ ...data, title:'新任务' })
  assert.equal((await desk.command('inspect',before)).skipped,1)
  assert.equal(outbox.length,0)
  const updated = preview()
  await desk.command('saveCustomer',{ ...client(), contact:'新联系人' })
  assert.equal((await desk.command('inspect',updated)).skipped,2)
  assert.equal(outbox.length,0)
  advance('2027-01-01T01:00:00Z')
  await assert.rejects(desk.command('inspect',updated),/重新打开/)
  await assert.rejects(desk.command('inspect',{confirmed:true}),/重新打开/)
  assert.equal((await scan()).sent,2)
})

test('同一客户同一天的同名同类型事项不能通过恢复旧计划重复发出', async t => {
  const { desk, task, data } = await setup(t)
  await desk.command('status',{ ...task(), status:'done' })
  const completed = task()
  await desk.command('savePlan',data)
  await assert.rejects(desk.command('status',{ ...completed,status:'active' }),/相同/)
})

test('客户停发同时暂停涉及客户的计划，保留负责人和工作台提醒，取消停发不会自动恢复',async t => {
  const { desk, client, outbox, data, scan }=await setup(t,{ target:'customer' })
  for(const target of ['inbox','owner','both','handoff']) {
    await desk.command('savePlan',{ ...data,target,title:target })
  }
  const change=await desk.command('saveCustomer',{ ...client(),stopMail:true })
  assert.equal(change.paused,3)
  const first=desk.snapshot().plans.find(p=>p.target==='customer')
  await assert.rejects(desk.command('status',{ ...first,status:'active',customerRev:2,confirmed:true }),/停发/)
  await assert.rejects(desk.command('savePlan',{ ...data,title:'新计划',customerRev:2 }),/停发/)
  const counts=await scan()
  assert.equal(counts.inbox,1)
  assert.deepEqual(outbox.map(o=>o[0]),[customer.ownerEmail])
  await desk.command('saveCustomer',{ ...client(),stopMail:false })
  assert.equal(desk.snapshot().plans.filter(p=>p.status==='paused').length,3)
})

test('沟通记录按客户分页且不混入邮件，回访计划与记录原子写入，删除记录不删计划',async t=>{
  const { desk, client, scan, outbox }=await setup(t,{target:'customer'})
  const log={ id:client().id,rev:client().rev,channel:'phone',detail:'内部沟通结果',nextVisit:'2027-01-03' }
  await desk.command('addContact',log)
  assert.equal(desk.snapshot().plans[0].type,'visit')
  assert.equal(desk.snapshot().plans[0].target,'inbox')
  await assert.rejects(desk.command('addContact',log),/相同/)
  await assert.rejects(desk.command('addContact',{ ...log,nextVisit:'2026-01-01' }),/早于/)
  await assert.rejects(desk.command('addContact',{ ...log,channel:'invalid' }),/方式/)
  assert.equal(desk.contacts(client().id).rows.length,1)
  assert.equal(client().lastContact>0,true)
  await scan()
  assert.doesNotMatch(JSON.stringify(outbox),/内部沟通结果/)
  for(let i=0;i<12;i++) await desk.command('addContact',{ ...log,detail:'记录'+i,nextVisit:'' })
  const first=desk.contacts(client().id)
  const second=desk.contacts(client().id,first.next)
  assert.equal(first.rows.length,10)
  assert.equal(second.rows.length,3)
  assert.equal(second.rows[2].detail,log.detail)
  assert.equal(second.next,0)
  const other=await desk.command('saveCustomer',{name:'另一家测试企业'})
  await assert.rejects(desk.command('deleteContact',{customerId:other.id,id:first.rows[0].id}),/记录已更新/)
  assert.equal(desk.contacts(other.id).rows.length,0)
  await desk.command('deleteContact',{customerId:log.id,id:first.rows[0].id})
  assert.equal(desk.contacts(log.id).rows[0].detail,'记录10')
  assert.equal(desk.snapshot().plans.length,2)
})
