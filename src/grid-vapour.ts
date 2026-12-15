import * as T from 'three'
import type { SceneState } from './replay'
import type { SkyLight } from './sky'
import type { Vehicle } from './types'

const slots = 4, pairs = 16, interval = 1 / 15
const lifetime = pairs * interval

const vertexShader = /* glsl */ `
  uniform float seconds;
  uniform vec4 visibleCars, pressure, stopLamp;
  uniform vec3 light;
  uniform float breeze;
  attribute vec4 birth;
  attribute vec4 jet;
  varying vec4 colour;
  varying vec2 uvPuff;
  varying vec2 roll;

  void main() {
    int car = gl_InstanceID / ${pairs * 2};
    float age = seconds - birth.w;
    float f = age / ${lifetime};
    float opacity = visibleCars[car] * pressure[car];
    gl_Position = vec4(2.,2.,2.,1.);
    if (opacity <= 0. || f < 0. || f >= 1.) return;
    float rev = jet.w;
    float seed = float(gl_InstanceID) * 2.39996 + 1.83 * birth.w;
    float swirl = sin(seed + age * (6.4 + 3. * rev));
    float pulse = .5 + .5 * sin(seed * .72 + birth.w * 14.);
    // Concentrate the first few samples at the lip, especially under
    // throttle. They bridge the fast jet to its slower, expanding wake.
    float jetAge = age * mix(.63 - .36 * rev, 1., f);
    float travel = (.46 + .91 * rev + .15 * pulse) * (1. - exp(-3.7 * jetAge));
    vec3 p = birth.xyz + jet.xyz * travel;
    // The same gust phase and valley wind as the runway windsock. The
    // exhaust first follows the pipe, then bends and lifts as it cools.
    float gust = sin(dot(birth.xz, vec2(.52,.22)) + 3.45 * seconds);
    p.xz -= vec2(.92,.39) * f * f * (.47 + .15 * gust) * breeze;
    p.xz += vec2(jet.z,-jet.x) * f * (.11 * swirl + .07 * cos(seed));
    p.y += f * (.16 + .34 * f + .095 * cos(seed + 7.1 * age));
    vec4 view = viewMatrix * vec4(p,1.);
    if (view.z > -.55) return;
    float size = (.067 + f * .51 + .10 * sqrt(f)) * (.87 + .26 * pulse + .16 * rev);
    float spin = seed + (.34 * swirl + age * (1.35 + .5 * rev)) * sign(sin(seed));
    vec2 q = position.xy;
    uvPuff = q;
    roll = vec2(seed, f);
    view.xy += mat2(cos(spin),sin(spin),-sin(spin),cos(spin)) * (q * vec2(size, .86 * size));
    float glow = (.063 + .43 * stopLamp[car]) * (1. - smoothstep(.04,.84,travel));
    vec3 tint = mix(light, vec3(1.,.19,.105),glow);
    opacity *= (.111 + .071 * rev) * (.78 + .38 * pulse);
    opacity *= smoothstep(.002,.047,f) * (1. - smoothstep(.23,1.,f));
    opacity *= smoothstep(.55,1.55,-view.z);
    colour = vec4(tint,opacity);
    gl_Position = projectionMatrix * view;
  }
`

const fragmentShader = /* glsl */ `
  varying vec4 colour;
  varying vec2 uvPuff;
  varying vec2 roll;
  void main() {
    // Fold a fine strand back into a larger rotating eddy. The transparent
    // outer rim reaches zero before the corners of the billboard.
    vec2 q = uvPuff;
    float r2 = dot(q,q);
    float turn = roll.x + 4.1 * roll.y - 3.2 * r2;
    vec2 curl = sin(vec2(4.7,-4.2) * q.yx + turn);
    vec2 fold = q + .128 * curl;
    float lace = sin(11. * fold.x + 2. * sin(9. * fold.y + turn) - 7. * roll.y);
    float density = .75 + .17 * curl.x + .12 * lace;
    float edge = r2 + .18 * dot(q,curl) + .038 * lace;
    float alpha = colour.a * density * (1. - smoothstep(.02,.87,edge));
    gl_FragColor = vec4(colour.rgb,alpha);
    #include <colorspace_fragment>
  }
`

