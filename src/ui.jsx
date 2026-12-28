import { createContext, useContext, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, BookOpen, Building2, CalendarDays, ChevronRight, CircleX, FileCheck2,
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

export function Btn({ icon: Icon, children, className = '', kind = '', size = 16, ...props }) {
  return <button type="button" className={'fc-btn ' + (kind && 'fc-' + kind) + ' ' + className} {...props}>
    {Icon && <Icon size={size} aria-hidden="true"/>}{children}
  </button>
}
export function IconBtn({ label, ...props }) {
  return <Btn kind="icon" aria-label={label} title={label} {...props}/>
}

const icons = { books: BookOpen, tax: Landmark, invoice: ReceiptText, company: Building2,
  people: ShieldCheck, law: Scale, bank: LibraryBig, other: Globe }
export function Mark({ site, icon: Icon, tone = 'other' }) {
  const type = PLATFORMS.find(p => p.siteId === site?.siteId)?.icon || tone
  const Graphic = Icon || icons[type] || FileCheck2
  return <span className={'fc-mark fc-' + type}><Graphic size={21} strokeWidth={1.85}/></span>
}
export function Badge({ children, tone = '' }) {
  return <span className={'fc-badge ' + (tone && 'fc-' + tone)}>{children}</span>
}
export function Field({ label, hint, wide, children }) {
  return <label className={'fc-field' + (wide ? ' fc-wide' : '')}>{label && <span>{label}</span>}{children}
    {hint && <small>{hint}</small>}</label>
}
export function Select({ values, ...props }) {
  const choices = Array.isArray(values) ? values : Object.entries(values)
  return <select {...props}>{choices.map(row => {
    const [value, title] = Array.isArray(row) ? row : [row, row]
    return <option key={value} value={value}>{title}</option>
  })}</select>
}

export function Filters({ options, value, set }) {
  return <div className="fc-filters">{Object.entries(options).map(([id, title]) =>
    <Btn key={id} aria-pressed={value === id} onClick={() => set(id)}>{title}</Btn>)}</div>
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

export function External({ site }) {
  return site.url ? <a href={site.url} target="_blank" rel="noopener noreferrer" className="fc-btn fc-icon"
    title="在外部打开" aria-label={'在外部打开' + site.name}><ArrowUpRight size={17}/></a> : null
}

export function Modal({ title, children, onSubmit, submit = '保存', footer, danger = false, wide = false, close }) {
  const { hide, message } = useDesk()
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = close || hide
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  async function submitForm(event) {
    event.preventDefault()
    if (busy || !onSubmit) return
    setBusy(true)
    setError('')
    try { await onSubmit(event.nativeEvent.submitter?.value) }
    catch (err) { setError(err.message || '操作失败，请重试') }
    finally { setBusy(false) }
  }
  return <dialog ref={ref} className={'fc-modal' + (wide ? ' fc-large' : '')} aria-label={title}
    onCancel={e => { e.preventDefault(); if (!busy) cancel() }}
    onClick={e => { if (e.target === ref.current && !busy && !onSubmit) cancel() }}>
    <form onSubmit={submitForm} autoComplete="off">
      <div className="fc-modal-head fc-line"><h2>{title}</h2>
        <IconBtn label="关闭" icon={X} onClick={cancel} disabled={busy}/></div>
      <div className="fc-modal-content">{children}</div>
      {error && <div className="fc-error" role="alert"><CircleX size={16}/>{error}</div>}
      {!error && message && <div className="fc-modal-status" role="status">{message}</div>}
      {(footer || onSubmit) && <div className="fc-footer">
        {footer}
        {onSubmit && <><Btn onClick={cancel} disabled={busy}>取消</Btn>
          <Btn type="submit" kind={danger ? 'danger' : 'primary'} disabled={busy} icon={busy ? LoaderCircle : null}>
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
  return <Field label={label}><div className="fc-date"><CalendarDays size={15}/><input type="date" {...props}/></div></Field>
}
