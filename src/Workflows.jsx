import { useState } from 'react'
import { KeyRound, BookOpen, Check, ChevronRight, CloudDownload, Download, Edit3, FileCode2, Globe,
  CircleHelp, Ellipsis, ListChecks, Play, Plus, RefreshCw, PanelsTopLeft, Star, Trash2, Upload, X } from 'lucide-react'
import { safeUrl, stepsFrom } from '../shared/sites.js'
import { vaultInfo } from './vault.js'
import { instruction } from './bridge.jsx'
import { CATEGORIES, PLATFORMS, QUERIES } from '../shared/platforms.js'
import { exportCatalog, importCatalog, matchingSite, merge, platformIds, uid } from './store.js'
import { ActionMenu, Badge, Btn, Empty, External, Field, Filters, Head, IconBtn, Mark, Modal, SearchBox,
  Select, byId, domain, matches, timeLabel, useDesk } from './ui.jsx'

function rowControls(item, site, { data, show, save, toast }) {
  const kind = site ? 'site' : 'app'
  const key = site ? 'entries' : 'apps'
  function remove() {
    if (site && data.apps.some(a => platformIds(a).includes(item.id))) return toast('请先在自动化中改绑或删除相关流程')
    show('confirm', {
      title: '删除' + (site ? '平台' : '流程'), info: '确定删除「' + item.name + '」？' + (site?'请先到账号库处理关联账号。删除平台会保留加密记录，之后仍可在账号库删除。':''), submit: '删除', danger: true,
      action: () => save({ ...data, [key]: data[key].filter(x => x.id !== item.id) }, '已删除'),
    })
  }
  const title=site ? '平台' : '流程'
  return <ActionMenu label={title+'操作'} trigger={<Btn kind="icon" aria-label={'更多操作，'+item.name} icon={Ellipsis} size={19}/>}
    items={[
      {title:'编辑'+title, icon:Edit3, run:()=>show(kind,item)},
      {title:'删除'+title, icon:Trash2, run:remove, danger:true},
    ]}/>
}

export function Platforms() {
  const desk = useDesk()
  const { data, save, show, openSite, filter, setFilter, query, setQuery } = desk
  let counts={}
  try { counts=vaultInfo(localStorage).counts } catch { /* Browser storage disabled */ }
  const items = data.entries.filter(s => (filter === 'all' || (filter === 'fav' ? s.favorite : s.category === filter))
    && matches(query, s.name, s.category, s.note, s.url))
  function favorite(s) {
    const row = { ...s, favorite: !s.favorite }
    const entries = s.favorite ? data.entries.map(p => p.id === s.id ? row : p) : [row, ...data.entries.filter(p => p.id !== s.id)]
    save({ ...data, entries }, s.favorite ? '已取消收藏' : '已添加到首页常用平台')
  }
  return <>
    <Head title="平台中心" info="可为同一平台保存多个账号。首次使用由你填写，登录时自行选择。">
      <Btn icon={PanelsTopLeft} onClick={() => show('task')}>跨平台联查</Btn>
      <Btn kind="primary" icon={Plus} onClick={() => show('site')}>添加平台</Btn>
    </Head>
    <div className="fc-toolbar">
      <Select aria-label="平台分类" values={[[ 'all', '全部分类' ], ['fav','已收藏'], ...new Set([...CATEGORIES, ...data.entries.map(e => e.category)])]}
        value={filter} onChange={e => setFilter(e.target.value)}/>
      <SearchBox value={query} onChange={setQuery} placeholder="搜索平台、域名、备注"/>
      <span className="fc-muted">{items.length} 个平台</span>
      <div className="fc-actions">
        <Btn kind="link" icon={KeyRound} onClick={()=>show('accounts')}>账号库</Btn>
        <Btn kind="link" icon={CircleHelp} onClick={()=>show('access')}>访问帮助</Btn>
        <Btn kind="link" onClick={() => show('backup')}>导入与导出</Btn>
      </div>
    </div>
    <div className="fc-list">
      {items.map(s => <div key={s.id} className="fc-row">
        <IconBtn icon={Star} label={(s.favorite ? '取消收藏' : '收藏') + s.name}
          className={s.favorite ? 'fc-star' : ''} onClick={() => favorite(s)}/>
        <Mark site={s}/><div className="fc-main"><strong>{s.name}</strong><small>{domain(s.url)}　{s.category}</small></div>
        <div className="fc-secondary"><span>{s.note || '—'}</span>
          {s.lastOpenedAt > 0 && <small>上次打开 {timeLabel(s.lastOpenedAt)}</small>}</div>
        <div className="fc-actions">
          {s.url ? <Btn kind="soft" icon={Globe} onClick={() => openSite(s)}>打开</Btn> :
            <Btn kind="soft" icon={Edit3} onClick={()=>show('site',s)}>补全网址</Btn>}
          {s.url && <Btn kind="link" aria-label={'管理账号，'+s.name} onClick={()=>show('accounts',{site:s})}>账号{counts[s.id]>0?' '+counts[s.id]:''}</Btn>}
          {s.url && <Btn kind="link" onClick={() => show('task', { site: s })}>交给助手</Btn>}
          <External site={s}/>{rowControls(s, true, desk)}
        </div>
      </div>)}
      {!items.length && <Empty><Btn onClick={() => show('site')}>添加平台</Btn></Empty>}
    </div>
  </>
}

