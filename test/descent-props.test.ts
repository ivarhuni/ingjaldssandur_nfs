import assert from 'node:assert/strict'
import test from 'node:test'
import { bridge, descentWidth } from '../src/descent'
import { brakingDistances, brakingZones, descentPosts, descentSites, descentTurns } from '../src/descent-props'
import { road624 } from '../src/road-624'

test('the timing stage warns of each sharp bend on its outside shoulder', () => {
  for (const { stations, side } of descentTurns) {
    for (const d of stations) {
      assert.ok(-side * road624.at(d).curvature > .006, 'reversed chevron at ' + d)
    }
  }
  const posts = descentPosts(road624)
  for (const [turn] of brakingZones) {
    for (const gap of brakingDistances) {
      assert.ok(posts.every(p => Math.abs(p.distance - (turn - gap)) >= 5))
    }
  }
  for (const junction of [5907, 6233, 7025, 7301, 7883]) {
    assert.ok(posts.every(p => Math.abs(p.distance - junction) >= 12))
  }
})

test('624 switches to short posts in the valley and funnels both sides into the Áin crossing', () => {
  const posts = descentPosts(road624)
  assert.ok(posts.some(p => p.snow))
  assert.ok(posts.some(p => !p.snow))
  assert.ok(posts.every(p => p.snow === (p.distance < 4730)))
  assert.ok(descentSites.every(site => String(site.name) !== 'Áin'), 'no roadside nameplate at Áin')
  const near = posts.filter(p => Math.abs(p.distance - bridge) < 60)
  assert.ok(near.every(p => Math.abs(p.distance - bridge) > 4))
  for (const sign of [-1, 1]) {
    const approach = near.filter(p => sign * (p.distance - bridge) > 0)
      .sort((a, b) => sign * (a.distance - b.distance))
    assert.ok(approach.length >= 3)
    approach.forEach(({ offset, distance }, i) => {
      assert.ok(offset >= descentWidth(distance) / 2 + .5)
      assert.ok(i === 0 || offset > approach[i - 1].offset)
    })
  }
})

test('the lower stage keeps straight stretches free of permanent posts', () => {
  const rows = descentPosts(road624)
  for (const {distance, snow} of rows) {
    if (snow || Math.abs(distance - bridge) <= 54) continue
    assert.ok(Math.abs(road624.at(distance).curvature) > .003)
  }
  const lower = rows.filter(post => !post.snow)
  assert.equal(lower.length,14)
  assert.ok(lower.every(post => Math.abs(post.distance - bridge) >= 24))
})
