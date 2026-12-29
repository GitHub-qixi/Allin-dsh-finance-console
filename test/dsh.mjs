// Exercise the tarball in an isolated DSH Web profile. No real business websites,
// model credentials, pre-existing DSH profile or external mail server are needed.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { KEY } from '../src/store.js'
import { addDays, clock } from '../shared/followup.js'
import { createDesk } from '../host/followup.js'
import { verifyImProvider } from './im-contract.mjs'

const { version, name } = JSON.parse(readFileSync('package.json','utf8'))
const tarball = resolve('dist', name+'-'+version+'.tgz')
assert.ok(existsSync(tarball),'请先运行 npm pack --pack-destination dist')
assert.ok(process.env.DSH_BIN,'请设置 DSH_BIN，指向 @deepseek-ai/dsh/lib/bin.js')
const bin = realpathSync(process.env.DSH_BIN)
const background = process.argv.includes('--background')
const results = resolve('test-results',background ? 'background' : '.')
mkdirSync(results, {recursive:true})
const temp = realpathSync(mkdtempSync(join(results,'dsh-')))
const options = {
  cwd: temp, windowsHide:true,
  env: { ...process.env, DSH_HOME:join(temp,'home'), DSH_AGENTS_HOME:join(temp,'agents'), NO_COLOR:'1' },
}
const dbFile = join(options.env.DSH_HOME,'finance-console','finance.sqlite')
for (const name of Object.keys(options.env)) {
  if (/^(FINANCE_SMTP_|DEEPSEEK_|DSH_)/i.test(name) && !['DSH_HOME','DSH_AGENTS_HOME'].includes(name)) delete options.env[name]
}

function boot(child) {
  return new Promise((resolve, reject) => {
    let log = ''
    const timer = setTimeout(() => fail('启动超时'),40000)
    function fail(reason) {
      clearTimeout(timer)
      reject(new Error(reason+' '+log.replace(/token=\S+/g,'token=***').slice(-1200)))
    }
    function output(data) {
      log = (log + data.toString()).slice(-4000)
      const login = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s\x1b]+(?=\s|\x1b)/)?.[0]
      if (login) { clearTimeout(timer); resolve(login) }
    }
    child.stdout.on('data',output)
    child.stderr.on('data',output)
    child.once('error',error=>fail(error.message))
    child.once('exit',code=>fail('DSH 退出 '+code))
  })
}

