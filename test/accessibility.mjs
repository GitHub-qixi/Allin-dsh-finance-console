import assert from 'node:assert/strict'
import { openWorkbench } from './harness.mjs'

const {start,page,click,btn,dialog,control,close,errors,label,shot}=await openWorkbench({
  width:1200,height:860,date:'2026-12-28T06:15:00Z',engine:process.env.QA_BROWSER || 'chromium',
})
const action=name=>control(dialog,name).click()
const escape=async()=>{
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
}
const tabs=['工作台','平台中心','自动化','客户管理','催单与续约','技能库']
const issues=[]
let checked=0
async function scan(name) {
  const failures=await page.evaluate(async()=>{
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished))
    const tags=['wcag2a','wcag2aa','wcag21a','wcag21aa']
    const result=await window.axe.run(document.querySelector('.fc'),{runOnly:{type:'tag',values:tags}})
    return result.violations.map(rule=>({id:rule.id,count:rule.nodes.length,
      examples:rule.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])}))
  })
  if(failures.length) issues.push({name,failures})
  checked++
}
try {
  await start()
  await page.addScriptTag({path:'node_modules/axe-core/axe.min.js'})
  await page.getByText('每日 09:00 巡检').waitFor()
  await btn('工作台').focus()
  await page.keyboard.press('ArrowRight')
  await page.getByRole('heading',{name:'平台中心'}).waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.getByLabel('联查任务').waitFor()
  const finder=page.getByRole('button',{name:/^全局搜索/})
  await finder.focus()
  await page.keyboard.press('Enter')
  await dialog.getByRole('combobox').waitFor()
  assert.ok(await dialog.getByRole('combobox').evaluate(e=>e===document.activeElement))
  await page.keyboard.press('ArrowDown')
  await dialog.getByRole('option',{selected:true}).getByText('空白对话').waitFor()
  await escape()
  assert.ok(await finder.evaluate(e=>e===document.activeElement),'关闭搜索后焦点应回到触发按钮')
  await page.keyboard.press('Control+k')
  await dialog.getByRole('combobox').fill('不存在的关键词')
  await dialog.getByText(/没有匹配的内容/).waitFor()
  await dialog.getByRole('combobox').fill('巡检设置')
  await page.keyboard.press('Enter')
  await dialog.getByRole('switch').waitFor()
  await escape()
  for(const theme of ['light','dark']){
    await page.evaluate(dark=>document.body.toggleAttribute('data-ds-dark-theme',dark),theme==='dark')
    await page.setViewportSize({width:theme==='dark' ? 390 : 1200,height:840})
    for(const tab of tabs){await click(tab);await scan(theme+' '+tab)}
    await click('工作台')
    for(const name of ['全局搜索','新手指引','月度对账','新增客户']){
      if(name==='新增客户') {
        await click('新建')
        await page.getByRole('menuitem',{name}).click()
      } else if(name==='全局搜索') await finder.click()
      else await click(name)
      await dialog.waitFor()
      await scan(theme+' '+name)
      if(name==='月度对账'){
        await dialog.locator('.fc-task-preview summary').click()
        await scan(theme+' 指令预览')
      }
      await escape()
    }
    await click('新建')
    await page.getByRole('menu').waitFor()
    await scan(theme+' 新建菜单')
    await page.keyboard.press('Escape')
    await click('自动化')
    await click('运行')
    await scan(theme+' 运行流程')
    await escape()
    await click('新建流程')
    await scan(theme+' 添加流程')
    await escape()
    await click('平台中心')
    await click('导入与导出')
    await scan(theme+' 导入')
    await escape()
    await click('催单与续约')
    await click('巡检设置')
    await action('管理员配置说明')
    await scan(theme+' 巡检设置')
    await escape()
    await click('新建跟进')
    if(await dialog.getByLabel('客户名称').count()){
      await label('客户名称').fill('示例工作室')
      await label('客户邮箱').fill('mail@example.invalid')
      await action('保存并继续')
    }
    await label('通知对象').waitFor()
    await scan(theme+' 新建跟进')
    await label('通知对象').selectOption('customer')
    await action('预览邮件')
    await dialog.getByRole('checkbox').waitFor()
    await scan(theme+' 邮件核对')
    await dialog.getByRole('checkbox').check()
    await scan(theme+' 邮件已确认')
    await action('返回修改')
    await escape()
    await click('新建跟进')
    await label('跟进类型').selectOption('materials')
    await label('事项名称').fill(theme+' 收件测试')
    await label('约定到期日').fill('2026-12-31')
    await label('资料所属月（可选）').fill('2026-12')
    await label('资料清单').fill('银行回单\n进项发票')
    await action('保存计划')
    await dialog.waitFor({state:'hidden'})
    const plan=page.locator('.fc-row').filter({hasText:theme+' 收件测试'})
    await click('工作台')
    await page.getByText('今天尚未提醒').first().waitFor()
    await scan(theme+' 今日单项提醒')
    await click('催单与续约')
    await control(plan,'登记收件').click()
    await label('银行回单').check()
    await scan(theme+' 登记收件')
    await action('保存并查看话术')
    await label('催收话术').waitFor()
    await scan(theme+' 催收话术')
    await action('登记收件（1/2）')
    await label('进项发票').check()
    await action('收齐并安排下月')
    await dialog.getByText('核对下月计划').waitFor()
    await scan(theme+' 核对下月计划')
    await escape()
    await control(plan,'详情').click()
    await scan(theme+' 已完成收件')
    await action('核对2026年12月票账')
    await action('保存为流程')
    await scan(theme+' 另存通用流程')
    await page.keyboard.press('Escape')
    await dialog.getByLabel('任务内容').waitFor()
    await escape()
  }
  assert.deepEqual(errors,[])
  console.log(checked+' screens checked with axe. Keyboard navigation, shortcuts, Escape and focus passed.')
  assert.deepEqual(issues,[])
} catch(error) {
  await shot('accessibility-error')
  throw error
} finally { await close() }
