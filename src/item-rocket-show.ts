import * as T from 'three'
import { amp, heatColors } from './item-core'
import { build, enamel, type ItemModel } from './item-models'
import type { BlastView, CarView, FrameView, ItemShow, ShotView, ShowLayer } from './item-show'
import type { ItemEvent, ItemShot } from './race-items'

// How the Basúka and the Eltiflaug look (decision §2.7; Opus §6.3). Rocket
// bodies are the item-models rocket and seeker on two instanced pools; their
// flames, smoke trails and the homing lock bracket share one instanced puff
// pool on the plain instanced colour program the track sparks and the blast
// debris already use. The kit draws every detonation from the blast event;
// this show adds the muzzle pop, the harmless end-of-life pop and the trails.

export const rocketShowCaps = {rockets:24, seekers:24, puffs:264, trail:192} as const
// One trail puff per 2.5 m of flight on High, 5 m on Medium and Low, each
// living 0.8 s (decision §2.7 fill-rate guards).
export const trailSpacing = {high:2.5, lower:5} as const
export const trailLife = .8
// Flight height of a rocket over the road, and the homing launch hop.
const flight = 1.15, hop = 2.5
// Show-drawn pops take blast ids below zero so they never meet an event id.
const popBase = -1_000_000
// Seat colours for straight-rocket trails (split-hud.css ice and gold), and
// vermilion for every other car; the homing trail is always red.
export const trailTint = {own:[0x9feaff,0xffd45c], rival:0xff6a3d, homing:0xff2f45} as const
const smoke = 0xf4efe6, bracketRed = 0xff2340, flameOuter = 0xff8a22, flameInner = 0xfff1a8

// SVG art in a 100 by 100 box, in the HUD's outlined style.
const bazookaIcon = `<g transform="rotate(-24 50 50)">
  <path d="M12 38H66L74 30H86V70H74L66 62H12Z" fill="#173a8c" stroke="#fff4cf" stroke-width="5" stroke-linejoin="round"/>
  <path d="M14 40H64L70 34H84V46H14Z" fill="#3f86ff"/>
  <path d="M30 40V60M50 40V60" stroke="#ffb21a" stroke-width="5"/>
  <path d="M84 36 97 44V56L84 64Z" fill="#ff3726" stroke="#fff4cf" stroke-width="4" stroke-linejoin="round"/>
  <path d="M40 62H58V82H40Z" fill="#364c70" stroke="#fff4cf" stroke-width="4"/>
  <path d="M4 44 12 40V60L4 56Z" fill="#ffed65" stroke="#ff8a22" stroke-width="3"/>
</g>
<g fill="#ff3726" stroke="#fff4cf" stroke-width="3">
  <path d="M8 88 20 82 24 90 12 96Z"/><path d="M22 80 34 74 38 82 26 88Z"/><path d="M36 72 48 66 52 74 40 80Z"/>
</g>`
const homingIcon = `<path d="M14 84C2 62 30 58 22 40 15 25 34 14 46 22" fill="none" stroke="#ff2f45" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 11"/>
<g transform="rotate(-40 58 44)">
  <path d="M22 44C22 32 40 28 58 30H78C92 30 98 40 98 44S92 58 78 58H58C40 60 22 56 22 44Z" fill="#ff3726" stroke="#fff4cf" stroke-width="5"/>
  <path d="M58 31H78C90 31 95 38 96 42H58Z" fill="#ff7a5c"/>
  <circle cx="80" cy="44" r="10" fill="#fffbe5" stroke="#0a142c" stroke-width="4"/>
  <circle cx="83" cy="42" r="4.5" fill="#0a142c"/>
  <path d="M22 44 8 30 14 44 8 58Z" fill="#37f6ff" stroke="#fff4cf" stroke-width="3" stroke-linejoin="round"/>
  <path d="M46 30 38 16 56 30ZM46 58 38 72 56 58Z" fill="#37f6ff" stroke="#fff4cf" stroke-width="3" stroke-linejoin="round"/>
</g>`

