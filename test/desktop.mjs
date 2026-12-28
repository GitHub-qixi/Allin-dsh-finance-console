// Windows Desktop integration. Only control a process started here, via its
// own temporary Electron user-data directory. Never attach to a running DSH.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'
import { replay } from './desktop-usability.mjs'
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
    await page.screenshot({path:join(output,name+'.png'),animations:'disabled'})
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
  const installed=realpathSync(join(profile,'node_modules',name))
  assert.ok(installed.startsWith(dir+sep))
  const bundles=JSON.parse(readFileSync(join(profile,'package.json'),'utf8')).dsh.profile.bundles
  assert.ok(bundles.includes(name) && bundles.includes('@deepseek-ai/dsh-desktop-host'))
  for (const file of ['package.json','client.js','index.js','host/followup.js','shared/followup.js',
    'skills/zhangwuyou/SKILL.md','skills/finance-reconcile/SKILL.md']) {
    assert.deepEqual(readFileSync(join(installed,file)),readFileSync(file),file)
  }
  console.log('已安装',name,version)
  await desktop('verify',async(page,shot)=>{
    const fc=page.locator('.fc')
    await fc.getByText(/每日 ..:.. 巡检/).first().waitFor({state:'attached'})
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
  if (!active && dirname(dir)===root && dir.startsWith(prefix) && realpathSync(dir)===dir) {
    rmSync(dir,{recursive:true,force:true,maxRetries:5})
  }
}
