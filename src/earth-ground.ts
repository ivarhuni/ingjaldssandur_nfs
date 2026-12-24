import * as T from 'three'
import { EarthField, tileCells } from './earth-field'
import { earthGLSL } from './earth-look'
import { dressGround } from './material-library'

// The picture of an EarthField, laid into the valley without a seam.
//
// Only squares that were touched are drawn. There the valley's own ground has to
// go, or a pit would be hidden under the road it was dug in: a lid just above
// the old surface marks itself in the stencil and wipes the depth of what was
// drawn there (nothing else changes, so it works with whatever the road and the
// land are made of), and then the dug ground is drawn into the gap. Whatever stands in or on the field must be drawn
// after that: call above(root) for it.
//
// Heights are a texture that only takes the rows that changed. Prints of tracks,
// tyres, teeth and drums live in a second one, three centimetres a dot.

/** Dots of the prints a metre. */
const dots = 32
/** The land is drawn last of all (9000), so the hole in it can only be made after that; what stands in the hole comes later still. */
export const earthOrder = { lid: 9001, ground: 9002, water: 9002.5, above: 9003 } as const

const place = /* glsl */`
  attribute vec2 corner;
  uniform highp sampler2D earthRelief;
  uniform sampler2D earthState;
  uniform vec4 earthPlace; // the corner in the valley, and the way along
  uniform vec4 earthSize;  // cells along and across, metres between them
  varying vec2 earthAt;
  varying float earthOpen;
  ivec2 earthCell() { return min(ivec2(position.xz + corner),ivec2(earthSize.xy) - 1); }
  vec2 earthXZ(vec2 cell) { vec2 p = cell*earthSize.z; return earthPlace.xy + earthPlace.zw*p.x + vec2(-earthPlace.w,earthPlace.z)*p.y; }
  vec4 earthTexel(ivec2 c) { return texelFetch(earthRelief,clamp(c,ivec2(0),ivec2(earthSize.xy) - 1),0); }
  // Loose earth is never smooth: a lot for every cell.
  float earthLump(ivec2 c, vec4 r) {
    vec3 q = fract(vec3(vec2(c),float(c.x)) * vec3(.1031,.1030,.0973)); q += dot(q,q.yzx + 33.33);
    float hard = texelFetch(earthState,clamp(c,ivec2(0),ivec2(earthSize.xy) - 1),0).r;
    return (fract((q.x + q.y)*q.z) - .5)*.052*smoothstep(.02,.12,r.g)*(1. - hard);
  }
  float earthHigh(ivec2 c) { vec4 r = earthTexel(c); return r.r + earthLump(c,r); }
`
// Where the old ground still shows between the first crumbs. The lid and the ground must agree to the pixel.
const shown = /* glsl */`
  float ragToss(vec2 p) { vec3 v = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); v += dot(v,v.yzx + 33.33); return fract((v.x + v.y)*v.z); }
  float rags(vec2 p) { vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(ragToss(i),ragToss(i + vec2(1.,0.)),f.x),mix(ragToss(i + vec2(0.,1.)),ragToss(i + 1.),f.x),f.y); }
  bool earthGone(vec4 relief, float touched, vec2 cell) {
    if (touched < .30) return true;
    // Crumbs of all sizes, round ones: never the squares they are reckoned in.
    float rag = .62*rags(cell*.9) + .38*rags(cell*2.7 + 5.);
    return abs(relief.r - relief.b) + .3*relief.g < .004 + .040*rag;
  }
`

export interface Print { /** Middle, and the way it runs. */ x: number, z: number, dx: number, dz: number, long: number, width: number }

export class EarthGround {
  readonly root = new T.Group()
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.MeshStandardMaterial>
  private readonly relief: T.DataTexture
  private readonly kind: T.DataTexture
  private readonly state: T.DataTexture
  private readonly marks: T.DataTexture
  private readonly heights: Float32Array
  private readonly dotsX: number
  private readonly dotsZ: number
  private readonly corners: T.InstancedBufferAttribute
  private seen = 0
  private readonly live = new Set<T.Texture>()
  private readonly queue: (() => void)[] = []
  readonly uniforms: Record<string, T.IUniform>

