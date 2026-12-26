import * as T from 'three'
import { aerialGLSL, aerialUniforms, skyBank } from './aerial-fog'
import { placeGLSL } from './air-shells'
import { activeGraphics } from './graphics'
import { transferGLSL } from './hdr'
import { lampLight } from './vehicle-light'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from './late-light'
import { surfaceTexture } from './surface-noise'
import type { VehicleModel } from './types'
import { lensCentre } from './vehicle-light'

// Fog that has come in over the pass, for Kristján's duel (chapter 6). The
// scene's own fog hides what is far away. This is the rest of it: a sky that
// closes in, daylight without a sun, banks that drift over the road, and the
// one lamp of the motorcycle, which stands in the fog as light before he is
// seen himself. The way from the lens through each beam is worked out from the
// lamp, so a handful of steps show a smooth cone.

/** What is left of the sun and its shadows in the fog, and how much more of the light comes from everywhere. */
const share = { key: .34, fill: 1.22 } as const

const vertexShader = /* glsl */`
  varying vec3 way;
  ${placeGLSL}
  void main() {
    way = wayAt(position.xy);
    gl_Position = vec4(position.xy,0.,1.);
  }
`
const fragmentShader = /* glsl */`
  varying vec3 way;
  uniform sampler2D noiseMap;
  uniform vec3 horizon;
  uniform vec4 lampAt[2]; // where it is, and how strong
  uniform vec3 lampTo[2], lampTone[2];
  uniform vec2 wind;
  uniform float seconds;
  ${transferGLSL}
  ${aerialGLSL}
  ${smokeGLSL}
  // The light of one lamp that the fog on this way sends to the lens. Its steps are even in angle round the lamp, which takes the square of the distance with it.
  float beam(vec3 d, float far, vec4 at, vec3 to) {
    vec3 off = at.xyz - cameraPosition;
    float mid = dot(off,d), h = sqrt(max(dot(off,off) - mid*mid,.16));
    float a = atan(-mid,h), b = atan(far - mid,h), sum = 0.;
    for (int i=0;i<7;i++) {
      float t = mid + h*tan(mix(a,b,(float(i) + .5)/7.));
      vec3 q = d*t - off;
      float z = dot(q,to);
      if (z <= .02) continue;
      float r = dot(q,q), side = r/(z*z) - 1.;
      sum += (exp(-side*24.) + .20*exp(-side*2.6))*exp(-.0075*(t + sqrt(r)))*smoothstep(0.,1.4,z);
    }
    return at.w*sum*(b - a)/(7.*h);
  }
  void main() {
    if (apart && (dot(gl_FragCoord.xy*2.,divide.xy) + divide.z)*divide.w < 0.) discard;
    float wall = apart ? texelFetch(distances,ivec2(gl_FragCoord.xy),0).r : 0.;
    if (wall < 1.) discard;
    float stretch = length(way);
    vec3 d = way/stretch;
    float far = min(wall*stretch,240.);
    bool display = linearToOutputTexel(vec4(.5)).r > .6;
    vec3 air = display ? toLight(aerialColour(horizon,d,1.)) : aerialColour(toLight(horizon),d,1.);
    // Banks that drift across the road, as high as a house.
    float thick = 0., ground = cameraPosition.y - 2.4;
    for (int i=0;i<4;i++) {
      float n = float(i), t = 13.*pow(1.95,n), len = min(t*.72,far - t*.68);
      if (len <= 0.) break;
      vec3 p = cameraPosition + d*(t*.68 + len*.5);
      vec2 q = p.xz - wind*seconds;
      float wide = textureLod(noiseMap,q/vec2(190.,140.),1.).r, small = textureLod(noiseMap,(q + p.y*2.)/vec2(47.,38.) + wide*.3,1.).r;
      thick += len*smoothstep(.40,.66,wide*.62 + small*.38)*(1. - smoothstep(3.,15.,p.y - ground))*smoothstep(4.,16.,t);
    }
    float bank = 1. - exp(-thick*.0062);
    vec3 light = air*1.05*bank;
    float cover = bank;
    for (int i=0;i<2;i++) {
      if (lampAt[i].w <= 0.) continue;
      float lit = 1. - exp(-beam(d,far,lampAt[i],lampTo[i]));
      light = light*(1. - lit) + lampTone[i]*lit;
      cover = 1. - (1. - cover)*(1. - lit);
    }
    if (cover < .003) discard;
    LAY_SMOKE(light/cover,cover)
  }
`

/** The lamps of a scene in fog, or as they were. The valley is kept for the next race, and so are its lamps. */
export function dimForFog(scene: T.Scene, on: boolean) {
  for (const lamp of scene.children) {
    const much = lamp instanceof T.DirectionalLight ? share.key : lamp instanceof T.HemisphereLight ? share.fill : 0
    if (!much || !!lamp.userData.inFog === on) continue
    ;(lamp as T.Light).intensity *= on ? much : 1 / much
    lamp.userData.inFog = on
  }
  skyBank.value = on ? 1 : 0
}

/** The fog that his lamp lights around itself: a round light, wide enough to be seen past whoever stands behind him. It is gone
 * before it reaches the road, which would cut it off in a straight line, and before the lens is inside it. */
