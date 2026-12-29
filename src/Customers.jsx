import { useEffect, useState } from 'react'
import { Mail, CalendarPlus, ChevronRight, Edit3, MessageSquarePlus, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react'
import { CHANNELS, TYPES, STATUS, monthLabel } from '../shared/followup.js'
import { Badge, Btn, DateField, Empty, Field, Filters, Head, IconBtn, Mark, Modal, Rows, SearchBox, Select, byId, matches, timeLabel, useDesk } from './ui.jsx'
import { QUERIES } from '../shared/platforms.js'
import { api } from './bridge.jsx'

export function Customers() {
  const { show, desk: { customers, plans }, go, query, setQuery, filter, setFilter } = useDesk()
  const activeByCustomer = new Map()
  for (const plan of plans) if (plan.status === 'active') {
    const list = activeByCustomer.get(plan.customerId) || []
    list.push(plan)
    activeByCustomer.set(plan.customerId,list)
  }
  const visible = customers.filter(c => {
    if (filter==='active' && !activeByCustomer.has(c.id)) return false
    if (filter==='idle' && activeByCustomer.has(c.id)) return false
    if (filter==='stopped' && !c.stopMail) return false
    return matches(query, c.name, c.contact, c.email, c.owner, c.ownerEmail, c.service, c.note)
  })
  return <>
    <Head title="客户管理" info="维护企业联系人、服务项目与负责人，按客户安排持续跟进。">
      <Btn icon={CalendarPlus} onClick={() => go('plans')}>跟进计划</Btn>
      <Btn icon={UserPlus} kind="primary" onClick={() => show('customer')}>新增客户</Btn>
    </Head>
    <div className="fc-toolbar">
      <Filters options={{all:'全部客户',active:'跟进中',idle:'暂无跟进',stopped:'停发通知'}} value={filter} set={setFilter} label="客户筛选"/>
      <SearchBox value={query} onChange={setQuery} placeholder="搜索客户、负责人、服务"/>
      <span className="fc-muted">共 {visible.length} 位客户</span>
    </div>
    <div className="fc-list">
      <Rows items={visible} key={filter+'|'+query}>{c => {
        const active = (activeByCustomer.get(c.id) || []).sort((a,b) => a.due.localeCompare(b.due))
        return <div className="fc-row" key={c.id}>
          <Mark tone="company"/><div className="fc-main"><button className="fc-title-btn" onClick={() => show('customerDetail',c)}>{c.name}</button>
            <small>{c.service || '未填写服务项目'}　{c.contact}</small>
            {c.stopMail && <Badge tone="bad">客户通知已停发</Badge>}</div>
          <div className="fc-secondary"><span>{c.owner ? '负责人　' + c.owner : '待分配负责人'}</span><small>{c.email || '未填写客户邮箱'}</small></div>
          <div className="fc-count"><Badge tone={active.length ? 'ok' : ''}>{active.length} 项跟进</Badge>
            {active[0] && <small>{active[0].due} 到期</small>}
            {!!c.lastContact && <small>沟通于 {timeLabel(c.lastContact)}</small>}</div>
          <div className="fc-actions"><Btn kind="soft" icon={Plus} onClick={() => show('plan',{ customerId:c.id })}>跟进</Btn>
            <IconBtn icon={Mail} label={'发送邮件给'+c.name} onClick={()=>show('letter',c)}/>
            <Btn kind="link" onClick={() => show('customerDetail', c)}>详情</Btn>
            <IconBtn label={'编辑' + c.name} icon={Edit3} onClick={() => show('customer',c)}/></div>
        </div>
      }}</Rows>
      {!customers.length ? <Empty icon={Users} title="添加第一位客户"
        info="登记服务信息后，就能安排续约、收票和回款提醒。">
        <Btn icon={Plus} onClick={() => show('customer')}>新增客户</Btn>
      </Empty> : !visible.length && <Empty><Btn onClick={()=>go('customers')}>清除筛选</Btn></Empty>}
    </div>
  </>
}

export function CustomerEditor({ item, back }) {
  const { command, hide, show, toast, desk } = useDesk()
  const [draft, update] = useState({ ...item })
  const bind = key => ({ value: draft[key] || '', onChange:e => update({ ...draft,[key]:e.target.value }) })
  const emailChanged = item.id && (draft.email !== item.email || draft.ownerEmail !== item.ownerEmail)
  async function submit(mode) {
    const result = await command('saveCustomer', draft)
    toast(result.paused ? '已保存，已暂停 ' + result.paused + ' 个相关通知计划' : '客户资料已保存')
    if (back) back()
    else if (mode === 'plan' || item.followup) show('plan', { ...item.initialPlan,customerId:result.id, due:item.due || desk.today, followup:item.followup })
    else hide()
  }
  return <Modal title={item.id ? '编辑客户' : '新增客户'} onSubmit={submit} submit={item.followup ? '保存并继续' : '保存'}
    cancelLabel={back ? '返回跟进' : '取消'} close={back}
    footer={!back && !item.followup && <Btn type="submit" value="plan" icon={CalendarPlus}>保存并跟进</Btn>}>
    {item.followup && <p className="fc-step-note">第 1 / 2 步　先填写客户名称，下一步设置跟进日期和通知方式。</p>}
    <div className="fc-form">
      <Field label="客户名称" wide><input required maxLength="100" placeholder="企业全称或客户姓名" {...bind('name')}/></Field>
      <Field label="服务项目"><input maxLength="80" placeholder="如代理记账、工商年报" {...bind('service')}/></Field>
      <Field label="联系人"><input maxLength="50" {...bind('contact')}/></Field>
      <Field label="客户邮箱" wide><input type="email" placeholder="需要给客户发邮件时填写" {...bind('email')}/></Field>
      <Field label="负责人"><input maxLength="50" {...bind('owner')}/></Field>
      <Field label="负责人邮箱"><input type="email" {...bind('ownerEmail')}/></Field>
      <Field label="内部备注" wide hint="仅在本机 DSH 保存，外发提醒不会包含内部备注。">
        <textarea maxLength="1000" rows="3" placeholder="记录最近沟通、服务范围或待办" {...bind('note')}/>
      </Field>
      <label className="fc-check fc-wide"><input type="checkbox" checked={!!draft.stopMail}
        onChange={e => update({ ...draft,stopMail:e.target.checked })}/>停发客户邮件和频道提醒</label>
    </div>
    <small>更改客户名称后需重新授权外发计划。</small>
    {(draft.stopMail || item.stopMail) && <p className="fc-warning">停发会暂停所有涉及客户邮箱或客户频道的计划。仅工作台及单独通知其他负责人的计划可继续执行。取消停发后需逐项确认恢复。</p>}
    {emailChanged && <p className="fc-warning">更换邮箱会暂停使用该地址的自动跟进。重新核对收件人后可恢复。</p>}
  </Modal>
}

export function CustomerDetail({ item: initial }) {
  const { desk, show, command, toast } = useDesk()
  const item = byId(desk.customers,initial.id) || initial
  const plans = desk.plans.filter(p => p.customerId === item.id)
  function remove() {
    show('confirm', { title:'删除客户', info:'确定删除「' + item.name + '」的资料及全部沟通记录？', submit:'删除', danger:true,
      action: async () => { await command('deleteCustomer', item); toast('已删除客户') } })
  }
  return <Modal title={item.name}>
    {item.stopMail && <p className="fc-warning">客户通知已停发</p>}
    <div className="fc-detail">
      <div><small>服务项目</small>{item.service || '未填写'}</div>
      <div><small>客户联系人</small>{[item.contact,item.email].filter(Boolean).join('　') || '未填写'}</div>
      <div><small>负责人</small>{[item.owner,item.ownerEmail].filter(Boolean).join('　') || '未填写'}</div>
      <div><small>内部备注</small>{item.note || '无'}</div>
    </div>
    <div className="fc-actions">
      <Btn icon={Mail} kind="soft" onClick={()=>show('letter',item)}>发送邮件</Btn>
      <Btn icon={Edit3} onClick={() => show('customer',item)}>编辑</Btn>
      <Btn icon={Search} onClick={() => show('task', { subject: item.name, query:QUERIES[0] })}>信用核查</Btn>
      <Btn icon={Search} onClick={() => show('task', { subject:item.name, query:QUERIES[2] })}>票账核对</Btn>
      <Btn disabled={!!plans.length} title={plans.length ? '需先删除关联计划' : ''} icon={Trash2} onClick={remove}>删除客户</Btn>
    </div>
    <hr/><div className="fc-line"><strong>跟进计划（{plans.length}）</strong>
      <Btn kind="soft" icon={Plus} onClick={() => show('plan',{ customerId:item.id })}>新建跟进</Btn></div>
    {plans.map(p => <button key={p.id} className="fc-detail-link" onClick={() => show('planDetail',p)}>
      <span>{p.title === TYPES[p.type] ? p.title : TYPES[p.type] + ' · ' + p.title}</span>
      <small>{p.materialMonth && '所属期 '+monthLabel(p.materialMonth)+' · '}{p.due} 到期　{STATUS[p.status]}</small><ChevronRight size={15}/>
    </button>)}
    <hr/><Contacts customer={item} key={item.id}/>
  </Modal>
}

function Contacts({ customer }) {
  const { show, command, toast } = useDesk()
  const [log, setLog] = useState({ rows:[], next:0 })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState('')
  async function load(before=0) {
    setBusy(true)
    try {
      const page = await api('contacts&customer='+encodeURIComponent(customer.id)+'&before='+before)
      setLog(prev => ({ rows:before ? prev.rows.concat(page.rows) : page.rows, next:page.next }))
      setError('')
    } catch { setError('无法读取沟通记录。') }
    finally { setBusy(false) }
  }
  useEffect(() => { void load() }, [customer.id])
  async function remove(id) {
    setBusy(true)
    try {
      await command('deleteContact',{ customerId:customer.id,id })
      setRemoving('')
      toast('沟通记录已删除，已有回访计划保持不变')
      await load()
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    <div className="fc-line"><strong>沟通记录</strong>
      <Btn kind="soft" icon={MessageSquarePlus} onClick={() => show('contact',customer)}>记录沟通</Btn></div>
    {error && <p role="alert" className="fc-negative">{error}<Btn kind="link" onClick={() => load()}>刷新</Btn></p>}
    {!error && !log.rows.length && <small>{busy ? '读取中…' : '暂无沟通记录，可登记续约意向并安排下次回访。'}</small>}
    {log.rows.map(row => <div className="fc-contact" key={row.id}>
      <div className="fc-line"><small>{timeLabel(row.stamp,true)}　{CHANNELS[row.channel]}</small>
        {removing === row.id ? <div className="fc-actions">
          <Btn kind="link" onClick={() => setRemoving('')}>取消</Btn>
          <Btn kind="danger" disabled={busy} onClick={() => remove(row.id)}>确认删除记录</Btn>
        </div> : <IconBtn icon={Trash2} size={14} label="删除沟通记录" onClick={() => setRemoving(row.id)}/>}
      </div><p>{row.detail}</p>
    </div>)}
    {!!log.next && <Btn disabled={busy} onClick={() => load(log.next)}>更早的沟通</Btn>}
  </>
}

export function ContactEditor({item}) {
  const { desk, command, toast, show } = useDesk()
  const previousPlan = byId(desk.plans,item.returnPlanId)
  const [channel,setChannel] = useState('phone')
  const [detail, setDetail] = useState('')
  const [nextVisit,setNextVisit] = useState('')
  return <Modal title="记录沟通" onSubmit={async () => {
    await command('addContact',{ id:item.id,rev:item.rev,channel,detail,nextVisit })
    toast(nextVisit ? '已记录沟通并安排工作台回访' : '沟通已记录')
    show('customerDetail',item)
  }} close={() => previousPlan ? show('planDetail',previousPlan) : show('customerDetail',item)}>
    <strong>{item.name}</strong>
    <div className="fc-form">
      <Field label="沟通方式"><Select values={CHANNELS} value={channel} onChange={e => setChannel(e.target.value)}/></Field>
      <DateField label="下次回访（可选）" min={desk.today} value={nextVisit} onChange={e => setNextVisit(e.target.value)}/>
      <Field label="沟通内容" wide><textarea required rows="5" maxLength="1500" value={detail} onChange={e => setDetail(e.target.value)}
        placeholder="记录客户反馈、续约意向和下一步安排。请勿填写登录凭据。"/></Field>
    </div>
    <small>沟通记录不进入邮件。{nextVisit && '将从回访日开始，每 7 天仅在工作台提醒一次，直到完成或暂停。'}</small>
  </Modal>
}
