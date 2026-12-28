// Never pass private browser-session URLs through the workflow catalog or export.
export function safeUrl(value) {
  const raw = String(value || '').trim()
  if (!raw || /[\s\\]/.test(raw)) return ''
  try {
    const address = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw)
    if (!['http:', 'https:'].includes(address.protocol) || address.username || address.password) return ''
    const parts = [address.searchParams, new URLSearchParams(address.hash.split('?').at(-1).slice(address.hash.includes('?') ? 0 : 1))]
    const sensitive = /^(?:.*[_-])?(?:password|passwd|pwd|access_?token|token|secret|session|sessionid|sid|siId|dbId|customerId|customerName|authorization|authCode|account|userId|username|mobile|phone|code|ticket|密码|账号)$/i
    if (parts.some(params => [...params.keys()].some(key => sensitive.test(key)))) return ''
    return address.href
  } catch { return '' }
}

export function stepsFrom(list) {
  return Array.isArray(list) ? list.filter(step => typeof step === 'string')
    .map(step => step.trim()).filter(Boolean).slice(0, 40) : []
}
