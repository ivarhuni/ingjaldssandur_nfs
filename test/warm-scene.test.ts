import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeScenery } from '../src/scenery'
import { Stage } from '../src/stage'
import { racingTracks } from '../src/tracks'
import type { DrawGate } from '../src/draw-gate'
import { warmScene } from '../src/warm-scene'

const renderer = {} as T.WebGLRenderer
const lens = new T.PerspectiveCamera()

// Three calls the scene's hooks around the projection, shadow and colour
// passes of one render, with these arguments. Stand in for that render
// without a WebGL context.
type SceneHook = (renderer:T.WebGLRenderer, scene:T.Scene, camera:T.Camera, target?:null) => void
const before = (scene:T.Scene) => (scene.onBeforeRender as unknown as SceneHook).call(scene, renderer, scene, lens, null)
function render(scene:T.Scene, during:()=>void = ()=>{}) {
  before(scene)
  during()
  ;(scene.onAfterRender as unknown as SceneHook).call(scene, renderer, scene, lens)
}

function lightsInUse(scene:T.Scene) {
  const lights:T.Light[] = []
  scene.traverseVisible(o => { if (o instanceof T.Light) lights.push(o) })
  return lights
}

function fixture() {
  const scene = new T.Scene()
  const sun = new T.DirectionalLight()
  scene.add(sun, sun.target)
  // An item rack the race reveals later, with a lamp of its own.
  const rack = new T.Group()
  rack.visible = false
  const lamp = new T.PointLight()
  const crate = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  rack.add(lamp, crate)
  const spare = new T.SpotLight()
  spare.visible = false
  const blasts = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 8)
  blasts.count = 0
  const sparks = new T.Mesh(new T.InstancedBufferGeometry(), new T.ShaderMaterial())
  sparks.geometry.instanceCount = 0
  sparks.visible = false
  const dust = new T.Points(new T.BufferGeometry(), new T.PointsMaterial())
  const wire = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial())
  const barn = new T.Mesh(), shed = new T.Mesh()
  const lod = new T.LOD().addLevel(barn, 0).addLevel(shed, 190)
  barn.visible = false
  // A placeholder that must stay out of the draw keeps every state.
  const blank = new T.Group()
  blank.visible = false
  blank.userData.warm = false
  const placeholder = new T.Mesh()
  placeholder.visible = false
  blank.add(placeholder)
  const pinned = new T.Mesh()
  pinned.frustumCulled = false
  scene.add(rack, spare, blasts, sparks, dust, wire, lod, blank, pinned)
  return { scene, sun, rack, lamp, crate, spare, blasts, sparks, dust, wire, lod, barn, shed, blank, placeholder, pinned }
}

function assertRestored(f:ReturnType<typeof fixture>) {
  assert.deepEqual([f.rack.visible, f.lamp.visible, f.crate.visible, f.spare.visible, f.sparks.visible], [false, true, true, false, false])
  assert.deepEqual([f.barn.visible, f.shed.visible, f.lod.autoUpdate], [false, true, true])
  assert.deepEqual([f.blank.visible, f.placeholder.visible, f.placeholder.frustumCulled], [false, false, true])
  assert.deepEqual([f.blasts.count, f.sparks.geometry.instanceCount], [0, 0])
  for (const node of [f.crate, f.blasts, f.sparks, f.dust, f.wire, f.barn, f.shed]) assert.equal(node.frustumCulled, true)
  assert.equal(f.pinned.frustumCulled, false)
  assert.ok(!Object.hasOwn(f.scene, 'onBeforeRender') && !Object.hasOwn(f.scene, 'onAfterRender'))
}

