import { useEffect, useState } from 'react'
import { Mail, MessagesSquare, RefreshCw } from 'lucide-react'
import { TARGETS, recipients, isEmail, RESULTS } from '../shared/followup.js'
import { Btn, Badge, Field, Modal, Select, byId, useDesk } from './ui.jsx'
import { uid } from './store.js'

export const viaIM = plan => !!plan.routes && Object.keys(plan.routes).length>0
export const groupPlan = plan => Object.values(plan.routes || {}).some(route=>route.group)
export const channelConsent='我已核对频道会话、收件人、内容和频率，确认有权发送这些通知。'

export function GroupCheck({checked,onChange}) {
  return <label className="fc-warning fc-check"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/>
    已核对群聊成员，确认所有成员都有权查看这些内容。</label>
}

export function ChannelDirectory({compact=false}) {
  const {desk:{im},refreshChannels}=useDesk()
  const [installed,set]=useState(null)
  const [checking,check]=useState(false)
  const [version,reload]=useState(0)
  useEffect(()=>{
    if (!im || im.enabled || im.failed) return
    // Stock IM Connect exposes discovery only. Retain platform counts, never
    // account configuration, private chat identifiers, or message history.
    let live=true
    const controller=new AbortController()
    const fetcher=window.__DSH_TRANSPORT__?.fetch || window.fetch.bind(window)
    async function read() {
      check(true)
      try {
        const res=await fetcher('api/michengai/dsh-im-connect/channels',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
        const info=await res.json()
        if (live && res.ok && info.ok && Array.isArray(info.channels))
          set(info.channels.map(({id,label,online,total})=>({id,name:label,online,total})))
        else if(live) set(null)
      } catch { if(live) set(null) }
      finally { if(live) check(false) }
    }
    read()
    return ()=>{live=false;controller.abort()}
  },[im?.enabled,im?.failed,version])
  const platforms=im?.enabled ? im.platforms : installed
  const online=im?.sessions?.filter(s=>s.online) || []
  return <div className="fc-directory">
    <div className="fc-line">
      <strong>DSH 频道</strong>
      <Btn icon={RefreshCw} kind="link" onClick={()=>{refreshChannels();reload(v=>v+1)}}>刷新频道</Btn>
    </div>
    {!im ? <p role="status">正在检测频道…</p>
      : im.failed ? <p role="status">暂时无法读取频道，请检查 DSH 连接并刷新频道。</p>
      : im.enabled ? <p role="status">频道适配已启用，{online.length} 个在线会话可选。{!online.length && '先在 IM 助理连接账号，批准联系人并收到一条消息。'}</p>
      : <p role="status">{checking?'正在检测频道…':platforms?'已发现 IM 助理，仅可查看连接状态。':'未检测到可用的 IM 助理接口。'} 自动发送需要安装带财税适配的 IM 助理。</p>}
    {!!platforms?.length && <div className="fc-channel-list">{platforms.map(p=>
      <span key={p.id}>{p.name}<Badge tone={p.online?'ok':''}>{p.online?p.online+' 在线':p.total?'离线':'未连接'}</Badge></span>)}</div>}
    {!compact && !!im?.sessions?.length && <details><summary>核对已绑定的会话（{im.sessions.length}）</summary>
      {im.sessions.map(s=><div key={s.id} className="fc-line"><span>{s.label}</span><small>{s.online?'在线':'离线'}</small></div>)}
    </details>}
    <details><summary>如何启用频道提醒</summary>
      <p>在同一个 DSH 配置中安装带财税适配的 IM 助理，重启后到“设置 → IM 助理”连接账号。使用本地适配包会更改 IM 助理的安装来源，安装方法见财税工作台说明。</p>
      <p>让联系人先给机器人发一条消息，在“频道”中核对会话，建议重命名为容易区分的名称。新建跟进后，选择通知对象和对应会话，再预览并授权。</p>
      <p>频道有各自的主动发送限制或回复时限。群聊中所有成员都能看到内容。请先用自己的会话试用，结果不明时在原平台核对。不会自动改发邮件。</p>
    </details>
  </div>
}

export function Destinations({plan,update}) {
  const {desk:{im,mail}}=useDesk()
  const sessions=im?.sessions || []
  const [open,setOpen]=useState(false)
  return <div className="fc-wide fc-destinations">
    {recipients(plan,{}).map(({role,channel})=>{
      const options=[['',mail?'电子邮件':'电子邮件（未配置）']]
      for (const item of sessions) options.push([item.id,item.label+(item.online?'':'（离线）'),!item.online])
      if (channel && !sessions.some(s=>s.id===channel.id)) options.push([channel.id,channel.label+'（已失效）',true])
      return <Field key={role} label={TARGETS[role]+'通知渠道'}>
        <Select values={options} value={channel?.id || ''} onChange={e=>{
          const routes={...plan.routes}
          const item=byId(sessions,e.target.value)
          if (item) routes[role]={id:item.id,label:item.label,group:item.group}
          else delete routes[role]
          update({...plan,routes})
        }}/>
      </Field>
    })}
    <details onToggle={e=>setOpen(e.currentTarget.open)}><summary>查看或配置 DSH 频道</summary>{open && <ChannelDirectory compact/>}</details>
  </div>
}

export function Channels() {
  const {show,desk}=useDesk()
  return <Modal title="通知渠道" footer={<Btn icon={MessagesSquare} kind="primary" onClick={()=>show('plan')}>新建跟进</Btn>}>
    <p>默认仅在工作台提醒。每个跟进计划可为客户和负责人分别指定一个邮箱或频道会话。</p>
    <div className="fc-line"><strong>邮件 · {desk.mail?'已配置':'未配置'}</strong>
      <Btn icon={Mail} onClick={()=>show('settings')}>查看发信设置</Btn></div>
    <ChannelDirectory/>
  </Modal>
}

export function Letter({item}) {
  const {desk,command,show,toast,go}=useDesk()
  const customer=byId(desk.customers,item.id)
  const [subject,setSubject]=useState('')
  const [text,setText]=useState('')
  const [preview,review]=useState(null)
  const [requestId]=useState(uid)
  const issue=!customer?'客户已删除':customer.stopMail?'客户邮件已停发':!isEmail(customer.email)?'请先填写客户邮箱':
    !desk.mail?'请在巡检设置中查看发信邮箱配置。':''
  const stale=preview && preview.rev!==customer?.rev
  if (preview && !issue && !stale) return <Modal key="preview" title="核对单封邮件" submit="确认发送"
    consent={requestId} consentLabel="我已核对收件人和正文，确认现在发送这一封邮件。" close={()=>review(null)} cancelLabel="返回修改"
    onSubmit={async(_,confirmed)=>{
      const status=await command('sendLetter',{...preview,requestId,confirmed})
      go('plans','history')
      toast(RESULTS[status]+'，请查看通知记录')
    }}>
    <div className="fc-preview"><div><strong>{customer.name} · {customer.email}</strong>
      <span>{preview.subject}</span><p>{preview.text}</p></div></div>
    <small>只发给这一位客户，不创建周期提醒。通知记录保留主题和状态。</small>
  </Modal>
  return <Modal key="write" title="发送邮件" submit="预览邮件" disabled={!!issue || !subject.trim() || !text.trim()}
    onSubmit={()=>review({id:customer.id,rev:customer.rev,subject:subject.trim(),text:text.trim()})}>
    {customer && <strong>{customer.name} · {customer.email || '未填写邮箱'}</strong>}
    {issue && <div className="fc-warning fc-line"><span>{issue}</span>
      {customer && <Btn onClick={()=>!desk.mail && customer.email && !customer.stopMail ? show('settings'):show('customer',customer)}>
        {!desk.mail && customer.email && !customer.stopMail?'巡检设置':'编辑客户'}</Btn>}</div>}
    {stale && <p role="alert">客户资料已变化，请重新核对并预览。</p>}
    <Field label="邮件主题"><input required maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></Field>
    <Field label="邮件正文"><textarea required rows={7} maxLength={4000} value={text} onChange={e=>setText(e.target.value)}/></Field>
    <small>不会附带内部备注、账号或其他客户资料。</small>
  </Modal>
}
