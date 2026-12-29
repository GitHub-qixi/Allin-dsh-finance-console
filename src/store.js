import { safeUrl, stepsFrom } from '../shared/sites.js'
import { APP_TEMPLATES, PLATFORMS } from '../shared/platforms.js'

export const KEY = 'dsh-finance-console.v1'
export const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)
const str = value => typeof value === 'string' ? value : ''
const mark = (seen, key) => { if (!seen.includes(key)) seen.push(key) }
const stamp = value => Number.isSafeInteger(value) && value > 0 && value < 253402300800000 ? value : 0
const legacyNotes = {
  kdzwy: '代账主管账号 · 管理 32 套账', etax: '企业业务 · 需短信验证', icbc: '基本户 · 按月导出流水与回单',
}
const formerUrls = {
  jdy:'www.jdy.com', ydz:'ydz.yonyou.com', ccb:'ebank.ccb.com', cmb:'ebank.cmbchina.com',
  boc:'ebsnew.boc.cn', abc:'ebank.abchina.com',
}

export function platformIds(app) {
  const extra = Array.isArray(app.extraEntryIds) ? app.extraEntryIds.map(str) : []
  return [...new Set([str(app.entryId), ...extra].filter(Boolean))].slice(0,6)
}

// Use the same allow-list on read, write, import and export. Legacy credentials
// disappear on the first successful migration, including the old demo entries.
export function normalize(raw) {
  if (!Array.isArray(raw?.entries) || !Array.isArray(raw.apps)) throw new Error('无法识别平台与流程数据')
  if (raw.version != null && ![1,2].includes(raw.version)) throw new Error('无法识别数据版本，请先更新插件')
  const entries = raw.entries.map(s => ({
    id: str(s.id) || uid(), name: str(s.name), siteId: str(s.siteId) || 'custom',
    url: safeUrl(s.url), note: str(s.note), category: str(s.category) || '其他',
    favorite: s.favorite === true, lastOpenedAt: stamp(s.lastOpenedAt),
  }))
  const apps = raw.apps.map(a => ({
    id: str(a.id) || uid(), name: str(a.name), entryId: str(a.entryId), note: str(a.note),
    extraEntryIds: platformIds(a).slice(1), readOnly: a.readOnly === true,
    steps: stepsFrom(a.steps), lastRunAt: stamp(a.lastRunAt), skill: str(a.skill),
  }))
  const seen = Array.isArray(raw.seen) ? raw.seen.filter(s => typeof s === 'string') : []
  return { version: 2, entries, apps, seen, guided: raw.guided === true }
}

export function merge(store, { templates = false, skills = [], queue = [], restore = false } = {}) {
  const next = normalize(store)
  const { entries, apps, seen } = next
  function site(item) {
    const url = safeUrl(item.url)
    const prev = matchingSite(entries, item)
    if (prev) return prev
    const row = { ...item, id: uid(), url }
    entries.push(row)
    return row
  }
  function add(key, item, resolve, skill = '') {
    if (seen.includes(key) && !restore) return
    mark(seen, key)
    if (apps.some(a => a.name === item.name)) return
    const bound = resolve()
    if (bound) apps.push({ ...item, id: uid(), entryId: bound.id, skill })
  }
  if (templates) {
    for (const s of PLATFORMS) {
      const key = 'site:' + s.siteId
      if (!seen.includes(key) || restore) site(s)
      mark(seen, key)
    }
    for (const a of APP_TEMPLATES) add(a.id, a, () => entries.find(s => s.siteId === a.siteId), a.skill)
  }
  for (const skill of skills) {
    for (const app of skill.apps || []) {
      add('skill:' + skill.name + ':' + app.name, app, () => site(skill.site), skill.name)
    }
  }
  for (const app of queue) add('queue:' + app.id, app,
    () => site({ name: app.siteName || app.name, url: app.siteUrl, category: '其他', note: '来自 DSH 对话' }))
  return normalize(next)
}

export function matchingSite(entries, item) {
  if (!item) return
  const url = safeUrl(item.url)
  return entries.find(s => (item.siteId && item.siteId !== 'custom' && s.siteId === item.siteId)
    || (s.name === item.name && (!url || s.url === url)))
}