// A viewing seat's own car as the last frame posed it: where it is, where
// it was the frame before, and its heading. frame is the seat's frame count
// when it was seen.
interface Pose {x:number, y:number, z:number, px:number, py:number, pz:number, fx:number, fy:number, fz:number, frame:number}
// One rocket's trail state: its last puff point, the clock when a view last
// drew it, and its tint, which every view resolves at draw time. wide is how
// much larger a hot rocket's smoke is.
interface Trail {x:number, y:number, z:number, seen:number, tint:number, wide:number}

// Per scene: the pools, the trail puffs and each rocket's trail state.
interface Scene {
  // Hidden while nothing is drawn, like the rest of the item layer; the
  // warm-up reveals hidden nodes and empty pools to link their programs.
  root:T.Group
  rockets:T.InstancedMesh
  seekers:T.InstancedMesh
  puffs:T.InstancedMesh
  trail:Float32Array        // x, y, z, born
  shots:Int32Array          // the shot id of each trail puff
  trailCount:number
  trailNext:number
  last:Map<number,Trail>
  targets:Set<number>
  // Each split-screen seat's clock; trails age on the later one, as the kit does.
  times:[number, number]
  spacing:number
  // Each seat's frame count and own car, and this view's lens line.
  frames:[number, number]
  poses:[Pose, Pose]
  lens:Float32Array
  guarded:boolean
}

const matrix = new T.Matrix4(), spot = new T.Vector3(), turn = new T.Quaternion(), roll = new T.Quaternion()
const scale = new T.Vector3(), forward = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3()
const color = new T.Color(), axisZ = new T.Vector3(0,0,1), axisY = new T.Vector3(0,1,0)
const geometryOf = (model:ItemModel) => {
  const geometry = model.parts[0].geometry
  return geometry
}

function pool(name:string, geometry:T.BufferGeometry, material:T.Material, count:number, colors:boolean) {
  const mesh = new T.InstancedMesh(geometry, material, count)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  if(colors){
    mesh.setColorAt(0, color.set(0xffffff))
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  }
  return mesh
}

function makeScene(layer:ShowLayer):Scene {
  const rocket = build('rocket'), seeker = build('seeker')
  const high = layer.blasts.budget.alpha >= 480
  const root = new T.Group()
  root.name = 'Rockets'
  root.visible = false
  const scene:Scene = {
    root,
    rockets:pool('Basúka rockets', geometryOf(rocket), enamel, rocketShowCaps.rockets, false),
    seekers:pool('Eltiflaug rockets', geometryOf(seeker), enamel, rocketShowCaps.seekers, false),
    // The plain instanced colour program of the track sparks and debris.
    puffs:pool('Rocket flames, trails and lock brackets', new T.IcosahedronGeometry(1, 1),
      new T.MeshBasicMaterial({toneMapped:false}), rocketShowCaps.puffs, true),
    trail:new Float32Array(rocketShowCaps.trail*4), shots:new Int32Array(rocketShowCaps.trail),
    trailCount:0, trailNext:0, last:new Map(), targets:new Set(), times:[0, 0],
    spacing:high ? trailSpacing.high : trailSpacing.lower,
    frames:[0, 0], poses:[pose(), pose()], lens:new Float32Array(9), guarded:false,
  }
  root.add(scene.rockets, scene.seekers, scene.puffs)
  layer.root.add(root)
  return scene
}
const pose = ():Pose => ({x:0, y:0, z:0, px:0, py:0, pz:0, fx:0, fy:0, fz:-1, frame:-1})
let making:ShowLayer
const create = () => makeScene(making)
function sceneOf(layer:ShowLayer) {
  making = layer
  return layer.memory<Scene>('bazooka', create)
}
const clock = (scene:Scene) => Math.max(scene.times[0], scene.times[1])

