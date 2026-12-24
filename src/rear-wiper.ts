import { fastNormals } from './fast-normals'
import * as T from 'three'
import { type BodyMesh, type P, mix } from './body-mesh'
import type { Car } from './types'

type Screen = (end: number, x: number, rise: number, out?: number) => P
const leadIn = .84, halfStroke = .52, travel = 2 * halfStroke + .06, period = 3.45

// The glass and the arm share one motor clock per car. A separate program is
// only needed for the rain finish of cars with a swept rear window.
const install = new WeakMap<T.Material, (shader: T.WebGLProgramParametersWithUniforms) => string>()
export const rearSweep = (mat: T.Material) => install.get(mat)
const fans = new WeakMap<T.Material, { spindle: T.Vector4, blade: T.Vector4, arc: number }>()
/** What the arm has swept of this glass, for the dirt it keeps off (src/grime.ts). */
export const rearFan = (mat: T.Material) => fans.get(mat)

const clearing = /* glsl */`
  vec3 delta = rainPosition - spindle.xyz;
  vec2 p = vec2(-delta.x, dot(delta.yz, blade.xy));
  // Limit the fan to its own side of the car. Side panes are beyond the
  // outer radius and the windscreen lies farther forward than one blade.
  float radius = length(p);
  if (wipeTime >= 0. && p.y > 0. && delta.z > -spindle.w && radius < spindle.w && radius > blade.z) {
    // Subtract the angular offset between the arm and its parallel rubber lip.
    float r = sqrt(max(0., radius*radius - blade.w*blade.w));
    float angle = atan(p.y*r - p.x*blade.w, p.x*r + p.y*blade.w);
    float across = clamp(angle/sweepArc, 0., 1.);
    float first = acos(1. - 2.*across)*${halfStroke / Math.PI};
    float last = ${travel} - first;
    float elapsed = wipeTime - (wipeTime >= last ? last : wipeTime >= first ? first : last - ${period});
    float fan = smoothstep(0.,.014,angle) * (1. - smoothstep(sweepArc-.014,sweepArc,angle));
    float ends = smoothstep(blade.z,blade.z+.006,radius) * (1. - smoothstep(spindle.w-.005,spindle.w,radius));
    wet *= 1. - .965 * fan * ends * (1. - smoothstep(.06,2.2,elapsed));
  }
`

