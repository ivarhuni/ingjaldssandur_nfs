import * as THREE from 'three'
import { festivalLight } from './race-festival-light'
import type { RoadLights } from './road-reflections'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { airstrip } from './airstrip'
import { activeGraphics } from './graphics'
import { tr } from './i18n'
import { isDescent } from './descent'
import { ranged } from './descent-scenery'
import { brakingDistances, brakingZones, descentPosts, descentSites, descentTurns } from './descent-props'
import { gateHalfSpan, lampStrength, onGravel, roadPrints, roadSurface, runwayBlend } from './road-surface'
import { finishRibbons } from './finish-ribbons'
import { isRacingTrack } from './tracks'
import { raceFlags } from './race-flags'
import { gateLift, gridSignals, signalGlow, type SignalPose } from './grid-signals'
import { brakingFaces, chevronFace, fadeTurnBoards, gantryFace, glare, localityFace } from './road-signs'
import { terrainFor } from './terrain-height'
import { rivers, thvera } from './terrain-hydrography'
import { shale, stoneSteps } from './road-stones'
import { drain, type Steps } from './steps'
import { RoadMarkers } from './road-markers'
import { plateSteps, type ValleySky } from './galvanized'
import { fixtureOffset, openScenery, openShoulder } from './open-scenery'
import { Guardrails } from './guardrail'
import { bridgeSection, bridgeFinish, stageBridge } from './bridge-parapet'

type Triple = [number, number, number]
export type Frame = ReturnType<typeof frame>
const white = 0xe0fcff, orange = 0xff3b0e, cyan = 0x80fcff, graphite = 0x1a2634

// Upright road furniture follows the tangent in plan but stays plumb on hills.
function frame(track: Track, d: number) {
  const { position, right, curvature } = track.at(d)
  const yaw = Math.atan2(-right.z, right.x)
  function point(x: number, y: number, z = 0) {
    return new THREE.Vector3(
      position.x + right.x * x - right.z * z,
      position.y + y,
      position.z + right.z * x + right.x * z,
    )
  }
  return { point, yaw, curvature }
}

export class Batch {
  renderOrder = 0
  matrices: THREE.Matrix4[] = []
  colors: number[] = []
  private readonly scale = new THREE.Vector3()
  constructor(readonly geometry: THREE.BufferGeometry, readonly material: THREE.Material,
              private readonly depth?: THREE.MeshDepthMaterial) {}

  place(p: THREE.Vector3, q: THREE.Quaternion, scale: Triple, color: number) {
    this.matrices.push(new THREE.Matrix4().compose(p, q, this.scale.fromArray(scale)))
    this.colors.push(color)
  }

  add(f: Frame, center: Triple, size: Triple, color: number, yaw = 0, roll = 0) {
    const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, f.yaw + yaw, roll, 'YXZ'))
    this.place(f.point(...center), rot, size, color)
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, width: number, height: number, color: number) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
    const len = Math.hypot(dx, dy, dz)
    const rot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-Math.asin(dy / len), Math.atan2(dx, dz), 0, 'YXZ'),
    )
    this.place(a.clone().lerp(b, 0.5), rot, [width, height, len + 0.014], color)
  }

  finish(group: THREE.Group, name: string, range?: number) {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.matrices.length)
    mesh.name = name
    mesh.renderOrder = this.renderOrder
    if (this.depth) mesh.customDepthMaterial = this.depth
    const palette = new Map<number, THREE.Color>()
    for (let i = 0; i < mesh.count; ++i) {
      mesh.setMatrixAt(i, this.matrices[i])
      const hex = this.colors[i]
      let color = palette.get(hex)
      if (!color) {
        color = new THREE.Color(hex)
        palette.set(hex, color)
      }
      mesh.setColorAt(i, color)
    }
    group.add(range ? ranged(mesh, range) : mesh)
    return mesh
  }

  // The chase camera and the small moving shadow camera cull independently.
  // Keep identical geometry and materials, but give each area its own bounds.
  finishSpatial(group: THREE.Group, name: string, cellSize = 420, range?: number) {
    drain(this.spatialSteps(group,name,cellSize,range))
  }

  *spatialSteps(group: THREE.Group, name: string, cellSize = 420, range?: number): Steps<void> {
    const cells = new Map<string, Batch>()
    for (let i = 0; i < this.matrices.length; ++i) {
      const matrix = this.matrices[i], e = matrix.elements
      const key = Math.floor(e[12] / cellSize) + ',' + Math.floor(e[14] / cellSize)
      let cell = cells.get(key)
      if (!cell) {
        cell = new Batch(this.geometry, this.material)
        cell.renderOrder = this.renderOrder
        cells.set(key, cell)
      }
      cell.matrices.push(matrix)
      cell.colors.push(this.colors[i])
    }
    for (const cell of cells.values()) {
      yield
      cell.finish(group, name, range)
    }
  }
}

