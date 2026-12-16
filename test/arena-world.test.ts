import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ArenaWorld, bounce, penetration } from '../src/arena-world'
import { maxUnits, propClasses, siteExtent, townPlan, townUnits, unitSize, wallNormal } from '../src/arena-town-plan'

const world = new ArenaWorld()
const carRadius = 1.03

test('the tyre-wall octagon is 80 m across the flats and fits inside the festival deck', () => {
  assert.equal(townPlan.apothem * 2, 80)
  const corner = townPlan.apothem / Math.cos(Math.PI / 8) + townPlan.wallThickness
  assert.ok(corner < 74, 'the walled town stays inside the 74 m deck')
  const walls = townPlan.solids.filter(s => s.kind === 'tyreWall')
  assert.equal(walls.length, 8)
  for (const [n, wall] of walls.entries()) {
    assert.equal(wall.shape.kind, 'box')
    if (wall.shape.kind !== 'box') continue
    const { x, z } = wallNormal(n)
    // three's rotation.y maps the wall's local +z (its thickness) onto the outward normal.
    assert.ok(Math.abs(Math.sin(wall.shape.yaw) - x) < 1e-9 && Math.abs(Math.cos(wall.shape.yaw) - z) < 1e-9)
    assert.ok(Math.abs(wall.shape.x * x + wall.shape.z * z - townPlan.apothem - townPlan.wallThickness / 2) < 1e-9)
  }
})

test('a car driven flat out at any heading never leaves the octagon and bounces off the wall', () => {
  for (let k = 0; k < 64; k++) {
    const a = k * Math.PI / 32, body = { x: 0, z: 0, vx: 36 * Math.sin(a), vz: -36 * Math.cos(a) }
    let bonks = 0
    for (let t = 0; t < 600; t++) {
      // Keep pushing outward so the wall is tested under load, not just once.
      body.vx += Math.sin(a) * 30 / 120; body.vz -= Math.cos(a) * 30 / 120
      body.x += body.vx / 120; body.z += body.vz / 120
      bonks += world.collide(body, carRadius).filter(c => c.speed > 2).length
      for (let n = 0; n < 8; n++) {
        const w = wallNormal(n)
        assert.ok(body.x * w.x + body.z * w.z <= townPlan.apothem - carRadius + 1e-9)
      }
    }
    assert.ok(bonks >= 1, 'heading ' + k + ' bounced off a solid or the tyre wall')
  }
})

test('solids push a car out along the contact normal with the bonk restitution', () => {
  const circle = { kind: 'circle' as const, x: 0, z: 0, r: 1, height: 1 }
  const hit = penetration(circle, 1.5, 0, 1)!
  assert.deepEqual([hit.nx, hit.nz], [1, 0])
  assert.ok(Math.abs(hit.depth - .5) < 1e-12)
  // A rotated box: local +x of yaw pi/2 runs along world -z.
  const wall = { kind: 'box' as const, x: 0, z: 0, hx: 3, hz: .5, yaw: Math.PI / 2, height: 1 }
  assert.equal(penetration(wall, 0, 4.1, 1), null, 'past the end of the long side')
  assert.ok(penetration(wall, 0, 3.5, 1), 'the long side runs along z')
  assert.equal(penetration(wall, 1.6, 0, 1), null, 'clear of the thin side')
  const side = penetration(wall, 1.2, 0, 1)!
  assert.ok(Math.abs(side.nx - 1) < 1e-9 && Math.abs(side.depth - .3) < 1e-9)
  const inside = penetration(wall, .1, 0, 1)!
  assert.ok(Math.abs(inside.nx - 1) < 1e-9 && Math.abs(inside.depth - 1.4) < 1e-9)

  const tanker = townPlan.solids.find(s => s.id === 'dairy-tanker')!
  if (tanker.shape.kind !== 'box') throw new Error('tanker is a box')
  const body = { x: tanker.shape.x - tanker.shape.hx - .9, z: tanker.shape.z, vx: 10, vz: 0 }
  const contacts = world.collide(body, carRadius)
  assert.equal(contacts.length, 1)
  assert.equal(contacts[0].solid, 'dairy-tanker')
  assert.equal(contacts[0].speed, 10)
  assert.ok(Math.abs(body.vx + 10 * bounce) < 1e-9, 'bounces back at 0.8 of the approach speed')
  assert.ok(Math.abs(body.x - (tanker.shape.x - tanker.shape.hx - carRadius)) < 1e-9)
  // A car sliding along a solid keeps its tangential speed.
  const slide = { x: tanker.shape.x - tanker.shape.hx - .9, z: tanker.shape.z, vx: 0, vz: 7 }
  world.collide(slide, carRadius)
  assert.equal(slide.vz, 7)
})

