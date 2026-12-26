import * as THREE from 'three'
import { activeGraphics } from './graphics'
import type { Track, TrackFrame } from './types'
import { skyTile, summerSky } from './sky-clouds'
import { surfaceTexture } from './surface-noise'
import { rainSky } from './sky-rain'
import { grandSky } from './sky-show'
import { breathe, evening } from './sky-mood'
import type { Steps } from './steps'
import { aurora as northern } from './aurora'
import { layLight, noLight, plainLight, snowyLight } from './aurora-light'
import { AuroraMood } from './aurora-mood'
import { halves } from './light-formats'
import { aerialGLSL, aerialLook, aerialUniforms, aimAerial, bankAir, clearAerial, setAerial, skyBank, skyBankGLSL } from './aerial-fog'

export type SkyLight = 'aurora' | 'sunset' | 'day' | 'rain'

// A scene may place one preset's sun or moon itself before it builds, as
// the Brekka title does with the real midsummer sun (4.5° on 324.5°). Every
// material, light and the sky read it through skyDirection. Pass no
// direction to return to the preset.
const placed = new Map<SkyLight, THREE.Vector3>()
export function placeSkyLight(light: SkyLight, direction?: THREE.Vector3) {
  if (direction) placed.set(light, direction.clone().normalize())
  else placed.delete(light)
}

// The western summer sun descends toward the northwest over Önundarfjörður.
// Landscape shaders and the car lights use the same world-space direction.
export function skyDirection(track: Track, light: SkyLight = 'aurora', sample?: TrackFrame): THREE.Vector3 {
  const fixed = placed.get(light)
  if (fixed) return fixed.clone()
  if (light === 'rain') return new THREE.Vector3(-.38, .136, -.915).normalize()
  if (light === 'day') return new THREE.Vector3(-.79, .51, .34).normalize()
  if (light === 'sunset') return new THREE.Vector3(-.61, .162, -.776).normalize()
  // The moon sits 23° left of the starting grid and 15° above the horizon.
  const { x, z } = track.at(0, sample).forward.clone().setY(0).normalize()
  return new THREE.Vector3(.88957 * x + .37760 * z, .25708, .88957 * z - .37760 * x)
}

// Each pair holds the sRGB colour and strength. On High, use a low amber
// key against a cool diffuse sky, and align the moonlight with each grid.
const lighting = {
  rain: {
    key: [0xffd0a1, 1.48], edge: [0x9bd8ff, 1.27], fill: [0xcceeff, 1.53],
    ground: 0x495c75, snow: 0x8399ae, exposure: .63,
    high: { key: [0xffcc98, 2.05], edge: [0x9bd8ff, 1.20], fill: [0xc2e4ff, 1.14], exposure: .66 },
  },
  day: {
    key: [0xfff1cf, 3.40], edge: [0xbadaff, .83], fill: [0xe2f6ff, 1.67],
    ground: 0x8b9487, snow: 0xb5c8d8, exposure: .89,
    high: { key: [0xffedc8, 5.30], edge: [0xbadaff, .60], fill: [0xcfe6ff, .95], exposure: .82,
      // Snow throws the light about: a paler sun and less of everything keep its grain.
      winter: { key: [0xffe6be, 4.10], edge: [0x98c4ff, .40], fill: [0xa2c8ff, .66], exposure: .58 } },
  },
  sunset: {
    key: [0xffae66, 3.30], edge: [0x8fbaff, 1.30], fill: [0xc8cfee, 1.20],
    ground: 0x6d6c80, snow: 0xa9a7b4, exposure: .60,
    // Gold where the sun stands, blue where only the sky looks: grass keeps its green in both.
    high: { key: [0xffc583, 5.60], edge: [0x74acff, 1.05], fill: [0x7bb0f4, 1.42], exposure: .60, ground: 0x687280 },
  },
  aurora: {
    // The moon and a blue sky; the curtains lay their green on it as they
    // breathe (below). Everything else that is bright is a lamp (lamp-light.ts).
    key: [0xcfdcf5, 1.10], edge: [0x7fb4e8, .40], fill: [0x8fb4e0, .38],
    ground: 0x26313f, snow: 0x44586c, exposure: .30,
    high: { key: [0xb9cdf0, 1.95], edge: [0x7cb4ff, .42], fill: [0x8fa8e0, .30], exposure: .30 },
  },
} as const

