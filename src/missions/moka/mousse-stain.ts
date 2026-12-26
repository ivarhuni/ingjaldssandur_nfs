import * as T from 'three'
import { brown, mousse } from './mousse-paint'
import { hayed } from './mousse-bits'
import { clamp, dice, soft } from './mousse-shape'

// Muck on a person: thick on the boots, solid to a clean wavy hem with round drops above it, a few round dots on cheeks, nose and forehead, and a cap on the hair.
// Eyes and mouth are never touched. It is made while he stands upright with his arms down: every corner remembers how high it was then, so it stays where it is when he sits.

const most = 7, linear = (hex: string) => { const c = new T.Color(hex); return 'vec3(' + [c.r, c.g, c.b].map(v => v.toFixed(5)).join() + ')' }
type Lit = T.MeshLambertMaterial | T.MeshStandardMaterial

const head = /* glsl */`
  uniform vec4 stainAt; // how much, up to where the water has come (metres), the chin, how high he is
  uniform vec4 stainDots[${most}];
  varying vec4 vStand;
  float stainOn = 0., stainHigh = 0., stainHay = 0., stainLump = 0.;
  vec3 stainRaised(vec3 p, vec3 n, float h) { vec3 x = dFdx(p), y = dFdy(p), a = cross(y,n), b = cross(n,x); float det = dot(x,a); return normalize(abs(det)*n - sign(det)*(dFdx(h)*a + dFdy(h)*b)); }
  vec4 stainLot(vec3 c) { vec4 q = fract(c.xyzx*vec4(.1031,.1030,.0973,.1099)); q += dot(q,q.wzxy + 33.33); return fract((q.xxyz + q.yzzw)*q.zywx); }
  void stain(vec3 p) {
    float water = stainAt.y + .010*sin(p.x*31. + 1.) + .008*sin(p.z*37.);
    if (stainAt.x <= 0. || p.y > water) return;
    float edge = 1e9; // how far inside, metres
    if (vStand.w > 2.5) {
      edge = -1e9;
      for (int i = 0; i < ${most}; i++) { vec4 d = stainDots[i]; if (d.w > 0.) edge = max(edge,d.w*(1. + .05*sin(atan(p.y - d.y,p.x - d.x)*2. + float(i)*2.)) - distance(p,d.xyz)); }
      stainHigh = .009*(1. - pow(1. - clamp(edge/.013,0.,1.),2.));
    } else {
      float top = mix(-.03,stainAt.z,stainAt.x), grow = min(1.,stainAt.x*5.);
      // The hem runs in round bows, nowhere a point.
      top += grow*(.017*sin(p.x*38. + p.z*23. + 1.) + .009*sin(p.x*71. - p.z*41. + 2.) + .016*sin(p.x*15. + p.z*11. + 4.));
      // Quite full there is no clean strip left at his collar.
      edge = top - p.y + .25*smoothstep(.86,.98,stainAt.x);
      // While it is only on the boots the toe caps look out.
      edge = min(edge,mix(stainAt.w*.055 - p.z + .01*sin(p.x*60.),1.,smoothstep(.22,.40,stainAt.x)));
      if (edge < .004) {
        vec3 q = p/.075, c = floor(q);
        for (int i = 0; i < 2; i++) {
          vec3 k = c + float(i)*sign(fract(q) - .5)*vec3(1.,0.,0.); vec4 lot = stainLot(k + 7.);
          float r = (.10 + .22*lot.w)*step(.52,lot.x)*smoothstep(-.17,-.04,top - (k.y + .5)*.075)*grow;
          if (r > .0) edge = max(edge,(r - distance(q,k + .34 + .32*lot.yzw))*.075);
        }
      }
      // Large uneven flecks that run downwards.
      stainLump = (sin(p.x*21. + 1. + 1.4*sin(p.y*6.) + p.z*9.)*sin(p.y*9. + 1.7*sin(p.x*11. + p.z*7.) + 2.) + .5*sin(p.x*41. + p.y*7. + p.z*27.))*.67;
      stainHigh = .013*(1. - pow(1. - clamp(edge/.022,0.,1.),2.)) + .012*stainLump*smoothstep(.0,.03,edge);
    }
    if (vStand.w < 2.5 && edge > .012) {
      // Hay that sticks to him: each piece in its own square.
      vec2 q = vec2(p.x + p.z*.7,p.y)/.052, c = floor(q), f = q - c - .5; vec4 lot = stainLot(vec3(c,p.z > 0. ? 3. : 9.));
      float a = lot.x*3.14, l = .16 + .22*lot.y, along = dot(f,vec2(cos(a),sin(a))), off = dot(f,vec2(-sin(a),cos(a))) + (lot.z - .5)*along*along, far = length(vec2(max(0.,abs(along) - l),off)), px = fwidth(q.x) + fwidth(q.y);
      stainHay = step(lot.w,.26)*(1. - smoothstep(.016,.016 + px*.7,far))*min(1.,.04/px);
    }
    float soft_ = fwidth(edge)*.7 + 1e-5;
    stainOn = smoothstep(-soft_,soft_,edge);
  }
`
function capOf(skull: T.Mesh, seed: number) {
  // It lies on the hair as that is: from the middle of the head outwards, as far as the hair goes there and a finger more.
  const p = skull.geometry.attributes.position as T.BufferAttribute, box = new T.Box3().setFromBufferAttribute(p), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
  c.y = box.max.y - size.x * .52
  const rows = 11, round = 30, at: number[] = [], grain: number[] = [], muck: number[] = [], index: number[] = [], d = new T.Vector3(), v = new T.Vector3(), roll = dice(seed), drips = Array.from({ length: 7 }, (_, i) => [i * .9 + roll() * .5, .10 + .26 * roll()])
  const corners: T.Vector3[] = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(c); if (v.y > -size.y * .2) corners.push(v.clone()) }
  for (let i = 0; i <= rows; i++) for (let j = 0; j < round; j++) {
    const a = j / round * 2 * Math.PI, front = Math.max(0, Math.cos(a)), f = i / rows
    let reach = 1.04 - .16 * front + .06 * Math.sin(a * 3 + seed)
    for (const [b, l] of drips) reach += l * (1 - .55 * front) * Math.exp(-((((a - b + 9.4248) % 6.2832 - 3.1416) / .17) ** 2))
    const down = reach * (i === rows ? 1 : f), s = Math.sin(down); d.set(Math.sin(a) * s, Math.cos(down), Math.cos(a) * s)
    let r = 0; for (const q of corners) { const l = q.length(), dot = q.dot(d); if (dot > l * .955) r = Math.max(r, dot) }
    if (!r) r = size.x * .5
    const fat = size.x * (.085 * Math.sqrt(Math.max(0, 1 - f ** 3)) + .022 * Math.sin(a * 5 + f * 5) * (1 - f) + (i === rows ? -.03 : 0))
    d.multiplyScalar(r + fat).add(c); at.push(d.x, d.y, d.z); grain.push(d.x * .01, d.y * .01, d.z * .01); muck.push(clamp(.35 * Math.max(0, Math.sin(a * 5 + f * 5 + 3.14)) * (1 - f) + (i === rows ? .7 : 0)), 0, 0, 1)
    if (i < rows) { const k = i * round + j, e = i * round + (j + 1) % round; index.push(k, k + round, e, e, k + round, e + round) }
  }
  const g = hayed(at, grain, muck, index, 5, i => i < round * 6, [size.x * .25, size.x * .6], size.x * .012, seed + 3)
  g.translate(-c.x, -c.y, -c.z)
  return { geometry: g, at: c.add(skull.position) }
}

