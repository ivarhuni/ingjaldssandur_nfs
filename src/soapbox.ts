import * as T from 'three'
import { cars, isTractor } from './cars'
import { driverPortrait } from './driver-art'
import { drivers } from './driver-roster'
import { paintPlate } from './plates'
import type { Car } from './types'

// Kassabílar: one soapbox kit for Kassabíla Karmageddon, themed from the
// garage vehicle a driver picked. The toy is a solid: it bounces and spins
// but never loses, bends or adds a part, so a hit only moves transforms
// and toggles an overlay that already exists.

// The breakable tape owns this yellow and every colour near it.
export const tapeYellow = '#FFC61A'
export const tapeClearance = 20

// Owner decision D1. Off: empty remote-control toys with a wind-up key.
// On: a helmeted driver sits in the tub instead of the key.
export const seatedDrivers = false

export type SoapboxTheme = { paint:string, trim:string, cab:boolean }

// Massey themes keep their tractor red and get a steel-framed roofed cab.
// The CX-30 keeps its dark metallic Soul Red Crystal. Garage colours that
// sit near the tape are swapped for the vehicle's other colour or cream.
export const soapboxThemes = {
  cx30: { paint:'#ac0922', trim:'#ff471e', cab:false },
  volvo: { paint:'#267553', trim:'#f4ead2', cab:false },
  lancer: { paint:'#efc8b2', trim:'#e44534', cab:false },
  legacy01: { paint:'#cd192e', trim:'#f4ead2', cab:false },
  legacy03: { paint:'#127459', trim:'#f4ead2', cab:false },
  corolla: { paint:'#f02522', trim:'#f7f4ee', cab:false },
  cx3: { paint:'#858e98', trim:'#33e2ed', cab:false },
  rover: { paint:'#22604f', trim:'#f4ead2', cab:false },
  massey: { paint:'#d72027', trim:'#ff4030', cab:true },
  'massey-rally': { paint:'#bc1923', trim:'#ff3424', cab:true },
  'massey-rod': { paint:'#ec2224', trim:'#ff4d27', cab:true },
  'massey-super': { paint:'#aa0c21', trim:'#ff1d13', cab:true },
  'massey-max': { paint:'#e91815', trim:'#ff331e', cab:true },
  motorbike: { paint:'#cd192e', trim:'#1a2027', cab:false },
  lundi: { paint:'#19bbe5', trim:'#ff6823', cab:false },
  toggi: { paint:'#00616b', trim:'#ff6823', cab:false },
} as const satisfies Record<Car['id'],SoapboxTheme>

// Same collision classes as the arena drivers (src/arena-sim.ts), so a
// soapbox changes nothing about the round's balance.
export function soapboxBody(car:Car) {
  return isTractor(car) ? { radius:1.22, mass:1.12 } : { radius:1.03, mass:1 }
}

// CIE76 distance in CIELAB (D65) from sRGB bytes.
function lab(r:number, g:number, b:number):[number,number,number] {
  const lin = (v:number) => { v /= 255; return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4 }
  const R = lin(r), G = lin(g), B = lin(b)
  const f = (t:number) => t > 216/24389 ? Math.cbrt(t) : (24389/27*t+16)/116
  const x = f((R*.4124564+G*.3575761+B*.1804375)/.95047)
  const y = f(R*.2126729+G*.7151522+B*.072175)
  const z = f((R*.0193339+G*.119192+B*.9503041)/1.08883)
  return [116*y-16, 500*(x-y), 200*(y-z)]
}
const bytes = (hex:string) => { const n = parseInt(hex.replace('#',''),16); return [n>>16&255, n>>8&255, n&255] as const }
const tape = lab(...bytes(tapeYellow))
function distance(r:number, g:number, b:number) {
  const [l, a, bb] = lab(r, g, b)
  return Math.hypot(l-tape[0], a-tape[1], bb-tape[2])
}
export function tapeDistance(hex:string) { return distance(...bytes(hex)) }

// Painted art (portraits, plate enamel and their blends) may carry golds.
// Repaint any texel near the tape in cream before it reaches a texture.
const cream = bytes('#f6e7c8')
export function clearTapeYellow(data:Uint8ClampedArray) {
  const near = new Map<number,boolean>()
  let changed = 0
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i+3]) continue
    const key = data[i]<<16 | data[i+1]<<8 | data[i+2]
    let hit = near.get(key)
    if (hit === undefined) near.set(key, hit = distance(data[i], data[i+1], data[i+2]) < tapeClearance)
    if (!hit) continue
    data[i] = cream[0]; data[i+1] = cream[1]; data[i+2] = cream[2]
    changed++
  }
  return changed
}

