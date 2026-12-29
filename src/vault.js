// One encrypted envelope per browser origin. No plaintext is passed to the
// host, to the catalog, or to a conversation. Only entry IDs/counts and a
// per-site hint preference are available while locked.
import { KEY } from './store.js'

export const VAULT = KEY + '.vault'
const encoder = new TextEncoder()
const random = size => crypto.getRandomValues(new Uint8Array(size))
const encode = bytes => {
  let raw = ''
  for (let offset=0;offset<bytes.length;offset+=8192) raw += String.fromCharCode(...bytes.subarray(offset,offset+8192))
  return btoa(raw)
}
const decode = value => Uint8Array.from(atob(value), c=>c.charCodeAt(0))
const aad = counts => encoder.encode(JSON.stringify([VAULT,1,counts]))

export function vaultInfo(storage) {
  try {
    const raw = storage.getItem(VAULT)
    if (raw===null) return { counts:{},exists:false }
    const {v,counts} = JSON.parse(raw)
    if (v!==1 || !counts || typeof counts!=='object') throw Error()
    return { counts,exists:true }
  } catch { return { counts:{},exists:true,invalid:true } }
}

export function hintKey(site) {
  return VAULT + '.quiet.' + site.id
}

export function siteOrigin(site) {
  try { return new URL(site.url).origin } catch { return '' }
}

export function promptSites(sites,storage) {
  const {counts}=vaultInfo(storage)
  try { return sites.filter(site => site && counts[site.id]>0 && storage.getItem(hintKey(site))!=='1') }
  catch { return [] }
}

async function derive(secret,salt) {
  const material = await crypto.subtle.importKey('raw',encoder.encode(secret),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({ name:'PBKDF2',hash:'SHA-256',salt,iterations:600000 },
    material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}

export async function unlockVault(storage,secret,create=false) {
  if (!globalThis.crypto?.subtle) throw Error('请使用 DSH Desktop、localhost 或 HTTPS。此环境不支持加密，未保存任何账号。')
  let raw = storage.getItem(VAULT)
  if ((raw===null)!==create) throw Error('账号库已变更，请关闭后重新打开')
  let key, salt, records=[]
  if (create) {
    if (secret.trim().length<10) throw Error('主密码至少需要 10 个字符')
    salt=random(16)
    key=await derive(secret,salt)
  } else {
    try {
      const box=JSON.parse(raw)
      if (box.v!==1) throw Error()
      salt=decode(box.salt)
      key=await derive(secret,salt)
      const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(box.iv),additionalData:aad(box.counts)},key,decode(box.body))
      records=JSON.parse(new TextDecoder().decode(bytes))
      if (!Array.isArray(records)) throw Error()
    } catch { throw Error('主密码不正确或账号库无法读取，原数据已保留') }
  }

  async function commit(next, newSecret) {
    const newSalt=newSecret ? random(16) : salt
    const newKey=newSecret ? await derive(newSecret,newSalt) : key
    const counts=Object.create(null)
    for (const entry of next) counts[entry.site]=(counts[entry.site]||0)+1
    const iv=random(12)
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(counts)},newKey,encoder.encode(JSON.stringify(next)))
    const value=JSON.stringify({v:1,salt:encode(newSalt),iv:encode(iv),counts,body:encode(new Uint8Array(body))})
    const write=()=>{
      if (storage.getItem(VAULT)!==raw) throw Error('其他窗口已更改账号库，请重新解锁后再试')
      try { storage.setItem(VAULT,value) }
      catch { throw Error('本机存储不可写或空间不足，账号未保存') }
      raw=value
      key=newKey
      salt=newSalt
      records=next
    }
    if (globalThis.window?.navigator?.locks) await navigator.locks.request(VAULT,async()=>write())
    else write()
  }

  if (create) await commit([])
  return {
    list:()=>records.map(({password,...fields})=>fields),
    password(id) {
      if (storage.getItem(VAULT)!==raw) throw Error('账号库已变更，请重新解锁')
      const entry=records.find(e=>e.id===id)
      if (!entry) throw Error('请选择账号')
      return entry.password
    },
    async save(site,{id,label,username,password}) {
      const origin=siteOrigin(site)
      const prev=id && records.find(e=>e.id===id && e.site===site.id && e.origin===origin)
      if (!origin || !site.id || (id && !prev)) throw Error('平台地址已变化，请核对后重新添加')
      const account=username.trim()
      if (!account || !(password || prev)) throw Error('请填写账号和密码')
      if (records.some(e=>e.site===site.id && e.origin===origin && e.username===account && e.id!==id))
        throw Error('该平台已保存此账号，请编辑现有记录')
      const record={id:id || encode(random(16)),site:site.id,name:site.name,origin,label:label.trim(),username:account,
        password:password || prev.password}
      await commit(prev ? records.map(e=>e===prev?record:e) : [...records,record])
      return record.id
    },
    async remove(id) {
      if (!records.some(e=>e.id===id)) throw Error('账号不存在')
      await commit(records.filter(e=>e.id!==id))
    },
    async changeSecret(value) {
      if (value.trim().length<10) throw Error('主密码至少需要 10 个字符')
      await commit(records,value)
    },
  }
}
