import * as T from 'three'
import { NitroBurn } from './nitro-burn'

// One envelope per engine. A short pressure peak travels down the pipe on
// engagement. Residual fuel burns a warmer colour as the charge falls away.
export class ExhaustPulse {
  readonly flow = new T.Vector4() // pressure, transient, afterfire, motion
  phase = 0
  private held = false
  private age = 0
  private residual = 0

  update(dt: number, speed: number, on: boolean, motion: boolean) {
    if (dt <= 0) {
      // The one-pixel prewarm uses the same geometry as a real boost.
      // Follow it with a cold grid. Freeze ordinary zero-time redraws.
      if (speed === 0) {
        this.held = on
        this.phase = this.age = this.residual = 0
        this.flow.set(+on, 0, 0, +motion)
      }
      return
    }
    if (!on && !this.held && this.flow.x === 0) return
    if (this.held !== on) {
      this.age = 0
      this.residual = this.flow.x
      this.held = on
    }
    this.age += dt
    const t = this.age
    const pressure = on ? 1 - (1 - this.residual) * Math.exp(-21 * t) : this.residual * Math.exp(-14 * t)
    const impulse = (on ? 10 : 20) * t
    const swell = motion ? impulse * Math.exp(1 - impulse) : 0
    const tail = on ? 0 : this.residual * swell
    if (!on && pressure < .01 && tail < .024) {
      this.flow.set(0, 0, 0, +motion)
      return
    }
    this.flow.set(pressure, on ? (1 - this.residual) * swell : 0, tail, +motion)
    if (motion && (on || pressure > .01)) this.phase += dt * (15 + .15 * Math.min(80, Math.abs(speed)))
  }
}

// All outlets share one draw. The hot core, translucent outer gas and four
// swept filaments follow each pipe in chassis space. Only the lens flare is
// camera-facing. The angular coordinates also give a soft optical path length.
const vertex = /* glsl */ `
  attribute vec4 jet;
  uniform vec4 flow;
  uniform vec4 drive;
  varying vec4 gas;
  varying vec2 shape;
  void main() {
    float t = jet.z;
    float layer = jet.w;
    float seed = position.x * 6.7 + sign(position.x) * .72;
    float phase = drive.x * flow.w;
    float radius = drive.y;
    float p = flow.x;
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    shape = jet.xy;
    gas = vec4(t, layer, 1., seed);
    if (layer < 0.) {
      if (layer < -1.5) {
        // The bright disk sits within the inner wall of the pipe.
        mv.xyz += mat3(modelViewMatrix) * vec3(jet.xy * radius, .001);
      } else {
        mv.xy += jet.xy * radius * (3.8 + flow.y);
        mv.z += .023;
      }
    } else {
      float reachLimit = drive.z;
      float wave = phase - t * 8.0 + seed;
      float breath = flow.w * (.064 * sin(phase + seed) + .042 * sin(phase * 1.79 + seed * 3.));
      float reach = (.26 + .74 * p + .27 * flow.y + .09 * flow.z) * reachLimit;
      float radiusScale = (.55 + .45 * p + .21 * flow.y);
      float span = reach * (1. + breath);
      float swirl = sin(wave) + .41 * sin(wave * 2.17 + seed);
      vec2 drift = vec2(drive.w + .036 * sign(position.x), .028) * span * t * t;
      vec2 curl = vec2(swirl, cos(wave * .81 + 1.7)) * radius * t * (.17 + .23 * t) * flow.w;
      vec2 offset = drift + curl;
      float cell = .5 + .5 * cos(t * 22. - phase * .73 + seed);
      if (layer < 1.5) {
        bool core = layer > .5;
        float width = core ? .73 : 1.;
        width *= (1. + .76 * sin(3.13 * sqrt(t))) * sqrt(1. - t);
        width *= 1. - .26 * cell + flow.w * .12 * t * sin(wave + jet.x * 3. + jet.y * 5.);
        if (core) span *= .63;
        offset += jet.xy * width * radius * radiusScale;
        vec3 radial = mat3(modelViewMatrix) * vec3(jet.xy, 0.);
        gas.z = dot(normalize(mv.xyz), radial);
      } else {
        float a = 1.5708 * layer + seed * .63 + .51 * t + swirl * .34 * flow.w;
        vec2 branch = vec2(cos(a), sin(a));
        float crossSection = .48 * (1. - t) * jet.x;
        offset += branch * radius * radiusScale * (.63 + .47 * sin(t * 3.14) + .38 * t);
        offset += vec2(-branch.y, branch.x) * radius * crossSection;
        span *= .92 + .13 * sin(phase * .87 + 7.1 * layer + seed);
      }
      mv.xyz += mat3(modelViewMatrix) * vec3(offset, span * t);
    }
    gl_Position = projectionMatrix * mv;
  }
`

