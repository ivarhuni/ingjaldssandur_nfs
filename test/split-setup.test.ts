import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { cars } from '../src/cars'
import { driverById } from '../src/drivers'
import { setLanguage } from '../src/i18n'

// The renderer imports its stylesheet through Vite.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {splitSetup}=await import('../src/split-setup')
const first=driverById('aron'),second=driverById('joi')
const mazda=cars.find(c=>c.id==='cx30')!,tractor=cars.find(c=>c.id==='massey-super')!

test('split setup offers one picker, three directional choices and a start button in focus order',()=>{
  const html=splitSetup(first,mazda,second,tractor)
  const buttons=[...html.matchAll(/<button[^>]* data-act="([^"]+)"([\s\S]*?)<\/button>/g)]
  assert.deepEqual(buttons.map(b=>b[1]),['split-driver1','split-car1','split-driver2','split-car2','split-go'])
  for(const [,action,body] of buttons) {
    const cycle=action!=='split-driver1'&&action!=='split-go'
    assert.equal(body.includes('data-cycle="true"'),cycle)
    assert.deepEqual([...body.matchAll(/data-delta="([^"]+)"/g)].map(m=>m[1]),cycle?['-1','1']:[])
  }
  assert.match(buttons[0][2],/data-face="aron"/)
  assert.match(buttons[1][2],/Mazda CX-30/)
  assert.match(buttons[2][2],/data-face="joi"/)
  assert.match(buttons[3][2],/Massey Ferguson 135 Superstock/)
})

test('each language identifies the two screen halves and keyboard assignments with independent plates',()=>{
  for(const lang of ['is','en'] as const){
    setLanguage(lang)
    const html=splitSetup({...first,plate:'Áin 624'},mazda,{...second,plate:'<script>bad</script>'},tractor)
    assert.ok(html.includes(lang==='is'?'Leikmaður 1 · Efri hluti':'Player 1 · Top half'))
    assert.ok(html.includes(lang==='is'?'Leikmaður 2 · Neðri hluti':'Player 2 · Bottom half'))
    assert.ok(html.includes(lang==='is'?'Hefja keppni':'Start race'))
    assert.match(html,/P1<\/b> <kbd>WASD<\/kbd> <b>P2<\/b> <kbd[^>]*>← ↑ ↓ →/)
    assert.match(html,/Aron Máni · Áin 624/)
    assert.doesNotMatch(html,/<script>/)
  }
})
