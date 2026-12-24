import * as T from 'three'

// The Spring Blossom Cup: a flower of six petals opens on a stem with two
// leaves for handles, over columns of basalt with the road's number on a plate.
const metals = {
  gold: { color: 0xffbf3f, roughness: .13, deep: 0xb86a08 },
  silver: { color: 0xe3ebf2, roughness: .14, deep: 0x7f93a6 },
  bronze: { color: 0xd98a52, roughness: .2, deep: 0x7a3a17 },
} as const
export type Metal = keyof typeof metals

/** A closed skin over (height share, turn), outside and inside, with a real edge. */
function petals(profile: (u: number) => [number, number], open: (u: number) => number, thick: number) {
  const U = 72, V = 192, at: number[] = [], index: number[] = []
  const rows: [number, number, number][] = []
  for (let i = 0; i <= U; i++) rows.push([i / U, 0, 0])
  for (let i = U; i >= 0; i--) rows.push([i / U, thick, 1])
  for (const [u, inward, inside] of rows) for (let j = 0; j <= V; j++) {
    const a = j / V * Math.PI * 2, [r, y] = profile(u), k = open(u)
    // A petal is round at its middle, and folds in where it meets the next.
    const wave = Math.abs(Math.cos(3 * a)), fold = (1 - wave) ** 2.2, rim = k * k
    const radius = Math.max(.001, r * (1 + .1 * k * wave - (.05 + .13 * k) * fold) - inward)
    at.push(Math.cos(a) * radius, y + rim * (.16 * wave - .2 * fold) - (inside ? 0 : 0), Math.sin(a) * radius)
  }
  const w = V + 1
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < V; j++) { const p = i * w + j; index.push(p, p + w, p + 1, p + 1, p + w, p + w + 1) }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  return shape
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const lathe = (points: number[][]) => new T.LatheGeometry(new T.SplineCurve(points.map(p => new T.Vector2(p[0], p[1]))).getPoints(90), 96)

function plate(text: string) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 256)
  c.lineWidth = 12; c.strokeStyle = '#4a2a06'; c.strokeRect(20, 20, 472, 216)
  c.fillStyle = '#3a1f04'; c.font = 'italic 900 176px "Barlow Condensed", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 250, 138)
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
  return map
}