test('rays stop at the first solid or wall, so shots never pass through', () => {
  const hit = world.ray(0, 0, 1, 0, 100)!
  assert.equal(hit.solid, 'wall-0')
  assert.ok(Math.abs(hit.distance - townPlan.apothem) < 1e-9)
  const tower = townPlan.solids.find(s => s.id === 'post-tower')!
  if (tower.shape.kind !== 'box') throw new Error('box')
  const toward = world.ray(tower.shape.x - 10, tower.shape.z, 1, 0, 100)!
  assert.equal(toward.solid, 'post-tower')
  assert.ok(Math.abs(toward.distance - (10 - tower.shape.hx)) < 1e-9)
  assert.equal(world.ray(tower.shape.x - 10, tower.shape.z, 1, 0, 5), null, 'out of range')
  const bollard = townPlan.solids.find(s => s.id === 'harbour-bollard-0')!
  if (bollard.shape.kind !== 'circle') throw new Error('circle')
  const post = world.ray(bollard.shape.x + 5, bollard.shape.z, -1, 0, 20)!
  assert.equal(post.solid, bollard.id)
  assert.ok(Math.abs(post.distance - (5 - bollard.shape.r)) < 1e-9)
})

test('every prop declares a class, ids are unique and the layout leaves room to drive', () => {
  const props = [...townPlan.solids, ...townPlan.sites, ...townPlan.prizes]
  const ids = new Set(props.map(p => p.id))
  assert.equal(ids.size, props.length)
  for (const p of props) assert.ok(propClasses.includes(p.class), p.id)
  for (const s of townPlan.sites) assert.equal(s.class, 'breakable')
  for (const s of townPlan.solids) assert.equal(s.class, 'solid')
  assert.ok(ids.has(townPlan.conveyor.id), 'the conveyor is a declared solid')
  const units = townUnits()
  assert.ok(units.length >= 200 && units.length <= maxUnits, String(units.length))
  // Sites sit inside the walls, off every solid and apart from each other.
  const gap = 2.4
  for (const [i, s] of townPlan.sites.entries()) {
    const e = siteExtent(s)
    for (const [cx, cz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      assert.ok(world.free(s.x + cx * e.hx, s.z + cz * e.hz, 1.2), s.id + ' corner clear of walls and solids')
    }
    for (const other of townPlan.sites.slice(i + 1)) {
      const f = siteExtent(other)
      const apart = Math.max(Math.abs(s.x - other.x) - e.hx - f.hx, Math.abs(s.z - other.z) - e.hz - f.hz)
      assert.ok(apart >= gap, s.id + ' and ' + other.id + ' leave a lane')
    }
    assert.ok(unitSize[s.kind].h * s.levels <= 3.2)
  }
  for (const p of townPlan.prizes) assert.ok(world.free(p.x, p.z, 2.5), p.id)
})

test('every start slot is free and faces a breakable within reach of a held throttle (G3)', () => {
  assert.equal(townPlan.starts.length, 8)
  for (const s of townPlan.starts) {
    assert.ok(world.free(s.x, s.z, carRadius + 1.5), 'slot ' + s.slot)
    for (const other of townPlan.starts) if (other !== s) assert.ok(Math.hypot(other.x - s.x, other.z - s.z) > 10)
    const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw)
    const ahead = units().filter(u => {
      const x = u.x - s.x, z = u.z - s.z, along = x * fx + z * fz, side = Math.abs(x * fz - z * fx)
      return u.y === 0 && along > 0 && along < 15 && side < u.w / 2 + .5
    })
    assert.ok(ahead.length > 0, 'slot ' + s.slot + ' has a yellow thing straight ahead')
    const near = Math.min(...ahead.map(u => (u.x - s.x) * fx + (u.z - s.z) * fz))
    const wall = world.ray(s.x, s.z, fx, fz, 40)
    assert.ok(!wall || wall.distance > near, 'nothing solid in between')
  }
  function units() { return townUnits() }
})

test('the world is pure: no three.js, presentation or clock', () => {
  for (const name of ['arena-world', 'arena-town-plan']) {
    const source = readFileSync(new URL('../src/' + name + '.ts', import.meta.url), 'utf8')
    const imports = [...source.matchAll(/from '([^']+)'/g)].map(m => m[1])
    assert.ok(imports.every(i => i === './arena-town-plan'), name + ' ' + imports)
    assert.doesNotMatch(source, /Math\.random|Date\.now|performance\./)
  }
})
