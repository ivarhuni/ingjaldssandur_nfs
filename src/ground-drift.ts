import * as T from 'three'
import { aerialUniforms } from './aerial-fog'
import { activeGraphics } from './graphics'
import { onGravel } from './road-kind'
import { surfaceTexture } from './surface-noise'
import type { SkyLight } from './sky'
import type { Track } from './types'

// Skafrenningur: snow the wind drives along the ground, ankle high, in long
// ribbons that snake across the road. Three thin sheets follow the road one
// above the other, so the ribbons have some height when one looks along them.

const step = 3.2, across = 7, sheets = [.05, .16, .34]
/** Where the prevailing wind goes: the same as for the clouds' shadows, the grass and the spindrift. */
const wind = new T.Vector2(-.921, -.389)

const vertexShader = /* glsl */`
  attribute vec3 lay; // side -1..1, sheet 0..1, how open this stretch lies to the wind
  uniform float seconds;
  varying vec2 where;
  varying vec3 strew;
  varying vec3 ray;
  #include <fog_pars_vertex>
  void main() {
    where = position.xz;
    vec4 mvPosition = viewMatrix*vec4(position,1.);
    float far = -mvPosition.z;
    strew = vec3(lay.y,(1. - smoothstep(.62,1.,abs(lay.x)))*lay.z,smoothstep(2.5,9.,far)*(1. - smoothstep(95.,150.,far)));
    ray = position - cameraPosition;
    gl_Position = projectionMatrix*mvPosition;
    if (strew.z <= 0.) gl_Position = vec4(2.,2.,2.,1.);
    #include <fog_vertex>
  }
`
const fragmentShader = /* glsl */`
  uniform sampler2D noiseMap;
  uniform float seconds, most;
  uniform vec3 loose, sunlit, towards;
  varying vec2 where;
  varying vec3 strew;
  varying vec3 ray;
  #include <fog_pars_fragment>
  void main() {
    // Along the wind and across it.
    vec2 p = vec2(dot(where,vec2(${wind.x.toFixed(3)},${wind.y.toFixed(3)})),dot(where,vec2(${(-wind.y).toFixed(3)},${wind.x.toFixed(3)})));
    float pace = 7.5 + 2.5*strew.x;
    // The ribbons bend slowly, and the snow runs along the bends.
    vec4 slow = textureLod(noiseMap,vec2(p.x - seconds*2.1,p.y)/vec2(61.,34.),2.);
    p.y += (slow.r - .5)*9. + 1.1*sin(p.x*.19 - seconds*1.6 + slow.g*7.);
    vec2 run = vec2(p.x - seconds*pace,p.y);
    float body = texture2D(noiseMap,run/vec2(74.,9.5) + strew.x*.13).r, thread = texture2D(noiseMap,run/vec2(41.,4.6) + .37).r;
    float gust = smoothstep(.38,.66,textureLod(noiseMap,vec2(p.x - seconds*pace*.72,p.y*.6)/vec2(143.,71.) + .6,1.).r + .10*sin(seconds*.43));
    float ribbon = smoothstep(.47 + .07*strew.x,.66,body*.55 + thread*.45)*gust;
    float haze = gust*gust*.12*(1. - strew.x);
    float cover = min(most,(ribbon*(.82 - .42*strew.x) + haze)*strew.y*strew.z);
    if (cover < .004) discard;
    float against = max(0.,dot(normalize(ray),towards));
    vec3 light = loose*(.80 + .40*thread) + sunlit*(.10 + .60*against*against*against)*(.2 + 1.2*thread);
    gl_FragColor = vec4(light,cover);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

const paints: Record<Exclude<SkyLight, 'rain'>, { loose: number, sunlit: number, most: number }> = {
  day: { loose: 0xdfeaf6, sunlit: 0xfff4de, most: .80 }, sunset: { loose: 0xb9a6bd, sunlit: 0xff9d62, most: .72 }, aurora: { loose: 0x5f8fa6, sunlit: 0xa9d8e6, most: .62 },
}

/** How much a stretch lies open to the wind, 0 to 1: fixed in the valley, so a lap finds the same drifts. */
const openness = (x: number, z: number) => T.MathUtils.smoothstep(Math.sin(x * .021 + z * .009) + .6 * Math.sin(z * .037 - x * .013), -.7, .8)

function groundDrift(track: Track, light: Exclude<SkyLight, 'rain'>) {
  const rows = Math.max(2, Math.round(track.length / step) + 1), n = rows * across * sheets.length
  const position = new Float32Array(n * 3), lay = new Float32Array(n * 3), index = new Uint32Array((rows - 1) * (across - 1) * sheets.length * 6)
  const frame = track.at(0), p = new T.Vector3()
  let v = 0, t = 0
  sheets.forEach((high, s) => {
    for (let r = 0; r < rows; r++) {
      track.at(Math.min(track.length * r / (rows - 1), track.length - 1e-3), frame)
      for (let a = 0; a < across; a++) {
        const side = a / (across - 1) * 2 - 1
        p.copy(frame.position).addScaledVector(frame.right, side * track.width * .62)
        position.set([p.x, p.y + high, p.z], v * 3)
        lay.set([side, s / (sheets.length - 1), (.35 + .65 * openness(p.x, p.z))], v * 3)
        if (r < rows - 1 && a < across - 1) {
          index.set([v, v + 1, v + across, v + 1, v + across + 1, v + across], t)
          t += 6
        }
        v++
      }
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(position, 3))
  geometry.setAttribute('lay', new T.BufferAttribute(lay, 3))
  geometry.setIndex(new T.BufferAttribute(index, 1))
  const paint = paints[light], seconds = { value: 0 }
  const material = new T.ShaderMaterial({
    name: 'Drift over the ground', vertexShader, fragmentShader, transparent: true, depthWrite: false, side: T.DoubleSide, fog: true, toneMapped: false,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), seconds, noiseMap: { value: surfaceTexture() }, most: { value: paint.most },
      loose: { value: new T.Color(paint.loose) }, sunlit: { value: new T.Color(paint.sunlit) }, towards: aerialUniforms.aerialSun },
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Skafrenningur'
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return { root: mesh, update(dt: number) { if (dt > 0 && Number.isFinite(dt)) seconds.value += Math.min(dt, .1) }, reset() { seconds.value = 0 } }
}

/** Over the whole course in winter, on High. The surfaced airfield keeps its own. */
export function windOverGround(track: Track, light: SkyLight, winter: boolean) {
  if (!winter || light === 'rain' || activeGraphics().shader !== 'high' || !onGravel(track)) return
  return groundDrift(track, light)
}
