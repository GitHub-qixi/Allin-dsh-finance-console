import test from 'node:test'
import assert from 'node:assert/strict'
import { VAULT, hintKey, promptSites, unlockVault, vaultInfo } from '../src/vault.js'
import { exportCatalog, readLocal } from '../src/store.js'

function memory() {
  const store=new Map()
  return { getItem:key=>store.get(key) ?? null, setItem:(key,value)=>store.set(key,value) }
}
const site={id:'k',name:'测试平台',url:'https://finance.invalid/login'}
const secret='unit-test-passphrase'
const account={username:'example-user',password:'demoSecret@1',label:'测试账套'}
test('默认空白，主动保存多个账号，库内加密、导出隔离、可关闭提示',async()=>{
  const storage=memory()
  const {data}=readLocal(storage)
  assert.deepEqual(vaultInfo(storage),{counts:{},exists:false})
  assert.deepEqual(promptSites([site],storage),[])
  await assert.rejects(unlockVault(storage,'',true),/10/)
  const vault=await unlockVault(storage,secret,true)
  const id=await vault.save(site,account)
  const second=await vault.save(site,{...account,username:'another',password:' spaces '})
  await assert.rejects(vault.save(site,account),/已保存/)
  assert.equal(vaultInfo(storage).counts.k,2)
  assert.deepEqual(promptSites([site],storage),[site])
  storage.setItem(hintKey(site),'1')
  assert.deepEqual(promptSites([site],storage),[])
  for(const text of [storage.getItem(VAULT),exportCatalog(data)]) {
    for (const value of [secret,account.password,account.username,account.label]) assert.ok(!text.includes(value))
  }
  await assert.rejects(unlockVault(storage,'incorrect'),/不正确/)
  const reopened=await unlockVault(storage,secret)
  assert.equal(reopened.password(second),' spaces ')
  assert.equal(reopened.list()[0].password,undefined)
  await reopened.save(site,{...account,id,label:'新备注',password:''})
  assert.equal(reopened.password(id),account.password)
  await assert.rejects(reopened.save({...site,url:'https://phish.invalid/'},{...account,id}),/地址已变化/)
  await reopened.remove(id)
  assert.throws(()=>reopened.password(id),/请选择/)
  await reopened.changeSecret('changed-password')
  await assert.rejects(unlockVault(storage,secret),/不正确/)
  assert.equal((await unlockVault(storage,'changed-password')).password(second),' spaces ')
})
test('其他窗口修改、密文被更改或存储失败时不会静默覆盖',async()=>{
  const storage=memory()
  const first=await unlockVault(storage,secret,true)
  const second=await unlockVault(storage,secret)
  await first.save(site,account)
  const raw=storage.getItem(VAULT)
  await assert.rejects(second.save(site,account),/其他窗口/)
  assert.equal(storage.getItem(VAULT),raw)
  const changed=JSON.parse(raw)
  changed.counts.k=0
  storage.setItem(VAULT,JSON.stringify(changed))
  await assert.rejects(unlockVault(storage,secret),/无法读取/)
  storage.setItem(VAULT,raw)
  storage.setItem=()=>{throw Error()}
  await assert.rejects(first.remove(first.list()[0].id),/本机存储/)
  assert.equal(first.list().length,1)
})