let host, browser, page
try {
  const cli = (...args) => execFileSync(process.execPath,[bin,...args],{...options,timeout:120000,encoding:'utf8'})
  console.log('DSH',cli('--version').trim(),'installing',name,version)
  cli('plugin','--profile','web','add',tarball)
  if(process.env.QA_IM_PACKAGE || process.env.QA_STOCK_IM) {
    // Explicitly skip protobufjs' optional build hook only in the disposable QA profile.
    const workspace=join(temp,'home','profiles','web','pnpm-workspace.yaml')
    writeFileSync(workspace,'\nallowBuilds:\n  protobufjs: false\n',{flag:'a'})
    cli('plugin','--profile','web','add',process.env.QA_STOCK_IM
      ? '@michengai/dsh-im-connect@1.0.63' : realpathSync(process.env.QA_IM_PACKAGE))
    if (!process.env.QA_STOCK_IM) await verifyImProvider(join(temp,'home','profiles','web'))
  }
  const installed = realpathSync(join(temp,'home','profiles','web','node_modules',name))
  assert.ok(installed.startsWith(temp+sep))
  for(const file of ['client.js','index.js','host/followup.js','host/channels.js','host/mailer.js','shared/followup.js','docs/配置与安装.md','shared/platforms.js','skills/zhangwuyou/SKILL.md',
    'skills/finance-reconcile/SKILL.md','THIRD-PARTY-NOTICES.txt']) {
    assert.deepEqual(readFileSync(join(installed,file)),readFileSync(file),'installed '+file)
  }
  if (background) {
    // Do not let the host consume today's automatic run on startup.
    mkdirSync(join(options.env.DSH_HOME,'finance-console'),{recursive:true})
    const seed=createDesk(dbFile,{configured:false})
    try {
      await seed.command('settings',{rev:0,enabled:false,time:'00:00'})
    } finally { await seed.close() }
  }
  host = spawn(process.execPath,[bin,'web','--host','127.0.0.1','--no-open','--port','0'],options)
  const login = await boot(host)
  const origin = new URL(login).origin
  for (const view of ['','?view=skills','?view=apps','?view=channels','?view=contacts&customer=fake']) {
    assert.equal((await fetch(origin+'/api/finance-console'+view)).status,401)
  }
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  page = await browser.newPage({locale:'zh-CN',viewport:{width:1480,height:1000}})
  const errors=[], visits=[]
  page.on('pageerror',e=>errors.push(e.message.replace(/token=\S+/g,'token=***')))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if (url.origin===origin) return route.continue()
    visits.push(url.hostname)
    return route.fulfill({contentType:'text/html',body:'<h1>Local test platform</h1>'})
  })
  page.setDefaultTimeout(10000)
  const fc=page.locator('.fc')
  const click=name=>['button','tab','radio'].map(role=>fc.getByRole(role,{name,exact:true})).reduce((a,b)=>a.or(b)).first().click()
  const shot=name=>page.screenshot({path:join(results,'dsh-'+name+'.png'),animations:'disabled'})
  await page.goto(login)
  await fc.waitFor()
  if (process.env.QA_IM_PACKAGE) {
    const im=await page.evaluate(async()=> (await fetch('/api/finance-console?view=channels')).json())
    assert.equal(im.enabled,true,'IM provider registered')
    assert.equal(im.platforms.length,9)
    assert.equal(im.sessions.length,0,'fresh profile has no linked accounts')
    console.log('DSH IM provider ready',im.platforms.map(p=>p.name))
  }
  // The host can start the plugin before either first-use window has opened.
  // Only handle the two known prompts in this freshly created test profile.
  const preview=page.getByText('预览版说明',{exact:true}).first()
  const welcome=page.getByText('开始使用',{exact:true}).first()
  await preview.or(welcome).first().waitFor({state:'visible',timeout:15000})
  if (await preview.isVisible()) {
    await page.getByRole('button',{name:'继续',exact:true}).click()
    await preview.waitFor({state:'hidden'})
  }
  await welcome.waitFor({state:'visible',timeout:15000})
  await page.keyboard.press('Escape')
  await welcome.waitFor({state:'hidden'})
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.apps.length===12,KEY)
  const data=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY)
  assert.ok(data.entries.length>=19 && !JSON.stringify(data).includes('"password"'))
  await page.waitForTimeout(400)
  await shot('workbench')
  await click('新建')
  await fc.getByRole('menuitem',{name:'新建跟进'}).click()
  await fc.getByText(/第 1 \/ 2 步/).waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  const search=fc.getByRole('dialog',{name:'全局搜索'}).getByRole('combobox')
  await search.fill('票据')
  await search.fill('巡检设置')
  await page.keyboard.press('Enter')
  await fc.getByRole('switch',{name:'启用每日自动巡检'}).waitFor()
  await page.keyboard.press('Escape')
  await click('平台中心')
  await fc.getByText('19 个平台',{exact:true}).waitFor()
  await shot('platforms')
  await click('自动化')
  await shot('flows')
  await click('技能库')
  await fc.getByText('zhangwuyou',{exact:true}).waitFor()
  await fc.getByText('finance-reconcile',{exact:true}).waitFor()
  await shot('skills')

  // Dynamic import also has to work through pnpm's installed path.
  const skill = join(installed,'skills','local-ledger-check')
  mkdirSync(skill)
  writeFileSync(join(skill,'finance.json'),JSON.stringify({
    site:{ name:'本地测试入口',url:'https://ledger.example.invalid/' },
    apps:[{name:'动态导入的测试流程',steps:['核对测试资料'],readOnly:true}],
  }))
  writeFileSync(join(skill,'SKILL.md'),'---\nname: local-ledger-check\ndescription: 本地联调测试资料核对\n---\n仅测试。\n')
  await fc.getByText('local-ledger-check',{exact:true}).waitFor({timeout:32000})
  await fc.getByText('动态导入的测试流程',{exact:true}).waitFor()

  await click('客户管理')
  await click('新增客户')
  const dialog=page.getByRole('dialog')
  await dialog.getByLabel('客户名称').fill('示例企业 · 仅供演示')
  await dialog.getByLabel('服务项目').fill('代理记账与年度申报')
  await dialog.getByLabel('联系人').fill('示例联系人')
  await dialog.getByLabel('负责人',{exact:true}).fill('财税服务组')
  await click('保存并跟进')
  await dialog.getByLabel('约定到期日').fill(addDays(clock().day,12))
  await click('保存计划')
  await dialog.waitFor({state:'hidden'})
  await click('催单与续约')
  if(process.env.QA_STOCK_IM || process.env.QA_IM_PACKAGE) {
    await click('通知渠道')
    await dialog.getByText(process.env.QA_STOCK_IM?/已发现 IM 助理，仅可查看连接状态/:/频道适配已启用/).waitFor()
    assert.equal(await dialog.locator('.fc-channel-list > span').count(),9)
    await shot(process.env.QA_STOCK_IM?'stock-im':'im-channels')
    await page.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    console.log(process.env.QA_STOCK_IM?'Read-only IM discovery passed.':'Linked IM discovery passed.')
  }
  await click('立即巡检')
  await click('执行本次巡检')
  await dialog.waitFor({state:'hidden'})
  await click('通知记录')
  await fc.getByText('已提醒',{exact:true}).waitFor()
  await click('查看计划')
  await dialog.getByText('示例企业 · 仅供演示',{exact:true}).waitFor()
  await page.keyboard.press('Escape')
  await click('全部')
  await fc.locator('.fc-toast').waitFor({state:'hidden'})
  await shot('reminders')
  await click('客户管理')
  await click('详情')
  await click('记录沟通')
  await dialog.getByLabel('沟通内容').fill('已核对服务范围，约定本周确认新一年度的代理记账安排。')
  await dialog.getByLabel('下次回访（可选）').fill(addDays(clock().day,2))
  await click('保存')
  await dialog.locator('.fc-contact').getByText(/已核对服务范围/).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  await click('详情')
  await dialog.locator('.fc-contact').getByText(/已核对服务范围/).waitFor()
  await dialog.getByText(/客户回访/).first().waitFor()
  await dialog.locator('.fc-modal-status').waitFor({state:'hidden'})
  await shot('customer')
  await page.keyboard.press('Escape')

  await click('工作台')
  await shot('active')
  await page.keyboard.press('Control+k')
  await search.fill('示例企业')
  await fc.getByRole('option').filter({hasText:'示例企业'}).first().waitFor()
  await shot('search')
  await page.keyboard.press('Escape')
  await click('票账核对')
  await shot('query')
  await click('填入对话')
  await page.getByText(/进行只读财税查询/).first().waitFor()
  await page.waitForTimeout(800)
  await page.getByText('浏览器',{exact:true}).first().click()
  await page.waitForTimeout(700)
  assert.ok(visits.includes('gj.kdzwy.com') && visits.includes('inv-veri.chinatax.gov.cn'),'Both sidebar tabs')
  await page.getByText('财税工作台',{exact:true}).first().click()
  await click('打开 DSH 侧栏浏览器')
  await page.getByText('浏览器',{exact:true}).first().waitFor()
  assert.deepEqual(errors,[])
  console.log('Packaged DSH Web, owner authentication, skill hot-load, client, reminders and sidebar passed.')
  if (background) {
    // Prove a real automatic inspection works with all browser windows closed.
    await page.getByText('财税工作台',{exact:true}).first().click()
    await click('催单与续约')
    await fc.getByText('自动巡检已暂停',{exact:true}).waitFor()
    await click('新建跟进')
    const title='关闭工作台后自动提醒'
    await dialog.getByLabel('事项名称').fill(title)
    await dialog.getByLabel('约定到期日').fill(clock().day)
    await click('保存计划')
    await dialog.waitFor({state:'hidden'})
    await click('巡检设置')
    const toggle=dialog.getByRole('switch',{name:'启用每日自动巡检'})
    assert.equal(await toggle.isChecked(),false)
    await toggle.click()
    await click('保存')
    await dialog.waitFor({state:'hidden'})
    assert.deepEqual(errors,[])
    await browser.close()
    const closed=Date.now()
    const db=new DatabaseSync(dbFile,{readOnly:true})
    try {
      db.exec('PRAGMA busy_timeout=5000')
      const query=db.prepare('SELECT day,stamp,status,role FROM receipts WHERE title=?')
      assert.equal(query.all(title).length,0)
      while (!query.get(title) && Date.now()-closed<75000) {
        assert.equal(host.exitCode,null)
        await delay(500)
      }
      const rows=query.all(title)
      assert.equal(rows.length,1,'one automatic inbox notification')
      const [row]=rows
      assert.ok(row.stamp>=closed)
      assert.equal(row.role,'inbox')
      assert.equal(row.status,'inbox')
      const settings=JSON.parse(db.prepare('SELECT data FROM config WHERE id=1').get().data)
      assert.equal(settings.lastAuto,row.day)
      console.log('Host inspected with browser closed. Exactly one inbox receipt after '+(row.stamp-closed)+' ms.')
    } finally { db.close() }
  }
} catch (error) {
  await page?.screenshot({path:join(results,'dsh-failure.png')}).catch(()=>{})
  throw new Error(String(error.stack).replace(/token=\S+/g,'token=***'))
} finally {
  await browser?.close()
  if (host && host.exitCode===null && !host.signalCode && host.pid) {
    const stopped=once(host,'exit')
    host.kill()
    await stopped
  }
  if (temp.startsWith(realpathSync(results)+sep+'dsh-')) rmSync(temp,{recursive:true,force:true,maxRetries:5})
}
