import * as T from 'three'

// What comes out of an upright stack: a thread of haze at idle, a puff of soot
// when the driver stands on it, a tongue of fire while the boost burns. Smoke
// darkens what is behind it and fire adds to it, so both share one draw with
// colours already multiplied by how thick they are.

export interface Outlet {
  /** Where it ends and which way it points, in the frame of the body. */
  at: T.Vector3Tuple, way: T.Vector3Tuple
  radius: number
}

/** Soot lives half a second. */
const life = .5, puffs = 9, rungs = 6

const vertex = /* glsl */`
  attribute vec4 breath;   // corner x and y, which puff (0..1) or -1 for fire, radius of the pipe
  attribute vec3 way;
  uniform vec4 stack;      // phase, soot, fire, speed
  varying vec4 gas;
  void main() {
    vec2 corner = breath.xy;
    float speed = stack.w, seed = fract(position.x * 7.31 + position.z * 3.17 + breath.z * 5.3);
    vec4 seen;
    if (breath.z < 0.) {
      // Fire: a ribbon that faces the lens and is blown aft.
      float along = corner.y, reach = (.16 + 3.4 * breath.w) * stack.z * (1. + .22 * sin(stack.x * 37. + seed * 19.));
      vec3 lean = normalize(way + vec3(0.,0.,.028 * speed));
      seen = modelViewMatrix * vec4(position + mix(way,lean,along) * reach * along,1.);
      vec3 side = normalize(cross(mat3(modelViewMatrix) * lean,seen.xyz));
      float wide = breath.w * (1.15 + .9 * along * (1. - along)) * (1. - .55 * along);
      seen.xyz += side * corner.x * wide * (1. + .18 * sin(stack.x * 53. + along * 7. + seed * 9.));
      gas = vec4(corner.x,along,-1.,seed);
    } else {
      float age = fract(stack.x + breath.z + seed * .21);
      float drift = min(speed * .42,15.) * .5 * age * age;
      vec3 at = position + way * (.05 + .85 * pow(age,.65)) + vec3(.10 * sin(seed * 40. + age * 5.) * age,.16 * age,drift);
      seen = modelViewMatrix * vec4(at,1.);
      float turn = seed * 6.28 + age * 2.2, size = breath.w * (1.1 + 5.2 * age);
      seen.xy += mat2(cos(turn),sin(turn),-sin(turn),cos(turn)) * corner * size;
      gas = vec4(corner,age,seed);
    }
    gl_Position = projectionMatrix * seen;
  }
`
const fragment = /* glsl */`
  uniform vec4 stack;
  varying vec4 gas;
  void main() {
    if (gas.z < 0.) {
      float t = gas.y, r = abs(gas.x), lick = .5 + .5 * sin(t * 17. - stack.x * 61. + gas.w * 23. + gas.x * 3.);
      float body = (1. - smoothstep(.25,1.,r)) * (1. - smoothstep(.35,1.,t + .22 * lick * t)) * smoothstep(0.,.05,t);
      vec3 tint = mix(vec3(.55,.95,2.6),vec3(3.6,1.35,.26),smoothstep(.05,.34,t));
      tint = mix(tint,vec3(1.8,.30,.05),smoothstep(.45,.95,t));
      gl_FragColor = vec4(tint * body * stack.z,0.);
    } else {
      float age = gas.z, r2 = dot(gas.xy,gas.xy);
      vec2 q = gas.xy * 2.1 + gas.w * 11.;
      float curl = .62 + .38 * sin(q.x * 2.3 + sin(q.y * 3.1 + age * 4.)) * sin(q.y * 2.7 - age * 3.);
      float thick = stack.y * smoothstep(0.,.07,age) * pow(1. - age,1.7) * exp(-3.2 * r2) * (1. - smoothstep(.72,1.,r2)) * curl * .34;
      gl_FragColor = vec4(mix(vec3(.020,.018,.016),vec3(.13,.125,.12),age) * thick,thick);
    }
  }
`

/** The stacks of one engine, for whoever draws better fire than these ribbons. */
export type Stacks = { readonly mesh: T.Mesh, readonly outlets: readonly Outlet[], /** Set above zero in every frame somebody else draws the fire. */ taken: number }
const allStacks = new WeakMap<T.Object3D, Stacks>()
export function stacksOf(root: T.Object3D) {
  const found: Stacks[] = []
  root.traverse(o => { const stacks = allStacks.get(o); if (stacks) found.push(stacks) })
  return found
}

/** Returns what drives it: soot and fire run from 0 to 1. */
export function stackBreath(parent: T.Object3D, outlets: readonly Outlet[]) {
  const position: number[] = [], breath: number[] = [], way: number[] = [], index: number[] = []
  const middle = new T.Vector3()
  for (const { at, way: to, radius } of outlets) {
    const strip = (puff: number, steps: number, low: number) => {
      const from = breath.length / 4
      for (let i = 0; i <= steps; i++) for (const x of [-1, 1]) {
        position.push(...at); way.push(...to); breath.push(x, low + (1 - low) * i / steps, puff, radius)
        if (i && x > 0) index.push(from + 2 * i - 2, from + 2 * i - 1, from + 2 * i, from + 2 * i - 1, from + 2 * i + 1, from + 2 * i)
      }
    }
    for (let i = 0; i < puffs; i++) strip(i / puffs, 1, -1)
    strip(-1, rungs, 0)
    middle.add(new T.Vector3(...at).divideScalar(outlets.length))
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('breath', new T.Float32BufferAttribute(breath, 4))
  geometry.setAttribute('way', new T.Float32BufferAttribute(way, 3))
  geometry.setIndex(index)
  geometry.boundingSphere = new T.Sphere(middle, 9)
  const stack = new T.Vector4()
  const material = new T.ShaderMaterial({ name: 'Stack smoke', transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, side: T.DoubleSide,
    forceSinglePass: true, uniforms: { stack: { value: stack } }, vertexShader: vertex, fragmentShader: fragment })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Stack smoke'
  mesh.visible = false
  parent.add(mesh)
  const stacks: Stacks = { mesh, outlets, taken: 0 }
  allStacks.set(mesh, stacks)
  return (dt: number, speed: number, soot: number, fire: number) => {
    // A cold grid: what drew the fire of the last race is gone.
    if (dt <= 0 && speed === 0) stacks.taken = 0
    if (stacks.taken) { stacks.taken--; fire = 0 }
    stack.set((stack.x + dt / life) % 1000, soot, fire, Math.max(0, speed))
    mesh.visible = soot > .02 || fire > .02
  }
}

/** How much soot a diesel throws: a puff at every new pull, next to nothing once it runs. */
export class Soot {
  level = 0
  private pull = 0
  private speed?: number

  reset() { this.level = this.pull = 0; this.speed = undefined }

  update(dt: number, speed: number, boost: boolean, idle: number) {
    if (!(dt > 0)) return this.level
    const gain = (speed - (this.speed ?? speed)) / dt, pull = Math.max(boost ? 1 : 0, idle, T.MathUtils.clamp(gain / 9, 0, .85))
    this.speed = speed
    this.level = Math.min(1, this.level + Math.max(0, pull - this.pull) * .9)
    // The driver's foot is followed at once on the way down and soon on the way up.
    this.pull += (pull - this.pull) * -Math.expm1(-dt * (pull > this.pull ? 14 : 5))
    const rest = .07 + .10 * pull
    this.level = rest + (this.level - rest) * Math.exp(-dt * 4.2)
    return this.level
  }
}
