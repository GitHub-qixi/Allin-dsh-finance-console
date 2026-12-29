// Do not fail financial data reads when an optional IM provider is unavailable.
export function createChannels(resolve,timeout=45000) {
  function list() {
    try {
      const service=resolve()
      if (service && typeof service.deliver==='function') {
        const {sessions,platforms}=service.list()
        if (Array.isArray(sessions) && Array.isArray(platforms)) return {enabled:true,sessions,platforms}
      }
    } catch { /* missing or incompatible provider */ }
    return {enabled:false,sessions:[],platforms:[]}
  }
  return {
    list,
    async send(channel,message) {
      const current=list().sessions.find(s=>s.id===channel.id)
      if (!current?.online || current.group!==channel.group)
        return {status:'failed',detail:'频道未连接、已静音或会话已变更，请检查 IM 助理'}
      let timer
      try {
        const text=message.subject+'\n\n'+message.text
        const accepted=await Promise.race([
          resolve().deliver(channel.id,text),
          new Promise((_,reject)=>{ timer=setTimeout(()=>reject(Error()),timeout) }),
        ])
        return accepted===true ? {status:'sent',detail:''}
          : {status:'failed',detail:'频道当前不可用，请重新核对会话'}
      } catch {
        // The adapter may have sent part or all of the notification already.
        return {status:'unknown',detail:'频道发送结果未知，请在原频道核对后再恢复'}
      } finally { clearTimeout(timer) }
    },
  }
}
