// The crate town's prop kit: one InstancedMesh per breakable kind and per
// solid kind, the tape atlas, restock outlines, and the signal shader
// patch that flashes a hit solid white, rims the highlighted breakables
// and wobbles a slowly touched unit. Presentation only: it reads town
// events and never writes simulation state.
import * as T from 'three'
import { wobbleSeconds, type Breakables, type TownEvent } from './arena-breakables'
import { townPlan, unitGap, unitSize, type BreakableKind, type SolidKind, type TownPlan } from './arena-town-plan'
import {
  baseTone, flashSeconds, highlighted, paintTapeFace, paintTapeFloor, tapeFloor, tapeInk, tapeYellow,
  type PropDeclaration, type TapeBase,
} from './arena-signal'

export const breakableKinds: readonly BreakableKind[] = [
  'crate', 'fishCrate', 'milkCarton', 'parcel', 'pallet', 'hoop', 'snow', 'hay', 'paper',
]
/** What each kind is made of: its tape face, its debris and its rubble tone. */
export const kindBase: Readonly<Record<BreakableKind, TapeBase>> = {
  crate: 'wood', fishCrate: 'wood', pallet: 'wood', milkCarton: 'cardboard', parcel: 'cardboard', hoop: 'cardboard',
  snow: 'snow', hay: 'hay', paper: 'paper',
}
/** Solid kinds drawn by the kit. The tyre wall and conveyor have their own art. */
export const solidPaint: Partial<Record<SolidKind, number>> = {
  paintedWall: 0xd7263d, bollard: 0x9aa7b4, netRack: 0x2f6fd6, milkTanker: 0x3a8fd9,
  postTower: 0xc8102e, barnWall: 0x8e2a1f,
}
/** Steel corner caps on painted solids: the "solid" glyph. */
const steel = 0xc9d1d9
const outlineWhite = 0xf4f7fa

/**
 * One tape face per base plus the shared floor mask. Snow, hay and paper
 * are optional, so a caller's own atlas of wood and cardboard still fits;
 * a base it lacks wears the cardboard face.
 */
export type TapeTextures = {
  wood: T.Texture, cardboard: T.Texture, floor: T.Texture, snow?: T.Texture, hay?: T.Texture, paper?: T.Texture,
}
/** The face texture a base wears from an atlas. */
export const tapeFace = (textures: TapeTextures, base: TapeBase) => textures[base] ?? textures.cardboard

