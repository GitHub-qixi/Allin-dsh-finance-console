import { spawnSync } from 'node:child_process'

const failures=[]
for(const engine of ['chromium','firefox','webkit']) {
  for(const suite of ['browser','features','delivery-ui','usability','accessibility']) {
    const args=['features','delivery-ui'].includes(suite) ? ['--test'] : []
    console.log('\n['+engine+'] '+suite)
    const result=spawnSync(process.execPath,[...args,'test/'+suite+'.mjs'],{
      stdio:'inherit',env:{ ...process.env,QA_BROWSER:engine },windowsHide:true,
    })
    if (result.error) throw result.error
    if (result.status!==0) failures.push(engine+' / '+suite)
  }
}
if(failures.length) {
  console.error('未通过的测试\n'+failures.join('\n'))
  process.exitCode=1
}