function printed(map: THREE.Texture, geometry = new THREE.PlaneGeometry()) {
  const face = new Batch(geometry, new THREE.MeshBasicMaterial({ map, toneMapped: false, side: THREE.DoubleSide }))
  // At a distance the 7.5 mm gap between a print and its steel panel can
  // round to zero in the depth buffer. Keep depth testing for occluders,
  // but draw the ink last on a tie, independent of shader link order.
  face.renderOrder = 1
  return face
}

function fixtures(time: THREE.Uniform<number>, glow: number, light: SkyLight, track: Track, grit: THREE.Texture) {
  const flag = raceFlags(time, light, track)
  const lenses = new Batch(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }))
  lenses.renderOrder = 1
  return {
    span: new Batch(new THREE.BoxGeometry(), bridgeFinish(grit,light==='rain')),
    steel: new Batch(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({
      metalness: 0.3, roughness: 0.49,
    })),
    lenses,
    halos: new Batch(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
      transparent: true, map: glare(), blending: THREE.AdditiveBlending, depthWrite: false,
      opacity: 0.73 * glow, toneMapped: false,
    })),
    banner: new Batch(flag.geometry,flag.material,flag.depth),
    nameplate: printed(gantryFace()),
    direction: printed(chevronFace(isDescent(track))),
  }
}
type Kit = ReturnType<typeof fixtures>

