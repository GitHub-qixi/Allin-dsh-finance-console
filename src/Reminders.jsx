import { useState } from 'react'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronDown } from 'lucide-react'
import { CustomerEditor } from './Customers.jsx'
import { AlarmClock, Bell, Bot, CalendarClock, Check, CheckCheck, Edit3, Mail,
  Pause, Play, Plus, RefreshCw, Settings2, Trash2, UserPlus, MessageSquarePlus } from 'lucide-react'
import {
  MONTHLY_DOCUMENTS, RESULTS, STATUS, TARGETS, TYPES, addDays, daysUntil, isDue, nextAnniversary, messageFor,
  inspectionPreview, recipients, recipientIssue, scheduledNotice, validDay,
} from '../shared/followup.js'
import { Badge, Btn, DateField, Empty, Field, Filters, Head, IconBtn, Mark, Modal, Rows, SearchBox, Select,
  byId, dueLabel, matches, timeLabel, useDesk, SwitchField } from './ui.jsx'

const options = { all:'全部', today:'今日待提醒', late:'已逾期', renewal:'30 天内续约', paused:'已暂停', done:'已完成', history:'通知记录' }
function inScope(p, filter, today) {
  if (filter === 'all') return true
  if (filter === 'paused' || filter === 'done') return p.status === filter
  if (p.status !== 'active') return false
  if (filter === 'renewal') return p.type === 'renewal' && p.due >= today && daysUntil(p.due, today) <= 30
  return filter === 'late' ? p.due < today : isDue(p, today)
}

function History({ history, today, plans }) {
  const { show, query } = useDesk()
  const rows = history.filter(h => matches(query,h.name,h.title,TARGETS[h.role],RESULTS[h.status]))
  return <div className="fc-list">
    <Rows items={rows} key={query}>{h => {
      const plan = byId(plans,h.plan)
      const retry = h.status === 'failed' && h.day === today && plan?.status === 'active' && !plan.snooze
      return <div className="fc-row" key={h.id}>
        <Mark icon={h.role === 'inbox' ? Bell : Mail} tone="tax"/>
        <div className="fc-main"><strong>{h.title}</strong><small>{h.name}　{TARGETS[h.role]}</small></div>
        <div className="fc-count">
          <Badge tone={['failed','unknown'].includes(h.status) ? 'bad' : 'ok'}>{RESULTS[h.status]}</Badge>
          <small>{timeLabel(h.stamp)}</small>
        </div>
        {h.detail && <span className="fc-muted fc-detail-text">{h.detail}</span>}
        <div className="fc-actions">
          {retry && <Btn kind="soft" onClick={() => show('authorize',{ plan, receipt:h })}>重试</Btn>}
          <Btn kind="link" onClick={() => show('planDetail',plan)}>查看计划</Btn>
        </div>
      </div>
    }}</Rows>
    {!rows.length && <Empty icon={Bell} title="没有匹配的通知" info="运行巡检后，可在这里查看最近 500 条通知的处理状态。"/>}
  </div>
}