export function trophy(name: string) {
  const look = metals[name as Metal] ?? metals.gold, root = new T.Group()
  const metal = new T.MeshPhysicalMaterial({ color: look.color, metalness: 1, roughness: look.roughness, clearcoat: .6, clearcoatRoughness: .08, side: T.DoubleSide })
  const satin = new T.MeshStandardMaterial({ color: look.color, metalness: 1, roughness: .38, side: T.DoubleSide })
  const add = (g: T.BufferGeometry, m: T.Material, parent: T.Object3D = root) => { const mesh = new T.Mesh(g, m); parent.add(mesh); return mesh }

  // Basalt: seven hexagonal columns, broken off at different heights.
  const stone = new T.MeshPhysicalMaterial({ color: 0x11161d, roughness: .78, metalness: 0, clearcoat: .22, clearcoatRoughness: .4, flatShading: true })
  const column = (x: number, z: number, top: number, r = .245) => { const g = new T.CylinderGeometry(r * .97, r, top, 6, 1); g.translate(x, top / 2, z); g.computeVertexNormals(); add(g, stone) }
  column(0, 0, .5)
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; column(Math.cos(a) * .425, Math.sin(a) * .425, [.36, .30, .4, .42, .46, .38][i]) }
  const board = add(new T.BoxGeometry(.46, .23, .03), new T.MeshStandardMaterial({ color: look.color, metalness: .85, roughness: .28, map: plate('624') }))
  board.position.set(0, .16, .655); board.rotation.x = -.06

  // Foot, stem and the knot under the flower.
  add(lathe([[.36, .5], [.37, .53], [.33, .57], [.2, .62], [.11, .74], [.085, .92], [.1, 1.04], [.15, 1.09], [.165, 1.13], [.14, 1.17], [.1, 1.2], [.13, 1.25]]), metal)
  for (const y of [.585, 1.13]) { const ring = add(new T.TorusGeometry(y > 1 ? .168 : .315, .018, 16, 96), satin); ring.rotation.x = Math.PI / 2; ring.position.y = y }

  // The flower. Its six petals bend outwards at the lip.
  const side = new T.SplineCurve([[.09, 0], [.3, .05], [.5, .2], [.585, .42], [.58, .62], [.6, .8], [.72, .97]].map(p => new T.Vector2(p[0], p[1])))
  const spot2 = new T.Vector2(), bowl = (u: number): [number, number] => { side.getPoint(u, spot2); return [spot2.x, 1.22 + spot2.y] }
  add(petals(bowl, u => Math.max(0, (u - .12) / .88) ** 1.15, .028), metal)
  // Sepals hold it from below, in satin.
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6, leaf = new T.Shape()
    leaf.moveTo(-.07, 0); leaf.quadraticCurveTo(-.13, .22, 0, .46); leaf.quadraticCurveTo(.13, .22, .07, 0)
    const g = new T.ExtrudeGeometry(leaf, { depth: .014, bevelEnabled: true, bevelSize: .012, bevelThickness: .01, bevelSegments: 3, curveSegments: 20 }), p = g.attributes.position
    // Bend it round the bowl.
    for (let k = 0; k < p.count; k++) { const y = p.getY(k), [r] = bowl(Math.min(1, .02 + y * 1.02)), [, h] = bowl(Math.min(1, .02 + y * 1.02)); const across = p.getX(k) / Math.max(.2, r); p.setXYZ(k, Math.sin(across) * (r + .022 + p.getZ(k)), h, Math.cos(across) * (r + .022 + p.getZ(k))) }
    g.computeVertexNormals(); g.rotateY(a + Math.PI / 6)
    add(g, satin)
  }
  // Stamens: small pearls of the same metal above the heart.
  const pearl = new T.SphereGeometry(.05, 24, 18)
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 6, m = add(pearl, metal); m.position.set(i === 6 ? 0 : Math.cos(a) * .15, i === 6 ? 2.02 : 1.95, i === 6 ? 0 : Math.sin(a) * .15); const s = add(new T.CylinderGeometry(.011, .011, .7, 10), satin); s.position.copy(m.position).setY(m.position.y - .35) }

  // Two leaves on long stalks for handles.
  for (const way of [-1, 1]) {
    const path = new T.CatmullRomCurve3([[.1, 1.0], [.42, 1.04], [.86, 1.3], [1.0, 1.7], [.86, 1.94], [.6, 1.86]].map(([x, y]) => new T.Vector3(x * way, y, 0)))
    const g = new T.TubeGeometry(path, 90, .036, 18), p = g.attributes.position, spot = new T.Vector3()
    for (let i = 0; i <= 90; i++) { path.getPointAt(i / 90, spot); const f = 1.25 - .75 * (i / 90); for (let j = 0; j <= 18; j++) { const k = i * 19 + j; p.setXYZ(k, spot.x + (p.getX(k) - spot.x) * f, spot.y + (p.getY(k) - spot.y) * f, spot.z + (p.getZ(k) - spot.z) * f) } }
    g.computeVertexNormals(); add(g, metal)
    const leaf = new T.SphereGeometry(1, 40, 24), q = leaf.attributes.position
    for (let k = 0; k < q.count; k++) { const x = q.getX(k), y = q.getY(k), z = q.getZ(k); q.setXYZ(k, x * .3 * (1 - .28 * x), y * .035 + .07 * (x * x) - .05 * Math.abs(z) , z * .13 * (1 - x * .35) * Math.sqrt(Math.max(0, 1 - x * x * .4))) }
    leaf.computeVertexNormals()
    const m = add(leaf, metal); m.position.set(way * 1.09, 1.62, 0); m.rotation.set(0, way > 0 ? 0 : Math.PI, 1.05)
  }
  return root
}
