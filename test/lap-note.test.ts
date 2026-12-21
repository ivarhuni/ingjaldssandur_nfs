import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { isIcelandic, setLanguage } from '../src/i18n'
import type { Race } from '../src/race'

registerHooks({
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const { chequeredFlag, lapNote, lapNotes, lapNoteTime }=await import('../src/lap-note')

type Node={hidden:boolean,textContent:string,dataset:Record<string,string>}
function note(times:boolean) {
  const nodes:Record<string,Node>={}
  const root={querySelector:(key:string)=>nodes[key]??={hidden:true,textContent:'',dataset:{}}}
  const state={time:0,lap:1,lapTimes:[] as number[],track:{laps:3},player:{finished:null as number|null}}
  const show=lapNotes(root,times),update=()=>show(state as unknown as Race)
  update()
  return {state,update,node:(name:string)=>root.querySelector('[data-lap-'+name+']')}
}

test('the note names the last lap with its flag and time, then leaves',t=>{
  const language=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(language))
  setLanguage('is')
  const {state,update,node}=note(true)
  assert.equal(node('note').hidden,true)
  Object.assign(state,{time:60,lap:2});state.lapTimes.push(60)
  assert.equal(update(),true)
  assert.deepEqual([node('word').textContent,node('time').textContent,node('note').dataset.last],['1. hringur','1:00.000',undefined])
  state.time=60+lapNoteTime.lap
  assert.equal(update(),false)
  assert.equal(node('note').hidden,true)
  Object.assign(state,{time:121.5,lap:3});state.lapTimes.push(61.5)
  update()
  assert.deepEqual([node('word').textContent,node('time').textContent,node('note').dataset.last],['Síðasti hringur','1:01.500',''])
  state.time+=lapNoteTime.last-.01
  assert.equal(update(),true)
  // The line at the finish is the result's, not the note's.
  Object.assign(state,{time:183,player:{finished:183}});state.lapTimes.push(61.5)
  assert.equal(update(),false)
  assert.equal(node('note').hidden,true)
})

test('two drivers hear only of the last lap, and a retry starts clean',t=>{
  const language=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(language))
  setLanguage('en')
  const {state,update,node}=note(false)
  Object.assign(state,{time:60,lap:2});state.lapTimes.push(60)
  assert.equal(update(),false)
  Object.assign(state,{time:120,lap:3});state.lapTimes.push(60)
  assert.equal(update(),true)
  assert.equal(node('word').textContent,'Final lap')
  Object.assign(state,{time:0,lap:1,lapTimes:[]})
  assert.equal(update(),false)
  assert.equal(node('note').hidden,true)
  Object.assign(state,{time:260,lap:3,lapTimes:[60,60]})
  assert.equal(update(),true)
  assert.match(lapNote(true),/data-lap-time/)
  assert.doesNotMatch(lapNote(false),/data-lap-time/)
  assert.match(lapNote(false),/role="status" hidden/)
  assert.ok(lapNote(false).includes(chequeredFlag))
})

// The note used to lie in the notices under the standings, where the item
// reel grew over it. It now has a place of its own outside every panel.
test('the note lies outside the item display in both views',()=>{
  const hud=readFileSync(new URL('../src/hud.ts',import.meta.url),'utf8')
  const split=readFileSync(new URL('../src/split-hud.ts',import.meta.url),'utf8')
  assert.match(hud,/<div class="hud-notices"><\/div>\n      <\/div>\n      \$\{lapNote\(true\)\}/)
  assert.match(split,/data-device><\/span><\/div>\n    \$\{lapNote\(false\)\}/)
})
