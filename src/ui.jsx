import { cloneElement, createContext, useContext, useLayoutEffect, useId, useRef, useState, forwardRef } from 'react'
import * as Tooltip from '@radix-ui/react-tooltip'
import * as ToggleGroup from '@radix-ui/react-toggle-group'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import * as Switch from '@radix-ui/react-switch'
import {
  ArrowUpRight, BookOpen, Building2, ChevronRight, CircleX, FileCheck2,
  Globe, Landmark, LibraryBig, LoaderCircle, ReceiptText, Scale, Search, ShieldCheck, X,
} from 'lucide-react'
import { daysUntil } from '../shared/followup.js'
import { PLATFORMS } from '../shared/platforms.js'

export const Desk = createContext(null)
export const useDesk = () => useContext(Desk)
export const matches = (query, ...values) => values.join(' ').toLowerCase().includes(query.toLowerCase().trim())
export const byId = (list, id) => list.find(item => item.id === id)
export function domain(url) { try { return new URL(url).hostname } catch { return '待补网址' } }
export function timeLabel(ts,year=false) {
  if (!ts) return '暂无记录'
  return new Date(ts + 28800000).toISOString().slice(year ? 0 : 5, 16).replace('T', ' ')
}
export function dueLabel(due, today) {
  const days = daysUntil(due, today)
  return days === 0 ? '今日到期' : days > 0 ? days + ' 天后到期' : '逾期 ' + -days + ' 天'
}

export const Btn = forwardRef(function Btn({ icon: Icon, children, className = '', kind = '', size = 16, ...props }, ref) {
  return <button type="button" ref={ref} className={'fc-btn ' + (kind && 'fc-' + kind) + ' ' + className} {...props}>
    {Icon && <Icon size={size} aria-hidden="true"/>}{children}
  </button>
})

export function IconBtn({ label, ...props }) {
  const [anchor, setAnchor] = useState(null)
  return <Tooltip.Root>
    <Tooltip.Trigger asChild><Btn ref={setAnchor} kind="icon" aria-label={label} {...props}/></Tooltip.Trigger>
    <Tooltip.Portal container={anchor?.closest('dialog, .fc')}>
      <Tooltip.Content className="fc-tip" sideOffset={7} collisionPadding={10}>
        {label}<Tooltip.Arrow/>
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
}

export function SwitchField({ label, checked, set, info }) {
  return <label className="fc-switch-field">
    <span>{label}{info && <small>{info}</small>}</span>
    <Switch.Root aria-label={label} className="fc-switch" checked={checked} onCheckedChange={set}>
      <Switch.Thumb/>
    </Switch.Root>
  </label>
}

export function ActionMenu({ trigger, label, items }) {
  const { portal } = useDesk()
  return <Dropdown.Root modal={false}>
    <Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger>
    <Dropdown.Portal container={portal.current}>
      <Dropdown.Content aria-label={label} sideOffset={7} align="end" collisionPadding={10} className="fc-menu"
        onCloseAutoFocus={e => { if (portal.current?.querySelector('dialog[open]')) e.preventDefault() }}>
        {items.map(({ title, icon:Icon, run, danger, group }) =>
          group ? <Dropdown.Label className="fc-menu-title" key={group}>{group}</Dropdown.Label> :
          <Dropdown.Item className={danger ? 'fc-negative' : ''} key={title} onSelect={()=>run()}>
            <Icon size={16} aria-hidden="true"/>{title}
          </Dropdown.Item>)}
      </Dropdown.Content>
    </Dropdown.Portal>
  </Dropdown.Root>
}

const icons = { books: BookOpen, tax: Landmark, invoice: ReceiptText, company: Building2,
  people: ShieldCheck, law: Scale, bank: LibraryBig, other: Globe }
export function Mark({ site, icon: Icon, tone = 'other' }) {
  const type = PLATFORMS.find(p => p.siteId === site?.siteId)?.icon || tone
  const Graphic = Icon || icons[type] || FileCheck2
  return <span className={'fc-mark fc-' + type}><Graphic size={18} strokeWidth={1.5} aria-hidden="true"/></span>
}
export function Badge({ children, tone = '' }) {
  return <span className={'fc-badge ' + (tone && 'fc-' + tone)}>{children}</span>
}
export function Field({ label, hint, wide, children }) {
  const id = useId()
  return <div className={'fc-field' + (wide ? ' fc-wide' : '')}>
    <label htmlFor={id}>{label}</label>
    {cloneElement(children,{ id, 'aria-describedby':hint ? id+'-hint' : undefined })}
    {hint && <small id={id+'-hint'}>{hint}</small>}
  </div>
}
export function Select({ values, ...props }) {
  const choices = Array.isArray(values) ? values : Object.entries(values)
  return <select {...props}>{choices.map(row => {
    const [value, title, disabled] = Array.isArray(row) ? row : [row, row]
    return <option key={value} value={value} disabled={disabled}>{title}</option>
  })}</select>
}

export function Filters({ options, value, set, label = '筛选' }) {
  return <ToggleGroup.Root type="single" className="fc-filters" aria-label={label} value={value}
    onValueChange={key => { if (key) set(key) }}>
    {Object.entries(options).map(([id, title]) =>
      <ToggleGroup.Item key={id} value={id}>{title}</ToggleGroup.Item>)}
  </ToggleGroup.Root>
}

