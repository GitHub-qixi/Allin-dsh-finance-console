// Windows Desktop integration. Only control a process started here, via its
// own temporary Electron user-data directory. Never attach to a running DSH.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { dirname, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { replay } from './desktop-usability.mjs'
import { verifyImProvider } from './im-contract.mjs'
import { KEY } from '../src/store.js'

assert.equal(process.platform,'win32','此测试使用 Windows 版 DSH Desktop')
assert.ok(process.env.DSH_DESKTOP_EXE,'请指定 DSH_DESKTOP_EXE，指向 DeepSeek Harness.exe')
const exe=realpathSync(process.env.DSH_DESKTOP_EXE)
const cli=realpathSync(join(dirname(exe),'resources/runtime/cli/bin/dsh.cmd'))
const {name,version}=JSON.parse(readFileSync('package.json','utf8'))
const pkg=realpathSync(resolve('dist',name+'-'+version+'.tgz'))
const output=resolve('test-results/desktop-'+version)
mkdirSync(output,{recursive:true})
const root=realpathSync(tmpdir())
const prefix=join(root,'finance-desktop-')
const dir=realpathSync(mkdtempSync(prefix))
const profile=join(dir,'home/profiles/desktop')
const dbFile=join(dir,'home/finance-console/finance.sqlite')
const env={...process.env}
for (const key of Object.keys(env)) {
  if (/^(DSH_|FINANCE_SMTP_|DEEPSEEK_|ELECTRON_|OPENAI_|ANTHROPIC_|CODEX_|GITHUB_TOKEN|GH_TOKEN|NODE_OPTIONS)/i.test(key)) delete env[key]
}
for (const [key,folder] of Object.entries({
  DSH_HOME:'home',DSH_AGENTS_HOME:'agents',APPDATA:'appdata',LOCALAPPDATA:'local',USERPROFILE:'user',HOME:'user',
})) {
  env[key]=join(dir,folder)
  mkdirSync(env[key],{recursive:true})
}
let active=false
const observed=[]
// A local test page records only whether either field became non-empty.
// It has no submit target, remote resources or access to real websites.
const loginSite=createServer((req,res)=>{
  if (req.url==='/empty' || req.url==='/filled') observed.push(req.url)
  res.setHeader('Content-Type','text/html; charset=utf-8')
  res.setHeader('Cache-Control','no-store')
  if(req.url!=='/') {res.end();return}
  res.end(`<!DOCTYPE html><html lang="zh-CN"><title>独立测试站</title>
    <style>body{font:16px/1.7 sans-serif;padding:36px}input{display:block;width:80%;padding:8px;margin-bottom:14px}</style>
    <h1>本机测试站</h1><label>账号<input autocomplete="off"></label><label>密码<input type="password" autocomplete="off"></label>
    <p>仅供登录界面验证，无提交功能。</p>
    <script>const check=()=>fetch([...document.querySelectorAll('input')].some(el=>el.value)?'/filled':'/empty')
    document.addEventListener('input',check)
    check();setTimeout(check,300);setTimeout(check,900)</script></html>`)
})
async function waitFor(get,what) {
  const deadline=Date.now()+35000
  while (Date.now()<deadline) {
    const value=get()
    if (value) return value
    await delay(120)
  }
  throw Error('等待超时 · '+what)
}
async function desktop(label,work) {
  // The bootstrap does not share the renderer or its debug endpoint with the test.
  const userDir=join(dir,label)
  const child=spawn(exe,['--user-data-dir='+userDir,'--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1','--lang=zh-CN'],{env,cwd:dir,windowsHide:true,stdio:'ignore'})
  const stopped=once(child,'exit')
  let browser,page
  active=true
  const shot=async name=>{
    await page.waitForTimeout(220)
    await page.screenshot({path:join(output,name+'.png'),animations:'disabled',timeout:30000})
  }
  try {
    const portFile=join(userDir,'DevToolsActivePort')
    const endpoint=await waitFor(()=>{
      assert.equal(child.exitCode,null,'独立 Desktop 已退出')
      if (!existsSync(portFile)) return
      const [port,path]=readFileSync(portFile,'utf8').trim().split(/\r?\n/)
      if (/^\d+$/.test(port) && /^\/devtools\/browser\/[\w-]+$/.test(path)) return 'ws://127.0.0.1:'+port+path
    },'独立 Desktop 调试端口')
    browser=await chromium.connectOverCDP(endpoint)
    const pages=()=>browser.contexts().flatMap(c=>c.pages())
    const welcome=await waitFor(()=>pages().find(p=>p.url().includes('/renderer/welcome.html')),'首次使用窗口')
    await welcome.getByRole('button',{name:'添加 API Key',exact:true}).click()
    await welcome.getByRole('button',{name:'稍后配置',exact:true}).click().catch(e=>{if (!welcome.isClosed()) throw e})
    await waitFor(()=>welcome.isClosed(),'跳过模型配置')
    page=await waitFor(()=>pages().find(p=>p.url().startsWith('dsh-app://app/')),'桌面工作区')
    page.setDefaultTimeout(12000)
    await page.getByText('默认工作区',{exact:true}).first().waitFor()
    await work(page,shot)
  } catch(e) {
    if (page) await shot(label+'-failure').catch(()=>{})
    throw e
  } finally {
    if (browser?.isConnected()) {
      await browser.newBrowserCDPSession().then(c=>c.send('Browser.close')).catch(()=>{})
      await browser.close().catch(()=>{})
    }
    if (child.exitCode===null && !child.signalCode) {
      const timer=setTimeout(()=>child.kill(),6500)
      try { await stopped } finally { clearTimeout(timer) }
    }
    active=false
  }
}

