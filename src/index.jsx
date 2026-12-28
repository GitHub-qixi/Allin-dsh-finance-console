import { useEffect, useRef, useState } from 'react'
import {
  Bell, BellRing, Blocks, CircleHelp, Globe, LayoutDashboard, MessageSquarePlus,
  PanelRightOpen, Search, Users, Workflow, X,
} from 'lucide-react'
import { clock } from '../shared/followup.js'
import { api, createLauncher, instruction } from './bridge.jsx'
import { KEY, merge, platformIds, readLocal, saveLocal } from './store.js'
import { Btn, Confirm, Desk, IconBtn, byId } from './ui.jsx'
import { Home } from './Home.jsx'
import { Apps, Backup, CatalogEditor, Platforms, RunDialog, Skills, TaskDialog } from './Workflows.jsx'
import { ContactEditor, CustomerDetail, CustomerEditor, Customers } from './Customers.jsx'
import { Authorize, Inspect, PlanDetail, PlanEditor, Received, Reminders, Settings, SnoozeDialog, StatusDialog } from './Reminders.jsx'
import { Finder, Guide, How } from './Guide.jsx'
import css from './style.css'

const panel = 'finance-console'
const tabs = {
  home: ['工作台', LayoutDashboard, Home], platforms: ['平台中心', Globe, Platforms],
  apps: ['自动化', Workflow, Apps], customers: ['客户管理', Users, Customers],
  plans: ['催单与续约', BellRing, Reminders], skills: ['技能库', Blocks, Skills],
}
const modals = {
  guide: Guide, how: How, search: Finder, start: Finder, task: TaskDialog,
  site: CatalogEditor, app: CatalogEditor, run: RunDialog, backup: Backup,
  customer: CustomerEditor, customerDetail: CustomerDetail, contact: ContactEditor, plan: PlanEditor, planDetail: PlanDetail,
  settings: Settings, inspect: Inspect, snooze: SnoozeDialog, status: StatusDialog, authorize: Authorize, received: Received,
}
const emptyDesk = () => ({ customers:[], plans:[], history:[], today:clock().day, settings:{ time:'09:00' } })
const toText = error => error instanceof TypeError ? '无法连接 DSH 财税服务，请检查网络或重新加载插件' : error.message

function Logo() {
  return <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path d="M18 1 34 10 34 26 18 35 2 26 2 10Z" fill="#215bfd"/>
    <path d="M2 10 18 19 34 10 18 1Z" fill="#4a8bff"/><path d="M18 19 34 10V26L18 35Z" fill="#1640c5"/>
    <path d="m9 14 9-5 9 5-9 5z" fill="#d8f9ff"/>
    <path d="m9 20 9 5 9-5" stroke="#63f6fc" strokeWidth="3" strokeLinejoin="round"/>
  </svg>
}