export function Reminders() {
  const { desk, show, filter, setFilter, query, setQuery } = useDesk()
  const { customers, plans, today, settings, running } = desk
  const clients = new Map(customers.map(c=>[c.id,c]))
  const list = filter==='history' ? [] : plans.filter(p => inScope(p,filter,today) && matches(query,p.title,TYPES[p.type],
    clients.get(p.customerId)?.name, clients.get(p.customerId)?.owner))
    .sort((a,b) => Number(b.status==='active')-Number(a.status==='active') || a.due.localeCompare(b.due))
  const create = () => show('plan', { due: today })
  return <>
    <Head title="催单与续约" info="按约定日期提前提醒，直到标记完成或暂停。">
      <Btn icon={Settings2} onClick={() => show('settings')}>巡检设置</Btn>
      <Btn kind="primary" icon={Plus} onClick={create}>新建跟进</Btn>
    </Head>
    <div className="fc-robot">
      <Mark tone="books" icon={Bot}/>
      <div className="fc-main"><strong>{settings.enabled ? '每天 ' + settings.time + ' 自动巡检' : '自动巡检已暂停'}</strong>
        <small>北京时间 · 上次巡检 {timeLabel(settings.lastScan)}　{desk.mail ? '已配置邮件' : '未配置邮件'}</small>
      </div>
      <Btn icon={RefreshCw} onClick={() => show('inspect')} disabled={running}>{running ? '巡检中' : '立即巡检'}</Btn>
    </div>
    <div className="fc-toolbar"><Filters options={options} value={filter} set={setFilter}/>
      <SearchBox value={query} onChange={setQuery} placeholder="搜索跟进记录"/></div>
    {filter === 'history' ? <History {...desk}/> : <div className="fc-list">
      <Rows items={list} key={filter+'|'+query}>{p => <div key={p.id} className="fc-row">
        <Mark icon={p.type === 'renewal' ? RefreshCw : CalendarClock} tone={p.type === 'renewal' ? 'people' : 'books'}/>
        <div className="fc-main"><button className="fc-title-btn" onClick={() => show('planDetail',p)}>{p.title}</button>
          <small>{clients.get(p.customerId)?.name}　{TYPES[p.type]}
            {!!p.documents?.length && '　已收 ' + p.received.length + '/' + p.documents.length}</small></div>
        <div className="fc-count"><Badge tone={p.status !== 'active' ? '' : p.due < today ? 'bad' : 'ok'}>
          {p.status === 'active' ? dueLabel(p.due,today) : STATUS[p.status]}</Badge><small>{p.due}</small></div>
        {p.status === 'active' && <div className="fc-notice-cell">
          <span>{TARGETS[p.target]}</span><small>{nextLabel(p,today,settings)}</small></div>}
        <div className="fc-actions">
          {p.status === 'active' && (p.documents?.length
            ? <Btn icon={Check} kind="soft" onClick={() => show('received', p)}>登记收件</Btn>
            : <Btn icon={Check} kind="soft" onClick={() => show('status', { plan:p, status:'done' })}>完成</Btn>)}
          {p.status === 'paused' && <Btn icon={Play} kind="soft" onClick={() => show('authorize',{plan:p})}>恢复</Btn>}
          <Btn kind="link" onClick={() => show('planDetail',p)}>详情</Btn>
          <IconBtn label={'编辑' + p.title} icon={Edit3} onClick={() => show('plan',p)}/>
        </div>
      </div>}</Rows>
      {!list.length && <Empty icon={CalendarClock} title={plans.length ? '此分类下暂无匹配的事项' : '还没有跟进计划'}
        info={customers.length ? '可设置服务续约、回款和资料催收。' : '先登记客户，再安排提醒。'}>
        <Btn icon={customers.length ? Plus : UserPlus} onClick={create}>{customers.length ? '新建跟进' : '添加客户并跟进'}</Btn>
      </Empty>}
    </div>}
  </>
}

function nextLabel(plan,today,settings) {
  const {day,target} = scheduledNotice(plan,today,settings)
  const when = day === today ? '下次巡检' : day
  return (settings.enabled ? when : '手动巡检' + (day > today ? '自 ' + day + ' 起' : '')) +
    (target === 'inbox' ? ' · 工作台提醒' : ' · 发给' + TARGETS[target])
}

function Preview({ plan, customer, only, day }) {
  if (!customer) return null
  return <div className="fc-preview">{recipients(plan,customer,day).filter(r => !only || r.role === only).map(r => {
    const msg = messageFor(plan,customer,r.role)
    return <div key={r.role}><strong>{plan.target === 'handoff' && (r.role === 'customer' ? '到期前及当天 · ' : '逾期后 · ')}
      {TARGETS[r.role]}　{r.address || (r.role === 'inbox' ? '不外发' : '待补邮箱')}</strong>
      <span>{msg.subject}</span><p>{msg.text}</p></div>
  })}</div>
}

