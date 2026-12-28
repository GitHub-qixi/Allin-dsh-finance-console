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
  return roles.map(role => ({
    role, address: role === 'inbox' ? '' : role === 'owner' ? customer.ownerEmail : customer.email,
  }))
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
    '', role === 'customer' ? '如已处理或希望暂停提醒，请回复此邮件。' : '处理后请在财税工作台更新跟进状态。',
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
    || (r.address && r.address.toLowerCase() === customer.email?.toLowerCase()))) {
    return '该客户已停发邮件，请选仅工作台或独立的负责人邮箱'
  }
  for (const { role, address } of list) {
    if (role !== 'inbox' && !isEmail(address)) return '请先补全' + TARGETS[role] + '邮箱'
  }
  if (list.length === 2 && list[0].address.toLowerCase() === list[1].address.toLowerCase()) {
    return '客户和负责人邮箱相同，请只选择一个收件人'
  }
  return ''
}
