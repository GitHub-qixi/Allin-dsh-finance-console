import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  CHANNELS, STATUS, TARGETS, TYPES, clock, existingCollection, isDue, isEmail, messageFor, missingDocuments,
  recipientIssue, recipients, validDay,
} from '../shared/followup.js'

export class InputError extends Error {}

export function check(condition, message) {
  if (!condition) throw new InputError(message)
}

function field(value, max, label, required = false, multiline = false) {
  const text = typeof value === 'string' ? value.trim() : ''
  check(!required || text, '请填写' + label)
  check(text.length <= max && (multiline || !/[\r\n]/.test(text)), label + '格式或长度有误')
  return text
}

function customerFields(data) {
  const email = field(data.email, 254, '客户邮箱')
  const ownerEmail = field(data.ownerEmail, 254, '负责人邮箱')
  check(!email || isEmail(email), '客户邮箱格式有误')
  check(!ownerEmail || isEmail(ownerEmail), '负责人邮箱格式有误')
  return {
    name: field(data.name, 100, '客户名称', true),
    contact: field(data.contact, 50, '联系人'), email,
    owner: field(data.owner, 50, '负责人'), ownerEmail,
    service: field(data.service, 80, '服务项目'),
    note: field(data.note, 1000, '内部备注', false, true),
  }
}

function planFields(data) {
  check(typeof data.type === 'string' && Object.hasOwn(TYPES, data.type)
    && typeof data.target === 'string' && Object.hasOwn(TARGETS, data.target), '请选择跟进类型和通知对象')
  check(validDay(data.due), '请选择有效的到期日')
  check(Number.isInteger(data.lead) && data.lead >= 0 && data.lead <= 365, '提前天数应为 0 至 365 的整数')
  check(Number.isInteger(data.interval) && data.interval >= 1 && data.interval <= 365, '间隔天数应为 1 至 365 的整数')
  const docs = data.type === 'materials' ? (data.documents || []) : []
  check(Array.isArray(docs) && docs.length <= 40, '资料清单最多可填 40 项')
  const documents = [...new Set(docs.map(name => field(name, 80, '资料名称', true)))]
  const materialMonth = data.type === 'materials' ? field(data.materialMonth,7,'资料所属月') : ''
  check(!materialMonth || validDay(materialMonth+'-01'), '请填写有效的资料所属月')
  return {
    documents, materialMonth,
    customerId: data.customerId, type: data.type, title: field(data.title, 100, '事项名称', true),
    message: field(data.message, 1500, '提醒内容', false, true),
    due: data.due, lead: data.lead, interval: data.interval, target: data.target,
  }
}

const defaults = { time: '09:00', enabled: true, lastScan: 0, lastAuto: '', rev: 0 }
const conflict = '记录已更新，请刷新后重试'
const sending = '正在发送通知，请稍后操作'
const busyLimit = 5 * 60000

