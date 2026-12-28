import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { safeUrl, stepsFrom } from '../shared/sites.js'

const root = fileURLToPath(new URL('../skills/', import.meta.url))

// DSH's own file provider handles parsing, precedence, reload and invocation policy.
// finance.json is optional and only contains declarative, editable workflow templates.
async function readTemplates(directory) {
  const path = join(directory, 'finance.json')
  try {
    if ((await stat(path)).size > 256 * 1024) throw new Error('size')
    const { site, apps } = JSON.parse(await readFile(path, 'utf8'))
    const url = safeUrl(site.url)
    if (!url || !site.name || !Array.isArray(apps)) throw new Error('format')
    const rows = apps.slice(0, 60).map(app => ({
      name: String(app.name || '').trim(), note: String(app.note || ''), steps: stepsFrom(app.steps),
      readOnly: app.readOnly === true,
    })).filter(app => app.name && app.steps.length)
    return { site: { name: String(site.name), category: String(site.category || '其他'),
      siteId: String(site.siteId || 'custom'), url, note: String(site.note || '') }, apps: rows }
  } catch (error) {
    return error.code === 'ENOENT' ? {} : { issue: 'finance.json 格式有误，请检查平台和流程' }
  }
}

export async function catalog(skills) {
  if (!skills) return []
  const files = await readdir(root, { withFileTypes: true })
  const folders = new Set(files.filter(file => file.isDirectory()).map(file => file.name))
  const available = await skills.list()
  const rows = available.filter(s => (s.provider === 'finance-console' || folders.has(s.name))
    && s.invocation?.modelInvocable !== false && s.invocation?.userInvocable !== false)
  return Promise.all(rows.map(async row => ({
    name: row.name, description: row.description, whenToUse: row.whenToUse || '',
    bundled: row.provider === 'finance-console',
    ...folders.has(row.name) ? await readTemplates(join(root, row.name)) : {},
  })))
}
