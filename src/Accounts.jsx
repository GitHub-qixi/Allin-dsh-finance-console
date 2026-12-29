import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as Tooltip from '@radix-ui/react-tooltip'
import { KEY } from './store.js'
import { Copy, Edit3, Eye, EyeOff, Globe, KeyRound, Lock, Plus, Trash2 } from 'lucide-react'
import { Desk, Btn, Field, IconBtn, Modal, Select, SwitchField, byId, useDesk } from './ui.jsx'
import { VAULT, hintKey, siteOrigin, unlockVault, vaultInfo } from './vault.js'

function Hint({site}) {
  const [quiet,set]=useState(()=>{try {return localStorage.getItem(hintKey(site))==='1'} catch {return false}})
  const {toast}=useDesk()
  return <SwitchField label="打开此平台时提示选择账号" checked={!quiet} set={on=>{
    try {
      if(on) localStorage.removeItem(hintKey(site))
      else localStorage.setItem(hintKey(site),'1')
      set(!on)
    } catch { toast('浏览器存储不可写，未更改提示设置') }
  }}/>
}

function Password({label,value,set,required=true,limit=512,hint}) {
  const [visible,show]=useState(false)
  useEffect(()=>{
    if(!visible) return
    const timer=setTimeout(()=>show(false),15000)
    return ()=>clearTimeout(timer)
  },[visible])
  return <div className="fc-secret">
    <Field label={label} hint={hint}><input value={value} onChange={e=>set(e.target.value)}
      required={required} maxLength={limit} type={visible?'text':'password'} autoComplete="new-password" spellCheck={false}/></Field>
    <IconBtn icon={visible?EyeOff:Eye} label={(visible?'隐藏':'显示')+label} onClick={()=>show(!visible)}/>
  </div>
}

function Master({create,change,onUnlock,back,children}) {
  const [password,set]=useState('')
  const [again,repeat]=useState('')
  const setup=create||change
  return <Modal title={change?'更改主密码':create?'创建本机账号库':'解锁本机账号库'}
    submit={change?'更改主密码':create?'创建账号库':'解锁'} close={back} onSubmit={async()=>{
      if (setup && password!==again) throw Error('两次输入的主密码不一致')
      await onUnlock(password)
    }}>
    {children}
    {setup ? <p>设置一个独立的主密码，至少 10 个字符。账号和密码仅加密保存在当前浏览器或桌面配置中，不随平台导出。忘记主密码或清除本机存储后无法找回。</p>
      : <p>主密码只在本机解锁。关闭窗口、切到后台或 3 分钟未操作后会锁定。</p>}
    <Password label={change?'新主密码':'主密码'} value={password} set={set} limit={256}/>
    {setup && <Password label="确认主密码" value={again} set={repeat} limit={256}/>}
  </Modal>
}

function AccountEditor({site,record,back,done,vault}) {
  const [label,rename]=useState(record?.label||'')
  const [username,setName]=useState(record?.username||'')
  const [password,setPassword]=useState('')
  return <Modal title={record?'编辑账号':'添加账号'} close={back} submit="加密保存" onSubmit={async()=>{
    done(await vault.save(site,{id:record?.id,label,username,password}))
  }}>
    <strong>{site.name} · {siteOrigin(site)}</strong>
    <Field label="账号备注" hint="例如公司简称或账套名。不要填写验证码或密钥。">
      <input autoComplete="off" value={label} maxLength={60} onChange={e=>rename(e.target.value)}/>
    </Field>
    <Field label="登录账号"><input required value={username} autoComplete="off" spellCheck={false}
      maxLength={254} onChange={e=>setName(e.target.value)}/></Field>
    <Password label="登录密码" value={password} set={setPassword} required={!record} hint={record?'留空保留原密码':''}/>
    <p>请在原网站登录。账号库不向助手、网站、技能或流程自动填入账号和密码。</p>
  </Modal>
}

