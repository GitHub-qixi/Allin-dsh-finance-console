// Produce an opt-in local IM Connect build. Never change an installed module,
// inspect IM data or invoke package lifecycle scripts. Preserve upstream notices.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync,writeFileSync,mkdirSync,mkdtempSync,copyFileSync,rmSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { tmpdir } from 'node:os'

const versions={
  '1.0.63':'H+4PQVwiWQ2KkEFUhSjcapAaK7KHs5HKwvVvT90xZM5KI0C4U65EwhXoxbDI+/oN9QkcxzTyVeTbSxDqqMkHVQ==',
  '1.0.72':'JQEhrWjs+PMVY5boUwmMW0lMcn1fCB07QYhbbceasfvQq9Fpga4O6hc+S1BEz5hES9M7+HQ1udho4+BBISyBbg==',
}
const version=process.argv[2] || '1.0.63'
if (!Object.hasOwn(versions,version)) throw Error('请指定适配过的 IM 助理版本（1.0.63 或 1.0.72）')
const dest=resolve('dist','im-connect-'+version+'-finance.tgz')
const dir=mkdtempSync(join(tmpdir(),'finance-im-'))
try {
  const response=await fetch('https://registry.npmjs.org/@michengai/dsh-im-connect/-/dsh-im-connect-'+version+'.tgz',
    {redirect:'error',signal:AbortSignal.timeout(60000)})
  if (!response.ok) throw Error('无法下载 IM 助理 '+response.status)
  const bytes=Buffer.from(await response.arrayBuffer())
  if (createHash('sha512').update(bytes).digest('base64')!==versions[version]) throw Error('上游包校验未通过')
  writeFileSync(join(dir,'source.tgz'),bytes)
  execFileSync('tar',['-xzf','source.tgz'],{cwd:dir,windowsHide:true})
  const pkg=join(dir,'package')
  const path=join(pkg,'lib/index.js')
  const marker='const manager = new ChannelManager({ ctx, stateDir, log, engineConfig });'
  const original=readFileSync(path,'utf8')
  if (original.split(marker).length!==2) throw Error('IM 助理接口已变化')
  const note='// Modified locally for DSH Finance. Only publish bound notification sessions to the local host.'
  writeFileSync(path,note+"\nimport { financeChannels } from './finance-channel.js'\n"+
    original.replace(marker,marker+"\n    ctx.provide('financeIm', financeChannels(manager));"))
  copyFileSync(new URL('../host/im-provider.js',import.meta.url),join(pkg,'lib/finance-channel.js'))
  writeFileSync(join(pkg,'FINANCE-INTEGRATION.txt'),[
    'Local integration for @michengai/dsh-im-connect '+version+' (MichengAI, Apache-2.0).',
    'Changes: lib/index.js registers a local financeIm service using lib/finance-channel.js.',
    'Reinstall upstream IM Connect to remove this integration. Do not publish as the original package.',
  ].join('\n'))
  mkdirSync(resolve('dist'),{recursive:true})
  execFileSync('tar',['-czf',dest,'package'],{cwd:dir,windowsHide:true})
  console.log('已生成本地适配包，未改动 DSH 配置',dest)
} finally { rmSync(dir,{recursive:true,force:true,maxRetries:3}) }
