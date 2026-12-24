// Served by scripts/course-films.mjs only: the eleven courses as short films, in the game's own picture.
//   air     the whole course from above while its line is drawn from the start, for the loading screen
//   piece   the field going through its best set piece, for the cards
//   tip     one trick of the race as it looks from behind the car: slide, prize, guard
import '@game/style.css'
import * as T from 'three'
import { aerialUniforms } from '@game/aerial-fog'
import { cars, makeTune } from '@game/cars'
import { circuitCards } from '@game/family-circuits'
import { readProfile } from '@game/profile'
import { drivers } from '@game/driver-roster'
import { applyDriverPlate, setPlateSeed } from '@game/plates'
import { localGridSize, Race } from '@game/race'
import { Stage } from '@game/stage'
import { loadStores } from '@game/stores'
import { terrainFor } from '@game/terrain-height'
import { road624 } from '@game/road-624'
import { makeTrackFrame, racingTracks } from '@game/tracks'
import { trainingTrack } from '@game/training-course'

await loadStores('/')

const win = window as any
const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k) }

// The line of light over the road: ink under white, so it reads on grass, gravel and water. In snow it is red.
function lineOver(track: any, width: number, lift: number, color: number, power: number, order: number) {
  const steps = Math.round(track.length / 6), at = new Float32Array((steps + 1) * 6), index: number[] = [], frame = makeTrackFrame()
  for (let i = 0; i <= steps; i++) {
    const { position: p, right: r } = track.at(i / steps * track.length, frame)
    at.set([p.x - r.x * width, p.y + lift, p.z - r.z * width, p.x + r.x * width, p.y + lift, p.z + r.z * width], i * 6)
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.BufferAttribute(at, 3))
  shape.setIndex(index)
  const paint = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide, fog: false, depthTest: false, depthWrite: false, transparent: true, toneMapped: true })
  const mesh = new T.Mesh(shape, paint)
  mesh.frustumCulled = false
  mesh.renderOrder = order
  return { mesh, reach: (share: number) => shape.setDrawRange(0, Math.round(steps * share) * 6) }
}

