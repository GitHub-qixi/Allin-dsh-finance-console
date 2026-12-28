import { useState } from 'react'
import { ArrowRight, Bot, ChevronRight, Compass, Globe, Monitor, Play, Search, Sparkles } from 'lucide-react'
import { Btn, Empty, Mark, Modal, SearchBox, matches, useDesk } from './ui.jsx'

const steps = [
  { title:'打开第一个平台', icon:Globe, text:'先在 DSH 左栏添加或选择工作区。点「侧栏浏览器」打开空白页，或从平台中心直接进入网站。请在原网站完成登录，工作台不会保存账号或密码。',
    hint:'网站禁止嵌入时，可用平台行的外部打开图标，或在浏览器标签中选择系统浏览器。', action:'选择平台' },
  { title:'让助手核对资料', icon:Sparkles, text:'在跨平台联查中选择网站和任务，填写业务主体与所属期。首次使用可以先选「只读查询」和「填入对话」，检查指令后再发送。',
    hint:'实际操作网页需要当前会话可用的浏览器工具。需要登录、扫码或确认申报时，请本人完成。', action:'试试联查' },
  { title:'安排催单和续约', icon:Bot, text:'添加客户后选择「保存并跟进」。设置日期、提醒频率和收件人，核对预览后保存。DSH 运行时每天会检查计划。',
    hint:'首次建议选「仅工作台」。对外发信需在巡检设置中查看邮件配置说明，完成跟进后及时停止提醒。', action:'添加客户' },
]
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
    <div className="fc-progress">{steps.map((s,i) => <button key={s.title} aria-label={s.title}
      aria-pressed={i<=index} onClick={() => set(i)}/>)}</div>
    <div className="fc-actions"><Mark tone="books" icon={step.icon}/><h2>{index+1} / 3　{step.title}</h2></div>
    <p>{step.text}</p><p className="fc-guide-tip">{step.hint}</p>
    <Btn kind="link" onClick={() => index === 0 ? go('platforms') : index === 1 ? show('task') : show('customer')}>{step.action}<ChevronRight size={15}/></Btn>
    <hr/><div className="fc-actions">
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
  const { data, desk, skills, show, openSite, launch } = useDesk()
  const [q,set] = useState('')
  const groups = [
    ['快捷操作', [
      ['跨平台任务', () => show('task'), Sparkles],
      ['空白对话', () => launch({}), Monitor],
      ['侧栏浏览器', () => launch({browser:true}), Globe],
    ]],
    ['平台', data.entries.map(s => [s.name, () => openSite(s), Globe, s.url])],
    ['自动化', data.apps.map(a => [a.name, () => show('run',a), Play, a.note])],
    ['技能', skills.map(s => [s.name, () => show('task',{skill:s.name}), Compass, s.description])],
    ...start ? [] : [
      ['客户', desk.customers.map(c => [c.name, () => show('customerDetail',c), Search,c.owner])],
      ['跟进', desk.plans.map(p => [p.title, () => show('planDetail',p), Bot])],
    ],
  ]
  const filtered = groups.map(([name,items]) => [name, items.filter(([title,,,info]) => matches(q,title,info))])
  const first = filtered.find(([,items]) => items.length)?.[1][0]
  return <Modal title={start ? '新建对话' : '全局搜索'}>
    <SearchBox value={q} onChange={set} placeholder={start ? '选择平台、流程或技能' : '搜索平台、流程、技能、客户和跟进'}
      autoFocus onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && first) { e.preventDefault(); first[1]() } }}/>
    <div className="fc-results">
      {filtered.map(([name,items]) => items.length > 0 && <div key={name}><small>{name}</small>
        {items.slice(0,q ? 30 : 5).map(([title,click,Icon],i) =>
          <button type="button" key={i} onClick={click}><Icon size={16}/>{title}<ChevronRight size={15}/></button>)}
      </div>)}
      {!first && <Empty/>}
    </div>
  </Modal>
}
