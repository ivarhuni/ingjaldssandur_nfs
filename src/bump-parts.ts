import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { arm } from './pilot-answer'
import { skyDirection, type SkyLight } from './sky'
import type { Track, TrackFrame } from './types'

// What comes off a car in a good knock: a hub cap that rolls off and overtakes
// everybody, the shell of a mirror, and a strip of bumper that drags behind and
// throws sparks until the next pad has mended it. Drawing only: none of them is
// ever in anybody's way. Each lives on the road, so it follows every bend and hill.

export type PartKind = 'cap' | 'mirror' | 'strip' | 'fist' | 'hand'
export const partKinds:readonly PartKind[] = ['cap', 'mirror', 'strip', 'fist', 'hand']
const room = 8, tau = 2 * Math.PI
const enum Finish { Paint, Chrome, Black, Glass, Cloth, Glove }

function piece(g:T.BufferGeometry, finish:Finish) {
  const bare = g.index ? g.toNonIndexed() : g
  bare.deleteAttribute('uv')
  bare.setAttribute('finish', new T.Uint8BufferAttribute(new Uint8Array(bare.getAttribute('position').count).fill(finish), 1))
  return bare
}
function join(parts:T.BufferGeometry[]) { const g = mergeGeometries(parts); g.computeBoundingSphere(); return g }

/** Its axle lies along x. A quarter larger than life: it has to be seen from the car behind. */
export const capRadius = .27
function hubCap() {
  const r = capRadius, dish = new T.LatheGeometry([[0, .062], [.05, .064], [.085, .04], [.16, .034], [.21, .052], [r - .012, .046], [r, .012], [r - .01, -.016], [.2, -.004], [0, .012]].map(([x, y]) => new T.Vector2(x, y)), 26)
  const parts = [piece(dish, Finish.Chrome)]
  for (let i = 0; i < 7; i++) parts.push(piece(new T.BoxGeometry(.052, .012, .085).translate(0, .047, .148).rotateY(i * tau / 7), Finish.Black))
  parts.push(piece(new T.CylinderGeometry(.044, .05, .018, 14).translate(0, .067, 0), Finish.Paint))
  return join(parts).rotateZ(-Math.PI / 2)
}
function mirrorShell() {
  const shell = new T.SphereGeometry(.13, 14, 10).scale(1.25, .72, .78)
  return join([piece(shell, Finish.Paint), piece(new T.BoxGeometry(.21, .125, .012).translate(0, 0, .092), Finish.Glass), piece(new T.CylinderGeometry(.018, .026, .16, 8).rotateZ(1.2).translate(-.16, -.05, 0), Finish.Black)])
}
/** From the end that still holds, back along z. */
export const stripLength = 1.45
function bumperStrip() {
  const bars:T.BufferGeometry[] = [], n = 6
  // Bent where it has been torn.
  for (let i = 0; i < n; i++) bars.push(piece(new T.BoxGeometry(.13, .045, stripLength / n * 1.04).rotateY(.10 * Math.sin(i * 1.7)).translate(.055 * Math.sin(i * 1.1), .012 * Math.cos(i * 2.1), stripLength * (i + .5) / n), Finish.Paint))
  bars.push(piece(new T.BoxGeometry(.15, .02, stripLength * .92).translate(0, -.03, stripLength * .5), Finish.Black))
  bars.push(piece(new T.BoxGeometry(.03, .05, stripLength * .8).translate(.062, .012, stripLength * .5), Finish.Chrome))
  return join(bars)
}

const armPart = {sleeve:Finish.Cloth, glove:Finish.Glove, cuff:Finish.Glove} as const

