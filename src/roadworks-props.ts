import * as T from 'three'
import { fastNormals } from './fast-normals'
import { orange } from './roadworks-machines-parts'
import { Parts, steel } from './story-machinery-parts'

// The ribbed steel pipe that goes under the road for the brook, and the slings
// it hangs in.

/** Metres: from ditch to ditch, how round, and how far from its middle the slings hold it. */
export const pipeLong = 9.9, pipeRound = .42, held = 2.1
/** Ribbed all along, open at both ends, zinc outside and a dark inside. It lies along its own z. */
export function culvert() {
  const soak = { value: -1 }, wet = <M extends T.MeshStandardMaterial>(m: M) => wetted(m, soak)
  const root = new T.Group(), rings = 120, round = 24, at: number[] = [], index: number[] = [], shell = (r0: number, flip: boolean) => {
    const base = at.length / 3
    for (let j = 0; j <= rings * 2; j++) for (let i = 0; i <= round; i++) { const a = i / round * 2 * Math.PI, r = r0 + .016 * Math.cos(j * Math.PI); at.push(Math.cos(a) * r, Math.sin(a) * r, (j / (rings * 2) - .5) * pipeLong) }
    for (let j = 0; j < rings * 2; j++) for (let i = 0; i < round; i++) { const a = base + j * (round + 1) + i, b = a + 1, c = a + round + 1, d = c + 1; if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c) }
  }
  shell(pipeRound, false); shell(pipeRound - .022, true)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setIndex(index); fastNormals(g)
  const m = new T.Mesh(g, wet(new T.MeshStandardMaterial({ color: 0xb9c2c6, roughness: .36, metalness: .82 })))
  m.name = 'Culvert'
  m.castShadow = m.receiveShadow = true
  root.add(m)
  const p = new Parts()
  for (const e of [-1, 1]) for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * Math.PI, b = (i + 1) / 30 * 2 * Math.PI, r = pipeRound + .022, z = e * (pipeLong / 2 - .02); p.bar(steel, .022, [Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], 6) }
  // Two straps of the sling go round it for good.
  for (const e of [-1, 1]) for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI, b = (i + 1) / 24 * 2 * Math.PI, r = pipeRound + .03, z = e * held; p.bar(orange, .034, [Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], 5) }
  p.finish(root, 'Rims and straps', wet(new T.MeshStandardMaterial({ vertexColors: true, metalness: .22, roughness: .43 })))
  return Object.assign(root, { soak })
}
/** Steel the brook has been over, up to so many metres above or below the middle of the pipe: a dark brown film that shines, higher in one place than in another, and it has run down below the rim. */
function wetted<M extends T.MeshStandardMaterial>(m: M, soak: { value: number }) {
  m.onBeforeCompile = s => {
    s.uniforms.soak = soak
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLies; varying float vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLies = position; vIn = dot(normal.xy,position.xy) < 0. ? 1. : 0.;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float soak; varying vec3 vLies; varying float vIn;
      float soakToss(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      float soakNoise(vec2 p) { vec2 i = floor(p), f = p - i; f *= f*(3. - 2.*f); return mix(mix(soakToss(i),soakToss(i + vec2(1.,0.)),f.x),mix(soakToss(i + vec2(0.,1.)),soakToss(i + 1.),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float turn_ = atan(vLies.x,-vLies.y)*3., rag_ = soakNoise(vec2(turn_*4.,vLies.z*5.)) - .5, film_ = 1. - smoothstep(soak - .03,soak + .02,vLies.y + .10*rag_), silt_ = film_*(1. - smoothstep(.0,.13,abs(vLies.y - soak + .06)))*soakNoise(vec2(turn_*19.,vLies.z*23.));
      diffuseColor.rgb = mix(diffuseColor.rgb*mix(vec3(1.),vec3(.17,.145,.115),film_),vec3(.13,.085,.047),.75*silt_);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor,mix(.10,.5,silt_),film_);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - .8*silt_;')
      // From inside a pipe one sees the pipe, not the sky: the deeper in, the darker.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float hid_ = vIn*mix(.90,1.,smoothstep(.0,.6,${(pipeLong / 2).toFixed(2)} - abs(vLies.z)));
      reflectedLight.indirectSpecular *= 1. - .95*hid_; reflectedLight.indirectDiffuse *= 1. - .70*hid_; reflectedLight.directSpecular *= 1. - hid_; reflectedLight.directDiffuse *= 1. - .75*hid_;`)
  }
  m.customProgramCacheKey = () => 'wet pipe'
  return m
}
/** Two slings from the hook to the straps. Call it with where the hook is. */
export function slings() {
  const root = new T.Group(), legs = [-1, 1].map(() => { const m = new T.Mesh(new T.CylinderGeometry(.018, .018, 1, 6).translate(0, .5, 0), new T.MeshStandardMaterial({ color: orange, roughness: .8 })); m.castShadow = true; root.add(m); return m }), up = new T.Vector3(0, 1, 0), d = new T.Vector3(), a = new T.Vector3()
  const ring = new T.Mesh(new T.TorusGeometry(.085, .022, 8, 18), new T.MeshStandardMaterial({ color: 0x9aa4aa, roughness: .35, metalness: .8 }))
  root.add(ring)
  return { root, set(hook: T.Vector3, pipe: T.Object3D | undefined, loose = 1.15) {
    ring.position.copy(hook)
    legs.forEach((leg, i) => {
      const e = i ? held : -held
      if (pipe) pipe.localToWorld(a.set(0, pipeRound + .03, e)); else a.set(hook.x + (i ? .10 : -.10), hook.y - loose, hook.z + (i ? .05 : -.05))
      d.copy(a).sub(hook)
      const l = d.length() || 1
      leg.position.copy(hook); leg.scale.set(1, l, 1); leg.quaternion.setFromUnitVectors(up, d.divideScalar(l))
    })
  } }
}
