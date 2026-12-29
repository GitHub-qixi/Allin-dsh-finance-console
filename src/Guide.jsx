import { useState } from 'react'
import { Command } from 'cmdk'
import { ArrowRight, Bot, ChevronRight, Compass, X, Globe, Monitor, Play, Search, PanelsTopLeft, ArrowUp, ArrowDown, CornerDownLeft, UserPlus, Settings2, History, CalendarPlus, KeyRound, MessagesSquare } from 'lucide-react'
import { Btn, Mark, Modal, useDesk } from './ui.jsx'
import { TYPES, STATUS, monthLabel } from '../shared/followup.js'
import { matchingSite } from './store.js'

const steps = [
  { label:'打开平台', title:'打开第一个平台', icon:Globe, text:'在 DSH 左栏选择工作区，再从「平台中心」打开网站。账号库初始为空。点平台旁的「账号」可加密保存多个登录账号，登录和扫码请在原站完成。',
    hint:'网站不允许嵌入时，点平台旁的外部打开图标，改用系统浏览器。', action:'选择平台' },
  { label:'核对资料', title:'让助手核对资料', icon:PanelsTopLeft, text:'在「跨平台联查」中选择网站和任务。先用「只读查询」，展开「预览给助手的指令」，核对客户和所属期。',
    hint:'「填入对话」只留草稿。操作网页需要会话已启用浏览器工具。登录、扫码和确认申报请本人完成。', action:'试试联查' },
  { label:'客户跟进', title:'安排催单和续约', icon:Bot, text:'添加客户后点「保存并跟进」，选日期、频率和通知对象。首次可选「仅工作台」，到期后点「现在提醒我」。',
    hint:'「现在提醒我」只处理当前这一项。需要对外通知时，可为客户和负责人分别选择邮件或 DSH 频道。', action:'添加客户' },
]
export function FirstSteps({tab}) {
  const {data,desk,save,go,show,online}=useDesk()
  const opened=data.entries.some(s=>s.lastOpenedAt)
  const [skip,jump]=useState(0)
  if (data.guided || !data.seen.includes('tour:active')) return null
  const completed=[opened,desk.customers.length>0,desk.plans.length>0]
  const index=[0,1,2].find(i=>!completed[i] && i>=skip) ?? 3
  const platform=tab==='platforms'
  const cards=[
    ['打开常用平台',platform?'点“打开”进入网站，星标可固定到首页。需要保存登录信息时点“账号”。':'从平台中心选择一个网站，在侧栏打开。',platform?'访问说明':'去平台中心',()=>platform?show('access'):go('platforms')],
    ['登记第一位客户','只需客户名称，邮箱和负责人可以稍后补充。','去登记',()=>show('customer')],
    ['设置首次提醒','先选“仅工作台”试用，确认后再启用邮件或频道。','去安排',()=>show('plan',{due:desk.today})],
    ['查看跟进进度','在周历核对提醒日，到“催单与续约”查看发送结果。','查看跟进',()=>{finish();go('plans')}],
  ]
  const [title,info,label,act]=cards[index]
  function finish(){ save({...data,seen:data.seen.filter(v=>v!=='tour:active')}) }
  return <aside className="fc-tour" aria-label="首次使用提示">
    <div className="fc-tour-number">{Math.min(index+1,3)} / 3</div>
    <div className="fc-main" aria-live="polite" key={index+tab}><strong>{title}</strong><small>{info}</small></div>
    <div className="fc-actions">
      <Btn kind="soft" onClick={act} disabled={!online && index>0}>{label}</Btn>
      {index<3 && <Btn kind="link" onClick={()=>jump(index+1)}>跳过此步</Btn>}
      <Btn kind="icon" icon={X} aria-label="关闭动态提示" onClick={finish}/>
    </div>
  </aside>
}

