import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor, makeTune } from '../src/cars'
import { changePart, options, paintStrip, partId, partLabel, partRail, partStrip, slotNames, slots } from '../src/garage'
import { setLanguage } from '../src/i18n'
import { liveryColors, palette } from '../src/profile'

test('every available part has a direct, named control and a distinct drawing',t=>{
  t.after(()=>setLanguage('en'))
  for(const language of ['is','en'] as const) {
    setLanguage(language)
    for(const car of cars) {
      const tune=makeTune(car)
      const html=partRail(car,tune,'←','→')
      const available=slots.filter(slot=>slot!=='cab'||isTractor(car))
      assert.deepEqual([...html.matchAll(/data-act="(\w+)"/g)].map(m=>m[1]),available)
      assert.equal(new Set(html.match(/<svg.*?<\/svg>/g)).size,available.length)
      for(const slot of available) {
        const name=partLabel(car,slot,partId(tune,slot))
        assert.ok(html.includes('aria-label="'+slotNames[slot]+' · '+name+'"'))
      }
      assert.deepEqual(tune,makeTune(car))
    }
  }
})

test('each illustrated choice fits the displayed part from any starting choice',()=>{
  for(const car of cars) for(const slot of slots) {
    const tune=makeTune(car)
    const ids=options(car,slot)
    for(let from=0;from<ids.length;from++) {
      const choices=[...partStrip(car,tune,slot).matchAll(/data-delta="(-?\d+)" aria-label="([^"]+)" aria-pressed="(true|false)"/g)]
      assert.equal(choices.length,ids.length)
      choices.forEach(([,delta,name,pressed],to)=>{
        const preview={...tune}
        changePart(car,preview,slot,Number(delta))
        assert.equal(partId(preview,slot),ids[to])
        assert.equal(name,partLabel(car,slot,ids[to]))
        assert.equal(pressed,String(partId(tune,slot)===ids[to]))
      })
      changePart(car,tune,slot,1)
    }
  }
})

test('the swatches keep the factory colour, label each choice and mark the current paint',()=>{
  for(const car of cars) for(const key of ['accent','paint'] as const) {
    if(key==='paint' && isTractor(car)) continue
    const colors=key==='accent'?liveryColors(car):[...new Set([car.paint,...palette])]
    for(const [i,current] of colors.entries()) {
      const strip=paintStrip(key,colors,current)
      const chips=[...strip.matchAll(/data-delta="(-?\d+)" aria-pressed="(true|false)"\s+aria-label="([^"]+)"/g)]
      assert.equal(chips.length,colors.length)
      assert.equal(chips.filter(c=>c[2]==='true').length,1)
      assert.equal(chips[i][2],'true')
      assert.deepEqual(chips.map(c=>Number(c[1])),colors.map((_,j)=>j-i))
      assert.ok(strip.includes('--paint:'+colors[0]))
    }
  }
})