// The lens guard (decision §2.7 fill-rate guards): no flame or trail puff
// comes within 6.5 m of the eye or covers the viewing seat's own car. The
// stage places the eye on a line through the car: at the nose in bumper
// view, about 5.8 m back and 2.1 m up in the chase view, and up to 10.3 m
// back and 4.2 m up in the wide one (src/stage.ts). A puff within hideNear
// of that line is not drawn; it grows back to full size by showFrom. The
// margin over 6.5 m covers the lens's sideways slip and a one-frame guess.
export const lensGuard = {hideNear:7.5, showFrom:10} as const
// Metres ahead of the car and metres up, for each point of the lens line.
const lensLine = [2, 1.2, -5.8, 2.1, -10.3, 4.2] as const

// The car pose this frame, guessed from the last two (the car hook runs
// after the shots), then the lens line through it.
function aimLens(scene:Scene, p:Pose) {
  let dx = p.x - p.px, dy = p.y - p.py, dz = p.z - p.pz
  if(dx*dx + dy*dy + dz*dz > 25) dx = dy = dz = 0
  for(let i = 0; i < 3; i++) {
    const ahead = lensLine[i*2], height = lensLine[i*2+1]
    scene.lens[i*3] = p.x + dx + p.fx*ahead
    scene.lens[i*3+1] = p.y + dy + p.fy*ahead + height
    scene.lens[i*3+2] = p.z + dz + p.fz*ahead
  }
}
function fromSegment(l:Float32Array, i:number, x:number, y:number, z:number) {
  const ax = l[i], ay = l[i+1], az = l[i+2]
  const bx = l[i+3] - ax, by = l[i+4] - ay, bz = l[i+5] - az
  const px = x - ax, py = y - ay, pz = z - az
  const t = Math.max(0, Math.min(1, (px*bx + py*by + pz*bz) / (bx*bx + by*by + bz*bz || 1)))
  return Math.hypot(px - bx*t, py - by*t, pz - bz*t)
}
// The share of its size a puff at this point keeps in this view.
function clearance(scene:Scene, x:number, y:number, z:number) {
  if(!scene.guarded) return 1
  const d = Math.min(fromSegment(scene.lens, 0, x, y, z), fromSegment(scene.lens, 3, x, y, z))
  if(d <= lensGuard.hideNear) return 0
  if(d >= lensGuard.showFrom) return 1
  const u = (d - lensGuard.hideNear) / (lensGuard.showFrom - lensGuard.hideNear)
  return u*u*(3 - 2*u)
}

function add(mesh:T.InstancedMesh, tint?:number) {
  if(mesh.count >= mesh.instanceMatrix.count) return false
  mesh.parent!.visible = true
  mesh.setMatrixAt(mesh.count, matrix)
  if(tint !== undefined) mesh.setColorAt(mesh.count, color.set(tint))
  mesh.count++
  mesh.visible = true
  mesh.instanceMatrix.needsUpdate = true
  if(tint !== undefined) mesh.instanceColor!.needsUpdate = true
  return true
}
function puff(scene:Scene, x:number, y:number, z:number, size:number, tint:number, sx = size, sz = size) {
  const keep = clearance(scene, x, y, z)
  if(!(size*keep > .001)) return
  matrix.compose(spot.set(x, y, z), turn, scale.set(sx*keep, size*keep, sz*keep))
  add(scene.puffs, tint)
}