export function Guide() {
  const { go, show, save, data, hide } = useDesk()
  const [index, set] = useState(0)
  const step = steps[index]
  function finish() {
    save({ ...data, guided:true }); hide()
  }
  return <Modal title="新手指引" footer={<>
    {index ? <Btn onClick={() => set(index-1)}>上一步</Btn> : <Btn onClick={finish}>跳过指引</Btn>}
    <Btn kind="primary" onClick={() => index === 2 ? finish() : set(index+1)}>{index === 2 ? '完成指引' : '下一步'}<ArrowRight size={15}/></Btn>
  </>}>
    <div className="fc-progress" role="group" aria-label="指引步骤">{steps.map((s,i) =>
      <button type="button" key={s.title} aria-current={i===index ? 'step' : undefined}
        onClick={() => set(i)}>{s.label}</button>)}</div>
    <div className="fc-actions" aria-live="polite"><Mark tone="books" icon={step.icon}/><h2>{index+1} / 3　{step.title}</h2></div>
    <p>{step.text}</p><p className="fc-guide-tip">{step.hint}</p>
    <Btn kind="link" onClick={() => index === 0 ? go('platforms') : index === 1 ? show('task') : show('customer')}>{step.action}<ChevronRight size={15}/></Btn>
    <details className="fc-config-guide"><summary>使用前需要配置什么？</summary>
      <p>建档、收件和工作台提醒可直接使用。每日巡检需要 DSH 保持运行。</p>
      <p>查询网站需要工作区、模型和浏览器工具。账号库由你设置主密码，实际登录请在原站完成。</p>
      <p>发邮件要在 DSH 配置 SMTP，再填客户或负责人邮箱。频道提醒要连接带财税适配的 IM 助理，并选择已授权的会话。</p>
    </details>
    <hr/><div className="fc-actions">
      <Btn kind="link" onClick={()=>{
        save({...data,guided:false,seen:[...new Set([...data.seen,'tour:active'])]});go('home')
      }}>重新开启动态提示</Btn>
      <Btn kind="link" onClick={() => show('channels')}>通知渠道</Btn>
      <Btn kind="link" onClick={() => show('how')}>添加技能</Btn>
      <Btn kind="link" onClick={() => show('settings')}>巡检设置</Btn>
      <Btn kind="link" onClick={() => show('backup')}>备份平台与流程</Btn>
    </div>
  </Modal>
}

export function How() {
  return <Modal title="添加本地技能">
    <p>在此插件源码或 DSH 实际安装的插件根目录，按下面的结构放入技能。文件夹名称与技能名保持一致。</p>
    <div className="fc-code">skills/<br/>　zhangwuyou/SKILL.md<br/>　my-finance-skill/SKILL.md</div>
    <p>以 UTF-8 保存 SKILL.md。用小写英文、数字和短横线命名。</p>
    <pre className="fc-code">{'---\nname: my-finance-skill\ndescription: 核对本月回单与银行流水\n---\n先确认企业和期间，再整理缺少的回单。'}</pre>
    <p>DSH 检测目录变化后会更新技能库。要配套导入可编辑的流程，可参考账无忧目录下的 finance.json。导入不会执行流程。</p>
    <small>安装版与源码是不同副本。修改源码后需要更新安装包。请将自建技能另存备份，避免更新插件时被覆盖。</small>
  </Modal>
}

