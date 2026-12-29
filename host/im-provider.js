// Optional provider bundled with a *local copy* of IM Connect by scripts/im-bridge.mjs.
// The live adapters remain owned by IM Connect. Never expose them, the account
// config, the allowlist, chat IDs, logs or tokens through the finance service.
import { createHash } from 'node:crypto'

const clean = value => String(value || '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,64)
const keyOf = (...values) => createHash('sha256').update(JSON.stringify(values)).digest('hex')

export function financeChannels(manager) {
  function directory() {
    const channels=manager.list()
    const accounts=new Map(channels.flatMap(c=>c.accounts.map(a=>[a.id,a])))
    const rows=[]
    for (const group of manager.channelSessions()) {
      const account=accounts.get(group.accountId)
      if (!account || account.platform!==group.platform) continue
      for (const record of group.sessions) {
        const {channel,chatId,sessionId,kind}=record
        if (channel!==account.id || !chatId || !sessionId || !['group','dm'].includes(kind)) continue
        // The list also contains old conversations after /new. Only the current
        // binding may be targeted, and a rotation invalidates the old selection.
        if (manager.sessions.get(channel+':'+kind+':'+chatId)?.sessionId!==sessionId) continue
        if (record.detached || record.muted) continue
        if (kind==='group' && account.groupAccess==='disabled') continue
        const adapter=manager.running.get(channel)
        const id=keyOf(group.platform,channel,kind,chatId,sessionId)
        const label=[clean(group.label),kind==='group'?'群聊':'私聊',clean(record.title)||'未命名会话',id.slice(0,6)].join(' · ')
        rows.push({adapter,chatId,view:{id,label,group:kind==='group',platform:group.platform,
          online:!!(account.connected && account.receiveEnabled && typeof adapter?.send==='function')}})
      }
    }
    return {rows,platforms:channels.map(c=>({id:c.id,name:clean(c.label),total:c.total,online:c.online}))}
  }
  return {
    list() {
      const {rows,platforms}=directory()
      return {platforms,sessions:rows.map(row=>row.view)}
    },
    async deliver(id,text) {
      const row=directory().rows.find(r=>r.view.id===id)
      if (!row?.view.online || !text?.trim()) return false
      await row.adapter.send(row.chatId,text)
      return true
    },
  }
}
