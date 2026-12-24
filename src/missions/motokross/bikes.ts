import * as T from 'three'
import { axleFront, axleRear, bikeGeometry, head, shockEnds, steerAxis, swing, wheelF, wheelR, type BikeKind, type BikePart, type BikeStance } from './bike-model'
import { sagOf } from './ride-shape'

// A field of bikes in seven draws. Each bike hands over where it stands, how far
// its springs are in, how its bars are turned and how fast its wheels go round.

export interface Team { first: number, second: number, number: string, /** On the back of the jersey. */ name: string }
const up = new T.Vector3(0, 1, 0), across = new T.Vector3(1, 0, 0)
const hex = (c: number) => '#' + new T.Color(c).getHexString()
const pale = (c: number) => new T.Color(c).getHSL({ h: 0, s: 0, l: 0 }).l > .55
const cells = 10

/** One sheet for everybody: number plates, the maker's name for the shrouds, and the backs of the jerseys. */
export function prints(teams: readonly Team[]): T.Texture {
  if (typeof document === 'undefined') return new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const canvas = document.createElement('canvas'), cell = 256
  canvas.width = cell * cells
  canvas.height = cell * 3
  const c = canvas.getContext('2d')!
  teams.forEach((team, i) => {
    c.save()
    c.translate(i * cell, 0)
    c.beginPath(); c.rect(0, 0, cell, cell * 3); c.clip()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#f4f5f3'
    c.fillRect(0, 0, cell, cell)
    c.fillStyle = hex(team.first)
    c.fillRect(0, cell * .86, cell, cell * .14)
    c.fillStyle = '#10131a'
    c.font = 'italic 900 ' + (team.number.length > 1 ? 190 : 236) + 'px "Barlow Condensed",Arial,sans-serif'
    c.fillText(team.number, cell * .48, cell * .46, cell * .9)
    c.fillStyle = hex(team.second)
    c.fillRect(0, cell, cell, cell)
    c.fillStyle = pale(team.second) ? '#10131a' : '#ffffff'
    c.font = 'italic 900 150px "Barlow Condensed",Arial,sans-serif'
    c.fillText('TÖFRI', cell * .5, cell * 1.52, cell * .84)
    c.fillStyle = hex(team.first)
    c.fillRect(0, cell * 2, cell, cell)
    c.fillStyle = pale(team.first) ? '#10131a' : '#ffffff'
    c.font = '900 66px "Barlow Condensed",Arial,sans-serif'
    c.fillText(team.name, cell * .5, cell * 2.17, cell * .92)
    c.font = 'italic 900 186px "Barlow Condensed",Arial,sans-serif'
    c.fillText(team.number, cell * .49, cell * 2.64, cell * .9)
    c.restore()
  })
  const map = new T.CanvasTexture(canvas)
  map.name = 'Motocross · numbers'
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 6
  return map
}

export const dirtGLSL = /* glsl */`
  float mudHash(vec3 p) { p = fract(p*.3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
  float mudNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f*f*(3. - 2.*f);
    return mix(mix(mix(mudHash(i),mudHash(i + vec3(1.,0.,0.)),f.x),mix(mudHash(i + vec3(0.,1.,0.)),mudHash(i + vec3(1.,1.,0.)),f.x),f.y),
               mix(mix(mudHash(i + vec3(0.,0.,1.)),mudHash(i + vec3(1.,0.,1.)),f.x),mix(mudHash(i + vec3(0.,1.,1.)),mudHash(i + vec3(1.,1.,1.)),f.x),f.y),f.z);
  }
`