function Schedule({plan,today,settings}) {
  return <div className="fc-schedule-note">
    <strong>{nextLabel(plan,today,settings)}</strong>
    <p>{settings.enabled ? '每天 ' + settings.time + '（北京时间）巡检' : '自动巡检已暂停'}，每 {plan.interval} 天提醒一次，直到完成或暂停。</p>
    {plan.target === 'both' && <p>客户和负责人分别收到邮件，彼此看不到对方邮箱。</p>}
    {plan.target === 'handoff' && <p>截至 {plan.due} 只通知客户，{addDays(plan.due,1)} 起只通知负责人。</p>}
    {settings.enabled && settings.lastAuto === today && isDue(plan,today) &&
      <p>今天已经自动巡检。需要今天提醒时，保存后可使用「立即巡检」。</p>}
  </div>
}

export function PlanEditor({ item }) {
  const { desk: { customers, today, settings, mail }, command, toast, hide, show } = useDesk()
  const [review, setReview] = useState(false)
  const [editing, editCustomer] = useState(null)
  const [details, update] = useState({
    customerId:customers.length===1 ? customers[0].id : '', type:'renewal', title:'代理记账服务续约', message:'',
    lead:30, interval:7, due:addDays(today, 30), target:'inbox', status:'active', ...item,
  })
  const [documentText, setDocuments] = useState((item.type === 'materials' ? item.documents || [] : MONTHLY_DOCUMENTS).join('\n'))
  const draft = { ...details, snooze:item.due === details.due ? item.snooze : '', documents:details.type === 'materials'
    ? [...new Set(documentText.split('\n').map(s => s.trim()).filter(Boolean))] : [] }
  const customer = byId(customers,draft.customerId)
  const email = draft.target !== 'inbox' && draft.status === 'active'
  const issue = email && (!mail ? '尚未配置发信邮箱，可先使用仅工作台提醒。' : recipientIssue(draft,customer))
  const bind = key => ({
    value:draft[key], onChange:e => update({ ...draft, [key]: e.target.value }),
  })
  function changeType(type) {
    const initial = ['代理记账服务续约', ...Object.values(TYPES)]
    update({ ...draft, type, title:initial.includes(draft.title) ? TYPES[type] : draft.title,
      lead:type === 'renewal' ? 30 : 3, interval:type === 'renewal' ? 7 : 1 })
  }
  async function submit(_,confirmed) {
    if (issue) throw new Error(issue)
    if (email && !review) { setReview(true); return }
    if (email && !confirmed) throw new Error('请核对通知并确认发送权限')
    await command('savePlan', { ...draft, lead:Number(draft.lead), interval:Number(draft.interval),
      confirmed, customerRev:customer?.rev })
    hide()
    toast(draft.status === 'active' ? '跟进计划已保存' : '已保存，原计划状态保持不变')
  }
  const ready = validDay(draft.due) && Number(draft.interval) >= 1 && Number(draft.interval) <= 365
    && Number(draft.lead) >= 0 && Number(draft.lead) <= 365
  if (editing) return <CustomerEditor item={editing} back={()=>editCustomer(null)}/>
  if (review && email && !issue) return <Modal key="review" title="核对邮件提醒" submit="保存计划"
    consent={JSON.stringify([draft,customer.rev])} onSubmit={submit} cancelLabel="返回修改" close={()=>setReview(false)}>
    <Schedule plan={draft} today={today} settings={settings}/>
    <Preview plan={draft} customer={customer}/>
  </Modal>
  return <Modal key="edit" wide title={item.id ? '编辑跟进计划' : '新建跟进'} onSubmit={submit}
    submit={email ? '预览邮件' : '保存计划'} disabled={!!issue || !customer}>
    {item.followup && <p className="fc-step-note">第 2 / 2 步　客户资料已保存。设置跟进计划，取消后仍可在客户管理中找到客户。</p>}
    <div className="fc-form">
      <Field label="客户"><Select required disabled={!!item.id} values={[[ '', '请选择跟进客户' ],...customers.map(c => [c.id,c.name])]} {...bind('customerId')}/></Field>
      <Field label="跟进类型"><Select values={TYPES} value={draft.type} onChange={e => changeType(e.target.value)}/></Field>
      <Field label="事项名称" wide><input required maxLength="100" {...bind('title')}/></Field>
      <DateField label="约定到期日" required {...bind('due')}/>
      <Field label="通知对象"><Select values={TARGETS} {...bind('target')}/></Field>
      {issue && <div className="fc-wide fc-warning fc-line" role="status"><span>{issue}</span>
        <div className="fc-actions">
          {customer && mail && !customer.stopMail && <Btn onClick={()=>editCustomer(customer)}>修改客户资料</Btn>}
          <Btn onClick={() => update({ ...details,target:'inbox' })}>切换为仅工作台</Btn>
        </div>
      </div>}
      {draft.target === 'inbox' && <small className="fc-wide fc-inbox-tip">只在工作台显示，不会向客户或负责人发邮件。</small>}
      {email && !issue && <small className="fc-wide fc-inbox-tip">{draft.target === 'handoff' && ready ?
        '到期日及之前只通知客户，' + addDays(draft.due,1) + ' 起只通知负责人。' : '请在下一步核对地址、内容和频率。'}预览不会发送邮件。</small>}
      <Field label="提前多少天开始"><input type="number" required min="0" max="365" {...bind('lead')}/></Field>
      <Field label="每隔多少天提醒"><input type="number" required min="1" max="365" {...bind('interval')}/></Field>
      {draft.type === 'materials' && <Field label="资料清单" hint="每行一项。后续只催未收资料，全部收齐后自动完成。" wide>
        <textarea value={documentText} onChange={e => setDocuments(e.target.value)} rows="4"/>
      </Field>}
      <Field label="提醒内容（选填）" wide><textarea rows="2" maxLength="1500" placeholder="留空时使用下方模板，可补充资料清单或续约事项。" {...bind('message')}/></Field>
    </div>
    {ready && (draft.status === 'active' ? <Schedule plan={draft} today={today} settings={settings}/> :
      <p>当前状态为{STATUS[draft.status]}，保存修改不会自动恢复提醒。</p>)}
    {!email && <Preview plan={draft} customer={customer}/>}
    {!customers.length && <Btn onClick={() => show('customer')}>先添加客户</Btn>}
  </Modal>
}

