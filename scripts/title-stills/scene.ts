import '@fontsource/barlow-condensed/latin-800.css'
import * as T from 'three'
import { Stage } from '../../src/stage'
import { loadStores } from '../../src/stores'
import { readProfile } from '../../src/profile'
import { cars, makeTune } from '../../src/cars'
import { road624 } from '../../src/road-624'
import { terrainFor } from '../../src/terrain-height'
import { fieldSpray } from '../../src/field-spray'
import { makeVehicle } from '../../src/vehicle'
import { applyDriverPlate, setPlateSeed } from '../../src/plates'
import { placeSkyLight, type SkyLight } from '../../src/sky'
import { dressSeason, keyLight, placeLights, seasons, type Season } from './seasons'
import type { VehicleModel } from '../../src/types'

// One still of the CX-30 pulling up to Brekka in the story's own valley
// (road624, the frame Free Roam and the saga drive): x east, z south, metres
// from 66.0346 N, 23.6845 W. Heights are metres above the surveyed ground.
export type Frame = {
  car: [x: number, z: number]   // body centre on the ground at the mark
  heading: number               // compass bearing of the nose, degrees
  travel?: number               // compass bearing of the slide on the run-in (default: heading)
  steer: number                 // front wheel angle, -1..1, positive right
  arrive?: [seconds: number, from: number, to: number] // run-in time and speeds in m/s, for spray and spinning rims
  eye: [x: number, z: number, h: number]
  look: [bearing: number, pitch: number] // compass bearing and elevation of the lens axis, degrees
  fov: number                   // vertical, degrees
  brake?: boolean               // hold the brake (and its lights) on the mark at the end of the run-in
}
export type Layer = 'full' | 'plate' | 'black' | 'white'
// car: a vehicle id from src/cars.ts (default cx30). legacyMelt puts back the
// game's winter melt round the farm as it was before this branch, for a
// before and after pair of the same winter scene.
// light: a story scene's own preset instead of the season's (the season's
// title sun and moon are then left out). gameSnow drops the season's title
// snow line, leaving the game's own (for the winter comparison).
// marks: named points (x, z, metres above the game's ground) to report on screen.
export type Request = { season: Season, frame: Frame, width: number, height: number, ratio: number, layers: Layer[], plate: string,
  probe?: [x: number, z: number, r: number], car?: string, legacyMelt?: boolean, light?: SkyLight, gameSnow?: boolean,
  marks?: Record<string, [x: number, z: number, h: number]> }

const profile = readProfile(null)
profile.quality = 'high'
profile.motion = true
await loadStores('/public/')
const stage = new Stage(document.querySelector<HTMLElement>('#scene')!, profile)
// An offline still holds its resolution whatever a frame costs.
stage['adaptive'] = undefined
const renderer = stage['canvas'] as T.WebGLRenderer
const gl = renderer.getContext()
const scene = stage['scene'] as T.Scene
const track = road624
type Spray = ReturnType<typeof fieldSpray>
let built: { key: string, model: VehicleModel, spray: Spray, thrown: T.Object3D[], ground: (x: number, z: number) => number } | undefined
let key: T.SpotLight | undefined

function build(season: Season, plate: string, id = 'cx30', legacyMelt = false, light?: SkyLight, gameSnow = false) {
  const cacheKey = [season, plate, id, legacyMelt, light, gameSnow].join('|')
  if (built?.key === cacheKey) return built
  const base = gameSnow ? { ...seasons[season], snowline: undefined } : seasons[season]
  const look = light ? { ...base, light, sun: undefined, moon: undefined, key: undefined } : base
  stage.stop()
  stage['p'].winter = look.winter
  stage['p'].light = look.light
  stage['p'].camera = 0
  setPlateSeed(0)
  applyDriverPlate(id as Parameters<typeof applyDriverPlate>[0], plate)
  // The title's own sun or moon (seasons.ts) must be in place before the
  // field reads skyDirection, then the presets return for the next build.
  placeLights(look, track)
  let root: T.Group
  try { root = stage.field(track, look.light, false, look.winter) } finally { placeSkyLight(look.light) }
  dressSeason(scene, look, legacyMelt)
  if (key) { scene.remove(key, key.target); key.dispose(); key = undefined }
  const land = terrainFor(track)
  const ground = (x: number, z: number) => land.height(x, z)
  const car = cars.find(c => c.id === id)!
  const model = makeVehicle(car, makeTune(car))
  stage.prepareVehicle(model)
  root.add(model.root)
  // The game throws gravel only off the road's own surface, never in a farm
  // yard (src/field-spray.ts). A car sliding to a stop on the yard's gravel
  // throws it all the same, so the still reads the whole yard as loose road.
  const before = new Set(root.children)
  const loose = { stripOffset: () => 2, nearbyRoad: () => 0, roadEdge: () => -1, inYard: () => false, wet: land.wet.bind(land) }
  const spray = fieldSpray({ root, track, ground, light: look.light, motion: true, winter: look.winter }, loose)
  // The spray's particles, prints and haze: kept out of the empty plate.
  const thrown = root.children.filter(c => !before.has(c))
  built = { key: cacheKey, model, spray, thrown, ground }
  return built
}

