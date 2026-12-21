import * as THREE from 'three'
import { activeGraphics } from './graphics'
import type { Track, TrackFrame } from './types'
import { skyTile, summerSky } from './sky-clouds'
import { surfaceTexture } from './surface-noise'
import { rainSky } from './sky-rain'
import { aerialGLSL, aerialLook, aerialUniforms, aimAerial, clearAerial, setAerial } from './aerial-fog'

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
  },
  day: {
    key: [0xfff1cf, 3.40], edge: [0xbadaff, .83], fill: [0xe2f6ff, 1.67],
    ground: 0x8b9487, snow: 0xb5c8d8, exposure: .89,
  },
  sunset: {
    key: [0xff9757, 3.36], edge: [0x9dbbff, 1.23], fill: [0xffd4c1, 1.26],
    ground: 0x796782, snow: 0xb4a2af, exposure: .63,
    high: { key: [0xffa25e, 4.18], fill: [0xd4defa, 1.35] },
  },
  aurora: {
    key: [0xfff1de, 1.75], edge: [0x82ccff, 1.20], fill: [0xcae7ff, 1.22],
    ground: 0x536886, snow: 0x849eb7, exposure: .58,
    high: { key: [0xd4e8ff, 1.57], fill: [0xc6e5ff, 1.03] },
  },
} as const

export function applySkyLighting(scene: THREE.Scene, track: Track, light: SkyLight = 'aurora', winter = false) {
  const high = activeGraphics().shader === 'high'
  const palette = lighting[light]
  const source = high && 'high' in palette ? palette.high : palette
  const key = new THREE.DirectionalLight(source.key[0], source.key[1])
  const edge = new THREE.DirectionalLight(palette.edge[0], palette.edge[1])
  if (light === 'aurora' && !high) {
    key.position.set(-40, 49, -67)
    edge.position.set(32, 18, 59)
  } else {
    key.position.copy(skyDirection(track, light))
    edge.position.copy(key.position).negate().setY(light === 'rain' ? .58 : .36)
  }
  // Snow sends cool skylight back up into the shaded side of the cars.
  const ground = winter && high ? palette.snow : palette.ground
  const fill = new THREE.HemisphereLight(source.fill[0], ground, source.fill[1])
  scene.environmentIntensity = palette.exposure
  scene.add(key, edge, fill)
}

// The sky and distant terrain share the same horizon. Vary cloud cover,
// residual sunlight and the strength of the aurora for each circuit.
const weather = {
  coast:  { fog: '#577ea1', density: 0.00068, cloud: 0.46, dusk: 0.85, aurora: 1.00 },
  falls:  { fog: '#59829f', density: 0.00073, cloud: 0.54, dusk: 0.50, aurora: 0.95 },
  valley: { fog: '#556f96', density: 0.00066, cloud: 0.40, dusk: 1.15, aurora: 0.89 },
  pass:   { fog: '#50718f', density: 0.00072, cloud: 0.56, dusk: 0.32, aurora: 1.10 },
  river:  { fog: '#506e95', density: 0.00069, cloud: 0.43, dusk: 0.62, aurora: 1.04 },
  ruins:  { fog: '#455f84', density: 0.00064, cloud: 0.38, dusk: 0.30, aurora: 1.12 },
  meadow: { fog: '#6383a5', density: 0.00068, cloud: 0.49, dusk: 1.20, aurora: 0.82 },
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
uniform float winter;
${aerialGLSL}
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
  float drift = time * .044 + offset;
  float phase = a + offset + .043 * sin(6. * a + drift)
              + .023 * sin(12. * a - drift) + .008 * sin(26. * a + drift);
  float u = phase / 6.2831853;
  vec2 uv = vec2(u, .31 + offset * .15 + time * .0009);
  float folds = texture2D(tile, uv).r - .5;
  float wave = .056 * sin(2. * phase + .4 + .27 * sin(drift))
             + .039 * sin(5. * phase - 1.25 + .42 * sin(drift * .6))
             + .011 * sin(14. * phase + 2. * sin(5. * phase + drift));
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
  float fan = texture2D(tile, vec2(beam * 3., uv.y + .42)).r;
  float silk = texture2D(tile, vec2(beam * 14. + time * .003, uv.y)).r;
  float strength = .65 + .22 * sin(4. * phase + 1.2 + drift * .42)
                      + .13 * sin(11. * phase - drift * .4);
  #ifdef HIGH_WEATHER
    float column = (.47 + .49 * fan + .16 * silk) * (.63 + strength * .5);
    float glow = exp(-abs(rise - .018) * 14.);
    float rays = column * smoothstep(-.017, .014, rise) * exp(-max(rise, 0.) * (12. - 6. * fan));
    vec3 color = mix(vec3(.19,.895,.55),vec3(.55,.262,.81),smoothstep(.038,.222,rise));
    float hem = exp(-abs(rise-.009)*106.) * column;
    return strength * (rays * color + glow * vec3(.016,.132,.124) + hem * vec3(.16,.24,.09));
  #else
    float column = (.53 + .33 * fan + .21 * silk) * (.65 + strength * .44);
    float base = smoothstep(-.026, .015, rise);
    float glow = exp(-abs(rise - .025) * 13.);
    float rays = base * column * exp(-max(rise, 0.) * (11. - 5. * fan));
    vec3 color = mix(vec3(.135, .94, .58), vec3(.52, .225, .93), smoothstep(.044, .224, rise));
    float hem = exp(-abs(rise-.013)*83.) * column;
    return strength * (rays * color + glow * vec3(.014, .168, .132) + hem * vec3(.053,.167,.067));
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
    sky += (fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) - .5) / 255.;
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
// along its bearing over the first 160 s of a race.
export function settingSun(key: THREE.Vector3, age: number, out = new THREE.Vector3()) {
  const span = Math.hypot(key.x, key.z) || 1
  const t = Math.min(1, Math.max(0, age / 160)), ease = t * t * (3 - 2 * t)
  return out.set(key.x / span, .074 + (.003 - .074) * ease, key.z / span).normalize()
}

