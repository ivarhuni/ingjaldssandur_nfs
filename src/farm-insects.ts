import * as T from 'three'
import type { Frame } from './farm-kit'

// Moths and midges round a lamp in the yard on a still summer night.
const flight = /* glsl */`
  attribute vec4 way;
  uniform float clock, high;
  varying float bright;
  void main() {
    float t = clock * (.7 + way.w * .9) + way.z * 40.;
    // Each one circles the light, falls away and comes back.
    float r = .16 + .5 * way.x * (.55 + .45 * sin(t * .83 + way.y * 9.));
    vec3 p = vec3(cos(t * 2.3) * r, .30 * sin(t * 1.7 + way.y * 6.) * (.4 + r) - .10, sin(t * 2.3 + .8 * sin(t)) * r);
    p += .045 * vec3(sin(t * 17. + way.x * 5.), sin(t * 23. + way.y * 7.), cos(t * 19.));
    vec4 view = modelViewMatrix * vec4(p,1.);
    gl_Position = projectionMatrix * view;
    float size = mix(.010,.026,way.w * way.w) * projectionMatrix[1][1] * high * .5 / max(.1,-view.z);
    // The wings beat, and only one side of them is lit.
    bright = (.35 + .65 * abs(sin(t * 61.))) * min(1.,size * size / 1.7) * (1. - smoothstep(28.,46.,-view.z)) / (1. + 5. * dot(p,p));
    gl_PointSize = max(1.5,size);
  }
`
const wing = /* glsl */`
  uniform float glow;
  varying float bright;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    gl_FragColor = vec4(vec3(1.9,1.35,.72) * glow * bright * (1. - smoothstep(.4,1.,d)), 1.);
  }
`

/** Thirty of them round the light at the middle of the frame. */
export function insects(p: Frame, glow: number, count = 30) {
  const way = new Float32Array(4 * count)
  for (let i = 0; i < way.length; i++) { const s = Math.sin(i * 91.7 + 4.1) * 47453.5; way[i] = s - Math.floor(s) }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3 * count), 3))
  geometry.setAttribute('way', new T.BufferAttribute(way, 4))
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1.2)
  const high = new T.Uniform(900)
  const swarm = new T.Points(geometry, new T.ShaderMaterial({ name: 'Farms · insects', uniforms: { clock: p.kit.time, high, glow: { value: glow } },
    vertexShader: flight, fragmentShader: wing, transparent: true, depthWrite: false, blending: T.AdditiveBlending }))
  const size = new T.Vector2()
  swarm.onBeforeRender = canvas => { high.value = canvas.getDrawingBufferSize(size).y }
  swarm.name = 'Farms · insects'
  const lod = new T.LOD()
  lod.name = swarm.name
  lod.position.copy(p.origin)
  lod.addLevel(swarm, 0)
  lod.addLevel(new T.Object3D(), 48)
  p.kit.add(lod)
}