// Smoke fades from the owner's tint to warm white while it grows, then
// shrinks away: an opaque cartoon puff, no alpha sorting.
function drawTrail(scene:Scene, time:number) {
  turn.identity()
  for(let i = 0; i < scene.trailCount; i++) {
    const age = time - scene.trail[i*4+3]
    if(age < 0 || age >= trailLife) continue
    const u = age / trailLife
    const x = scene.trail[i*4], y = scene.trail[i*4+1], z = scene.trail[i*4+2]
    const of = scene.last.get(scene.shots[i])
    const size = (.22 + .5*u) * (1 - u*u*u) * clearance(scene, x, y, z) * (of?.wide ?? 1)
    if(!(size > .001)) continue
    color.set(of?.tint ?? trailTint.rival).lerp(spotColor.set(smoke), Math.min(1, u*2.2))
    matrix.compose(spot.set(x, y, z), turn, scale.setScalar(size))
    if(scene.puffs.count >= scene.puffs.instanceMatrix.count) return
    scene.puffs.setMatrixAt(scene.puffs.count, matrix)
    scene.puffs.setColorAt(scene.puffs.count, color)
    scene.puffs.count++
    scene.puffs.visible = scene.root.visible = true
    scene.puffs.instanceMatrix.needsUpdate = true
    scene.puffs.instanceColor!.needsUpdate = true
  }
}
const spotColor = new T.Color()

function record(scene:Scene, x:number, y:number, z:number, born:number, id:number) {
  const i = scene.trailNext
  scene.trail[i*4] = x; scene.trail[i*4+1] = y; scene.trail[i*4+2] = z; scene.trail[i*4+3] = born
  scene.shots[i] = id
  scene.trailNext = (i + 1) % rocketShowCaps.trail
  scene.trailCount = Math.min(rocketShowCaps.trail, scene.trailCount + 1)
}

// Before this frame's shots: start the pools again and redraw the puffs
// that outlive their rockets. A clock that goes back is a Retry.
let expireAt = 0, expiring:Map<number,Trail>
function expire(trail:Trail, id:number) {
  if(expireAt - trail.seen > 1) expiring.delete(id)
}
function frame(view:FrameView) {
  const scene = sceneOf(view.layer)
  const seat = view.seat ? 1 : 0
  if(view.time < scene.times[seat] - .25) {
    scene.trailCount = scene.trailNext = 0
    scene.last.clear()
    scene.times[0] = scene.times[1] = view.time
    scene.poses[0].frame = scene.poses[1].frame = -1
  }
  scene.times[seat] = view.time
  const now = clock(scene)
  // The lens guard needs this seat's own car from its last frame.
  const p = scene.poses[seat]
  scene.guarded = !view.prime && p.frame === scene.frames[seat]
  scene.frames[seat]++
  if(scene.guarded) aimLens(scene, p)
  scene.rockets.count = scene.seekers.count = scene.puffs.count = 0
  scene.rockets.visible = scene.seekers.visible = scene.puffs.visible = scene.root.visible = false
  scene.targets.clear()
  expireAt = now
  expiring = scene.last
  scene.last.forEach(expire)
  if(!view.prime && view.motion) drawTrail(scene, now)
}

// Every car hook: keep the viewing seat's own car for the next frame's guard.
const heading = new T.Vector3()
function watch(view:CarView) {
  if(!view.own || view.prime) return
  const scene = sceneOf(view.layer)
  const seat = view.seat ? 1 : 0, p = scene.poses[seat], at = view.root.position
  if(p.frame === scene.frames[seat]) return
  const steady = p.frame === scene.frames[seat] - 1
  p.px = steady ? p.x : at.x; p.py = steady ? p.y : at.y; p.pz = steady ? p.z : at.z
  p.x = at.x; p.y = at.y; p.z = at.z
  heading.set(0, 0, -1).applyQuaternion(view.root.quaternion)
  p.fx = heading.x; p.fy = heading.y; p.fz = heading.z
  p.frame = scene.frames[seat]
}