const rad = T.MathUtils.degToRad
// A compass bearing and elevation (degrees) as a unit vector in the frame (x east, z south).
const skyVector = ([bearing, elevation]: number[]) => new T.Vector3(Math.sin(rad(bearing)) * Math.cos(rad(elevation)), Math.sin(rad(elevation)), -Math.cos(rad(bearing)) * Math.cos(rad(elevation)))
// Seat the body on four ground samples, the way Free Roam seats its car.
function seat(model: VehicleModel, ground: (x: number, z: number) => number, x: number, z: number, heading: number) {
  const yaw = rad(heading)
  const dx = Math.sin(yaw), dz = -Math.cos(yaw)
  const front = model.axles.front, rear = model.axles.rear
  const f = ground(x - front * dx, z - front * dz), b = ground(x + rear * dx, z + rear * dz)
  const slope = ground(x - dz, z + dx) - ground(x + dz, z - dx)
  const h = (b * Math.abs(front) + f * rear) / (Math.abs(front) + rear) + .023
  model.root.position.set(x, h, z)
  model.root.rotation.set(Math.atan2(f - b, Math.abs(front) + rear), -yaw, Math.atan2(slope, 2), 'YXZ')
  model.root.updateMatrixWorld(true)
}

const hidden: T.Object3D[] = []
function isolate(model: VehicleModel, background: number) {
  for (const child of scene.children) {
    if (child instanceof T.Light || !child.visible) continue
    let holdsCar = false
    child.traverse(o => { if (o === model.root) holdsCar = true })
    if (holdsCar) {
      for (const sibling of child.children) if (sibling !== model.root && sibling.visible) { sibling.visible = false; hidden.push(sibling) }
      continue
    }
    child.visible = false
    hidden.push(child)
  }
  scene.background = new T.Color(background)
  scene.fog = null
}
function restore(fog: T.Fog | T.FogExp2 | null, background: T.Scene['background']) {
  for (const o of hidden.splice(0)) o.visible = true
  scene.background = background
  scene.fog = fog
}