// One local database shared by Desktop/Web, including processes with the same DSH_HOME.
// Revisions prevent stale browser tabs from silently overwriting one another.
export function createDesk(file, mailer, now = () => new Date()) {
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      stamp INTEGER NOT NULL, channel TEXT NOT NULL, detail TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS contactTime ON contacts(customer, stamp DESC);
    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customers(id), data TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS receipts (
      id TEXT PRIMARY KEY, plan TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
      day TEXT NOT NULL, role TEXT NOT NULL, stamp INTEGER NOT NULL,
      title TEXT NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL,
      UNIQUE (plan, day, role)
    );
    CREATE INDEX IF NOT EXISTS recent ON receipts(stamp);
  `)
  const get = (sql, ...values) => db.prepare(sql).get(...values)
  const all = (sql, ...values) => db.prepare(sql).all(...values)
  const run = (sql, ...values) => db.prepare(sql).run(...values)
  const read = row => row && JSON.parse(row.data)
  const customers = () => all('SELECT data FROM customers ORDER BY rowid DESC').map(read)
  const plans = () => all('SELECT data FROM plans ORDER BY rowid DESC').map(read)
  const config = () => read(get('SELECT data FROM config WHERE id=1')) || { ...defaults }
  const setConfig = value => run('INSERT OR REPLACE INTO config VALUES(1,?)', JSON.stringify(value))
  const customerBy = id => read(get('SELECT data FROM customers WHERE id=?', id))
  const planBy = id => read(get('SELECT data FROM plans WHERE id=?', id))
  const putPlan = plan => run('INSERT INTO plans VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
    plan.id, plan.customerId, JSON.stringify({ ...plan, rev: plan.rev + 1 }))
  const idle = id => check(!get("SELECT 1 FROM receipts WHERE plan=? AND status='pending'", id), sending)
  const loadRecord = (lookup, data) => {
    check(typeof data.id === 'string', '记录编号无效')
    const current = lookup(data.id)
    check(current && current.rev === data.rev, conflict)
    return current
  }
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function authorize(plan, customer, data) {
    const issue = recipientIssue(plan, customer)
    check(!issue, issue)
    if (plan.target === 'inbox') return
    check(mailer.configured, '请在 DSH 配置发信邮箱，或先选仅工作台')
    check(customer.rev === data.customerRev, '客户资料已变更，请重新核对收件人')
    check(data.confirmed === true, '请确认收件人和自动发送内容')
  }

  function checkUnique(plan) {
    if (plan.status === 'done') return
    check(!plans().some(p => p.id !== plan.id && p.customerId === plan.customerId && p.type === plan.type
      && p.title === plan.title && p.due === plan.due && p.status !== 'done'), '已有相同跟进计划')
  }

  function updateProgress(plan, received, day, previouslyComplete) {
    plan.received = plan.documents.filter(name => received.includes(name))
    if (plan.documents.length && !missingDocuments(plan).length) {
      plan.status = 'done'
      // Older completed records do not have a known date. Editing one must
      // not make today appear to be its original collection date.
      if (!previouslyComplete) plan.receivedDay = day
    } else delete plan.receivedDay
  }

  function edit(action, data) {
    const { day } = clock(now())
    if (action === 'saveCustomer') {
      const customer = data.id ? loadRecord(customerBy, data) : { id: randomUUID(), rev: 0 }
      const stopMail = typeof data.stopMail === 'boolean' ? data.stopMail : !!customer.stopMail
      const next = { ...customerFields(data), stopMail, id: customer.id, rev: customer.rev + 1 }
      check(!customers().some(c => c.id !== next.id && c.name === next.name), '客户名称已存在')
      // Changing a destination must never transfer an existing send authorization.
      let paused = 0
      for (const plan of plans().filter(p => p.customerId === next.id && p.status === 'active')) {
        const original = recipients(plan, customer)
        const changed = recipientIssue(plan,next)
          || recipients(plan, next).some(({ address }, i) => address !== original[i].address)
        if (changed) {
          idle(plan.id)
          putPlan({ ...plan, status: 'paused' })
          paused++
        }
      }
      run('INSERT INTO customers VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        next.id, JSON.stringify(next))
      return { id: next.id, paused }
    }
    if (action === 'addContact') {
      const customer = loadRecord(customerBy, data)
      check(typeof data.channel === 'string' && Object.hasOwn(CHANNELS, data.channel), '请选择沟通方式')
      const detail = field(data.detail, 1500, '沟通内容', true, true)
      if (data.nextVisit) {
        check(validDay(data.nextVisit) && data.nextVisit >= day, '回访日期不能早于今天')
        edit('savePlan', { customerId:customer.id, type:'visit', title:'客户回访', target:'inbox',
          due:data.nextVisit, lead:0, interval:7 })
      }
      run('INSERT INTO contacts VALUES(?,?,?,?,?)', randomUUID(),customer.id,now().getTime(),data.channel,detail)
      return {}
    }
    if (action === 'deleteContact') {
      check(typeof data.customerId === 'string' && typeof data.id === 'string', '请选择沟通记录')
      check(run('DELETE FROM contacts WHERE id=? AND customer=?',data.id,data.customerId).changes===1, conflict)
      return {}
    }
    if (action === 'deleteCustomer') {
      const customer = loadRecord(customerBy, data)
      check(!get('SELECT 1 FROM plans WHERE customer=?', customer.id), '请先删除该客户的跟进计划')
      run('DELETE FROM customers WHERE id=?', customer.id)
      return {}
    }
    if (action === 'savePlan') {
      const prev = data.id ? loadRecord(planBy, data) : {
        id: randomUUID(), rev: 0, lastDay: '', snooze: '', status: 'active',
      }
      const plan = { ...prev, ...planFields(data) }
      updateProgress(plan,prev.received || [],day,prev.documents?.length && !missingDocuments(prev).length)
      check(typeof plan.customerId === 'string' && (!prev.customerId || plan.customerId === prev.customerId), '请核对客户')
      idle(prev.id)
      const customer = customerBy(plan.customerId)
      check(customer, '客户已不存在')
      if (!data.id && data.previousPlanId) {
        const previous = typeof data.previousPlanId === 'string' && planBy(data.previousPlanId)
        check(plan.type === 'materials' && previous?.type === 'materials' && previous.customerId === plan.customerId
          && previous.status === 'done' && previous.documents?.length && !missingDocuments(previous).length,
        '原计划已变更，请重新核对收件记录')
        plan.previousPlanId = previous.id
        check(!existingCollection(plans(),plan), '下月计划已存在，请在原计划详情中查看')
      }
      if (plan.type !== 'materials') delete plan.previousPlanId
      if (prev.due !== plan.due) plan.snooze = ''
      if (plan.status === 'active') authorize(plan, customer, data)
      checkUnique(plan)
      putPlan(plan)
      return { id: plan.id }
    }
    if (action === 'received') {
      const plan = loadRecord(planBy, data)
      idle(plan.id)
      check(plan.type === 'materials' && plan.documents?.length, '该计划没有资料清单')
      check(Array.isArray(data.received) && data.received.every(name => plan.documents.includes(name)), '请核对资料清单')
      updateProgress(plan,data.received,day,!missingDocuments(plan).length)
      putPlan(plan)
      return { status:plan.status }
    }
    if (action === 'status' || action === 'snooze' || action === 'deletePlan') {
      const plan = loadRecord(planBy, data)
      idle(plan.id)
      if (action === 'deletePlan') {
        run('DELETE FROM plans WHERE id=?', plan.id)
        return {}
      }
      if (action === 'snooze') {
        check(plan.status === 'active' && validDay(data.until) && data.until > day, '请选择未来日期')
        plan.snooze = data.until
      } else {
        check(typeof data.status === 'string' && Object.hasOwn(STATUS, data.status), '无效状态')
        if (data.status === 'active') {
          check(!plan.documents?.length || missingDocuments(plan).length, '资料已经收齐，请先更新收件进度')
          authorize(plan, customerBy(plan.customerId), data)
        }
        plan.status = data.status
        checkUnique(plan)
        plan.snooze = ''
      }
      putPlan(plan)
      return {}
    }
    if (action === 'settings') {
      const current = config()
      check(current.rev === data.rev, conflict)
      check(typeof data.enabled === 'boolean' && typeof data.time === 'string'
        && /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time), '请设置有效的巡检时间')
      setConfig({ ...current, time: data.time, enabled: data.enabled, rev: current.rev + 1 })
      return {}
    }
    throw new InputError('未识别的操作')
  }

  let stopped = false
  let running = null
  // Persist the day's claim *before* going to the network. A crash leaves a visible
  // unknown result instead of silently retrying a message the SMTP server may hold.
  function reserve(id, day, preview) {
    const plan = planBy(id)
    if (!plan || !isDue(plan, day) || (!preview && !config().enabled)) return []
    if (get("SELECT 1 FROM receipts WHERE plan=? AND (day=? OR status='pending')", id, day)) return []
    const customer = customerBy(plan.customerId)
    if (preview && (preview.rev !== plan.rev || preview.customerRev !== customer.rev)) return []
    if (recipientIssue(plan,customer)) {
      putPlan({ ...plan, status:'paused' })
      return []
    }
    const batch = []
    for (const { role, address } of recipients(plan, customer, day)) {
      const receiptId = randomUUID()
      run('INSERT INTO receipts VALUES(?,?,?,?,?,?,?,?,?)', receiptId, id, day, role,
        now().getTime(), plan.title, customer.name, role === 'inbox' ? 'inbox' : 'pending', '')
      batch.push({ id: receiptId, planId: id, role, address, message: messageFor(plan, customer, role) })
    }
    putPlan({ ...plan, lastDay: day, snooze: '' })
    return batch
  }

  async function deliver(job) {
    if (job.role === 'inbox') return 'inbox'
    let result
    try {
      result = stopped ? { status: 'failed', detail: '服务已关闭' } : await mailer.send(job.address, job.message, job.id)
    } catch {
      result = { status: 'unknown', detail: '发信中断，请核对发件记录' }
    }
    transaction(() => {
      run("UPDATE receipts SET status=?,detail=?,stamp=? WHERE id=? AND status='pending'",
        result.status, result.detail, now().getTime(), job.id)
      if (result.status === 'unknown') putPlan({ ...planBy(job.planId), status: 'paused' })
    })
    return result.status
  }

  function recover() {
    const expired = all("SELECT id,plan FROM receipts WHERE status='pending' AND stamp<?", now().getTime() - busyLimit)
    for (const row of expired) {
      run("UPDATE receipts SET status='unknown',detail='发信中断，请核对发件记录' WHERE id=?", row.id)
      putPlan({ ...planBy(row.plan), status: 'paused' })
    }
  }

  async function inspect(preview) {
    const { day, time } = clock(now())
    const settings = config()
    if (!preview && (!settings.enabled || settings.lastAuto >= day || settings.time > time)) return
    const counts = { sent: 0, inbox: 0, failed: 0, unknown: 0, skipped: 0 }
    if (preview) {
      check(preview.day === day && Array.isArray(preview.items)
        && preview.items.every(p => typeof p?.id === 'string' && Number.isInteger(p.rev) && Number.isInteger(p.customerRev)),
      '请重新打开巡检预览并核对收件人')
    }
    const work = preview?.items ?? plans().filter(p => isDue(p, day))
    for (const item of work) {
      if (stopped || clock(now()).day !== day || (!preview && !config().enabled)) return counts
      const batch = transaction(() => reserve(item.id, day, preview && item))
      if (!batch.length) counts.skipped++
      for (const job of batch) counts[await deliver(job)]++
    }
    transaction(() => {
      const current = config()
      setConfig({ ...current, lastScan: now().getTime(), lastAuto: preview ? current.lastAuto : day })
    })
    return counts
  }

  function retry(data) {
    const job = transaction(() => {
      const day = clock(now()).day
      const row = get('SELECT * FROM receipts WHERE id=?', data.id)
      check(row && row.day === day && row.status === 'failed', '仅可重试今日明确失败的邮件')
      const plan = loadRecord(planBy, { id: row.plan, rev: data.rev })
      check(plan.status === 'active' && plan.lastDay === day && !plan.snooze, '计划已暂停或更改')
      idle(plan.id)
      const customer = customerBy(plan.customerId)
      authorize(plan, customer, data)
      const recipient = recipients(plan, customer, day).find(r => r.role === row.role)
      check(recipient, '通知对象已变更')
      run("UPDATE receipts SET status='pending',stamp=?,detail='' WHERE id=?", now().getTime(), row.id)
      return { id: row.id, planId: plan.id, ...recipient, message: messageFor(plan, customer, row.role) }
    })
    return deliver(job)
  }

  function start(work) {
    check(!stopped, '巡检服务已停止')
    check(!running, '正在巡检，请稍后重试')
    running = work().finally(() => { running = null })
    return running
  }

  return {
    snapshot() {
      const latest = new Map(all('SELECT customer, MAX(stamp) AS stamp FROM contacts GROUP BY customer')
        .map(row => [row.customer,row.stamp]))
      return {
        customers: customers().map(c => ({ ...c, lastContact: latest.get(c.id) || 0 })),
        plans: plans(), settings: config(), mail: mailer.configured,
        history: all('SELECT * FROM receipts ORDER BY stamp DESC, rowid DESC LIMIT 500'),
        today: clock(now()).day, running: !!running,
      }
    },
    contacts(customerId, before = 0) {
      check(typeof customerId === 'string' && customerBy(customerId), '客户已不存在')
      check(Number.isSafeInteger(before) && before >= 0,'无效的记录位置')
      const rows = all(`SELECT rowid AS cursor,id,stamp,channel,detail FROM contacts
        WHERE customer=? AND rowid<? ORDER BY rowid DESC LIMIT 11`,customerId,before || Number.MAX_SAFE_INTEGER)
      return { rows: rows.slice(0,10), next:rows.length > 10 ? rows[9].cursor : 0 }
    },
    tick() {
      if (stopped || running) return
      transaction(recover)
      return start(() => inspect())
    },
    async command(action, data) {
      check(!stopped && data && typeof data === 'object' && !Array.isArray(data), '请求无效')
      if (action === 'inspect') {
        check(data.confirmed === true, '请确认本次巡检')
        return start(() => inspect(data))
      }
      if (action === 'retry') return start(() => retry(data))
      if (action === 'verify') return { verified: await mailer.verify() }
      return transaction(() => edit(action, data))
    },
    async close() {
      stopped = true
      try { await running } finally { db.close() }
    },
  }
}