function projectile(shot:ItemShot, view:ShotView, homing:boolean) {
  const scene = sceneOf(view.layer)
  if(view.prime) return
  const back = shot.speed < 0
  const life = homing ? 7 : 3
  // The homing launch hop: up and over the shooter's bonnet, harmless.
  const air = homing && !back ? Math.min(1, Math.max(0, (life - shot.life) / .35)) : 1
  const height = flight + hop*4*air*(1 - air)
  up.copy(view.normal)
  forward.set(0, 0, -1).applyQuaternion(view.basis)
  if(back) forward.negate()
  right.crossVectors(forward, up).normalize()
  turn.copy(view.basis)
  if(back) turn.multiply(roll.setFromAxisAngle(axisY, Math.PI))
  const t = view.motion ? view.time : 0
  // The homing rocket rolls along a corkscrew; a straight rocket holds still.
  const spin = homing && view.motion ? shot.distance * .9 : 0
  if(homing) turn.multiply(roll.setFromAxisAngle(axisZ, spin))
  if(homing && shot.target >= 0) scene.targets.add(shot.target)
  const x = view.origin.x + up.x*height, y = view.origin.y + up.y*height, z = view.origin.z + up.z*height
  view.at?.set(x, y, z)
  const wide = amp(shot.heat)
  // The broad bazooka volley shares one collider and one smoke history.
  // Seekers already split into a shot per target in the simulation.
  const volley = homing ? 1 : shot.level ?? 1
  for(let i=0;i<volley;i++){
    spot.set(x,y,z).addScaledVector(right,(i-(volley-1)*.5)*1.65)
    matrix.compose(spot,turn,scale.setScalar((homing ? 1.25 : 1.35)*wide))
    add(homing ? scene.seekers : scene.rockets)
  }
  // Flame: an orange cone with a pale core, flickering with Motion on.
  const flicker = view.motion ? 1 + .18*Math.sin(t*61 + shot.distance) : 1
  const tail = (homing ? 1.15 : 1)*wide
  const fx = x - forward.x*tail, fy = y - forward.y*tail, fz = z - forward.z*tail
  turn.copy(view.basis)
  if(back) turn.multiply(roll.setFromAxisAngle(axisY, Math.PI))
  for(let i=0;i<volley;i++){
    spot.set(fx,fy,fz).addScaledVector(right,(i-(volley-1)*.5)*1.65)
    const {x:cx,y:cy,z:cz}=spot
    puff(scene, cx - forward.x*.3, cy - forward.y*.3, cz - forward.z*.3, .24*flicker*wide, shot.heat ? heatColors[shot.heat] : flameOuter, .24*flicker*wide, .62*flicker*wide)
    puff(scene, cx - forward.x*.12, cy - forward.y*.12, cz - forward.z*.12, .14*wide, flameInner, .14*wide, .34*flicker*wide)
  }
  turn.identity()
  // The tint follows the shot, not the view: the owner's seat colour once
  // any view sees the shot as its own, so a split-screen seat sees its own
  // rocket in its own colour in both views. Bots use vermilion.
  const id = shot.id ?? 0, now = clock(scene)
  const ax = fx - forward.x*.5, ay = fy - forward.y*.5, az = fz - forward.z*.5
  let at = scene.last.get(id)
  const fresh = !at
  if(!at) scene.last.set(id, at = {x:ax, y:ay, z:az, seen:now, tint:homing ? trailTint.homing : trailTint.rival, wide})
  at.seen = now
  // A hot one burns in its flames' colour, whoever fired it.
  if(shot.heat) at.tint = heatColors[shot.heat]
  else if(!homing && view.own) at.tint = trailTint.own[view.seat] ?? trailTint.own[0]
  const tint = at.tint
  if(view.motion) {
    // One puff per spacing of travel since the last, at the flame.
    if(!fresh) {
      let gap = Math.hypot(ax - at.x, ay - at.y, az - at.z)
      const speed = Math.max(1, Math.abs(shot.speed))
      while(gap >= scene.spacing) {
        const k = scene.spacing / gap
        at.x += (ax - at.x)*k; at.y += (ay - at.y)*k; at.z += (az - at.z)*k
        gap -= scene.spacing
        const coil = homing ? spin - gap*.9 : 0
        const r = homing ? .38 : 0
        record(scene, at.x + (right.x*Math.cos(coil) + up.x*Math.sin(coil))*r, at.y + (right.y*Math.cos(coil) + up.y*Math.sin(coil))*r,
          at.z + (right.z*Math.cos(coil) + up.z*Math.sin(coil))*r, now - gap/speed, id)
      }
    }
  } else {
    // Motion off: a short still trail behind the flame.
    at.x = ax; at.y = ay; at.z = az
    for(let i = 1; i <= 3; i++) puff(scene, fx - forward.x*i*1.1, fy - forward.y*i*1.1, fz - forward.z*i*1.1, .34 - i*.05, i === 1 ? tint : smoke)
  }
  // The harmless end of a rocket's life: a confetti pop in the air (the
  // kit's quiet variant: star and confetti, no fire or smoke).
  if(shot.life <= .06) view.layer.blasts.blast(popBase - id*2 - (homing ? 1 : 0), 'S', homing ? 'homing' : 'bazooka',
    x, y, z, 1.5, 'circuit', true, 0)
}

