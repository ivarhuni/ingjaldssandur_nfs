import * as T from 'three'

const count = 64
// A pale warm white: clear of the boost cyan and the prize gold.
export const streakColour = new T.Color(1, .95, .89)

// Each instance: angle, start radius, cycle offset and rate. A fixed
// seeded table keeps the pattern identical between runs and retries.
function table() {
  let seed = 624
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) | 0, (seed >>> 0) / 4294967296)
  const data = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    // Spread evenly round the frame, leaving out a downward wedge where the
    // player's own car and the near road sit.
    const u = (i + .5 * random()) / count
    data[i * 4] = Math.PI * (-.29 + 1.58 * u)
    data[i * 4 + 1] = random()
    data[i * 4 + 2] = random()
    data[i * 4 + 3] = .8 + .6 * random()
  }
  return data
}

const vertex = /* glsl */ `
  uniform float phase;
  uniform float level;
  uniform float aspect;
  // A split region's design frame inside the drawn box: scale xy, offset zw.
  uniform vec4 frame;
  attribute vec4 streak;
  varying vec2 local;
  varying float fade;
  void main() {
    // Radial from the vanishing point, in clip space so the lens moves them.
    vec2 pixel = vec2(cos(streak.x), sin(streak.x));
    vec2 ndc = vec2(pixel.x / aspect, pixel.y);
    // The Chebyshev radius keeps every vertex outside the central third.
    ndc /= max(abs(ndc.x), abs(ndc.y));
    float cycle = fract(streak.z + phase * streak.w);
    float near = .42 + .2 * streak.y + .9 * cycle;
    float far = near + (.05 + .2 * level) * (.6 + .8 * cycle);
    vec2 across = normalize(vec2(-pixel.y / aspect, pixel.x)) * (.0024 + .0036 * level);
    local = position.xy;
    fade = level * sin(3.14159 * cycle);
    gl_Position = vec4((ndc * mix(near, far, position.y * .5 + .5) + across * position.x) * frame.xy + frame.zw, 0., 1.);
  }
`

const fragment = /* glsl */ `
  uniform vec3 colour;
  varying vec2 local;
  varying float fade;
  void main() {
    float along = local.y * .5 + .5;
    float a = fade * (1. - local.x * local.x) * along * (1. - smoothstep(.82, 1., along));
    gl_FragColor = vec4(colour * a * .85, 1.);
  }
`

// Camera-attached speed streaks: one additive draw of at most 64 quads,
// built in clip space so they never sit over the road ahead or a rival.
// Level 0 draws nothing at all.
export class SpeedStreaks {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>
  private readonly uniforms = {
    phase: { value: 0 }, level: { value: 0 }, aspect: { value: 1 }, colour: { value: streakColour },
    frame: { value: new T.Vector4(1, 1, 0, 0) },
  }
  private lens?: T.Camera
  private shown = 0
  // One running phase per split-screen lens, each at its own driver's level.
  private readonly phases = [0, 0]

  constructor() {
    const geometry = new T.InstancedBufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3))
    // Local x runs across the streak and y outward, a mirrored basis on
    // screen: this order keeps both triangles counter-clockwise, front-facing.
    geometry.setIndex([0, 2, 1, 1, 2, 3])
    geometry.setAttribute('streak', new T.InstancedBufferAttribute(table(), 4))
    geometry.instanceCount = 0
    const material = new T.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment,
      transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
    })
    material.forceSinglePass = true
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Speed streaks'
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 10
    // Reflection, shutter and cube passes use other cameras. Only the lens
    // the streaks were placed for sees them.
    this.mesh.onBeforeRender = (_renderer, _scene, camera) => {
      this.uniforms.level.value = camera === this.lens ? this.shown : 0
    }
  }

  /** Instances drawn this frame. */
  get drawn() { return this.mesh.visible ? this.mesh.geometry.instanceCount : 0 }

  /**
   * `level` 0..1 from speed and boost. `warm` draws one invisible quad so
   * the program links behind the loading screen. `seat` picks the lens's phase.
   */
  update(cam: T.PerspectiveCamera, level: number, dt: number, motion: boolean, warm = false, seat: 0 | 1 = 0,
    frame?: readonly [number, number, number, number]) {
    const shown = motion && level > 0 ? Math.min(1, level) : 0
    this.lens = cam
    this.shown = shown
    // Integrate the level-scaled rate: scaling the whole elapsed time by the
    // current level would jump every streak whenever boost or speed changes.
    if (dt > 0) this.phases[seat] = (this.phases[seat] + dt * (.9 + 1.6 * shown)) % 600
    this.uniforms.phase.value = this.phases[seat]
    this.uniforms.aspect.value = cam.aspect
    if (frame) this.uniforms.frame.value.fromArray(frame)
    else this.uniforms.frame.value.set(1, 1, 0, 0)
    const geometry = this.mesh.geometry
    geometry.instanceCount = warm ? 1 : Math.ceil(count * shown)
    this.mesh.visible = warm || shown > 0
    if (warm) this.shown = 0
  }

  hide() {
    this.mesh.visible = false
    this.mesh.geometry.instanceCount = 0
  }

  reset() {
    this.hide()
    this.phases.fill(0)
    this.uniforms.phase.value = 0
  }
}