function AccountUse({vault,entry}) {
  const [shown,set]=useState('')
  const [status,report]=useState('')
  useEffect(()=>{
    if (!shown) return
    const timer=setTimeout(()=>set(''),15000)
    return ()=>clearTimeout(timer)
  },[shown])
  async function copy(password) {
    try {
      const value=vault.password(entry.id)
      await navigator.clipboard.writeText(password ? value : entry.username)
      report('已复制'+(password?'密码':'账号')+'，仅粘贴到已核对的原网站。用完请清理剪贴板及其历史。')
    } catch { report('复制失败，请重新解锁或手动查看后输入。') }
  }
  return <div className="fc-account-use">
    <p>请先核对登录地址 <bdi>{entry.origin}</bdi>。复制的内容可能进入系统剪贴板历史。</p>
    <div className="fc-actions">
      <Btn icon={Copy} onClick={()=>copy(false)}>复制账号</Btn>
      <Btn icon={Copy} onClick={()=>copy(true)}>复制密码</Btn>
      <Btn icon={shown?EyeOff:Eye} onClick={()=>{try {set(shown?'':vault.password(entry.id))} catch {report('账号已变更，请重新解锁')}}}>{shown?'隐藏密码':'查看密码'}</Btn>
    </div>
    {shown && <code dir="ltr" className="fc-code">{shown}</code>}
    <small role="status">{status}</small>
  </div>
}

// The key and decrypted data only live in this dialog. Never put them in
// console state or store them alongside the platform or launcher arguments.
export function Accounts({item}) {
  const {data,hide,launch,toast}=useDesk()
  const [siteId,choose]=useState(item.site?.id||'')
  const [mode,change]=useState(item.options?'hint':'locked')
  const [vault,setVault]=useState(null)
  const [selected,select]=useState('')
  const [entries,update]=useState([])
  const active=useRef(true)
  const site=byId(data.entries,siteId)
  let storage
  try { storage=window.localStorage } catch { /* unavailable */ }
  const info=vaultInfo(storage)
  const rows=entries.filter(e=>siteId ? e.site===siteId : !item.session || byId(data.entries,e.site))
  const record=byId(rows,selected)
  function proceed() {
    if (item.external) { window.open(item.external,'_blank','noopener,noreferrer');hide() }
    else launch(item.options,true)
  }
  function lock(){
    setVault(null);update([]);select('');change('locked')
  }
  useEffect(()=>{
    active.current=true
    let timer
    function dismiss() {
      active.current=false
      hide()
      toast('账号库已锁定，未保存的输入已清除')
    }
    function hidden(){ if(document.visibilityState==='hidden') dismiss() }
    function reset(){ clearTimeout(timer); timer=setTimeout(dismiss,180000) }
    function sync(event){ if(event.key===VAULT || event.key===null) dismiss() }
    reset()
    window.addEventListener('storage',sync)
    document.addEventListener('visibilitychange',hidden)
    document.addEventListener('pointerdown',reset)
    document.addEventListener('keydown',reset)
    return ()=>{
      active.current=false
      clearTimeout(timer)
      window.removeEventListener('storage',sync)
      document.removeEventListener('visibilitychange',hidden)
      document.removeEventListener('pointerdown',reset)
      document.removeEventListener('keydown',reset)
    }
  },[])
  function done(id=''){
    update(vault.list());select(id);change('list')
  }
  const skip=item.options && <Btn icon={Globe} onClick={proceed}>{item.options.prompt?'继续原任务':'直接打开网站'}</Btn>
  if (!storage || info.invalid || !globalThis.crypto?.subtle) return <Modal title="本机账号库" footer={skip}>
    <p>本机加密或存储不可用。请使用 DSH Desktop、localhost 或 HTTPS，检查本地数据和存储权限。原数据不会被覆盖。</p>
  </Modal>
  if (mode==='hint') return <Modal title="此平台有已保存的账号" footer={<>{skip}
    <Btn icon={KeyRound} kind="primary" onClick={()=>change('locked')}>选择账号</Btn></>}>
    {item.sites.map(s=><div key={s.id}><strong>{s.name} · {info.counts[s.id]} 个账号</strong>
      <p>{siteOrigin(s)}</p><Hint site={s}/></div>)}
    <p>可以解锁后自行复制，也可直接继续。不会自动填写、提交或把账号密码发给助手。关闭提示后，可从平台中心的“账号”重新开启。</p>
  </Modal>
  if (!vault) return <Master create={!info.exists} back={item.options?()=>change('hint'):hide} onUnlock={async password=>{
    const next=await unlockVault(storage,password,!info.exists)
    if(!active.current) return
    setVault(next);update(next.list())
    change(site && !info.exists?'add':'list')
  }}>{site && <strong>{site.name} · {siteOrigin(site)}</strong>}</Master>
  if (mode==='secret') return <Master change back={()=>change('list')} onUnlock={async password=>{
    await vault.changeSecret(password);lock();toast('主密码已更新，请重新解锁')
  }}/>
  if ((mode==='add'||mode==='edit') && site && (mode==='add'||record)) return <AccountEditor
    vault={vault} site={site} record={mode==='edit'?record:null} back={()=>change('list')} done={done}/>
  if (mode==='remove' && record) return <Modal title="删除此账号" danger submit="确认删除" close={()=>change('list')}
    onSubmit={async()=>{await vault.remove(record.id);done()}}>
    <p>永久删除 {record.name} 的 {record.username}，不影响网站上的账号。</p>
  </Modal>
  return <Modal key="list" title="本机账号库" footer={<>{skip}<Btn kind="link" onClick={()=>change('secret')}>更改主密码</Btn>
    <Btn icon={Lock} onClick={lock}>锁定</Btn></>}>
    <div className="fc-line">
      <Select aria-label="账号所属平台" value={siteId} onChange={e=>{choose(e.target.value);select('')}}
        values={[[ '', '全部已保存账号' ],...data.entries.map(s=>[s.id,s.name+'（'+(info.counts[s.id]||0)+'）'])]}/>
      <Btn kind="primary" icon={Plus} disabled={!site?.url} onClick={()=>{select('');change('add')}}>添加账号</Btn>
    </div>
    {site && <Hint key={site.id} site={site}/>}
    {!rows.length && <p>{site?'此平台尚未保存账号，点击“添加账号”自行填写。':'选择上方平台后可添加账号。'}</p>}
    {rows.map(e=>{
      const current=byId(data.entries,e.site)
      const same=current && siteOrigin(current)===e.origin
      return <div key={e.id} className="fc-account">
        <div className="fc-line">
          <div className="fc-main"><strong>{e.label || e.name}</strong>
            <small>{e.username} · {e.origin}</small></div>
          <div className="fc-actions">
            {same && <Btn kind="soft" onClick={()=>select(selected===e.id?'':e.id)}>{selected===e.id?'收起':'使用账号'}</Btn>}
            {same && <IconBtn icon={Edit3} label={'编辑账号 '+e.username} onClick={()=>{choose(e.site);select(e.id);change('edit')}}/>}
            <IconBtn icon={Trash2} label={'删除账号 '+e.username} onClick={()=>{select(e.id);change('remove')}}/>
          </div>
        </div>
        {!same && <small>原平台已删除或域名已变化。请恢复原地址后再使用。</small>}
        {same && selected===e.id && <AccountUse vault={vault} entry={e}/>}
      </div>
    })}
    {site && !item.options && !item.session && site.url && <Btn icon={Globe} onClick={()=>launch({sites:[site]},true)}>打开平台并锁定</Btn>}
  </Modal>
}

