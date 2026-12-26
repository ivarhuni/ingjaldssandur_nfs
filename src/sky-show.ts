import * as T from 'three'
import { aerialUniforms, aimAerial, clearAerial, setAerial, setShower, bankAir, skyBank, type AerialLook } from './aerial-fog'
import { aurora } from './aurora'
import { AuroraLight, noLight } from './aurora-light'
import { AuroraMood } from './aurora-mood'
import { AuroraVeil } from './aurora-veil'
import { cloudDeck } from './cloud-deck'
import { Cloudscape } from './cloudscape'
import { surfaceTexture } from './surface-noise'
import { grandFragment, grandVertex } from './sky-grand'
import { drain, type Steps } from './steps'
import { afterRain, evening, HourLight, mixMood, showers, skyMood } from './sky-mood'
import type { SkyLight } from './sky'

// Puts the sky of High together: the light of the hour, the clouds, the haze
// that belongs to both, and the clock they share.

export type SkyParts = { light: SkyLight, winter: boolean, key: T.Vector3, tile: T.DataTexture, time: { value: number }, start: T.Vector3, seed: number,
  /** The sun of a given age. The light the land is lit with keeps to the key. */
  sunAt: (age: number, out: T.Vector3) => T.Vector3 }

/** Light of the curtains in the picture's own units, where 1 is a white wall in the sun. */
const auroraStrength = 17
/** And what of it falls on the land: a breath, so that the snow stays white and blue. */
const landStrength = 9

const lot = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
/** Lightning a long way off, inside a cloud: where it is at a moment of the shower, and how bright. It goes by the shower's own clock, so a replay has the same storm. */
export function farLightning(age: number, away: T.Vector3, out: T.Vector4) {
  const slot = Math.floor(age / 9), since = age - slot * 9 - .5 - 6 * lot(slot + .3)
  out.set(0, 1, 0, 0)
  if (since < 0 || since > 1.4 || lot(slot + .7) < .3) return out
  const turn = Math.atan2(-away.x, away.z) + (lot(slot + .1) - .5) * 3.6, up = .10 + .12 * lot(slot + .5), flat = Math.sqrt(1 - up * up)
  let power = 0
  for (const [at, strong, fast] of [[0, 1, 11], [.13, .55, 16], [.30, 1.25, 7]]) if (since > at) power += strong * Math.exp(-(since - at) * fast)
  return out.set(Math.sin(turn) * flat, up, -Math.cos(turn) * flat, power)
}

const encode = (c: number) => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055

/** Two piles of three, where the wind goes down behind the mountains on either side of the valley. */
function lensPiles(start: T.Vector3, [east, south]: readonly [number, number]) {
  const l = Math.hypot(east, south), wind = [east / l, south / l] as const, piles: T.Vector4[] = []
  for (const [far, aside, high, wide] of [[7600, -3300, 2650, 2900], [-1500, 9800, 3000, 3700]]) for (let i = 0; i < 3; i++)
    piles.push(new T.Vector4(start.x + wind[0] * (far + i * 260) - wind[1] * aside, high + i * 330 * (1 + .1 * i), start.z + wind[1] * (far + i * 260) + wind[0] * aside, wide * [1, .74, .46][i]))
  return piles
}