async function still(request: Request) {
  const { season, frame, width, height, ratio, layers, plate } = request
  const { model, spray, thrown, ground } = build(season, plate, request.car, request.legacyMelt, request.light, request.gameSnow)
  const at = (p: [number, number, number]) => new T.Vector3(p[0], ground(p[0], p[1]) + p[2], p[1])
  const eye = at(frame.eye)
  const [bearing, pitch] = frame.look.map(rad)
  const target = eye.clone().add(new T.Vector3(Math.sin(bearing) * Math.cos(pitch), Math.sin(pitch), -Math.cos(bearing) * Math.cos(pitch)).multiplyScalar(40))
  const [x, z] = frame.car
  // Run in to the mark: the slide throws gravel and spins the rims.
  const [seconds, from, to] = frame.arrive ?? [1.5, 0, 0]
  const steps = Math.round(seconds * 60), dt = 1 / 60
  const travel = rad(frame.travel ?? frame.heading)
  const tx = Math.sin(travel), tz = -Math.cos(travel)
  renderer.setPixelRatio(.25)
  stage.prepareField(model.root.parent as T.Group)
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const speed = from + (to - from) * u
    // Distance still to go at constant deceleration.
    const left = (1 - u) * seconds * (speed + to) / 2
    seat(model, ground, x - tx * left, z - tz * left, frame.heading)
    model.update(dt, speed, frame.steer, speed > to + .5 || (!!frame.brake && i === steps), false, true)
    spray?.(dt, model, speed, i === 0, rad(frame.heading) - travel)
    stage.drawField(eye, target, frame.fov, dt, model, speed)
  }
  // A photographer's key on the car for a season whose sun cannot reach
  // its visible side (seasons.ts). It is aimed at the body and falls off
  // within a few metres, so the ground and buildings barely change.
  const spec = request.light ? undefined : seasons[season].key
  if (spec && !key) {
    key = keyLight(spec)
    scene.add(key, key.target)
  }
  if (key && spec) {
    const yaw = rad(spec.bearing), pitch = rad(spec.elevation)
    const c = model.root.position
    key.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * spec.distance, c.y + .7 + Math.sin(pitch) * spec.distance, c.z - Math.cos(yaw) * Math.cos(pitch) * spec.distance)
    key.target.position.set(c.x, c.y + .6, c.z)
    key.target.updateMatrixWorld()
  }
  renderer.setPixelRatio(ratio)
  const out = document.createElement('canvas')
  out.width = width
  out.height = height
  const g = out.getContext('2d', { alpha: false })!
  g.imageSmoothingQuality = 'high'
  const fog = scene.fog as T.FogExp2 | null, background = scene.background
  const shots: Partial<Record<Layer, string>> = {}
  for (const layer of layers) {
    model.root.visible = layer !== 'plate'
    for (const o of thrown) o.visible = layer !== 'plate'
    if (layer === 'black' || layer === 'white') isolate(model, layer === 'black' ? 0x000000 : 0xffffff)
    try {
      stage.drawField(eye, target, frame.fov, 0, model, to)
      if (gl.drawingBufferWidth !== Math.round(width * ratio) || gl.drawingBufferHeight !== Math.round(height * ratio))
        throw new Error('Drawing buffer ' + gl.drawingBufferWidth + 'x' + gl.drawingBufferHeight)
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error in ' + layer)
      g.drawImage(renderer.domElement, 0, 0, width, height)
    } finally {
      if (layer === 'black' || layer === 'white') restore(fog, background)
      model.root.visible = true
      for (const o of thrown) o.visible = true
    }
    shots[layer] = out.toDataURL('image/png')
  }
  // Where the car and the Brekka house land in the frame, for the notes.
  const view = stage.view
  // null for a point behind the lens, which project() would mirror into the frame.
  const mark = (p: T.Vector3) => { const q = p.clone().project(view); return q.z > 1 ? null : [+((q.x + 1) / 2).toFixed(3), +((1 - q.y) / 2).toFixed(3)] }
  const house = new T.Vector3(-7.43, 0, -18.35)
  house.y = ground(house.x, house.z) + 4
  const centre = model.root.position.clone()
  const probe = request.probe ? near(...request.probe) : undefined
  // Each tyre's contact patch on the ground, in the frame and on screen.
  const yaw = rad(frame.heading), fx = Math.sin(yaw), fz = -Math.cos(yaw)
  const wheels = Object.fromEntries(([['FL', -1, -1], ['FR', -1, 1], ['RL', 1, -1], ['RR', 1, 1]] as const).map(([name, axle, side]) => {
    const off = axle < 0 ? Math.abs(model.axles.front) : -model.axles.rear
    const wx = x + off * fx - side * .78 * fz, wz = z + off * fz + side * .78 * fx
    return [name, { frame: [+wx.toFixed(2), +wz.toFixed(2)], px: mark(new T.Vector3(wx, ground(wx, wz) + .02, wz)) }]
  }))
  // The directions the scene really lit with: each directional light and the sky's sun or moon.
  const toSky = (v: T.Vector3) => { const n = v.clone().normalize(); return [+((Math.atan2(n.x, -n.z) / rad(1) + 360) % 360).toFixed(2), +(Math.asin(n.y) / rad(1)).toFixed(2)] }
  const lights: number[][] = [], skies: number[][] = []
  scene.traverse(o => {
    if (o instanceof T.DirectionalLight && o.visible) lights.push([...toSky(o.position.clone().sub(o.target.position)), +o.intensity.toFixed(2)])
    if (o instanceof T.Mesh && o.material instanceof T.ShaderMaterial && o.material.uniforms.lightDirection?.value instanceof T.Vector3) skies.push(toSky(o.material.uniforms.lightDirection.value))
  })
  return { probe, shots, eye: eye.toArray(), target: target.toArray(), car: centre.toArray(), ground: [ground(x, z), ground(frame.eye[0], frame.eye[1])],
    screen: { car: mark(centre.clone().setY(centre.y + .7)), house: mark(house), sky: skies[0] ? mark(eye.clone().add(skyVector(skies[0]).multiplyScalar(1000))) : null,
      ...Object.fromEntries(Object.entries(request.marks ?? {}).map(([name, [mx, mz, mh]]) => [name, mark(new T.Vector3(mx, ground(mx, mz) + mh, mz))])) },
    wheels, lights, skies, buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight] }
}