export function applySkyLighting(scene: THREE.Scene, track: Track, light: SkyLight = 'aurora', winter = false) {
  const high = activeGraphics().shader === 'high'
  const palette = lighting[light]
  // High has a real highlight range, so its sun outshines the sky by several
  // times, as outdoors. The other tiers write straight to the screen and need
  // the fuller sky to keep shaded doors readable.
  const own = palette.high, source = high ? winter && 'winter' in own ? own.winter : own : palette
  const key = new THREE.DirectionalLight(source.key[0], source.key[1])
  const edge = new THREE.DirectionalLight(source.edge[0], source.edge[1])
  if (light === 'aurora' && !high) {
    key.position.set(-40, 49, -67)
    edge.position.set(32, 18, 59)
  } else {
    key.position.copy(skyDirection(track, light))
    edge.position.copy(key.position).negate().setY(light === 'rain' ? .58 : .36)
  }
  // Snow sends cool skylight back up into the shaded side of the cars.
  const ground = high ? winter ? palette.snow : 'ground' in own ? own.ground : palette.ground : palette.ground
  const fill = new THREE.HemisphereLight(source.fill[0], ground, source.fill[1])
  scene.environmentIntensity = source.exposure
  scene.add(key, edge, fill)
}

// The sky and distant terrain share the same horizon. Vary cloud cover,
// residual sunlight and the strength of the aurora for each circuit.
const weather = {
  coast:  { fog: '#131f33', density: 0.00068, cloud: 0.46, dusk: 0.85, aurora: 1.00 },
  falls:  { fog: '#142235', density: 0.00073, cloud: 0.54, dusk: 0.50, aurora: 0.95 },
  valley: { fog: '#121c32', density: 0.00066, cloud: 0.40, dusk: 1.15, aurora: 0.89 },
  pass:   { fog: '#111f2f', density: 0.00072, cloud: 0.56, dusk: 0.32, aurora: 1.10 },
  river:  { fog: '#111c31', density: 0.00069, cloud: 0.43, dusk: 0.62, aurora: 1.04 },
  ruins:  { fog: '#0f192b', density: 0.00064, cloud: 0.38, dusk: 0.30, aurora: 1.12 },
  meadow: { fog: '#152337', density: 0.00068, cloud: 0.49, dusk: 1.20, aurora: 0.82 },
} satisfies Record<Track['theme'], object>

const vertexShader = /* glsl */`
varying vec3 vRay;
void main() {
  vRay = position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}
`