export function readLocal(storage) {
  const empty = { entries: [], apps: [] }
  let data
  try {
    const text = storage.getItem(KEY)
    const raw = text === null ? empty : JSON.parse(text)
    data = normalize(raw)
    const migrated = text !== null && raw.version !== 2
    if (migrated) {
      let taken
      try { taken = JSON.parse(storage.getItem(KEY + '.hostimports') || '[]') } catch { /* Optional marker only. */ }
      if (Array.isArray(taken)) for (const id of taken) if (typeof id === 'string') mark(data.seen, 'queue:' + id)
      for (const [i,entry] of data.entries.entries()) {
        const preset = PLATFORMS.find(s => s.siteId === entry.siteId)
        entry.favorite = preset?.favorite || false
        if (entry.id === 'site-demo-' + entry.siteId && preset) {
          if (entry.note === legacyNotes[entry.siteId]) entry.note = preset.note
          if (entry.siteId === 'kdzwy' && entry.url === 'https://vip3.kdzwy.com/guanjia') entry.url = preset.url
          if (entry.lastOpenedAt < raw.entries[i].createdAt) entry.lastOpenedAt = 0
        }
        if (entry.siteId === 'etax' && entry.name === '电子税务局' && entry.url === 'https://etax.chinatax.gov.cn/') {
          entry.name = '自然人电子税务局'
        }
      }
      for (const [i,app] of data.apps.entries()) {
        if (app.id.startsWith('app-demo-') && app.lastRunAt < raw.apps[i].createdAt) app.lastRunAt = 0
      }
      const imported = storage.getItem(KEY + '.skill.zhangwuyou')
      if (imported) for (const title of ['登录账无忧（V6.0 密码登录）', '快捷记账：未记账 → 新增凭证',
        '服务管理：查客户并进账簿', '录凭证（记账系统）', '工商年报总览']) {
        mark(data.seen, 'skill:zhangwuyou:' + title)
        const app = data.apps.find(a => a.name === title)
        if (app) app.skill = 'zhangwuyou'
      }
    }
    if (text === null || migrated) data = merge(data, { templates: true })
    if (text === null) mark(data.seen,'tour:active')
    // Migrate only the original unedited entry points, once. A later local
    // change (even back to the former URL) must remain under the user's control.
    if (!data.seen.includes('upgrade:platforms-0.5')) {
      for (const entry of data.entries) {
        const former = formerUrls[entry.siteId]
        if (!former || entry.url !== 'https://' + former + '/' || !data.seen.includes('site:'+entry.siteId)) continue
        const preset = PLATFORMS.find(p=>p.siteId===entry.siteId && p.name===entry.name)
        if (!preset) continue
        entry.url = preset.url
        if (entry.note==='企业账户') entry.note=preset.note
      }
      mark(data.seen,'upgrade:platforms-0.5')
    }
    // The former enterprise VAT demo pointed to the individual income tax portal.
    if (migrated) {
      const vat = data.apps.find(a => a.id === 'app-demo-vat' && a.entryId === 'site-demo-etax'
        && a.name === '增值税申报' && a.steps[0] === '登录电子税务局（企业业务）')
      const original = data.entries.find(s => s.id === 'site-demo-etax')
      const tax = data.entries.find(s => s.siteId === 'chinatax')
      if (vat && tax && original?.url === 'https://etax.chinatax.gov.cn/') {
        vat.entryId = tax.id
        vat.steps[0] = '从国家税务总局官网选择所属地区的电子税务局，由本人登录并核对企业。'
      }
    }
    if (text !== JSON.stringify(data)) storage.setItem(KEY, JSON.stringify(data))
    return { data, migrated }
  } catch {
    return { data: data || merge(empty, { templates: true }), blocked: true }
  }
}

export function importCatalog(current, raw) {
  const source = normalize(raw)
  if (source.entries.some(s => !s.name || !s.url) || source.apps.some(a => !a.name || !a.steps.length)) {
    throw new Error('导入文件包含空名称、无效网址或空流程')
  }
  const next = normalize(current)
  const ids = new Map()
  for (const s of source.entries) {
    if (ids.has(s.id)) throw new Error('平台编号重复')
    const found = next.entries.find(p => p.name === s.name && p.url === s.url)
    const id = found?.id || uid()
    ids.set(s.id, id)
    if (!found) next.entries.push({ ...s, id })
  }
  for (const a of source.apps) {
    const platforms = platformIds(a).map(id => ids.get(id))
    if (!a.entryId || platforms.some(id => !id)) throw new Error('流程找不到对应平台')
    if (!next.apps.some(p => p.name === a.name)) next.apps.push({ ...a, id: uid(),
      entryId:platforms[0], extraEntryIds:platforms.slice(1) })
  }
  return next
}

export function exportCatalog(store) {
  const { entries, apps } = normalize(store)
  return JSON.stringify({ version: 2, entries, apps }, null, 2)
}

export function saveLocal(storage, next) {
  const data = normalize(next)
  storage.setItem(KEY, JSON.stringify(data))
  return data
}
