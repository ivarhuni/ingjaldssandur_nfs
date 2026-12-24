import assert from 'node:assert/strict'
import test from 'node:test'
import { DriveBank, driveClips, drawDrive, driveRate, takesOf } from '../src/drive-bank'
import { momentary } from '../src/strip'
import { asNode, fakeAudio } from './fake-audio'

const energy = (x:Float32Array, y:Float32Array, sign:number) => x.reduce((sum, v, i) => sum + (v + sign * y[i]) ** 2, 0)

test('every strip is clean, has its own loudness, stands in both ears and starts and ends in silence', () => {
  for (const name of driveClips) for (let take = 0; take < takesOf(name); take++) {
    const {left, right} = drawDrive(name, take), id = name + ' ' + take
    let peak = 0
    for (const x of [left, right]) for (const v of x) { assert.ok(Number.isFinite(v), id); peak = Math.max(peak, Math.abs(v)) }
    assert.ok(peak > .2 && peak <= .9701, id + ' peak ' + peak)
    const lufs = momentary([left, right], driveRate)
    assert.ok(lufs > -24 && lufs < -8, id + ' ' + lufs.toFixed(1) + ' LUFS')
    assert.ok(energy(left, right, -1) > 1e-4 * energy(left, right, 1), id + ' is mono')
    if (name === 'roar') {
      // The seam of the loop is a step like any other.
      let step = 0
      for (let i = 1; i < left.length; i++) step = Math.max(step, Math.abs(left[i] - left[i - 1]))
      assert.ok(Math.abs(left[0] - left.at(-1)!) <= step, 'the loop has a seam')
    } else assert.ok(Math.abs(left[0]) < .05 && Math.abs(left.at(-1)!) < .02, id + ' clicks')
  }
})

test('the bottle has a floor, and a higher tier is a bigger blow', () => {
  const low = (x:Float32Array) => { let y = 0, sum = 0, all = 0; const k = 1 - Math.exp(-2 * Math.PI * 90 / driveRate); for (const v of x) { y += k * (v - y); sum += y * y; all += v * v } return sum / all }
  assert.ok(low(drawDrive('ignite').left) > .15)
  const size = [1, 2, 3].map(tier => { const {left, right} = drawDrive(('launch' + tier) as 'launch1'); return momentary([left, right], driveRate) })
  assert.ok(size[1] > size[0] + 1 && size[2] > size[1] + .5, size.join())
})

test('a strip is drawn once, takes never repeat back to back, and a loop has one voice that ends', t => {
  const {ctx, audio, node} = fakeAudio(t), bank = new DriveBank(audio), out = asNode(node())
  const made = ctx.nodes.length
  for (let i = 0; i < 12; i++) bank.play(out, 0, 'shiftUp')
  const played = ctx.nodes.slice(made).filter(n => n.buffer).map(n => n.buffer)
  assert.equal(played.length, 12)
  assert.ok(new Set(played).size <= takesOf('shiftUp'))
  for (let i = 1; i < played.length; i++) assert.notEqual(played[i], played[i - 1])
  const flame = bank.hold(out, 'roar'), source = ctx.nodes.filter(n => n.loop)
  assert.equal(source.length, 1)
  flame.level(1, 0)
  flame.level(1, .1)
  flame.stop(.2)
  ctx.currentTime = .3
  assert.equal(source[0].running, false)
})
