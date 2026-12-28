import React from 'react'
import { createRoot } from 'react-dom/client'

const root = createRoot(document.querySelector('#mount'))
const records = new Map()
let mounted, launcher
const state = window.observed = { tabs:[], sent:[], drafts:{}, seed:'', attachments:[] }
function mount(id) {
  mounted = id
  const Relay = records.get('conversation.input.overlay')
  function Composer() {
    const [draft,setDraft] = React.useState(state.seed)
    state.drafts[id]=draft
    const input = {
      setDraft, submit() { state.sent.push({ id,draft }); setDraft('') },
    }
    return <><Relay sessionId={id} useInput={f=>f({draft,phase:'plain', attachmentIds:state.attachments})}
      inputActions={input}/><textarea value={draft} onChange={e=>setDraft(e.target.value)}/></>
  }
  root.render(<Composer key={id}/>)
}
const ctx = {
  effect:fn=>fn(), slots:{inject:(_,fn)=>fn(),register:({name},component)=>records.set(name,component)},
  locale:{ getSnapshot:()=>({ active:'zh' }) },
  get:name=>name==='sessions' ? { create:async () => {
    if (state.throw) throw Error('refused')
    return 'session-'+(++state.session)
  }} : undefined,
  layout:{ selectPanel() { mounted=undefined;root.render(React.createElement(records.get('main'))) } },
  uiWorkspace:{openSession:mount},
  sidebarRight:{ mounted:{ getSnapshot:()=>mounted }, openTab:(kind,opts)=>state.tabs.push({ kind,opts,mounted }) },
}
state.session=0
window.back=()=>ctx.layout.selectPanel()
window.__ModuleLoader__={ load(definition) {
  launcher = definition.factory(name => {
    if (name === 'react') return React
    throw new Error(name)
  })
  launcher.apply(ctx)
} }