win.film = async ({ id, kind, light, winter, seconds, rate, at, tip, car: machine = 'cx30' }: { id: string, kind: 'air' | 'piece' | 'tip', light: any, winter?: boolean, seconds: number, rate: number, at?: number, tip?: string, car?: string }) => {
  let seed = 152624
  Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  setPlateSeed(0)
  document.body.dataset.screen = 'race'
  const p: any = Object.assign(readProfile(null), { quality: 'high', motion: true, master: 0, camera: 0, light, winter: !!winter, assist: true, car: machine })
  const stage: any = new Stage(document.querySelector('#scene') as HTMLElement, p)
  const track: any = [...racingTracks, road624, trainingTrack].find(t => t.id === id), car = cars.find(c => c.id === machine)!, tune = makeTune(car)
  const pool = [...machine === 'cx30' ? [] : ['cx30'], 'massey', 'corolla', 'lancer', 'massey-rally', 'legacy03', 'volvo', 'cx3', 'rover', 'massey-max', 'legacy01', 'massey-super', 'massey-rod']
  const race: any = new Race(track, car, tune, false, 'club', 0, true, pool.filter(id => id !== machine).slice(0, localGridSize - 1).map(id => cars.find(c => c.id === id)!), undefined, false, localGridSize, 'aron')
  applyDriverPlate('cx30', drivers.find(d => d.id === 'aron')!.plate)
  race.items.setSeed(7)
  race.seedGrid(7)
  // The road from the heath is kilometres of air: seen from above its haze must be thinner than from the wheel.
  await stage.start(race, tune, undefined, light, true, !!winter, kind === 'air' && id === 'road-624' ? 15000 : undefined)
  if (kind === 'air' && id === 'road-624') aerialUniforms.aerialVeil.value.x *= .12
  stage.adaptive = undefined
  const input: any = { throttle: 1, brake: 0, steer: 0, clutch: 0, boost: false, handbrake: false, item: false, itemBack: false, shiftUp: false, shiftDown: false, reset: false }, frame = makeTrackFrame()
  // The trick being shown: a slide through every long bend, the first prize fired, a shield raised under fire.
  let slide = 0, until = 0, rest = 0, held = 0
  const trick = (bend: number, s: number) => {
    const c = race.player, mine = race.items.states[0], far = track.at(c.distance + s * .5, frame).curvature, farther = track.at(c.distance + s, frame).curvature
    if (tip === 'slide') {
      if (!slide && race.time > rest && race.countdown <= 0 && s > 18 && Math.min(bend * Math.sign(far), Math.abs(far)) > .008 && Math.sign(farther) === Math.sign(bend)) { slide = Math.sign(bend); until = race.time + 2.2 }
      if (slide && (race.time > until || Math.sign(far) !== slide || Math.abs(far) < .004)) { slide = 0; rest = race.time + 1.4 }
      input.handbrake = !!slide
      if (slide) input.steer = race.drift.direction ? Math.max(-1, Math.min(1, (bend * s * s / (27.3 * c.car.grip) - .16 * c.lateral - .1 * c.sideSpeed - .23 * slide) / .77)) : slide
    }
    if (tip === 'prize') { held = mine.held && !mine.rolling ? held + 1 : 0; input.item = held === 66 || held === 110 || held === 150 }
    if (tip === 'guard') { if (!mine.held && !mine.shield) { mine.held = 'shield'; mine.rolling = 0 } input.item = mine.held === 'shield' && !mine.shield && mine.warning > 0 }
  }
  const step = () => {
    const c = race.player, s = c.speed, bend = track.at(c.distance + s * .14, frame).curvature
    input.throttle = race.countdown > .5 ? .6 : 1
    input.steer = Math.max(-1, Math.min(1, (bend * s * s * .46 - 9 * c.lateral - 3.2 * c.sideSpeed) / (22 * c.car.grip)))
    if (tip) trick(bend, s)
    race.step(1 / 120, input)
  }
  const live = stage.renderView, ticks = 120 / rate, frames = Math.round(seconds * rate)
  if (kind !== 'air') {
    const pieces: any[] = circuitCards[id].pieces as any, piece = pieces.find(q => q.kind === 'orbit') ?? pieces.filter(q => q.kind === 'air').at(-1)
    const from = at ?? piece.start - (piece.kind === 'orbit' ? 40 : 70)
    stage.renderView = () => {}
    let n = 0
    while (race.player.distance < from) { step(); if (from - race.player.distance < 90 && !(++n % 4)) stage.drawRace(race, 1 / 30) }
    stage.renderView = live
    let done = -1
    win.paint = (i: number) => { while (done < i) { done++; for (let k = 0; k < ticks; k++) step(); stage.drawRace(race, 1 / rate) } }
    return frames
  }
  // From the air: the whole line in the picture, the camera sinking and swinging towards the start.
  const box = new T.Box3(), land = terrainFor(track)
  for (let d = 0; d < track.length; d += 20) box.expandByPoint(track.at(d, frame).position)
  const centre = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()), reach = Math.hypot(size.x, size.z) / 2
  const begin = track.at(0, frame).position.clone(), out = begin.clone().sub(centre).setY(0).normalize()
  // Look along the long side of the course, from the end where the race begins.
  const long = size.z > size.x ? new T.Vector3(0, 0, Math.sign(out.z) || 1) : new T.Vector3(Math.sign(out.x) || 1, 0, 0), turn = Math.atan2(long.x, long.z)
  const broad = id === 'road-624' ? 2 : 1, under = lineOver(track, 9.5 * broad, 2, 0x04101d, 1, 900), over = lineOver(track, (winter ? 6 : 5) * broad, 2.2, winter ? 0xff3d14 : 0xffffff, winter ? 1.5 : 2.4, 901)
  // The flag at the line, as large as the course can bear.
  const cloth = document.createElement('canvas'), tall = reach * (id === 'road-624' ? .085 : .15)
  cloth.width = 96; cloth.height = 128
  const c = cloth.getContext('2d')!
  c.fillStyle = '#04101d'; c.fillRect(0, 0, 12, 128); c.fillRect(8, 0, 88, 68)
  for (let x = 0; x < 5; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#0b1522' : '#fff'; c.fillRect(12 + x * 16, 4 + y * 15, 16, 15) }
  c.fillStyle = '#fff'; c.fillRect(3, 3, 6, 122)
  const map = new T.CanvasTexture(cloth), flag = new T.Sprite(new T.SpriteMaterial({ map, fog: false, depthTest: false, depthWrite: false, transparent: true }))
  map.colorSpace = T.SRGBColorSpace
  flag.center.set(.06, 0); flag.renderOrder = 902; flag.position.copy(begin); flag.scale.set(tall * .75, tall, 1)
  stage.scene.add(under.mesh, over.mesh, flag)
  stage.renderView = live
  // The last picture holds the whole line right of the middle, the name goes on the left.
  const lens = new T.PerspectiveCamera(40, 16 / 9, 1, 20000), eye = new T.Vector3(), aim = new T.Vector3(), spot = new T.Vector3()
  const line = Array.from({ length: 160 }, (_, i) => track.at(i / 160 * track.length, frame).position.clone())
  const angle = turn + .2, tilt = .52
  let far = reach * 1.2
  aim.copy(centre)
  const stand = (a: number, distance: number, rise: number) => eye.set(aim.x + Math.sin(a) * distance * Math.cos(rise), aim.y + distance * Math.sin(rise), aim.z + Math.cos(a) * distance * Math.cos(rise))
  for (let pass = 0; pass < 24; pass++) {
    lens.position.copy(stand(angle, far, tilt)); lens.lookAt(aim); lens.updateMatrixWorld(); lens.updateProjectionMatrix()
    let left = 9, right = -9, low = 9, top = -9
    for (const point of line) { spot.copy(point).project(lens); left = Math.min(left, spot.x); right = Math.max(right, spot.x); low = Math.min(low, spot.y); top = Math.max(top, spot.y) }
    // Seen from the lens: the box it should fill is x -.42 to .93, y -.86 to .62.
    far *= Math.max(.8, Math.min(1.25, Math.max((right - left) / 1.35, (top - low) / 1.48)))
    const dx = (left + right) / 2 - .255, dy = (top + low) / 2 + .12, span = far * Math.tan(20 * Math.PI / 180)
    spot.set(1, 0, 0).applyQuaternion(lens.quaternion); aim.addScaledVector(spot, dx * span * 16 / 9 * .8)
    spot.set(-Math.sin(angle), 0, -Math.cos(angle)); aim.addScaledVector(spot, dy * span / Math.sin(tilt) * .7)
  }
  // Above the heath the land ends sooner, so the camera stays nearer.
  const goal = aim.clone(), [swing, back] = id === 'road-624' ? [.3, .12] : [.62, .55]
  win.paint = (i: number) => {
    const t = i / (frames - 1), k = 1 - (1 - t) ** 2.6
    under.reach(ease(t / .62)); over.reach(ease(t / .62))
    aim.copy(goal)
    stand(angle + swing * (1 - k), far * (1 + back * (1 - k)), tilt * (1 - .28 * (1 - k)))
    eye.y = Math.max(eye.y, land.height(eye.x, eye.z) + 60)
    stage.renderView = () => {}
    stage.drawRace(race, 1 / rate)
    stage.renderView = live
    stage.drawPhoto(eye, aim, 40)
  }
  return frames
}
win.ready = true
