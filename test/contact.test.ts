import assert from 'node:assert/strict'
import test from 'node:test'
import { cars } from '../src/cars'
import { graze, makeTouch, massOf, settle, touch, tune, type Shell } from '../src/contact'
import { rules } from '../src/rules'
import type { Car } from '../src/types'

const shell = (id:Car['id'], over:Partial<Shell> = {}):Shell => ({car:cars.find(c => c.id === id)!, halfWidth:.95, halfLength:2.2, wind:1, distance:0, lateral:0, speed:40, sideSpeed:0, steer:0, spin:0, spinRate:0, sore:0, pushed:0, dizzy:0, shoved:0, contain:x => Math.max(-6, Math.min(6, x)), ...over})
const blank = makeTouch
/** What moves, forwards and sideways. */
const energy = (...cars:Shell[]) => cars.reduce((sum, c) => sum + .5 * massOf(c.car) * (c.speed ** 2 + c.sideSpeed ** 2), 0)
const nobody = () => false

test('cars touch by the second rules, and all else runs by the first', () => assert.deepEqual(rules, {version:1, corner:1, contact:2}))

test('a push from behind is a billiard ball: he gets what you lose, and both make way', () => {
  const rear = shell('cx30', {distance:-4.3, speed:50, steer:.6}), front = shell('cx30'), t = touch(rear, front, -4.3, 1.8, .1, 1 / 120, nobody, blank())
  assert.equal(t.kind, 'tail')
  const lost = 50 - rear.speed, given = front.speed - 40
  assert.ok(lost > 4 && lost <= tune.most + 1e-9, 'at most nineteen kilometres an hour, however hard: ' + lost)
  assert.ok(Math.abs(given - lost) < 1e-9, given + ' ' + lost)
  assert.equal(t.shove, 1)
  assert.ok(rear.sideSpeed > .8 && front.sideSpeed < -.8, 'the one behind goes where he steers')
})

test('no touch makes speed out of nothing, whoever meets whom and however they meet', () => {
  const ids = ['cx30', 'massey', 'motorbike', 'lundi', 'volvo', 'rover'] as const
  let seed = 7
  const lot = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  for (let i = 0; i < 20000; i++) {
    const a = shell(ids[Math.floor(lot() * 6)], {speed:60 * lot(), sideSpeed:12 * lot() - 6, lateral:4 * lot() - 2, sore:lot() < .5 ? 0 : 5 * lot()})
    const b = shell(ids[Math.floor(lot() * 6)], {speed:60 * lot(), sideSpeed:12 * lot() - 6, lateral:4 * lot() - 2, pushed:lot() < .5 ? 0 : 9 * lot()})
    const gap = 8 * lot() - 4, before = energy(a, b), forwards = massOf(a.car) * a.speed + massOf(b.car) * b.speed
    touch(a, b, gap, 1.9 * lot(), 4 * lot(), 1 / 120, nobody, blank())
    assert.ok(energy(a, b) <= before + 1e-6, i + ': ' + before + ' became ' + energy(a, b))
    assert.ok(massOf(a.car) * a.speed + massOf(b.car) * b.speed <= forwards + 1e-6, String(i))
  }
})

test('two of the same kind get the same out of it, whichever of them is the first in the list', () => {
  const one = [shell('cx30', {speed:52, lateral:.4}), shell('cx30', {speed:41})] as const, other = [shell('cx30', {speed:41}), shell('cx30', {speed:52, lateral:.4})] as const
  touch(one[0], one[1], -4.2, 1.5, .2, 1 / 120, nobody, blank())
  touch(other[0], other[1], 4.2, 1.5, .2, 1 / 120, nobody, blank())
  assert.deepEqual([one[0].speed, one[1].speed, one[0].sideSpeed, one[1].sideSpeed], [other[1].speed, other[0].speed, other[1].sideSpeed, other[0].sideSpeed])
})