export function makeRearWiper(shell: T.Group, g: BodyMesh, glass: T.Material, black: T.Material,
  screen: Screen, id: Car['id'] = 'cx30') {
  const estate = id === 'volvo'
  // The estate spindle is on the painted tailgate just below the gasket.
  const base = estate ? .078 : .153
  const origin = screen(1, 0, base, .015), high = screen(1, 0, .833, .015)
  const dy = high[1] - origin[1], dz = high[2] - origin[2]
  const reach = Math.hypot(dy, dz), y = dy / reach, z = dz / reach
  const lift = estate ? .053 : .027, arc = estate ? 2.26 : 2.56
  const tip = Math.min(reach * .987, .5), heel = tip * (estate ? .326 : .24)
  const middle = (heel + tip) / 2
  const time = { value: -leadIn }
  const spindle = new T.Vector4(...origin, Math.hypot(tip, lift)), blade = new T.Vector4(y, z, Math.hypot(heel, lift), lift)
  fans.set(glass, { spindle, blade, arc })
  install.set(glass, shader => {
    shader.uniforms.spindle = { value: spindle }
    shader.uniforms.blade = { value: blade }
    shader.uniforms.sweepArc = { value: arc }
    shader.uniforms.wipeTime = time
    shader.fragmentShader = 'uniform vec4 spindle, blade; uniform float sweepArc, wipeTime;\n' +
      shader.fragmentShader
    return clearing
  })

  const edge = estate ? .833 : .742
  for (let i = 0; i < 9; i++) {
    g.grid(black, 20, 1, (u, v) => screen(1, (2 * u - 1) * edge, .212 + i * .076 + v * .0027, .017))
  }
  for (const side of [-1, 1]) {
    g.grid(black, 1, 12, (u, v) => screen(1, side * (edge - .002 + u * .006), .203 + .628 * v, .017))
  }
  g.oval(black, screen(1, 0, base, .023), .029, .025, .023)

  // Closed octagonal sections from the rubber lip up to the joint and cover.
  // Width and lift are measured in the tangent plane, depth normal to the glass.
  const sections: [number, number, number, number, number][] = [], indices: number[] = []
  function section(radius: number, offset: number, width: number, bottom: number, top: number, start = false) {
    const n = sections.length * 8
    sections.push([radius, offset, width, bottom, top])
    if (start) {
      for (let i = 1; i < 7; i++) indices.push(n, n + i, n + i + 1)
    } else {
      for (let i = 0; i < 8; i++) {
        const a = n + i, b = n + (i + 1) % 8
        indices.push(a - 8, a, b, b, b - 8, a - 8)
      }
    }
  }
  function endCap() {
    const n = (sections.length - 1) * 8
    for (let i = 1; i < 7; i++) indices.push(n, n + i + 1, n + i)
  }
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, crown = 4 * t * (1 - t)
    section(mix(heel, tip, t), lift, .011 + .007 * crown, .0016, .009 + .012 * crown, !i)
  }
  endCap()
  const armWidth = estate ? .018 : .033
  section(-.017, 0, .014, .017, .032, true)
  section(0, 0, .042, .014, .041)
  section(.054, lift * .3, armWidth, .02, .043)
  section(.07, lift * .4, armWidth * .74, .022, .038)
  section(middle * .64, lift * .88, armWidth * .76, .024, .04)
  section(middle - .027, lift, armWidth * .68, .021, .035)
  section(middle - .023, lift, .027, .013, .036)
  section(middle + .022, lift, .025, .012, .033)
  section(middle + .026, lift, .017, .016, .027)

  endCap()

  // Fit each blade station to the curved glass once at build time. Reuse
  // those poses in motion, avoiding projections and normal rebuilds per tick.
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(sections.length * 8 * 3), 3).setUsage(T.DynamicDrawUsage)
  const normal = new T.BufferAttribute(new Float32Array(position.array.length), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setIndex(indices)
  const steps = 32, rise = (.833 - base) / reach
  const poses = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = arc * i / steps, c = Math.cos(angle), s = Math.sin(angle)
    sections.forEach(([radius, offset, width, bottom, top], j) => {
      const x = -radius * c + offset * s, up = radius * s + offset * c
      // Invert the projected height with two corrections for the crown.
      let v = base + up * rise
      const point = () => screen(1, x / screen(1, 1, v)[0], v, .015)
      let q = point()
      for (let k = 0; k < 2; k++) {
        v += (up - (q[1] - origin[1]) * y - (q[2] - origin[2]) * z) * rise
        q = point()
      }
      for (let k = 0; k < 8; k++) {
        const t = (k + .5) * Math.PI * .25
        const side = width * Math.cos(t) * .54, h = mix(bottom, top, .5 + .54 * Math.sin(t))
        position.setXYZ(j * 8 + k, x + s * side, q[1] + y * c * side - z * h, q[2] + z * c * side + y * h)
      }
    })
    fastNormals(geometry)
    return { xyz: position.array.slice(), normals: normal.array.slice() }
  })
  position.array.set(poses[0].xyz)
  normal.array.set(poses[0].normals)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(...origin), tip + .07)
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({
    color: '#20262d', roughness: .44, metalness: .26, side: T.DoubleSide, userData: { castShadow: false },
  }))
  mesh.name = mesh.material.name = 'Rear wiper'
  shell.add(mesh)

  let last = 0
  return (dt: number, motion: boolean) => {
    if (!motion) time.value = -leadIn
    else if (dt <= 0 || !('rainDrops' in glass)) return
    else time.value = (time.value + dt) % period
    const stroke = Math.max(0, Math.min(time.value, travel - time.value, halfStroke))
    if (stroke === last) return
    last = stroke
    const u = .5 * (1 - Math.cos(Math.PI * stroke / halfStroke)) * steps
    const index = Math.min(steps - 1, Math.floor(u))
    const from = poses[index], to = poses[index + 1]
    for (let i = 0; i < from.xyz.length; i++) {
      position.array[i] = mix(from.xyz[i], to.xyz[i], u - index)
      normal.array[i] = mix(from.normals[i], to.normals[i], u - index)
    }
    position.needsUpdate = normal.needsUpdate = true
  }
}