export function PlanDetail({ item }) {
  const { desk, show, command, toast } = useDesk()
  const customer = byId(desk.customers,item.customerId)
  const active = item.status === 'active'
  const latest = desk.history.filter(h => h.plan === item.id).slice(0,5)
  function remove() {
    show('confirm', { title:'删除计划', info:'删除「' + item.title + '」及其通知记录，之后将停止提醒。', submit:'删除', danger:true,
      action: async () => { await command('deletePlan',item); toast('已删除计划') } })
  }
  return <Modal title={item.title}>
    <div className="fc-line">{customer && <button className="fc-title-btn" onClick={()=>show('customerDetail',customer)}>{customer.name}</button>}
      <Badge>{TYPES[item.type]} · {STATUS[item.status]}</Badge></div>
    <p>到期日 {item.due}，提前 {item.lead} 天开始。</p>
    {active && <Schedule plan={item} today={desk.today} settings={desk.settings}/>}
    <div className="fc-actions">
      {!!item.documents?.length && <Btn icon={Check} kind="soft" onClick={() => show('received',item)}>
        登记收件（{item.received.length}/{item.documents.length}）</Btn>}
      {active ? <>
        <Btn kind="primary" icon={CheckCheck} onClick={() => show('status',{plan:item,status:'done'})}>完成</Btn>
        <Btn icon={AlarmClock} onClick={() => show('snooze',item)}>稍后提醒</Btn>
        <Btn icon={Pause} onClick={() => show('status',{plan:item,status:'paused'})}>暂停</Btn>
      </> : <Btn icon={Play} onClick={() => show('authorize',{ plan:item })}>恢复跟进</Btn>}
      <Btn icon={Edit3} onClick={() => show('plan',item)}>编辑</Btn>
      {customer && <Btn icon={MessageSquarePlus} onClick={()=>show('contact',customer)}>记录沟通</Btn>}
      <IconBtn icon={Trash2} label="删除计划" onClick={remove}/>
    </div>
    <Preview plan={item} customer={customer}/>
    {!!latest.length && <><strong>最近通知</strong>{latest.map(h => <div key={h.id} className="fc-line">
      <span>{timeLabel(h.stamp)}　{TARGETS[h.role]}</span><span>{RESULTS[h.status]} {h.detail}</span></div>)}</>}
  </Modal>
}

