import { ArrowUpRight, Files } from 'lucide-react'
import { statedMonth, monthLabel } from '../shared/followup.js'
import { useDesk } from './ui.jsx'

// The ledger counts only explicitly attributed periods. A January deadline can
// belong to December, so a missing month is never guessed from the due date.
export function Signal() {
  const {desk:{plans,today},online,go,show}=useDesk()
  const period=today.slice(0,7)
  const rows=plans.filter(p=>p.type==='materials' && statedMonth(p)===period && p.documents?.length)
  const total=rows.reduce((n,p)=>n+p.documents.length,0)
  const received=rows.reduce((n,p)=>n+(p.received?.length||0),0)
  const percent=total?Math.round(100*received/total):0
  function open(){
    if (total) go('plans','collection')
    else show('plan',{type:'materials',title:monthLabel(period)+'资料催收',materialMonth:period,due:today,lead:3,interval:1})
  }
  return <button type="button" onClick={open} className="fc-ticket" disabled={!online}>
    <span className="fc-ticket-title"><span>{monthLabel(period)}</span>资料收件<ArrowUpRight size={16}/></span>
    <span className="fc-ticket-detail">
      <span>
        <strong>{!online?'连接中':total?<>{received} <span>/ {total} 项</span></>:'建立收件清单'}</strong>
        <span>{!online?'等待财税服务':total?rows.length+' 份清单 · 尚缺 '+(total-received)+' 项':'逐项登记，只催缺件'}</span>
      </span>
      {total ? <span className="fc-ring" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none" strokeWidth="5">
          <circle cx="32" cy="32" r="28" stroke="#ffffff40"/>
          <circle cx="32" cy="32" r="28" stroke="white" pathLength="100"
            strokeDasharray={percent+' 100'} transform="rotate(-90 32 32)"/>
        </svg>{percent}%
      </span> : <Files className="fc-ticket-icon" size={48} strokeWidth={1.4}/>}
    </span>
  </button>
}