function gate(track: Track, { steel, lenses, halos, nameplate, banner }: Kit, finish = false) {
  const stage = isDescent(track)
  const station = finish ? track.length : stage ? 2.5 : 0
  const f = frame(track, station)
  const lift = gateLift
  const span = gateHalfSpan(track)
  const airfield = track.id === 'airport'
  const flagStations = stage ? [-27, -13, 12, 26] : airfield ? [-23, -11, 14] : [-33, -21, -11, 10, 22, 36]
  const silver = 0x7e90a4
  // Double-sided lit panel on an open steel truss.
  steel.add(f, [0, 5.94 + lift, 0], [2 * span + 0.44, 1.77, 0.81], graphite)
  for (const side of [-1, 1]) {
    const x = side * span, back = side === -1 ? Math.PI : 0
    nameplate.add(f, [0, 5.94 + lift, side * 0.423], [2 * span + 0.31, 1.66, 1], 0xffffff, back)
    for (const y of [5.04 + lift, 6.84 + lift]) {
      steel.add(f, [0, y, side * 0.41], [2 * span + 0.64, 0.097, 0.16], silver)
      lenses.add(f, [0, y, side * 0.504], [2 * span + 0.58, 0.05, 0.02], orange)
    }
    steel.add(f, [x, 0.43, 0], [0.78, 1.5, 1.43], graphite)
    steel.add(f, [x, 0.19, 0], [0.81, 0.22, 1.45], 0x596c7a)
    steel.add(f, [x, 4.85 + lift, 0], [0.75, 0.32, 1.15], graphite)
    for (const z of [-0.43, 0.43]) {
      for (const dx of [-0.23, 0.23]) {
        steel.add(f, [x + dx, 3.89 + lift / 2, z], [0.1, 5.86 + lift, 0.12], silver)
        lenses.add(f, [x + dx, 2.97 + lift / 2, z * 1.18], [0.07, 3.56 + lift, 0.052], orange)
      }
      for (let n = 0; n < 7; n++) {
        const y = 1.06 + 0.62 * n, offset = n % 2 ? -0.221 : 0.221
        steel.beam(f.point(x - offset, y, z), f.point(x + offset, y + 0.62, z), 0.063, 0.063, silver)
        steel.beam(f.point(x + z * 0.51, y, offset * 1.94),
          f.point(x + z * 0.51, y + 0.62, -offset * 1.94), 0.065, 0.065, silver)
      }
    }
    for (let i = 0; i < 3; i++) {
      lenses.add(f, [x, 0.52 + i * 0.203, 0.726], [0.633, 0.109, 0.025], orange)
      lenses.add(f, [side * (span - 1.6 - i * 0.44), 4.947 + lift, 0.3], [0.36, 0.075, 0.38], white)
    }
    for (const y of [0.8, 2.3, 4]) {
      halos.add(f, [x, y, 0.78], [2.66, 4.2, 1], 0xff400f)
    }
    steel.add(f, [x, 6.97 + lift, 0], [0.36, 0.21, 0.32], graphite)
    lenses.add(f, [x, 7.13 + lift, 0], [0.23, 0.21, 0.24], orange)
    halos.add(f, [x, 7.13 + lift, 0.17], [3.7, 2.2, 1], orange)
    halos.add(f, [side * (span - 2), 4.947 + lift, 0.55], [3.3, 0.98, 1], white)

    for (const d of flagStations) {
      // Leave gaps for the windsock, farmhouses and community hall.
      if (airfield && side === 1 && d === 14) continue
      if (track.id === 'brekka' && side === 1 && (d === 10 || d === 36)) continue
      if (track.id === 'hraun' && side === 1 && d === 36) continue
      if (track.id === 'vonarland' && side === -1 && d === 10) continue
      // The start on Road 624 puts the bumper directly under the lights.
      // Reuse the first right flag's footing for a second bank down the road.
      if (stage && !finish && side === 1 && d === 12) continue
      const marker = frame(track, station + d)
      const turn = -side * 1.24
      const base = side * (airfield ? airstrip.width / 2 + 1.4 : track.width / 2 + 1.81)
      steel.add(marker, [base, 1.82, 0], [0.077, 4.32, 0.072], silver)
      steel.add(marker, [base, 0, 0], [0.32, 0.7, 0.42], graphite)
      lenses.add(marker, [base, 0.39, 0], [0.1, 0.21, 0.09], cyan)
      banner.add(marker, [base + 0.415 * Math.cos(turn), 2.28, -0.415 * Math.sin(turn)],
        [3.41, 0.83, 1], 0xffffff, turn, Math.PI / 2)
    }
  }
  const poses: SignalPose[] = []
  const first = halos.matrices.length
  if (finish) return {first,poses}
  function lens(at: Frame, x: number, y: number, z: number, diameter: number) {
    poses.push({centre:at.point(x,y,z), yaw:at.yaw, diameter})
    halos.add(at,[x,y,z+.017],[diameter*5.6,diameter*4.1,1],0xffffff)
  }

  const y = 4.92 + lift
  steel.add(f, [0,y,.31], [3.23,.61,.556], graphite)
  for (let i=-2;i<=2;i++) {
    const x = i*.635
    steel.add(f, [x,y+.29,.64], [.584,.041,.24], graphite)
    lens(f,x,y,.595,.416)
  }
  function repeater(at: Frame, x: number) {
    steel.add(at,[x,2.65,.505],[.80,2.54,.428],graphite)
    for (const edge of [-1,1]) {
      steel.add(at,[x+edge*.391,2.65,.71],[.028,2.49,.046],silver)
      steel.add(at,[x,2.65+edge*1.27,.48],[.84,.068,.52],0x4d6275)
    }
    for (let j=0;j<3;j++) {
      const h = 1.82 + .83*j
      steel.add(at,[x,h+.378,.745],[.76,.048,.257],graphite)
      lens(at,x,h,.728,.548)
    }
  }
  for (const side of [-1,1]) repeater(f,side*span)
  if (stage) {
    const pilot = frame(track,station+12)
    const x = track.width/2 + 1.81
    steel.add(pilot,[x,.245,0],[.76,1.13,.83],graphite)
    for (const side of [-1,1]) {
      steel.add(pilot,[x+side*.209,2.26,.20],[.097,3.26,.208],silver)
    }
    for (let j=0;j<3;j++) lenses.add(pilot,[x,.12+j*.21,.426],[.63,.08,.028],orange)
    repeater(pilot,x)
  }
  return {first,poses}
}