// The muzzle: a star pop at the roof, where the launcher sits.
function muzzle(event:ItemEvent, view:BlastView) {
  const n = view.normal, o = view.origin
  view.layer.blasts.blast(event.id, 'S', event.item ?? 'bazooka', o.x + n.x*1.7, o.y + n.y*1.7, o.z + n.z*1.7, 1.2, 'circuit',
    view.quiet, event.age, view.surface, view.water, n)
}

// The bracket's six bars as x = a*w + b, y = c*h, width, and height = d*h + e
// for the bracket's half width w and half height h.
const bars = [
  -1, 0, 0, .07, 1, 0,   1, 0, 0, .07, 1, 0,
  -1, .16, 1, .2, 0, .07,   -1, .16, -1, .2, 0, .07,   1, -.16, 1, .2, 0, .07,   1, -.16, -1, .2, 0, .07,
] as const
// A red bracket at number-plate height on the homing rocket's car, its
// beat quickening as the rocket closes; aim marks sit on bodywork only.
function bracket(view:CarView) {
  const scene = sceneOf(view.layer)
  if(view.prime || view.hidden || !scene.targets.has(view.index)) return
  const root = view.root
  const beat = view.motion ? 1 + .14*Math.sin(view.time*18) : 1
  const z = view.fit.tail[2] + .2, y = .62, w = 1.05*beat, h = .42*beat
  turn.copy(root.quaternion)
  for(let i = 0; i < bars.length; i += 6) {
    spot.set(bars[i]*w + bars[i+1], y + bars[i+2]*h, z).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
    matrix.compose(spot, turn, scale.set(bars[i+3], bars[i+4]*h + bars[i+5], .07).multiply(root.scale))
    add(scene.puffs, bracketRed)
  }
}

// The homing mount shows its one rocket while held; the layer passes the
// charge count, which a one-shot item leaves at zero.
function homingMount():ItemModel {
  const model = build('homing')
  const animate = model.animate
  model.animate = (seconds, fire = 0, charges = 0, yaw) => animate(seconds, fire, fire > 0 ? 0 : Math.max(1, charges), yaw)
  return model
}

export const bazookaShow:ItemShow = {
  kind:'bazooka', icon:bazookaIcon, color:0xff6a1a, mount:'bazooka', launch:true,
  attach:layer => {sceneOf(layer)},
  frame,
  projectile:(shot, view) => projectile(shot, view, false),
  use:muzzle,
  car:(_state, view) => watch(view),
}
export const homingShow:ItemShow = {
  kind:'homing', icon:homingIcon, color:0xff2f45, mount:homingMount, launch:true,
  attach:layer => {sceneOf(layer)},
  projectile:(shot, view) => projectile(shot, view, true),
  use:muzzle,
  car:(_state, view) => {watch(view); bracket(view)},
}

export const rocketShows:readonly ItemShow[] = [bazookaShow, homingShow]