export function Received({ item }) {
  const { command, toast, hide } = useDesk()
  const [received, set] = useState(item.received)
  const complete = received.length === item.documents.length
  return <Modal title="登记收件" submit={complete ? '收齐并完成' : '保存进度'} onSubmit={async () => {
    await command('received',{ id:item.id,rev:item.rev,received })
    toast(complete ? '资料已收齐，后续提醒已停止' : '已保存收件进度')
    hide()
  }}>
    <p>{item.title} · 已收 {received.length}/{item.documents.length} 项。勾选已收到的资料，后续只提醒缺项。</p>
    {item.documents.map(name => <label className="fc-check" key={name}>
      <input type="checkbox" checked={received.includes(name)}
        onChange={e => set(e.target.checked ? [...received,name] : received.filter(s => s !== name))}/>{name}</label>)}
    {item.status === 'done' && <small>已经完成的计划不会自动恢复。需要再次提醒时，请在计划详情中恢复跟进。</small>}
  </Modal>
}

export function StatusDialog({ item: { plan, status } }) {
  const { command, hide, toast, show } = useDesk()
  const done = status === 'done'
  const renewal = done && plan.type === 'renewal'
  async function submit(mode) {
    await command('status', { ...plan, status })
    toast('已' + (done ? '完成' : '暂停') + '，停止后续提醒')
    if (mode === 'renew') {
      show('plan', { title:plan.title, customerId:plan.customerId, lead:plan.lead, interval:plan.interval,
        target:plan.target, message:plan.message, type:'renewal', due:nextAnniversary(plan.due) })
    } else hide()
  }
  return <Modal title={done ? '完成跟进' : '暂停提醒'} onSubmit={submit} submit={done ? '确认完成' : '确认暂停'}
    footer={renewal && <Btn type="submit" value="renew" icon={RefreshCw}>完成并安排下年</Btn>}>
    <p>「{plan.title}」将停止后续提醒，既有记录会保留。</p>
    {renewal && <p>选择安排下年后，核对新到期日与收件人并保存，新计划才会生效。</p>}
  </Modal>
}

export function SnoozeDialog({ item }) {
  const { desk, command, hide, toast } = useDesk()
  const first = addDays(desk.today,1)
  const [until,setUntil] = useState(first)
  return <Modal title="稍后提醒" onSubmit={async () => {
    await command('snooze',{ ...item, until }); hide(); toast('已推迟提醒')
  }}>
    <DateField label="不早于此日提醒" value={until} min={first} required onChange={e => setUntil(e.target.value)}/>
    <p>保留原到期日 {item.due} 和提醒间隔。</p>
    {validDay(until) && <Schedule plan={{ ...item, snooze:until }} today={desk.today} settings={desk.settings}/>}
  </Modal>
}

export function Authorize({ item: { plan,receipt } }) {
  const { desk, command, hide, toast } = useDesk()
  const customer = byId(desk.customers,plan.customerId)
  async function submit(_,confirmed) {
    if (!customer) throw new Error('客户已变更，请刷新后重试')
    const data = { rev:plan.rev, customerRev:customer.rev, confirmed }
    if (receipt) {
      const status = await command('retry',{ ...data,id:receipt.id })
      toast(RESULTS[status])
    } else {
      await command('status',{ ...data,id:plan.id,status:'active' })
      toast('已恢复跟进')
    }
    hide()
  }
  return <Modal title={receipt ? '重试未发送的邮件' : '恢复跟进'} onSubmit={submit} submit={receipt ? '立即重试' : '恢复'}
    consent={plan.target !== 'inbox' && JSON.stringify([plan.rev,customer?.rev])}>
    <p>{receipt ? '仅发送给上次明确失败的对象，请确认当前内容。' :
      '恢复后从下次满足条件的巡检开始，按每 ' + plan.interval + ' 天的间隔提醒。'}</p>
    <Preview plan={plan} customer={customer} only={receipt?.role}/>
  </Modal>
}