const fragmentShader = /* glsl */`
varying vec3 vRay;
uniform sampler2D tile;
uniform float time;
uniform vec2 heading;
uniform vec3 horizon;
uniform vec3 lightDirection;
uniform float cover;
uniform float dusk;
uniform float activity;
uniform vec2 dance;  // how far the curtains have danced, and how quick they are
uniform float winter;
${aerialGLSL}
${skyBankGLSL}
// The horizon takes the same direction-aware colour as the fog that meets
// it. Three mixes fog after colorspace_fragment, so terrain, water and the
// far coast add the deltas to the fog colour in the output space: display
// sRGB on screen and in the multisample DisplayTarget, linear in a linear
// target. Add them in that same space here, then return to the sRGB this
// shader works in (the uniform is sRGB).
vec3 aerialHorizon(vec3 ray) {
  bool display = linearToOutputTexel(vec4(.5)).r > .6;
  vec3 fog = display ? horizon : sRGBTransferEOTF(vec4(horizon, 1.)).rgb;
  vec3 tinted = aerialColour(fog, ray, 1.);
  return display ? tinted : sRGBTransferOETF(vec4(tinted, 1.)).rgb;
}
vec3 skyHorizon;
#define horizon skyHorizon

#ifdef SQUALL
${rainSky}
#elif defined(SUNLIGHT)
${summerSky}
#else
float noiseAt(vec2 p) {
  return texture2D(tile, p / 256.).r;
}

float clouds(vec2 p) {
  mat2 turn = mat2(1.72, 1.13, -1.13, 1.72);
  p += vec2(noiseAt(p * .59), noiseAt(p * .59 + 48.));
  float f = .48 * noiseAt(p);
  p = turn * p;
  f += .26 * noiseAt(p);
  p = turn * p;
  f += .14 * noiseAt(p);
  p = turn * p;
  f += .08 * noiseAt(p);
  p = turn * p;
  return f + .04 * noiseAt(p);
}

// Stereographic projection keeps the stars continuous at every heading.
float stars(vec3 d) {
  vec2 grid = 135. * d.xz / (1. + d.y);
  vec3 key = fract(floor(grid).xyx * vec3(.1031, .1030, .0973));
  key += dot(key, key.yxz + 33.33);
  vec3 r = fract((key.xxy + key.yxx) * key.zyx);
  vec2 p = fract(grid) - (.15 + .7 * r.xy);
  float bright = smoothstep(.73, 1., r.z);
  float radius = .026 + .042 * bright * bright;
  float width = max(radius, max(fwidth(grid.x), fwidth(grid.y)) * .40);
  float point = exp(-dot(p,p) / (width * width));
  float glint = smoothstep(.938,1.,r.z) * exp(-dot(p,p) / (6. * width * width));
  return bright * radius / width * (.88 * point + .137 * glint);
}

// Each band has a bright, folded lower edge with fine field-aligned rays
// tapering upward. Integral turns close the shape behind the starting grid.
vec3 curtain(float a, float h, float offset) {
  float drift = dance.x * .42 + offset;
  float phase = a + offset + .043 * sin(6. * a + drift)
              + .023 * sin(12. * a - drift) + .008 * sin(26. * a + drift);
  float u = phase / 6.2831853;
  vec2 uv = vec2(u, .31 + offset * .15 + dance.x * .0034);
  float folds = texture2D(tile, uv).r - .5;
  float wave = .056 * sin(2. * phase + .4 + .27 * sin(drift))
             + .039 * sin(5. * phase - 1.25 + .42 * sin(drift * .6))
             + .011 * sin(14. * phase + 2. * sin(5. * phase + drift) + drift * 1.7);
  #ifdef HIGH_WEATHER
    // The curtain winds back on itself along the skyline. Keep the
    // vertical folds narrow near the foot, then fan them out above it.
    wave += .018 * sin(9. * phase + 1.4 * sin(4. * phase + drift));
    float rise = h - (.206 + wave + .005 * folds);
    float beam = u + rise * (.024 * sin(4. * phase) + .011) + .011 * rise * rise;
  #else
    float rise = h - (.205 + wave + .008 * folds);
    float beam = u + rise * (.012 * sin(4. * phase) + .007);
  #endif
  float fan = texture2D(tile, vec2(beam * 3. + dance.x * .009, uv.y + .42)).r;
  float silk = texture2D(tile, vec2(beam * 14. - dance.x * .031, uv.y)).r;
  float strength = .65 + .22 * sin(4. * phase + 1.2 + drift * .42)
                      + .13 * sin(11. * phase - drift * .4);
  // Light runs along the cloth, and where it runs the hem turns pink.
  float run = pow(.5 + .5 * sin(3. * phase - dance.x * 1.15 + 2. * folds), 7.) * dance.y;
  strength *= 1. + 1.3 * run;
  #ifdef HIGH_WEATHER
    float column = (.47 + .49 * fan + .16 * silk) * (.63 + strength * .5);
    float glow = exp(-abs(rise - .018) * 14.);
    float rays = column * smoothstep(-.017, .014, rise) * exp(-max(rise, 0.) * (12. - 6. * fan));
    vec3 color = mix(vec3(.19,.895,.55),vec3(.55,.262,.81),smoothstep(.038,.222,rise));
    float hem = exp(-abs(rise-.009)*106.) * column;
    return strength * (rays * color + glow * vec3(.016,.132,.124) + hem * (vec3(.16,.24,.09) + run * vec3(.55,.05,.30)));
  #else
    float column = (.53 + .33 * fan + .21 * silk) * (.65 + strength * .44);
    float base = smoothstep(-.026, .015, rise);
    float glow = exp(-abs(rise - .025) * 13.);
    float rays = base * column * exp(-max(rise, 0.) * (11. - 5. * fan));
    vec3 color = mix(vec3(.135, .94, .58), vec3(.52, .225, .93), smoothstep(.044, .224, rise));
    float hem = exp(-abs(rise-.013)*83.) * column;
    return strength * (rays * color + glow * vec3(.014, .168, .132) + hem * (vec3(.053,.167,.067) + run * vec3(.50,.04,.27)));
  #endif
}
#endif

void main() {
  vec3 ray = normalize(vRay);
  skyHorizon = aerialHorizon(ray);
  float h = ray.y;
  vec3 sky = horizon;
  if (h > 0.) {
    #ifdef SQUALL
    sky = storm(ray);
    #elif defined(SUNLIGHT)
    sky = summer(ray);
    #else
    vec3 d = vec3(dot(ray.xz, vec2(-heading.y, heading.x)), ray.y, -dot(ray.xz, heading));
    float a = (h == 1.) ? 0. : atan(d.x, -d.z);
    vec3 night = mix(vec3(.035, .085, .217), vec3(.015, .040, .115), smoothstep(.24, .85, h));
    #ifdef HIGH_WEATHER
      night += vec3(.007,.011,.024) * winter;
    #endif
    sky = mix(horizon, night, smoothstep(0., .29, h));
    float sunset = .55 + .45 * cos(a + .87);
    vec3 sun = dusk * sunset * vec3(.43, .13, .085);
    sky += sun * smoothstep(0., .087, h) * exp(-abs(h-.087) * 10.);

    // Low, ice-white moon with a soft halo behind the high cloud layer.
    float dist = length(ray - lightDirection);
    float halo = exp(-dist * 9.);
    sky += stars(d) * vec3(.75, .89, 1.) * smoothstep(.11, .38, h);
    sky += vec3(.28, .36, .42) * (halo + .57 * exp(-dist * 37.));
    float disc = 1. - smoothstep(.020, .0215, dist);
    float maria = noiseAt(184. * d.xy) * .14 + noiseAt(501. * d.xy) * .07;
    sky = mix(sky, vec3(1.03, 1.09, 1.15) - maria, disc);

    if (h < .88) {
      vec3 lights = curtain(a, h, 0.) + .53 * curtain(a, h - .030, 1.94);
      float visibility = smoothstep(.035, .23, dist) * smoothstep(.05, .15, h);
      sky += lights * activity * .951 * visibility * (1. - smoothstep(.57, .88, h));
    }

    vec2 wind = vec2(time * .033, time * .013);
    vec2 plane = d.xz / (.045 + h);
    float vapor = clouds(plane * vec2(1.5, 2.0) + wind);
    float opacity = smoothstep(.81 - cover * .65, 1.115 - cover * .65, vapor);
    vec3 mist = mix(horizon, vec3(.072, .127, .237), smoothstep(.015, .30, h));
    #ifdef HIGH_WEATHER
      // Cold moonlight and light reflected off snow reveal the low bank
      // even under the aurora. Thin cloudlets catch the light first.
      mist += vec3(.12,.14,.156) * (.46 + winter) * (1. - .82 * opacity);
    #endif
    mist += sun * (1. - smoothstep(.055, .23, h)) * (.87 - opacity);
    mist += halo * vec3(.4, .53, .64);
    sky = mix(sky, mist, opacity * .83);
    #endif
    #ifdef SUNSET
      // Keep the orange disk visible all the way down to the sea. Away
      // from the sun the distance fog still merges with the horizon.
      float seaward = smoothstep(.87,.973,dot(ray.xz,lightDirection.xz));
      seaward *= 1. - smoothstep(35.,226.,cameraPosition.y);
      sky = mix(horizon, sky, smoothstep(0., mix(.045,.0018,seaward), h));
    #else
      sky = mix(horizon, sky, smoothstep(0., .045, h));
    #endif
    if (skyBank > 0.) sky = inBank(sky, horizon, h);
    sky = max(vec3(0.), sky + (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) / 255.);
  }
  // Three mixes fog in output space after tone mapping. Match the supplied
  // sRGB horizon there, including when the scene is rendered to a linear target.
  gl_FragColor = sRGBTransferEOTF(vec4(sky, 1.));
  #include <colorspace_fragment>
  #if defined(SQUALL) && defined(HIGH_WEATHER)
    // Keep the same bank of rain in front of the sky and the ridge.
    if (h < .29 || dot(ray,lightDirection) < -.69)
      gl_FragColor.rgb = throughRain(gl_FragColor.rgb,cameraPosition+ray*1600.,lightDirection,showerAge);
  #endif
}
`

