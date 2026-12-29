import { useEffect, useRef, useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import * as Tooltip from '@radix-ui/react-tooltip'
import {
  Bell, BellRing, Blocks, CircleHelp, Globe, LayoutDashboard, MessageSquarePlus,
  PanelRightOpen, Search, Users, Workflow, X, Plus, ChevronDown, UserPlus, CalendarPlus,
  PanelsTopLeft, SquarePlus, Clock3, Info,
} from 'lucide-react'
import { clock } from '../shared/followup.js'
import { api, createLauncher, instruction } from './bridge.jsx'
import { KEY, merge, platformIds, readLocal, saveLocal } from './store.js'
import { ActionMenu, Btn, Confirm, Desk, IconBtn, byId, useDesk } from './ui.jsx'
import { Channels, Letter } from './Delivery.jsx'
import { Accounts, AccountShortcut } from './Accounts.jsx'
import { promptSites } from './vault.js'
import { Home } from './Home.jsx'
import { AccessHelp, Apps, Backup, CatalogEditor, Platforms, RunDialog, Skills, TaskDialog } from './Workflows.jsx'
import { ContactEditor, CustomerDetail, CustomerEditor, Customers } from './Customers.jsx'
import { Authorize, Inspect, PlanDetail, PlanEditor, Received, Reminders, Settings, SnoozeDialog, StatusDialog } from './Reminders.jsx'
import { Finder, Guide, How, FirstSteps } from './Guide.jsx'
import css from './style.css'

const panel = 'finance-console'
const tabs = {
  home: ['工作台', LayoutDashboard, Home], platforms: ['平台中心', Globe, Platforms],
  apps: ['自动化', Workflow, Apps], customers: ['客户管理', Users, Customers],
  plans: ['催单与续约', BellRing, Reminders], skills: ['技能库', Blocks, Skills],
}
const modals = {
  channels: Channels, letter: Letter, accounts: Accounts, guide: Guide, how: How, search: Finder, start: Finder, task: TaskDialog,
  site: CatalogEditor, app: CatalogEditor, run: RunDialog, backup: Backup, access: AccessHelp,
  customer: CustomerEditor, customerDetail: CustomerDetail, contact: ContactEditor, plan: PlanEditor, planDetail: PlanDetail,
  settings: Settings, inspect: Inspect, snooze: SnoozeDialog, status: StatusDialog, authorize: Authorize, received: Received,
}
const emptyDesk = () => ({ customers:[], plans:[], history:[], today:clock().day, settings:{ time:'09:00' } })
const toText = error => error instanceof TypeError ? '无法连接 DSH 财税服务，请检查网络或重新加载插件' : error.message

function Logo() {
  return <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="34" height="34" rx="10" fill="#315bea"/>
    <path d="M8 10.4 18.1 6 28 10.4 17.8 15z" fill="#c9ddff"/>
    <path d="M8 15v4.4l9.8 4.4L28 19.2v-4.4l-10.2 4.6z" fill="#fff"/>
    <path d="m8 23.4 9.8 4.4 10.2-4.6" stroke="white" strokeWidth="2.5" strokeLinejoin="round"/>
  </svg>
}

function CreateMenu() {
  const { show } = useDesk()
  return <ActionMenu trigger={<Btn className="fc-create" aria-label="新建" kind="primary" icon={Plus}>
    <span>新建</span><ChevronDown size={14}/></Btn>} label="新建项目" items={[
    {title:'新建对话',icon:MessageSquarePlus,run:() => show('start')},
    {title:'跨平台任务',icon:PanelsTopLeft,run:() => show('task')},
    {group:'客户服务'},
    {title:'新增客户',icon:UserPlus,run:() => show('customer')},
    {title:'新建跟进',icon:CalendarPlus,run:() => show('plan')},
    {group:'工作台'},
    {title:'添加平台',icon:Globe,run:() => show('site')},
    {title:'新建流程',icon:SquarePlus,run:() => show('app')},
  ]}/>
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
  const [im,setIm] = useState(null)
  const [channelRevision,reloadChannels] = useState(0)
  const needChannels = tab === 'plans' || ['channels','plan','inspect','authorize'].includes(modal?.type)
  // Channel titles belong to the IM directory. Avoid enumerating it from
  // unrelated pages, CRM saves and the regular workbench polling path.
  useEffect(() => {
    if (!needChannels) { setIm(null); return }
    let current=true,reading=false
    const load = async () => {
      if (reading || document.visibilityState==='hidden') return
      reading=true
      try {
        const directory=await api('channels')
        if (current) setIm(directory)
      } catch {
        if (current) setIm({enabled:false,sessions:[],platforms:[],failed:true})
      } finally { reading=false }
    }
    load()
    const poll=setInterval(load,30000)
    document.addEventListener('visibilitychange',load)
    return ()=>{ current=false;clearInterval(poll);document.removeEventListener('visibilitychange',load) }
  },[needChannels,channelRevision])
  const [message,setMessage] = useState(initial.migrated ? '平台和流程已保留，旧版账号及密码字段已清除。' : '')
  const [lastRead, setLastRead] = useState(() => {
    try { return Number(window.localStorage.getItem(KEY+'.read')) || 0 } catch { return 0 }
  })
  const unread = desk.history.filter(row => row.stamp > lastRead && row.status !== 'pending').length
  const [busy,setBusy] = useState(false)
  const revision = useRef(0)
  const page = useRef()
  const portal = useRef(null)
  const timer = useRef()
  const busyRef = useRef(false)
  const blockedRef = useRef(!!initial.blocked)

  function toast(text) { setMessage(text); clearTimeout(timer.current); timer.current=setTimeout(() => setMessage(''), 5000) }
  function hide() { setModal(null) }
  function show(type, item = {}) {
    setMessage('')
    if (type === 'plan' && !desk.customers.length && !item.customerId) {
      setModal({ type:'customer',item:{ due:item.due,initialPlan:item,followup:true } })
    } else setModal({ type, item })
  }
  useEffect(() => {
    portal.current?.querySelector('[role="tab"][aria-selected="true"]')?.scrollIntoView({ block:'nearest',inline:'nearest' })
  },[tab])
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

  function accountHint(options,external) {
    let sites
    try { sites=promptSites(options.sites || [],window.localStorage) } catch { return false }
    if (!sites.length) return false
    show('accounts',{site:sites[0],sites,options,external})
    return true
  }

  async function launch(options,skipHint=false) {
    if (!skipHint && accountHint(options)) return
    if (busyRef.current) return
    busyRef.current = true; setBusy(true)
    const ids = options.sites?.map(s => s.id) || []
    // The composer may appear after the workbench has unmounted. Record only
    // events it actually reports, using the most recent local catalog.
    function record(kind) {
      if (blockedRef.current) return
      try {
        const {data,blocked} = readLocal(window.localStorage)
        if (blocked) return
        const stamp = Date.now()
        if (kind==='opened') save({ ...data,entries:data.entries.map(e => ids.includes(e.id) ? { ...e,lastOpenedAt:stamp } : e) })
        else save({ ...data,apps:data.apps.map(a => a.id===options.app ? { ...a,lastRunAt:stamp } : a) })
      } catch { /* History is optional when local storage is unavailable. */ }
    }
    try {
      await bridge.launch({ ...options,
        onOpened:ids.length ? () => record('opened') : undefined,
        onSubmitted:options.app ? () => record('submitted') : undefined,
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
  const value = { portal,accountHint,refresh,refreshChannels:()=>reloadChannels(n=>n+1),data,save,desk:{...desk,im},
    online,go,show,hide,toast,message,command,skills,skillError,sync,query,setQuery,filter,setFilter,launch,openSite,run }
  return <Desk.Provider value={value}>
    <Tooltip.Provider delayDuration={380} skipDelayDuration={70}>
    <Tabs.Root className="fc" ref={portal} lang="zh-CN" aria-busy={busy} value={tab} onValueChange={key => go(key)}>
      <div className="fc-bar">
        <header className="fc-header">
          <div className="fc-brand"><Logo/><strong>财税工作台</strong></div>
          <Btn className="fc-find" icon={Search} aria-keyshortcuts="Control+K Meta+K" onClick={() => show('search')}>
            <i className="fc-sr-only">全局搜索</i>
            <span>搜索平台、客户、流程</span><kbd>{/Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'}</kbd>
          </Btn>
          <div className="fc-actions">
            {data.guided ? <IconBtn label="新手指引" className="fc-help" icon={CircleHelp} size={19} onClick={() => show('guide')}/> :
              <Btn kind="link" aria-label="新手指引" className="fc-help" icon={CircleHelp} size={18} onClick={() => show('guide')}><span>新手指引</span></Btn>}
            <IconBtn label={'通知记录，' + unread + ' 条未读'} icon={Bell} size={18} className="fc-bell" onClick={() => go('plans','history')}>
              {unread > 0 && <i>{unread > 99 ? '99+' : unread}</i>}
            </IconBtn>
            <span className="fc-divider"/>
            <Btn className="fc-browser" icon={PanelRightOpen} aria-label="打开 DSH 侧栏浏览器" title="打开 DSH 侧栏浏览器"
              disabled={busy} onClick={() => launch({ browser:true })}><span>侧栏浏览器</span></Btn>
            <CreateMenu/>
          </div>
        </header>
        <div className="fc-navline">
          <Tabs.List className="fc-nav" aria-label="财税工作台">
            {Object.entries(tabs).map(([key,[title,Icon]]) =>
              <Tabs.Trigger key={key} value={key} onClick={() => {if (key===tab) go(key)}}>
                <Icon size={16} aria-hidden="true"/>{title}
              </Tabs.Trigger>)}
          </Tabs.List>
          <button className="fc-patrol" type="button" onClick={() => show('settings')} title="打开自动巡检设置">
            <Clock3 size={14}/>{!online ? '未连接' : desk.running ? '正在巡检' :
              desk.settings.enabled ? '每日 ' + desk.settings.time + ' 巡检' : '巡检已暂停'}
          </button>
        </div>
      </div>
      <div className="fc-scroll" ref={page}>
        <main className="fc-body">
          {blocked && <p className="fc-warning">浏览器数据无法读写，已停止保存和迁移。请检查本地存储权限及剩余空间，原数据未被覆盖。</p>}
          {issue && <div className="fc-warning fc-line"><span>{issue}</span><Btn onClick={refresh}>重新连接</Btn></div>}
          {!blocked && <FirstSteps tab={tab}/>}
          {Object.keys(tabs).map(key => <Tabs.Content className="fc-content" key={key} value={key}>
            {tab === key && <Page/>}
          </Tabs.Content>)}
        </main>
        {modal?.type === 'confirm' ? <Confirm {...modal.item}/> : Dialog &&
          <Dialog key={modal.type} item={modal.item} site={modal.type==='site'} start={modal.type==='start'}/>}
      </div>
      {message && !modal && <div role="status" className="fc-toast"><Info size={17}/><span>{message}</span>
        <IconBtn label="关闭通知" icon={X} onClick={() => setMessage('')}/></div>}
    </Tabs.Root>
    </Tooltip.Provider>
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
  ctx.effect(() => ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name:'conversation.input.left',id:'finance-console-accounts',order:850,
  }, ({sessionId})=><AccountShortcut key={sessionId} ids={bridge.sitesFor(sessionId)}/>)), 'finance-console: login shortcut')
  // Only the overlay is mounted in both the welcome composer and a running chat.
  ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name:'conversation.input.overlay',id:'finance-console-relay',order:900,
  }, bridge.Relay)), 'finance-console: relay')
  ctx.effect(() => {
    const timer = setTimeout(() => ctx.layout.selectPanel(panel), 0)
    return () => clearTimeout(timer)
  }, 'finance-console: landing')
}