export function Finder({ start }) {
  const { data, desk, skills, show, openSite, launch, go } = useDesk()
  const [query,setQuery] = useState('')
  const [selected,select] = useState('')
  const [limit,setLimit] = useState(24)
  const clients=new Map(desk.customers.map(c=>[c.id,c.name]))
  const groups = [
    ['快捷操作', [
      ['跨平台任务', () => show('task'), PanelsTopLeft, '联查 对账 查资料'],
      ['空白对话', () => launch({}), Monitor, '新建对话'],
      ['侧栏浏览器', () => launch({browser:true}), Globe, '打开网页'],
      ...start ? [] : [
        ['新增客户', () => show('customer'), UserPlus, '建档'],
        ['新建跟进', () => show('plan'), CalendarPlus, '催单 催收 续约 回访'],
        ['本机账号库', () => show('accounts'), KeyRound, '平台账号 密码 登录'],
        ['通知渠道', () => show('channels'), MessagesSquare, '频道 微信 邮件 发送'],
        ['巡检设置', () => show('settings'), Settings2, '邮箱 自动通知 发信'],
        ['通知记录', () => go('plans','history'), History, '历史 催单'],
      ],
    ]],
    ['平台', data.entries.map(s => [s.name, () => openSite(s), Globe, s.url + ' ' + s.note, '打开网站'])],
    ['自动化', data.apps.map(a => [a.name, () => show('run',a), Play, a.note + ' ' + a.steps.join(' '), '查看流程'])],
    ['技能', skills.map(s => [s.name, () => show('task',{skill:s.name,site:matchingSite(data.entries,s.site)}), Compass, s.description])],
    ...start ? [] : [
      ['客户', desk.customers.map(c => [c.name, () => show('customerDetail',c), Search, [c.owner,c.contact,c.service].join(' '), c.owner])],
      ['跟进', desk.plans.map(p => {
        const client = clients.get(p.customerId) || ''
        const period=monthLabel(p.materialMonth)
        return [p.title, () => show('planDetail',p), Bot, [client,TYPES[p.type],STATUS[p.status],p.due,p.materialMonth,period].join(' '),
          [client,period].filter(Boolean).join(' · ')]
      })],
    ],
  ]
  // Sort the groups as well as their contents. A record whose title matches
  // takes precedence over a shortcut matching only through a synonym.
  const q=query.trim().toLowerCase()
  const parts=q.split(/\s+/)
  const results=groups.map(([name,items])=>{
    const rows=items.map(([title,click,Icon,info,hint],i)=>{
      const text=[title,info,name].join(' ').toLowerCase()
      const label=title.toLowerCase()
      const score=!q ? 1 : label===q ? 5 : label.startsWith(q) ? 4 : label.includes(q) ? 3 :
        parts.every(part=>text.includes(part)) ? (name==='快捷操作' ? 1 : 2) : 0
      return {id:name+'-'+i,title,click,Icon,hint,score}
    }).filter(item=>item.score).sort((a,b)=>b.score-a.score)
    return {name,rows}
  }).filter(g=>g.rows.length).sort((a,b)=>b.rows[0].score-a.rows[0].score)
  const remaining=results.reduce((sum,g)=>sum+Math.max(0,g.rows.length-limit),0)
  const active=results.some(g=>g.rows.slice(0,limit).some(r=>r.id===selected)) ? selected : results[0]?.rows[0].id || ''
  return <Modal title={start ? '新建对话' : '全局搜索'}>
    <Command label="搜索工作台" loop className="fc-command" shouldFilter={false} value={active} onValueChange={select}>
      <div className="fc-search"><Search size={17}/>
        <Command.Input value={query} onValueChange={value=>{setQuery(value); select(''); setLimit(24)}}
          placeholder={start ? '选择平台、流程或技能' : '搜索操作、平台、流程、技能或客户'}/>
      </div>
      <Command.List className="fc-results">
        <Command.Empty>没有匹配的内容，请换个名称试试。</Command.Empty>
        {results.map(({name,rows}) => <Command.Group key={name} heading={name}>
          {rows.slice(0,limit).map(({id,title,click,Icon,hint}) =>
            <Command.Item key={id} value={id} onSelect={click}>
              <Icon size={16}/><span>{title}</span>{hint && <small>{hint}</small>}<ChevronRight size={15}/>
            </Command.Item>)}
        </Command.Group>)}
      </Command.List>
      {remaining>0 && <Btn kind="link" onKeyDown={e=>e.stopPropagation()} onClick={()=>setLimit(limit+48)}>
        显示更多结果（还有 {remaining} 条）
      </Btn>}
      <div className="fc-keys"><ArrowUp size={13}/><ArrowDown size={13}/>选择<CornerDownLeft size={14}/>打开 <kbd>Esc</kbd>关闭</div>
    </Command>
  </Modal>
}
