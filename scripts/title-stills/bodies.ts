// Sun and moon for the Brekka title stills, and the DEM skyline under them:
// tsx scripts/title-stills/bodies.ts <x> <z> <eye m above DEM> <sun|moon> <from ISO> <to ISO> [step min] [march m]
// Prints, for each moment, the body's true bearing and apparent elevation
// (refraction included; the moon topocentric) and the DEM skyline on that
// bearing from the eye, marched in 4 m steps (the season lens's method,
// review-r2 S2-02) with Earth curvature and refraction k = 0.13, so the
// clearance says whether the disc centre stands over the crest.
// Sun: NOAA solar position algorithm. Moon: Paul Schlyter's low-precision
// ephemeris (stjarnhimlen.se/comp/ppcomp.html), about 2' for the moon.
import { elevation } from '../../src/elevation'

export const LAT = 66.0346, LON = -23.6845
const rad = Math.PI / 180, deg = 180 / Math.PI
const norm = (a: number) => ((a % 360) + 360) % 360
const sin = (a: number) => Math.sin(a * rad), cos = (a: number) => Math.cos(a * rad)

// Atmospheric refraction in degrees for an apparent-ish elevation (NOAA).
function refraction(e: number) {
  if (e > 85) return 0
  const t = Math.tan(e * rad)
  const s = e > 5 ? 58.1 / t - .07 / t ** 3 + .000086 / t ** 5
    : e > -.575 ? 1735 + e * (-518.2 + e * (103.4 + e * (-12.79 + e * .711))) : -20.774 / t
  return s / 3600
}
function horizontal(ha: number, dec: number, lat = LAT) {
  const el = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(ha)) * deg
  const az = norm(Math.atan2(sin(ha), cos(ha) * sin(lat) - Math.tan(dec * rad) * cos(lat)) * deg + 180)
  return { az, el }
}

export function sunAt(t: Date) {
  const jd = t.getTime() / 86400000 + 2440587.5, T = (jd - 2451545) / 36525
  const L0 = norm(280.46646 + T * (36000.76983 + T * .0003032))
  const M = 357.52911 + T * (35999.05029 - .0001537 * T)
  const e = .016708634 - T * (.000042037 + .0000001267 * T)
  const C = sin(M) * (1.914602 - T * (.004817 + .000014 * T)) + sin(2 * M) * (.019993 - .000101 * T) + sin(3 * M) * .000289
  const omega = 125.04 - 1934.136 * T
  const lambda = L0 + C - .00569 - .00478 * sin(omega)
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (.00059 - T * .001813))) / 60) / 60 + .00256 * cos(omega)
  const dec = Math.asin(sin(eps) * sin(lambda)) * deg
  const y = Math.tan(eps / 2 * rad) ** 2
  const eot = 4 * deg * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0) - .5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M))
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes() + t.getUTCSeconds() / 60
  const ha = (minutes + eot + 4 * LON) / 4 - 180
  const { az, el } = horizontal(ha, dec)
  return { az, el: el + refraction(el), geometric: el, diameter: .533 }
}