// Nothing sensitive is mounted in the composer. The shortcut is scoped to a
// session opened here. The native dialog lives outside of the editor tree.
export function AccountShortcut({ids}) {
  const [sites,setSites]=useState(null)
  const [message,toast]=useState('')
  const [available,setAvailable]=useState(()=>eligible(ids))
  useEffect(()=>{
    function sync(event){if(event.key===VAULT) setAvailable(eligible(ids))}
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[ids])
  if (!available && !sites) return null
  function open(){
    try {
      const catalog=JSON.parse(localStorage.getItem(KEY))
      const counts=vaultInfo(localStorage).counts
      const current=catalog.entries.filter(e=>ids.includes(e.id) && counts[e.id]>0)
      if(!current.length) return setAvailable(false)
      toast('');setSites(current)
    } catch { setAvailable(false) }
  }
  function hide(){setSites(null);setAvailable(eligible(ids))}
  return <>
    <button type="button" className="fc-session-key" title="打开本机账号库" aria-label="打开本机账号库"
      onMouseDown={e=>e.stopPropagation()} onClick={open}><KeyRound size={16} strokeWidth={1.5}/></button>
    {sites && createPortal(<div className="fc fc-session-modal" lang="zh-CN"
      onKeyDown={e=>e.stopPropagation()} onMouseDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
      <Desk.Provider value={{data:{entries:sites},hide,toast,message}}>
        <Tooltip.Provider><Accounts item={{session:true,site:sites[0]}}/></Tooltip.Provider>
      </Desk.Provider>
    </div>,document.body)}
  </>
}
function eligible(ids) {
  if(!ids?.length) return false
  try {
    const info=vaultInfo(localStorage)
    return ids.some(id=>info.counts[id]>0)
  } catch { return false }
}