export function AccessHelp() {
  const {data,openSite}=useDesk()
  const tax = data.entries.find(s=>s.siteId==='chinatax' && s.url===PLATFORMS.find(p=>p.siteId==='chinatax').url)
  return <Modal title="访问帮助">
    <div className="fc-access-help">
      <strong>侧栏显示空白或提示访问受限</strong>
      <p>点平台行的右上箭头，在外部浏览器打开。核对域名后，在原网站完成登录、扫码或验证码。遇到证书警告请停止访问。</p>
      <strong>办个人税还是企业税</strong>
      <p>自然人电子税务局用于个税等业务。企业申报请从国家税务总局官网选择所属地区的电子税务局。网址失效时，用平台行的「更多操作」编辑入口。</p>
      {tax && <Btn kind="soft" icon={Globe} onClick={()=>openSite(tax)}>打开国家税务总局官网</Btn>}
      <strong>企业网银要求证书或专用客户端</strong>
      <p>部分银行入口会先进入公司业务页，请选择企业网银，按银行要求使用证书或官方客户端。不要把网银密码或验证码填入助手对话。</p>
    </div>
  </Modal>
}

export function Apps() {
  const desk = useDesk()
  const { data, show, query, setQuery, filter, setFilter } = desk
  const names = app => platformIds(app).map(id => byId(data.entries,id)?.name || '待绑定').join('、')
  const items = data.apps.filter(a => (filter === 'all' || (filter === 'multi' ? a.extraEntryIds.length : filter === 'used' ? a.lastRunAt : a.skill))
    && matches(query, a.name, a.note, names(a), ...a.steps))
  return <>
    <Head title="自动化流程" info="查看步骤后运行，也可以先填入新会话，核对后再发送。">
      <Btn icon={CloudDownload} onClick={() => show('backup')}>恢复与备份</Btn>
      <Btn kind="primary" icon={Plus} onClick={() => show('app')}>新建流程</Btn>
    </Head>
    <div className="fc-toolbar">
      <Filters options={{ all:'全部流程', multi:'跨平台', skill:'技能流程', used:'已发起' }} value={filter} set={setFilter}/>
      <SearchBox value={query} onChange={setQuery} placeholder="搜索流程、步骤、平台"/>
    </div>
    <div className="fc-list">
      {items.map(a => <div key={a.id} className="fc-row">
        <Mark site={byId(data.entries, a.entryId)}/>
        <div className="fc-main"><button className="fc-title-btn" onClick={()=>show('run',a)}>{a.name}</button>
          <small title={names(a)}>{names(a)}　{a.note}</small></div>
        <Badge tone={a.readOnly ? 'ok' : 'action'}>{a.readOnly ? '只读查询' : '协助操作'}</Badge>
        {a.lastRunAt>0 && <span className="fc-muted fc-optional">上次 {timeLabel(a.lastRunAt)}</span>}
        <div className="fc-actions">
          <Btn className="fc-view-steps" kind="link" icon={ListChecks} onClick={() => show('run', a)}>{a.steps.length} 步</Btn>
          <Btn kind="soft" icon={Play} onClick={() => show('run', a)}>运行</Btn>
          <Btn kind="link" onClick={() => desk.run(a, false)}>填入对话</Btn>{rowControls(a, false, desk)}
        </div>
      </div>)}
      {!items.length && <Empty><Btn onClick={() => show('app')}>新建流程</Btn></Empty>}
    </div>
  </>
}

