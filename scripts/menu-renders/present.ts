import * as T from 'three'

// A present for the results: the open box in two halves, so that what is in it can rise between them, and its lid with the bow.
const paper = () => {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  c.fillStyle = '#d63413'; c.fillRect(0, 0, 512, 512)
  // Spring blossoms, the cup's own flower.
  const flower = (x: number, y: number, r: number, turn: number) => {
    c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = '#ffd9c4'
    for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.beginPath(); c.ellipse(0, -r * .62, r * .33, r * .5, 0, 0, 7); c.fill() }
    c.fillStyle = '#ffca47'; c.beginPath(); c.arc(0, 0, r * .3, 0, 7); c.fill(); c.restore()
  }
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) flower(x * 128 + (y % 2) * 64, y * 128, 25, x + y * 2)
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8
  return map
}

export function present(part: 'back' | 'front' | 'lid') {
  const root = new T.Group(), wrap = new T.MeshPhysicalMaterial({ map: paper(), roughness: .34, clearcoat: .7, clearcoatRoughness: .16 })
  // The cut edges are red without flowers: the print would be squeezed into stripes there.
  const edge = new T.MeshPhysicalMaterial({ color: 0xd63413, roughness: .34, clearcoat: .7, clearcoatRoughness: .16 }), card = new T.MeshStandardMaterial({ color: 0x3a1410, roughness: .9 }), satin = new T.MeshPhysicalMaterial({ color: 0x0f8fa6, roughness: .36, sheen: 1, sheenColor: new T.Color(0xd8fbff), sheenRoughness: .35, clearcoat: .3, side: T.DoubleSide })
  const add = (g: T.BufferGeometry, m: T.Material | T.Material[], at: number[], turn = 0) => { const mesh = new T.Mesh(g, m); mesh.position.set(at[0], at[1], at[2]); mesh.rotation.y = turn; root.add(mesh); return mesh }
  const side = 1, high = .86, thick = .035
  // Paper outside, plain card inside. Every wall stands with its outside along +z before it is turned.
  const wall = (turn: number) => {
    // Two of them stand between the other two: no paper lies in the plane of another.
    const g = new T.BoxGeometry(Math.abs(Math.sin(turn)) > .5 ? side - 2 * thick : side, high, thick), at = side / 2 - thick / 2
    add(g, [edge, edge, edge, card, wrap, card], [Math.sin(turn) * at, high / 2, Math.cos(turn) * at], turn)
    add(new T.BoxGeometry(.2, high + .004, .012), satin, [Math.sin(turn) * (side / 2 + .004), high / 2, Math.cos(turn) * (side / 2 + .004)], turn)
  }
  if (part === 'front') { wall(0); wall(Math.PI / 2) }
  if (part === 'back') { wall(Math.PI); wall(-Math.PI / 2); add(new T.BoxGeometry(side, .03, side), card, [0, .015, 0]) }
  if (part === 'lid') {
    const w = side + .1, top = high + .1
    add(new T.BoxGeometry(w, .24, w), wrap, [0, top, 0])
    for (const turn of [0, Math.PI / 2]) add(new T.BoxGeometry(.2, .252, w + .016), satin, [0, top, 0], turn)
    // Two loops, two tails and the knot.
    const loop = (way: number, turn: number) => {
      const line = (k: number) => { const s = new T.Path(); s.moveTo(0, 0); s.bezierCurveTo(.16 * k, .34 * k + .02, .6 * k, .46 * k, .62 * k, .2 * k + .02); s.bezierCurveTo(.62 * k, -.02 * k, .22 * k, -.04, 0, 0); return s.getPoints(40) }
      const shape = new T.Shape(line(1)); shape.holes.push(new T.Path(line(.9).map(p => p.multiplyScalar(.97).add(new T.Vector2(.018, .012))).reverse()))
      const g = new T.ExtrudeGeometry(shape, { depth: .2, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 40 })
      g.translate(0, 0, -.1); if (way < 0) g.rotateY(Math.PI)
      add(g, satin, [0, top + .13, 0], turn)
    }
    loop(1, .5); loop(-1, .5)
    const knot = add(new T.SphereGeometry(.12, 32, 20), satin, [0, top + .17, 0]); knot.scale.set(1.1, .8, 1.1)
    for (const [turn, reach] of [[1.45, .46], [-.55, .42]]) {
      const g = new T.PlaneGeometry(reach, .19, 24, 1), p = g.attributes.position
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + reach / 2, y = p.getY(i); p.setXYZ(i, x + (Math.abs(y) < .01 ? 0 : 0), .1 * Math.sin(x * 7) * (1 - x) + .02, y) }
      g.computeVertexNormals(); add(g, satin, [0, top + .13, 0], turn)
    }
  }
  root.rotation.y = -.62
  const holder = new T.Group(); holder.add(root)
  return holder
}
