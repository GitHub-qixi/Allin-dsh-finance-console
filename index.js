import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { registerTools, readQueue } from './host/apps.js'
import { catalog } from './host/catalog.js'
import { createDesk, InputError, check } from './host/followup.js'
import { createChannels } from './host/channels.js'
import { createMailer } from './host/mailer.js'

function json(body, status = 200) {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

// Connection routes inherit the Host's authentication, owner check and request size limit.
export function financeRoute(desk, queue, skills) {
  return {
    path: '/api/finance-console', methods: ['GET', 'POST'], requestBody: 'buffered',
    async fetch(request) {
      try {
        if (request.method === 'GET') {
          const params = new URL(request.url).searchParams
          const view = params.get('view')
          if (view === 'channels') return json(desk.channels())
          if (view === 'apps') return json({ apps: readQueue(queue) })
          if (view === 'skills') return json({ skills: await catalog(skills()) })
          if (view === 'contacts') return json(desk.contacts(params.get('customer'),Number(params.get('before'))))
          return json(desk.snapshot())
        }
        check(request.headers.get('content-type')?.split(';')[0] === 'application/json', '请使用 JSON 请求')
        const body = await request.json().catch(() => null)
        check(typeof body?.action === 'string', '请求格式错误')
        const result = await desk.command(body.action, body.data)
        return json({ result, desk: desk.snapshot() })
      } catch (error) {
        if (error instanceof InputError) return json({ error: error.message }, 400)
        return json({ error: '无法读写工作台数据，请检查 DSH 数据目录和权限' }, 500)
      }
    },
  }
}

export function apply(ctx) {
  const root = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'finance-console')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const queue = join(root, 'host-apps.json')
  registerTools(ctx, queue)
  try { readQueue(queue) } catch { ctx.logger?.warn('财税工作台无法读取应用队列，已保留原文件') }

  ctx.inject(['connection'], scope => {
    const desk = createDesk(join(root, 'finance.sqlite'), createMailer(), undefined,
      createChannels(() => scope.get('financeIm')))
    scope.effect(() => {
      const checkTime = async () => {
        try { await desk.tick() } catch { scope.logger?.warn('财税工作台巡检中断，请检查数据目录与通知记录') }
      }
      const timer = setInterval(checkTime, 60000)
      timer.unref()
      void checkTime()
      return async () => { clearInterval(timer); await desk.close() }
    }, 'finance-console: reminders')
    scope.connection.fetch.register(financeRoute(desk, queue, () => scope.get('skills')))
  })
}
