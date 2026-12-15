import test from 'node:test'
import assert from 'node:assert/strict'
import { cars, isTractor, makeTune } from '../src/cars'
import { availableRims, readParts } from '../src/parts'
import { readProfile } from '../src/profile'
import { slots, options, partId, changePart, partLabel, partDetail, paintSample } from '../src/garage'
import { performance } from '../src/performance'

test('only Masseys can fit a cab and every saved build remembers its choice independently', () => {
  const factory=readProfile(null)
  const settings=readProfile(null)
  for (const car of cars) {
    const tune=settings.tunes[car.id]
    const original=makeTune(car)
    changePart(car,tune,'cab',1)
    if (!isTractor(car)) {
      assert.deepEqual(options(car,'cab'),[])
      assert.equal('cab' in readParts(car,{cab:'retro'}),false)
      assert.deepEqual(tune,original)
      continue
    }
    const retro=car.id==='massey' || car.id==='massey-rod'
    assert.equal(original.cab,retro?'retro':'glazed')
    assert.equal(tune.cab,retro?'glazed':'retro')
    assert.deepEqual(performance(tune),performance(original))
    for (const cab of [undefined,null,'unknown','__proto__',['retro'],1]) {
      const raw=JSON.stringify({tunes:{[car.id]:{cab,paint:'#127459',nitrous:'twin'}}})
      assert.deepEqual(readProfile(raw).tunes[car.id],{...factory.tunes[car.id],nitrous:'twin'})
    }
  }
  assert.deepEqual(readProfile(JSON.stringify(settings)).tunes,settings.tunes)
})

test('legacy garage builds retain their wing switch and inherit factory hardware', () => {
  const p = readProfile(JSON.stringify({ tunes: { cx30: { wing:false, neon:false, kit:'turbo', paint:'#127459' } } }))
  assert.deepEqual(p.tunes.cx30, { ...makeTune(cars[0]), wing:false, neon:false, kit:'turbo', paint:'#127459' })
  assert.equal(p.tunes.cx30.nitrous, 'single')
  assert.equal(p.tunes.cx30.rim, 'stock')
  assert.equal(p.tunes.massey.paint, cars.find(c => c.id === 'massey')!.paint)
})

test('all builds remember their own parts and keep tractor bodywork red', () => {
  const p = readProfile(null)
  for (const [i, car] of cars.entries()) {
    const options = availableRims(car)
    Object.assign(p.tunes[car.id], { spoiler:'gt', rim:options[i%options.length], finish:'polished',
      tyres:i%2?'gravel':'slick', nitrous:i%3?'shot':'drift' })
  }
  const q = readProfile(JSON.stringify(p))
  assert.deepEqual(q.tunes, p.tunes)
  for (const car of cars.filter(isTractor)) {
    const bad = { ...p.tunes[car.id], paint:'#127459', rim:'clover' }
    const saved = readProfile(JSON.stringify({tunes:{[car.id]:bad}})).tunes[car.id]
    assert.equal(saved.paint,car.paint)
    assert.equal(saved.rim,'stock')
    assert.equal(saved.finish,'polished')
  }
})

test('reject corrupt or unknown part IDs independently without discarding valid choices', () => {
  const car = cars[0]
  const corrupt = JSON.parse('{"spoiler":"__proto__","rim":[],"finish":"bronze","tyres":{},"nitrous":"unlimited"}')
  assert.deepEqual(readParts(car, corrupt), {...readParts(car), finish:'bronze'})
  assert.equal(makeTune(car).paint, '#ac0922')
})

test('each garage row cycles through unique visible choices and returns to its start in either direction', () => {
  for (const car of cars) {
    const tune = makeTune(car)
    assert.doesNotMatch(paintSample(tune.accent),/undefined/)
    if(!isTractor(car)) assert.doesNotMatch(paintSample(tune.paint),/undefined/)
    for (const slot of slots) for(const direction of [1,-1]) {
      const seen = new Set<string>()
      const count = options(car,slot).length
      for(let i=0;i<count;i++) {
        const id = partId(tune,slot)
        const title = partLabel(car,slot,id)
        assert.ok(title)
        assert.ok(!seen.has(title),car.id+' repeats '+title)
        assert.ok(!partDetail(car,tune,slot).includes('undefined'))
        seen.add(title)
        changePart(car,tune,slot,direction)
      }
      assert.deepEqual(tune,makeTune(car))
    }
  }
})
