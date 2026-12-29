// Calendar dates are always civil days in China, independent of the desktop time zone.
export const TYPES = { renewal: '服务续约', materials: '资料催收', payment: '回款催单', filing: '申报跟进', visit: '客户回访' }
export const TARGETS = { inbox: '仅工作台', owner: '负责人', customer: '客户', both: '客户和负责人', handoff: '逾期转负责人' }
export const STATUS = { active: '跟进中', paused: '已暂停', done: '已完成' }
export const CHANNELS = { phone: '电话', chat: '即时消息', email: '邮件', meeting: '面谈', other: '其他' }
export const RESULTS = { sent: '邮件已受理', inbox: '已提醒', failed: '未发送', pending: '发送中', unknown: '待核对' }
export const MONTHLY_DOCUMENTS = ['销项发票', '进项发票', '银行对账单', '银行回单', '费用报销单', '工资及社保明细']

export function missingDocuments(plan) {
  if (plan.type !== 'materials') return []
  return (plan.documents || []).filter(name => !plan.received?.includes(name))
}

// A deadline in January can be for December's books. Never infer the period from it.
export function statedMonth(plan) {
  if (plan.materialMonth) return plan.materialMonth
  const match = plan.title?.match(/(?:^|\D)(\d{4})年(0?[1-9]|1[0-2])月/)
  const period = match && match[1] + '-' + match[2].padStart(2,'0')
  return period && validDay(period+'-01') ? period : ''
}
export const monthLabel = value => value ? value.slice(0,4) + '年' + Number(value.slice(5)) + '月' : ''

// Never include the free-form instruction, staff details or internal notes.
export function collectionText(plan, customer) {
  const missing = missingDocuments(plan)
  if (!customer || plan.status !== 'active' || !missing.length) return ''
  const period = monthLabel(statedMonth(plan))
  return [
    '您好！' + customer.name + '的' + period + '资料约定于 ' + plan.due + ' 提交。',
    '目前还缺以下 ' + missing.length + ' 项资料，麻烦您补充一下。',
    ...missing.map((name, i) => (i + 1) + '. ' + name),
    '如果已经发过，请告诉我，我再核对一下。谢谢！',
  ].join('\n')
}

// Preserve month-end agreements across February, including leap years.
function followingMonth(day) {
  const [year,month,d] = day.split('-').map(Number)
  const last = new Date(Date.UTC(year,month,0)).getUTCDate()
  const nextLast = new Date(Date.UTC(year,month+1,0)).getUTCDate()
  return new Date(Date.UTC(year,month,d===last ? nextLast : Math.min(d,nextLast))).toISOString().slice(0,10)
}

// A fresh, unsigned draft. No delivery authorization, prior receipts or custom text.
export function nextCollection(plan) {
  const due = followingMonth(plan.due)
  const period = statedMonth(plan)
  const materialMonth = period ? followingMonth(period+'-01').slice(0,7) : ''
  if (!validDay(due) || (materialMonth && !validDay(materialMonth+'-01'))) return null
  return {
    type:'materials', customerId:plan.customerId, previousPlanId:plan.id, due, materialMonth,
    title:monthLabel(materialMonth)+'资料催收', lead:plan.lead, interval:plan.interval,
    documents:[...plan.documents], target:'inbox',
  }
}

// Prefer an explicit link, including when the user changes the next deadline.
// Older or manually created plans must match the full default draft.
export function existingCollection(plans, draft) {
  if (!draft) return
  const candidates = plans.filter(p => p.type==='materials' && p.customerId===draft.customerId
    && p.id!==draft.previousPlanId)
  return candidates.find(p => draft.previousPlanId && p.previousPlanId===draft.previousPlanId)
    || candidates.find(p => !p.previousPlanId && p.due===draft.due && p.title===draft.title
      && statedMonth(p)===draft.materialMonth)
}

export function clock(now = new Date()) {
  const iso = new Date(now.getTime() + 8 * 3600000).toISOString()
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) }
}

export function validDay(day) {
  return typeof day === 'string' && /^\d{4}-\d\d-\d\d$/.test(day) && day >= '1900-01-01'
    && day <= '9998-12-31' && Number.isFinite(Date.parse(day)) && addDays(day, 0) === day
}

export function addDays(day, n) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
}

export function daysUntil(day, today) {
  return (Date.parse(day) - Date.parse(today)) / 86400000
}

export function nextAnniversary(day) {
  const next = String(Number(day.slice(0, 4)) + 1) + day.slice(4)
  return validDay(next) ? next : next.slice(0, 7) + '-28'
}

export function nextDay(plan) {
  const first = addDays(plan.due, -plan.lead)
  let next = plan.lastDay ? addDays(plan.lastDay, plan.interval) : ''
  // Start the owner's follow-up cycle immediately after the customer deadline.
  if (plan.target === 'handoff' && next > plan.due && plan.lastDay <= plan.due) next = addDays(plan.due,1)
  return [first, plan.snooze || '', next].sort().at(-1)
}

export function isDue(plan, today) {
  return plan.status === 'active' && nextDay(plan) <= today
}

