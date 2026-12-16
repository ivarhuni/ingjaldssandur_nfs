import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {
  activateGraphics, activeGraphics, drawingScale, forceDrawingPixels, loadScale, graphics, isCustom, preset, setGraphics, setPreset, tiers, type Graphics,
} from '../src/graphics'
import { readProfile, type Profile } from '../src/profile'
import { Shadows } from '../src/shadows'

type Settings = Parameters<typeof graphics>[0]
type Quality = Profile['quality']
const low: Graphics = { msaa: 4, model: 'low', shader: 'low', particles: 'low', filter: 4 }
const medium: Graphics = { msaa: 4, model: 'medium', shader: 'medium', particles: 'medium', filter: 8 }
const high: Graphics = { msaa: 8, model: 'high', shader: 'high', particles: 'high', filter: 16 }
const performance: Graphics = { msaa: 0, model: 'low', shader: 'low', particles: 'low', filter: 1 }
const presets = { low, medium, high }
const qualities = ['low', 'medium', 'high', 'auto', 'performance'] as const
const samples = [0, 2, 4, 8] as const
const filters = [1, 2, 4, 8, 16] as const
const load = (saved: unknown) => readProfile(JSON.stringify(saved))
const reload = (p: Profile) => readProfile(JSON.stringify(p))

test.afterEach(() => {
  activateGraphics({ quality: 'low' })
  forceDrawingPixels()
})

test('fresh profiles start on High and a saved Medium selection survives a restart', () => {
  for (const raw of [null, '{}', 'invalid']) {
    const fresh = readProfile(raw)
    assert.equal(fresh.quality, 'high')
    assert.deepEqual(graphics(fresh), high)
    assert.equal(isCustom(fresh), false)
  }
  const p = readProfile(null)
  setPreset(p, 'medium')
  assert.deepEqual(graphics(reload(p)), medium)
})

test('the panel presets stay exactly Low, Medium and High, and Auto stays Low', () => {
  assert.deepEqual([...tiers], ['low', 'medium', 'high'])
  for (const tier of tiers) {
    const p = load({ quality: tier })
    assert.equal(p.quality, tier)
    assert.equal(preset(p), tier)
    assert.equal(isCustom(p), false)
    assert.deepEqual(graphics(p), presets[tier])
    assert.deepEqual(graphics(reload(p)), presets[tier])
    // Each call returns a copy, so no caller can rewrite a preset.
    const copy = graphics(p)
    copy.msaa = 2
    copy.model = 'high'
    assert.deepEqual(graphics(p), presets[tier])
  }
  const auto = load({ quality: 'auto' })
  assert.equal(auto.quality, 'auto')
  assert.equal(preset(auto), 'low')
  assert.equal(isCustom(auto), false)
  assert.deepEqual(graphics(auto), low)
  // Picking a preset replaces the quality and every override.
  const p = load({ quality: 'performance', graphics: { msaa: 8, model: 'high', filter: 16 } })
  for (const tier of [...tiers, ...tiers]) {
    setPreset(p, tier)
    assert.equal(p.quality, tier)
    assert.ok(!('graphics' in p))
    assert.deepEqual(graphics(p), presets[tier])
  }
})

test('legacy Performance profiles keep no MSAA and trilinear filtering unless overridden', () => {
  const legacy = load({ quality: 'performance' })
  assert.equal(legacy.quality, 'performance')
  assert.equal(preset(legacy), 'low')
  assert.equal(isCustom(legacy), false)
  assert.deepEqual(graphics(legacy), performance)
  assert.equal(reload(legacy).quality, 'performance')
  assert.deepEqual(graphics(reload(legacy)), performance)
  activateGraphics(legacy)
  assert.deepEqual(activeGraphics(), performance)

  // Overrides are relative to Performance, not to Low.
  const tuned = load({ quality: 'performance', graphics: { msaa: 4, filter: 16, model: 'medium' } })
  assert.deepEqual(tuned.graphics, { msaa: 4, filter: 16, model: 'medium' })
  assert.deepEqual(graphics(tuned), { ...performance, msaa: 4, filter: 16, model: 'medium' })
  assert.deepEqual(graphics(reload(tuned)), graphics(tuned))
  const sharp = load({ quality: 'performance', graphics: { filter: 8 } })
  assert.deepEqual(graphics(sharp), { ...performance, filter: 8 })

  // Overrides equal to the Performance baseline, as saved against the Low
  // defaults, collapse back to plain Performance.
  const plain = load({ quality: 'performance', graphics: { msaa: 0, filter: 1, shader: 'low' } })
  assert.equal(plain.quality, 'performance')
  assert.ok(!('graphics' in plain))
  assert.equal(isCustom(plain), false)
  assert.deepEqual(graphics(plain), performance)

  // Returning to the baseline from the panel clears the override again.
  setGraphics(sharp, { filter: 1 })
  assert.ok(!('graphics' in sharp))
  assert.deepEqual(graphics(sharp), performance)
})

