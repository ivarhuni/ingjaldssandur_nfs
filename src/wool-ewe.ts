import * as T from 'three'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { Rig, sheepWay, type Beast } from './creatures/rig'
import { fastNormals } from './fast-normals'
import type { RoomLight } from './bakery-light'
import { Inside, Sheet, type Lay, type Post } from './wool-fleece'
import { carry, facing, sit, sitting } from './wool-seat'
import { bodyOf, Clip, cols, nodes, readWool, rows, sheetAt, sheetFrame, skinOf, wholeShares, type Grid } from './wool-shear'

// Two ewes that can be shorn: a white one and a brown one. They are the sheep of
// the valley (creatures/herd.ts) with a skin of short clean wool below their
// locks. A lock whose place the clipper has passed leaves the bones and rides on
// the soft sheet of its flank from then on.

const stays = ['head', 'jaw', 'earL', 'earR', 'tail', 'tail1', 'tail2']
const attributes = /* glsl */`
  attribute vec3 cell, off, grain;
  uniform highp sampler2D fleece;
  uniform float fleeceFloor;
  bool shorn = false; vec3 shornNormal = vec3(0., 1., 0.);
  vec4 fleeceOne(int r, int c, int s) { return texelFetch(fleece, ivec2(clamp(c, 0, ${cols - 1}), s * ${rows} + clamp(r, 0, ${rows - 1})), 0); }
  vec4 fleeceAt(vec2 p, int s) {
    p = clamp(p, vec2(0.), vec2(${rows - 1}., ${cols - 1}.));
    ivec2 i = ivec2(min(floor(p), vec2(${rows - 2}., ${cols - 2}.))); vec2 f = p - vec2(i);
    return mix(mix(fleeceOne(i.x, i.y, s), fleeceOne(i.x, i.y + 1, s), f.y), mix(fleeceOne(i.x + 1, i.y, s), fleeceOne(i.x + 1, i.y + 1, s), f.y), f.x);
  }
  // From one row to the next, and from one column to the next.
  vec3 fleeceRow(vec2 p, int s) { p.x = clamp(p.x, .5, ${rows - 1.5}); return fleeceAt(p + vec2(.5, 0.), s).xyz - fleeceAt(p - vec2(.5, 0.), s).xyz; }
  vec3 fleeceCol(vec2 p, int s) { p.y = clamp(p.y, .5, ${cols - 1.5}); return fleeceAt(p + vec2(0., .5), s).xyz - fleeceAt(p - vec2(0., .5), s).xyz; }
`
const ride = /* glsl */`
  if (cell.z >= 0.) {
    int sheet = int(beast + .5) * 2 + int(cell.z + .5);
    vec4 at4 = fleeceAt(cell.xy, sheet);
    if (at4.w > 0.) {
      vec3 fr = fleeceRow(cell.xy, sheet), ft = fleeceCol(cell.xy, sheet);
      vec2 step_ = max(vec2(length(fr), length(ft)), vec2(.01));
      fr = normalize(fr);
      vec3 fn = normalize(cross(fr, ft)); ft = cross(fn, fr);
      // It bends with the sheet from its root to its tip, all of it on the woolly side, so that no lock grows through the creamy one where the sheet folds.
      vec2 tip = cell.xy + off.xy / step_, on = clamp(tip, vec2(0.), vec2(${rows - 1}., ${cols - 1}.)), past = (tip - on) * step_;
      float woolly = cell.z > .5 ? -1. : 1., free = smoothstep(0., 2., at4.w), deep = off.z * woolly;
      deep = mix(deep, max(deep, 0.) + .014 + .05 * length(off.xy), free);
      // Its own weight lays it flat.
      deep = min(deep, mix(1., .035, free));
      vec3 way = normalize(mix(fn, normalize(cross(fleeceRow(on, sheet), fleeceCol(on, sheet))), free));
      out3 = mix(at4.xyz + fr * off.x + ft * off.y, fleeceAt(on, sheet).xyz + fr * past.x + ft * past.y, free) + way * woolly * deep;
      out3.y = max(out3.y, fleeceFloor + .004 + .10 * abs(off.z));
      // Light comes to it from above, whichever side it lies on.
      shorn = true; shornNormal = normalize(normalize(fr * grain.x + ft * grain.y + fn * grain.z) + vec3(0., .9 * smoothstep(0., 2., at4.w), 0.));
    }
  }
`
// Off her back a lock is no longer deep in the wool nor down in the wet grass, and her legs no longer stand in its shade.
const freed = /* glsl */`
  if (shorn) { vMark.x = max(vMark.x, .5); vOpen = 1.; vRest.y += 1.; }
  if (kind == 0 && position.y < .6) {
    int pair = int(beast + .5) * 2; float gone = max(fleeceOne(${rows >> 1}, ${cols >> 1}, pair).w, fleeceOne(${rows >> 1}, ${cols >> 1}, pair + 1).w);
    vOpen = mix(vOpen, max(vOpen, .9), min(1., gone * .5) * (1. - smoothstep(.45, .6, position.y)));
  }
`
const spare = new T.Matrix4(), eye = new T.Vector3()

