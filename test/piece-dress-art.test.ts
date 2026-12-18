import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import * as T from 'three'
import { cars } from '../src/cars'
import { courseLimits, courseTrack } from '../src/course-rules'
import { courseGenerations } from '../src/family-circuits'
import { dressBudgets, makeDressArt, makeRunArt, makeTunnelArt, tunnelCostumes } from '../src/piece-dress-art'
import type { SceneState } from '../src/replay'
import type { ArtContext, PieceArt } from '../src/set-piece'

const day: ArtContext = {light: 'day', winter: false, prizes: 'all'}
const night: ArtContext = {light: 'aurora', winter: true, prizes: 'none'}
const pieces = Object.values(courseGenerations).flatMap(({v5}) => v5 ? v5.pieces
  .filter(spec => spec.kind === 'dress' && (spec.profile === 'tunnel' || spec.profile === 'run'))
  .map(spec => ({track: courseTrack(v5), spec})) : [])
const scene = (distance: number, time = 5, other = distance) => {
  const player = {distance, car: cars[0]}
  return {player, time, racers: [player, {distance: other}]} as SceneState
}

function meshes(art: PieceArt) {
  const found: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = []
  art.root.traverse(node => { if (node instanceof T.Mesh) found.push(node) })
  return found
}

function snapshot(art: PieceArt) {
  const hash = createHash('sha256')
  for (const {geometry} of meshes(art)) for (const name of ['position','normal','color']) {
    const values = geometry.attributes[name].array
    hash.update(new Uint8Array(values.buffer, values.byteOffset, values.byteLength))
  }
  return hash.digest('hex')
}

test('all v5 tunnels and runs tag every draw and stay inside their two festival batches', () => {
  assert.ok(pieces.some(({spec}) => spec.profile === 'run'))
  assert.ok(pieces.some(({spec}) => spec.profile === 'tunnel'))
  for (const {track,spec} of pieces) for (const ctx of [day,night]) {
    const run = spec.profile === 'run'
    const art = (run ? makeRunArt : makeTunnelArt)(track, spec, ctx)
    const budget = run ? dressBudgets.run : dressBudgets.tunnel
    const draws = meshes(art)
    assert.equal(art.root.children[0].userData.piece, spec.id)
    assert.ok(draws.length && draws.length <= budget.draws && budget.draws <= courseLimits.drawsPerPiece, spec.id)
    assert.equal(budget.programs, 0)
    let triangles = 0
    for (const {geometry, material, userData} of draws) {
      assert.equal(userData.piece, spec.id)
      assert.ok(material.isMeshStandardMaterial && material.vertexColors)
      assert.equal(material.side,T.FrontSide)
      assert.equal(material.flatShading,false)
      assert.equal(material.map,null)
      assert.equal(material.onBeforeCompile,T.Material.prototype.onBeforeCompile)
      assert.equal(geometry.groups.length, 0)
      triangles += geometry.index!.count/3
      assert.ok(Number.isFinite(geometry.boundingSphere!.radius))
    }
    assert.ok(triangles > 0 && triangles <= budget.triangles, spec.id+' '+ctx.light+' '+triangles)
  }
})

test('the warm scene keeps its buffers through both seats, Motion off and retry', () => {
  for (const {track,spec} of pieces) {
    const art = makeDressArt(track,[spec],night)
    const ledger = () => meshes(art).map(m => [m.id,m.material.uuid,m.material.version,m.geometry.id,
      ...Object.values(m.geometry.attributes).map(a => a.array.buffer)])
    const initial = snapshot(art), before = ledger()
    const d = spec.start + spec.span*.31
    const first = scene(d,4), second = scene(track.length + d + 40, 4, d)
    art.update(1/60,first,true)
    const a = snapshot(art)
    art.update(0,second,true)
    assert.notEqual(snapshot(art),a,spec.id+' responds to the other view')
    art.update(0,first,true)
    assert.equal(snapshot(art),a,spec.id+' is independent of seat order')
    art.update(0,first,false)
    art.update(1/60,scene(spec.start + spec.span, 15),false)
    assert.equal(snapshot(art),initial,spec.id+' still with Motion off')
    art.update(1/60,second,true)
    art.reset()
    assert.equal(snapshot(art),initial,spec.id+' retry')
    const after = ledger()
    assert.equal(after.length,before.length)
    after.forEach((row,i) => row.forEach((value,j) => assert.equal(value,before[i][j],spec.id)))
  }
})

test('both elf doors clear the entire road before any racer arrives and stay open past the chase camera', () => {
  const {track,spec} = pieces.find(({spec}) => spec.costume === 'elf-hill')!
  const art = makeTunnelArt(track,spec,day)
  const ray = new T.Raycaster()
  for (const s of [spec.start, spec.start+spec.span]) {
    const frame = track.at(s-3)
    const blocked = (x: number) => {
      ray.set(frame.position.clone().addScaledVector(frame.right,x).add(new T.Vector3(0,2,0)),frame.forward)
      ray.far = 6
      return ray.intersectObject(art.root,true).length > 0
    }
    const distant = spec.start-160
    art.update(0,scene(distant),true)
    assert.ok(blocked(2),'the doors close in an empty scene')
    for (const offset of [-65,-5,0,8,25]) {
      art.update(0,scene(distant,5,s+offset+track.length),true)
      for (const x of [-9,-5,0,5,9]) assert.equal(blocked(x),false,'at '+s+' lateral '+x)
    }
    art.update(0,scene(distant),false)
    assert.equal(blocked(2),false)
  }
})

test('the two Álfadalur spans keep separate culling tags and ignore pops', () => {
  const card = courseGenerations.alfadalur.v5!, track = courseTrack(card)
  const tunnels = card.pieces.filter(p => p.profile === 'tunnel')
  const art = makeDressArt(track,[...tunnels,{...tunnels[0],profile:'pop'}],day)
  assert.deepEqual(art.root.children.map(g => g.userData.piece),tunnels.map(p => p.id))
  assert.equal(new Set(meshes(art).map(m => m.material)).size,1)
  art.root.children[0].visible = false
  art.update(0,scene(tunnels[1].start),true)
  assert.equal(art.root.children[0].visible,false)
})

test('every dress tunnel on a v5 card has its own costume, never the plain fallback', () => {
  for (const {spec} of pieces) if (spec.profile === 'tunnel')
    assert.ok(spec.costume && Object.hasOwn(tunnelCostumes, spec.costume), spec.id + ' costume ' + spec.costume)
})

test('a piece the director hides costs nothing and is current the frame it reappears', () => {
  for (const {track,spec} of pieces) {
    const art = makeDressArt(track,[spec],day), twin = makeDressArt(track,[spec],day)
    const group = art.root.children[0]
    const versions = () => meshes(art).flatMap(m => Object.values(m.geometry.attributes).map(a => (a as T.BufferAttribute).version))
    const d = spec.start + spec.span*.4
    art.update(1/60,scene(d - 30,3),true)
    group.visible = false
    const hidden = snapshot(art), before = versions()
    for (const [k,offset] of [0,9,23].entries()) art.update(1/60,scene(d + offset,4 + k,d + offset + 25),true)
    assert.equal(snapshot(art),hidden,spec.id+' hidden piece wrote its buffers')
    assert.deepEqual(versions(),before,spec.id+' hidden piece flagged an upload')
    group.visible = true
    twin.update(1/60,scene(d + 23,6,d + 48),true)
    assert.equal(snapshot(art),snapshot(twin),spec.id+' stale on the frame it reappears')
    assert.equal(group.visible,true)
  }
})