test('custom settings store only the differences from the chosen preset and survive a reload', () => {
  const p = load({ quality: 'medium' })
  setGraphics(p, { msaa: 8 })
  assert.deepEqual(p.graphics, { msaa: 8 })
  assert.ok(isCustom(p))
  setGraphics(p, { particles: 'low' })
  assert.deepEqual(p.graphics, { msaa: 8, particles: 'low' })
  assert.deepEqual(graphics(p), { ...medium, msaa: 8, particles: 'low' })
  const saved = reload(p)
  assert.equal(saved.quality, 'medium')
  assert.deepEqual(saved.graphics, p.graphics)
  setGraphics(p, { msaa: 4 })
  assert.deepEqual(p.graphics, { particles: 'low' })
  setGraphics(p, { particles: 'medium' })
  assert.ok(!('graphics' in p))
  assert.ok(!('graphics' in JSON.parse(JSON.stringify(p))))
  assert.equal(isCustom(p), false)

  const choices: Partial<Graphics>[] = [
    ...samples.map(msaa => ({ msaa })),
    ...filters.map(filter => ({ filter })),
    ...tiers.flatMap(tier => [{ model: tier }, { shader: tier }, { particles: tier }]),
  ]
  for (const quality of qualities) {
    const base = graphics({ quality })
    for (const choice of choices) {
      const p = load({ quality })
      setGraphics(p, choice)
      const [key] = Object.keys(choice) as (keyof Graphics)[]
      const expected = { ...base, ...choice }
      const label = quality + ' ' + JSON.stringify(choice)
      assert.deepEqual(graphics(p), expected, label)
      assert.equal(isCustom(p), choice[key] !== base[key], label)
      assert.equal(p.quality, quality, label)
      const q = reload(p)
      assert.equal(q.quality, quality, label)
      assert.deepEqual(q.graphics, p.graphics, label)
      assert.deepEqual(graphics(q), expected, label)
    }
  }
})

test('corrupted graphics settings fall back field by field', () => {
  const junk: unknown[] = [
    { msaa: 3, filter: 32, model: 'ultra', shader: 7, particles: null },
    { msaa: '8', filter: '16', model: 'HIGH', shader: ['high'], particles: { tier: 'high' } },
    { msaa: 1e9, filter: -4, model: '', shader: true, particles: 'none' },
    'high', 8, true, null, [], [8, 16], {},
  ]
  for (const quality of qualities) {
    const expected = graphics({ quality })
    for (const value of junk) {
      const p = load({ quality, graphics: value })
      const label = quality + ' ' + JSON.stringify(value)
      assert.equal(p.quality, quality, label)
      assert.ok(!('graphics' in p), label)
      assert.equal(isCustom(p), false, label)
      assert.deepEqual(graphics(p), expected, label)
    }
  }

  const mixed = load({ quality: 'medium', graphics: { msaa: 8, filter: 'x', model: 'high', shader: 'extreme', colour: 'red' } })
  assert.deepEqual(mixed.graphics, { msaa: 8, model: 'high' })
  assert.deepEqual(graphics(mixed), { ...medium, msaa: 8, model: 'high' })

  // JSON keeps negative zero. Store the plain constant instead.
  const zero = readProfile('{"quality":"high","graphics":{"msaa":-0}}')
  assert.ok(Object.is(zero.graphics?.msaa, 0))
  assert.ok(Object.is(graphics(zero).msaa, 0))
  assert.ok(!('graphics' in readProfile('{"quality":"performance","graphics":{"msaa":-0}}')))

  // A __proto__ key neither reaches the settings nor the shared prototype.
  const proto = readProfile('{"quality":"low","graphics":{"__proto__":{"msaa":8,"model":"high"}}}')
  assert.ok(!('graphics' in proto))
  assert.deepEqual(graphics(proto), low)
  assert.equal(({} as Record<string, unknown>).msaa, undefined)

  // An unknown saved quality keeps the fresh default; at runtime it means Low.
  const fresh = readProfile(null).quality
  for (const quality of ['ultra', 7, null, 'Performance', 'AUTO']) assert.equal(load({ quality }).quality, fresh)
  for (const quality of ['ultra', undefined, 'Performance']) {
    const settings = { quality } as unknown as Settings
    assert.equal(preset(settings), 'low')
    assert.deepEqual(graphics(settings), low)
    setGraphics(settings, { msaa: 0 })
    assert.deepEqual(settings.graphics, { msaa: 0 })
  }
})

