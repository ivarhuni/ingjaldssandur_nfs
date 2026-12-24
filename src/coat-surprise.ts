import * as T from 'three'
import { Parts, pivot } from './story-machinery-parts'
import { Spring } from './hands-worker'

// What is in a lump of mud? Nobody knows until it has been through the wash. A lump that
// crumbles away in pieces, and the things that come out of it: a golden bell, a snowman in
// the middle of summer, a rubber duck that swells. One of the lumps opens its eyes.

type Shape = (way: T.Vector3, out: T.Vector3) => void
/** A closed body out of one rule: where the skin is in every direction. Round normals, no seam. */
export function blob(shape: Shape, across = 48, up = 32) {
  const g = new T.SphereGeometry(1, across, up), p = g.attributes.position, n = g.attributes.normal, d = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), s = new T.Vector3(), t = new T.Vector3(), e = .02
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize()
    s.set(Math.abs(d.y) < .9 ? 0 : 1, Math.abs(d.y) < .9 ? 1 : 0, 0).cross(d).normalize(); t.crossVectors(d, s)
    shape(d, a); shape(s.multiplyScalar(e).add(d).normalize(), b); shape(t.multiplyScalar(e).add(d).normalize(), c)
    p.setXYZ(i, a.x, a.y, a.z)
    b.sub(a); c.sub(a); b.cross(c).normalize(); if (b.dot(d) < 0) b.negate()
    n.setXYZ(i, b.x, b.y, b.z)
  }
  return g
}
const dice = (seed: number) => () => (seed = Math.imul(seed, 1664525) + 1013904223 | 0, (seed >>> 0) / 4294967296)