test('a race warm-up draws every hidden, culled, empty and distant node with the same lights', () => {
  const f = fixture()
  const lights = lightsInUse(f.scene)
  let renders = 0
  warmScene(f.scene, () => render(f.scene, () => {
    renders++
    assert.deepEqual([f.rack.visible, f.crate.visible, f.sparks.visible, f.barn.visible, f.shed.visible], [true, true, true, true, true])
    assert.equal(f.lod.autoUpdate, false)
    for (const node of [f.crate, f.blasts, f.sparks, f.dust, f.wire, f.barn, f.shed, f.pinned]) assert.equal(node.frustumCulled, false)
    assert.deepEqual([f.blasts.count, f.sparks.geometry.instanceCount], [1, 1])
    // The light count is part of every program key. Revealing the rack
    // must not switch its lamp on, and a hidden light stays hidden.
    assert.deepEqual(lightsInUse(f.scene), lights)
    assert.equal(f.spare.visible, false)
    assert.deepEqual([f.blank.visible, f.placeholder.visible, f.placeholder.frustumCulled], [false, false, true])
  }))
  assert.equal(renders, 1)
  assertRestored(f)
  assert.equal(f.lod.getCurrentLevel(), 0)
})

for (const where of ['inside the render', 'after the render']) {
  test('a race warm-up restores the scene when the draw throws ' + where, () => {
    const f = fixture()
    assert.throws(() => warmScene(f.scene, () => {
      if (where === 'after the render') render(f.scene)
      else before(f.scene)
      throw new Error('lost context')
    }), /lost context/)
    assertRestored(f)
  })
}

test('a race warm-up leaves the game state between renders and reveals each render again', () => {
  const f = fixture()
  const calls:string[] = []
  f.scene.onBeforeRender = () => { calls.push('before') }
  f.scene.onAfterRender = () => { calls.push('after') }
  const hooks = [f.scene.onBeforeRender, f.scene.onAfterRender]
  warmScene(f.scene, () => {
    // The first lens hides the rack, as a frame update does between the
    // two seats of a split screen. Its own state shows between renders.
    render(f.scene, () => assert.equal(f.rack.visible, true))
    assert.deepEqual([f.rack.visible, f.blasts.count, f.barn.visible], [false, 0, false])
    f.crate.visible = false
    f.blasts.count = 3
    render(f.scene, () => {
      assert.deepEqual([f.crate.visible, f.blasts.count], [true, 3])
    })
  })
  assert.deepEqual(calls, ['before', 'after', 'before', 'after'])
  assert.deepEqual([f.scene.onBeforeRender, f.scene.onAfterRender], hooks)
  assert.deepEqual([f.crate.visible, f.blasts.count, f.rack.visible], [false, 3, false])
})

test('a race warm-up reaches the close barn and custom shadow casters of a distant farm', () => {
  const farm = makeScenery(racingTracks.find(t => t.id === 'hraun')!, 'sunset')
  const scene = new T.Scene().add(farm)
  const barn = farm.getObjectByName('Hraun · barn')!
  const trees = farm.getObjectByName('Farms · Hraun shelterbelt')!
  const wires = farm.getObjectByName('Farms · wires')!
  const lod = barn.parent
  assert.ok(lod instanceof T.LOD)
  assert.ok(trees.customDepthMaterial && wires.customDepthMaterial)
  const camera = new T.PerspectiveCamera()
  camera.position.copy(lod.position).add(new T.Vector3(0, 0, 250))
  camera.updateMatrixWorld()
  scene.updateMatrixWorld()
  lod.update(camera)
  assert.equal(barn.visible, false)
  const before = lod.getCurrentLevel()
  warmScene(scene, () => render(scene, () => {
    assert.equal(lod.autoUpdate, false)
    for (const level of lod.levels) assert.equal(level.object.visible, true)
    for (const node of [barn, trees, wires]) {
      assert.equal(node.visible, true)
      assert.equal(node.frustumCulled, false)
    }
  }))
  assert.equal(lod.autoUpdate, true)
  assert.equal(lod.getCurrentLevel(), before)
  assert.equal(barn.visible, false)
  for (const node of [barn, trees, wires]) assert.equal(node.frustumCulled, true)
})