const fragment = /* glsl */ `
  uniform vec4 flow;
  uniform vec4 drive;
  varying vec4 gas;
  varying vec2 shape;
  void main() {
    float t = gas.x;
    float layer = gas.y;
    float age = drive.x * flow.w;
    float heat = flow.z;
    float alpha = flow.x + .22 * heat;
    vec3 tint;
    if (layer < 0.) {
      float r = length(shape);
      if (layer < -1.5) {
        tint = mix(vec3(.91,1.,1.), vec3(.16,.57,1.), smoothstep(.45,1.,r));
        alpha *= 1. - smoothstep(.86,1.,r);
      } else {
        tint = vec3(.10,.46,1.);
        alpha *= .63 * exp(-r * r * 4.8) * (1. - smoothstep(.68,1.,r));
      }
    } else {
      float wave = t * 23. - age * .73 + gas.w;
      float bright = .5 + .5 * cos(wave);
      if (layer < 1.5) {
        float edge = smoothstep(.02, .68, abs(gas.z));
        float strand = sin(t * 10. - age * 1.41 + shape.y * 8. + shape.x * 6.);
        float progress = t + t * (.088 * strand + .067 * sin(wave + shape.y * 6.));
        if (layer < .5) {
          tint = mix(vec3(.06,.50,1.), vec3(1.,.42,.08), smoothstep(.22,.72,t));
          alpha *= (.33 + .22 * bright) * edge * (1. - smoothstep(.14,1.,progress));
        } else {
          tint = mix(vec3(.81,.97,1.), vec3(.09,.73,1.), smoothstep(.08,.86,t));
          alpha *= (.39 + .31 * bright) * edge * (1. - smoothstep(.09,1.,progress));
        }
      } else {
        tint = mix(vec3(.30,.70,1.),vec3(1.,.50,.12),smoothstep(.10,.55,t));
        alpha *= (.34 + .17 * bright) * (1. - shape.x * shape.x) * (1. - smoothstep(.11,1.,t));
      }
    }
    // Additive, display-referred colours match the adjacent lens sprites.
    tint = mix(tint, vec3(1.,.47 - .28*t,.055), heat);
    gl_FragColor = vec4(tint, alpha);
  }
`

/** The pipes of one engine, for whoever draws better fire than these little cones. */
export type Pipes = {
  readonly mesh: T.Mesh, readonly outlets: readonly number[], readonly y: number, readonly z: number, readonly radius: number
  /** Pressure, surge as it lights, afterfire. */ readonly flow: T.Vector4
  /** Set above zero in every frame somebody else draws the fire. */ taken: number
}
const allPipes = new WeakMap<T.Object3D, Pipes>()
export function pipesOf(root: T.Object3D) {
  const found: Pipes[] = []
  root.traverse(o => { const pipes = allPipes.get(o); if (pipes) found.push(pipes) })
  return found
}

export function makeExhaust(parent: T.Group, outlets: readonly number[], y: number, z: number,
                             radius: number, length: number, emission: T.Vector4) {
  const positions: number[] = [], jets: number[] = [], indices: number[] = []
  for (const x of outlets) {
    for (let layer = -2; layer < 6; ++layer) {
      const tube = layer === 0 || layer === 1
      const sides = tube ? 8 : 2
      const steps = layer < 0 ? 1 : layer < 2 ? 10 : 7
      for (let i = 0; i <= steps; ++i) {
        for (let j = 0; j < sides; ++j) {
          const angle = j * Math.PI * 2 / sides
          const a = positions.length / 3
          positions.push(x, y, z)
          jets.push(tube ? Math.cos(angle) : 2 * j - 1, tube ? Math.sin(angle) : 2 * i / steps - 1,
            i / steps, layer)
          if (i === steps || (!tube && j === 1)) continue
          const b = j + 1 === sides ? a + 1 - sides : a + 1
          indices.push(a, b, b + sides, a, b + sides, a + sides)
        }
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('jet', new T.Float32BufferAttribute(jets, 4))
  geometry.setIndex(indices)
  // It grows to a car's length in the same three steps as the big fire of a High race.
  const longest = Math.max(1, 3.1 / length), burn = new NitroBurn()
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, y, z + .72 * length * longest), length * longest + 1)
  const pulse = new ExhaustPulse()
  const drive = new T.Vector4(0, radius, length, 0)
  const material = new T.ShaderMaterial({
    name: 'Boost combustion', transparent: true, depthWrite: false, toneMapped: false,
    blending: T.AdditiveBlending, side: T.DoubleSide, forceSinglePass: true,
    uniforms: { flow: { value: pulse.flow }, drive: { value: drive } },
    vertexShader: vertex, fragmentShader: fragment,
  })
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Boost exhaust'
  mesh.visible = false
  parent.add(mesh)
  const pipes: Pipes = { mesh, outlets, y, z, radius, flow: pulse.flow, taken: 0 }
  allPipes.set(mesh, pipes)
  return (dt: number, speed: number, steer: number, boost: boolean, motion = true) => {
    pulse.update(dt, speed, boost, motion)
    if (motion) burn.update(dt, boost)
    if (dt <= 0 && speed === 0) burn.reset()
    // A cold grid: what drew the fire of the last race is gone.
    if (dt <= 0 && speed === 0) pipes.taken = 0
    const burning = pulse.flow.x > .01 || pulse.flow.z > .024
    mesh.visible = burning && !pipes.taken
    if (pipes.taken) pipes.taken--
    // Use the actual nozzle envelope, including the brief warm flame on
    // lift. Never leave light on the road when the exhaust mesh is idle.
    const { x: pressure, y: surge, z: heat } = pulse.flow
    const flux = burning ? pressure + .16 * surge + .22 * heat : 0
    emission.z = flux * (1 - heat)
    emission.w = flux * heat
    if (!mesh.visible) return
    drive.x = pulse.phase
    const grown = motion ? Math.min(1, .30 + .70 * burn.heat + .35 * burn.strike ** 2 + .22 * burn.rise ** 2) : 0
    drive.y = radius * (1 + .85 * grown)
    drive.z = length * (.71 + .29 * Math.min(Math.abs(speed) / 53, 1)) * (1 + (longest - 1) * grown)
    drive.w = motion ? -.076 * steer : 0
  }
}