export function makeSky(track: Track, light: SkyLight = 'aurora', winter = false) {
  const { cloud, dusk, aurora } = weather[track.theme]
  const rain = light === 'rain'
  const high = activeGraphics().shader === 'high'
  const snow = winter && high
  const fog = snow
    ? { day: '#cadbe6', sunset: '#d6aba4', aurora: '#627e9b', rain: '#899fae' }[light]
    : { day: '#b2cfdf', sunset: high ? '#c89a93' : '#de9986', aurora: weather[track.theme].fog, rain: '#738d9d' }[light]
  // Even a black probe at the 6.5 km far plane fades into the horizon
  // within half an 8-bit colour step, including above the pass.
  const density = rain ? .000594 : light === 'aurora' ? weather[track.theme].density * .81 : .00039
  const { forward } = track.at(0)
  const depth = high && (light === 'day' || light === 'sunset')
  const tile = skyTile(track.seed, light !== 'aurora', high)
  const time = { value: track.theme === 'coast' ? 0 : Math.abs(track.seed % 140) }
  const sunAge = { value: 0 }
  const shower = high && rain ? {noiseMap:{value:surfaceTexture()},showerAge:{value:0}} : undefined
  const clouds = depth ? {
    tile, time, sunset: light === 'sunset',
    coverBias: { value: (cloud - .47) * .21 + (snow ? .011 : 0) },
  } : undefined
  const cloudDepth = depth ? { CLOUD_DEPTH: 1 } : {}
  const detail = high ? { HIGH_WEATHER: 1 } : {}
  const material = new THREE.ShaderMaterial({
    defines: rain ? { SQUALL: 1, ...detail } : light === 'aurora' ? detail
      : light === 'sunset' ? { SUNLIGHT: 1, SUNSET: 1, ...cloudDepth } : { SUNLIGHT: 1, ...cloudDepth },
    uniforms: {
      tile: { value: tile },
      time,
      sunAge, ...shower,
      heading: { value: new THREE.Vector2(forward.x, forward.z).normalize() },
      horizon: { value: new THREE.Color(fog).convertLinearToSRGB() },
      cover: { value: cloud },
      ...(clouds && { coverBias: clouds.coverBias }),
      dusk: { value: dusk },
      activity: { value: aurora },
      winter: { value: Number(snow) },
      lightDirection: { value: skyDirection(track, light) },
      golden: { value: Number(light === 'sunset') },
      ...aerialUniforms,
    },
    vertexShader,
    fragmentShader,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
  })
  // The fog everywhere in this scene leans toward this sky's sun or moon.
  const key = skyDirection(track, light), sinking = new THREE.Vector3()
  const linearFog = new THREE.Color(fog)
  setAerial(aerialLook(light, snow), light === 'sunset' ? settingSun(key, 0, sinking) : key, material,
    [linearFog.r, linearFog.g, linearFog.b])
  material.addEventListener('dispose', () => {
    clearAerial(material)
    tile.dispose()
    shower?.noiseMap.value.dispose()
  })
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material)
  box.frustumCulled = false
  // Draw behind opaque geometry at far depth to skip shaded terrain pixels.
  box.renderOrder = 10_000
  const root = new THREE.Group()
  root.name = rain ? 'Rain' : light === 'aurora' ? 'Aurora' : light === 'day' ? 'Daylight' : 'Sunset'
  root.add(box)
  function update(dt: number, camera: THREE.Camera, motion = true) {
    // On High the same clock moves the sky and the pools of light below.
    if (!depth || motion) time.value += dt
    // Keep pace with updateWorld's wave clock even after a long frame.
    if (dt > 0 && Number.isFinite(dt)) {
      if (light === 'sunset') {
        sunAge.value += Math.min(dt,.1)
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
    if (shower) shower.showerAge.value = 0
  }
  return { root, update, rewindSun, reset, fog, density, clouds }
}
