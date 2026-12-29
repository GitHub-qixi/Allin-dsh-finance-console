import React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import * as ReactDom from 'react-dom'
import { createRoot } from 'react-dom/client'

const root = createRoot(document.querySelector('#mount'))
const records = new Map()
let mounted, launcher
const state = window.observed = { tabs:[], sent:[], drafts:{}, seed:'', attachments:[] }
function mount(id) {
  mounted = id
  const Relay = records.get('conversation.input.overlay')
  const Shortcut = records.get('conversation.input.left')
  function Composer() {
    const [draft,setDraft] = React.useState(state.seed)
    state.drafts[id]=draft
    const input = {
      setDraft, submit() {
        if(state.failSubmit) throw new Error('模拟提交失败')
        state.sent.push({ id,draft }); setDraft('')
      },
    }
    return <><Shortcut sessionId={id}/><Relay sessionId={id} useInput={f=>f({draft,phase:'plain', attachmentIds:state.attachments})}
      inputActions={input}/><textarea value={draft} onChange={e=>setDraft(e.target.value)}/></>
  }
  root.render(<Composer key={id}/>)
}
const ctx = {
  effect:fn=>fn(), slots:{inject:(_,fn)=>fn(),register:({name},component)=>records.set(name,component)},
  locale:{ getSnapshot:()=>({ active:'zh' }) },
  get:name=>name==='sessions' && !state.legacy ? { create:async () => {
    if (state.throw) throw Error('refused')
    return 'session-'+(++state.session)
  }} : name==='workspaces' && state.noWorkspace ? {list:{getSnapshot:()=>({items:[]})}} : undefined,
  layout:{ selectPanel() { mounted=undefined;root.render(React.createElement(records.get('main'))) } },
  uiWorkspace:{openSession:mount,startSession(_,opts){
    state.seed=(state.seed || '')+(opts.prompt || '')
    mount('legacy-'+(++state.session))
  }},
  sidebarRight:{ mounted:{ getSnapshot:()=>mounted }, openTab:(kind,opts)=>{
    if(state.failBrowser) throw new Error('模拟侧栏不可用')
    state.tabs.push({ kind,opts,mounted })
  } },
}
state.session=0
window.back=()=>ctx.layout.selectPanel()
window.__ModuleLoader__={ load(definition) {
  launcher = definition.factory(name => {
    if (name === 'react') return React
    if (name === 'react/jsx-runtime') return jsxRuntime
    if (name === 'react-dom') return ReactDom
    throw new Error(name)
  })
  launcher.apply(ctx)
} }