function halo(rider: VehicleModel) {
  const size = 64, data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size + .5) / size * 2 - 1, y = (Math.floor(i / size) + .5) / size * 2 - 1, r = Math.hypot(x, y)
    data.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 2 * (.45 + .55 * Math.exp(-r * r * 9)) * T.MathUtils.smoothstep(y, -.42, .02)], i * 4)
  }
  const map = new T.DataTexture(data, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const material = new T.SpriteMaterial({ map, color: lampLight.bike, transparent: true, opacity: .8, depthWrite: false, fog: false, blending: T.AdditiveBlending })
  const sprite = new T.Sprite(material), [, y, z] = rider.lamps.front
  sprite.name = 'Þokuljós'
  sprite.scale.set(9.5, 7.6, 1)
  sprite.position.set(0, y + .7, z - 2.2)
  // After the streams on the hills, which would lie across it as dark threads.
  sprite.renderOrder = 2
  sprite.onBeforeRender = (_renderer, _scene, camera) => {
    material.opacity = .8 * T.MathUtils.smoothstep(lens.setFromMatrixPosition(camera.matrixWorld).distanceTo(place.setFromMatrixPosition(sprite.matrixWorld)), 4, 15)
  }
  // On the whole machine, for its frame is not drawn from far away.
  rider.root.add(sprite)
}

/** What is left of a white lamp in the pack: the glass is grey, and what shines from it, on the eye and on the road, goes with the square. */
export const hushed = .2
const whiteGlass = /^(Projectors|Headlights)$/, whiteGlow = 'Headlight glow'

/** One lamp is followed through the fog. The others in the race burn so low that nobody takes theirs for it, close by, far off and on the
 * road. The red ones stay: they say where somebody brakes. The cars are kept for the next race, so the function that comes back undoes it. */
export function hushLamps(others: readonly VehicleModel[]) {
  const undo: (() => void)[] = [], done = new Set<T.Material>()
  for (const { root, lamps } of others) {
    const was = lamps.white
    lamps.white = hushed
    undo.push(() => { lamps.white = was })
    root.traverse(node => {
      if (!(node instanceof T.Mesh || node instanceof T.Sprite)) return
      for (const one of [node.material].flat() as (T.MeshBasicMaterial | T.SpriteMaterial)[]) {
        if (done.has(one)) continue
        done.add(one)
        const { color, opacity } = one, far = one.userData.white as { value: number } | undefined
        if (node.name === whiteGlow || one.name === whiteGlow) {
          one.opacity = opacity * hushed ** 2
          undo.push(() => { one.opacity = opacity })
        } else if (whiteGlass.test(one.name)) {
          const lit = color.clone()
          color.multiplyScalar(hushed)
          undo.push(() => { color.copy(lit) })
        } else if (far) {
          far.value = hushed
          undo.push(() => { far.value = 1 })
        }
      }
    })
  }
  return () => { for (const put of undo.splice(0)) put() }
}

const ahead = new T.Vector3(), place = new T.Vector3(), lens = new T.Vector3()
/** What a beam keeps when the lens stands in it, so that a lamp coming up from behind lights the fog and does not bleach the road ahead. */
const behind = .22

/** own is the car this lens follows, rider the one with the single lamp. */
export function ridgeFog(own: VehicleModel | undefined, rider: VehicleModel | undefined, horizon: { value: T.Color } | undefined, ownPower: number) {
  if (rider) halo(rider)
  if (!horizon || activeGraphics().shader !== 'high') return
  const noise = surfaceTexture(), cars = [rider, own], power = [3.4, ownPower * .5]
  const uniforms = {
    ...lateUniforms, ...aerialUniforms, pane: { value: new T.Vector4() }, noiseMap: { value: noise }, horizon,
    lampAt: { value: [new T.Vector4(), new T.Vector4()] }, lampTo: { value: [new T.Vector3(), new T.Vector3()] },
    lampTone: { value: cars.map(car => new T.Color(lampLight[car?.lamps.kind ?? 'led'])) },
    wind: { value: new T.Vector2(2.3, 1.1) }, seconds: { value: 0 },
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const root = new T.Mesh(geometry, new T.ShaderMaterial({ name: 'Fog of the pass', vertexShader, fragmentShader, uniforms, ...laidSmoke, depthTest: false }))
  root.name = 'Heiðarþoka'
  root.frustumCulled = false
  drawLate(root, 'smoke', 'fog')
  // The cars stand where this picture shows them by the time it is drawn.
  root.onBeforeRender = (_renderer, _scene, camera) => cars.forEach((car, i) => {
    const at = uniforms.lampAt.value[i]
    at.w = 0
    if (!car) return
    lensCentre(place, car, car.lamps.front)
    ahead.set(0, -.045, -1).applyQuaternion(car.lamps.frame.quaternion).applyQuaternion(car.root.quaternion).normalize()
    const before = lens.setFromMatrixPosition(camera.matrixWorld).sub(place).dot(ahead)
    at.set(place.x, place.y, place.z, power[i] * T.MathUtils.lerp(1, behind, T.MathUtils.smoothstep(before, -5, 1)))
    uniforms.lampTo.value[i].copy(ahead)
  })
  geometry.addEventListener('dispose', () => noise.dispose())
  return {
    root,
    update(dt: number) { uniforms.seconds.value += dt },
    reset() { uniforms.seconds.value = 0 },
  }
}