export interface Place { x: number; z: number; lay: number; posts: readonly Post[] }
export class Ewes {
  readonly herd: Herd<Beast>
  /** White and brown. x, z and yaw are the room's; they are carried into the valley in update(). */
  readonly ewes: readonly [Beast, Beast]
  readonly clips: readonly (readonly [Clip, Clip])[]
  readonly sheets: readonly (readonly [Sheet, Sheet])[]
  readonly insides: Inside[] = []
  readonly inside: T.IUniform<number>[] = []
  readonly grid: Grid
  private readonly table: T.DataTexture
  private readonly floor = { value: 0 }
  private readonly count: number
  private readonly bones: Float32Array
  /** The room's own x, z, yaw and speed of both. */
  readonly at = [{ x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }]
  static of(light: RoomLight, places: readonly [Place, Place]) { return packOf('sheep') ? new Ewes(light, places) : undefined }

  private constructor(private readonly light: RoomLight, private readonly places: readonly [Place, Place]) {
    const pack = packOf('sheep')!, keep = new Set(stays.map(n => pack.bone(n)).filter(i => i >= 0)), names = pack.bones.map(b => b.name)
    this.count = names.length
    this.bones = new Float32Array(12 * this.count)
    const copies = [bodyOf(pack, 0), bodyOf(pack, 1)], wool = copies.map(b => readWool(b, keep, names)), grid = this.grid = wool[1].grid()
    this.herd = new Herd<Beast>(pack, new Rig(pack, sheepWay), 2, 'shorn sheep', pack.measure.tall)
    this.herd.blow(0, 0, 0)
    this.ewes = [sitting(0, 0, 0, 'white'), sitting(0, 0, 0, 'brown')]
    this.herd.beasts.push(...this.ewes)
    // ---- where the wool is, for every frame
    const table = this.table = new T.DataTexture(new Float32Array(4 * cols * rows * 4), cols, rows * 4, T.RGBAFormat, T.FloatType)
    table.name = 'Wool · sheets'; table.needsUpdate = true
    this.clips = [0, 1].map(() => [new Clip(-1), new Clip(1)] as const)
    this.sheets = places.map(({ lay, posts }) => [0, 1].map(side => new Sheet(grid.at, 3 * nodes * side, { x: Math.sin(lay), z: Math.cos(lay), beside: side ? 1 : -1 }, posts)) as unknown as readonly [Sheet, Sheet])
    // ---- the skin below, and the place of every lock
    const skin = skinOf(grid, [pack.bone('neck'), pack.bone('nape'), pack.bone('head')]), shares = wholeShares(skin.weight), g = new T.BufferGeometry(), m = skin.position.length / 3
    g.setAttribute('position', new T.BufferAttribute(skin.position, 3)); g.setIndex(skin.index); fastNormals(g)
    const facingOut = g.getAttribute('normal')
    const near = this.herd.root.children.filter((o): o is T.Mesh<T.InstancedBufferGeometry, T.MeshLambertMaterial> => o instanceof T.Mesh && o.geometry instanceof T.InstancedBufferGeometry && o.name.startsWith('Creatures'))
    copies.forEach((body, level) => {
      const { geometry } = near[level], n = body.position.length / 3, { cell, off, grain } = wool[level].seat(grid)
      const join = (name: string, size: number, of: (i: number, k: number) => number, normalized = false) => {
        const old = geometry.getAttribute(name).array as Float32Array | Uint8Array, all = new (old.constructor as Float32ArrayConstructor)(size * (n + m))
        all.set(old as Float32Array)
        for (let i = 0; i < m; i++) for (let k = 0; k < size; k++) all[size * (n + i) + k] = of(i, k)
        geometry.setAttribute(name, new T.BufferAttribute(all, size, normalized))
      }
      join('position', 3, (i, k) => skin.position[3 * i + k])
      join('normal', 3, (i, k) => facingOut.array[3 * i + k])
      join('joint', 4, (i, k) => k < 3 ? skin.joint[3 * i + k] : 0)
      join('weight', 4, (i, k) => k < 3 ? shares[3 * i + k] : 235, true)
      join('mark', 4, (i, k) => k === 2 ? 128 : 0, true)
      join('coat', 4, (_, k) => k === 3 ? 255 : 0, true)
      const more = (name: string, own: Float32Array, rest: number) => { const all = new Float32Array(3 * (n + m)).fill(rest); all.set(own); geometry.setAttribute(name, new T.BufferAttribute(all, 3)) }
      more('cell', cell, -1); more('off', off, 0); more('grain', grain, 0)
      const kept: number[] = []
      for (let t = 0; t < body.index.length; t += 3) if (!wool[level].below(body.index[t])) kept.push(body.index[t], body.index[t + 1], body.index[t + 2])
      const index = new Uint32Array(kept.length + skin.index.length)
      index.set(kept)
      skin.index.forEach((v, i) => { index[kept.length + i] = n + v })
      geometry.setIndex(new T.BufferAttribute(n + m > 65535 ? index : Uint16Array.from(index), 1))
    })
    g.dispose()
    // ---- the hide learns to let go of it
    const learn = (material: T.Material) => {
      const before = material.onBeforeCompile, key = material.customProgramCacheKey()
      material.onBeforeCompile = (shader, renderer) => {
        before.call(material, shader, renderer)
        shader.uniforms.fleece = { value: table }
        shader.uniforms.fleeceFloor = this.floor
        const bare = 'if (bare) out3 = vec3(0., -1e4, 0.);', main = 'vec4 main4 = herdAt('
        if (!shader.vertexShader.includes(bare)) throw Error('The hide has changed: wool-ewe.ts')
        shader.vertexShader = attributes + shader.vertexShader.replace(bare, bare + ride).replace(main, 'if (shorn) objectNormal = shornNormal;\n  ' + main).replace('vRest = position;', 'vRest = position;' + freed)
      }
      material.customProgramCacheKey = () => key + '+wool'
      material.needsUpdate = true
    }
    learn(near[0].material); learn(near[1].material); learn(near[1].customDepthMaterial!)
    // Twice what the room gives anybody else: wool is white because light comes out of it on every side.
    this.inside.push(light.indoors(near[0].material, 2), light.indoors(near[1].material, 2))
    this.sheets.forEach((pair, i) => pair.forEach((sheet, side) => this.insides.push(new Inside(sheet, light, i ? 0xa38a6c : 0xf0e6d0, side ? 1 : -1, 'Fleece ' + ['white', 'brown'][i] + ' ' + side))))
  }

