// Exercise installed IM Connect's real channel views, session lookup and
// history rotation. The final network boundary is replaced by memory sinks.
import assert from 'node:assert/strict'
import { mkdtempSync,rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { createChannels } from '../host/channels.js'
import { createDesk } from '../host/followup.js'

export async function verifyImProvider(profile) {
  const lib=join(profile,'node_modules','@michengai','dsh-im-connect','lib')
  const module=file=>import(pathToFileURL(join(lib,file)))
  const {ChannelManager}=await module('manager.js')
  const {SessionMapStore}=await module('engine/session-store.js')
  const {sessionKeyOf,createImSessionId}=await module('engine/session-id.js')
  const {financeChannels}=await module('finance-channel.js')
  const root=mkdtempSync(join(tmpdir(),'qa-finance-channel-'))
  let desk
  try {
    // No constructor, engine, pairing hub, credential access, or real SDK.
    const sent=[]
    const manager=Object.assign(Object.create(ChannelManager.prototype),{
      store:{channels:{},allowlist:{},pending:{}},ctx:{},engineConfig:{},running:new Map(),proxyUrlCache:new Map(),
      currentAssistant:()=>({}),currentPermission:()=>'',currentWorkspace:()=>root,
      permissionPresets:()=>({names:[]}),stateDir:root,sessions:new SessionMapStore(join(root,'sessions.json')),
    })
    const ids=manager.list().map(c=>c.id)
    assert.equal(ids.length,9)
    const records=new Map()
    for (const platform of [...ids,'weixin_2']) {
      const channel=platform+'_testing'
      const id=platform.split('_')[0]
      const chatId='private-id-'+channel
      manager.store.channels[channel]={platform:id,enabled:true,receiveEnabled:true,name:'财务助手测试 '+platform,
        config:{apiToken:'not-exposed',proxyUrl:'private-proxy'}}
      manager.running.set(channel,{status:()=> '已连接',send:async(to,text)=>sent.push({channel,to,text})})
      const kind=platform==='feishu'?'group':'dm'
      const key=sessionKeyOf(channel,kind,chatId)
      const record={channel,chatId,sessionId:createImSessionId(),kind,title:'演示 '+platform,updatedAt:new Date().toISOString()}
      records.set(channel,{key,record})
      manager.sessions.upsert(key,record)
    }
    const service=financeChannels(manager)
    const bridge=createChannels(()=>service)
    const directory=bridge.list()
    assert.equal(directory.sessions.length,10)
    assert.equal(directory.sessions.filter(s=>s.platform==='weixin' && s.online).length,2)
    assert.doesNotMatch(JSON.stringify(directory),/private-id-|private-proxy|not-exposed|dsh-im-session-/)
    assert.equal(new Set(directory.sessions.map(s=>s.id)).size,10)
    desk=createDesk(':memory:',{configured:false},()=>new Date('2026-12-29T02:00:00Z'),bridge)
    const {id}=await desk.command('saveCustomer',{name:'隔离测试企业',note:'do-not-include'})
    const choices=directory.sessions.map((route,i)=>({route,number:i}))
    for (const {route,number} of choices) {
      await desk.command('savePlan',{type:'renewal',customerId:id,customerRev:1,title:'链路验证-'+number,
        lead:0,due:'2026-12-29',interval:1,confirmed:true,groupConfirmed:route.group,target:'customer',routes:{customer:route}})
    }
    await desk.tick()
    await desk.tick()
    assert.equal(sent.length,choices.length)
    for (const {channel,to,text} of sent) {
      assert.equal(to,'private-id-'+channel)
      assert.doesNotMatch(text,/do-not-include/)
      const route=choices[Number(text.match(/链路验证-(\d+)/)[1])].route
      assert.ok(route.label.includes('演示 '+channel.replace(/_testing$/,'')))
      assert.equal(route.platform,channel.split('_')[0])
    }
    const {key,record}=records.get('weixin_testing')
    const original=directory.sessions.find(r=>r.label.includes('演示 weixin ·'))
    manager.sessions.upsert(key,{...record,sessionId:createImSessionId()})
    assert.equal(bridge.list().sessions.length,choices.length,'historic session excluded')
    assert.equal((await bridge.send(original,{subject:'不可发送',text:'已轮换'})).status,'failed')
    assert.equal(sent.length,choices.length)
    console.log('IM manager contract passed for nine platforms, two WeChat accounts and session rotation. No external delivery.')
  } finally {
    await desk?.close()
    rmSync(root,{recursive:true,force:true,maxRetries:3})
  }
}
