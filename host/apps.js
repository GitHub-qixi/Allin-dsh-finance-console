import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { safeUrl, stepsFrom } from '../shared/sites.js'
import { PLATFORMS } from '../shared/platforms.js'

function writeQueue(file, apps) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, JSON.stringify(apps, null, 2), { mode: 0o600 })
  renameSync(tmp, file)
}

// Keep the old queue and import ids. Never silently replace corrupted user data.
export function readQueue(file) {
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8')) }
  catch (error) { if (error.code === 'ENOENT') return []; throw error }
  if (!Array.isArray(raw) || raw.some(app => !app?.id || !Array.isArray(app.steps))) {
    throw new Error('应用队列格式错误')
  }
  const apps = raw.map(({ id, name, siteName, siteUrl, steps, note, createdAt }) => ({
    id, name, siteName, siteUrl: safeUrl(siteUrl), steps: stepsFrom(steps), note, createdAt,
  }))
  if (raw.some((app, i) => 'account' in app || 'password' in app || (app.siteUrl && !apps[i].siteUrl))) {
    writeQueue(file, apps)
  }
  return apps
}

/** What the model supplies when it creates an app. */
const CREATE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', description: 'App name, for example 月度结账 or 增值税申报.' },
    siteName: { type: 'string', description: 'The website this app works in, for example 金蝶账无忧.' },
    siteUrl: { type: 'string', description: 'The website address, when the console does not know this site yet.' },
    note: { type: 'string', description: 'Optional one-line note shown on the app row.' },
    steps: {
      type: 'array',
      items: { type: 'string' },
      description: 'Ordered steps the console sends to the Agent, one imperative sentence each.',
    },
  },
  required: ['name', 'siteName', 'steps'],
}

/** The value the create tool returns. */
const CREATE_OUTPUT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean' },
    app: { type: 'string', description: 'The queued app id.' },
    name: { type: 'string' },
    steps: { type: 'integer' },
    queued: { type: 'integer', description: 'How many apps now wait for the console.' },
    hint: { type: 'string' },
  },
  required: ['ok', 'app', 'name', 'steps', 'queued'],
}

/** The value the list tool returns. */
const LIST_OUTPUT = {
  type: 'object',
  additionalProperties: false,
  properties: {
    apps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          siteName: { type: 'string' },
          steps: { type: 'integer' },
        },
        required: ['id', 'name', 'siteName', 'steps'],
      },
    },
  },
  required: ['apps'],
}

/** The model can discover public links. No client records or reminder recipients are exposed. */
const platformTool = {
  name: 'finance_platform_list',
  description: 'Find public website entry points for Chinese accounting, taxes, invoicing, company registration, credit, social insurance and banking. Use the current DSH sidebar browser for lookup or user-requested operations. Never read or request credentials. This tool only lists links.',
  parameters: { type: 'object', additionalProperties: false, properties: {
    query: { type: 'string', description: 'Optional Chinese name, category or domain substring. Omit to list all.' },
  } },
  output: {
    schema: {
      type: 'object', required: ['platforms'], additionalProperties: false,
      properties: { platforms: { type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['name','category','url','note'],
        properties: { name:{ type:'string' }, category:{ type:'string' }, url:{ type:'string' }, note:{ type:'string' } },
      } } },
    },
    render: (_args, value) => [{ type: 'text', text: value.platforms.map(p =>
      p.name + '（' + p.category + '，' + p.note + '） ' + p.url).join('\n') || '没有匹配的预置平台。' }],
  },
  async execute({ query = '' } = {}) {
    const platforms = PLATFORMS.filter(p => [p.name,p.category,p.url,p.note].join(' ').toLowerCase()
      .includes(query.trim().toLowerCase())).map(({name,category,url,note}) => ({name,category,url,note}))
    return { platforms }
  },
}

export function registerTools(ctx, file) {
  /** One tool registration, tied to the calling scope's lifetime. */
  const registerTool = (definition, label) => ctx.inject(['tools'], (scope) => scope.effect(
    () => scope.tools.register(definition),
    label,
  ))

  ctx.effect(() => registerTool(platformTool, 'finance-console: platforms'), 'finance-console: platform discovery')

  ctx.effect(() => registerTool({
    name: 'finance_app_create',
    description:
      'Create one app in the DeepSeek Harness Finance console: a routine made of a website plus ordered steps, '
      + 'which the person can then run from the console. Use it when the person asks to create a finance app or '
      + 'routine in the console. The console page picks the app up on its next poll (about five seconds, or the '
      + 'next time the page opens); never put credentials in these arguments.',
    parameters: CREATE_PARAMETERS,
    output: {
      schema: CREATE_OUTPUT,
      render: (_args, value) => [{
        type: 'text',
        text: `Queued "${value.name}" (${value.steps} steps) for the Finance console; ${value.queued} app(s) waiting. `
          + 'It appears in the console under 自动化 within a few seconds.',
      }],
    },
    async execute(args) {
      const steps = stepsFrom(args.steps)
      if (steps.length === 0) throw new Error('finance_app_create: steps must contain at least one non-empty step')
      const apps = readQueue(file)
      const name = String(args.name || '').trim()
      if (!name || !String(args.siteName || '').trim()) throw new Error('请填写应用和平台名称')
      if (args.siteUrl && !safeUrl(args.siteUrl)) throw new Error('请使用不含登录信息的 HTTP(S) 网址')
      if (args.account || args.password) throw new Error('请勿提供账号或密码')
      const existing = apps.filter((item) => item.name === name)[0]
      if (existing !== undefined) {
        return { ok: true, app: existing.id, name, steps: existing.steps.length, queued: apps.length, hint: '已有同名应用，未重复创建。' }
      }
      const entry = {
        id: 'host-app-' + randomUUID(),
        name,
        siteName: String(args.siteName || '').trim(),
        siteUrl: String(args.siteUrl || '').trim(),
        note: String(args.note || '').trim(),
        steps,
        createdAt: Date.now(),
      }
      apps.push(entry)
      writeQueue(file, apps)
      return { ok: true, app: entry.id, name, steps: steps.length, queued: apps.length, hint: '打开财税工作台的「自动化」即可看到。' }
    },
  }, 'finance-console: create tool'), 'finance-console: create tool wiring')

  ctx.effect(() => registerTool({
    name: 'finance_app_list',
    description: 'List the apps already queued for the Finance console (created through finance_app_create).',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: {
      schema: LIST_OUTPUT,
      render: (_args, value) => [{
        type: 'text',
        text: value.apps.length === 0
          ? 'The Finance console queue is empty.'
          : value.apps.map((app) => `- ${app.name} (${app.siteName}, ${app.steps} steps)`).join('\n'),
      }],
    },
    async execute() {
      const apps = readQueue(file)
      return { apps: apps.map((item) => ({ id: item.id, name: item.name, siteName: item.siteName, steps: item.steps.length })) }
    },
  }, 'finance-console: list tool'), 'finance-console: list tool wiring')
}