export function Skills() {
  const { show, data, save, skills, sync, skillError } = useDesk()
  return <>
    <Head title="技能库" info="DSH 自动发现插件 skills 目录中的技能。只添加来源可信的文件。">
      <Btn icon={RefreshCw} onClick={() => sync(true)}>刷新技能</Btn>
      <Btn kind="primary" icon={BookOpen} onClick={() => show('how')}>添加说明</Btn>
    </Head>
    {skillError && <p className="fc-warning">{skillError}</p>}
    <div className="fc-list">
      {skills.map(s => <article key={s.name} className="fc-skill">
        <div className="fc-line"><div className="fc-actions"><Mark icon={FileCode2} tone="books"/>
          <h2>{s.name}</h2><Badge tone="ok">{s.bundled ? '已加载' : '已有同名技能优先'}</Badge></div>
          <Btn kind="soft" icon={PanelsTopLeft} onClick={() => show('task',{ skill:s.name, site:matchingSite(data.entries,s.site) })}>使用技能</Btn>
        </div>
        <p>{s.whenToUse || s.description}</p>
        {s.issue && <p className="fc-warning">{s.issue}</p>}
        {s.apps?.length > 0 && <><div className="fc-line"><strong>配套流程 · {s.apps.length}</strong>
          <Btn kind="link" icon={CloudDownload} onClick={() => save(merge(data,{ skills:[s], restore:true }), '已补齐缺少的流程')}>重新导入流程</Btn>
        </div><div className="fc-skill-links">{s.apps.map(app => {
          const item = data.apps.find(a => a.name === app.name)
          return item && <button key={app.name} onClick={() => show('run',item)}>{app.name}<ChevronRight size={14}/></button>
        })}</div></>}
      </article>)}
      {!skills.length && <Empty title="未发现已加载的技能" info="检查技能目录和 SKILL.md 的文件头，稍后刷新。" icon={FileCode2}/>}
    </div>
  </>
}

function PlatformChoices({ entries, ids, setIds, max = 6, label = '选择平台' }) {
  const [query, setQuery] = useState('')
  const choices = entries.filter(s => matches(query,s.name,s.url,s.category,s.note))
  const remove = id => setIds(ids.filter(x => x!==id))
  return <>
    <div className="fc-line"><strong>{label}（{ids.length}/{max}）</strong>
      <SearchBox placeholder="查找平台" value={query} onChange={setQuery}/></div>
    {ids.length>0 && <div className="fc-selected" aria-label="已选平台" role="group">
      {ids.map(id => {
        const name = byId(entries,id)?.name || '已移除的平台'
        return <button key={id} type="button" aria-label={'移除'+name} onClick={()=>remove(id)}>{name}<X size={13}/></button>
      })}
      {ids.length>=max && <small>已达上限，移除后可更换</small>}
    </div>}
    <div className="fc-choices">
      {choices.map(s =>
        <button type="button" key={s.id} aria-pressed={ids.includes(s.id)} title={s.url}
          disabled={(!s.url || ids.length >= max) && !ids.includes(s.id)}
          onClick={() => ids.includes(s.id) ? remove(s.id) : setIds([...ids,s.id])}>
          {ids.includes(s.id) ? <Check size={15}/> : <Globe size={15}/>} {s.name}
        </button>)}
      {!choices.length && <small>没有匹配的平台</small>}
    </div>
  </>
}