// A flag portrait: the roster driver for this vehicle that is not already
// on another flag in the round, or null for a plain bordered cloth.
export function soapboxPortrait(car:Car['id'], taken?:string|null):string|null {
  return drivers.find(d => d.car === car && d.id !== taken)?.id ?? null
}

// portrait: a driver id, null for a plain cloth, or left out for the
// first roster driver of the vehicle.
export type SoapboxOptions = { seated?:boolean, portrait?:string|null }
export type Soapbox = {
  root:T.Group
  theme:SoapboxTheme
  radius:number
  mass:number
  seated:boolean
  // Rear axle, metres behind the centre (positive Z points to the rear).
  axle:number
  // power 0-1, side -1 (hit from the left) or 1 (from the right)
  hit:(power:number, side:number) => void
  update:(dt:number, speed:number, motion?:boolean) => void
  dispose:() => void
}

const upright = 1.2 // s until the toy sits level again (A8 allows 1.5)
const swayLimit = 3 // s of continuous rocking at most; later hits let it settle
const dizzy = 1 // s of stars after the latest hit
const overlayLimit = 3 // s of continuous overlay at most (A8)
const wheelRadius = .36
const deck = 1.03 // top of the tub

function canvasTexture(width:number, height:number, paint:(c:CanvasRenderingContext2D) => void) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d', { willReadFrequently:true })
  if (!c) return null
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const finish = () => {
    const image = c.getImageData(0, 0, width, height)
    clearTapeYellow(image.data)
    c.putImageData(image, 0, 0)
    map.needsUpdate = true
  }
  paint(c)
  finish()
  return { map, c, finish }
}

function portraitFlag(id:string|null, trim:string) {
  const flag = canvasTexture(256, 192, c => {
    c.fillStyle = '#f7f4ee'
    c.fillRect(0, 0, 256, 192)
    c.strokeStyle = trim
    c.lineWidth = 16
    c.strokeRect(8, 8, 240, 176)
  })
  if (!flag || !id) return flag?.map ?? null
  // The cloth shows its border until the face has decoded.
  let live = true
  const image = new Image()
  image.onload = () => {
    if (!live) return
    flag.c.drawImage(image, 56, 24, 144, 144)
    flag.finish()
  }
  image.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(driverPortrait(id))
  flag.map.addEventListener('dispose', () => { live = false })
  return flag.map
}