test('drawing scale keeps each preset budget, the device limit and tall windows', () => {
  const scale = (quality: Quality, w: number, h: number, dpr: number, limit = 16384, custom?: Partial<Graphics>) =>
    drawingScale({ quality, graphics: custom }, w, h, dpr, limit)
  const close = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)), actual + ' ≠ ' + expected)
  const budget = { performance: 1.25e6, low: 2.75e6, auto: 2.75e6, medium: 5e6, high: 9e6 }

  // A small window follows the device ratio between each preset's floor and ceiling.
  assert.equal(scale('performance', 1280, 720, .75), .75)
  assert.equal(scale('performance', 1280, 720, 2), 1)
  assert.equal(scale('low', 1280, 720, .75), .75)
  assert.equal(scale('low', 1280, 720, 1), 1)
  assert.equal(scale('low', 1280, 720, 2), 1.5)
  assert.equal(scale('auto', 1280, 720, 2), 1.5)
  assert.equal(scale('medium', 1280, 720, 1), 1.2)
  assert.equal(scale('medium', 1280, 720, 3), 2.1)
  assert.equal(scale('high', 1280, 720, 1), 1.65)
  assert.equal(scale('high', 1280, 720, 4), 3)

  // A 4K window is held to each pixel budget.
  for (const quality of qualities) {
    const s = scale(quality, 3840, 2160, 2)
    close(3840 * 2160 * s * s, budget[quality])
  }

  // The longest side never exceeds the renderer limit, including tall windows.
  assert.equal(scale('high', 1000, 9000, 1, 8192), 8192 / 9000)
  for (const quality of qualities) {
    for (const [w, h] of [[9000, 1000], [1000, 9000], [16000, 200], [4096, 4096]]) {
      const s = scale(quality, w, h, 2, 4096)
      assert.ok(Math.max(w, h) * s <= 4096 * (1 + 1e-12), quality + ' ' + w + '×' + h)
      assert.ok(w * h * s * s <= budget[quality] * (1 + 1e-12), quality + ' ' + w + '×' + h)
    }
    // A minimised or collapsed window still yields a usable ratio.
    for (const [w, h] of [[0, 0], [-10, 720], [1280, 0]]) {
      const s = scale(quality, w, h, 2)
      assert.ok(Number.isFinite(s) && s > 0, quality + ' ' + w + '×' + h)
    }
  }

  // Higher presets never draw fewer pixels on the same window.
  for (const [w, h] of [[800, 600], [1280, 720], [2560, 1440], [3840, 2160], [1000, 9000]]) {
    for (const dpr of [1, 1.5, 2, 3]) {
      const order = (['performance', 'low', 'medium', 'high'] as const).map(q => scale(q, w, h, dpr))
      for (let i = 1; i < order.length; i++) assert.ok(order[i] >= order[i - 1], w + '×' + h + ' @' + dpr)
    }
  }

  // Only the preset sets the budget. Custom rows never change it.
  for (const quality of qualities) {
    const plain = scale(quality, 2560, 1440, 2)
    assert.equal(scale(quality, 2560, 1440, 2, 16384, high), plain)
    assert.equal(scale(quality, 2560, 1440, 2, 16384, performance), plain)
  }
})

test('a forced pixel count replaces every preset budget until it is cleared', () => {
  const pixels = (quality: Quality, w: number, h: number, dpr: number, limit = 16384) => {
    const s = drawingScale({ quality }, w, h, dpr, limit)
    return w * h * s * s
  }
  const close = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) <= 1e-6 * expected, actual + ' ≠ ' + expected)
  const plain = drawingScale({ quality: 'high' }, 1440, 900, 2, 16384)

  forceDrawingPixels(7.72e6)
  // Every preset, density and window size draws the same number of pixels,
  // above the High budget and below the Low floor alike.
  for (const quality of qualities) {
    for (const [w, h] of [[1440, 900], [3024, 1964], [800, 600]]) {
      for (const dpr of [1, 2, 3]) close(pixels(quality, w, h, dpr), 7.72e6)
    }
  }
  forceDrawingPixels(1e5)
  close(pixels('high', 1440, 900, 2), 1e5)

  // The renderer limit still bounds the longest side.
  forceDrawingPixels(9e6)
  assert.equal(drawingScale({ quality: 'high' }, 1440, 900, 2, 2048), 2048 / 1440)
  assert.equal(drawingScale({ quality: 'low' }, 900, 9000, 1, 4096), 4096 / 9000)

  // Clearing, or a value that is not a positive pixel count, restores the presets.
  for (const clear of [undefined, 0, -1, NaN, Infinity]) {
    forceDrawingPixels(9e6)
    forceDrawingPixels(clear)
    assert.equal(drawingScale({ quality: 'high' }, 1440, 900, 2, 16384), plain)
  }
})