export function CatalogEditor({ site, item, back, proceed }) {
  const { data, hide, save, skills, toast } = useDesk()
  const [draft, update] = useState({ category:'其他', entryId:data.entries[0]?.id || '', extraEntryIds:[], readOnly:true, ...item,
    steps: (item.steps || []).join('\n') })
  const bind = key => ({ value: draft[key] || '', onChange: e => update({ ...draft, [key]: e.target.value }) })
  function submit(mode) {
    const name = draft.name?.trim()
    const key = site ? 'entries' : 'apps'
    if (!name) throw new Error('请填写名称')
    if (data[key].some(x => x.id !== draft.id && x.name === name)) throw new Error('已有同名记录')
    const row = { ...draft, id: draft.id || uid(), name }
    if (site) {
      row.url = safeUrl(draft.url)
      if (!row.url) throw new Error('请使用不含账号、密码、令牌或验证码的 HTTP(S) 网址')
    } else {
      if (!row.entryId || platformIds(row).some(id => !byId(data.entries,id))) throw new Error('请先添加或选择平台')
      if (draft.steps.split('\n').filter(s => s.trim()).length > 40) throw new Error('最多支持 40 个步骤')
      row.steps = stepsFrom(draft.steps.split('\n'))
      if (!row.steps.length) throw new Error('请填写有效的流程步骤')
    }
    const list = draft.id ? data[key].map(x => x.id === row.id ? row : x) : [row, ...data[key]]
    if (save({ ...data, [key]: list })) {
      if (mode==='continue' && proceed) proceed(row)
      else hide()
      toast('已保存' + name)
    }
  }
  return <Modal title={(item.id ? '编辑' : '添加') + (site ? '平台' : '流程')} onSubmit={submit}
    close={back} cancelLabel={back ? '返回任务' : '取消'}
    footer={proceed && <Btn type="submit" value="continue">保存并继续本次任务</Btn>}>
    {back && <p className="fc-step-note">客户和所属期字段仅供本次使用，不写入通用流程。请检查名称、步骤和备注中是否有私人信息。保存后不会自动运行。</p>}
    <div className="fc-form">
      <Field label={site ? '平台名称' : '流程名称'} wide><input required maxLength="80" {...bind('name')}/></Field>
      {site ? <>
        <Field label="入口网址" wide><input required placeholder="https://" {...bind('url')}/></Field>
        <Field label="分类"><Select values={CATEGORIES} {...bind('category')}/></Field>
        <label className="fc-check"><input type="checkbox" checked={!!draft.favorite} onChange={e => update({ ...draft, favorite:e.target.checked })}/>收藏到常用平台</label>
      </> : <>
        <Field label="绑定平台"><Select required values={data.entries.map(s => [s.id, s.name])} value={draft.entryId}
          onChange={e => update({ ...draft, entryId:e.target.value, extraEntryIds:draft.extraEntryIds.filter(id => id !== e.target.value) })}/></Field>
        <Field label="使用技能"><Select values={[[ '', '自动匹配' ], ...new Set([...skills.map(s => s.name), draft.skill].filter(Boolean))]} {...bind('skill')}/></Field>
        <details className="fc-wide" open={item.extraEntryIds?.length > 0 || undefined}>
          <summary>联查其他平台（已选 {draft.extraEntryIds.length} 个）</summary>
          <PlatformChoices entries={data.entries.filter(s => s.id!==draft.entryId)} ids={draft.extraEntryIds} max={5}
            setIds={ids => update({ ...draft,extraEntryIds:ids })} label="更多平台"/>
        </details>
        <label className="fc-check fc-wide"><input type="checkbox" checked={draft.readOnly}
          onChange={e => update({ ...draft, readOnly:e.target.checked })}/>要求助手只读查询，不提交或修改数据</label>
        <Field label="执行步骤" hint="每行一步，最多 40 步。" wide>
          <textarea rows={7} required placeholder="核对企业和所属期&#10;查询凭证与回单&#10;输出差异清单" {...bind('steps')}/>
        </Field>
      </>}
      <Field label="备注" hint="请勿填写账号、密码、验证码或私密链接。" wide><input maxLength="200" {...bind('note')}/></Field>
    </div>
  </Modal>
}

