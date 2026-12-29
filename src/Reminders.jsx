import { useRef, useState } from 'react'
import * as Collapsible from '@radix-ui/react-collapsible'
import { ChevronDown, Copy, Eye, FileSearch } from 'lucide-react'
import { QUERIES } from '../shared/platforms.js'
import { Destinations, GroupCheck, viaIM, groupPlan, channelConsent } from './Delivery.jsx'
import { CustomerEditor } from './Customers.jsx'
import { MessagesSquare, AlarmClock, Bell, Bot, CalendarClock, Check, CheckCheck, Edit3, Mail,
  Pause, Play, Plus, RefreshCw, Settings2, Trash2, UserPlus, MessageSquarePlus } from 'lucide-react'
import {
  MONTHLY_DOCUMENTS, RESULTS, STATUS, TARGETS, TYPES, addDays, daysUntil, isDue, nextAnniversary, messageFor,
  collectionText, existingCollection, inspectionPreview, missingDocuments, monthLabel, nextCollection, recipients,
  deliveryIssue, receiptLabel, scheduledNotice, statedMonth, validDay,
} from '../shared/followup.js'
import { Badge, Btn, DateField, Empty, Field, Filters, Head, IconBtn, Mark, Modal, Rows, SearchBox, Select,
  byId, dueLabel, matches, timeLabel, useDesk, SwitchField } from './ui.jsx'

const options = { all:'全部', today:'今日待提醒', late:'已逾期', collection:'本月收件', renewal:'30 天内续约', paused:'已暂停', done:'已完成', history:'通知记录' }
function inScope(p, filter, today) {
  if (filter === 'all') return true
  if (filter==='collection') return p.type==='materials' && statedMonth(p)===today.slice(0,7) && p.documents?.length
  if (filter === 'paused' || filter === 'done') return p.status === filter
  if (p.status !== 'active') return false
  if (filter === 'renewal') return p.type === 'renewal' && p.due >= today && daysUntil(p.due, today) <= 30
  return filter === 'late' ? p.due < today : isDue(p, today)
}

export function RemindMe({ plan }) {
  const { desk, command, toast, show } = useDesk()
  const [busy,setBusy] = useState(false)
  if (!isDue(plan,desk.today)) return null
  if (plan.target!=='inbox') return <Btn kind="link" icon={viaIM(plan)?MessagesSquare:Mail}
    onClick={()=>show('inspect',{planId:plan.id})} disabled={desk.running}>单独通知</Btn>
  async function remind() {
    setBusy(true)
    try {
      const preview = inspectionPreview({ ...desk, plans:[plan] })
      const result = await command('inspect',{ ...preview,confirmed:true })
      toast(result.inbox ? '已在工作台提醒，仅处理这项计划' : '计划已变更或已提醒，请核对通知记录')
    } catch (error) { toast(error.message) }
    finally { setBusy(false) }
  }
  return <Btn kind="link" icon={Bell} onClick={remind} disabled={busy || desk.running}>现在提醒我</Btn>
}

