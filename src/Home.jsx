import { useState } from 'react'
import { ArrowRight, ArrowUpRight, CalendarCheck2, ChevronLeft, ChevronRight, Clock3, FileCheck2, GraduationCap,
  Landmark, ListFilter, Plus, Repeat2, Search, SearchCheck, Sparkles, UserPlus, X } from 'lucide-react'
import { addDays, daysUntil, isDue, scheduledNotice } from '../shared/followup.js'
import { QUERIES } from '../shared/platforms.js'
import { Btn, Empty, IconBtn, Mark, Section, byId, dueLabel, useDesk } from './ui.jsx'
import { Signal } from './Signal.jsx'

const queryIcons = [SearchCheck,Landmark,FileCheck2,Repeat2]

function QuickQuery() {
  const {show} = useDesk()
  const [text, setText] = useState('')
  return <section className="fc-query" aria-label="跨平台联查">
    <Signal/>
    <div className="fc-ask">
      <h1><Sparkles size={23} strokeWidth={2} aria-hidden="true"/>跨平台联查</h1>
      <form onSubmit={e => {e.preventDefault(); show('task',{task:text.trim()})}} autoComplete="off">
        <Search size={19} aria-hidden="true"/>
        <input aria-label="联查任务" placeholder="输入想查的资料，例如核对上月发票和账簿" value={text} onChange={e => setText(e.target.value)}/>
        <Btn type="submit" kind="primary">选择平台<ArrowRight size={16}/></Btn>
      </form>
      <div className="fc-presets">
        {QUERIES.map((query,i) => <Btn key={query[0]} icon={queryIcons[i]} size={14}
          onClick={() => show('task',{ query,task:text.trim() })}>{query[0]}</Btn>)}
      </div>
    </div>
  </section>
}

function Calendar() {
  const { desk:{today,plans,customers,settings}, show, go, online } = useDesk()
  const [selected,select]=useState(today)
  const start=addDays(selected,-((new Date(selected).getUTCDay()+6)%7))
  const jobs=plans.filter(p => p.status === 'active').map(p => ({ ...p, next:scheduledNotice(p,today,settings).day }))
  const items=jobs.filter(p => p.next === selected || p.due === selected).sort((a,b) => a.due.localeCompare(b.due))
  const metrics=[
    ['待提醒',jobs.filter(p => isDue(p,today)).length,'today','今日待提醒'],
    ['已逾期',jobs.filter(p => p.due < today).length,'late','已逾期'],
    ['近30天续约',jobs.filter(p => p.type==='renewal' && p.due>=today && daysUntil(p.due,today)<=30).length,'renewal','未来 30 天续约'],
    ['客户数',customers.length,'customers','全部客户'],
  ]
  const date = new Date(selected)
  const create=() => show('plan', { due:selected })
  return <Section title="客户跟进" className="fc-calendar" more="全部计划" onMore={() => go('plans')}
    tools={online && !customers.length && <Btn kind="link" icon={UserPlus} onClick={()=>show('customer')}>新增客户</Btn>}>
    <div className="fc-metrics">
      {metrics.map(([label,count,key,full]) =>
        <button key={key} type="button" title={full} aria-label={online ? undefined : '未连接，'+label}
          className={key==='late' && count>0 ? 'fc-negative' : ''}
          onClick={()=>key==='customers'?go(key):go('plans',key)}>
          <b>{online?count:'–'}</b><span>{label}</span>
        </button>)}
    </div>
    <div className="fc-calendar-line fc-line">
      <strong>{date.getUTCFullYear()} 年 {date.getUTCMonth()+1} 月</strong>
      <div className="fc-actions">
        <IconBtn label="上一周" icon={ChevronLeft} onClick={()=>select(addDays(selected,-7))}/>
        <Btn kind="link" onClick={()=>select(today)}>今天</Btn>
        <IconBtn label="下一周" icon={ChevronRight} onClick={()=>select(addDays(selected,7))}/>
      </div>
    </div>
    <div className="fc-week">
      {Array.from('一二三四五六日', (weekday,i) => {
        const day=addDays(start,i)
        const marked=jobs.some(p => p.next===day || p.due===day)
        return <button key={day} title={day} type="button" aria-pressed={selected===day}
          className={day===today ? 'fc-today':''} onClick={()=>select(day)}>
          <span><em className="fc-sr-only">星期</em>{weekday}</span><b>{Number(day.slice(8))}</b>
          <em className="fc-sr-only">日，{day}{marked && '，有跟进事项'}</em>{marked && <i/>}
        </button>
      })}
    </div>
    {!online ? <Empty title="等待巡检服务连接" icon={Clock3}/> : items.length ?
      <div className="fc-daylist">{items.map(p => <button key={p.id} onClick={() => show('planDetail', p)}>
        <div className="fc-cut"><strong>{p.title}</strong><small>{byId(customers,p.customerId)?.name}</small></div>
        <span className={p.due < today ? 'fc-negative' : ''}>{p.due===selected ? '当日到期' : dueLabel(p.due,today)}</span>
      </button>)}</div>
      : <Empty icon={CalendarCheck2} title={(selected===today ? '今天' : selected.slice(5).replace('-',' 月 ')+' 日')+'暂无跟进事项'}
          info={customers.length ? '可添加续约、收票或回款提醒' : '先添加客户，再安排续约或资料催收'}/>}
    <Btn kind="soft" className="fc-schedule" icon={customers.length ? Plus : UserPlus}
      onClick={create}>{customers.length ? '新建跟进' : '添加客户并跟进'}</Btn>
  </Section>
}

