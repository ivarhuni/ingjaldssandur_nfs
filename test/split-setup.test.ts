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

test('split setup offers one picker, five directional choices and a start button in focus order',()=>{
  const html=splitSetup(first,mazda,second,tractor)
  const buttons=[...html.matchAll(/<button[^>]* data-act="([^"]+)"([\s\S]*?)<\/button>/g)]
  assert.deepEqual(buttons.map(b=>b[1]),['split-driver1','split-wind1','split-car1','split-driver2','split-wind2','split-car2','split-go'])
  for(const [,action,body] of buttons) {
    const cycle=action!=='split-driver1'&&action!=='split-go'
    assert.equal(body.includes('data-cycle="true"'),cycle)
    assert.deepEqual([...body.matchAll(/data-delta="([^"]+)"/g)].map(m=>m[1]),cycle?['-1','1']:[])
  }
  assert.match(buttons[0][2],/data-face="aron"/)
  assert.match(buttons[2][2],/Mazda CX-30/)
  assert.match(buttons[3][2],/data-face="joi"/)
  assert.match(buttons[5][2],/Massey Ferguson 135 Superstock/)
})

test('each language identifies the two screen halves and keyboard assignments with independent plates',()=>{
  for(const lang of ['is','en'] as const){
    setLanguage(lang)
    const html=splitSetup({...first,plate:'Áin 624'},mazda,{...second,plate:'<script>bad</script>'},tractor,'stack')
    assert.ok(html.includes(lang==='is'?'Leikmaður 1 · Efri hluti':'Player 1 · Top half'))
    assert.ok(html.includes(lang==='is'?'Leikmaður 2 · Neðri hluti':'Player 2 · Bottom half'))
    assert.ok(html.includes(lang==='is'?'Hefja keppni':'Start race'))
    assert.match(html,/P1<\/b> <kbd>WASD<\/kbd> <b>P2<\/b> <kbd[^>]*>← ↑ ↓ →/)
    assert.match(html,/Aron Máni · Áin 624/)
    assert.doesNotMatch(html,/<script>/)
  }
})

// Design section 6, test 15: the seat labels and the layout row follow the layout.
test('15: seat labels name the left and right sides in side by side and dynamic, in both languages',()=>{
  for(const [lang,left,right,top] of [['is','Vinstra megin','Hægra megin','Efri hluti'],['en','Left side','Right side','Top half']] as const) {
    setLanguage(lang)
    for(const layout of ['side','dynamic'] as const) {
      const html=splitSetup(first,mazda,second,tractor,layout)
      assert.ok(html.includes((lang==='is'?'Leikmaður 1 · ':'Player 1 · ')+left))
      assert.ok(html.includes((lang==='is'?'Leikmaður 2 · ':'Player 2 · ')+right))
      assert.ok(!html.includes(top))
    }
    assert.ok(splitSetup(first,mazda,second,tractor,'stack').includes(top))
    // No layout given: side by side, the new default.
    assert.ok(splitSetup(first,mazda,second,tractor).includes(left))
  }
  // The row the menu hands in sits under the seats, before Start race.
  const html=splitSetup(first,mazda,second,tractor,'dynamic','<button data-act="split-layout">row</button>')
  assert.ok(html.indexOf('data-act="split-car2"')<html.indexOf('data-act="split-layout"'))
  assert.ok(html.indexOf('data-act="split-layout"')<html.indexOf('data-act="split-go"'))
  assert.match(html,/class="split-layout-picture"[^>]*data-layout="dynamic"/)
  setLanguage('is')
})