/** Reads what Solid wrote into every corner. */
export function solidMaterial(map: T.Texture, name: string, spins = false, own?: { team: Team, state: T.Vector4 }) {
  const uniforms = own ? { teamA: { value: new T.Color(own.team.first) }, teamB: { value: new T.Color(own.team.second) }, state: { value: own.state } } : {}
  const each = own ? 'uniform' : 'attribute'
  const material = new T.MeshPhysicalMaterial({ name, vertexColors: true, clearcoat: .35, clearcoatRoughness: .25, envMapIntensity: 1 })
  material.onBeforeCompile = shader => {
    shader.uniforms.numbers = { value: map }
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 finish; attribute vec2 decal; attribute float open;
      ${each} vec3 teamA; ${each} vec3 teamB; ${each} vec4 state;
      varying vec4 vFinish; varying vec3 vDecal; varying vec3 vTeam; varying vec4 vState; varying vec3 vOwn;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
      vFinish = vec4(finish.xy,open,finish.z); vDecal = vec3(decal,state.y); vState = state; vOwn = position;
      vTeam = finish.z > 1.5 ? teamB : finish.z > .5 ? teamA : vec3(1.);`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', () => `#include <common>
      uniform sampler2D numbers;
      varying vec4 vFinish; varying vec3 vDecal; varying vec3 vTeam; varying vec4 vState; varying vec3 vOwn;
      float mudOn = 0.;
      ${dirtGLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= vTeam;
      if (vDecal.x > -.5) diffuseColor.rgb = texture2D(numbers,vec2((floor(vDecal.z + .5) + clamp(vDecal.x,.01,.99))/${cells}.,(2. - floor(vDecal.y) + fract(vDecal.y))/3.)).rgb;
      {
        // Dust settles on what is low and on what looks up; mud flies off the wheels.
        float n = .55*mudNoise(vOwn*9.) + .3*mudNoise(vOwn*31.) + .15*mudNoise(vOwn*90.), low = ${spins ? '.75' : '1. - smoothstep(.25,1.05,vOwn.y)'};
        mudOn = smoothstep(.62,.80,n + (vState.x*1.15 - .55)*(.45 + .75*low));
        float film = clamp(vState.x*.55,0.,.42)*(.4 + .6*low);
        vec3 mud = mix(vec3(.155,.098,.058),vec3(.052,.032,.019),vState.z)*(.75 + .5*n);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb,mud*1.35,film),mud,mudOn);
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vFinish.x,mix(.95,.32,vState.z),max(mudOn,.35*vState.x));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y*(1. - mudOn)*(1. - .4*vState.x);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vFinish.z; reflectedLight.indirectSpecular *= vFinish.z*vFinish.z; reflectedLight.directDiffuse *= mix(.72,1.,vFinish.z);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.clearcoat *= step(vFinish.y,.1)*step(vFinish.x,.5)*(1. - mudOn);`)
  }
  material.customProgramCacheKey = () => 'motocross solid' + (spins ? ' spins' : '') + (own ? ' own' : '')
  return material
}

const parts: readonly BikePart[] = ['chassis', 'steering', 'sliders', 'front', 'rear', 'arm', 'shock']
const M = () => new T.Matrix4()
const root = M(), local = M(), whole = M(), turned = new T.Quaternion(), lie = new T.Quaternion(), size = new T.Vector3(1, 1, 1), at = new T.Vector3(), low = new T.Vector3(), top = new T.Vector3()

export const stance = (): BikeStance => ({ x: 0, y: 0, z: 0, turn: new T.Quaternion(), front: sagOf, rear: sagOf, steer: 0, rollF: 0, rollR: 0, dirt: 0, wet: 0 })

export class Bikes {
  readonly root = new T.Group()
  private readonly mesh = {} as Record<BikePart, T.InstancedMesh>
  private readonly state: T.InstancedBufferAttribute

  constructor(readonly teams: readonly Team[], readonly texture: T.Texture = prints(teams), kind: BikeKind = 'cross') {
    const n = teams.length, shapes = bikeGeometry(kind), colour = new T.Color()
    this.root.name = 'Motocross bikes'
    const team = (key: 'first' | 'second') => new T.InstancedBufferAttribute(Float32Array.from(teams.flatMap(t => colour.setHex(t[key]).toArray())), 3)
    const a = team('first'), b = team('second')
    this.state = new T.InstancedBufferAttribute(Float32Array.from(teams.flatMap((_, i) => [0, i, 0, 0])), 4).setUsage(T.DynamicDrawUsage)
    const still = solidMaterial(this.texture, 'Motocross machine'), turns = solidMaterial(this.texture, 'Motocross wheel', true)
    for (const part of parts) {
      const g = new T.BufferGeometry(), from = shapes[part]
      for (const [name, value] of Object.entries(from.attributes)) g.setAttribute(name, value)
      g.setIndex(from.index)
      g.setAttribute('teamA', a); g.setAttribute('teamB', b); g.setAttribute('state', this.state)
      const mesh = this.mesh[part] = new T.InstancedMesh(g, part === 'front' || part === 'rear' ? turns : still, n)
      mesh.name = from.name
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.root.add(mesh)
    }
    // Shapes are shared from one visit to the next.
    this.mesh.chassis.geometry.addEventListener('dispose', () => this.texture.dispose())
    for (let i = 0; i < n; i++) this.set(i, stance())
    this.flush()
  }

  /** The frame of bike i, for whoever sits on it. */
  static frame(p: BikeStance, out: T.Matrix4) { return out.compose(at.set(p.x, p.y, p.z), p.turn, size) }

  set(i: number, p: BikeStance) {
    if (p.gone) { root.makeScale(0, 0, 0); root.setPosition(p.x, p.y - 50, p.z) } else Bikes.frame(p, root)
    const put = (part: BikePart, m: T.Matrix4) => this.mesh[part].setMatrixAt(i, whole.multiplyMatrices(root, m))
    put('chassis', local.identity())
    turned.setFromAxisAngle(steerAxis, p.steer)
    put('steering', local.compose(at.set(head[0], head[1], head[2]), turned, size))
    const up_ = p.front - sagOf
    low.copy(steerAxis).multiplyScalar(up_)
    put('sliders', local.compose(at.set(head[0], head[1], head[2]).add(low), turned, size))
    at.set(axleFront[0], axleFront[1], axleFront[2]).sub(top.set(head[0], head[1], head[2])).applyQuaternion(turned).add(top).add(low)
    put('front', local.compose(at, turned.multiply(lie.setFromAxisAngle(across, -p.rollF)), size))
    // The arm swings until its end has gone up as far as the spring is in.
    const reach = Math.hypot(axleRear[2] - swing[2], axleRear[1] - swing[1]), rest = Math.asin((axleRear[1] - swing[1]) / reach), now = Math.asin(Math.max(-.6, Math.min(.6, (axleRear[1] + p.rear - sagOf - swing[1]) / reach))), turn = rest - now
    put('arm', local.compose(at.set(swing[0], swing[1], swing[2]), turned.setFromAxisAngle(across, turn), size))
    at.set(axleRear[0], swing[1] + reach * Math.sin(now), swing[2] + reach * Math.cos(now))
    put('rear', local.compose(at, turned.setFromAxisAngle(across, -p.rollR), size))
    low.set(0, shockEnds.low[1] - swing[1], shockEnds.low[2] - swing[2]).applyAxisAngle(across, turn).add(at.set(swing[0], swing[1], swing[2]))
    top.set(...shockEnds.top as [number, number, number]).sub(low)
    const length = top.length()
    put('shock', local.compose(low, turned.setFromUnitVectors(up, top.normalize()), at.set(1, length / .302, 1)))
    this.state.setXYZW(i, p.dirt, i, p.wet, 0)
  }
  flush() {
    for (const part of parts) this.mesh[part].instanceMatrix.needsUpdate = true
    this.state.needsUpdate = true
  }
  /** How far a wheel turns in so many metres. */
  static readonly round = [1 / wheelF, 1 / wheelR] as const
}