export function RunDialog({ item }) {
  const { data, run } = useDesk()
  const sites = platformIds(item).map(id => byId(data.entries,id))
  const [subject,setSubject] = useState(item.subject || '')
  const [period,setPeriod] = useState(item.period || '')
  return <Modal title={item.name} submit="运行流程" onSubmit={mode => run(item,mode !== 'draft',subject,period)}
    footer={<Btn type="submit" value="draft">填入对话</Btn>}>
    <div className="fc-actions"><Badge>{item.readOnly ? '只读查询' : '协助操作'}</Badge>{item.skill}</div>
    {sites.map((s,i) => <p key={i}>{s?.name || '待绑定'} · {domain(s?.url)}</p>)}
    <ol className="fc-steps">{item.steps.map((s,i) => <li key={i}>{s}</li>)}</ol>
    <div className="fc-form">
      <Field label="客户或账套（可选）"><input value={subject} onChange={e => setSubject(e.target.value)}/></Field>
      <Field label="所属期（可选）"><input type="month" value={period} onChange={e => setPeriod(e.target.value)}/></Field>
    </div>
    <small>将新建 DSH 会话并在侧栏打开 {sites.length} 个网站。「填入对话」只留草稿，不会发送。「运行流程」会发送给助手。
      {item.readOnly ? '只读取和整理资料。' : '提交和扣款前需核对确认。'}</small>
  </Modal>
}

export function TaskDialog({ item }) {
  const { data, launch, save, show } = useDesk()
  const initial = item.query || []
  const [preset,setPreset] = useState(item.query)
  const sitesFor = (group,entries=data.entries) => group.map(id => entries.find(s => s.siteId === id && s.url)?.id).filter(Boolean)
  const missing = PLATFORMS.filter(p => preset?.[1].includes(p.siteId) && !data.entries.some(s => s.siteId===p.siteId && s.url))
  function restoreSites() {
    const entries = data.entries.concat(missing.map(s=>({ ...s,id:uid(),favorite:false })))
    if (save({ ...data,entries })) setIds(sitesFor(preset[1],entries))
  }
  const [ids, setIds] = useState(item.site ? [item.site.id] : sitesFor(initial[1] || []))
  const [task, setTask] = useState(item.task || initial[2] || '')
  const [suggestion, suggest] = useState(item.task && item.query || null)
  const [readOnly, setMode] = useState(true)
  const [subject, setSubject] = useState(item.subject || '')
  const [period, setPeriod] = useState(item.period || '')
  const [saving, setSaving] = useState(null)
  if (saving) return <CatalogEditor item={saving} back={()=>setSaving(null)}
    proceed={row=>show('run',{ ...row,subject,period })}/>
  const sites = ids.map(id => byId(data.entries,id)).filter(Boolean)
  // 预览和派发共用当前表单生成的同一段文本，预览本身不创建会话。
  const prompt = instruction({ sites, task, subject, period, skill: item.skill, readOnly })
  function dispatch(mode) {
    if (sites.length !== ids.length) throw new Error('平台列表有更新，请重新打开任务')
    if (!sites.length && (!item.skill || mode === 'save')) throw new Error('请至少选择一个平台')
    if (!task.trim()) throw new Error('请填写任务')
    if (mode === 'save') {
      setSaving({ entryId:ids[0], extraEntryIds:ids.slice(1), skill:item.skill || '', readOnly,
        name:QUERIES.find(q => q[2] === task)?.[0] || '', steps:task.split('\n') })
      return
    }
    return launch({ sites, prompt, send:mode !== 'draft' })
  }
  return <Modal title={item.skill ? '使用技能 ' + item.skill : '跨平台任务'} wide onSubmit={dispatch} submit="发送给助手"
    footer={<><Btn type="submit" value="draft">填入对话</Btn><Btn type="submit" value="save">保存为流程</Btn></>}>
    <div className="fc-line">
      <Filters options={{ read:'只读查询', operate:'协助操作' }} value={readOnly?'read':'operate'} set={v => setMode(v==='read')}/>
      <span className="fc-muted">将新建 DSH 会话{ids.length>0 && '，在侧栏打开 '+ids.length+' 个网站'}</span>
    </div>
    {!item.skill && <div className="fc-actions">{QUERIES.map(q => <Btn key={q[0]} onClick={() => {
      if (task.trim() && !QUERIES.some(row => row[2] === task)) suggest(q)
      else { setTask(q[2]); suggest(null) }
      setPreset(q)
      setIds(sitesFor(q[1]))
      setMode(true)
    }}>{q[0]}</Btn>)}</div>}
    {suggestion && <div role="status" className="fc-step-note fc-line">
      <span>已选择「{suggestion[0]}」的平台，保留了你写的任务。</span>
      <Btn onClick={()=>{ setTask(suggestion[2]); suggest(null) }}>使用模板内容</Btn>
    </div>}
    {missing.length>0 && <div role="status" className="fc-warning fc-line">
      <span>模板缺少可用的{missing.map(s=>s.name).join('、')}。请恢复或手动选择其他平台。</span>
      {!missing.some(p=>data.entries.some(s=>p.siteId===s.siteId)) && <Btn onClick={restoreSites}>恢复缺少的平台</Btn>}
    </div>}
    <Field label="任务内容"><textarea value={task} onChange={e => setTask(e.target.value)} required rows="3"
      placeholder="输入要核对的事项和需要的结果格式，请勿填写登录凭据。"/></Field>
    <PlatformChoices entries={data.entries} ids={ids} setIds={next=>{ setIds(next); setPreset(null); suggest(null) }}/>
    <div className="fc-form">
      <Field label="客户或业务主体（可选）"><input value={subject} onChange={e => setSubject(e.target.value)}/></Field>
      <Field label="所属期（可选）"><input type="month" value={period} onChange={e => setPeriod(e.target.value)}/></Field>
    </div>
    <details className="fc-task-preview">
      <summary>预览给助手的指令</summary>
      {!task.trim() ? <p>先填写任务内容。</p>
        : !sites.length && !item.skill ? <p>请选择要查询的平台。</p>
        : sites.length !== ids.length ? <p>平台列表有更新，请重新打开任务。</p>
        : <pre className="fc-preview">{prompt}</pre>}
    </details>
    <small>{readOnly ? '要求助手只读查询。' : '要求助手在提交、支付或对外发送前先向你确认。'}「填入对话」只留草稿，「发送给助手」会立即交给当前 DSH 模型。操作网页需启用浏览器工具。</small>
  </Modal>
}