function History({ history, today, plans }) {
  const { show, query,desk } = useDesk()
  const rows = history.filter(h => matches(query,h.name,h.title,TARGETS[h.role],receiptLabel(h),h.channelLabel))
  return <div className="fc-list">
    <Rows items={rows} key={query}>{h => {
      const plan = byId(plans,h.plan)
      const retry = (plan?.routes?.[h.role]?.id || null)===(h.routeId||null) && h.status === 'failed' && h.day === today && plan?.status === 'active' && !plan.snooze
      return <div className="fc-row" key={h.id}>
        <Mark icon={h.role === 'inbox' ? Bell : h.routeId ? MessagesSquare : Mail} tone="tax"/>
        <div className="fc-main"><strong>{h.title}</strong><small>{h.name}　{TARGETS[h.role]}{h.directCustomer?' · 单封邮件':h.routeId?' · '+h.channelLabel:''}</small></div>
        <div className="fc-count">
          <Badge tone={['failed','unknown'].includes(h.status) ? 'bad' : 'ok'}>{receiptLabel(h)}</Badge>
          <small>{timeLabel(h.stamp)}</small>
        </div>
        {h.detail && <span className="fc-muted fc-detail-text">{h.detail}</span>}
        <div className="fc-actions">
          {retry && <Btn kind="soft" onClick={() => show('authorize',{ plan, receipt:h })}>重试</Btn>}
          {h.directCustomer ? <Btn kind="link" onClick={()=>show('customerDetail',byId(desk.customers,h.directCustomer))}>查看客户</Btn> :
            <Btn kind="link" onClick={() => show('planDetail',plan)}>查看计划</Btn>}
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
  const reminded = new Set(desk.history.filter(h=>h.day===today && h.status==='inbox').map(h=>h.plan))
  const list = filter==='history' ? [] : plans.filter(p => inScope(p,filter,today) && matches(query,p.title,TYPES[p.type],
    clients.get(p.customerId)?.name, clients.get(p.customerId)?.owner, p.materialMonth, monthLabel(p.materialMonth)))
    .sort((a,b) => Number(b.status==='active')-Number(a.status==='active') || a.due.localeCompare(b.due))
  const create = () => show('plan', { due: today })
  return <>
    <Head title="催单与续约" info="按约定日期提前提醒，直到标记完成或暂停。">
      <Btn icon={MessagesSquare} onClick={()=>show('channels')}>通知渠道</Btn>
      <Btn icon={Settings2} onClick={() => show('settings')}>巡检设置</Btn>
      <Btn kind="primary" icon={Plus} onClick={create}>新建跟进</Btn>
    </Head>
    <div className="fc-robot">
      <Mark tone="books" icon={Bot}/>
      <div className="fc-main"><strong>{settings.enabled ? '每天 ' + settings.time + ' 自动巡检' : '自动巡检已暂停'}</strong>
        <small>北京时间 · 上次巡检 {timeLabel(settings.lastScan)}　{desk.mail ? '已配置邮件' : '未配置邮件'}　{!desk.im?'正在读取频道':desk.im.enabled ? desk.im.sessions.filter(s=>s.online).length+' 个在线会话':'频道待配置'}</small>
      </div>
      <Btn icon={RefreshCw} title="先预览所有客户今天符合条件的计划" onClick={() => show('inspect')} disabled={running}>
        {running ? '巡检中' : '立即巡检'}
      </Btn>
    </div>
    <div className="fc-toolbar"><Filters options={options} value={filter} set={setFilter}/>
      <SearchBox value={query} onChange={setQuery} placeholder="搜索跟进记录"/></div>
    {filter === 'history' ? <History {...desk}/> : <div className="fc-list">
      <Rows items={list} key={filter+'|'+query}>{p => {
        const missing = missingDocuments(p)
        const pending = isDue(p,today)
        const unavailable=p.target!=='inbox' && recipients(p,clients.get(p.customerId),today).some(r=>
          r.channel ? desk.im && !desk.im.sessions.some(s=>s.id===r.channel.id && s.online) : !desk.mail)
        return <div key={p.id} className="fc-row fc-plan-row">
        <Mark icon={p.type === 'renewal' ? RefreshCw : CalendarClock} tone={p.type === 'renewal' ? 'people' : 'books'}/>
        <div className="fc-main"><button className="fc-title-btn" onClick={() => show('planDetail',p)}>{p.title}</button>
          <small>{clients.get(p.customerId)?.name}　{TYPES[p.type]}
            {p.materialMonth && ' · '+monthLabel(p.materialMonth)}
            {!!p.documents?.length && '　已收 ' + p.received.length + '/' + p.documents.length}</small>
          {!!p.documents?.length && <progress aria-label="收件进度" value={p.received.length} max={p.documents.length}/>}
          {p.status==='active' && missing.length>0 && <small className="fc-missing" title={missing.join('、')}>
            尚缺 {missing.slice(0,2).join('、')}{missing.length>2 && '等 '+missing.length+' 项'}</small>}
        </div>
        <div className="fc-count"><Badge tone={p.status !== 'active' ? '' : p.due < today ? 'bad' : 'ok'}>
          {p.status === 'active' ? dueLabel(p.due,today) : STATUS[p.status]}</Badge><small className="fc-date-due">{p.due}</small></div>
        {p.status !== 'active' ? <div className="fc-notice-cell fc-inactive-status" aria-hidden="true"/> : <div className="fc-notice-cell">
          <span>{TARGETS[p.target]}{p.target!=='inbox' && ' · '+[...new Set(recipients(p,clients.get(p.customerId),today).map(r=>r.channel?.label.split(' · ')[0] || '邮件'))].join('、')}</span>
          {unavailable && <small className="fc-negative">渠道不可用，自动巡检将等待连接</small>}
          {pending && <div className="fc-due-now"><small className="fc-pending">今天尚未提醒</small><RemindMe plan={p}/></div>}
          {reminded.has(p.id) && <small>今天已在工作台提醒</small>}
          <small className="fc-date-next">{nextLabel(p,today,settings)}</small></div>}
        <div className="fc-actions">
          {p.status==='done' && !!p.documents?.length && !missing.length &&
            <Reconcile customer={clients.get(p.customerId)} plan={p}/>}
          {p.status === 'active' && (p.documents?.length
            ? <Btn icon={Check} kind="soft" onClick={() => show('received', p)}>登记收件</Btn>
            : <Btn icon={Check} kind="soft" onClick={() => show('status', { plan:p, status:'done' })}>完成</Btn>)}
          {p.status === 'paused' && <Btn icon={Play} kind="soft" onClick={() => show('authorize',{plan:p})}>恢复</Btn>}
          <Btn kind="link" onClick={() => show('planDetail',p)}>详情</Btn>
          <IconBtn label={'编辑' + p.title} icon={Edit3} onClick={() => show('plan',p)}/>
        </div>
      </div>}}</Rows>
      {!list.length && filter==='today' && !query && plans.length>0 ? <Empty icon={CheckCheck}
        title="今天没有待提醒的事项" info="已处理的事项可在通知记录中查看。">
        <Btn icon={Bell} onClick={()=>setFilter('history')}>查看通知记录</Btn>
      </Empty> : !list.length && <Empty icon={CalendarClock} title={plans.length ? '此分类下暂无匹配的事项' : '还没有跟进计划'}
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

function CollectionNote({ text }) {
  const input = useRef(null)
  const [result,setResult] = useState(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult({ text, message:'已复制，粘贴前请核对客户。工作台没有发送消息。' })
    } catch {
      input.current?.focus()
      input.current?.select()
      setResult({ text, message:'无法自动复制，已选中文字。请使用系统复制功能。' })
    }
  }
  return <section className="fc-copy-note" aria-label="给客户的催收话术">
    <div className="fc-line">
      <strong>微信催收话术</strong>
      <Btn kind="soft" icon={Copy} onClick={copy}>复制微信话术</Btn>
    </div>
    <textarea ref={input} aria-label="催收话术" rows={Math.min(8,text.split('\n').length+1)}
      readOnly value={text} onFocus={e=>e.currentTarget.select()}/>
    <small role="status">{result?.text === text ? result.message : '仅列出尚缺资料，复制后由你自行发送。'}</small>
  </section>
}

function Schedule({plan,today,settings}) {
  return <div className="fc-schedule-note">
    <strong>{nextLabel(plan,today,settings)}</strong>
    <p>{settings.enabled ? '每天 ' + settings.time + '（北京时间）巡检' : '自动巡检已暂停'}，每 {plan.interval} 天提醒一次，直到完成或暂停。</p>
    {plan.target === 'both' && <p>{viaIM(plan)?'按各自选择的渠道分别通知客户与负责人。':'客户和负责人分别收到邮件，彼此看不到对方邮箱。'}</p>}
    {plan.target === 'handoff' && <p>截至 {plan.due} 只通知客户，{addDays(plan.due,1)} 起只通知负责人。</p>}
    {plan.target!=='inbox' && settings.enabled && settings.lastAuto === today && isDue(plan,today) &&
      <p>今天已经自动巡检。如需今天通知，可用“单独通知”预览本项，或用“立即巡检”核对所有客户的待提醒计划。</p>}
  </div>
}

export function PlanEditor({ item }) {
  const { desk: { customers, today, settings, mail, im }, command, toast, hide, go, show } = useDesk()
  const [review, setReview] = useState(false)
  const [groupConfirmed,confirmGroup]=useState(false)
  const [editing, editCustomer] = useState(null)
  const [details, update] = useState({
    customerId:customers.length===1 ? customers[0].id : '', type:'renewal', title:'代理记账服务续约', message:'',
    lead:30, interval:7, due:addDays(today, 30), target:'inbox', status:'active', materialMonth:'', ...item,
  })
  const [documentText, setDocuments] = useState((item.type === 'materials' ? item.documents || [] : MONTHLY_DOCUMENTS).join('\n'))
  const draft = { ...details, snooze:item.due === details.due ? item.snooze : '', documents:details.type === 'materials'
    ? [...new Set(documentText.split('\n').map(s => s.trim()).filter(Boolean))] : [] }
  const customer = byId(customers,draft.customerId)
  const external = draft.target !== 'inbox' && draft.status === 'active'
  const issue = external && deliveryIssue(draft,customer,mail,im)
  const group = groupPlan(draft)
  const channel = viaIM(draft)
  const bind = key => ({
    value:draft[key], onChange:e => update({ ...draft, [key]: e.target.value,
      ...(['customerId','target'].includes(key) && {routes:{}}) }),
  })
  function changeType(type) {
    const initial = ['代理记账服务续约', ...Object.values(TYPES)]
    update({ ...draft, type, title:initial.includes(draft.title) ? TYPES[type] : draft.title,
      lead:type === 'renewal' ? 30 : 3, interval:type === 'renewal' ? 7 : 1 })
  }
  async function submit(_,confirmed) {
    if (issue) throw new Error(issue)
    if (external && !review) { confirmGroup(false); setReview(true); return }
    if (external && !confirmed) throw new Error('请核对通知并确认发送权限')
    await command('savePlan', { ...draft, lead:Number(draft.lead), interval:Number(draft.interval),
      confirmed, groupConfirmed, customerRev:customer?.rev })
    if (item.fromMonth) go('plans')
    else hide()
    toast(item.fromMonth ? '已创建下月计划，原收件记录已保留' :
      draft.status === 'active' ? '跟进计划已保存' : '已保存，原计划状态保持不变')
  }
  const ready = validDay(draft.due) && Number(draft.interval) >= 1 && Number(draft.interval) <= 365
    && Number(draft.lead) >= 0 && Number(draft.lead) <= 365
  if (editing) return <CustomerEditor item={editing} back={()=>editCustomer(null)}/>
  if (review && external && !issue) return <Modal key="review" title={channel?'核对频道提醒':'核对邮件提醒'} submit="保存计划"
    disabled={group && !groupConfirmed} consentLabel={channel?channelConsent:undefined}
    consent={JSON.stringify([draft,customer.rev])} onSubmit={submit} cancelLabel="返回修改" close={()=>setReview(false)}>
    <Schedule plan={draft} today={today} settings={settings}/>
    <Preview plan={draft} customer={customer}/>
    {group && <GroupCheck checked={groupConfirmed} onChange={confirmGroup}/>}
  </Modal>
  return <Modal key="edit" wide title={item.id ? '编辑跟进计划' : item.fromMonth ? '核对下月计划' : '新建跟进'} onSubmit={submit}
    submit={external ? (channel?'预览通知':'预览邮件') : '保存计划'} disabled={!!issue || !customer}>
    {item.followup && <p className="fc-step-note">第 2 / 2 步　客户资料已保存。设置跟进计划，取消后仍可在客户管理中找到客户。</p>}
    {item.fromMonth && <p className="fc-step-note">本期已收齐。下月沿用清单和提醒间隔，收件从零开始。请核对所属月、到期日和通知对象，保存后才会新建计划。</p>}
    {ready && draft.target==='inbox' && isDue(draft,today) &&
      settings.enabled && settings.lastAuto===today && <small className="fc-step-note">
        今天已完成自动巡检。保存后在「催单与续约」点「现在提醒我」，只提醒这项计划，不处理其他客户。
      </small>}
    <div className="fc-form">
      <Field label="客户"><Select required disabled={!!item.id || item.fromMonth} values={[[ '', '请选择跟进客户' ],...customers.map(c => [c.id,c.name])]} {...bind('customerId')}/></Field>
      <Field label="跟进类型"><Select disabled={!!item.fromMonth} values={TYPES} value={draft.type} onChange={e => changeType(e.target.value)}/></Field>
      <Field label="事项名称" wide><input required maxLength="100" {...bind('title')}/></Field>
      <DateField label="约定到期日" required {...bind('due')}/>
      <Field label="通知对象"><Select values={TARGETS} {...bind('target')}/></Field>
      {draft.target!=='inbox' && <Destinations plan={draft} update={update}/>}
      {issue && <div className="fc-wide fc-warning fc-line" role="status"><span>{issue}</span>
        <div className="fc-actions">
          {customer && mail && !customer.stopMail && <Btn onClick={()=>editCustomer(customer)}>修改客户资料</Btn>}
          <Btn onClick={() => update({ ...details,target:'inbox',routes:{} })}>切换为仅工作台</Btn>
        </div>
      </div>}
      {draft.target === 'inbox' && <small className="fc-wide fc-inbox-tip">只在工作台显示，不会向客户或负责人发送消息。</small>}
      {external && !issue && <small className="fc-wide fc-inbox-tip">{draft.target === 'handoff' && ready ?
        '到期日及之前只通知客户，' + addDays(draft.due,1) + ' 起只通知负责人。' : '请在下一步核对地址、内容和频率。'}预览不会发出通知。</small>}
      <Field label="提前多少天开始"><input type="number" required min="0" max="365" {...bind('lead')}/></Field>
      <Field label="每隔多少天提醒"><input type="number" required min="1" max="365" {...bind('interval')}/></Field>
      {draft.type === 'materials' && <Field label="资料所属月（可选）" wide hint="用于催收话术与票账核对。跨月收件时请填写实际做账月份。">
        <input type="month" {...bind('materialMonth')}/>
      </Field>}
      {draft.type === 'materials' && <Field label="资料清单" hint="每行一项。后续只催未收资料，全部收齐后自动完成。" wide>
        <textarea value={documentText} onChange={e => setDocuments(e.target.value)} rows="4"/>
      </Field>}
      <Field label="提醒内容（选填）" wide><textarea rows="2" maxLength="1500" placeholder="留空时使用下方模板，可补充资料清单或续约事项。" {...bind('message')}/></Field>
    </div>
    {ready && (draft.status === 'active' ? <Schedule plan={draft} today={today} settings={settings}/> :
      <p>当前状态为{STATUS[draft.status]}，保存修改不会自动恢复提醒。</p>)}
    {!external && <Preview plan={draft} customer={customer}/>}
    {!customers.length && <Btn onClick={() => show('customer')}>先添加客户</Btn>}
  </Modal>
}

function Reconcile({ customer, plan, full=false }) {
  const { show } = useDesk()
  if (!customer) return null
  const period = statedMonth(plan)
  return <Btn icon={FileSearch} kind={full ? 'primary' : 'soft'}
    onClick={()=>show('task',{ subject:customer.name, period, query:QUERIES[2] })}>
    {full ? '核对'+(monthLabel(period) || '本期')+'票账' : '票账核对'}</Btn>
}

export function PlanDetail({ item: initial }) {
  const { desk, show, command, toast } = useDesk()
  const item = byId(desk.plans,initial.id)
  if (!item) return <Modal title="计划已删除"><p>该计划已在其他窗口删除。</p></Modal>
  const customer = byId(desk.customers,item.customerId)
  const active = item.status === 'active'
  const collected = item.documents?.length > 0 && !missingDocuments(item).length
  const next = collected && nextCollection(item)
  const existing = existingCollection(desk.plans,next)
  const note = collectionText(item,customer)
  const latest = desk.history.filter(h => h.plan === item.id).slice(0,5)
  function remove() {
    show('confirm', { title:'删除计划', info:'删除「' + item.title + '」及其通知记录，之后将停止提醒。', submit:'删除', danger:true,
      action: async () => { await command('deletePlan',item); toast('已删除计划') } })
  }
  return <Modal title={item.title}>
    <div className="fc-line">{customer && <button className="fc-title-btn" onClick={()=>show('customerDetail',customer)}>{customer.name}</button>}
      <Badge>{TYPES[item.type]} · {STATUS[item.status]}</Badge></div>
    <p>{item.type==='materials' && '资料所属月 '+(monthLabel(statedMonth(item)) || '未指定')+'　'}到期日 {item.due}，提前 {item.lead} 天开始。</p>
    {collected && <div className="fc-actions">
      <Reconcile customer={customer} plan={item} full/>
      {existing ? <Btn icon={CalendarClock} onClick={()=>show('planDetail',existing)}>查看已建下月计划</Btn> :
        next && <Btn icon={CalendarClock} onClick={()=>show('plan',{ ...next,fromMonth:true })}>沿用到下月</Btn>}
    </div>}
    {active && <Schedule plan={item} today={desk.today} settings={desk.settings}/>}
    <div className="fc-actions">
      <RemindMe plan={item}/>
      {!!item.documents?.length && <Btn icon={Check} kind="soft" onClick={() => show('received',item)}>
        登记收件（{item.received.length}/{item.documents.length}）</Btn>}
      {active ? <>
        <Btn kind="primary" icon={CheckCheck} onClick={() => show('status',{plan:item,status:'done'})}>完成</Btn>
        <Btn icon={AlarmClock} onClick={() => show('snooze',item)}>稍后提醒</Btn>
        <Btn icon={Pause} onClick={() => show('status',{plan:item,status:'paused'})}>暂停</Btn>
      </> : !collected && <Btn icon={Play} onClick={() => show('authorize',{ plan:item })}>恢复跟进</Btn>}
      <Btn icon={Edit3} onClick={() => show('plan',item)}>编辑</Btn>
      {customer && <Btn icon={MessageSquarePlus} onClick={()=>show('contact',{...customer,returnPlanId:item.id})}>记录沟通</Btn>}
      <IconBtn icon={Trash2} label="删除计划" onClick={remove}/>
    </div>
    {item.status==='done' ? <p className="fc-step-note">{collected
      ? (item.receivedDay ? item.receivedDay+' ' : '')+'已收齐 '+item.received.length+'/'+item.documents.length+'，提醒已停止。'
      : '本期已完成，后续提醒已停止。'}</p> : <>
      {note && <CollectionNote text={note}/>}
      {item.target!=='inbox' || !note
        ? <Preview plan={item} customer={customer}/>
        : <details><summary>查看工作台内部提醒</summary><Preview plan={item} customer={customer}/></details>}
    </>}
    {!!latest.length && <><strong>最近通知</strong>{latest.map(h => <div key={h.id} className="fc-line">
      <span>{timeLabel(h.stamp)}　{TARGETS[h.role]}</span><span>{receiptLabel(h)} {h.detail}</span></div>)}</>}
  </Modal>
}

export function Received({ item }) {
  const { desk, command, toast, hide, show } = useDesk()
  const customer = byId(desk.customers,item.customerId)
  const [received, set] = useState(item.received)
  const complete = received.length === item.documents.length
  const draft = complete && item.status==='active' && nextCollection(item)
  const next = draft && !existingCollection(desk.plans,draft) && draft
  return <Modal title="登记收件" submit={complete ? '收齐并完成' : '保存进度'}
    footer={next ? <Btn type="submit" value="next" icon={CalendarClock}>收齐并安排下月</Btn> :
      !complete && item.status==='active' && <Btn type="submit" value="view" icon={Eye}>保存并查看话术</Btn>}
    onSubmit={async mode => {
    await command('received',{ id:item.id,rev:item.rev,received })
    toast(complete ? '资料已收齐，后续提醒已停止' : '已保存收件进度')
    if (mode==='next' && next) show('plan',{ ...next,fromMonth:true })
    else if (mode==='view' && !complete) show('planDetail',item)
    else hide()
  }}>
    <div className="fc-line"><strong>{customer?.name}</strong><Badge>资料所属月 {monthLabel(statedMonth(item)) || '未指定'}</Badge></div>
    <p>{item.title} · {item.due} 到期 · 已收 {received.length}/{item.documents.length} 项。勾选已收到的资料，后续只提醒缺项。</p>
    {draft && !next && <small>已安排下月计划，可在本期详情中查看。</small>}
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
        target:plan.target, routes:plan.routes, message:plan.message, type:'renewal', due:nextAnniversary(plan.due) })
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
  const [groupConfirmed,confirmGroup]=useState(false)
  const customer = byId(desk.customers,plan.customerId)
  async function submit(_,confirmed) {
    if (!customer) throw new Error('客户已变更，请刷新后重试')
    const data = { rev:plan.rev, customerRev:customer.rev, confirmed,groupConfirmed }
    if (receipt) {
      const status = await command('retry',{ ...data,id:receipt.id })
      toast(receiptLabel({...receipt,status}))
    } else {
      await command('status',{ ...data,id:plan.id,status:'active' })
      toast('已恢复跟进')
    }
    hide()
  }
  return <Modal title={receipt ? (receipt.routeId?'重试频道通知':'重试未发送的邮件') : '恢复跟进'}
    disabled={groupPlan(plan) && !groupConfirmed} consentLabel={viaIM(plan)?channelConsent:undefined} onSubmit={submit} submit={receipt ? '立即重试' : '恢复'}
    consent={plan.target !== 'inbox' && JSON.stringify([plan.rev,customer?.rev])}>
    <p>{receipt ? '仅发送给上次明确失败的对象，请确认当前内容。' :
      '恢复后从下次满足条件的巡检开始，按每 ' + plan.interval + ' 天的间隔提醒。'}</p>
    <Preview plan={plan} customer={customer} only={receipt?.role}/>
    {groupPlan(plan) && <GroupCheck checked={groupConfirmed} onChange={confirmGroup}/>}
  </Modal>
}

export function Inspect({item}) {
  const { desk: current, command, hide, toast } = useDesk()
  const single=!!item?.planId
  const [desk] = useState(()=>single ? {...current,plans:current.plans.filter(p=>p.id===item.planId)} : current)
  const due = desk.plans.filter(p => isDue(p,desk.today))
  const external = due.filter(p => p.target !== 'inbox')
  const channel=external.some(viaIM)
  const group=external.some(groupPlan)
  const [groupConfirmed,confirmGroup]=useState(false)
  async function submit(_,confirmed) {
    const r = await command('inspect',{ ...inspectionPreview(desk), groupConfirmed, confirmed:!external.length || confirmed })
    toast(channel ? '巡检完成，站内 '+r.inbox+' 条，外发受理 '+r.sent+' 条，未发送 '+r.failed+' 条，待核对 '+r.unknown+' 条，跳过 '+r.skipped+' 项' :
      '巡检完成，工作台提醒 ' + r.inbox + ' 条，邮件受理 ' + r.sent + ' 封，未发送 ' + r.failed + ' 封，待核对 ' + r.unknown + ' 封'
      + (r.skipped ? '，已跳过 ' + r.skipped + ' 个有变动的计划' : ''))
    hide()
  }
  return <Modal title={single?'单独通知':'立即巡检'} submit={single?'确认通知':'执行本次巡检'} onSubmit={submit} consent={external.length > 0 && 'inspect'}
    consentLabel={channel?channelConsent:undefined} disabled={(single && !due.length) || (group && !groupConfirmed)}>
    {single ? <p>{due.length?'仅通知下方计划，今天不再重复提醒。':'该计划已变更或今天已提醒。'}</p> : <p>当前有 {due.length} 个计划符合条件，含 {external.length} 个{channel?'外发':'邮件'}计划。范围包括所有客户，不受列表筛选影响。本次忽略自动巡检时间与总开关，已暂停、已完成及今日已提醒的计划会跳过。</p>}
    {group && <GroupCheck checked={groupConfirmed} onChange={confirmGroup}/>}
    {due.map(p => p.target === 'inbox'
      ? <div key={p.id} className="fc-line"><span>{byId(desk.customers,p.customerId)?.name} · {p.title}</span><small>仅工作台</small></div>
      : <details key={p.id} open={single}><summary>{byId(desk.customers,p.customerId)?.name} · {p.title} · {recipients(p,byId(desk.customers,p.customerId),desk.today).map(r => r.address).join('、')}</summary>
        <Preview plan={p} customer={byId(desk.customers,p.customerId)} day={desk.today}/></details>)}
  </Modal>
}

export function Settings() {
  const { desk:{settings,mail,mailMissing,running}, command, toast, hide, show } = useDesk()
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
    <p>DSH 在后台运行时会按时巡检，当天重启会补查。仅处理一项内部提醒，请在该计划旁点「现在提醒我」。下方「立即巡检」会预览所有客户的待提醒计划。</p>
    {settings.enabled===value.enabled && settings.time===value.time
      ? <div className="fc-actions"><Btn icon={RefreshCw} onClick={()=>show('inspect')} disabled={running}>立即巡检</Btn>
        <small>先预览本次范围，确认后执行。</small></div>
      : <small>请先保存设置，再前往「催单与续约」预览巡检。</small>}
    <hr/>
    <div className="fc-line"><strong>频道提醒</strong><Btn onClick={()=>show('channels')}>通知渠道</Btn></div>
    <div className="fc-line"><strong>邮件通知</strong><Badge tone={mail ? 'ok' : ''}>{mail ? '已配置' : '未配置'}</Badge></div>
    <p>{mail ? '可以先检测邮箱是否可用。' : '工作台提醒可直接使用。给客户或负责人发邮件，需要先由管理员配置发信邮箱。'}</p>
    {!!mailMissing?.length && <small>缺少或需要检查的配置项　{mailMissing.join('、')}</small>}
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