function finishOf(track:Track, light:SkyLight) {
  return new T.ShaderMaterial({
    name:'Loose parts', toneMapped:false,
    uniforms:{sunlight:{value:light === 'aurora' ? .42 : light === 'rain' ? .7 : light === 'sunset' ? .84 : 1}, direction:{value:skyDirection(track, light)}},
    vertexShader:/* glsl */`
      attribute float finish;
      varying vec3 n_, eye_, tint_;
      varying float coat;
      void main() {
        vec4 world = instanceMatrix*vec4(position,1.);
        n_ = mat3(instanceMatrix)*normal;
        eye_ = world.xyz - cameraPosition;
        tint_ = instanceColor;
        coat = finish;
        gl_Position = projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 n_, eye_, tint_;
      varying float coat;
      uniform float sunlight;
      uniform vec3 direction;
      void main() {
        vec3 n = normalize(n_), e = normalize(eye_);
        if (dot(n,e) > 0.) n = -n;
        vec3 r = reflect(e,n);
        float key = max(0.,dot(n,direction)), sky = .5 + .5*n.y, edge = pow(1. - abs(dot(n,e)),4.);
        // The valley in it: ground below, a bright line along the hills, sky above, and the sun.
        vec3 seen = mix(vec3(.10,.095,.08),mix(vec3(.80,.86,.92),vec3(.30,.48,.74),smoothstep(.05,.7,r.y)),smoothstep(-.10,.06,r.y));
        float sun = pow(max(0.,dot(r,direction)),90.);
        vec3 base = coat < .5 ? tint_ : coat < 1.5 ? vec3(.62,.64,.66) : coat < 2.5 ? vec3(.018,.019,.022) : coat < 3.5 ? vec3(.05,.07,.09) : coat < 4.5 ? tint_*.9 + .02 : vec3(.90,.88,.80);
        float mirror = coat < .5 ? .07 + .55*edge : coat < 1.5 ? .86 : coat < 2.5 ? .03 + .2*edge : coat < 3.5 ? .72 : .05*edge;
        vec3 c = (base*(.30*sky + .06 + .85*key)*(1. - mirror) + seen*mirror + vec3(1.,.93,.80)*sun*(.2 + mirror)*2.2)*sunlight;
        gl_FragColor = vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  })
}

interface Part { kind:PartKind, live:boolean, d:number, l:number, h:number, vd:number, vl:number, vh:number, turn:number, rate:number, lean:number, age:number, lot:number, color:T.Color }

export class BumpParts {
  readonly meshes:readonly T.InstancedMesh[]
  private readonly parts:Part[] = Array.from({length:room * 2}, () => ({kind:'cap', live:false, d:0, l:0, h:0, vd:0, vl:0, vh:0, turn:0, rate:0, lean:0, age:0, lot:0, color:new T.Color()}))
  private readonly m = new T.Matrix4()
  private readonly basis = new T.Matrix4()
  private readonly turned = new T.Matrix4()
  private readonly up = new T.Vector3()
  private readonly at = new T.Vector3()
  private readonly back = new T.Vector3()
  private frame?:TrackFrame
  private next = 0

  constructor(private readonly track:Track, light:SkyLight) {
    const material = finishOf(track, light)
    const armOf = (open:boolean) => join(arm(open, (g, part) => piece(g, armPart[part])))
    this.meshes = [hubCap(), mirrorShell(), bumperStrip(), armOf(false), armOf(true)].map((g, i) => {
      const mesh = new T.InstancedMesh(g, material, room)
      mesh.name = 'Loose ' + partKinds[i]
      mesh.setColorAt(0, this.parts[0].color)
      mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
      return mesh
    })
  }
  get flying() { return this.parts.reduce((n, p) => n + Number(p.live), 0) }
  reset() { for (const p of this.parts) p.live = false; this.next = 0 }

  /** It leaves the car here: metres along and across the road and over it, and how fast. */
  lose(kind:PartKind, d:number, l:number, h:number, vd:number, vl:number, vh:number, color:T.Color, lot:number) {
    const p = this.parts[this.next = (this.next + 1) % this.parts.length]
    p.kind = kind; p.live = true
    p.d = d; p.l = l; p.h = h; p.vd = vd; p.vl = vl; p.vh = vh
    p.turn = lot * tau; p.rate = kind === 'cap' ? vd / capRadius : 9 + 9 * lot; p.lean = 0; p.age = 0; p.lot = lot
    p.color.copy(color)
  }

  /** Everything that is loose rolls, hops and comes to rest. touched is told where one hits the road, and how hard. */
  step(dt:number, touched?:(at:T.Vector3, hard:number) => void) {
    for (const p of this.parts) {
      if (!p.live) continue
      p.age += dt
      if (p.age > 7) { p.live = false; continue }
      const cap = p.kind === 'cap', rest = cap ? capRadius * Math.max(.12, Math.cos(p.lean)) : .09
      p.vh -= 9.81 * dt
      p.h += p.vh * dt
      if (p.h < rest) {
        p.h = rest
        if (p.vh < -1.1) { touched?.(this.place(p), Math.min(1, -p.vh / 6)); p.vh *= cap ? -.46 : -.36; p.rate *= cap ? 1 : .7; p.vl += (p.lot - .5) * 1.4 } else p.vh = 0
        const grip = cap ? p.age < 2.4 ? .10 : .75 : 2.4
        p.vd *= Math.exp(-grip * dt); p.vl *= Math.exp(-(cap ? .25 : 2.4) * dt)
        if (!cap) p.rate *= Math.exp(-3 * dt)
      }
      if (cap) {
        p.rate = p.vd / capRadius
        // It leans into a wide bow, and in the end it goes round on its rim like a coin.
        const tired = T.MathUtils.smoothstep(p.age, 2.6, 4.6)
        p.lean = tired * (Math.PI / 2 - .10 * (1 - tired)) + .10 * Math.sin(p.age * 5 + p.lot * 6)
        p.vl += (p.lot < .5 ? -1 : 1) * (.35 + .5 * p.age) * dt * (1 - tired)
        if (p.age > 2.6) p.vd *= Math.exp(-1.3 * dt)
      }
      p.d += p.vd * dt; p.l += p.vl * dt
      p.turn += p.rate * dt
    }
  }

  private place(p:Part) {
    const f = this.frame = this.track.at(p.d, this.frame)
    return this.at.copy(f.position).addScaledVector(f.right, p.l).addScaledVector(this.up.crossVectors(f.right, f.forward), p.h)
  }

  /** A list for this frame. */
  begin() { for (const mesh of this.meshes) mesh.count = 0 }
  /** One that is still on its car, at its own matrix. */
  held(kind:PartKind, matrix:T.Matrix4, color:T.Color) { this.put(kind, matrix, color) }
  draw() {
    for (const p of this.parts) {
      if (!p.live) continue
      const at = this.place(p), f = this.frame!
      this.basis.makeBasis(f.right, this.up, this.back.copy(f.forward).negate()).setPosition(at)
      if (p.kind === 'cap') {
        this.basis.multiply(this.turned.makeRotationY(-Math.atan2(p.vl, Math.max(2, p.vd)))).multiply(this.turned.makeRotationZ((p.lot < .5 ? 1 : -1) * p.lean)).multiply(this.turned.makeRotationX(-p.turn))
      } else this.basis.multiply(this.turned.makeRotationY(p.turn * .6)).multiply(this.turned.makeRotationX(p.h > .2 || p.vh ? p.turn : Math.round(p.turn / Math.PI) * Math.PI))
      // It sinks into nothing at the end of its time, far behind everybody.
      const left = T.MathUtils.smoothstep(7 - p.age, 0, .5)
      this.put(p.kind, this.m.copy(this.basis).multiply(this.turned.makeScale(left, left, left)), p.color)
    }
  }
  private put(kind:PartKind, matrix:T.Matrix4, color:T.Color) {
    const mesh = this.meshes[partKinds.indexOf(kind)]
    if (mesh.count >= room) return
    mesh.setMatrixAt(mesh.count, matrix)
    mesh.setColorAt(mesh.count++, color)
  }
}