// The boost mesh repeats one untransformed lip centre per vertex. Read it
// once so the four-tip Lancer and turbo kits use the same outlets as the jets.
function outlets(car: Vehicle) {
  const tips: T.Vector3[] = []
  const mesh = car.lamps.frame.getObjectByName('Boost exhaust')
  if (mesh instanceof T.Mesh) {
    const p = mesh.geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      if (i === 0 || p.getX(i) !== p.getX(i - 1)) tips.push(new T.Vector3().fromBufferAttribute(p, i))
    }
  }
  if (tips.length === 2 || tips.length === 4) return tips
  const [x,y,z] = car.lamps.exhaust
  return [new T.Vector3(-x,y,z), new T.Vector3(x,y,z)]
}

export function gridVapour(light: SkyLight) {
  const visibleCars = new T.Vector4(), pressure = new T.Vector4(), stopLamp = new T.Vector4()
  const seconds = { value: 0 }
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0],3))
  geometry.setIndex([0,1,2, 1,3,2])
  const data = new Float32Array(slots * pairs * 2 * 8)
  const ring = new T.InstancedInterleavedBuffer(data, 8).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('birth', new T.InterleavedBufferAttribute(ring,4,0))
  geometry.setAttribute('jet', new T.InterleavedBufferAttribute(ring,4,4))
  const tint = light === 'sunset' ? 0xffe6cf : light === 'aurora' ? 0xc4d8ee : 0xe2edf6
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, vertexShader, fragmentShader,
    uniforms:{ seconds, visibleCars:{value:visibleCars}, pressure:{value:pressure}, stopLamp:{value:stopLamp},
      light:{value:new T.Color(tint)}, breeze:{value:light === 'rain' ? 1.55 : 1} },
  })
  const root = new T.Mesh(geometry, material)
  root.name = 'Cold exhaust'
  root.frustumCulled = root.visible = false
  root.renderOrder = 1
  geometry.instanceCount = 0
  const sources: T.Vector3[][] = []
  const position = new T.Vector3(), direction = new T.Vector3()
  let cars: readonly Vehicle[] = []
  let last = -pairs
  // Photo can hide a nearby rival after the simulation has already paused.
  root.onBeforeRender = () => {
    for (let i = 0; i < slots; i++) visibleCars.setComponent(i, cars[i]?.root.visible ? 1 : 0)
  }
  function reset() {
    seconds.value = 0
    last = -pairs
    sources.length = 0
    root.visible = false
    geometry.instanceCount = 0
  }
  function update(dt: number, race: SceneState, vehicles: readonly Vehicle[], motion: boolean) {
    if (!motion || race.time >= 2 || race.player.speed >= 9) {
      if (root.visible) reset()
      return
    }
    const count = Math.min(vehicles.length, race.racers.length, slots)
    const now = seconds.value += Math.min(.1, Math.max(0, dt))
    const tick = Math.floor(now / interval + 1e-7)
    const fade = 1 - T.MathUtils.smoothstep(race.time, .55, 2)
    cars = vehicles
    geometry.instanceCount = count * pairs * 2
    root.visible = count > 0
    for (let i = 0; i < count; i++) {
      const car = vehicles[i], driver = race.racers[i]
      pressure.setComponent(i, fade * (1 - T.MathUtils.smoothstep(driver.speed, .65, 9)))
      stopLamp.setComponent(i, car.lamps.emission.x)
      if (tick === last) continue
      const pipes = sources[i] ??= outlets(car)
      const frame = car.lamps.frame
      frame.updateWorldMatrix(true, false)
      direction.set(0,0,1).transformDirection(frame.matrixWorld)
      const rev = i === 0 ? T.MathUtils.clamp(((race.rpm ?? 900) - 900) / 5450, 0, 1)
        : .11 + .09 * Math.sin(4.1 * now + 2.3 * i) + .28 * T.MathUtils.smoothstep(now,1.7,2.86)
      for (let k = last + 1; k <= tick; k++) {
        const slot = (k + pairs) % pairs
        for (let side = 0; side < 2; side++) {
          const tip = pipes.length === 4 ? side * 2 + (slot & 1) : side
          position.copy(pipes[tip]).applyMatrix4(frame.matrixWorld)
          const n = ((i * pairs + slot) * 2 + side) * 8
          position.toArray(data,n)
          data[n + 3] = k * interval
          direction.toArray(data,n + 4)
          data[n + 7] = rev
        }
      }
    }
    if (tick !== last) ring.needsUpdate = true
    last = tick
  }
  return { root, reset, update }
}
