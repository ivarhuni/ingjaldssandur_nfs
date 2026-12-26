import * as T from 'three'
import type { Roof } from '../../item-models/rack'

// The Christmas tree on its way home: a spruce of 1.9 metres, lying along the
// roof with its foot forward, pressed flat under two straps, with the snow of
// the heath still on it. One mesh. It is laid on the roof as that roof really
// is, so nothing of it goes through the paint.

const lot = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }
const long = 1.9

export function spruce(roof: Roof | undefined, height: number) {
  const top = (x: number, z: number) => { const y = roof?.at(x, z) ?? -Infinity; return y > height - .5 ? y : height - .05 }
  // Where the roof ends over the rear glass.
  let edge = 1.2
  if (roof) for (let z = 1.9; z > .4; z -= .02) if (roof.at(0, z) > height - .16) { edge = z; break }
  const tip = edge + .2, foot = tip - long, straps = [foot + .52, foot + 1.22]
  const press = (z: number) => 1 - .2 * straps.reduce((n, s) => n + Math.exp(-(((z - s) / .085) ** 2)), 0)
  const wide = (t: number) => .455 * (1 - t) ** .72 + .022, high = (t: number) => .40 * (1 - t) ** .7 + .045
  const along = (t: number) => foot + .15 + t * (long - .15)

  const xyz: number[] = [], normal: number[] = [], rgb: number[] = [], index: number[] = []
  const tint = new T.Color(), white = new T.Color(0xdfe9f6), n = new T.Vector3()
  /** Every corner stands on the roof or above it. */
  const corner = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    xyz.push(x, Math.max(y, top(x, z) + .014), z)
    n.set(nx, ny, nz).normalize()
    normal.push(n.x, n.y, n.z)
    rgb.push(tint.r, tint.g, tint.b)
    return xyz.length / 3 - 1
  }
  const green = [0x255438, 0x2f6a3f, 0x3a7a49, 0x2a6247, 0x46874c].map(c => new T.Color(c))

  // The trunk, with its pale cut end.
  const sides = 9
  for (let row = 0; row < 2; row++) for (let i = 0; i <= sides; i++) {
    const a = i / sides * 2 * Math.PI, r = row ? .016 : .036, z = row ? along(.8) : foot, y = top(0, Math.max(z, foot + .2)) + .12
    tint.setHex(0x4a3626)
    corner(Math.cos(a) * r, y + Math.sin(a) * r, z, Math.cos(a), Math.sin(a), 0)
  }
  for (let i = 0; i < sides; i++) index.push(i, i + sides + 1, i + 1, i + 1, i + sides + 1, i + sides + 2)
  tint.setHex(0xc79f68)
  const heart = corner(0, top(0, foot + .2) + .12, foot - .002, 0, 0, -1)
  for (let i = 0; i <= sides; i++) { const a = i / sides * 2 * Math.PI; corner(Math.cos(a) * .036, top(0, foot + .2) + .12 + Math.sin(a) * .036, foot - .001, 0, 0, -1) }
  for (let i = 0; i < sides; i++) index.push(heart, heart + 2 + i, heart + 1 + i)

  // The boughs: laid toward the tip, each a spine with twigs to both sides.
  const boughs = 250, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), spine = new T.Vector3(), side = new T.Vector3(), out = new T.Vector3(), p = new T.Vector3()
  for (let i = 0; i < boughs; i++) {
    const t = ((i + .5) / boughs) ** 1.12 * .985, turn = i * 2.39996 + .5 * lot(i), cs = Math.cos(turn), sn = Math.sin(turn)
    const z = along(t), ground = top(0, Math.min(edge, Math.max(z, foot + .2))), lie = .12 * (1 - t) + .03, reach = .86 + .2 * lot(i + 40)
    const zEnd = Math.min(tip, z + .15 + .17 * (1 - t) + .05 * lot(i + 9)), squeeze = press(zEnd), tEnd = T.MathUtils.clamp((zEnd - along(0)) / (long - .15), 0, 1)
    a.set(0, ground + lie, z)
    // The outline it may fill at its end, no wider than the tree is there.
    const w = (wide(tEnd) * .55 + wide(t) * .45) * squeeze * reach, h = (high(tEnd) * .5 + high(t) * .5) * squeeze * reach
    c.set(cs * w, sn > 0 ? ground + lie + sn * Math.max(.02, h - lie) : ground + lie * (1 + sn * .95), zEnd)
    b.copy(a).lerp(c, .55); b.x += cs * w * .16; b.y += sn > 0 ? sn * h * .16 : -.012
    out.set(cs, sn * .9 + .35, .25).normalize()
    const base = green[Math.floor(lot(i + 3) * green.length)], loaded = sn > .15 && lot(i + 71) < .8 ? T.MathUtils.smoothstep(sn, .15, .8) : 0
    const steps = 6
    for (let k = 0; k < steps; k++) {
      const u = (k + .4) / steps, v = 1 - u
      p.copy(a).multiplyScalar(v * v).addScaledVector(b, 2 * u * v).addScaledVector(c, u * u)
      spine.copy(b).sub(a).multiplyScalar(v).addScaledVector(c, u).addScaledVector(b, -u).normalize()
      side.crossVectors(spine, out).normalize()
      const twig = (.115 - .055 * u) * (.75 + .5 * lot(i * 7 + k)) * (.55 + .45 * (1 - t))
      for (const s of [-1, 1]) {
        const lean = .75 + .3 * lot(i * 5 + k + s), snow = loaded * (lot(i * 13 + k * 3 + s) < .62 ? .55 + .45 * u : .08), dark = .42 + .58 * u
        const nx = out.x + side.x * s * .4, ny = out.y + .15, nz = out.z
        tint.copy(base).multiplyScalar(dark).lerp(white, snow * .6)
        const p0 = corner(p.x, p.y, p.z, nx, ny, nz), p1 = corner(p.x + spine.x * .045, p.y + spine.y * .045 + .004, p.z + spine.z * .045, nx, ny, nz)
        tint.copy(base).multiplyScalar(dark * 1.25).lerp(white, snow)
        const e = corner(p.x + side.x * s * twig + spine.x * twig * lean, p.y + side.y * s * twig + spine.y * twig * lean - .008, p.z + side.z * s * twig + spine.z * twig * lean, nx, ny, nz)
        index.push(p0, p1, e)
        // A second, shorter one between, so that it is thick and not a comb.
        const f = corner(p.x + side.x * s * twig * .62 + spine.x * twig * 1.25, p.y + side.y * s * twig * .62 + spine.y * twig * 1.25 + .012, p.z + side.z * s * twig * .62 + spine.z * twig * 1.25, nx, ny, nz)
        index.push(p1, f, e)
      }
    }
  }
  // Snow that has settled along the upper side, in low cushions between the straps.
  for (let i = 0; i < 26; i++) {
    const t = .28 + .58 * lot(i + 300), z = along(t), x = (lot(i + 340) - .5) * wide(t) * 1.1, squeeze = press(z)
    if (squeeze < .9) continue
    const y = top(0, Math.min(edge, z)) + high(t) * squeeze * .86 * Math.sqrt(Math.max(.1, 1 - (x / wide(t)) ** 2)), rx = .05 + .055 * lot(i + 360), rz = .07 + .08 * lot(i + 380), ry = .022 + .016 * lot(i + 390)
    tint.copy(white).multiplyScalar(.94 + .06 * lot(i))
    const middle = corner(x, y + ry, z, 0, 1, 0), ring = 9
    for (let row = 1; row <= 2; row++) for (let k = 0; k < ring; k++) {
      const at = k / ring * 2 * Math.PI, r = row / 2 * (1 + .18 * Math.sin(3 * at + i))
      corner(x + Math.cos(at) * rx * r, y + (row === 1 ? ry * .72 : -.012), z + Math.sin(at) * rz * r, Math.cos(at) * r, 1.4 - .6 * r, Math.sin(at) * r)
    }
    for (let k = 0; k < ring; k++) {
      const q = (k + 1) % ring
      index.push(middle, middle + 1 + q, middle + 1 + k, middle + 1 + k, middle + 1 + q, middle + 1 + ring + k, middle + 1 + q, middle + 1 + ring + q, middle + 1 + ring + k)
    }
  }
  // Two dark straps, tight over the boughs and down to the edges of the roof.
  tint.setHex(0x15171b)
  for (const z of straps) {
    const t = T.MathUtils.clamp((z - along(0)) / (long - .15), 0, 1), w = wide(t) * press(z) * 1.03, h = high(t) * press(z) * 1.04, points: [number, number][] = [[-.6, top(-.6, z) + .012]]
    for (let k = 0; k <= 14; k++) { const at = Math.PI - k / 14 * Math.PI; points.push([Math.cos(at) * w, top(0, z) + .03 + Math.sin(at) ** .72 * h]) }
    points.push([.6, top(.6, z) + .012])
    points.forEach(([x, y], k) => {
      const [px, py] = points[Math.max(0, k - 1)], [qx, qy] = points[Math.min(points.length - 1, k + 1)], nx = -(qy - py), ny = qx - px
      const one = corner(x, y, z - .021, nx, ny, 0)
      corner(x, y, z + .021, nx, ny, 0)
      if (k) index.push(one - 2, one, one - 1, one - 1, one, one + 1)
    })
  }

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geometry.setIndex(index)
  geometry.translate(0, 0, -foot)
  const mesh = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }))
  mesh.name = 'Heim fyrir jól · the tree'
  mesh.position.z = foot
  let nod = 0, push = 0
  return {
    mesh, foot, tip, edge,
    /** A drift under the wheels: it lifts a hand's breadth at the tip and settles. It never goes down into the roof. */
    knock(much: number) { push += much },
    update(dt: number) {
      for (let left = Math.min(dt, .1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); push += (-nod * 90 - push * 9) * h; nod += push * h }
      mesh.rotation.x = -Math.min(.035, Math.abs(nod))
    },
    dispose() { geometry.dispose(); mesh.material.dispose() },
  }
}