  constructor(readonly field: EarthField) {
    const { nx, nz, plan, cell } = field, n = nx * nz
    this.root.name = 'Earth'
    this.heights = new Float32Array(n * 4)
    this.dotsX = Math.round(plan.long * dots); this.dotsZ = Math.round(plan.wide * dots)
    const prints = new Uint8Array(this.dotsX * this.dotsZ * 4)
    for (let i = 0; i < prints.length; i += 4) prints[i] = prints[i + 1] = 128
    const sheet = (data: Float32Array | Uint8Array, w: number, h: number, name: string) => {
      const t = new T.DataTexture(data as Uint8Array<ArrayBuffer>, w, h, T.RGBAFormat, data instanceof Float32Array ? T.FloatType : T.UnsignedByteType)
      t.minFilter = t.magFilter = T.LinearFilter
      t.name = 'Earth · ' + name
      t.onUpdate = () => { this.live.add(t) }
      t.needsUpdate = true
      return t
    }
    this.relief = sheet(this.heights, nx, nz, 'heights')
    this.kind = sheet(field.kind, nx, nz, 'matter')
    this.state = sheet(field.state, nx, nz, 'state')
    this.marks = sheet(prints, this.dotsX, this.dotsZ, 'prints')
    for (let k = 0; k < n; k++) { this.heights[4 * k] = field.h[k]; this.heights[4 * k + 1] = field.loose[k]; this.heights[4 * k + 2] = field.natural[k]; this.heights[4 * k + 3] = field.wet[k] }
    const uniforms = this.uniforms = { earthRelief: { value: this.relief }, earthKind: { value: this.kind }, earthState: { value: this.state }, earthMarks: { value: this.marks },
      earthPlace: { value: new T.Vector4(plan.x, plan.z, plan.fx, plan.fz) }, earthSize: { value: new T.Vector4(nx, nz, cell, 1 / dots) }, earthLayers: { value: new T.Vector3(field.layers.soil, field.layers.clay, field.layers.rock) } }

    const geometry = new T.InstancedBufferGeometry(), side = tileCells + 1, at = new Float32Array(side * side * 3), index: number[] = []
    for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) at.set([i, 0, j], 3 * (j * side + i))
    for (let j = 0; j < tileCells; j++) for (let i = 0; i < tileCells; i++) {
      const a = j * side + i, b = a + 1, c = a + side, d = c + 1
      // Alternate the diagonal: ridges then run no way of their own.
      if ((i + j) & 1) index.push(a, c, b, b, c, d)
      else index.push(a, c, d, a, d, b)
    }
    geometry.setAttribute('position', new T.BufferAttribute(at, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(side * side * 3).fill(1), 3))
    geometry.setIndex(index)
    this.corners = new T.InstancedBufferAttribute(new Float32Array(field.seen.length * 2), 2).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('corner', this.corners)
    geometry.instanceCount = 0
    const mid = new T.Vector3(field.worldX(plan.long / 2, plan.wide / 2), field.natural[(nz >> 1) * nx + (nx >> 1)], field.worldZ(plan.long / 2, plan.wide / 2))
    geometry.boundingSphere = new T.Sphere(mid, Math.hypot(plan.long, plan.wide) / 2 + 8)