test('a hard hit spins the lighter one once round, and then not again for six seconds', () => {
  const hit = (rear:Shell, front:Shell) => touch(rear, front, -4.2, 1.8, .1, 1 / 120, nobody, blank()).whirl
  const tractor = shell('massey', {speed:52}), small = shell('lundi', {speed:41})
  assert.equal(hit(tractor, small), 2)
  tractor.speed = 52; small.speed = 41; tractor.sore = small.pushed = 0
  assert.equal(hit(tractor, small), 0, 'he is still dizzy')
  assert.equal(hit(shell('lundi', {speed:56}), shell('massey', {speed:40})), 1, 'who runs into a tractor goes round himself')
  assert.equal(hit(shell('cx30', {speed:45}), shell('cx30', {speed:41})), 0, 'a nudge spins nobody')
  assert.equal(hit(shell('massey', {speed:14}), shell('lundi', {speed:3})), 0, 'nor does anything at a walk')
})

test('a tractor carries a small car along on its bumper', () => {
  const tractor = shell('massey', {speed:40, distance:-4.2}), small = shell('lundi', {speed:37.5})
  for (let i = 0; i < 120; i++) {
    small.speed -= 5 / 120          // he brakes
    touch(tractor, small, -4.2, 1.8, .1, 1 / 120, nobody, blank())
    settle(tractor, 1 / 120); settle(small, 1 / 120)
  }
  assert.ok(small.speed > 34 && !small.sideSpeed, small.speed + ' ' + small.sideSpeed)
})

test('one second of touching takes nineteen kilometres an hour at the most, whoever is hit', () => {
  const bike = shell('motorbike', {distance:-4, speed:55}), tractor = shell('massey', {speed:20})
  let seconds = 0
  for (; seconds < .5; seconds += 1 / 120) {
    touch(bike, tractor, -4, 1.8, .1, 1 / 120, nobody, blank())
    settle(bike, 1 / 120); settle(tractor, 1 / 120)
  }
  assert.ok(55 - bike.speed <= tune.most * 1.5 + 1e-9, String(55 - bike.speed))
  assert.ok(tractor.speed - 20 <= 9.5 * 1.5 + 1e-9, String(tractor.speed))
  assert.ok(Math.abs(tractor.spin) <= .8)
})

test('a tractor stays where it is and a small car moves, and a rail hands the shove back', () => {
  const tractor = shell('massey', {lateral:0}), small = shell('lundi', {lateral:1.7})
  touch(tractor, small, .4, .2, 3, 1 / 120, nobody, blank())
  assert.ok(small.lateral - 1.7 > 1.9 * -tractor.lateral, small.lateral + ' ' + tractor.lateral)
  const wall = shell('lundi', {lateral:6}), big = shell('massey', {lateral:4.3})
  // Over a few ticks, so that nobody jumps to the side.
  for (let i = 0, left = .2; i < 8; i++, left = 4.5 - wall.lateral + big.lateral - 2.6) if (left > 0) touch(big, wall, .4, left, 3, 1 / 120, nobody, blank())
  assert.equal(wall.lateral, 6)
  assert.ok(Math.abs(big.lateral - 4.1) < .01, String(big.lateral))
  assert.ok(massOf(tractor.car) > massOf(small.car))
})

test('a nose against the rear wheel swings the tail, and a helped car only wobbles', () => {
  const swing = (helped:boolean) => {
    const front = shell('cx30', {distance:2.6}), rear = shell('cx30', {lateral:1.8, sideSpeed:-3})
    assert.equal(touch(front, rear, 2.6, .1, 1.8, 1 / 120, c => helped && c === front, blank()).kind, 'swing')
    let most = 0
    for (let i = 0; i < 360; i++) { settle(front, 1 / 120, helped); most = Math.max(most, Math.abs(front.spin)) }
    assert.ok(Math.abs(front.spin) < .02, 'and it is over in three seconds')
    return most
  }
  const free = swing(false), child = swing(true)
  assert.ok(free > .12 && child < .5 * free && child <= .24, free + ' ' + child)
})

test('a rail takes what was aimed at it and lets the car slide on', () => {
  const brush = shell('cx30', {speed:50, sideSpeed:.8, lateral:6}), hard = shell('cx30', {speed:50, sideSpeed:7, lateral:6})
  graze(brush, 1, false, 1 / 120, 1)
  graze(hard, 1, false, 1 / 120, 1)
  assert.ok(50 - brush.speed < .05)
  assert.ok(50 - hard.speed > 1 && 50 - hard.speed < 3)
  assert.ok(hard.sideSpeed < 0 && hard.spinRate < 0, 'the nose comes round along the rail')
})