export function Home() {
  const { data, show, go, save, openSite, desk, online } = useDesk()
  const pinned=data.entries.filter(e=>e.favorite).slice(0,6)
  const recent=[...data.apps].sort((a,b)=>b.lastRunAt-a.lastRunAt).slice(0,3)
  const failures=desk.history.filter(h=>h.day===desk.today && ['unknown','failed'].includes(h.status))
  return <>
    {!!failures.length && online && <button className="fc-warning fc-line" onClick={() => go('plans','history')}>
      今日有 {failures.length} 条通知未发送或需要核对，查看记录<ChevronRight size={16}/></button>}
    <QuickQuery/>
    <div className="fc-home-grid">
      <div className="fc-stack">
        <Section title="常用平台" more="全部平台" onMore={()=>go('platforms')}>
          <div className="fc-quick">
            {pinned.map(s=><button key={s.id} onClick={()=>openSite(s)} title={'在侧栏打开 '+s.name}>
              <Mark site={s}/><div className="fc-cut"><strong>{s.name}</strong><small>{s.note || s.category}</small></div>
              <ArrowUpRight size={14} className="fc-hover-arrow"/>
            </button>)}
          </div>
          {!pinned.length && <Empty title="还没有收藏平台" icon={ListFilter}>
            <Btn onClick={()=>go('platforms')}>前往平台中心收藏</Btn>
          </Empty>}
        </Section>
        <Section title="快捷流程" more="全部流程" onMore={()=>go('apps')} className="fc-routine-section">
          <div className="fc-routines">{recent.map(a=><button key={a.id} onClick={()=>show('run',a)}>
            <Mark site={byId(data.entries,a.entryId)}/>
            <div className="fc-cut"><strong>{a.name}</strong>
            <small>{byId(data.entries,a.entryId)?.name || '待绑定平台'}
              {a.extraEntryIds.length>0 && '等 '+(a.extraEntryIds.length+1)+' 个平台'}</small></div>
            <span className="fc-flow-steps">{a.steps.length} 步</span><ChevronRight size={16}/>
          </button>)}</div>
          {!recent.length && <Btn icon={Plus} onClick={()=>show('app')}>新建流程</Btn>}
        </Section>
      </div>
      <div className="fc-stack">
        <Calendar key={desk.today}/>
        {!data.guided && <div className="fc-onboard">
          <GraduationCap size={22}/><div className="fc-main"><strong>新手指引</strong><small>三步熟悉财税工作台</small></div>
          <Btn kind="link" onClick={()=>show('guide')}>查看指引<ChevronRight size={14}/></Btn>
          <IconBtn label="收起新手指引" icon={X} onClick={()=>save({ ...data,guided:true })}/>
        </div>}
      </div>
    </div>
  </>
}