export class Lump {
  readonly root = new T.Group()
  private readonly gone = { value: 0 }
  private readonly wet = { value: 0 }
  private readonly eyes = new T.Group()
  private readonly straws = new T.Group()
  private readonly lids = new Spring(0, 260, 14)
  /** 0 a whole lump, 1 nothing left of it. */
  washed = 0
  /** Its eyes are open: 0 to 1. */
  awake = 0
  /** Turned towards whoever looks at it, in radians of its own. */
  face = 0
  constructor(seed = 3) {
    const r = dice(seed), heaps = Array.from({ length: 96 }, (_, i) => { const y = 2 * r() - 1, a = 6.2832 * r(), q = Math.sqrt(1 - y * y), big = i < 26; return [Math.cos(a) * q, y, Math.sin(a) * q, big ? 9 + 10 * r() : 70 + 90 * r(), big ? .06 + .13 * r() : .02 + .035 * r()] as const })
    const g = blob((d, o) => {
      let h = .80
      for (const [x, y, z, k, a] of heaps) { const c = x * d.x + y * d.y + z * d.z; if (c > .3) h += a * Math.exp(-k * (1 - c)) }
      o.copy(d).multiplyScalar(h); o.y = Math.max(o.y * .92, -.62) + .62
    }, 72, 46)
    const m = new T.MeshStandardMaterial({ name: 'Lump of mud', color: 0x4a3420, roughness: .82, side: T.DoubleSide }), { gone, wet } = this
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { gone, wet })
      shader.vertexShader = 'varying vec3 vLump;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLump = position;')
      shader.fragmentShader = `varying vec3 vLump; uniform float gone, wet;
        float lumpDice(vec3 p) { p = fract(p*vec3(.1031,.1137,.0977)); p += dot(p,p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
        float lumpNoise(vec3 p) { vec3 i = floor(p), f = p - i; f = f*f*(3. - 2.*f); vec2 e = vec2(0.,1.);
          return mix(mix(mix(lumpDice(i),lumpDice(i + e.yxx),f.x),mix(lumpDice(i + e.xyx),lumpDice(i + e.yyx),f.x),f.y),mix(mix(lumpDice(i + e.xxy),lumpDice(i + e.yxy),f.x),mix(lumpDice(i + e.xyy),lumpDice(i + 1.),f.x),f.y),f.z); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float lump0 = lumpNoise(vLump*2.6 + 3.), lump1 = lumpNoise(vLump*7.), lump2 = lumpNoise(vLump*29.), hold3 = .62*lump0 + .28*lump1 + .10*lump2;
        // It goes in plates, from the thin places on.
        float left3 = hold3 - (gone*1.06 - .10);
        if (left3 < 0.) discard;
        diffuseColor.rgb *= mix(.62,1.30,lump1*.55 + lump2*.45)*mix(.45,1.,smoothstep(0.,.05,left3));
        diffuseColor.rgb = mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.58,.55),wet);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor,.22 + .4*lump2,wet);')
    }
    m.customProgramCacheKey = () => 'lump-of-mud'
    const mesh = new T.Mesh(g, m)
    mesh.castShadow = mesh.receiveShadow = true
    this.root.name = 'Lump of mud'
    this.root.add(mesh, this.eyes, this.straws)
    const p = new Parts(), plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 })
    for (let i = 0; i < 16; i++) { const a = 6.28 * r(), y = .2 + 1.0 * r(), q = Math.sqrt(Math.max(.05, 1 - (y - .62) ** 2)) * .86, x = Math.cos(a) * q, z = Math.sin(a) * q; p.bar(i % 3 ? 0xd9b75a : 0x8a9a3c, .010, [x, y, z], [x * (1.15 + .3 * r()) + .2 * r() - .1, y + .3 * r() - .05, z * (1.15 + .3 * r()) + .2 * r() - .1], 5, .006) }
    p.finish(this.straws, 'Straws', plain)
    const shiny = new T.MeshStandardMaterial({ vertexColors: true, roughness: .16 })
    for (const s of [-1, 1]) {
      const eye = pivot(this.eyes, 'Eye', s * .23, .78, .78)
      p.add(0xffffff, new T.SphereGeometry(.165, 24, 16)); p.add(0x101216, new T.SphereGeometry(.095, 20, 14).scale(1, 1, .5).translate(-s * .02, -.01, .125)); p.add(0xffffff, new T.SphereGeometry(.028, 10, 8).translate(-s * .02 + .035, .045, .172))
      p.finish(eye, 'Eyeball', shiny)
    }
    this.root.visible = this.eyes.visible = false
  }
  reset() { this.washed = this.awake = this.wet.value = 0; this.lids.x = this.lids.v = 0; this.root.scale.setScalar(1); this.root.rotation.set(0, 0, 0) }
  update(dt: number, clock: number, water = 0) {
    this.gone.value = this.washed
    this.wet.value += (Math.min(1, water) - this.wet.value) * (1 - Math.exp(-dt * 4))
    this.straws.visible = this.washed < .3
    // It blinks twice before it believes what it sees.
    const open = Math.max(0, this.lids.to(this.awake * (clock % 1.1 < .09 ? .1 : 1), dt))
    this.eyes.visible = open > .02
    this.eyes.rotation.y = this.face
    for (const e of this.eyes.children) e.scale.set(1, Math.max(.03, Math.min(1.25, open)), 1)
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.root.removeFromParent() }
}

export type FindName = 'bell' | 'snowman' | 'duck'
/** Something that was in a lump. It stands on y = 0, looks along +z and is about a metre high. */
export class Find {
  readonly root = new T.Group()
  readonly body = new T.Group()
  /** It jumps when somebody touches it, and swells or shrinks to its size. */
  readonly pop = new Spring(1, 190, 7)
  readonly sway = new Spring(0, 60, 1.6)
  size = 1
  constructor(readonly name: FindName) {
    this.root.name = 'Found: ' + name
    this.root.add(this.body)
    this.root.visible = false
    const p = new Parts()
    if (name === 'bell') {
      const gold = new T.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: .17 }), soft = new T.MeshStandardMaterial({ vertexColors: true, roughness: .7 })
      this.body.position.y = 1.02
      const y = -1.02
      p.add(0xffc548, new T.LatheGeometry([[.42, .10], [.455, .03], [.49, 0], [.515, .035], [.485, .13], [.415, .28], [.365, .46], [.335, .64], [.29, .78], [.20, .87], [.09, .905], [0, .91]].map(([r, h]) => new T.Vector2(r, h)), 48).translate(0, y, 0))
      for (const [r, h] of [[.468, .17], [.376, .43], [.335, .65]] as const) p.add(0xffd878, new T.TorusGeometry(r, .014, 8, 48).rotateX(Math.PI / 2).translate(0, y + h, 0))
      p.add(0xffc548, new T.LatheGeometry([[0, .84], [.26, .72], [.30, .5], [.40, .16], [.42, .10]].map(([r, h]) => new T.Vector2(r, h)), 40).translate(0, y, 0))
      p.add(0xffc548, new T.TorusGeometry(.10, .035, 12, 28).translate(0, y + .98, 0))
      p.finish(this.body, 'Gold', gold)
      // A red ribbon, as it had when somebody lost it.
      for (const s of [-1, 1]) p.add(0xd8332a, new T.TorusGeometry(.115, .034, 8, 20).scale(1.25, .8, .8).rotateZ(s * .35).translate(s * .15, y + .94, .10))
      p.oval(0xb8231c, [.055, .06, .05], [0, y + .93, .13])
      for (const s of [-1, 1]) p.box(0xd8332a, [.07, .30, .02], [s * .09, y + .74, .33 - .02 * s], .01, -.22)
      p.finish(this.body, 'Ribbon', soft)
      const tongue = pivot(this.body, 'Tongue', 0, -.2, 0)
      p.bar(0x8d6a2a, .018, [0, 0, 0], [0, -.72, 0], 8); p.oval(0xc99738, [.075, .085, .075], [0, -.76, 0])
      p.finish(tongue, 'Clapper', gold)
    } else if (name === 'snowman') {
      const snow = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78, emissive: 0x4a5a72, emissiveIntensity: .30 }), r = dice(9), lumps = Array.from({ length: 40 }, () => { const y = 2 * r() - 1, a = 6.2832 * r(), q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q, 20 + 40 * r(), .05 * r() - .012] as const })
      const ball = (size: number, high: number) => blob((d, o) => { let h = 1; for (const [x, y, z, k, a] of lumps) h += a * Math.exp(-k * (1 - x * d.x - y * d.y - z * d.z)); o.copy(d).multiplyScalar(h * size); o.y = Math.max(o.y * .94, -size * .80) + high }, 40, 28)
      p.add(0xf4f9ff, ball(.44, .35)); p.add(0xf4f9ff, ball(.33, .92)); p.add(0xf4f9ff, ball(.245, 1.36))
      p.finish(this.body, 'Snow', snow)
      const things = new T.MeshStandardMaterial({ vertexColors: true, roughness: .55 })
      for (const s of [-1, 1]) p.oval(0x14161a, [.030, .034, .022], [s * .085, 1.43, .222])
      for (let i = 0; i < 6; i++) { const a = (i / 5 - .5) * 1.5; p.oval(0x14161a, [.015, .015, .012], [Math.sin(a) * .115, 1.325 - .045 * Math.cos(a * 1.2), .232 - .02 * Math.abs(a)]) }
      p.add(0xff7a1c, new T.ConeGeometry(.042, .30, 14).rotateX(Math.PI / 2 + .08).translate(0, 1.375, .37))
      for (const y of [.80, .93, 1.05]) p.oval(0x14161a, [.026, .026, .018], [0, y, .33 - .3 * (y - .92) ** 2])
      p.add(0xd8332a, new T.TorusGeometry(.205, .055, 10, 32).scale(1, 1, .8).rotateX(Math.PI / 2).translate(0, 1.19, 0)); p.box(0xd8332a, [.10, .40, .045], [.13, 1.02, .30], .02, -.16); p.box(0xffffff, [.102, .05, .047], [.13, .90, .318], .01, -.16)
      p.add(0x20262e, new T.CylinderGeometry(.165, .175, .24, 28).rotateZ(-.12).translate(.03, 1.70, -.02)); p.add(0x20262e, new T.CylinderGeometry(.27, .27, .028, 32).rotateZ(-.12).translate(.012, 1.585, -.02)); p.add(0xffc51f, new T.CylinderGeometry(.178, .180, .05, 28).rotateZ(-.12).translate(.018, 1.62, -.02))
      for (const s of [-1, 1]) { p.bar(0x5a3d22, .022, [s * .28, .98, 0], [s * .66, 1.22, .10], 7, .015); p.bar(0x5a3d22, .013, [s * .58, 1.17, .08], [s * .70, 1.10, .16], 6, .008); p.bar(0x5a3d22, .012, [s * .60, 1.18, .09], [s * .62, 1.34, .12], 6, .008) }
      p.finish(this.body, 'Hat, nose and scarf', things)
    } else {
      const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: .24, metalness: 0 }), ease = (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t) }, yellow = 0xffcf1a
      p.add(yellow, blob((d, o) => {
        o.set(d.x * .43, d.y * .35, d.z * .56)
        const tail = ease((-o.z - .18) / .38), chest = ease((o.z - .1) / .46)
        o.x *= 1 - .55 * tail; o.y += .30 * tail * tail + .06 * chest; o.z -= .06 * tail
        o.y = Math.max(o.y, -.27) + .29
      }, 56, 40))
      // Head and neck are one, so there is no crease.
      p.add(yellow, blob((d, o) => { const low = ease((-d.y + .1) / .9); o.set(d.x * (.262 + .03 * low), d.y * (d.y < 0 ? .46 : .27), d.z * (.275 + .04 * low)); o.y += .87; o.z += .20 - .06 * low }, 44, 32))
      for (const s of [-1, 1]) p.add(0xf5b800, blob((d, o) => { o.set(s * (.40 + .055 * d.x * s), .40 + .15 * d.y + .10 * ease((-d.z - .1) / .9), -.08 + .27 * d.z); o.x -= s * .10 * ease((-d.z - .2) / .8) }, 28, 18))
      p.add(0xff7a1c, blob((d, o) => { o.set(d.x * .135, .835 + d.y * .038 + .035 * d.z * d.z, .47 + d.z * .155) }, 28, 16)); p.add(0xe8620c, blob((d, o) => { o.set(d.x * .115, .795 + d.y * .030, .45 + d.z * .125) }, 24, 14))
      for (const s of [-1, 1]) { p.oval(0xffffff, [.062, .076, .040], [s * .125, .945, .405]); p.oval(0x101216, [.040, .052, .030], [s * .122, .945, .434]); p.oval(0xffffff, [.013, .015, .010], [s * .122 + .016, .968, .460]) }
      p.finish(this.body, 'Rubber duck', skin)
    }
    this.root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true })
  }
  update(dt: number) {
    const s = this.pop.to(this.size, dt), v = Math.max(-.22, Math.min(.22, this.pop.v * .035)), a = this.sway.to(0, dt)
    this.root.scale.set(s * (1 - v), s * (1 + v), s * (1 - v))
    this.body.rotation.z = a
    const tongue = this.body.getObjectByName('Tongue')
    if (tongue) tongue.rotation.z = -1.6 * a
  }
  dispose() { this.root.traverse(o => { if (o instanceof T.Mesh) { o.geometry.dispose(); (o.material as T.Material).dispose() } }); this.root.removeFromParent() }
}
