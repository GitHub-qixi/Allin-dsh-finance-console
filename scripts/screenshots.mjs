// 在本地模拟宿主中生成文档截图。使用固定日期，不打开网站或发送任务。
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { openWorkbench } from '../test/harness.mjs'
import { KEY } from '../src/store.js'

await mkdir('docs',{recursive:true})
for (const [width,height,suffix] of [[1180,896,''],[360,800,'-phone']]) {
  const ui=await openWorkbench({email:false,width,height,date:'2026-12-28T06:15:00Z'})
  const { page,dialog }=ui
  try {
    await ui.start()
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.apps?.length===12,KEY)
    await page.locator('.fc-first-date').waitFor()
    await page.evaluate(()=>document.fonts.ready.then(()=>{}))
    await page.screenshot({path:'docs/home'+suffix+'.png',animations:'disabled'})
    if (!suffix) {
      await ui.click('新手指引')
      await ui.control(dialog,'核对资料').click()
      await dialog.screenshot({path:'docs/guide.png',animations:'disabled'})
    }
    assert.deepEqual(ui.errors,[])
    assert.deepEqual(ui.outbound,[])
    const {tabs,sent}=await ui.snapshot()
    assert.deepEqual([tabs,sent],[[],[]])
  } finally { await ui.close() }
}
