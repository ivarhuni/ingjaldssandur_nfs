import assert from 'node:assert/strict'
import test from 'node:test'
import { leaveWorld, placeEar } from '../src/ear'
import { festive, heard, type Festive } from '../src/festive'
import { showStrips, valleyStrips } from '../src/valley-strips'

const rig = () => {
  const played:{name:string, t:number, gain:number, pan:number, cut?:number}[] = [], ducks:number[] = []
  const s = {valley:{play:(_:unknown, t:number, name:string, gain:number, pan:number, _rate:number, cut?:number) => { played.push({name, t, gain, pan, cut}) }}, duckMusic:(t:number) => { ducks.push(t) }} as never
  return {played, ducks, s}
}

test('a shell is seen first and heard late, duller and softer the further away, on its own side', () => {
  const from = {x:0, y:2, z:0, rightX:1, rightZ:0}, near = heard({x:60, y:30, z:-60}, from), far = heard({x:-200, y:90, z:-200}, from)
  assert.ok(near.late > .15 && near.late < .3 && far.late > .75)
  assert.ok(near.gain > far.gain * 1.4 && far.gain > .4, 'the far one still has weight: ' + far.gain)
  assert.ok(near.cut > far.cut * 1.6)
  assert.ok(near.pan > .3 && far.pan < -.3)
})

test('every kind of firework has a strip, the song ducks when it is heard and not when it is seen', () => {
  placeEar(0, 2, 0, 1, 0)
  for (const what of ['peony', 'willow', 'ring', 'heart', 'crackle', 'star'] as const satisfies readonly Festive[]) {
    const {played, ducks, s} = rig(), rings = festive(s, {} as AudioNode, 5, what, {x:0, y:80, z:-170})
    assert.equal(played.length, 1)
    assert.ok(played[0].name in valleyStrips && (showStrips as readonly string[]).includes(played[0].name), what)
    assert.ok(played[0].t > 5.4 && ducks[0] === played[0].t && rings > .9)
  }
  const {played, ducks, s} = rig()
  festive(s, {} as AudioNode, 5, 'mortar', undefined, .4)
  assert.deepEqual([played[0].name, played[0].t, played[0].pan, ducks.length], ['mortar', 5, .4, 0])
  leaveWorld()
})