export function SearchBox({ value, onChange, placeholder = '搜索', ...props }) {
  return <div className="fc-search">
    <Search size={16} aria-hidden="true"/>
    <input type="search" aria-label={placeholder} placeholder={placeholder} value={value}
      onChange={e => onChange(e.target.value)} {...props}/>
  </div>
}

export function Section({ title, children, more, onMore, tools, className = '' }) {
  return <section className={'fc-section ' + className}>
    <div className="fc-line fc-section-title"><h2>{title}</h2><div className="fc-actions">
      {tools}
      {more && <Btn kind="link" onClick={onMore}>{more}<ChevronRight size={14}/></Btn>}
    </div></div>
    {children}
  </section>
}

export function Head({ title, info, children }) {
  return <div className="fc-head fc-line"><div><h1>{title}</h1>{info && <p>{info}</p>}</div>
    <div className="fc-actions">{children}</div>
  </div>
}

export function Empty({ title = '没有匹配的记录', info, icon: Icon = Search, children }) {
  return <div className="fc-empty"><Icon size={31} strokeWidth={1.5}/><strong>{title}</strong>
    {info && <p>{info}</p>}{children}</div>
}

// Search always runs over the complete collection. Only mount a first batch
// of interactive rows, each of which may have multiple popovers and tooltips.
export function Rows({ items, children, batch=40 }) {
  const [limit,setLimit] = useState(batch)
  return <>
    {items.slice(0,limit).map(children)}
    {items.length>limit && <div className="fc-more-rows">
      <Btn kind="link" onClick={()=>setLimit(limit+batch)}>再显示 {Math.min(batch,items.length-limit)} 项</Btn>
      <small role="status">已显示 {limit} / {items.length}</small>
    </div>}
  </>
}

export function External({ site }) {
  const {accountHint}=useDesk()
  return site.url ? <a onClick={event=>{if(accountHint({sites:[site]},site.url)) event.preventDefault()}} href={site.url} target="_blank" rel="noopener noreferrer" className="fc-btn fc-icon"
    title="在外部打开" aria-label={'在外部打开' + site.name}><ArrowUpRight size={17}/></a> : null
}

export function Modal({ title, children, onSubmit, submit = '保存', footer, danger = false, wide = false,
  close, cancelLabel = '取消', consent, consentLabel, disabled = false }) {
  const { hide, message } = useDesk()
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [accepted, accept] = useState(null)
  const blocked = disabled || (consent && accepted !== consent)
  const cancel = close || hide
  useLayoutEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog.showModal()
    const first = dialog.querySelector('[cmdk-input],.fc-modal-content input:not([type=checkbox],[type=file]),.fc-modal-content textarea:not([readonly])')
    if (first && !danger) first.focus({preventScroll:true})
    return () => {
      dialog.close()
      if (opener?.isConnected && opener !== document.body) opener.focus({preventScroll:true})
    }
  }, [])
  async function submitForm(event) {
    event.preventDefault()
    if (busy || blocked || !onSubmit) return
    setBusy(true)
    setError('')
    try { await onSubmit(event.nativeEvent.submitter?.value, !!consent && accepted === consent) }
    catch (err) { setError(err.message || '操作失败，请重试') }
    finally { setBusy(false) }
  }
  return <dialog ref={ref} className={'fc-modal' + (wide ? ' fc-large' : '')} aria-label={title}
    onCancel={e => { e.preventDefault(); if (!busy) cancel() }}
    onClick={e => { if (e.target === ref.current && !busy && !onSubmit) cancel() }}>
    <form onSubmit={submitForm} onChange={() => { if (error) setError('') }} autoComplete="off" aria-busy={busy}>
      <div className="fc-modal-head fc-line"><h2>{title}</h2>
        <IconBtn label="关闭" icon={X} onClick={cancel} disabled={busy}/></div>
      <div className="fc-modal-content">{children}</div>
      {error && <div className="fc-error" role="alert"><CircleX size={16}/>{error}</div>}
      {!error && message && <div className="fc-modal-status" role="status">{message}</div>}
      {(footer || onSubmit) && <div className="fc-footer">
        {consent && <label className="fc-check fc-consent"><input type="checkbox" checked={accepted===consent}
          onChange={event => accept(event.target.checked ? consent : null)}/>
          {consentLabel || '我已核对收件人、内容和频率，确认有权发送此邮件通知。'}</label>}
        {footer}
        {onSubmit && <><Btn onClick={cancel} disabled={busy}>{cancelLabel}</Btn>
          <Btn type="submit" kind={danger ? 'danger' : 'primary'} disabled={busy || !!blocked} icon={busy ? LoaderCircle : null}>
            {busy ? '处理中…' : submit}</Btn></>}
      </div>}
    </form>
  </dialog>
}

export function Confirm({ title, info, action, submit, danger, children }) {
  const { hide } = useDesk()
  return <Modal title={title} danger={danger} submit={submit || '确认'} onSubmit={async () => { await action(); hide() }}>
    <p>{info}</p>{children}
  </Modal>
}
export function DateField({ label, ...props }) {
  return <Field label={label}><input type="date" {...props}/></Field>
}
