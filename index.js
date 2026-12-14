/**
 * Host half of the Finance console bundle.
 *
 * Two things only:
 * 1. `finance_app_create` / `finance_app_list` — model-facing tools that queue an
 *    app (a site plus ordered steps) for the console. The console itself lives in
 *    the browser, so the Host keeps the queue in a small JSON file.
 * 2. `GET /finance-console/apps` — the queue as JSON, which the console page polls
 *    and merges into its own localStorage records.
 *
 * No other route, Service, prompt section, or Session event is registered. The
 * queue file holds app definitions only (names, sites, steps) — never passwords.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

/** Where the console polls the queue. */
const ROUTE = '/finance-console/apps'

/** The queue file, beside the other DSH state. */
const STORE_FILE = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'finance-console', 'host-apps.json')

/** Read the queue; a missing or corrupt file is an empty queue. */
async function readQueue() {
  try {
    const parsed = JSON.parse(await readFile(STORE_FILE, 'utf8'))
    return Array.isArray(parsed) && parsed.every((item) => item && typeof item.id === 'string') ? parsed : []
  } catch {
    return []
  }
}

/** Replace the queue. */
async function writeQueue(apps) {
  await mkdir(dirname(STORE_FILE), { recursive: true })
  await writeFile(STORE_FILE, JSON.stringify(apps, null, 2), 'utf8')
}

let counter = 0

/** One queue entry id, unique across restarts. */
function nextId() {
  counter += 1
  return 'host-app-' + Date.now().toString(36) + '-' + counter.toString(36)
}

/** Trim one model-supplied step list into the console's step shape. */
function toSteps(raw) {
  return raw.map((step) => String(step).trim()).filter((step) => step !== '').slice(0, 40)
}

/** What the model supplies when it creates an app. */
const CREATE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', description: 'App name, for example 月度结账 or 增值税申报.' },
    siteName: { type: 'string', description: 'The website this app works in, for example 金蝶账无忧.' },
    siteUrl: { type: 'string', description: 'The website address, when the console does not know this site yet.' },
    account: { type: 'string', description: 'The account shown in the console for this site, when known. Never a password.' },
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

/** Register the tools and the polling route for the calling context's lifetime. */
export function apply(ctx) {
  /** One tool registration, tied to the calling scope's lifetime. */
  const registerTool = (definition, label) => ctx.inject(['tools'], (scope) => scope.effect(
    () => scope.tools.register(definition),
    label,
  ))

  ctx.effect(() => registerTool({
    name: 'finance_app_create',
    description:
      'Create one app in the DeepSeek Harness Finance console: a routine made of a website plus ordered steps, '
      + 'which the person can then run from the console. Use it when the person asks to create a finance app or '
      + 'routine in the console. The console page picks the app up on its next poll (about four seconds, or the '
      + 'next time the page opens); never put a password in these arguments.',
    parameters: CREATE_PARAMETERS,
    output: {
      schema: CREATE_OUTPUT,
      render: (_args, value) => [{
        type: 'text',
        text: `Queued "${value.name}" (${value.steps} steps) for the Finance console; ${value.queued} app(s) waiting. `
          + 'It appears in the console under 应用 within a few seconds.',
      }],
    },
    async execute(args) {
      const steps = toSteps(Array.isArray(args.steps) ? args.steps : [])
      if (steps.length === 0) throw new Error('finance_app_create: steps must contain at least one non-empty step')
      const apps = await readQueue()
      const name = String(args.name).trim()
      const existing = apps.filter((item) => item.name === name)[0]
      if (existing !== undefined) {
        return { ok: true, app: existing.id, name, steps: existing.steps.length, queued: apps.length, hint: '已有同名应用，未重复创建。' }
      }
      const entry = {
        id: nextId(),
        name,
        siteName: String(args.siteName || '').trim(),
        siteUrl: String(args.siteUrl || '').trim(),
        account: String(args.account || '').trim(),
        note: String(args.note || '').trim(),
        steps,
        createdAt: Date.now(),
      }
      apps.push(entry)
      await writeQueue(apps)
      return { ok: true, app: entry.id, name, steps: steps.length, queued: apps.length, hint: '打开财务操作台的「应用」即可看到。' }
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
      const apps = await readQueue()
      return { apps: apps.map((item) => ({ id: item.id, name: item.name, siteName: item.siteName, steps: item.steps.length })) }
    },
  }, 'finance-console: list tool'), 'finance-console: list tool wiring')

  ctx.effect(() => ctx.inject(['webServer'], (scope) => scope.effect(
    () => scope.webServer.register({
      kind: 'exact',
      path: ROUTE,
      resource: async () => new Response(JSON.stringify({ apps: await readQueue() }), {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        },
      }),
    }),
    'finance-console: apps route',
  )), 'finance-console: apps route wiring')
}