function Console({ bridge }) {
  const [initial] = useState(() => {
    try { return readLocal(window.localStorage) } catch { return readLocal(null) }
  })
  const [data, replace] = useState(initial.data)
  const current = useRef(initial.data)
  const [blocked,setBlocked] = useState(initial.blocked)
  const [desk,setDesk] = useState(emptyDesk)
  const [online,setOnline] = useState(false)
  const [issue, setIssue] = useState('')
  const [skillError, setSkillError] = useState('')
  const [skills,setSkills] = useState([])
  const [tab, setTab] = useState('home')
  const [filter,setFilter] = useState('all')
  const [query,setQuery] = useState('')
  const [modal, setModal] = useState(null)
  const [message,setMessage] = useState(initial.migrated ? '平台和流程已保留，旧版账号及密码字段已清除。' : '')
  const [lastRead, setLastRead] = useState(() => {
    try { return Number(window.localStorage.getItem(KEY+'.read')) || 0 } catch { return 0 }
  })
  const unread = desk.history.filter(row => row.stamp > lastRead && row.status !== 'pending').length
  const [busy,setBusy] = useState(false)
  const revision = useRef(0)
  const page = useRef()
  const timer = useRef()
  const busyRef = useRef(false)
  const blockedRef = useRef(!!initial.blocked)

  function toast(text) { setMessage(text); clearTimeout(timer.current); timer.current=setTimeout(() => setMessage(''), 5000) }
  function hide() { setModal(null) }
  function show(type, item = {}) { setModal({ type, item }) }
  function go(name, category = 'all') {
    setTab(name); setFilter(category); setQuery(''); hide()
    if (page.current) page.current.scrollTop = 0
  }
  useEffect(() => {
    if (tab !== 'plans' || filter !== 'history' || !unread) return
    const stamp = desk.history[0].stamp
    setLastRead(stamp)
    try { window.localStorage.setItem(KEY+'.read',String(stamp)) } catch { /* Session-only read marker. */ }
  },[tab,filter,unread,desk.history])
  function save(next, note) {
    if (blockedRef.current) { toast('浏览器存储不可写，未保存'); return false }
    try {
      const stored = saveLocal(window.localStorage,next)
      current.current = stored
      replace(stored)
      if (note) toast(note)
      return true
    } catch {
      setBlocked(true); blockedRef.current = true
      return false
    }
  }

  async function refresh() {
    const id = ++revision.current
    try {
      const value = await api()
      if (id === revision.current) { setDesk(value); setOnline(true); setIssue('') }
    } catch (error) {
      if (id === revision.current) { setIssue(toText(error)); setOnline(false) }
    }
  }
  async function command(action,data = {}) {
    const { desk, result } = await api('', { action, data })
    revision.current++
    setDesk(desk); setOnline(true); setIssue('')
    return result
  }
  async function sync(explicit = false, includeSkills = true) {
    const [apps,catalog] = await Promise.allSettled([api('apps'),includeSkills ? api('skills') : Promise.resolve(null)])
    const incoming = catalog.value?.skills || []
    if (includeSkills) {
      setSkillError(catalog.status === 'rejected' ? '技能库读取失败，请稍后刷新' : '')
      if (catalog.status === 'fulfilled') setSkills(incoming)
    }
    if (explicit) toast(catalog.status === 'fulfilled' ? '技能库已刷新' : '技能库刷新失败')
    if (apps.status === 'rejected' && explicit) toast('无法同步对话中创建的流程，请检查 DSH 服务和应用队列')
    const previous = current.current
    const next = merge(previous, { skills: incoming, queue: apps.value?.apps || [] })
    if (next.seen.length !== previous.seen.length) {
      save(next)
      if (apps.value?.apps?.some(a => !previous.seen.includes('queue:'+a.id))) toast('已同步对话中创建的流程')
    }
  }

  useEffect(() => {
    let cycles = 0
    const poll = () => {
      if (document.visibilityState === 'hidden') return
      if (cycles % 3 === 0) refresh()
      sync(false,cycles++ % 3 === 0)
    }
    const resume = () => { cycles=0; poll() }
    function reload(event) {
      if (event.key !== KEY) return
      const updated = readLocal(window.localStorage)
      current.current = updated.data
      replace(updated.data)
      if (updated.blocked) { blockedRef.current=true; setBlocked(true) }
    }
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k' && !page.current?.querySelector('dialog[open]')) {
        event.preventDefault(); event.stopPropagation(); show('search')
      }
    }
    poll()
    const interval = setInterval(poll,5000)
    document.addEventListener('visibilitychange',resume)
    window.addEventListener('storage',reload)
    window.addEventListener('keydown',shortcut,true)
    return () => {
      clearInterval(interval); clearTimeout(timer.current)
      document.removeEventListener('visibilitychange',resume)
      window.removeEventListener('storage',reload)
      window.removeEventListener('keydown',shortcut,true)
    }
  }, [])

  async function launch(options) {
    if (busyRef.current) return
    busyRef.current = true; setBusy(true)
    try {
      await bridge.launch(options)
      const snapshot = current.current
      const ids = options.sites?.map(s => s.id) || []
      const stamp = Date.now()
      if (ids.length) save({ ...snapshot,
        entries:snapshot.entries.map(e => ids.includes(e.id) ? { ...e, lastOpenedAt:stamp } : e),
        apps:snapshot.apps.map(a => options.send && a.id === options.app ? { ...a,lastRunAt:stamp } : a),
      })
      hide()
    } catch (error) { toast(toText(error)) }
    finally { busyRef.current=false; setBusy(false) }
  }
  function openSite(site) { return launch({ sites:[site] }) }
  function run(app,send,subject,period) {
    const sites = platformIds(app).map(id => byId(data.entries,id))
    if (!sites.length || sites.some(s => !s)) { toast('请先编辑流程，重新绑定平台'); return }
    const task = [app.name,...app.steps.map((s,i) => (i+1)+'. '+s)].join('\n')
    const prompt = instruction({ sites,task,subject,period,skill:app.skill,readOnly:app.readOnly })
    return launch({ sites, prompt,send,app:app.id })
  }

  const Page = tabs[tab][2]
  const Dialog = modals[modal?.type]
  const value = { data,save,desk,online,go,show,hide,toast,message,command,skills,skillError,sync,query,setQuery,filter,setFilter,launch,openSite,run }
  return <Desk.Provider value={value}>
    <div className="fc" lang="zh-CN" aria-busy={busy}>
      <div className="fc-bar">
        <header className="fc-header">
          <div className="fc-brand"><Logo/><strong>财税工作台</strong></div>
          <div className="fc-actions">
            <Btn className="fc-find" icon={Search} aria-label="全局搜索" onClick={() => show('search')}><span>搜索</span><kbd>Ctrl K</kbd></Btn>
            <IconBtn label="新手指引" icon={CircleHelp} size={19} onClick={() => show('guide')}/>
            <IconBtn label={'通知记录，' + unread + ' 条未读'} icon={Bell} size={18} className="fc-bell" onClick={() => go('plans','history')}>
              {unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}
            </IconBtn>
            <Btn className="fc-new" icon={MessageSquarePlus} aria-label="新建对话" title="新建对话" onClick={() => show('start')}><span>新建对话</span></Btn>
            <Btn kind="primary" icon={PanelRightOpen} aria-label="打开 DSH 侧栏浏览器" title="打开 DSH 侧栏浏览器"
              disabled={busy} onClick={() => launch({ browser:true })}><span>侧栏浏览器</span></Btn>
          </div>
        </header>
        <nav className="fc-nav" aria-label="财税工作台">
          {Object.entries(tabs).map(([key,[title,Icon]]) =>
            <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => go(key)}>
              <Icon size={16}/>{title}</button>)}
        </nav>
      </div>
      <div className="fc-scroll" ref={page}>
        <main className="fc-body">
          {blocked && <p className="fc-warning">浏览器数据无法读写，已停止保存和迁移。请检查本地存储权限及剩余空间，原数据未被覆盖。</p>}
          {issue && <div className="fc-warning fc-line"><span>{issue}</span><Btn onClick={refresh}>重新连接</Btn></div>}
          <Page/>
        </main>
        {modal?.type === 'confirm' ? <Confirm {...modal.item}/> : Dialog &&
          <Dialog key={modal.type} item={modal.item} site={modal.type==='site'} start={modal.type==='start'}/>}
      </div>
      {message && !modal && <div role="status" className="fc-toast">{message}
        <IconBtn label="关闭通知" icon={X} onClick={() => setMessage('')}/></div>}
    </div>
  </Desk.Provider>
}

export const inject = ['slots','locale','layout','sidebarRight','uiWorkspace']
export function apply(ctx) {
  const bridge = createLauncher(ctx)
  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-dsh-finance-console','')
    style.textContent = css
    document.head.appendChild(style)
    return () => { bridge.dispose(); style.remove() }
  }, 'finance-console: client')
  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name:'sidebar.panellist', id:panel, order:7,
    label:() => ctx.locale.getSnapshot?.().active?.startsWith('en') ? 'Finance console' : '财税工作台',
  }, () => <LayoutDashboard size={18}/>)), 'finance-console: navigation')
  ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name:'main',key:panel },
    () => <Console bridge={bridge}/>)), 'finance-console: page')
  // Only the overlay is mounted in both the welcome composer and a running chat.
  ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name:'conversation.input.overlay',id:'finance-console-relay',order:900,
  }, bridge.Relay)), 'finance-console: relay')
  ctx.effect(() => {
    const timer = setTimeout(() => ctx.layout.selectPanel(panel), 0)
    return () => clearTimeout(timer)
  }, 'finance-console: landing')
}