export function moonAt(t: Date) {
  const d = t.getTime() / 86400000 + 2440587.5 - 2451543.5
  const N = norm(125.1228 - .0529538083 * d), i = 5.1454, w = norm(318.0634 + .1643573223 * d)
  const a = 60.2666, e = .0549, M = norm(115.3654 + 13.0649929509 * d)
  const ws = 282.9404 + 4.70935e-5 * d, Ms = norm(356.047 + .9856002585 * d), Ls = norm(ws + Ms)
  let E = M + deg * e * sin(M) * (1 + e * cos(M))
  for (let k = 0; k < 8; k++) E = E - (E - deg * e * sin(E) - M) / (1 - e * cos(E))
  const xv = a * (cos(E) - e), yv = a * Math.sqrt(1 - e * e) * sin(E)
  const v = Math.atan2(yv, xv) * deg
  let r = Math.hypot(xv, yv)
  const xh = r * (cos(N) * cos(v + w) - sin(N) * sin(v + w) * cos(i))
  const yh = r * (sin(N) * cos(v + w) + cos(N) * sin(v + w) * cos(i))
  const zh = r * sin(v + w) * sin(i)
  let lon = Math.atan2(yh, xh) * deg, lat = Math.atan2(zh, Math.hypot(xh, yh)) * deg
  const Lm = N + w + M, D = Lm - Ls, F = Lm - N
  lon += -1.274 * sin(M - 2 * D) + .658 * sin(2 * D) - .186 * sin(Ms) - .059 * sin(2 * M - 2 * D) - .057 * sin(M - 2 * D + Ms)
    + .053 * sin(M + 2 * D) + .046 * sin(2 * D - Ms) + .041 * sin(M - Ms) - .035 * sin(D) - .031 * sin(M + Ms)
    - .015 * sin(2 * F - 2 * D) + .011 * sin(M - 4 * D)
  lat += -.173 * sin(F - 2 * D) - .055 * sin(M - F - 2 * D) - .046 * sin(M + F - 2 * D) + .033 * sin(F + 2 * D) + .017 * sin(2 * M + F)
  r += -.58 * cos(M - 2 * D) - .46 * cos(2 * D)
  const ecl = 23.4393 - 3.563e-7 * d
  const xg = r * cos(lon) * cos(lat), yg = r * sin(lon) * cos(lat), zg = r * sin(lat)
  const ye = yg * cos(ecl) - zg * sin(ecl), ze = yg * sin(ecl) + zg * cos(ecl)
  const ra = norm(Math.atan2(ye, xg) * deg), dec = Math.atan2(ze, Math.hypot(xg, ye)) * deg
  const ut = (t.getTime() / 3600000) % 24
  const ha = norm(Ls + 180 + ut * 15 + LON - ra)
  // Topocentric correction (parallax), then refraction.
  const par = Math.asin(1 / r) * deg, gclat = LAT - .1924 * sin(2 * LAT), rho = .99833 + .00167 * cos(2 * LAT)
  const g = Math.atan(Math.tan(gclat * rad) / cos(ha)) * deg
  const topHa = ha + par * rho * cos(gclat) * sin(ha) / cos(dec)
  const topDec = dec - par * rho * sin(gclat) * sin(g - dec) / sin(g)
  const { az, el } = horizontal(topHa, topDec)
  // Elongation from the sun gives the lit fraction.
  const slon = norm(Ls + 1.915 * sin(Ms) + .02 * sin(2 * Ms))
  const elong = Math.acos(cos(slon - lon) * cos(lat)) * deg
  // Distance from the observer (Earth radii) for the drawn disc's size.
  const near = Math.sqrt(r * r - 2 * r * sin(el + par * cos(el)) + 1)
  return { az, el: el + refraction(el), geometric: el, lit: (1 + cos(180 - elong)) / 2, diameter: 2 * Math.asin(.2725 / near) * deg }
}

// Frame metres (x east, z south) from 66.0346 N, 23.6845 W, as poses.json.
const toLL = (x: number, z: number) => [LAT - z / 111500, LON + x / 45400]
export const dem = (x: number, z: number) => { const [la, lo] = toLL(x, z); return elevation(la, lo) }
// Highest DEM angle on a bearing from an eye h metres above the DEM at (x, z).
export function skyline(x: number, z: number, h: number, bearing: number, step = 4, max = 16000) {
  const e0 = dem(x, z) + h, s = sin(bearing), c = -cos(bearing)
  let best = -90, at = 0
  for (let d = step; d < max; d += step) {
    const [la, lo] = toLL(x + s * d, z + c * d)
    if (la < 65.97 || la > 66.11 || lo < -23.83 || lo > -23.55) break
    const a = Math.atan2(dem(x + s * d, z + c * d) - d * d * (1 - .13) / 12742000 - e0, d) * deg
    if (a > best) { best = a; at = d }
  }
  return { angle: best, dist: at, eye: e0 }
}

if (process.argv[1]?.endsWith('bodies.ts')) {
  const [xs, zs, hs, body, from, to, stepArg, marchArg] = process.argv.slice(2)
  const [x, z, h] = [xs, zs, hs].map(Number), step = Number(stepArg ?? 1), march = Number(marchArg ?? 4)
  const at = body === 'moon' ? moonAt : sunAt
  const rows = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += step * 60000) {
    const p = at(new Date(t)), sky = skyline(x, z, h, p.az, march)
    rows.push({ utc: new Date(t).toISOString().slice(0, 16), az: +p.az.toFixed(2), el: +p.el.toFixed(2), skyline: +sky.angle.toFixed(2),
      crestDist: Math.round(sky.dist), clearance: +(p.el - sky.angle).toFixed(2), diameter: +p.diameter.toFixed(3), ...('lit' in p && { lit: +(p.lit as number).toFixed(3) }) })
  }
  console.log(JSON.stringify({ eye: [x, z, h], body, march, rows }))
}