/** A flat dollop, 1 across: for a shoulder. */
function padOf(seed: number) {
  const at: number[] = [], grain: number[] = [], muck: number[] = [], index: number[] = [], rows = 7, round = 22
  for (let i = 0; i <= rows; i++) for (let j = 0; j < round; j++) {
    const a = j / round * 2 * Math.PI, f = i / rows, t = f * 1.25, r = Math.sin(Math.min(1.35, t) * Math.PI / 2) * .5 * (1 + .12 * Math.sin(a * 3 + seed) + .07 * Math.sin(a * 5)), y = Math.cos(Math.min(1.5, t) * Math.PI / 2) * .34 + .03 * Math.sin(a * 4 + f * 6 + seed) * f
    at.push(Math.cos(a) * r, y, Math.sin(a) * r); grain.push(Math.cos(a) * r * .2, y * .2, Math.sin(a) * r * .2 + seed); muck.push(.35 * Math.max(0, Math.sin(a * 4 + f * 6 + seed + 3.1)) + (f > .9 ? .4 : 0), 0, 0, 1)
    if (i < rows) { const k = i * round + j, e = i * round + (j + 1) % round; index.push(k, e, k + round, e, e + round, k + round) }
  }
  return hayed(at, grain, muck, index, 4, i => i < round * 5, [.3, .7], .016, seed)
}