test('the event snapshot ignores panel changes until the next event', () => {
  const p = load({ quality: 'high' })
  activateGraphics(p)
  setGraphics(p, { model: 'low', shader: 'low', particles: 'low', msaa: 0 })
  assert.deepEqual(activeGraphics(), high)
  setPreset(p, 'medium')
  assert.deepEqual(activeGraphics(), high)
  activateGraphics(p)
  assert.deepEqual(activeGraphics(), medium)
  p.quality = 'performance'
  assert.deepEqual(activeGraphics(), medium)
})

function stage() {
  const scene = new T.Scene(), light = new T.DirectionalLight()
  light.position.set(-40, 60, 30)
  scene.add(light)
  return { scene, light }
}
const renderer = (maxTextureSize = 16384) =>
  ({ shadowMap: {}, capabilities: { maxTextureSize } }) as unknown as T.WebGLRenderer

test('shadow maps keep the shader detail of the running event', () => {
  const r = renderer()
  const p = load({ quality: 'high' })
  activateGraphics(p)
  const { scene, light } = stage()
  const shadows = new Shadows(r, scene, p)
  assert.equal(r.shadowMap.enabled, true)
  assert.ok(light.castShadow)
  assert.deepEqual(light.shadow.mapSize.toArray(), [4096, 4096])
  const map = light.shadow.map = new T.WebGLRenderTarget(4096, 4096)
  let released = 0
  map.addEventListener('dispose', () => released++)

  // Lowering Shader Detail while paused resizes the stage, which reconfigures
  // the shadows. The live map must stay as it is.
  setGraphics(p, { shader: 'low' })
  assert.equal(graphics(p).shader, 'low')
  shadows.configure()
  assert.equal(light.shadow.map, map)
  assert.equal(released, 0)
  assert.deepEqual(light.shadow.mapSize.toArray(), [4096, 4096])

  // The next event takes the new detail and releases the old map.
  activateGraphics(p)
  shadows.configure()
  assert.equal(light.shadow.map, null)
  assert.equal(released, 1)
  assert.deepEqual(light.shadow.mapSize.toArray(), [1024, 1024])

  for (const [shader, size] of [['low', 1024], ['medium', 2048], ['high', 4096]] as const) {
    const q = load({ quality: 'medium', graphics: { shader } })
    activateGraphics(q)
    const next = stage()
    new Shadows(r, next.scene, q)
    assert.deepEqual(next.light.shadow.mapSize.toArray(), [size, size], shader)
  }

  // The GPU's texture limit still caps the High map.
  const small = renderer(2048), capped = stage(), top = load({ quality: 'high' })
  activateGraphics(top)
  new Shadows(small, capped.scene, top)
  assert.deepEqual(capped.light.shadow.mapSize.toArray(), [2048, 2048])
})

test('legacy Performance keeps shadows off, and a preset choice turns them back on', () => {
  const r = renderer()
  const legacy = load({ quality: 'performance', graphics: { shader: 'high' } })
  activateGraphics(legacy)
  const { scene, light } = stage()
  const shadows = new Shadows(r, scene, legacy)
  assert.equal(r.shadowMap.enabled, false)
  assert.equal(light.castShadow, false)
  setPreset(legacy, 'low')
  shadows.configure()
  assert.equal(r.shadowMap.enabled, true)
  assert.ok(light.castShadow)
  assert.deepEqual(light.shadow.mapSize.toArray(), [4096, 4096])
})

test('adaptive floors follow the current drawing budget at every display density',()=>{
  for(const [w,h,dpr] of [[3840,2160,1],[1280,720,1.5],[1536,864,1.25],[1440,900,2]]) {
    for(const quality of qualities) {
      const p = load({quality})
      const desired = drawingScale(p,w,h,dpr,8192)
      let scale = 1
      for(let i=0;i<6;i++) scale = loadScale(p,scale,25,60)
      const floor = quality==='medium' ? 1/1.2 : quality==='auto' || quality==='low' ? .68 : 1
      assert.equal(desired*scale,desired*floor)
      assert.equal(p.quality,quality)
    }
  }
  const low = load({quality:'low'})
  assert.equal(loadScale(low,1,50,50),1)
  assert.equal(loadScale(low,1,50,60),.9)
  assert.equal(loadScale(low,1,60,144),1)
  assert.equal(loadScale(low,1,30,60),.76)
  assert.equal(loadScale(load({quality:'medium'}),1,30,60)*1.2,1)
})