try {
  console.log('初始化独立 Desktop 配置')
  await desktop('initialize',async()=>{
    await waitFor(()=>existsSync(join(profile,'package.json')),'创建 Desktop 配置')
    assert.ok(realpathSync(profile).startsWith(dir+sep))
    assert.equal(existsSync(dbFile),false)
  })
  // Pass file names as environment variables. No user path is parsed as shell code.
  execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    '& $env:QA_DSH_CLI plugin --profile desktop add $env:QA_FINANCE_PACKAGE; exit $LASTEXITCODE'],{
    env:{...env,QA_DSH_CLI:cli,QA_FINANCE_PACKAGE:pkg},cwd:dir,windowsHide:true,timeout:120000,
  })
  if(process.env.QA_IM_PACKAGE) {
    writeFileSync(join(profile,'pnpm-workspace.yaml'),'\nallowBuilds:\n  protobufjs: false\n',{flag:'a'})
    execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
      '& $env:QA_DSH_CLI plugin --profile desktop add $env:QA_FINANCE_PACKAGE; exit $LASTEXITCODE'],{
      env:{...env,QA_DSH_CLI:cli,QA_FINANCE_PACKAGE:realpathSync(process.env.QA_IM_PACKAGE)},cwd:dir,windowsHide:true,timeout:180000,
    })
  }
  if (process.env.QA_IM_PACKAGE) await verifyImProvider(profile)
  const installed=realpathSync(join(profile,'node_modules',name))
  assert.ok(installed.startsWith(dir+sep))
  const bundles=JSON.parse(readFileSync(join(profile,'package.json'),'utf8')).dsh.profile.bundles
  assert.ok(bundles.includes(name) && bundles.includes('@deepseek-ai/dsh-desktop-host'))
  for (const file of ['package.json','client.js','index.js','host/followup.js','host/channels.js','host/mailer.js','shared/followup.js','docs/配置与安装.md',
    'skills/zhangwuyou/SKILL.md','skills/finance-reconcile/SKILL.md']) {
    assert.deepEqual(readFileSync(join(installed,file)),readFileSync(file),file)
  }
  console.log('已安装',name,version)
  await desktop('verify',async(page,shot)=>{
    const fc=page.locator('.fc')
    await fc.getByText(/每日 ..:.. 巡检/).first().waitFor({state:'attached'})
    assert.equal(await page.evaluate(()=>!!globalThis.crypto?.subtle),true,'Desktop Web Crypto')
    await replay(page,shot)
    const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY)
    assert.doesNotMatch(JSON.stringify(saved),/谷雨文具店|测试内部信息/)
    assert.equal(saved.apps[0].steps.length,4)
    assert.equal(saved.apps[0].lastRunAt,0)
    const first=page.getByText('浏览器',{exact:true}).first()
    if (await first.isVisible()) await first.click()
    await page.waitForFunction(()=>['inv-veri.chinatax.gov.cn','gj.kdzwy.com'].every(host=>
      Array.from(document.querySelectorAll('input')).some(el=>el.value.startsWith('https://'+host+'/'))))
    await shot('two-tabs')
    await page.getByText('财税工作台',{exact:true}).first().click()
    await fc.getByRole('tab',{name:'自动化',exact:true}).click()
    const row=fc.locator('.fc-row').filter({hasText:saved.apps[0].name})
    await row.getByRole('button',{name:'运行',exact:true}).click()
    for (const name of ['客户或账套（可选）','所属期（可选）']) {
      assert.equal(await fc.getByLabel(name,{exact:true}).inputValue(),'')
    }
    await shot('reuse')
    await page.keyboard.press('Escape')
    const click=(root,name)=>root.getByRole('button',{name,exact:true}).click()
    await fc.getByRole('tab',{name:'平台中心'}).click()
    const dialog=fc.getByRole('dialog')
    await click(fc,'添加平台')
    await dialog.getByLabel('平台名称').fill('独立测试站')
    loginSite.listen(0,'127.0.0.1')
    await once(loginSite,'listening')
    await dialog.getByLabel('入口网址').fill('http://127.0.0.1:'+loginSite.address().port+'/')
    await click(dialog,'保存')
    await dialog.waitFor({state:'hidden'})
    await click(fc,'管理账号，独立测试站')
    const phrase='desktop-qa-passphrase'
    await dialog.getByLabel('主密码',{exact:true}).fill(phrase)
    await dialog.getByLabel('确认主密码',{exact:true}).fill(phrase)
    await click(dialog,'创建账号库')
    assert.equal(await dialog.getByLabel('登录账号').inputValue(),'')
    assert.equal(await dialog.getByLabel('登录密码',{exact:true}).inputValue(),'')
    await dialog.getByLabel('登录账号').fill('test-user-1')
    await dialog.getByLabel('登录密码',{exact:true}).fill('qa-dummy-password')
    await click(dialog,'加密保存')
    await click(dialog,'打开平台并锁定')
    await click(page,'打开本机账号库')
    const login=page.locator('.fc-session-modal').getByRole('dialog')
    await login.getByLabel('主密码',{exact:true}).fill(phrase)
    await click(login,'解锁')
    await click(login,'使用账号')
    await login.getByText(/test-user-1/).waitFor()
    await waitFor(()=>observed.length>=3,'侧栏本机测试页完成空白检查')
    assert.ok(observed.every(s=>s==='/empty'),'平台页面不应自动填入凭据')
    await shot('key')
    await page.keyboard.press('Escape')
    await login.waitFor({state:'hidden'})
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/test-user-1|qa-dummy-password|desktop-qa-passphrase/)
    console.log('Desktop vault, empty fields, session shortcut, encryption passed')
    await page.getByText('财税工作台',{exact:true}).first().click()
    if (process.env.QA_IM_PACKAGE) {
      await fc.getByRole('tab',{name:'催单与续约'}).click()
      await click(fc,'通知渠道')
      await dialog.getByText(/频道适配已启用/).waitFor()
      assert.equal(await dialog.locator('.fc-channel-list > span').count(),9)
      await shot('channels')
      console.log('Desktop IM adapter detected all 9 platforms')
    }
  })
  const db=new DatabaseSync(dbFile,{readOnly:true})
  try {
    const count=table=>db.prepare('SELECT count(*) AS total FROM '+table).get().total
    assert.equal(count('customers'),3)
    assert.equal(count('receipts'),3)
    const plans=db.prepare('SELECT data FROM plans ORDER BY rowid').all().map(row=>JSON.parse(row.data))
    assert.deepEqual(plans.map(p=>[p.status,p.received.length]),[
      ['done',3],['done',3],['active',0],['done',3],['active',0],
    ])
    assert.ok(plans.every(p=>p.target==='inbox'))
    assert.equal(plans[2].previousPlanId,plans[1].id)
    assert.equal(plans[4].previousPlanId,plans[3].id)
    const receipts=db.prepare("SELECT DISTINCT plan FROM receipts WHERE role='inbox' AND status='inbox'").all()
    assert.equal(receipts.length,3)
    const result={version,customers:3,plans:plans.length,workbench:receipts.length,external:0,templateSteps:4}
    writeFileSync(join(output,'result.json'),JSON.stringify(result,null,2))
    console.log('桌面试用三轮回放通过',result)
  } finally { db.close() }
} finally {
  if (loginSite.listening) { loginSite.close();loginSite.closeAllConnections() }
  if (!active && dirname(dir)===root && dir.startsWith(prefix) && realpathSync(dir)===dir) {
    rmSync(dir,{recursive:true,force:true,maxRetries:5})
  }
}