type Board = {
  distance: number, side: number, name: string, symbol: Parameters<typeof localityFace>[1],
}

function placeBoard(track: Track, group: THREE.Group, steel: Batch, board: Board, atlas?: Batch) {
  const { distance, side, name, symbol } = board
  const row = frame(track, distance)
  const terrain = terrainFor(track)
  const width = Math.min(4.42, 2.86 + Math.max(0, name.length - 5) * 0.22)
  const h = 0.92, angle = -side * 0.36
  const offset = symbol === 'airfield' && !atlas ? airstrip.width / 2 + 3 : track.width / 2 + 1.48 + width * Math.cos(angle) / 2
  const away = fixtureOffset(track,distance,side<0?-1:1,offset,width/2+1.85)
  const x = side * away
  const centre = row.point(x,0)
  const y = 1.62 + (away===offset ? 0 : terrain.height(centre.x,centre.z)-centre.y)
  const sin = Math.sin(angle), cos = Math.cos(angle)
  for (const dx of [-0.32 * width, 0.32 * width]) {
    const px = x + dx * cos - sin * 0.08, pz = -dx * sin - cos * 0.08
    const p = row.point(px, 0, pz)
    const base = terrain.height(p.x, p.z) - p.y - 0.14
    const top = y + 0.24
    steel.add(row, [px, (top + base) / 2, pz], [0.083, top - base, 0.084], 0x8c9bab, angle)
  }
  steel.add(row, [x, y, 0], [width + 0.04, h + 0.04, 0.093], 0x485565, angle)
  const sign = atlas ?? printed(localityFace(name, symbol))
  sign.add(row, [x + sin * 0.054, y, cos * 0.054], [width, h, 1], 0xffffff, angle)
  if (!atlas) sign.finish(group, 'Locality • ' + name)
}

// The local origin is the site pin. Place the board before the closest
// approach to it, on the correct side and clear of the starting flags.
function siteBoard(track: Track): Board {
  if (track.id === 'airport') {
    // Keep the view of the windsock clear on the opposite side.
    return { distance: 149 - airstrip.start, side: -1, name: track.name, symbol: 'airfield' }
  }
  let distance = 0, side = 1, nearest = Infinity
  for (let d = 0; d <= 150; d += 2) {
    const { position, right } = track.at(d)
    const radius = position.x ** 2 + position.z ** 2
    if (radius < nearest) {
      nearest = radius
      side = position.dot(right) > 0 ? -1 : 1
      distance = Math.max(48, d - 18)
    }
  }
  const formerSite = ['alfadalur', 'villingadalur', 'hals'].includes(track.id)
  return { distance, side, name: track.name.replace(/ [13]$/, ''), symbol: formerSite ? 'ridge' : 'roof' }
}