export class Stain {
  private readonly at = new T.Vector4(0, 9, 1, 1)
  private readonly dots = Array.from({ length: most }, () => new T.Vector4(0, 0, 0, 0))
  private readonly wide: number[] = []
  private readonly back: (() => void)[] = []
  private readonly cap?: T.Mesh
  private high = 1
  private readonly pads: T.Mesh[] = []
  private wide_ = 1
  private amount = 0
  private down = 1
  constructor(readonly person: T.Object3D, paint?: T.Material) {
    person.updateMatrixWorld(true)
    const home = new T.Matrix4().copy(person.matrixWorld).invert(), m = new T.Matrix4(), v = new T.Vector3(), worn = new Map<T.Material, T.Material>()
    let skull: T.Mesh | undefined, chin = 0, unit = 100
    const parts: { mesh: T.Mesh, stand: Float32Array, head: boolean }[] = []
    const walk = (o: T.Object3D, inHead: boolean) => {
      if (!o.visible || o.name === 'Mouth' || o.name.startsWith('Eye') || o.name === 'Brow' || o.name === 'Iris') return
      const isHead = inHead || o.name === 'Head'
      if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh) && (o.material instanceof T.MeshLambertMaterial || o.material instanceof T.MeshStandardMaterial)) {
        const p = o.geometry.attributes.position as T.BufferAttribute, stand = new Float32Array(4 * p.count); m.multiplyMatrices(home, o.matrixWorld)
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); stand.set([v.x, v.y, v.z, isHead ? 3 : 2], 4 * i); this.high = i || parts.length ? Math.max(this.high, v.y) : v.y }
        if (o.name === 'Head · surface') { skull = o; unit = 1 / m.getMaxScaleOnAxis() }
        parts.push({ mesh: o, stand, head: isHead })
      }
      for (const c of [...o.children]) walk(c, isHead)
    }
    walk(person, false)
    if (skull) {
      const mine = parts.find(p => p.mesh === skull)!.stand, group = skull.parent!, eye = group.children.filter(c => c.name === 'Eye'), mouth = group.children.find(c => c.name === 'Mouth'), to = m.multiplyMatrices(home, group.matrixWorld)
      const eyes = eye.map(e => new T.Vector3().copy(e.position).applyMatrix4(to))
      let low = Infinity, wide = 0; for (let i = 0; i < mine.length; i += 4) { low = Math.min(low, mine[i + 1]); wide = Math.max(wide, Math.abs(mine[i])) }
      chin = low + (this.high - low) * .06
      const ex = eyes.length ? Math.abs(eyes[0].x) : wide * .4, ey = eyes.length ? eyes[0].y : low + (this.high - low) * .5, tall = this.high - low
      const want: [number, number, number][] = [[0, ey - tall * .125, .105], [ex * 1.35, ey - tall * .155, .10], [-ex * 1.45, ey - tall * .13, .085], [-ex * 1.15, ey - tall * .225, .060], [ex * .55, ey + tall * .185, .095], [-ex * .9, ey + tall * .165, .06], [ex * 1.75, ey - tall * .06, .055]]
      const smile = new T.Box3()
      if (mouth) mouth.traverse(o => { if (o instanceof T.Mesh) { const q = o.geometry.attributes.position as T.BufferAttribute; o.updateWorldMatrix(true, false); for (let i = 0; i < q.count; i++) smile.expandByPoint(v.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld).applyMatrix4(home)) } })
      // Not every head keeps its mouth as a part of its own: then it is where a mouth is.
      if (smile.isEmpty()) smile.set(new T.Vector3(-wide * .46, ey - tall * .36, 0), new T.Vector3(wide * .46, ey - tall * .195, 1))
      want.forEach(([x, y, r], k) => {
        let size = r * wide * 1.35
        // Beside the widest smile he has, and under the nose there is always skin between.
        if (y - size < smile.max.y + .014) { if (Math.abs(x) < wide * .1) y = smile.max.y + size + .010; else x = Math.sign(x) * Math.max(Math.abs(x), Math.max(Math.abs(smile.min.x), Math.abs(smile.max.x)) + size * 1.06 + .014) }
        // On the skin in front, there.
        let best = Infinity, at = 0
        for (let i = 0; i < mine.length; i += 4) if (mine[i + 2] > 0) { const far = (mine[i] - x) ** 2 + (mine[i + 1] - y) ** 2 - mine[i + 2] * .004; if (far < best) { best = far; at = i } }
        // The first one sits on the very tip of his nose.
        if (!k) { for (let i = 0; i < mine.length; i += 4) if (Math.abs(mine[i]) < wide * .3 && mine[i + 1] > smile.max.y && mine[i + 1] < ey - tall * .02 && mine[i + 2] > mine[at + 2]) at = i; x = mine[at]; y = mine[at + 1]; size = Math.min(size, y - smile.max.y) }
        this.dots[k].set(x, y, mine[at + 2], 0)
        // Never on an eye, never on the lips.
        for (const e of eyes) size = Math.min(size, Math.hypot(e.x - x, (e.y - y) * 1.1) - wide * .24)
        this.wide.push(Math.max(0, size))
      })
      const { geometry, at } = capOf(skull, parts.length + 2)
      const own = paint ? undefined : mousse()
      this.cap = new T.Mesh(geometry, paint ?? own); this.cap.name = 'Moka · cap'; this.cap.position.copy(at); this.cap.castShadow = true; this.cap.visible = false; group.add(this.cap)
      this.back.push(() => { this.cap!.removeFromParent(); geometry.dispose(); own?.dispose() })
      // What lies on his shoulders: it gives him another outline.
      const torso = group.parent!, w = wide * .62, spots: T.Vector3[] = []
      for (const s of [-1, 1]) { let best = -1; const at = new T.Vector3(); for (const q of parts) if (!q.head) for (let i = 0; i < q.stand.length; i += 4) { const x = q.stand[i] * s; if (x > wide * 1.05 && x < wide * 1.75 && q.stand[i + 1] > best) { best = q.stand[i + 1]; at.set(q.stand[i], best, q.stand[i + 2] * .3) } } if (best > 0) spots.push(at) }
      const inv = new T.Matrix4().copy(torso.matrixWorld).invert().multiply(person.matrixWorld)
      spots.forEach((s, k) => {
        const g = padOf(k + 4); s.applyMatrix4(inv)
        const pad = new T.Mesh(g, paint ?? own); pad.name = 'Moka · on the shoulder'; pad.position.copy(s); pad.scale.setScalar(w * unit); pad.rotation.set(0, k * 2 + 1, 0); pad.rotation.z = 0; pad.castShadow = true; pad.visible = false
        const lean = new T.Group(); lean.position.copy(s); pad.position.set(0, 0, 0); lean.rotation.z = -Math.sign(s.x) * .42; lean.add(pad); torso.add(lean); this.pads.push(pad); this.wide_ = w * unit
        this.back.push(() => { lean.removeFromParent(); g.dispose() })
      })
    } else chin = this.high * .82
    this.at.set(0, 9, chin, this.high)
    const uniforms = { stainAt: { value: this.at }, stainDots: { value: this.dots }, stainUnit: { value: unit } }
    for (const { mesh, stand } of parts) {
      const was = mesh.material as Lit, g = mesh.geometry
      { const old = g.getAttribute('stand') as T.BufferAttribute | undefined; if (old?.array.length === stand.length) { (old.array as Float32Array).set(stand); old.needsUpdate = true } else g.setAttribute('stand', new T.BufferAttribute(stand, 4)) }
      let mine = worn.get(was)
      if (!mine) { worn.set(was, mine = this.wear(was, uniforms)); this.back.push(() => mine!.dispose()) }
      mesh.material = mine
      // The attribute stays: only the geometry's own dispose() frees what the card holds of it, and his own paint does not read it.
      this.back.push(() => { mesh.material = was })
    }
  }
  private wear(was: Lit, uniforms: Record<string, T.IUniform>) {
    const m = was.clone(), before = was.onBeforeCompile, own = Object.hasOwn(was, 'customProgramCacheKey'), key = was.customProgramCacheKey
    m.name = (was.name || 'person') + ' · muck'
    m.onBeforeCompile = (shader, renderer) => {
      before.call(was, shader, renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = 'attribute vec4 stand;\nuniform vec4 stainAt;\nuniform float stainUnit;\nvarying vec4 vStand;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        vStand = stand;
        if (stand.w > 1.5 && stand.w < 2.5) {
          // It has a thickness: a finger on the cloth, two round the ankles, and the toe caps look out.
          float top = mix(-.03,stainAt.z,stainAt.x), on = smoothstep(0.,.05,top - stand.y)*step(stand.y,stainAt.y), off = (stand.y - stainAt.w*.085)/(stainAt.w*.035), ankle = exp(-off*off);
          transformed += objectNormal*stainUnit*on*(.004 + .017*ankle);
        }`)
      shader.fragmentShader = head + shader.fragmentShader
        .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        if (vStand.w > 1.5) {
          stain(vStand.xyz);
          float mottled = .5 + .5*stainLump;
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(${linear(brown.body)},${linear('#7a5228')},mottled*.62)*(vStand.w > 2.5 ? 1. : .60 + .40*smoothstep(-.004,.012,stainHigh)),stainOn);
          diffuseColor.rgb = mix(diffuseColor.rgb,${linear(brown.straw)},stainHay*stainOn*.9);
        }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (stainOn > 0.) normal = mix(normal,stainRaised(-vViewPosition,normal,stainHigh),stainOn);')
        .replace('#include <opaque_fragment>', /* glsl */`if (stainOn > 0.) {
          // One broad soft highlight, as bright as the light it stands in.
          float there = dot(outgoingLight,vec3(.3,.6,.1))/max(dot(diffuseColor.rgb,vec3(.3,.6,.1)),.02), g = max(0.,dot(normalize(normal),normalize(vec3(-.35,.75,.62))));
          // A cool rim is right for cloth; on this it would be mould.
          float rim = 1. - max(0.,dot(normalize(normal),normalize(vViewPosition))), much = dot(outgoingLight,vec3(.3,.6,.1));
          outgoingLight = mix(outgoingLight,much*vec3(1.55,.86,.38),stainOn*min(1.,rim*rim*1.6));
          outgoingLight += stainOn*(1. - stainHay)*${linear(brown.shine)}*(.42*pow(g,40.) + .07*pow(g,7.))*min(there,2.5);
        }
        #include <opaque_fragment>`)
    }
    m.customProgramCacheKey = () => (own ? key.call(was) : before.toString()) + '+moka-stain'
    return m
  }
  private show() {
    const { at, amount, down, high } = this
    at.x = amount; at.y = down >= 1 ? 99 : down * high
    this.wide.forEach((w, i) => { const from = .30 + i * .085, k = clamp((amount - from) / .06); this.dots[i].w = k ? w * (k < 1 ? k * 1.1 : 1) : 0 })
    this.pads.forEach((p, i) => { const k = clamp((amount - .74 - i * .06) / .10) * soft(.66, .78, down); p.visible = k > .01; p.scale.set(k ** .5, k * (1 + .4 * Math.sin(Math.PI * k)), k ** .5).multiplyScalar(this.wide_) })
    if (this.cap) { const k = clamp((amount - .84) / .12) * soft(.80, .93, down); this.cap.visible = k > .01; this.cap.scale.set(k ** .5, k * (1 + .35 * Math.sin(Math.PI * k)), k ** .5) }
  }
  /** 0 clean, 1 up to the chin: from .3 on the first dot on the nose, from .85 on the cap. */
  cover(amount: number) { amount = clamp(amount); if (amount > this.amount) this.down = 1; this.amount = amount; this.show() }
  /** The water has come down to here: 1 the hair, 0 the soles. Above it everything is clean. */
  rinse(down: number) { this.down = clamp(down); if (this.down <= 0) { this.amount = 0; this.down = 1 } this.show() }
  /** He is himself again: his own paints, nothing added. */
  dispose() { for (const f of this.back.reverse()) f(); this.back.length = 0 }
}