// What the live title would cost: build the field, then draw frames at the
// menu's own size with the car parked on its mark, reading one pixel back
// after each frame so the GPU's time counts too.
async function bench(request: Request & { frames: number }) {
  const { season, frame, ratio, plate, frames } = request
  const t0 = performance.now()
  const { model, ground } = build(season, plate, request.car)
  const t1 = performance.now()
  const at = (p: [number, number, number]) => new T.Vector3(p[0], ground(p[0], p[1]) + p[2], p[1])
  const eye = at(frame.eye)
  const [bearing, pitch] = frame.look.map(rad)
  const target = eye.clone().add(new T.Vector3(Math.sin(bearing) * Math.cos(pitch), Math.sin(pitch), -Math.cos(bearing) * Math.cos(pitch)).multiplyScalar(40))
  seat(model, ground, frame.car[0], frame.car[1], frame.heading)
  renderer.setPixelRatio(ratio)
  stage.prepareField(model.root.parent as T.Group)
  const t2 = performance.now()
  const px = new Uint8Array(4)
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
  stage.drawField(eye, target, frame.fov, 1 / 60, model, 0)
  sync()
  const t3 = performance.now()
  const times: number[] = []
  for (let i = 0; i < frames; i++) {
    const a = performance.now()
    model.update(1 / 60, 0, frame.steer, false, false, true)
    stage.drawField(eye, target, frame.fov, 1 / 60, model, 0)
    sync()
    times.push(performance.now() - a)
  }
  times.sort((a, b) => a - b)
  const q = (f: number) => +times[Math.min(times.length - 1, Math.floor(f * times.length))].toFixed(2)
  const r = renderer.info
  return { season, ratio, buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], buildMs: Math.round(t1 - t0), prepareMs: Math.round(t2 - t1),
    firstFrameMs: Math.round(t3 - t2), frameMs: { p50: q(.5), p95: q(.95), max: q(1) },
    calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures, programs: r.programs?.length }
}

await Promise.all([document.fonts.load('800 40px "Barlow Condensed"')])
const info = gl.getExtension('WEBGL_debug_renderer_info')
// Named meshes near a point, to read what a frame shows.
function near(x: number, z: number, r: number) {
  const out: string[] = [], box = new T.Box3(), c = new T.Vector3()
  scene.traverse(o => {
    if (!(o instanceof T.Mesh) || !o.geometry) return
    if (o instanceof T.InstancedMesh) {
      // One instance at a time: a valley-wide batch has a valley-wide box.
      const m = new T.Matrix4(), p = new T.Vector3()
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m)
        p.setFromMatrixPosition(m.premultiply(o.matrixWorld))
        if (Math.hypot(p.x - x, p.z - z) < r) out.push(o.name + ' #' + i + ' @' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + ',' + p.z.toFixed(1))
      }
      return
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    box.copy(o.geometry.boundingBox!).applyMatrix4(o.matrixWorld)
    box.getCenter(c)
    const size = box.getSize(new T.Vector3())
    if (size.x > 400 || size.z > 400) return
    if (Math.hypot(c.x - x, c.z - z) < r) out.push(o.name + ' @' + c.x.toFixed(1) + ',' + c.z.toFixed(1) + ' size ' + size.x.toFixed(1) + 'x' + size.y.toFixed(1) + 'x' + size.z.toFixed(1))
  })
  return out
}
Object.assign(window, { still, bench, near, ready: { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown' } })
