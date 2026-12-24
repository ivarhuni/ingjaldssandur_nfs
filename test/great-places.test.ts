import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { trickPlaces, type TrickPlace } from '../src/race-tricks'
import { posePieceAt } from '../src/set-piece-director'
import { makePiecePose, pieceKinds } from '../src/set-piece'
import { trickHalf } from '../src/trick-deck'
import { makeTrickArt, placeBudget } from '../src/trick-art'
import { makeTrackFrame, racingTracks } from '../src/tracks'
import type { Track } from '../src/types'

activateGraphics({quality: 'high'})

// The great places as they are built, against the road that is driven through
// them: every wheel on the deck, nothing in the way of a car or its lens.

const places = racingTracks.flatMap(track => trickPlaces(track).map(place => ({track, place})))
const day = {light: 'day', winter: false, prizes: 'all'} as const

function art(track: Track, place: TrickPlace) {
  const made = makeTrickArt(track, [place.spec], day), meshes: T.Mesh[] = []
  made.root.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
  return {made, meshes, built: meshes.find(m => m.geometry.userData.runs && !m.name.startsWith('Cod · '))!}
}

/** The triangles of the close copy, by place, for short rays. */
function solid(mesh: T.Mesh) {
  const position = mesh.geometry.attributes.position, index = mesh.geometry.index!, [first, count] = mesh.geometry.userData.runs.near as [number, number]
  const n = count / 3, middle = new Float32Array(3 * n), reach = new Float32Array(n), [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  const corners = (i: number) => { [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, index.getX(first + 3 * i + k))) }
  for (let i = 0; i < n; i++) {
    corners(i)
    const m = new T.Vector3().add(a).add(b).add(c).divideScalar(3)
    m.toArray(middle, 3 * i)
    reach[i] = Math.max(m.distanceTo(a), m.distanceTo(b), m.distanceTo(c))
  }
  const hit = new T.Vector3()
  return (from: T.Vector3, near: number) => {
    const list: number[] = []
    for (let i = 0; i < n; i++) if ((middle[3 * i] - from.x) ** 2 + (middle[3 * i + 1] - from.y) ** 2 + (middle[3 * i + 2] - from.z) ** 2 < (near + reach[i]) ** 2) list.push(i)
    return (origin: T.Vector3, way: T.Vector3, far: number) => {
      const ray = new T.Ray(origin, way)
      let best = Infinity
      for (const i of list) { corners(i); if (ray.intersectTriangle(a, b, c, false, hit)) best = Math.min(best, hit.distanceTo(origin)) }
      return best <= far ? best : undefined
    }
  }
}

function car(track: Track, d: number, lane: number) {
  const frame = track.at(d, makeTrackFrame()), out = makePiecePose()
  posePieceAt(track, d, lane, 40, frame, out)
  const {forward, right} = frame, up = right.clone().cross(forward).normalize()
  return {here: frame.position.clone().addScaledVector(right, lane), forward, right, up, out}
}

test('each place is one draw for what is built and one for the water, inside its own measure', () => {
  for (const {track, place} of places) {
    const {meshes, built, made} = art(track, place)
    assert.ok(meshes.length <= placeBudget.draws, place.id + ' ' + meshes.map(m => m.name))
    const {near, far} = built.geometry.userData.runs as Record<'near' | 'far', [number, number]>
    console.log(place.id, 'near', near[1] / 3, 'far', far[1] / 3)
    assert.ok(near[1] / 3 <= placeBudget.near, place.id + ' near ' + near[1] / 3)
    assert.ok(far[1] / 3 <= placeBudget.far, place.id + ' far ' + far[1] / 3)
    assert.equal(made.root.children[0].userData.piece, place.spec.id)
    assert.ok(Array.from(built.geometry.attributes.position.array).every(Number.isFinite), place.id)
  }
})

test('a car and its lens go through every place without touching anything, and the wheels stand on it', () => {
  for (const {track, place} of places) {
    const near = solid(art(track, place).built), half = trickHalf(track), bad: string[] = [], {start, span} = place.spec
    let touched = 0
    for (let u = .012; u < .99; u += .0165) {
      const d = start + u * span, rays = near(car(track, d, 0).here, 24)
      for (const lane of [-(track.width / 2 - .4), 0, track.width / 2 - .4]) {
        const {here, up, right, forward, out} = car(track, d, lane), body = here.clone().addScaledVector(up, .95)
        const say = (what: string) => bad.push(place.style + ' u ' + u.toFixed(2) + ' lane ' + lane.toFixed(1) + ' ' + what)
        for (const [name, way, far] of [['left', right.clone().negate(), 1.05], ['right', right, 1.05], ['roof', up, 1.9], ['nose', forward, 2.6], ['tail', forward.clone().negate(), 2.6]] as const) {
          const hit = rays(body, way, far)
          if (hit !== undefined) say(name + ' ' + hit.toFixed(2))
        }
        // Between two planks there is a gap as wide as a finger: a wheel is wider.
        const down = [0, .07].map(s => rays(here.clone().addScaledVector(up, 1).addScaledVector(forward, s), up.clone().negate(), 1.6)).filter(h => h !== undefined)
        const under = down.length ? Math.min(...down) : undefined
        if (out.airborne ? under !== undefined && under < .9 : under !== undefined && Math.abs(under - 1) > .07) say('wheels ' + under!.toFixed(2))
        if (!out.airborne && under !== undefined) touched++
        if (!out.airborne && place.style !== 'cod' && u > .08 && u < .92 && under === undefined) say('no deck')
        // A tractor's cab and a van's roof reach higher in the middle lanes.
        const tall = rays(here.clone().addScaledVector(up, 1), up, 2.7)
        if (tall !== undefined) say('cab ' + tall.toFixed(2))
      }
      assert.ok(half > track.width / 2)
    }
    assert.ok(touched > 10, place.id)
    assert.deepEqual(bad.slice(0, 24), [], place.id + ' · ' + bad.length)
  }
})

test('the lens has a clear line to the car all the way', () => {
  for (const {track, place} of places.filter(p => p.place.style !== 'cod')) {
    const near = solid(art(track, place).built), bad: string[] = [], {spec} = place
    const kind = pieceKinds[spec.kind]
    assert.ok(kind.pose)
    for (let u = .05; u < .96; u += .02) for (const lane of [-4, 0, 4]) {
      const d = spec.start + u * spec.span, {here, up} = car(track, d, lane)
      const eye = new T.Vector3(), target = new T.Vector3(), above = new T.Vector3(0, 1, 0)
      const back = car(track, d - 8.6, lane)
      eye.copy(back.here).addScaledVector(back.up, 3.5); target.copy(here); above.copy(back.up)
      const body = here.clone().addScaledVector(up, .8), sight = body.sub(eye), far = sight.length()
      const hit = near(here, 16)(eye, sight.normalize(), far - .4)
      if (hit !== undefined) bad.push(place.style + ' u ' + u.toFixed(2) + ' lane ' + lane + ' ' + hit.toFixed(1))
    }
    assert.deepEqual(bad.slice(0, 20), [], place.id + ' · ' + bad.length)
  }
})

test('the plain copy for Low stands as well', t => {
  activateGraphics({quality: 'low'})
  t.after(() => activateGraphics({quality: 'high'}))
  for (const {track, place} of places) {
    const {built} = art(track, place), {near, far} = built.geometry.userData.runs as Record<'near' | 'far', [number, number]>
    assert.deepEqual(near, far)
    assert.ok(far[1] / 3 <= placeBudget.far, place.id + ' ' + far[1] / 3)
  }
})