for (const cancel of ['never', 'while it links', 'between two slices'] as const) {
  test('parallel grid compilation ' + (cancel === 'never' ? 'and the slices finish before the prime draw' : 'retires a scene that is left ' + cancel), async () => {
    globalThis.requestAnimationFrame ??= done => setTimeout(done, 0, 0) as unknown as number
    const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial())
    const scene = new T.Scene().add(mesh)
    const calls:string[] = []
    mesh.material.addEventListener('dispose', () => calls.push('dispose'))
    let complete!:()=>void
    const ready = new Promise<void>(resolve => { complete = resolve })
    const stage = Object.assign(Object.create(Stage.prototype), {
      scene, view: lens, mode: 'race', tourPrograms: new Set(), visited: new Set(), host: {},
      road: {pavement: {markGrid() {}}}, chase: {reset() {}}, inspection: {lamp: new T.Group()},
      multisample: {dispose() {}}, environment: {}, canvas: {
        shadowMap: {}, renderLists: {dispose() {}},
        extensions: {has: (name:string) => name === 'KHR_parallel_shader_compile'},
        getContext: () => ({getParameter: () => null, getExtension: () => null, useProgram() {}, bindFramebuffer() {}}),
        compileAsync(root:T.Scene, camera:T.Camera) {
          assert.equal(root, scene)
          assert.equal(camera, lens)
          calls.push('link')
          return ready
        },
      },
      // Two slices leave something for the next, and the third has all of it.
      drawClipped(_race:unknown, first:boolean, gate:DrawGate) {
        assert.ok(first)
        calls.push('slice')
        gate.left = calls.length < 4
        if (cancel === 'between two slices' && calls.length === 3) stage.stop()
      },
      primeGrid(_race:unknown, first:boolean) { calls.push(first ? 'prime' : 'retry') },
    })
    const loading = stage.lineUp({racers: []}, new T.Group(), true)
    if (cancel === 'while it links') stage.stop()
    assert.deepEqual(calls, ['link'])
    complete()
    await loading
    assert.deepEqual(calls, ['link', ...{never: ['slice', 'slice', 'slice', 'prime'], 'while it links': ['dispose'], 'between two slices': ['slice', 'slice', 'dispose']}[cancel]])
  })
}

for (const interrupted of [false, true]) {
  test('the starting grid warms the whole race scene in a clipped draw and ' +
      (interrupted ? 'still starts the race when the warm-up throws' : 'restores it after one loading draw and retry'), (t) => {
    const scene = new T.Scene()
    const farm = new T.Group()
    const barn = new T.Mesh()
    const lod = new T.LOD().addLevel(barn, 0).addLevel(new T.Object3D(), 190)
    barn.visible = false
    farm.add(lod)
    const effect = new T.Mesh(new T.InstancedBufferGeometry())
    effect.visible = false
    effect.geometry.instanceCount = 0
    const spray = new T.Group().add(effect)
    scene.add(farm, spray)
    let clipping = interrupted
    const box = new T.Vector4(3, 4, 20, 45)
    const calls:string[] = [], reveals:boolean[] = []
    const failure = new Error('a revealed node cannot be drawn')
    const said = t.mock.method(console, 'error', () => {})
    function checkRestored() {
      assert.equal(clipping, interrupted)
      assert.equal(picture.glance, undefined)
      assert.deepEqual(box.toArray(), [3, 4, 20, 45])
      assert.equal(effect.visible, false)
      assert.equal(effect.geometry.instanceCount, 0)
      assert.ok(lod.autoUpdate && !barn.visible && barn.frustumCulled && effect.frustumCulled)
      assert.ok(!Object.hasOwn(scene, 'onBeforeRender'))
    }
    const picture:{glance?:()=>boolean} = {}
    // Use the game's actual grid path with a stand-in for the WebGL canvas.
    const stage = Object.assign(Object.create(Stage.prototype), {
      scene, multisample: picture,
      road: {pavement: {markGrid() {}}}, chase: {reset() {}}, spray: {root: spray},
      canvas: {
        compile() { calls.push('compile') },
        getScissorTest: () => clipping,
        setScissorTest: (state:boolean) => { clipping = state },
        getScissor: (v:T.Vector4) => v.copy(box),
        setScissor: (x:T.Vector4|number, y:number, w:number, h:number) =>
          typeof x === 'number' ? box.set(x, y, w, h) : box.copy(x),
      },
      drawRace(_race:unknown, _dt:number, _replay:unknown, prime:boolean) {
        calls.push(prime ? 'prime' : 'display')
        if (!prime) return checkRestored()
        assert.ok(clipping)
        assert.deepEqual(box.toArray(), [0, 0, 1, 1])
        render(scene, () => {
          const revealed = effect.visible && barn.visible && !lod.autoUpdate && !effect.frustumCulled
          assert.equal(effect.geometry.instanceCount, revealed ? 1 : 0)
          reveals.push(revealed)
          if (interrupted && revealed) throw failure
        })
      }
    })
    stage.lineUp({racers: []}, farm)
    if (interrupted) {
      // The failed warm-up is reported once; the plain prime and the
      // first race frame follow exactly as without a warm-up.
      assert.deepEqual(calls, ['compile', 'prime', 'prime', 'display'])
      assert.deepEqual(reveals, [true, false])
      assert.equal(said.mock.callCount(), 1)
      assert.ok((said.mock.calls[0].arguments as unknown[]).includes(failure))
      checkRestored()
      stage.drawRace({racers: []}, 1 / 60)
      assert.deepEqual(calls.at(-1), 'display')
    } else {
      stage.lineUp({racers: []})
      assert.deepEqual(calls, ['compile', 'prime', 'display', 'prime', 'display'])
      // Only the first line-up reveals the course. A retry reuses it.
      assert.deepEqual(reveals, [true, false])
      assert.equal(said.mock.callCount(), 0)
    }
    checkRestored()
  })
}