  /** Everything as it was at the start: both in full wool. */
  reset() { for (const i of [0, 1]) for (const side of [0, 1] as const) { this.clips[i][side].reset(); this.sheets[i][side].clear(); this.write(i, side) } }
  /** Whether a flank has begun and is not at rest yet. */
  private busy(i: number, side: 0 | 1) { return this.clips[i][side].time > 0 && !this.sheets[i][side].lies }

  /** dt: seconds. eyes: the lens in the valley. outside: the meadow under a place of the room. */
  update(dt: number, lens: T.Vector3, ground: (x: number, z: number) => number) {
    const { light, herd, ewes, at, clips, sheets, places } = this, e = light.to.elements, turn = Math.atan2(e[8], e[10])
    this.floor.value = e[13]
    ewes.forEach((b, i) => {
      const a = at[i], s = Math.sin(turn), c = Math.cos(turn)
      b.x = e[12] + e[0] * a.x + e[8] * a.z; b.z = e[14] + e[2] * a.x + e[10] * a.z
      b.yaw = a.yaw + turn; b.vx = c * a.vx + s * a.vz; b.vz = -s * a.vx + c * a.vz
      if (b.look) { eye.set(this.looks[i][0], this.looks[i][1], this.looks[i][2]).applyMatrix4(light.to); b.lookX = eye.x; b.lookY = eye.y; b.lookZ = eye.z }
    })
    herd.update(dt, [lens], ground, true)
    for (const i of [0, 1]) for (const side of [0, 1] as const) {
      const sheet = sheets[i][side], clip = clips[i][side]
      // The flank that comes next is known before the clipper is on it.
      if (!clip.time && (!side || clips[i][0].done)) this.carry(i, side, sheet.body)
      if (this.busy(i, side)) {
        if (!clip.done) this.carry(i, side, sheet.body)
        if (side && clip.time < .1) sheet.over(places[i].x, places[i].z, sheets[i][0])
        sheet.update(dt, clip.front, places[i].x, places[i].z)
        this.write(i, side)
      }
      this.insides[2 * i + side].update()
    }
  }
  /** Where they look, in the room. */
  readonly looks: [number, number, number][] = [[0, .5, 2], [0, .5, 2]]
  /** The skin of a flank where her bones have it, in the room. */
  carry(i: number, side: 0 | 1, into: Float32Array) {
    const { bones, grid, light, count, herd } = this
    for (let b = 0; b < count; b++) {
      const m = spare.multiplyMatrices(light.from, herd.bone(i, b, bone)).elements, o = 12 * b
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) bones[o + 4 * r + c] = m[4 * c + r]
    }
    carry(grid, side, bones, 0, into)
  }
  /** Tells the locks where their sheet is. */
  private write(i: number, side: 0 | 1) {
    const { p, loose } = this.sheets[i][side], data = this.table.image.data as Float32Array, o = 4 * nodes * (2 * i + side), m = this.light.to.elements
    for (let k = 0; k < nodes; k++) {
      const x = p[3 * k], y = p[3 * k + 1], z = p[3 * k + 2]
      data[o + 4 * k] = m[0] * x + m[4] * y + m[8] * z + m[12]; data[o + 4 * k + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; data[o + 4 * k + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
      data[o + 4 * k + 3] = loose[k]
    }
    this.table.needsUpdate = true
  }
  /** One of them as she is after it: her fleece on the floor where she sat. */
  shear(i: number) {
    const { x, z } = this.places[i], a = this.at[i], b = this.ewes[i], was = { ...a }, spin = [b.spin, b.tuck, b.air]
    for (const side of [0, 1] as const) {
      // Only to know which way the columns run.
      Object.assign(a, { x, z, yaw: facing[side], vx: 0, vz: 0 }); sit(b, 1); b.fresh = true
      this.pose(); this.carry(i, side, this.sheets[i][side].body)
      if (side) this.sheets[i][1].over(x, z, this.sheets[i][0])
      this.clips[i][side].finish(); this.sheets[i][side].settle(x, z); this.write(i, side)
    }
    Object.assign(a, was); [b.spin, b.tuck, b.air] = spin; b.fresh = true
  }
  private pose() { const y = this.light.to.elements[13]; for (const [i, b] of this.ewes.entries()) { const a = this.at[i]; eye.set(a.x, 0, a.z).applyMatrix4(this.light.to); b.x = eye.x; b.z = eye.z; b.yaw = a.yaw + Math.atan2(this.light.to.elements[8], this.light.to.elements[10]) } this.herd.update(0, [eye], () => y, true) }
  /** The place of the comb on the skin, the way out of the wool there, and the way the stroke goes, in the room. */
  comb(i: number, side: 0 | 1, at: T.Vector3, out: T.Vector3, along: T.Vector3) {
    const { row, col, way } = this.clips[i][side]
    this.on(i, side, row, col, at, out, along)
    along.multiplyScalar(way)
    return at
  }
  /** Any place on the skin of a flank: where it is, the way out, and the way the columns run, in the room. */
  on(i: number, side: 0 | 1, row: number, col: number, at: T.Vector3, out: T.Vector3, along: T.Vector3) {
    const { body } = this.sheets[i][side]
    sheetAt(body, 0, row, col - 1, three); along.fromArray(three); sheetAt(body, 0, row, col + 1, three); along.negate().add(at.fromArray(three)).normalize()
    sheetAt(body, 0, row, col, three); at.fromArray(three)
    const [, , n] = sheetFrame(body, 0, row, col)
    out.fromArray(n).multiplyScalar(side ? -1 : 1)
    return at
  }
  dispose() { this.herd.dispose(); this.table.dispose(); this.herd.root.removeFromParent(); for (const s of this.insides) { s.mesh.geometry.dispose(); s.mesh.material.dispose(); s.mesh.removeFromParent() } }
}
const three = [0, 0, 0], bone = new T.Matrix4()
