import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gateLift } from './grid-signals'
import type { Glow } from './lamp-field'
import { gateHalfSpan } from './road-surface'
import { mastAt, masts } from './show/start-line'
import type { SkyLight } from './sky'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// Strings of warm bulbs from mast to mast beside the grid and up to the arch.
// They burn from dusk on, and what they throw on the road and the cars goes
// into the map of lamps (lamp-field.ts). By day nobody has hung them yet.

const warm = 0xffb45c, apart = .62, sag = .055
/** How bright the glass is against the white of the picture. */
const glass: Readonly<Record<Exclude<SkyLight, 'day'>, number>> = { sunset: 2.2, rain: 2.4, aurora: 3.4 }

/** The bulbs of one string between two hooks. */
export function strung(a: T.Vector3, b: T.Vector3) {
  const run = a.distanceTo(b), n = Math.max(2, Math.round(run / apart))
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n
    return new T.Vector3().lerpVectors(a, b, f).setY(T.MathUtils.lerp(a.y, b.y, f) - 4 * sag * run * f * (1 - f))
  })
}

export function festoon(track: Track, light: SkyLight): { mesh: T.Mesh, glows: Glow[] } | undefined {
  if (light === 'day') return
  const frame = makeTrackFrame(), up = new T.Vector3(0, 1, 0), way = new T.Vector3(), right = new T.Vector3()
  const parts: T.BufferGeometry[] = [], glows: Glow[] = []
  const dark = new T.Color(0x0b0f14), tone = new T.Color(warm).multiplyScalar(glass[light]), heart = new T.Color(0xffe2b4).multiplyScalar(glass[light] * 1.5)
  const painted = (geometry: T.BufferGeometry, colour: (y: number) => T.Color) => {
    const { position } = geometry.attributes
    geometry.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => colour(position.getY(i)).toArray()).flat(), 3))
    geometry.deleteAttribute('uv')
    geometry.deleteAttribute('normal')
    return geometry
  }
  // A pear of glass that hangs from its cap, whitest round the wire.
  const profile = [[.020, 0], [.022, -.035], [.034, -.060], [.050, -.095], [.047, -.125], [.026, -.150], [0, -.158]].map(([r, y]) => new T.Vector2(r, y))
  const bulb = painted(new T.LatheGeometry(profile, 7), y => y > -.04 ? dark : y > -.07 || y < -.14 ? tone : heart)
  for (const side of [-1, 1]) {
    const hook = (station: number, out: number, high: number, back: number) => {
      track.at(station, frame)
      way.copy(frame.forward).setY(0).normalize().negate()
      right.crossVectors(up, way)
      return frame.position.clone().addScaledVector(right, side * out).addScaledVector(way, back).addScaledVector(up, high)
    }
    const mast = mastAt(track), hooks = masts.map(station => hook(station, mast.out, mast.tall - .06, -.25))
    hooks.push(hook(0, gateHalfSpan(track) - .3, 6.4 + gateLift, -.34))
    for (let i = 1; i < hooks.length; i++) {
      const line = strung(hooks[i - 1], hooks[i])
      parts.push(painted(new T.TubeGeometry(new T.CatmullRomCurve3(line), line.length * 2, .011, 5), () => dark))
      for (const p of line.slice(1, -1)) parts.push(bulb.clone().translate(p.x, p.y, p.z))
      // One light for a few bulbs: from three metres down nobody can tell.
      for (const f of [.25, .75]) {
        const p = line[Math.round(f * (line.length - 1))]
        glows.push({ x: p.x, y: p.y, z: p.z, reach: 7.5, colour: warm, power: 1.15 })
      }
    }
  }
  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshBasicMaterial({ name: 'Festoon', vertexColors: true, toneMapped: false }))
  mesh.name = 'Festoon at the start'
  mesh.castShadow = false
  for (const part of [...parts, bulb]) part.dispose()
  return { mesh, glows }
}