function brakingBoards(track: Track, group: THREE.Group, steel: Batch) {
  const terrain = terrainFor(track)
  const faces = printed(brakingFaces())
  faces.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', /* glsl */ `
      #include <uv_vertex>
      vMapUv.y = (vMapUv.y + 2.0 - mod(float(gl_InstanceID), 3.0)) / 3.0;
    `)
  }
  const stage = isDescent(track)
  const targets = stage ? brakingZones : [[airstrip.length - airstrip.start, -1]]
  for (const [target, side] of targets) {
    const angle = -side * .39, sin = Math.sin(angle), cos = Math.cos(angle)
    const x = side * (stage ? track.width / 2 + 1.58 : airstrip.width / 2 + 2.1)
    const scale = stage ? .64 : 1
    for (const distance of brakingDistances) {
      const f = frame(track, target - distance)
      const p = f.point(x, 0)
      const y = terrain.height(p.x, p.z) - p.y + .91
      for (const dx of [-.77 * scale, .77 * scale]) {
        steel.add(f, [x + cos * dx, y - .57, -sin * dx], [.12 * scale, 1.21, .12], graphite, angle)
      }
      steel.add(f, [x, y, 0], [2.42 * scale, 1.21 * scale, .12], graphite, angle)
      faces.add(f, [x + .068 * sin, y, .068 * cos], [2.4 * scale, 1.2 * scale, 1], 0xffffff, angle)
    }
  }
  faces.finish(group, stage ? 'Switchback braking distances' : 'Distance to runway end')
}

// Both sides of the finish truss carry the chequered panel. The separate
// start truss retains the countdown lights and the game wordmark.
function finishFace() {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 224
  const ink = canvas.getContext('2d')!
  ink.fillStyle = '#081624'
  ink.fillRect(0, 0, canvas.width, canvas.height)
  for (const side of [-1, 1]) {
    ink.save()
    ink.translate(side > 0 ? 0 : canvas.width, 0)
    ink.scale(side, 1)
    ink.fillStyle = '#f2f8f7'
    for (let j = 0; j < 4; j++) for (let i = j % 2; i < 6; i += 2) {
      ink.fillRect(i * 56, j * 56, 56, 56)
    }
    ink.fillStyle = '#ff4719'
    ink.fillRect(351, 0, 16, 224)
    ink.restore()
  }
  ink.fillStyle = '#f2f8f7'
  ink.textAlign = 'center'
  ink.font = 'italic 900 202px Arial, sans-serif'
  ink.fillText(tr('FINISH', 'MARK'), 768, 183, 736)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return printed(map)
}

// Batch all eight names into one draw. The canvas is indexed in route order
// so the small removable boards do not need individual textures or materials.
function approachSigns(track: Track, group: THREE.Group, steel: Batch) {
  const sheet = document.createElement('canvas')
  sheet.width = 512
  sheet.height = descentSites.length * 128
  const ink = sheet.getContext('2d')!
  descentSites.forEach(({ name, symbol }, i) => {
    const art = localityFace(name, symbol)
    ink.drawImage(art.image, 0, 128 * i, 512, 128)
    art.dispose()
  })
  const map = new THREE.CanvasTexture(sheet)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const boards = printed(map)
  boards.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', /* glsl */ `
      #include <uv_vertex>
      vMapUv.y = (vMapUv.y + ${descentSites.length - 1}.0 - float(gl_InstanceID)) / ${descentSites.length}.0;
    `)
  }
  for (const site of descentSites) placeBoard(track, group, steel, site, boards)
  boards.finish(group, 'Road 624 · approaches')
}

function descentRoadside(track: Track, group: THREE.Group, kit: Kit, markers: RoadMarkers) {
  const { steel, lenses, direction } = kit
  const terrain = terrainFor(track)
  const finish = finishFace()
  gate(track, { ...kit, nameplate: finish }, true)
  finish.finish(group, 'Road 624 · finish')
  approachSigns(track, group, steel)
  brakingBoards(track, group, steel)
  stageBridge(track, {steel:kit.span,lenses})

  for (const { distance, snow, offset } of descentPosts(track)) {
    for (const side of [-1, 1]) markers.add(distance, side * offset, snow)
  }
  for (const { stations, side } of descentTurns) {
    for (let i = 0; i < stations.length; i++) {
      const row = frame(track, stations[i])
      const x = side * (track.width / 2 + 1.18)
      const angle = -side * (i ? .85 : .54)
      const p = row.point(x,0)
      const foot = Math.min(-.39,terrain.height(p.x,p.z)-p.y-.14)
      steel.add(row, [x, (1.49+foot)/2, 0], [.082, 1.49-foot, .082], 0x798185)
      steel.add(row, [x, 1.24, 0], [.89, .89, .096], graphite, angle)
      direction.add(row, [x + .064 * Math.sin(angle), 1.24, .064 * Math.cos(angle)],
        [.82, .82, 1], 0xffffff, angle, side > 0 ? Math.PI : 0)
    }
  }
}

// Temporary field posts join the gate's opaque and reflective batches.
// Seen from a child’s chase camera the arrow changes direction and colour
// on the way back. Paired bands trace the outer edge between the two.
function fieldPosts(track:Track, {steel,lenses}:Kit) {
  const field=openScenery(track)
  if(!field)return
  const terrain=terrainFor(track)
  for(const {distance,side,offset,kind} of field.markers) {
    const f=frame(track,distance), x=side*offset, p=f.point(x,0)
    const y=terrain.height(p.x,p.z)-p.y
    const guide=kind==='guide', tint=kind==='in'?0xffac24:0x41f5ff
    steel.add(f,[x,y+(guide?.39:.65),0],[.158,guide?1.46:1.98,.17],graphite)
    for(const dy of [.63,.90])lenses.add(f,[x,y+dy,0],[.18,.14,.19],tint)
    if(guide)continue
    const turn=kind==='out'?side:-side
    steel.add(f,[x,y+1.57,0],[1.05,1.05,.12],graphite,0,Math.PI/4)
    const tip=f.point(x+turn*.25,y+1.57,.088)
    for(const v of [-1,1])lenses.beam(f.point(x-turn*.19,y+1.57+v*.355,.088),tip,.168,.168,tint)
  }
}

function* roadside(track: Track, group: THREE.Group, kit: Kit, markers: RoadMarkers, light: SkyLight,
                  lights?: RoadLights, sky?: ValleySky): Steps<void> {
  const { steel, direction, halos } = kit
  // Keep the supports out of the start gate's steel batch so the complete
  // sign can recede. All starting lamps precede the arrows in the halo batch.
  const firstTurn = halos.matrices.length
  const panels = activeGraphics().shader === 'high'
    ? new Batch(steel.geometry, steel.material.clone()) : steel
  const crossing = { steel: kit.span, lenses: kit.lenses }
  const half = track.width / 2
  const terrain = terrainFor(track)
  const barriers = new Guardrails(terrain)
  const gravel = onGravel(track)
  const count = Math.ceil(track.length / 4)
  const pitch = track.length / count
  const rows = Array.from({ length: count + 1 }, (_, i) => frame(track, i * pitch))
  const boards = [siteBoard(track)]
  const bridge = new Uint8Array(rows.length)
  // All crossing and guardrail decisions are within 14 m. Distances beyond
  // the 45 m channel index can be infinite without affecting a crossing.
  const water = rows.map((row, i) => {
    if (runwayBlend(track, i * pitch)) return Infinity
    const p = row.point(0, 0)
    return terrain.nearbyRiver(p.x, p.z)
  })
  // Span both sides together where the centreline crosses a watercourse.
  // A track running beside a channel only needs a guardrail on its bank.
  let riverBoard: Board | undefined
  let best = Infinity
  for (let i = 1; i < count; ++i) {
    if (water[i] > 2.4 || water[i] > water[i - 1] || water[i] >= water[i + 1]) continue
    let radius = 3
    while (radius < 6 && Math.min(water[i - radius], water[i + radius]) < 9) radius++
    bridge.fill(1, Math.max(0, i - radius), i + radius + 1)

    // Áin has no roadside nameplate. Only the separate Þverá approach
    // below Háls uses a blue watercourse sign.
    if (track.id !== 'hals') continue
    const stream = terrain.streams[rivers.indexOf(thvera)]
    const p = rows[i].point(0, 0)
    if (!stream.points.some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 25)) continue
    const score = Math.hypot(p.x - (-23.6834 - track.lon) * 45400, p.z - (track.lat - 66.0324) * 111500)
    if (score < best && i * pitch > 220) {
      best = score
      riverBoard = { distance: (i - radius - 4) * pitch, name: 'Þverá', side: 1, symbol: 'river' }
    }
  }
  if (riverBoard) boards.push(riverBoard)
  for (const board of boards) placeBoard(track, group, steel, board)
  if (track.id === 'airport') brakingBoards(track, group, steel)
  fieldPosts(track,kit)

  for (const side of [-1, 1] as const) {
    yield
    const x = side * (half + 1.73)
    const gap = track.openSides ? rows.map((_,i)=>openShoulder(track,i*pitch,side)) : undefined
    const rails = rows.map((row, i) => {
      if (runwayBlend(track, i * pitch) || (!bridge[i] && gap?.[i])) return false
      const turn = -side * row.curvature
      const atStart = pitch * Math.min(i, count - i) < 35
      if (bridge[i] || (!atStart && turn > (gravel ? 0.0065 : 0.0031))) return true
      const p = row.point(x, 0)
      return terrain.nearbyRiver(p.x, p.z) < 14
    })
    let lastArrow = -100
    for (let i = 0; i < count; ++i) {
      if (i % 60 === 0) yield
      const row = rows[i], next = rows[i + 1]
      const d = i * pitch
      if (runwayBlend(track, d)) continue
      const turn = -side * row.curvature
      const fixed = rails[i]
      if (bridge[i] || bridge[i + 1]) {
        bridgeSection(track, crossing, row, next, x, side, !!bridge[i], !!bridge[i + 1])
      }
      barriers.add(row, next, x, side, i, fixed, rails[i+1], !!bridge[i])
      if (gap?.[i]) continue
      if (boards.some(b => b.side === side && Math.abs(d - b.distance) < 6)) continue
      if (turn >= (gravel ? 0.0049 : 0.004) && Math.min(d, track.length - d) > 35
        && d - lastArrow > (turn > 0.008 ? 12 : 21)) {
        // Aim upstream and toward the race line. Reverse the graphic on left turns.
        const angle = -side * 1.24
        const p = row.point(x + side * .13, 0)
        const foot = Math.min(-.34,terrain.height(p.x,p.z)-p.y-.14)
        panels.add(row, [x + side * .13, (1.9+foot)/2, 0], [.083, 1.9-foot, .085], 0x485868)
        panels.add(row, [x + side * 0.045, 1.54, 0], [2.13, 1.045, 0.1], graphite, angle)
        direction.add(row, [x - side * 0.03, 1.54, 0.026],
          [2.053, 0.984, 1], 0xffffff, angle, side > 0 ? Math.PI : 0)
        halos.add(row, [x - side * 0.085, 1.53, 0.056], [3.1, 1.8, 1], 0xab3110, angle)
        lastArrow = d
      } else if (!fixed && i % (gravel ? 10 : 5) === 0 && Math.min(d, track.length - d) > 39) {
        markers.add(d, x, false)
      }
    }
  }
  if (panels !== steel && panels.matrices.length) {
    fadeTurnBoards(panels.material, 0)
    fadeTurnBoards(direction.material, 0)
    fadeTurnBoards(halos.material, firstTurn)
    // The print already has a larger solid steel shadow caster behind it.
    direction.material.userData.castShadow = false
    panels.finishSpatial(group, 'Turn panels', 840)
  }
  yield* plateSteps()
  yield
  barriers.finish(group, light, lights, sky)
}

// Loose chips thrown to the verge gather in small fans. Keeping the stones
// out of the driving line preserves exact contact with the track sampler.
function* scree(track: Track, group: THREE.Group): Steps<void> {
  const chips = new Batch(shale(track), new THREE.MeshStandardMaterial({
    roughness: .94, flatShading: true, vertexColors: true,
  }))
  yield* stoneSteps(track, chips)
  // Pebbles become subpixel long before the next leg of the course.
  yield* chips.spatialSteps(group, 'Loose aggregate', 420, 340)
}

const signals = new WeakMap<THREE.Group, {
  ribbons?: ReturnType<typeof finishRibbons>,
  countdown: THREE.Uniform<number>, time: THREE.Uniform<number>,
  cloth: THREE.Uniform<number>, lampAge: THREE.Uniform<number>,
}>()

export function updateRoad(group: THREE.Group, dt: number, motion = true, distance = 0): void {
  const road = signals.get(group)
  if (!road) return
  road.ribbons?.update(distance,motion)
  if (!motion) road.lampAge.value = 2
  if (dt <= 0 || !Number.isFinite(dt)) return
  road.time.value += dt
  if (motion) {
    road.cloth.value += dt
    road.lampAge.value = Math.min(2, road.lampAge.value + dt)
  }
}

/** A kept road waits at the lights again, as if it had just been laid. */
export function resetRoad(group: THREE.Group) {
  const road = signals.get(group)
  if (!road) return
  road.countdown.value = 3
  road.time.value = road.cloth.value = road.lampAge.value = 0
  road.ribbons?.reset()
}

export function setStartLights(group: THREE.Group, secondsRemaining: number) {
  const gate = signals.get(group)
  const seconds = THREE.MathUtils.clamp(Math.ceil(secondsRemaining), 0, 3)
  if (!gate || gate.countdown.value === seconds) return
  gate.countdown.value = seconds
  gate.lampAge.value = 0
}

type Road = THREE.Group & { pavement: ReturnType<typeof roadSurface> }

export function makeRoad(track: Track, light: SkyLight = 'aurora', lights?: RoadLights, sky?: ValleySky): Road {
  return drain(roadSteps(track,light,lights,sky))
}

export function* roadSteps(track: Track, light: SkyLight, lights?: RoadLights, sky?: ValleySky): Steps<Road> {
  const root = new THREE.Group()
  root.name = 'Route • ' + track.name
  const countdown = new THREE.Uniform(3)
  const cloth = new THREE.Uniform(0)
  const time = new THREE.Uniform(0)
  const lampAge = new THREE.Uniform(0)
  yield* roadPrints(track)
  const pavement = roadSurface(track, countdown, light, lights, light === 'rain' ? time : undefined, lampAge, sky)
  const spill = festivalLight(track, light, pavement.geometry.getAttribute('position'), pavement.material)
  if (spill) pavement.geometry.setAttribute('festivalLight', spill)
  root.add(pavement)
  yield
  yield* scree(track, root)
  const kit = fixtures(cloth, lampStrength[light], light, track, pavement.material.map!)
  yield
  const {first,poses} = gate(track, kit)
  const lamps = gridSignals(poses,countdown,lampAge)
  lamps.renderOrder = 2 // Keep the active signal over the housing on a depth tie.
  root.add(lamps)
  signalGlow(kit.halos.material,first,poses.length,countdown,lampAge)
  const markers = new RoadMarkers(track, light)
  yield
  if (isDescent(track)) descentRoadside(track, root, kit, markers)
  else yield* roadside(track, root, kit, markers, light, lights, sky)
  yield
  markers.finish(root)
  for (const [name, batch] of Object.entries(kit)) {
    if (name === 'span' && !batch.matrices.length) continue
    if (name === 'steel') {
      // High circuits already grouped their turn signs. Keep the remaining
      // gate and site hardware together. Use wider cells on the open pass.
      if (!isDescent(track) && activeGraphics().shader === 'high') batch.finish(root, name)
      else batch.finishSpatial(root, name, isDescent(track) ? 840 : 420)
      continue
    }
    batch.finish(root, name)
  }
  yield
  const ribbons=isRacingTrack(track)?finishRibbons(track,gateHalfSpan(track)):undefined
  if(ribbons)root.add(ribbons.mesh)
  signals.set(root, { countdown, time, cloth, lampAge, ribbons })
  return Object.assign(root, { pavement })
}
