import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor, makeTune } from '../src/cars'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { bodyRail, carStrip, changePart, kitStrip, neonStrip, options, paintStrip, partId, partLabel, partRail, partStrip, slotNames, slots } from '../src/garage'
import { setLanguage } from '../src/i18n'
import { liveryColors, palette } from '../src/profile'

const pictures=(html:string)=>[...html.matchAll(/<img src="([^"]+)"|<svg.*?<\/svg>/g)].map(m=>m[1] ?? m[0])
const onDisk=(html:string)=>{ for(const [,url] of html.matchAll(/<img src="([^"]+)"/g)) assert.ok(existsSync(fileURLToPath(url)),url) }

test('every available part has a direct, named control and a distinct picture',t=>{
  t.after(()=>setLanguage('en'))
  for(const language of ['is','en'] as const) {
    setLanguage(language)
    for(const car of cars) {
      const tune=makeTune(car)
      const html=partRail(car,tune)
      const available=slots.filter(slot=>slot!=='cab'||isTractor(car))
      assert.deepEqual([...html.matchAll(/data-act="(\w+)"/g)].map(m=>m[1]),available)
      assert.equal(new Set(pictures(html)).size,available.length)
      onDisk(html+bodyRail(car,tune))
      assert.equal(bodyRail(car,tune).includes('data-act="paint"'),!isTractor(car))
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
      const shown=partStrip(car,tune,slot)
      onDisk(shown)
      assert.equal(new Set(pictures(shown)).size,ids.length,car.id+' '+slot)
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

test('vehicles, kits and lights lie along the bottom as pictures, the chosen one marked once',()=>{
  const tunes=Object.fromEntries(cars.map(car=>[car.id,makeTune(car)])) as Record<(typeof cars)[number]['id'],ReturnType<typeof makeTune>>
  for(const car of cars) {
    const row=carStrip(cars,car,tunes)
    onDisk(row)
    assert.deepEqual([...row.matchAll(/data-delta="(-?\d)"/g)].map(m=>Number(m[1])),[-3,-2,-1,0,1,2,3])
    assert.equal(new Set(pictures(row)).size,7)
    for(const kit of ['street','rally','turbo'] as const) {
      const html=kitStrip(car,{...tunes[car.id],kit})
      onDisk(html)
      assert.match(html,new RegExp('data-delta="0"[^>]+aria-pressed="true"'))
      assert.equal(html.match(/aria-pressed="true"/g)?.length,1)
    }
  }
  for(const neon of [true,false]) assert.match(neonStrip({...makeTune(cars[0]),neon}),/data-delta="0"[^>]+aria-pressed="true"/)
})