// A manual inspection can still include a new plan after today's automatic one.
// The scheduled date must instead reflect the next available daily inspection.
export function scheduledNotice(plan, today, settings) {
  const first = settings.enabled && settings.lastAuto >= today ? addDays(today,1) : today
  const day = [first,nextDay(plan)].sort().at(-1)
  const target = plan.target === 'handoff' ? (day > plan.due ? 'owner' : 'customer') : plan.target
  return { day, target }
}

// Calendar projection only. Sending always uses the latest actual inspection.
export function projectedReminder(plan, first, day, enabled) {
  if (plan.status!=='active' || day<first) return false
  if (!enabled) return day===first
  const start = plan.target==='handoff' && first<=plan.due && day>plan.due
    ? addDays(plan.due,1) : first
  return daysUntil(day,start) % plan.interval === 0
}

// Bind a one-off inspection to the records actually previewed in the dialog.
export function inspectionPreview({ plans, customers, today }) {
  const revisions = new Map(customers.map(c => [c.id, c.rev]))
  return {
    day: today,
    items: plans.filter(p => isDue(p, today)).map(p => ({
      id: p.id, rev: p.rev, customerRev: revisions.get(p.customerId),
    })),
  }
}

export function recipients(plan, customer, day) {
  // Editing/authorizing must check both destinations, even for a future handoff.
  const roles = plan.target === 'handoff' && day ? [day > plan.due ? 'owner' : 'customer']
    : ['both','handoff'].includes(plan.target) ? ['customer', 'owner'] : [plan.target]
  return roles.map(role => {
    const channel = role !== 'inbox' && plan.routes?.[role]
    return channel ? {role,channel,address:channel.label}
      : {role,address:role==='inbox' ? '' : role==='owner' ? customer.ownerEmail : customer.email}
  })
}

export function messageFor(plan, customer, role) {
  const label = TYPES[plan.type]
  const name = customer.name
  const subject = '【' + label + '】' + name + ' · ' + plan.title
  const greeting = role === 'customer'
    ? (customer.contact || name) + '，您好！'
    : (customer.owner || '负责人') + '，请跟进 ' + name + ' 的' + label + '事项。'
      + (plan.target === 'handoff' ? '已过约定日期，自动提醒已转交给您，请联系客户核实。' : '')
  const detail = plan.message || ({
    renewal: '服务即将到期或已到期，请确认续约意向，方便我们安排后续服务。',
    materials: '请核对并补齐所需资料，如已提交，请告知我们核实。',
    payment: '请核对待付款项及付款进度。如已办理，请告知我们核实。',
    filing: '请核对本期申报进度，确认待补资料及后续安排。',
    visit: '想了解一下近期的服务体验和后续需求，期待您的反馈。',
  })[plan.type]
  const missing = missingDocuments(plan)
  const text = [greeting, '', '事项：' + plan.title, '约定日期：' + plan.due, '',
    role === 'customer' ? detail : '给客户的跟进内容：' + detail,
    ...(missing.length ? ['', '尚缺资料', ...missing.map((name,i) => (i+1) + '. ' + name)] : []),
    '', role === 'customer' ? (plan.routes?.customer ? '如已处理或希望暂停提醒，请直接回复。' : '如已处理或希望暂停提醒，请回复此邮件。') : '处理后请在财税工作台更新跟进状态。',
  ].join('\n')
  return { subject, text }
}

// One address per role. No lists, display names, control characters or header syntax.
export function isEmail(value) {
  return typeof value === 'string' && value.length <= 254
    && /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value)
}

export function recipientIssue(plan, customer) {
  if (!customer) return '请选择客户'
  const list = recipients(plan, customer)
  if (customer.stopMail && list.some(r => r.role === 'customer'
    || (!r.channel && r.address && r.address.toLowerCase() === customer.email?.toLowerCase()))) {
    return '该客户已停发邮件及频道提醒，请选仅工作台或独立的负责人'
  }
  for (const { role, address, channel } of list) {
    if (channel) {
      if (!channel.id || !channel.label) return '请选择'+TARGETS[role]+'的频道会话'
      continue
    }
    if (role !== 'inbox' && !isEmail(address)) return '请先补全' + TARGETS[role] + '邮箱'
  }
  if (list.length===2 && list[0].channel && list[0].channel.id===list[1].channel?.id)
    return '客户和负责人不能选择同一个频道会话'
  if (list.length === 2 && list.every(r=>!r.channel) && list[0].address.toLowerCase() === list[1].address.toLowerCase()) {
    return '客户和负责人邮箱相同，请只选择一个收件人'
  }
  return ''
}

export function deliveryIssue(plan,customer,mail,im) {
  if (plan.target==='inbox') return ''
  const list = recipients(plan,customer || {})
  if (!mail && list.some(r=>!r.channel)) return '尚未配置发信邮箱，可选已连接的频道或仅工作台提醒。'
  const issue=recipientIssue(plan,customer)
  if (issue) return issue
  for (const {role,channel} of list) {
    if (!channel) continue
    const session=im?.sessions.find(s=>s.id===channel.id)
    if (!session?.online || session.group!==channel.group || session.label!==channel.label)
      return TARGETS[role]+'的频道会话已变更或未连接，请刷新并重新选择'
  }
  return ''
}

export function receiptLabel(row) {
  return row.status==='sent' && row.routeId ? '频道已受理' : RESULTS[row.status]
}
