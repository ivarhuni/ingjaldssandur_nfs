// The survey gives a river as straight lines between corners. Water does not turn a corner: it rounds it, digs a wider pool
// along the outside and lays a point of gravel on the inside. This bends the surveyed line by less than its new pool is wide, and
// nowhere near a road, a bridge, a ford or a place where somebody has something to do: there everything keeps its place to the millimetre.

export type Bend = { x: number, y: number, z: number, width: number, /** How sharply it turns, 0 to 1 either way: above 0 the inside lies where dx * z - dz * x is above 0. */ turn: number }

/** The most the middle of a river leaves the survey, and how much wider than usual its widest pool is, both in half widths. */
export const strays = 1.3, widest = 1.42
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const noise = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
const sway = (at: number, seed: number) => { const i = Math.floor(at), f = at - i, u = f * f * (3 - 2 * f); return 2 * (noise(i + seed) * (1 - u) + noise(i + 1 + seed) * u) - 1 }

/** The line of one river, a point for every point of the survey. free: how far a place may change, 0 not at all. */
export function roundCourse(survey: readonly { x: number, y: number, z: number }[], width: number, free: (x: number, z: number) => number, rounds = 8): Bend[] {
  const n = survey.length, loose = survey.map((p, i) => i && i < n - 1 ? free(p.x, p.z) : 0)
  // Whoever is loose leans on his neighbours, and never pulls one that is held.
  let line = survey.map(p => ({ x: p.x, z: p.z }))
  // The limit is asked every time round: a corner that may go no farther hands the rest of its turn to the water before and after it.
  const most = strays * width
  for (let round = 0; round < rounds; round++) line = line.map((p, i) => {
    if (!loose[i]) return p
    const s = survey[i], a = line[i - 1], b = line[i + 1], k = .5 * loose[i]
    const x = p.x + k * ((a.x + b.x) / 2 - p.x) - s.x, z = p.z + k * ((a.z + b.z) / 2 - p.z) - s.z, far = Math.hypot(x, z), back = far > most ? most / far : 1
    return { x: s.x + back * x, z: s.z + back * z }
  })
  let turns = line.map((p, i) => {
    if (!i || i === n - 1) return 0
    const a = line[i - 1], b = line[i + 1], ax = p.x - a.x, az = p.z - a.z, bx = b.x - p.x, bz = b.z - p.z, l = Math.hypot(ax, az), m = Math.hypot(bx, bz)
    return (ax * bz - az * bx) / Math.max(.01, l * m * (l + m) / 2)
  })
  const soften = (list: number[], rounds: number) => { for (let r = 0; r < rounds; r++) list = list.map((v, i) => i && i < n - 1 ? (list[i - 1] + 2 * v + list[i + 1]) / 4 : v); return list }
  turns = soften(turns, 3)
  let far = 0
  const wide = soften(line.map((p, i) => {
    if (i) far += Math.hypot(p.x - line[i - 1].x, p.z - line[i - 1].z)
    const pool = smooth(.006, .036, Math.abs(turns[i]))
    return 1 + (.36 * pool - .10 * (1 - pool) + .13 * sway(far / 46, 17)) * loose[i]
  }), 3)
  return line.map((p, i) => {
    const held = loose[i] ? 1 : 0
    return { x: p.x, y: survey[i].y, z: p.z, width: width * (held ? Math.min(widest, wide[i]) : 1), turn: Math.sign(turns[i]) * smooth(.006, .036, Math.abs(turns[i])) * loose[i] + 0 }
  })
}
