import { useState } from 'react'
import { ArrowRight, CalendarCheck2, Check, ChevronLeft, ChevronRight, CircleHelp, Clock3, ListFilter, Plus, Sparkles, X } from 'lucide-react'
import { addDays, clock, daysUntil, isDue, nextDay } from '../shared/followup.js'
import { QUERIES } from '../shared/platforms.js'
import { Btn, Empty, IconBtn, Mark, Section, byId, dueLabel, useDesk } from './ui.jsx'
import { Signal } from './Signal.jsx'

function Summary() {
  const { desk, online, show, go } = useDesk()
  const { today, plans, customers, settings } = desk
  const open = plans.filter(plan => plan.status === 'active')
  const metrics = [
    ['今日待提醒', open.filter(p => isDue(p, today)).length, 'today'],
    ['已逾期', open.filter(p => p.due < today).length, 'late'],
    ['30 天内续约', open.filter(p => p.type === 'renewal' && p.due >= today && daysUntil(p.due, today) <= 30).length, 'renewal'],
    ['服务客户', customers.length, 'customers'],
  ]
  const date = new Date(today)
  const status = !online ? '巡检未连接' : desk.running ? '正在巡检' : settings.enabled ? '每日 ' + settings.time + ' 巡检' : '自动巡检已暂停'
  return <div className="fc-summary">
    <Signal/>
    <div className="fc-summary-top">
      <h1>今日概览</h1><time>{date.getUTCMonth()+1} 月 {date.getUTCDate()} 日　周{'日一二三四五六'[date.getUTCDay()]}</time>
      <button type="button" className="fc-live" onClick={() => show('settings')} title="巡检设置">
        <i className={online && settings.enabled ? '' : 'fc-off'}/>{status}<ChevronRight size={13}/>
      </button>
    </div>
    <div className="fc-metrics">
      {metrics.map(([label, count, key]) => <button key={key} onClick={() => key === 'customers' ? go(key) : go('plans', key)}>
        <span>{label}</span><b>{online ? count : '–'}</b>
      </button>)}
    </div>
  </div>
}

function Calendar() {
  const { desk: { today, plans, customers }, show, go, online } = useDesk()
  const [selected, select] = useState(today)
  const start = addDays(selected, -((new Date(selected).getUTCDay()+6)%7))
  const jobs = plans.filter(p => p.status === 'active').map(p => ({ ...p, next: nextDay(p) < today ? today : nextDay(p) }))
  const items = jobs.filter(p => p.next === selected || p.due === selected).sort((a,b) => a.due.localeCompare(b.due))
  return <Section title="跟进日历" className="fc-calendar" tools={<>
    {selected !== today && <Btn kind="link" onClick={() => select(today)}>今天</Btn>}
    <IconBtn label="上一周" icon={ChevronLeft} onClick={() => select(addDays(selected, -7))}/>
    <span>{Number(selected.slice(5,7))} 月</span>
    <IconBtn label="下一周" icon={ChevronRight} onClick={() => select(addDays(selected, 7))}/>
  </>}>
    <div className="fc-week">
      {Array.from('一二三四五六日', (weekday, i) => {
        const day = addDays(start, i)
        const marked = jobs.some(p => p.next === day || p.due === day)
        return <button key={day} title={day} aria-label={day} aria-pressed={selected === day}
          className={day === today ? 'fc-today' : ''} onClick={() => select(day)}>
          <span>{weekday}</span><b>{Number(day.slice(8))}</b>{marked && <i/>}
        </button>
      })}
    </div>
    {!online ? <Empty title="等待巡检服务连接" icon={Clock3}/> : items.length ?
      <div className="fc-daylist">{items.slice(0,4).map(p => <button key={p.id} onClick={() => show('planDetail', p)}>
        <div className="fc-cut"><strong>{p.title}</strong><small>{byId(customers, p.customerId)?.name}</small></div>
        <span className={p.due < today ? 'fc-negative' : ''}>{dueLabel(p.due,today)}</span>
      </button>)}</div>
      : <Empty icon={CalendarCheck2} title={(selected === today ? '今天' : '当天') + '没有待跟进事项'}
        info={customers.length ? '可添加续约、收票或回款提醒' : '添加客户，安排续约或资料催收'}/>}
    <div className="fc-calendar-bottom fc-line">
      <Btn kind="link" icon={Plus} onClick={() => show(customers.length ? 'plan' : 'customer', { due: selected })}>新建跟进</Btn>
      <Btn kind="link" onClick={() => go('plans')}>全部计划<ChevronRight size={14}/></Btn>
    </div>
  </Section>
}

export function Home() {
  const { data, show, go, save, openSite, desk, online } = useDesk()
  const pinned = data.entries.filter(e => e.favorite).slice(0, 6)
  const recent = [...data.apps].sort((a,b) => b.lastRunAt - a.lastRunAt).slice(0, 3)
  const failures = desk.history.filter(h => h.day === desk.today && ['unknown','failed'].includes(h.status))
  return <>
    <Summary/>
    {!data.guided && <div className="fc-onboard">
      <CircleHelp size={19}/><strong>新手指引</strong><span>从打开平台到设置自动催单，三步开始使用。</span>
      <Btn kind="link" onClick={() => show('guide')}>查看指引<ArrowRight size={15}/></Btn>
      <IconBtn label="收起新手指引" icon={X} onClick={() => save({ ...data, guided: true })}/>
    </div>}
    {!!failures.length && online && <button className="fc-warning fc-line" onClick={() => go('plans','history')}>
      今日有 {failures.length} 条通知未发送或需要核对，查看记录<ChevronRight size={16}/></button>}
    <div className="fc-home-grid">
      <div className="fc-stack">
        <Section title="常用平台" more="全部平台" onMore={() => go('platforms')}>
          <div className="fc-quick">
            {pinned.map(s => <button key={s.id} onClick={() => openSite(s)} title={'在侧栏打开 ' + s.name}>
              <Mark site={s}/><div className="fc-cut"><strong>{s.name}</strong><small>{s.note || s.category}</small></div>
            </button>)}
          </div>
          {!pinned.length && <Empty title="还没有收藏平台" icon={ListFilter}>
            <Btn onClick={() => go('platforms')}>前往平台中心收藏</Btn>
          </Empty>}
        </Section>
        <Section title={<><Sparkles size={18}/>跨平台联查</>} className="fc-query">
          <button className="fc-task-start" onClick={() => show('task')}>
            <span>让助手跨平台查资料、比对差异或办理业务…</span><ArrowRight size={18}/>
          </button>
          <div className="fc-actions">{QUERIES.map(q =>
            <Btn key={q[0]} onClick={() => show('task', { query: q })}>{q[0]}</Btn>)}</div>
        </Section>
      </div>
      <Calendar key={desk.today || clock().day}/>
    </div>
    <Section title="快捷流程" more="全部流程" onMore={() => go('apps')}>
      <div className="fc-routines">{recent.map(a => <button key={a.id} onClick={() => show('run', a)}>
        <Mark site={byId(data.entries,a.entryId)}/><div className="fc-cut"><strong>{a.name}</strong>
          <small>{a.steps.length} 步 · {byId(data.entries,a.entryId)?.name || '待绑定平台'}
            {a.extraEntryIds.length > 0 && '等 ' + (a.extraEntryIds.length+1) + ' 个平台'}</small></div>
        <ChevronRight size={16}/>
      </button>)}</div>
      {!recent.length && <Btn icon={Plus} onClick={() => show('app')}>新建流程</Btn>}
    </Section>
  </>
}