for (const breaks of [false, true]) {
  test('behind the loading screen the real drawing ' + (breaks ? 'falls back to one draw when a slice throws' : 'goes on in slices and finishes the picture once'), async t => {
    // A driver that takes 90 ms for the first draw of every program. Three fit in a slice.
    let clock = 0, program:unknown = null
    const known = new Set<unknown>(), calls:string[] = [], gl:Record<string, unknown> = {
      getParameter: () => null, getExtension: () => null, getError: () => 0, bindFramebuffer() {},
      useProgram(p:unknown) { program = p },
      drawArrays() { if (!known.has(program)) clock += 90; known.add(program) }, drawElements() {}, drawArraysInstanced() {}, drawElementsInstanced() {},
    }
    const owned = {...gl}
    t.mock.method(performance, 'now', () => clock)
    const said = t.mock.method(console, 'error', () => {})
    const scene = new T.Scene().add(new T.Mesh()), picture:{glance?:()=>boolean} = {}, box = new T.Vector4(3, 4, 20, 45)
    let clipping = false, worlds = 0
    const stage = Object.assign(Object.create(Stage.prototype), {
      scene, view: lens, multisample: picture, road: {pavement: {markGrid() {}}}, chase: {reset() {}},
      canvas: {
        extensions: {has: () => true}, getContext: () => gl, compileAsync: async () => {},
        getScissorTest: () => clipping, setScissorTest: (on:boolean) => { clipping = on },
        getScissor: (v:T.Vector4) => v.copy(box),
        setScissor: (x:T.Vector4|number, y:number, w:number, h:number) => typeof x === 'number' ? box.set(x, y, w, h) : box.copy(x),
      },
      drawRace(_race:unknown, _dt:number, _replay:unknown, prime:boolean) {
        if (!prime) return void calls.push('display')
        assert.ok(clipping && picture.glance)
        calls.push('world')
        render(scene, () => {
          for (let i = 0; i < 8; i++) { (gl.useProgram as (p:number)=>void)(i); (gl.drawArrays as ()=>void)() }
          if (++worlds === 2 && breaks) throw new Error('a slice cannot be drawn')
        })
        if (picture.glance()) calls.push('finish')
      },
    })
    await stage.lineUp({racers: []}, new T.Group(), true)
    // Three, three and two programs, and at last the whole of it as it always was.
    assert.deepEqual(calls, breaks ? ['world', 'world', 'world', 'finish', 'display'] : ['world', 'world', 'world', 'finish', 'world', 'finish', 'display'])
    assert.equal(known.size, 8)
    assert.equal(said.mock.callCount(), breaks ? 1 : 0)
    // Nothing of it is left behind: not the hooks, not the corner, not the driver's functions.
    assert.equal(picture.glance, undefined)
    assert.equal(clipping, false)
    assert.deepEqual(box.toArray(), [3, 4, 20, 45])
    assert.ok(!Object.hasOwn(scene, 'onBeforeRender') && !Object.hasOwn(scene, 'onAfterRender'))
    for (const name of Object.keys(owned)) assert.equal(gl[name], owned[name], name)
  })
}