export function Inspect() {
  const { desk: current, command, hide, toast } = useDesk()
  const [desk] = useState(current)
  const due = desk.plans.filter(p => isDue(p,desk.today))
  const external = due.filter(p => p.target !== 'inbox')
  async function submit(_,confirmed) {
    const r = await command('inspect',{ ...inspectionPreview(desk), confirmed:!external.length || confirmed })
    toast('巡检完成，工作台提醒 ' + r.inbox + ' 条，邮件受理 ' + r.sent + ' 封，未发送 ' + r.failed + ' 封，待核对 ' + r.unknown + ' 封'
      + (r.skipped ? '，已跳过 ' + r.skipped + ' 个有变动的计划' : ''))
    hide()
  }
  return <Modal title="立即巡检" submit="执行本次巡检" onSubmit={submit} consent={external.length > 0 && 'inspect'}>
    <p>当前有 {due.length} 个计划符合条件，含 {external.length} 个邮件计划。本次忽略自动巡检时间与总开关，已暂停、已完成及今日已提醒的计划会跳过。</p>
    {due.map(p => p.target === 'inbox'
      ? <div key={p.id} className="fc-line"><span>{byId(desk.customers,p.customerId)?.name} · {p.title}</span><small>仅工作台</small></div>
      : <details key={p.id}><summary>{byId(desk.customers,p.customerId)?.name} · {p.title} · {recipients(p,byId(desk.customers,p.customerId),desk.today).map(r => r.address).join('、')}</summary>
        <Preview plan={p} customer={byId(desk.customers,p.customerId)} day={desk.today}/></details>)}
  </Modal>
}

export function Settings() {
  const { desk:{settings,mail}, command, toast, hide } = useDesk()
  const [value, set] = useState(settings)
  const [status, report] = useState('')
  async function verify() {
    report('检测中…')
    try { report((await command('verify',{})).verified ? '连接与认证通过' : '连接失败，请检查发信配置') }
    catch (e) { report(e.message) }
  }
  return <Modal title="巡检设置" onSubmit={async () => {
    await command('settings',value); toast('巡检设置已保存'); hide()
  }}>
    <SwitchField label="启用每日自动巡检" checked={value.enabled} set={enabled => set({ ...value,enabled })}/>
    <Field label="每日巡检时间（北京时间）"><input type="time" required value={value.time} onChange={e => set({ ...value,time:e.target.value })}/></Field>
    <p>DSH 后台运行即可，关闭工作台页面不影响巡检。当日错过巡检时，重启 DSH 会补查一次。今天巡检后新建的事项可用「立即巡检」。</p>
    <hr/>
    <div className="fc-line"><strong>邮件通知</strong><Badge tone={mail ? 'ok' : ''}>{mail ? '已配置' : '未配置'}</Badge></div>
    <p>{mail ? '可以先检测邮箱是否可用。' : '工作台提醒可直接使用。给客户或负责人发邮件，需要先由管理员配置发信邮箱。'}</p>
    <Collapsible.Root className="fc-collapse">
      <Collapsible.Trigger className="fc-line">管理员配置说明<ChevronDown size={15}/></Collapsible.Trigger>
      <Collapsible.Content>
        <p>在运行 DSH 的环境中设置下列变量并重启 DSH。发信授权码仅供后台连接邮件服务器使用。</p>
        <div className="fc-code">FINANCE_SMTP_HOST　服务器地址<br/>FINANCE_SMTP_PORT　端口（默认 465）<br/>
          FINANCE_SMTP_USER　登录名<br/>FINANCE_SMTP_PASS　发信授权码<br/>
          FINANCE_SMTP_FROM　发件邮箱（默认同登录名）</div>
      </Collapsible.Content>
    </Collapsible.Root>
    <div className="fc-actions"><Btn icon={Mail} disabled={!mail || status==='检测中…'} onClick={verify}>检测连接</Btn><small>{status || '检测不会发送邮件。'}</small></div>
  </Modal>
}