export function Backup() {
  const { save, data, hide, skills, show } = useDesk()
  const [error, setError] = useState('')
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([exportCatalog(data)], { type:'application/json' }))
    link.download = 'finance-console.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  async function upload(file) {
    if (!file) return
    try {
      if (file.size > 2e6) throw new Error('文件过大，请选择 2 MB 以内的 JSON 文件')
      const next = importCatalog(data, JSON.parse(await file.text()))
      show('confirm', { title:'确认合并', info:'将新增 ' + (next.entries.length-data.entries.length)
        + ' 个平台和 ' + (next.apps.length-data.apps.length) + ' 个流程。导入后不会自动运行，请先核对网址和步骤。',
        action:() => save(next, '导入完成') })
    } catch (e) { setError(e instanceof SyntaxError ? '请使用从工作台导出的 JSON 文件' : e.message) }
  }
  return <Modal title="平台与流程备份">
    <p>仅包含平台、备注和流程步骤，不含账号库。请检查文本里是否有敏感信息。客户资料、收件人和提醒计划保留在 DSH 本机。</p>
    <div className="fc-actions"><Btn icon={Download} onClick={download}>导出 JSON</Btn>
      <label className="fc-btn fc-upload"><Upload size={16}/>导入并合并<input type="file" accept=".json,application/json"
        onChange={e => { upload(e.target.files[0]); e.target.value='' }}/></label></div>
    {error && <p role="alert" className="fc-negative">{error}</p>}
    <hr/><p>补齐删除的预置平台和流程，保留同名记录与自建内容。</p>
    <Btn icon={RefreshCw} onClick={() => {
      if (save(merge(data, { templates:true, skills, restore:true }), '已恢复预置内容')) hide()
    }}>恢复预置内容</Btn>
  </Modal>
}