// Mirror of the settingSun GLSL in sky-clouds.ts: the sunset sun sinks
// along its bearing over the first three minutes of a race, and then goes on below
// the sea while the sky glows.
export function settingSun(key: THREE.Vector3, age: number, out = new THREE.Vector3()) {
  const span = Math.hypot(key.x, key.z) || 1
  const ease = THREE.MathUtils.smoothstep(age, 0, 170), after = THREE.MathUtils.smoothstep(age, 150, 290)
  return out.set(key.x / span, .052 + (.004 - .052) * ease - .020 * after, key.z / span).normalize()
}

/** The simple evening sky of Medium and Low: how much of its red it keeps, and the haze it ends in. With all of it the sky was one salmon from edge to edge; half of it leaves gold round the sun and blue overhead, as on High. */
// High on a card without half floats draws this simple sky too, and may have the prettier one.
const eveningRed = .5, eveningHaze = '#e2b089'
const names = { rain: 'Rain', aurora: 'Aurora', day: 'Daylight', sunset: 'Sunset' } as const

/** The lamps of the scene while a shower goes over: a low, warm sun comes out, and the grey light of the whole sky goes down a little. */
const outOfTheRain = { key: [0xffcf98, 5.0], edge: .80, fill: [0xb4cdf6, .98], exposure: .72 } as const
function showerLamps(root: THREE.Object3D) {
  let at: THREE.Object3D | null = null, shown = 0
  const lamps: { lamp: THREE.Light, colour: THREE.Color, strength: number, to: THREE.Color, much: number }[] = []
  let exposure = 1
  return (sunshine: number) => {
    if (root.parent !== at) {
      at = root.parent
      lamps.length = 0
      const suns = (at?.children ?? []).filter(o => (o as THREE.DirectionalLight).isDirectionalLight) as THREE.DirectionalLight[]
      const fill = at?.children.find((o): o is THREE.HemisphereLight => (o as THREE.HemisphereLight).isHemisphereLight)
      const keep = (lamp: THREE.Light | undefined, to: number | undefined, much: (strength: number) => number) => {
        if (!lamp) return
        const kept = lamp.userData.plain ??= { colour: lamp.color.clone(), strength: lamp.intensity }
        lamps.push({ lamp, colour: kept.colour, strength: kept.strength, to: to === undefined ? kept.colour : new THREE.Color(to), much: much(kept.strength) })
      }
      keep(suns[0], outOfTheRain.key[0], () => outOfTheRain.key[1])
      keep(suns[1], undefined, s => s * outOfTheRain.edge)
      keep(fill, outOfTheRain.fill[0], s => s * outOfTheRain.fill[1])
      if (at) exposure = at.userData.plainExposure ??= (at as THREE.Scene).environmentIntensity ?? 1
      shown = -1
    }
    if (shown === sunshine) return
    shown = sunshine
    for (const { lamp, colour, strength, to, much } of lamps) {
      lamp.color.lerpColors(colour, to, sunshine)
      lamp.intensity = strength + (much - strength) * sunshine
    }
    if (at && 'environmentIntensity' in at) (at as THREE.Scene).environmentIntensity = exposure + (exposure * outOfTheRain.exposure / lighting.rain.high.exposure - exposure) * sunshine
  }
}