    const material = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 })
    const vertex = (deep: boolean) => (shader: { vertexShader: string, fragmentShader: string, uniforms: Record<string, T.IUniform> }) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', () => '#include <common>\n' + place)
        .replace('#include <begin_vertex>', () => `
          ivec2 cell_ = earthCell(); vec4 own_ = earthTexel(cell_);
          earthAt = vec2(cell_);
          vec2 xz_ = earthXZ(earthAt);
          vec3 transformed = vec3(xz_.x,own_.r + earthLump(cell_,own_),xz_.y);
          ${deep ? 'if (abs(own_.r - own_.b) + .3*own_.g < .02 || texelFetch(earthState,cell_,0).g < .3) transformed.y -= 1.5; earthOpen = 1.;' : ''}`)
        .replace('#include <beginnormal_vertex>', () => `
          ivec2 me_ = earthCell();
          float e_ = earthHigh(me_ + ivec2(1,0)), w_ = earthHigh(me_ - ivec2(1,0)), s_ = earthHigh(me_ + ivec2(0,1)), n_ = earthHigh(me_ - ivec2(0,1));
          vec3 bent_ = normalize(vec3(w_ - e_,2.*earthSize.z,n_ - s_));
          vec3 objectNormal = normalize(vec3(earthPlace.z*bent_.x - earthPlace.w*bent_.z,bent_.y,earthPlace.w*bent_.x + earthPlace.z*bent_.z));
          // How much sky a place in a pit still sees.
          float mine_ = earthTexel(me_).r, wall_ = 0.;
          for (int i=0;i<8;i++) {
            vec2 way = vec2(cos(float(i)*.7854),sin(float(i)*.7854));
            float a = (earthTexel(me_ + ivec2(way*5.)).r - mine_)/.5, b = (earthTexel(me_ + ivec2(way*14.)).r - mine_)/1.4;
            float t = max(0.,max(a,b)); wall_ += t/sqrt(1. + t*t);
          }
          earthOpen = 1. - .92*wall_/8.;`)
    }
    material.onBeforeCompile = shader => {
      vertex(false)(shader)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => `#include <common>
        varying vec2 earthAt; varying float earthOpen;
        uniform highp sampler2D earthRelief; uniform sampler2D earthKind, earthState, earthMarks;
        uniform vec4 earthPlace, earthSize; uniform vec3 earthLayers;
        ${shown}`)
        // The functions of the earth need those of the ground, which come in with the light.
        .replace('void main() {', () => earthGLSL + '\nvoid main() {')
    }
    material.customProgramCacheKey = () => 'dug earth'
    dressGround(material, 'gravel-loose', { uniforms, code: /* glsl */`
      vec2 spot = (earthAt + .5)/earthSize.xy;
      vec4 relief = texture(earthRelief,spot), kinds = texture(earthKind,spot), state = texture(earthState,spot);
      if (earthGone(relief,state.g,earthAt)) discard;
      vec4 marks = texture(earthMarks,earthAt*earthSize.z/((earthSize.xy - 1.)*earthSize.z));
      float heap = smoothstep(.006,.035,relief.g), depth = relief.b - at.y;
      // Nothing loose lies on a wall, and nothing that is kept from above can be shown on one: there the cut itself is seen, layer upon layer.
      float steep = 1. - smoothstep(.34,.66,up.y);
      heap *= 1. - steep*smoothstep(.03,.10,depth);
      marks = mix(marks,vec4(.50196,.50196,0.,0.),steep);
      vec4 firm = earthStrata(depth,state.a,at.xz,earthLayers);
      kinds = mix(firm,kinds/max(dot(kinds,vec4(1.)),.01),heap);
      float hard = state.r*state.r, damp = clamp(max(smoothstep(.25,.9,relief.a),.62*state.b*(1. - .7*hard)) + .35*marks.b*(1. - state.r),0.,1.);
      vec3 flat_ = up;
      g = earthSurface(kinds,1. - heap,hard,damp,at,up,dx,dy,up);
      if (heap < .98 && depth > .0) earthYears(g,depth,state.a,(1. - heap)*(1. - hard),steep,at);
      vec2 print = (marks.rg - .50196)*2.6*(1. - smoothstep(14.,34.,length(cameraPosition - at)));
      vec3 along = vec3(earthPlace.z,0.,earthPlace.w), across = vec3(-earthPlace.w,0.,earthPlace.z);
      up = groundNormal(up,along,across,print);
      // Dry on top it pales; freshly turned it is dark.
      g.colour *= mix(1.22,1.,max(state.b,smoothstep(.2,.5,relief.a)));
      g.colour *= 1. - .30*marks.a;
      g.open *= earthOpen*earthOpen;
      g.rough = mix(g.rough,g.rough*.72,marks.b);` })
    const mesh = this.mesh = new T.Mesh(geometry, material)
    mesh.name = 'Earth | dug ground'
    mesh.renderOrder = earthOrder.ground
    mesh.receiveShadow = mesh.castShadow = true
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
    depth.onBeforeCompile = shader => { vertex(true)(shader); shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>') }
    depth.customProgramCacheKey = () => 'dug earth depth'
    mesh.customDepthMaterial = depth
    material.addEventListener('dispose', () => { depth.dispose(); for (const t of [this.relief, this.kind, this.state, this.marks]) t.dispose() })

    // Twice: first it marks where it is seen, as anything in front of it hides it, then the depth goes there.
    // The cut follows the dug ground itself, to the pixel, or a rim of nothing would shine round every pit.
    const lid = (cut: boolean) => new T.Mesh(geometry, new T.ShaderMaterial({ name: cut ? 'Earth cut' : 'Earth lid', uniforms, colorWrite: false, toneMapped: false,
      depthWrite: cut, depthFunc: cut ? T.AlwaysDepth : T.LessEqualDepth,
      stencilWrite: true, stencilRef: 128, stencilFuncMask: 128, stencilWriteMask: 128, stencilFunc: cut ? T.EqualStencilFunc : T.AlwaysStencilFunc, stencilZPass: cut ? T.KeepStencilOp : T.ReplaceStencilOp,
      vertexShader: place + `void main() {
        ivec2 c = earthCell(); vec4 r = earthTexel(c); earthAt = vec2(c); earthOpen = 1.;
        vec2 xz = earthXZ(earthAt);
        gl_Position = projectionMatrix*viewMatrix*vec4(xz.x,${cut ? 'r.r + earthLump(c,r)' : 'r.b + .16'},xz.y,1.);
      }`,
      fragmentShader: `varying vec2 earthAt; varying float earthOpen; uniform highp sampler2D earthRelief; uniform sampler2D earthState; uniform vec4 earthSize;
        ${shown}
        void main() {
          vec2 spot = (earthAt + .5)/earthSize.xy;
          if (earthGone(texture(earthRelief,spot),texture(earthState,spot).g,earthAt)) discard;
          ${cut ? 'gl_FragDepth = 1.;' : ''} gl_FragColor = vec4(0.);
        }` }))
    for (const cut of [false, true]) {
      const m = lid(cut)
      m.name = 'Earth | ' + (cut ? 'cut' : 'lid')
      m.renderOrder = earthOrder.lid + (cut ? .5 : 0)
      m.material.userData.castShadow = false
      this.root.add(m)
    }
    this.root.add(mesh)
    this.sync()
  }

  /** Everything that stands on the field, or in it, has to be drawn after the ground. */
  static above(root: T.Object3D) { root.traverse(o => { if (o.renderOrder < earthOrder.lid) o.renderOrder = earthOrder.above + Math.max(0, Math.min(90, o.renderOrder)) * .01 }) }

  private patch(t: T.DataTexture, w: number, x0: number, x1: number, z0: number, z1: number) {
    // The first time the whole sheet goes over anyway.
    if (this.live.has(t)) for (let j = z0; j <= z1; j++) t.addUpdateRange(4 * (j * w + x0), 4 * (x1 - x0 + 1))
    t.needsUpdate = true
  }
  /** Brings the picture up to what the field is now. Once a frame, after everything that digs. */
  sync() {
    const { field, heights, marks } = this, { nx, h, loose, wet, dirty: d } = field
    if (field.seenCount !== this.seen) {
      this.seen = field.seenCount
      let n = 0
      for (let t = 0; t < field.seen.length; t++) if (field.seen[t]) this.corners.setXY(n++, t % field.tilesX * tileCells, Math.floor(t / field.tilesX) * tileCells)
      this.mesh.geometry.instanceCount = n
      this.corners.needsUpdate = true
    }
    if (d.x1 >= d.x0) {
      const prints = marks.image.data as unknown as Uint8Array, wide = field.cell * dots
      let px0 = 1e9, px1 = -1, pz0 = 1e9, pz1 = -1
      for (let j = d.z0; j <= d.z1; j++) for (let i = d.x0; i <= d.x1; i++) {
        const k = j * nx + i, o = 4 * k, change = h[k] - heights[o]
        heights[o] = h[k]; heights[o + 1] = loose[k]; heights[o + 3] = wet[k]
        if (change < .016 && change > -.03) continue
        // New earth over old prints.
        const a0 = Math.max(0, Math.floor((i - .6) * wide)), a1 = Math.min(this.dotsX - 1, Math.ceil((i + .6) * wide)), b0 = Math.max(0, Math.floor((j - .6) * wide)), b1 = Math.min(this.dotsZ - 1, Math.ceil((j + .6) * wide))
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
          const p = 4 * (b * this.dotsX + a)
          prints[p] = prints[p + 1] = 128; prints[p + 2] = prints[p + 3] = 0
        }
        px0 = Math.min(px0, a0); px1 = Math.max(px1, a1); pz0 = Math.min(pz0, b0); pz1 = Math.max(pz1, b1)
      }
      this.patch(this.relief, nx, d.x0, d.x1, d.z0, d.z1)
      this.patch(this.kind, nx, d.x0, d.x1, d.z0, d.z1)
      this.patch(this.state, nx, d.x0, d.x1, d.z0, d.z1)
      if (px1 >= px0) this.patch(marks, this.dotsX, px0, px1, pz0, pz1)
      d.x0 = d.z0 = 1e9; d.x1 = d.z1 = -1
    }
    if (field.dirtyRows.length) {
      for (const j of field.dirtyRows) {
        for (let i = 0; i < nx; i++) heights[4 * (j * nx + i) + 3] = wet[j * nx + i]
        this.patch(this.state, nx, 0, nx - 1, j, j)
        this.patch(this.relief, nx, 0, nx - 1, j, j)
      }
      field.dirtyRows.length = 0
    }
    for (const stamp of this.queue) stamp()
    this.queue.length = 0
  }

  /** Runs over the dots under a print. s is metres along it from its middle, t across, both within it. */
  private stamp({ x, z, dx, dz, long, width }: Print, draw: (s: number, t: number, p: number, prints: Uint8Array, du: number, dv: number) => void) {
    const { field: f, marks, dotsX, dotsZ } = this, { fx, fz } = f.plan, du = dx * fx + dz * fz, dv = -dx * fz + dz * fx, u = f.along(x, z), v = f.across(x, z), r = Math.hypot(long, width) / 2
    const i0 = Math.max(0, Math.floor((u - r) * dots)), i1 = Math.min(dotsX - 1, Math.ceil((u + r) * dots)), j0 = Math.max(0, Math.floor((v - r) * dots)), j1 = Math.min(dotsZ - 1, Math.ceil((v + r) * dots))
    if (i1 < i0 || j1 < j0) return
    const prints = marks.image.data as unknown as Uint8Array
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const p = (i + .5) / dots - u, q = (j + .5) / dots - v, s = p * du + q * dv, t = q * du - p * dv
      if (Math.abs(s) <= long / 2 && Math.abs(t) <= width / 2) draw(s, t, 4 * (j * dotsX + i), prints, du, dv)
    }
    this.patch(marks, dotsX, i0, i1, j0, j1)
  }
  private static put(prints: Uint8Array, p: number, along: number, across: number, du: number, dv: number, polish: number, dark: number) {
    prints[p] = Math.max(0, Math.min(255, 128 + 98 * (along * du - across * dv)))
    prints[p + 1] = Math.max(0, Math.min(255, 128 + 98 * (along * dv + across * du)))
    prints[p + 2] = Math.max(prints[p + 2] * .5, 255 * polish)
    prints[p + 3] = 255 * dark
  }
  /** Steel tracks: a bar across every seventeen centimetres. at is how far the track has run. */
  tracks(print: Print, at: number) {
    const p = { ...print }
    this.queue.push(() => this.stamp(p, (s, t, i, prints, du, dv) => {
      const turn = ((at + s) / .17 % 1 + 1) % 1, rim = Math.abs(t) > p.width / 2 - .05 ? Math.sign(t) * .8 : 0
      EarthGround.put(prints, i, turn < .16 ? -1.1 : turn < .32 ? 1.1 : 0, rim, du, dv, turn < .32 ? .1 : .55, turn < .32 ? .55 : .15)
    }))
  }
  /** Lugs of a tyre in a herringbone. */
  tyre(print: Print, at: number, coarse = .11) {
    const p = { ...print }
    this.queue.push(() => this.stamp(p, (s, t, i, prints, du, dv) => {
      const turn = ((at + s + Math.abs(t) * .7) / coarse % 1 + 1) % 1, rim = Math.abs(t) > p.width / 2 - .04 ? Math.sign(t) * .7 : 0
      EarthGround.put(prints, i, turn < .2 ? -.9 : turn > .5 && turn < .7 ? .9 : 0, rim + (turn < .2 ? -.5 * Math.sign(t) : 0), du, dv, .35, turn < .5 ? .4 : .1)
    }))
  }
  /** What the teeth of a bucket leave: ridges the way it went. */
  teeth(print: Print, count = 5) {
    const p = { ...print }
    this.queue.push(() => this.stamp(p, (_s, t, i, prints, du, dv) => {
      const turn = (t / p.width + .5) * count
      EarthGround.put(prints, i, 0, .75 * Math.sin(turn * 2 * Math.PI), du, dv, .75, .12)
    }))
  }
  /** A drum or a blade: smooth, with the seam of its edge. */
  drum(print: Print) {
    const p = { ...print }
    this.queue.push(() => this.stamp(p, (_s, t, i, prints, du, dv) => {
      const rim = p.width / 2 - Math.abs(t)
      EarthGround.put(prints, i, 0, rim < .05 ? Math.sign(t) * .5 : 0, du, dv, .3, 0)
    }))
  }
}