/** Procedural tape atlas: a face for every base plus the shared floor mask. */
export function tapeTextures(size = 256): TapeTextures {
  const make = (draw: (g: CanvasRenderingContext2D) => void, colour: boolean) => {
    const c = document.createElement('canvas')
    c.width = c.height = size
    draw(c.getContext('2d')!)
    const t = new T.CanvasTexture(c)
    if (colour) t.colorSpace = T.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  return {
    wood: make(g => paintTapeFace(g, size, 'wood'), true),
    cardboard: make(g => paintTapeFace(g, size, 'cardboard'), true),
    snow: make(g => paintTapeFace(g, size, 'snow'), true),
    hay: make(g => paintTapeFace(g, size, 'hay'), true),
    paper: make(g => paintTapeFace(g, size, 'paper'), true),
    floor: make(g => paintTapeFloor(g, size), true),
  }
}

/**
 * Per-instance signal: x flashes white (solid hit), y rims (highlight), z
 * tilts about the base (wobble). Every kit material shares one program.
 */
export function signalMaterial<M extends T.MeshStandardMaterial>(material: M) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 signal;\nvarying vec3 vSignal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vSignal = signal;
      float wobbleC = cos(signal.z), wobbleS = sin(signal.z);
      transformed.xy = vec2(wobbleC*transformed.x - wobbleS*transformed.y, wobbleS*transformed.x + wobbleC*transformed.y);`)
    shader.fragmentShader = 'varying vec3 vSignal;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // A4 lights the silhouette only: a wash over the face would bleach the
      // tape and its stripes on the very crates the driver is aiming at.
      float signalRim = pow(max(0., 1.0 - abs(dot(normalize(vViewPosition), normal))), 3.0);
      totalEmissiveRadiance += vSignal.x * vec3(1.0) + vSignal.y * signalRim * vec3(0.9);`).replace(
      '#include <opaque_fragment>', `#ifdef USE_EMISSIVEMAP
      // A2: tape texels keep their own hue at the lit brightness.
      float tapeMask = smoothstep(0.3, 0.7, emissiveColor.r);
      float litLuminance = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      float tapeLuminance = max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
      outgoingLight = mix(outgoingLight, diffuseColor.rgb * litLuminance / tapeLuminance, tapeMask);
      #endif
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => 'town-signal'
  return material
}

function signalAttribute(count: number) {
  const a = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  a.setUsage(T.DynamicDrawUsage)
  return a
}

type Kind = { mesh: T.InstancedMesh, signal: T.InstancedBufferAttribute }

export class TownProps {
  readonly root = new T.Group()
  /** Wobbles actually shown. Stays zero with reduced motion. */
  wobbles = 0
  readonly breakables = new Map<BreakableKind, Kind>()
  readonly solids = new Map<SolidKind, Kind>()
  readonly outlines: T.InstancedMesh
  private readonly slot: { kind: BreakableKind, index: number }[] = []
  private readonly solidSlot = new Map<string, { kind: SolidKind, index: number, caps: number[] }>()
  private readonly flash = new Map<string, number>()
  private readonly wobble = new Map<number, number>()
  private lit: number[] = []
  private readonly outlined = new Set<number>()
  private cursor = 1
  private readonly textures: TapeTextures
  /** Textures passed in belong to the caller, who disposes them. */
  private readonly ownsTextures: boolean
  private readonly matrix = new T.Matrix4()
  private readonly hidden = new T.Matrix4().makeScale(0, 0, 0)

  constructor(private readonly town: Breakables, private readonly motion = true,
    plan: TownPlan = townPlan, textures?: TapeTextures) {
    this.root.name = 'Kassaborgin · props'
    this.ownsTextures = !textures
    this.textures = textures ?? tapeTextures()
    const cube = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0)
    const counts = new Map<BreakableKind, number>()
    for (const u of town.units) {
      const kind = town.sites[u.site].kind
      this.slot.push({ kind, index: counts.get(kind) ?? 0 })
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
    for (const kind of breakableKinds) {
      const count = counts.get(kind) ?? 0
      if (!count) continue
      const map = tapeFace(this.textures, kindBase[kind])
      const material = signalMaterial(new T.MeshStandardMaterial({
        map, emissiveMap: this.textures.floor, emissive: new T.Color(tapeFloor, tapeFloor, tapeFloor), roughness: .82,
      }))
      const mesh = new T.InstancedMesh(cube, material, count)
      mesh.name = 'Kassaborgin · ' + kind
      mesh.castShadow = mesh.receiveShadow = true
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.userData = { propClass: 'breakable', kind, sites: town.sites.flatMap((s, i) => s.kind === kind ? [plan.sites[i].id] : []) }
      const signal = signalAttribute(count)
      mesh.geometry = cube.clone()
      mesh.geometry.setAttribute('signal', signal)
      this.breakables.set(kind, { mesh, signal })
      this.root.add(mesh)
    }
    const column = new T.CylinderGeometry(1, 1, 1, 20).translate(0, .5, 0)
    const groups = new Map<SolidKind, typeof plan.solids[number][]>()
    for (const s of plan.solids) if (solidPaint[s.kind] !== undefined) groups.set(s.kind, [...groups.get(s.kind) ?? [], s])
    for (const [kind, list] of groups) {
      const round = list[0].shape.kind === 'circle'
      // White base colour: instance colours carry the paint and the steel caps.
      const material = signalMaterial(new T.MeshStandardMaterial({
        roughness: kind === 'bollard' ? .35 : .3, metalness: kind === 'bollard' ? .75 : .08,
      }))
      // Painted boxes carry steel corner caps: two extra instances each.
      const caps = round ? 0 : 2
      const mesh = new T.InstancedMesh(round ? column : cube, material, list.length * (1 + caps))
      mesh.name = 'Kassaborgin · ' + kind
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData = { propClass: 'solid', kind, solids: list.map(s => s.id) }
      const signal = signalAttribute(mesh.count)
      mesh.geometry = (round ? column : cube).clone()
      mesh.geometry.setAttribute('signal', signal)
      const colour = new T.Color()
      list.forEach((s, i) => {
        const shape = s.shape
        this.solidSlot.set(s.id, { kind, index: i, caps: [] })
        if (shape.kind === 'circle') {
          this.matrix.makeScale(shape.r, shape.height, shape.r).setPosition(shape.x, 0, shape.z)
          mesh.setMatrixAt(i, this.matrix)
          mesh.setColorAt(i, colour.setHex(solidPaint[kind]!))
          return
        }
        this.matrix.makeRotationY(shape.yaw).scale(new T.Vector3(shape.hx * 2, shape.height, shape.hz * 2))
          .setPosition(shape.x, 0, shape.z)
        mesh.setMatrixAt(i, this.matrix)
        mesh.setColorAt(i, colour.setHex(solidPaint[kind]!))
        // Caps close the two short ends, whichever local axis is long, so
        // the painted faces stay painted and the caps flash with the body.
        const long = shape.hx >= shape.hz
        const caps: number[] = []
        for (const side of [-1, 1]) {
          const j = list.length + i * 2 + (side > 0 ? 1 : 0)
          const axis = long ? new T.Vector3(Math.cos(shape.yaw), 0, -Math.sin(shape.yaw)) : new T.Vector3(Math.sin(shape.yaw), 0, Math.cos(shape.yaw))
          const along = axis.multiplyScalar(side * (long ? shape.hx : shape.hz))
          const size = long ? new T.Vector3(.28, shape.height + .08, shape.hz * 2 + .12) : new T.Vector3(shape.hx * 2 + .12, shape.height + .08, .28)
          this.matrix.makeRotationY(shape.yaw).scale(size).setPosition(shape.x + along.x, 0, shape.z + along.z)
          mesh.setMatrixAt(j, this.matrix)
          mesh.setColorAt(j, colour.setHex(steel))
          caps.push(j)
        }
        this.solidSlot.set(s.id, { kind, index: i, caps })
      })
      this.solids.set(kind, { mesh, signal })
      this.root.add(mesh)
    }
    // G1: a flat white frame marks a site 1.5 s before its restock lands.
    // It is never yellow, so every yellow thing on the deck still breaks.
    this.outlines = new T.InstancedMesh(new T.BoxGeometry(1, .03, 1), new T.MeshBasicMaterial({ color: outlineWhite }),
      plan.sites.length * 4)
    this.outlines.name = 'Kassaborgin · restock outlines'
    // Every frame starts at zero scale, so a computed bounding sphere would
    // be empty and cull the warning whenever the deck centre is off screen.
    this.outlines.frustumCulled = false
    this.outlines.userData = { propClass: 'solid', kind: 'restockOutline', sites: plan.sites.map(s => s.id) }
    this.outlines.instanceMatrix.setUsage(T.DynamicDrawUsage)
    for (let i = 0; i < this.outlines.count; i++) this.outlines.setMatrixAt(i, this.hidden)
    this.root.add(this.outlines)
    for (let i = 0; i < town.units.length; i++) this.place(i)
  }

  /** What each mesh draws, for the A5 lint. */
  declarations(): PropDeclaration[] {
    const out: PropDeclaration[] = []
    for (const [kind, { mesh }] of this.breakables) {
      const tone = baseTone[kindBase[kind]]
      out.push({ id: mesh.name, class: 'breakable', tape: true, glyph: true, colours: [tapeYellow, tapeInk, tone.face, tone.line] })
    }
    for (const [kind, { mesh }] of this.solids) out.push({ id: mesh.name, class: 'solid', colours: [solidPaint[kind]!, steel] })
    out.push({ id: this.outlines.name, class: 'solid', colours: [outlineWhite] })
    return out
  }

  /** Read new town events: breaks hide, restocks show, wobbles tilt. */
  read() {
    const { head, capacity } = this.town.events
    if (this.cursor < head - capacity) {
      // Events were overwritten unread: redraw everything from the town.
      for (let i = 0; i < this.town.units.length; i++) this.place(i)
      for (let s = 0; s < this.town.sites.length; s++) this.frame(s, this.town.siteState(s) === 'outline')
    }
    for (const e of this.town.events.since(this.cursor)) this.take(e)
    this.cursor = this.town.events.head
  }

  /** A solid was hit: flash it white. Accepts world contact ids. */
  hit(solid: string) {
    if (this.solidSlot.has(solid)) this.flash.set(solid, flashSeconds)
  }

  /** A4: rim the nearest breakables ahead of the local car, steadily. */
  highlight(x: number, z: number, yaw: number) {
    const next = highlighted(this.town.units, i => this.town.standing(i), x, z, yaw)
    // Upload only when the lit set changes.
    if (next.length === this.lit.length && next.every((i, k) => i === this.lit[k])) return
    for (const i of this.lit) this.signal(i).setY(this.slot[i].index, 0)
    for (const i of next) this.signal(i).setY(this.slot[i].index, 1)
    this.lit = next
    for (const { signal } of this.breakables.values()) signal.needsUpdate = true
  }

  update(dt: number) {
    this.read()
    for (const [id, left] of this.flash) {
      const { kind, index, caps } = this.solidSlot.get(id)!
      const kit = this.solids.get(kind)!
      const next = Math.max(0, left - dt)
      for (const k of [index, ...caps]) kit.signal.setX(k, next / flashSeconds)
      kit.signal.needsUpdate = true
      if (next > 0) this.flash.set(id, next)
      else this.flash.delete(id)
    }
    for (const [i, left] of this.wobble) {
      const next = Math.max(0, left - dt)
      const signal = this.signal(i)
      signal.setZ(this.slot[i].index, next > 0 ? Math.sin(next * 40) * .07 * next / wobbleSeconds : 0)
      signal.needsUpdate = true
      if (next > 0) this.wobble.set(i, next)
      else this.wobble.delete(i)
    }
  }

  /** Current flash level of a solid, 0..1. */
  flashLevel(solid: string) {
    const slot = this.solidSlot.get(solid)
    return slot ? this.solids.get(slot.kind)!.signal.getX(slot.index) : 0
  }

  dispose() {
    const done = new Set<object>()
    this.root.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      for (const r of [o.geometry, o.material]) if (!done.has(r)) { done.add(r); r.dispose() }
      if (o instanceof T.InstancedMesh) o.dispose()
    })
    if (this.ownsTextures) for (const t of Object.values(this.textures)) t.dispose()
    this.root.removeFromParent()
  }

  private signal(unit: number) { return this.breakables.get(this.slot[unit].kind)!.signal }

  private take(e: TownEvent) {
    if (e.kind === 'break') {
      this.wobble.delete(e.unit)
      this.signal(e.unit).setZ(this.slot[e.unit].index, 0)
      this.place(e.unit)
    } else if (e.kind === 'wobble') {
      // Reduced motion removes the wobble entirely; the sound still plays.
      if (!this.motion || this.wobble.has(e.unit)) return
      this.wobble.set(e.unit, wobbleSeconds)
      this.wobbles++
    } else if (e.kind === 'outline') {
      this.frame(e.site, true)
    } else if (e.kind === 'restock') {
      this.frame(e.site, false)
      for (const i of this.town.members[e.site]) this.place(i)
    }
  }

  private place(i: number) {
    const u = this.town.units[i], { kind, index } = this.slot[i]
    const { mesh } = this.breakables.get(kind)!
    if (this.town.standing(i)) this.matrix.makeScale(u.w, u.h, u.d).setPosition(u.x, u.y, u.z)
    mesh.setMatrixAt(index, this.town.standing(i) ? this.matrix : this.hidden)
    mesh.instanceMatrix.needsUpdate = true
  }

  private frame(site: number, show: boolean) {
    if (show) this.outlined.add(site)
    else this.outlined.delete(site)
    const s = this.town.sites[site], size = unitSize[s.kind]
    const hx = (s.across * size.w + (s.across - 1) * unitGap) / 2 + .15, hz = (s.deep * size.d + (s.deep - 1) * unitGap) / 2 + .15
    const bars = [[0, -hz, hx * 2 + .2, .2], [0, hz, hx * 2 + .2, .2], [-hx, 0, .2, hz * 2], [hx, 0, .2, hz * 2]]
    bars.forEach(([x, z, w, d], k) => {
      this.matrix.makeScale(w, 1, d).setPosition(s.x + x, .02 + (s.base ?? 0), s.z + z)
      this.outlines.setMatrixAt(site * 4 + k, show ? this.matrix : this.hidden)
    })
    this.outlines.instanceMatrix.needsUpdate = true
  }
}