export function grandSky({ light, winter, key, tile, time, start, seed, sunAt }: SkyParts) {
  const mood = skyMood(light, winter), night = light === 'aurora'
  const sun = sunAt(0, new T.Vector3()), hour = new HourLight(mood, sun.y)
  const cloudSun = new T.Vector3()
  // A shower goes over: from the pouring rain to the sun behind it and back, by numbers alone (turnTo below).
  const turning = light === 'rain' ? { dry: afterRain(winter), pour: new HourLight(mood, sun.y), clear: undefined as HourLight | undefined, now: 1, aim: 1, pace: 0, shown: 1, first: 1, fell: 1 } : undefined
  // A low sun shines on the feet of the clouds, which stand higher than we do.
  const lift = () => cloudSun.copy(sun).setY(light === 'sunset' ? sun.y * .9 - .045 : sun.y).normalize()
  const clouds = new Cloudscape(mood.clouds, { sun: lift(), ...hour.cloud }, key, new T.Vector2(...mood.wind))
  const curtains = night ? new AuroraMood(seed) : undefined, veil = curtains && new AuroraVeil(curtains), glow = veil && new AuroraLight(veil.seen)
  const veilLook = { value: new T.Vector4(0, 1, 0, 0) }, veilRing = { value: new T.Vector2(0, 0) }
  const sunAge = { value: 0 }, flash = { value: new T.Vector4(0, 1, 0, 0) }
  const fog = new T.Color(), look = { warm: [0, 0, 0] as [number, number, number], far: [0, 0, 0] as [number, number, number], near: [1, 1, 1] as [number, number, number], veil: mood.veil }
  const horizon = { value: new T.Color() }
  /** The scene's own fog, once there is one. */
  let haze: T.FogExp2 | undefined
  function air() {
    fog.setRGB(...hour.thin)
    for (let i = 0; i < 3; i++) {
      look.warm[i] = hour.warm[i]
      look.far[i] = hour.far[i]
      // What the haze between the ridges takes of that glow, on the screen's own scale, where it is mixed.
      const thin = encode(hour.thin[i]), all = encode(Math.max(0, hour.thin[i] + hour.warm[i])) - thin
      look.near[i] = Math.abs(all) < 1e-3 ? 1 : T.MathUtils.clamp((encode(hour.toward[i]) - thin) / all, 0, 1)
    }
    look.veil = turning ? mood.veil + (turning.dry.veil - mood.veil) * (1 - turning.now) : mood.veil
    if (skyBank.value) {
      fog.setRGB(...bankAir.fog)
      for (let i = 0; i < 3; i++) { look.warm[i] = bankAir.look.warm[i]; look.far[i] = bankAir.look.far[i]; look.near[i] = 1 }
    }
    horizon.value.setRGB(encode(fog.r), encode(fog.g), encode(fog.b))
    haze?.color.copy(fog)
  }
  air()
  const shower = light === 'rain' ? { noiseMap: { value: surfaceTexture() }, showerAge: { value: 0 } } : undefined
  const material = new T.ShaderMaterial({
    name: 'The sky',
    defines: { GRAND: 1, ...(night && { NIGHT: 1 }), ...(shower && { SQUALL: 1, HIGH_WEATHER: 1 }) },
    uniforms: {
      ...clouds.seen, ...aerialUniforms, skyBank, ...shower,
      airTable: { value: hour.table }, sunAt: { value: sun }, lightDirection: { value: key }, glareTint: { value: hour.glare },
      cloudLit: { value: hour.cloud.sunlight }, cloudDome: { value: hour.cloud.dome }, horizon,
      iceWind: { value: new T.Vector2(mood.wind[0] * 1.9, mood.wind[1] * 1.9) }, glare: { value: mood.glare }, disc: { value: mood.disc }, cirrus: { value: mood.cirrus }, lenses: { value: mood.lenses }, lens: { value: lensPiles(start, mood.wind) },
      clearTo: { value: mood.clear }, plain: { value: 0 }, time, sunAge, tile: { value: tile }, flash,
      ...(veil && { veil: veil.seen, veilLook, veilRing, moonlight: { value: new T.Color(.92, .97, 1.04) } }),
    },
    vertexShader: grandVertex, fragmentShader: grandFragment, side: T.BackSide, depthWrite: false, toneMapped: false,
  })
  const linear = () => [fog.r, fog.g, fog.b] as const
  setAerial(look as AerialLook, sun, material, linear())
  /** How far the sun is out: it is late to come and early to go. */
  const sunshine = () => turning ? T.MathUtils.smoothstep(1 - turning.now, .28, .95) : 0
  function weather(force = false) {
    if (!turning || (!force && (turning.shown === turning.now || (Math.abs(turning.now - turning.shown) < .008 && turning.now !== turning.aim)))) return
    turning.shown = turning.now
    const out = 1 - turning.now, mixed = mixMood(mood, turning.dry, out)
    hour.between(turning.pour, turning.clear ??= new HourLight(turning.dry, sun.y), out)
    air()
    if (haze) haze.density = mixed.haze
    for (const [name, value] of [['glare', mixed.glare], ['disc', mixed.disc], ['cirrus', mixed.cirrus], ['lenses', mixed.lenses], ['clearTo', mixed.clear]] as const) material.uniforms[name].value = value
    clouds.change(mixed.clouds)
    setAerial(look as AerialLook, sun, material, linear())
    pour()
    state.turned++
  }
  /** What of it falls here: the light of a shower comes before its first drop. */
  function pour() {
    if (!turning) return
    turning.fell = showers.falling
    setShower(turning.now * turning.fell, sunshine(), material)
  }
  const state = { turned: 0, /** The sky never stands still: whoever mirrors it looks again all the time. */ restless: night }
  /** How bright the curtains are, and how they lie on the land. */
  function dress(dt: number) {
    if (!curtains || !glow) return
    aurora.under(curtains)
    const { bright, boil, ring, flash } = curtains
    veilLook.value.set(bright * auroraStrength, .35 + .75 * curtains.rays, boil * 1.9 % 256, boil * 3.1 % 256)
    veilRing.value.set(1.02 - ring * .42, Math.min(1.4, flash) * 1.5)
    glow.give(dt, bright / (1 + .3 * bright) * landStrength, boil * .9, .16 + .16 * Math.min(1.5, curtains.quick))
    state.turned++
  }
  const begin = time.value
  const eye = new T.Vector3(), spot = start.clone()
  clouds.place(spot, begin)
  let renderer: T.WebGLRenderer | undefined
  material.addEventListener('dispose', () => {
    clearAerial(material)
    tile.dispose()
    hour.dispose()
    clouds.dispose()
    veil?.dispose()
    glow?.dispose()
    if (curtains) { aurora.left(curtains); noLight() }
    shower?.noiseMap.value.dispose()
  })
  function* whole(): Steps<void> {
    if (!renderer) return
    yield* clouds.prepareSteps(renderer, spot, time.value)
    if (!veil) return
    yield
    veil.mood.reset()
    veil.begin(renderer)
    yield
    glow!.begin(renderer)
    dress(0)
  }
  return {
    material, fog, density: mood.haze, sunAge, flash, mood, hour, scape: clouds,
    deck: cloudDeck(clouds, mood, key, time, light),
    /** Draws the first clouds. Before it the sky is only air. */
    prepare(r: T.WebGLRenderer) { drain(this.prepareSteps(r)) },
    *prepareSteps(r: T.WebGLRenderer): Steps<void> {
      renderer = r
      // The other weather is worked out here too, not when the rain stops.
      if (turning) turning.clear ??= new HourLight(turning.dry, sun.y)
      yield
      yield* whole()
    },
    /** A lens is about to draw this sky. */
    seenBy(camera: T.Camera) { if (!material.uniforms.plain.value) veil?.look(camera) },
    /** The haze of the scene takes its colour from the hour from now on. */
    lend(to: T.FogExp2 | undefined) { haze = to; air() },
    /** A bank of fog has come in over the lens, or has gone (skyBank). */
    bank() { air(); setAerial(look as AerialLook, sun, material, linear()) },
    /** Counts the changes of weather, for whoever keeps a picture of the sky. */
    state,
    /** How hard it rains now, 1 to 0, and how far the sun is out. Always 1 and 0 outside the rain. */
    get shower() { return turning ? turning.now * turning.fell : 1 },
    get sunshine() { return sunshine() },
    /** Lets a shower pass (0) or come (1) over some seconds. Only the light 'rain' has showers. */
    turnTo(shower: number, seconds = 24) {
      if (!turning) return
      turning.aim = T.MathUtils.clamp(shower, 0, 1)
      turning.pace = 1 / Math.max(.1, seconds)
    },
    /** The weather a race begins with. Behind the loading screen: every cloud is drawn again. */
    beginWith(shower: number) {
      if (!turning || turning.first === shower) return
      turning.first = shower
      this.reset(true)
    },
    update(dt: number, camera: T.Camera, motion: boolean) {
      if (motion) time.value += dt
      camera.getWorldPosition(eye)
      // Again as behind the loading screen, whatever the lens looks at now.
      if (renderer && !clouds.ready) { spot.copy(eye.distanceTo(start) < 1200 ? start : eye); drain(whole()) }
      if (dt > 0 && Number.isFinite(dt)) {
        const step = Math.min(dt, .1)
        if (light === 'sunset') {
          sunAge.value = Math.max(sunAge.value, Math.min(evening.latest, sunAge.value + step))
          sunAt(sunAge.value, sun)
          aimAerial(sun, material)
          clouds.light.sun.copy(lift())
          if (hour.follow(sun.y)) { air(); setAerial(look as AerialLook, sun, material, linear()) }
        }
        if (turning && turning.now !== turning.aim) {
          const left = turning.aim - turning.now
          turning.now += Math.sign(left) * Math.min(Math.abs(left), step * turning.pace)
          weather()
        }
        if (turning && turning.fell !== showers.falling) pour()
        if (shower) farLightning(shower.showerAge.value += step, key, flash.value).w *= turning!.now * showers.lightning
        clouds.tick(eye, time.value)
        if (renderer && veil) {
          veil.turn(renderer, step)
          glow!.look(renderer)
        }
      }
      if (night) dress(Math.min(dt, .1))
      else noLight()
      clouds.place(eye, time.value)
    },
    rewindSun() {
      sunAge.value = 0
      if (light !== 'sunset') return
      sunAt(0, sun)
      hour.set(sun.y)
      clouds.light.sun.copy(lift())
      air()
      setAerial(look as AerialLook, sun, material, linear())
    },
    reset(again = false) {
      const moved = again || time.value !== begin
      this.rewindSun()
      time.value = begin
      if (shower) { shower.showerAge.value = 0; flash.value.w = 0 }
      if (turning) {
        const other = turning.now !== turning.first || again
        turning.now = turning.aim = turning.first
        if (other) {
          weather(true)
          clouds.become(mixMood(mood, turning.dry, 1 - turning.first).clouds)
        }
      }
      if (moved) clouds.rewind()
    },
  }
}