// High: air, clouds and haze worked out from the sun of the hour (sky-show.ts).
function bigSky(track: Track, light: SkyLight, winter: boolean, start: THREE.Vector3) {
  const key = skyDirection(track, light)
  // Every course has a sky of its own: the same clouds, some minutes further on.
  const time = { value: Math.abs(track.seed % 977) * 3 + 1400 }
  const show = grandSky({ light, winter, key, time, tile: skyTile(track.seed, light !== 'aurora'), start, seed: track.seed % 977,
    sunAt: (age, out) => light === 'sunset' ? settingSun(key, age, out) : out.copy(key) })
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), show.material)
  box.frustumCulled = false
  // Draw behind opaque geometry at far depth to skip shaded terrain pixels.
  box.renderOrder = 10_000
  // Whoever draws it first, in whatever scene, gets it with its clouds.
  box.onBeforeRender = (r, _scene, camera) => {
    if (!show.scape.ready) show.prepare(r)
    show.seenBy(camera)
  }
  const root = new THREE.Group()
  root.name = names[light]
  root.userData.sky = show
  root.add(box)
  const wet = light === 'rain' ? showerLamps(root) : undefined
  return {
    root, fog: '#' + show.fog.getHexString(), density: show.density, clouds: show.deck, show,
    update(dt: number, camera: THREE.Camera, motion = true) {
      show.update(dt, camera, motion)
      wet?.(show.sunshine)
      camera.getWorldPosition(root.position)
    },
    rewindSun: () => show.rewindSun(), reset: () => show.reset(),
    lend: (fog?: THREE.FogExp2) => show.lend(fog), bank: () => show.bank(),
  }
}