export function makeSoapbox(car:Car, options:SoapboxOptions = {}):Soapbox {
  const theme:SoapboxTheme = soapboxThemes[car.id] ?? soapboxThemes[cars[0].id]
  const { radius, mass } = soapboxBody(car)
  const seated = options.seated ?? seatedDrivers
  const s = radius/1.03
  const root = new T.Group()
  root.name = `Kassabíll · ${car.id}`
  root.userData.propClass = 'car'
  const sway = new T.Group()
  sway.name = 'Sway'
  root.add(sway)

  const standard = (name:string, color:string, roughness:number, metalness = 0) =>
    new T.MeshStandardMaterial({ name, color, roughness, metalness })
  const paint = standard('Soapbox paint', theme.paint, .3, .2)
  const trim = standard('Soapbox trim', theme.trim, .45)
  const steel = standard('Soapbox steel', '#c9d1d9', .35, .8)
  const rubber = standard('Soapbox rubber', '#1d1f22', .85)
  const mesh = (name:string, geometry:T.BufferGeometry, material:T.Material, parent:T.Object3D = sway) => {
    const m = new T.Mesh(geometry, material)
    m.name = name
    m.castShadow = true
    parent.add(m)
    return m
  }
  const instanced = (name:string, geometry:T.BufferGeometry, material:T.Material, at:readonly (readonly [number,number,number])[], parent:T.Object3D = sway) => {
    const m = new T.InstancedMesh(geometry, material, at.length)
    m.name = name
    m.castShadow = true
    const place = new T.Matrix4()
    at.forEach((p, i) => m.setMatrixAt(i, place.makeTranslation(p[0], p[1], p[2])))
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingBox()
    m.computeBoundingSphere()
    parent.add(m)
    return m
  }

  // Tub, steel corner caps and the fat rubber bumper ring.
  const half = { x:.65*s, z:1*s }
  mesh('Body', new T.BoxGeometry(half.x*2, .62, half.z*2), paint).position.y = deck-.31
  const caps:[number,number,number][] = []
  for (const x of [-1, 1]) for (const y of [deck-.6, deck]) for (const z of [-1, 1]) caps.push([x*half.x, y, z*half.z])
  instanced('Steel caps', new T.BoxGeometry(.2, .2, .2), steel, caps).castShadow = false
  const ring = mesh('Bumper ring', new T.TorusGeometry(1, .14, 8, 32), rubber)
  ring.rotation.x = Math.PI/2
  ring.scale.set(.78*s, 1.08*s, 1)
  ring.position.y = .5

  const wheelShape = new T.CylinderGeometry(wheelRadius, wheelRadius, .24, 18).rotateZ(Math.PI/2)
  const wheels = [-1, 1].flatMap(x => [-1, 1].map(z => {
    const w = mesh('Wheel', wheelShape, rubber)
    w.position.set(x*.74*s, wheelRadius, z*.7*s)
    return w
  }))
  const hubShape = new T.CylinderGeometry(.14, .14, .26, 12).rotateZ(Math.PI/2)
  for (const w of wheels) mesh('Hub', hubShape, trim, w).castShadow = false

  // Rear plate, above the bumper ring so the chase camera always reads it.
  const plateMap = canvasTexture(512, 128, c => paintPlate(c, car.id, 0, 0, 512, 128))?.map ?? null
  const plateMaterial = new T.MeshStandardMaterial({ name:'Soapbox plate', color:'#ffffff', roughness:.5, map:plateMap })
  const plate = mesh('Plate', new T.PlaneGeometry(.76, .19), plateMaterial)
  plate.position.set(0, .8, half.z+.006)
  plate.castShadow = false

  // Tractor themes: steel uprights, cross rails and a red roof, as on every
  // Massey in the game. Other themes get a steel roll hoop.
  const cabTop = deck+1.25
  if (theme.cab) {
    const cab = new T.Group()
    cab.name = 'Cab'
    sway.add(cab)
    const ux = .58*s, uz = .55*s
    const posts:[number,number,number][] = []
    for (const x of [-1, 1]) for (const z of [-1, 1]) posts.push([x*ux, deck+.625, z*uz])
    instanced('Cab uprights', new T.CylinderGeometry(.05, .05, 1.25, 8), steel, posts, cab)
    // Two rails across the top, front and back, and one along each side.
    const rails = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), steel, 4)
    rails.name = 'Cab cross rails'
    const across = new T.Vector3(ux*2+.1, .07, .07), along = new T.Vector3(.07, .07, uz*2+.1)
    const m = new T.Matrix4(), q = new T.Quaternion(), at = new T.Vector3()
    const bars:[number,number,number,T.Vector3][] = [
      [0, cabTop-.05, -uz, across], [0, cabTop-.05, uz, across], [-ux, deck+.6, 0, along], [ux, deck+.6, 0, along],
    ]
    bars.forEach(([x, y, z, size], i) => rails.setMatrixAt(i, m.compose(at.set(x, y, z), q, size)))
    rails.instanceMatrix.needsUpdate = true
    rails.computeBoundingBox()
    rails.computeBoundingSphere()
    rails.castShadow = true
    cab.add(rails)
    mesh('Cab roof', new T.BoxGeometry(ux*2+.3, .08, uz*2+.3), paint, cab).position.y = cabTop+.04
  } else {
    const hoop = mesh('Roll hoop', new T.TorusGeometry(.45, .06, 8, 20, Math.PI), steel)
    hoop.position.set(0, deck, .15*s)
  }

  // A flag on the back carries the driver's portrait.
  const flagTop = (theme.cab ? cabTop+.7 : deck+1.25)
  const pole = mesh('Flag pole', new T.CylinderGeometry(.025, .025, flagTop-deck+.2, 6), steel)
  pole.position.set(-half.x+.08, (flagTop+deck)/2-.1, half.z-.12)
  pole.castShadow = false
  const portrait = options.portrait === undefined ? soapboxPortrait(car.id) : options.portrait
  const flagMaterial = new T.MeshStandardMaterial({
    name:'Soapbox flag', color:'#ffffff', roughness:.8, side:T.DoubleSide, map:portraitFlag(portrait, theme.trim),
  })
  const flag = mesh('Portrait flag', new T.PlaneGeometry(.56, .42), flagMaterial)
  flag.position.set(pole.position.x+.3, flagTop-.2, pole.position.z)
  flag.castShadow = false

  let key:T.Group|undefined
  if (seated) {
    const driver = new T.Group()
    driver.name = 'Driver'
    driver.position.set(0, deck-.1, .1*s)
    sway.add(driver)
    mesh('Torso', new T.BoxGeometry(.44, .46, .3), trim, driver).position.y = .23
    const helmet = mesh('Helmet', new T.SphereGeometry(.21, 16, 12), standard('Soapbox helmet', '#f7f4ee', .3), driver)
    helmet.position.y = .66
    mesh('Visor', new T.BoxGeometry(.3, .1, .06), standard('Soapbox visor', '#20303c', .2, .3), helmet).position.set(0, .02, -.19)
  } else {
    // Bows stay ahead of the rear face: from the chase camera nothing in
    // front of the plate can cover it, whatever angle the key has turned to.
    // Off the centre line, clear of the roll hoop and the cab uprights.
    const side = .2*s, at = half.z-.6
    key = new T.Group()
    key.name = 'Wind-up key'
    key.position.set(side, deck+.17, at)
    sway.add(key)
    const post = mesh('Key post', new T.CylinderGeometry(.05, .05, .2, 8), steel, sway)
    post.position.set(side, deck+.08, at)
    const shaft = mesh('Key shaft', new T.CylinderGeometry(.04, .04, .4, 8).rotateX(Math.PI/2), steel, key)
    shaft.position.z = .2
    const bow = new T.TorusGeometry(.13, .04, 8, 18).rotateY(Math.PI/2)
    const bows = [-.15, .15].map(y => { const m = mesh('Key bow', bow, trim, key); m.position.set(0, y, .42); return m })
    for (const m of [post, shaft, ...bows]) m.castShadow = false
  }

  // Dizzy stars: built once, hidden, shown after a hit. Only on an empty toy:
  // stars over a seated driver's helmet would animate a dazed person, and no
  // hit ever animates harm on a driver figure.
  const stars = new T.Group()
  stars.name = 'Dizzy stars'
  stars.visible = false
  if (!seated) {
    stars.position.y = (theme.cab ? cabTop : deck+.9)+.35
    sway.add(stars)
    const starMaterial = new T.MeshStandardMaterial({ name:'Soapbox stars', color:'#dff6ff', emissive:'#7fc8ff', emissiveIntensity:.6, roughness:.4 })
    const starRing = Array.from({ length:4 }, (_, i) => [Math.cos(i*Math.PI/2)*.45, 0, Math.sin(i*Math.PI/2)*.45] as const)
    instanced('Stars', new T.OctahedronGeometry(.11), starMaterial, starRing, stars).castShadow = false
  }

  // since: time from the latest hit (stars). age: time from the latest hit
  // that rocked the toy. phase: the rocking clock, kept through a re-hit so
  // the swing never jumps back to zero. run: continuous rocking so far.
  let since = Infinity, age = Infinity, phase = 0, hop = Infinity, run = 0
  let amplitude = 0, side = 1, overlay = 0
  const envelope = () => age < upright ? amplitude*(1-age/upright)**2 : 0
  const hit = (strength:number, from:number) => {
    const power = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0
    since = 0
    // A pile-up lets the toy settle once it has rocked for the limit.
    if (age < upright && run >= swayLimit) return
    if (age >= upright) {
      phase = 0
      run = 0
      side = from < 0 ? -1 : 1
    }
    if (hop >= .5) hop = 0
    amplitude = Math.max(envelope(), power)
    age = 0
  }
  const update = (dt:number, speed:number, motion = true) => {
    if (!(dt >= 0) || !Number.isFinite(dt)) return
    const pace = Number.isFinite(speed) ? speed : 0
    for (const w of wheels) w.rotation.x -= pace*dt/wheelRadius
    if (key) key.rotation.z += pace*dt*.6
    since += dt
    age += dt
    hop += dt
    phase += dt
    // A pile-up of hits keeps the stars off once they have shown for the limit.
    overlay = since < dizzy ? overlay+dt : 0
    const shown = since < dizzy && overlay <= overlayLimit
    stars.visible = shown && !seated
    if (shown && motion) stars.rotation.y += dt*4
    if (!motion || age >= upright) {
      sway.rotation.set(0, 0, 0)
      sway.position.y = 0
      run = 0
      return
    }
    run += dt
    const swing = envelope()
    // A stronger re-hit eases in over a few frames instead of snapping.
    const ease = -Math.expm1(-40*dt)
    sway.position.y = hop < .5 ? amplitude*.35*Math.sin(Math.PI*hop/.5) : 0
    sway.rotation.z += (side*swing*.35*Math.sin(phase*14)-sway.rotation.z)*ease
    sway.rotation.x += (swing*.12*Math.sin(phase*11)-sway.rotation.x)*ease
  }
  const dispose = () => {
    const seen = new Set<{ dispose:() => void }>()
    root.traverse(o => {
      const m = o as T.Mesh
      if (m.geometry) seen.add(m.geometry)
      if (m.material) for (const material of [m.material].flat()) {
        seen.add(material)
        const map = (material as T.MeshStandardMaterial).map
        if (map) seen.add(map)
      }
      if ((o as T.InstancedMesh).isInstancedMesh) seen.add(o as T.InstancedMesh)
    })
    for (const item of seen) item.dispose()
  }
  return { root, theme, radius, mass, seated, axle:.7*s, hit, update, dispose }
}