/** The same sky, a step at a time. */
export function* skySteps(track: Track, light: SkyLight, winter: boolean): Steps<ReturnType<typeof makeSky>> {
  if (activeGraphics().shader === 'high' && halves) { breathe(light, winter); yield }
  return makeSky(track, light, winter)
}

export function makeSky(track: Track, light: SkyLight = 'aurora', winter = false) {
  const { cloud, dusk, aurora } = weather[track.theme]
  const rain = light === 'rain'
  const high = activeGraphics().shader === 'high'
  const snow = winter && high
  const fog = snow
    ? { day: '#cadbe6', sunset: '#d6aba4', aurora: '#1b2c3f', rain: '#899fae' }[light]
    : { day: '#b2cfdf', sunset: eveningHaze, aurora: weather[track.theme].fog, rain: '#738d9d' }[light]
  // Even a black probe at the 6.5 km far plane fades into the horizon
  // within half an 8-bit colour step, including above the pass.
  const density = rain ? .000594 : light === 'aurora' ? weather[track.theme].density * .81 : .00039
  const { forward, position } = track.at(0)
  if (high && halves) return bigSky(track, light, winter, position)
  const tile = skyTile(track.seed, light !== 'aurora')
  const time = { value: track.theme === 'coast' ? 0 : Math.abs(track.seed % 140) }
  const sunAge = { value: 0 }
  const shower = high && rain ? {noiseMap:{value:surfaceTexture()},showerAge:{value:0}} : undefined
  const detail = high ? { HIGH_WEATHER: 1 } : {}
  const material = new THREE.ShaderMaterial({
    defines: rain ? { SQUALL: 1, ...detail } : light === 'aurora' ? detail
      : light === 'sunset' ? { SUNLIGHT: 1, SUNSET: 1 } : { SUNLIGHT: 1 },
    uniforms: {
      tile: { value: tile },
      time,
      sunAge, ...shower,
      heading: { value: new THREE.Vector2(forward.x, forward.z).normalize() },
      horizon: { value: new THREE.Color(fog).convertLinearToSRGB() },
      cover: { value: cloud },
      dusk: { value: dusk },
      activity: { value: aurora },
      dance: { value: new THREE.Vector2(0, .3) },
      winter: { value: Number(snow) },
      lightDirection: { value: skyDirection(track, light) },
      golden: { value: light === 'sunset' ? eveningRed : 0 },
      ...aerialUniforms, skyBank,
    },
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  })
  // The simple sky dances to the same tune as the great one (aurora-mood.ts).
  const curtains = light === 'aurora' ? new AuroraMood(track.seed % 977) : undefined
  // The fog everywhere in this scene leans toward this sky's sun or moon.
  const key = skyDirection(track, light), sinking = new THREE.Vector3()
  const linearFog = new THREE.Color(fog)
  setAerial(aerialLook(light, snow), light === 'sunset' ? settingSun(key, 0, sinking) : key, material,
    [linearFog.r, linearFog.g, linearFog.b])
  material.addEventListener('dispose', () => {
    clearAerial(material)
    tile.dispose()
    if (curtains) { northern.left(curtains); noLight() }
    shower?.noiseMap.value.dispose()
  })
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material)
  box.frustumCulled = false
  // Draw behind opaque geometry at far depth to skip shaded terrain pixels.
  box.renderOrder = 10_000
  const root = new THREE.Group()
  root.name = rain ? 'Rain' : light === 'aurora' ? 'Aurora' : light === 'day' ? 'Daylight' : 'Sunset'
  root.add(box)
  function dress() {
    if (!curtains) return noLight()
    northern.under(curtains)
    material.uniforms.activity.value = aurora * (.35 + .72 * curtains.bright)
    material.uniforms.dance.value.set(curtains.boil, Math.min(1.6, curtains.quick))
    layLight(winter ? snowyLight : plainLight, curtains.bright, curtains.boil * .9, .14)
  }
  function update(dt: number, camera: THREE.Camera, _motion = true) {
    time.value += dt
    if (curtains && dt > 0 && Number.isFinite(dt)) curtains.step(Math.min(dt, .1))
    dress()
    // Keep pace with updateWorld's wave clock even after a long frame.
    if (dt > 0 && Number.isFinite(dt)) {
      if (light === 'sunset') {
        sunAge.value = Math.max(sunAge.value, Math.min(evening.latest, sunAge.value + Math.min(dt,.1)))
        aimAerial(settingSun(key, sunAge.value, sinking), material)
      }
      if (shower) shower.showerAge.value += Math.min(dt,.1)
    }
    camera.getWorldPosition(root.position)
  }
  // Retry starts the countdown with the sun at its first elevation again.
  // The clouds keep drifting. Only a sunset ages its sun.
  function rewindSun() {
    sunAge.value = 0
    if (light === 'sunset') aimAerial(settingSun(key, 0), material)
  }
  // A kept sky starts another race with its clouds where a new one has them.
  const start = time.value
  function reset() {
    rewindSun()
    time.value = start
    curtains?.reset()
    if (shower) shower.showerAge.value = 0
  }
  let haze: THREE.FogExp2 | undefined
  /** A bank of fog has come in over the lens, or has gone (skyBank). */
  function bank() {
    const [r, g, b] = skyBank.value ? bankAir.fog : [linearFog.r, linearFog.g, linearFog.b]
    haze?.color.setRGB(r, g, b)
    material.uniforms.horizon.value.setRGB(r, g, b).convertLinearToSRGB()
    setAerial(skyBank.value ? bankAir.look : aerialLook(light, snow), light === 'sunset' ? settingSun(key, sunAge.value, sinking) : key, material, [r, g, b])
  }
  return { root, update, rewindSun, reset, fog, density, clouds: undefined, lend: (fog?: THREE.FogExp2) => { haze = fog }, bank }
}
