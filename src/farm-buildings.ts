import { lamp } from './farm-props'
import { saebolHouse } from './saebol-house'
import { saebolSouth } from './saebol-south'
import { saebolWest } from './saebol-west'
import { homestead } from './farm-houses'
import { buildingModel, standBarn, standFarm } from './farm-stand'
import { brekkaDetail, brekkaGreen } from './brekka-detail'
import type { Frame } from './farm-kit'
import { icelandicFlag } from './farm-flag'

const chalk = 0xfff9e9, stone = 0x818990, eaves = 0x313e49, zinc = 0x7e9297
const claret = 0x87342c, warm = 0xffbf6a, dark = 0x172936
const sides = [-1, 1]

function shell(p: Frame, w: number, d: number, h: number, rise: number,
  wall: number, roof: number, style: 'gable' | 'hip' | 'hall' = 'gable') {
  if (style === 'hall') {
    p.shade(w + 4, d + 4, .76)
    p.box(0x66675f, 0, -3.055, 0, w + .16, 6.4, d + .16)
  } else {
    p.shade(w + 4, d + 4)
    p.box(stone, 0, -2.85, 0, w + .14, 6.4, d + .14)
  }
  p.box(wall, 0, (h + .32) / 2, 0, w, h - .32, d)
  if (style === 'hip') {
    p.box(eaves, 0, h - .06, 0, w + .32, .16, d + .28)
    p.shape('hip', roof, 0, h + rise / 2, 0, w + .46, rise, d + .46)
    p.box(roof, 0, h + rise, 0, .17, .13, d * .45)
    for (const i of sides) for (const j of sides) {
      p.beam(roof, [0, h + rise, j * (d + .46) * .215], [i * (w + .46) / 2, h, j * (d + .46) / 2], .097)
    }
    return
  }
  p.shape('gable', wall, 0, h, 0, w, rise, d)
  const angle = Math.atan2(rise, w / 2)
  const length = Math.hypot(w / 2, rise) + .36
  const center = length / 2 - .04
  for (const s of sides) {
    if (style === 'hall') {
      // The shaded return stops above the two high north windows.
      p.box(0xa0a49e, s * (w / 2 + .018), h - .175, 0, .074, .33, d - .04)
      p.box(eaves, s * (w / 2 + .08), h - .096, 0, .18, .232, d + .28)
    } else p.box(eaves, s * (w / 2 + .08), h - .06, 0, .18, .16, d + .28)
    const x = s * center * Math.cos(angle)
    const y = h + rise - center * Math.sin(angle) + .07
    p.box(roof, x, y, 0, length, .17, d + .46, -s * angle)
    for (const j of sides) {
      // Grow the hall's verge board inward along the roof normal.
      const z = j * (d / 2 + .23)
      if (style === 'hall') p.box(0x747976, x - s * .019, y - .055, z, length, .29, .085, -s * angle)
      else p.box(wall, x, y - .025, z, length, .22, .085, -s * angle)
    }
    // Raised seams on folded metal roof panels.
    const count = Math.ceil(d / .92)
    for (let i = 1; i < count; i++) {
      p.box(roof, x, y + .09, (i / count - .5) * d, length, .052, .044, -s * angle)
    }
  }
  p.box(roof, 0, h + rise + .16, 0, .2, .1, d + .46)
}

// The family photos and docs/brekka-reference.md guide the painted house,
// hip and asymmetric openings. Heights and joinery are estimates in metres.
function brekkaHouse(p: Frame, w: number, d: number) {
  const h = 5.35, rise = 1.27, white = 0xf3f6f1, trim = 0xe8eeea
  const a = (w + .46) / 2, b = (d + .46) / 2, ridge = b * .43
  shell(p, w, d, h, rise, white, brekkaGreen, 'hip')
  const detail = brekkaDetail(p, w, d, h, rise)

  // Layer the fascia, shadow under the soffit and the folded metal drip edge.
  p.box(0xc9d3d3, 0, h - .28, 0, w + .196, .21, d + .196)
  p.box(0x899c9d, 0, h - .255, 0, w + .35, .094, d + .36)
  p.box(white, 0, h - .12, 0, w + .43, .273, d + .44)
  p.box(0x9bb6ad, 0, h - .022, 0, w + .472, .038, d + .472)
  p.box(0x52866c, 0, h + .022, 0, w + .51, .051, d + .51)
  p.box(0xd9dfdb, 0, .302, 0, w + .202, .068, d + .202)

  // Hip caps, rainwater heads and downpipes follow the lowered eaves.
  const cap = 0x99c6a2
  p.box(cap, 0, h + rise + .055, 0, .185, .052, ridge * 2 + .11)
  for (const side of sides) {
    for (const end of sides) {
      p.beam(cap, [side * a * .01, h + rise + .049, end * ridge],
        [side * a, h + .052, end * b], .081)
      const x = side * (w / 2 + .149), z = end * (d / 2 - .15)
      p.box(trim, x, h/2, z, .108, h-.55, .11)
      p.beam(trim, [x,h-.29,z], [x+.066*side,h-.11,z], .117)
      p.box(zinc,x+.064*side,h-.071,z,.148,.086,.17)
      p.beam(zinc, [x, .32, z], [x + .21 * side, .18, z], .107)
      for (const y of [.51, h/2, h-.5]) p.box(zinc, x, y, z, .149, .06, .142)
    }
  }

  function sash(f: Frame, width: number, height: number, tint: number, transom: boolean) {
    const x = width / 2, y = height / 2
    // Give the backing the full depth of the window well, sunk into the
    // house. Even the narrow lights then survive the 624 skyline cull.
    // The near glass sits 48 mm behind the face of the render.
    f.box(0x283b42, 0, 0, .008, width + .124, height + .15, .014)
    f.shape(tint ? 'pane' : 'box', tint || 0x1b3041, 0, 0, -.182, width - .05, height - .05, .42)
    detail.glass(f.at(0,0,.037), width - .05, height - .05, tint)
    if (tint) f.shape('halo', 0xb67849, 0, 0, .167, width * 2.66, height * 2.62, 1)

    // Outer weather strip over the render, recessed returns and a
    // shadowed rubber rebate. Project the lower sill beyond the reveals.
    for (const side of sides) {
      f.box(0xd6dedb, side * (x+.042), 0, .063, .107, height+.164, .11)
      f.box(white, side * (x+.067), 0, .115, .064, height+.173, .049)
      f.box(0x34434a, side * (x-.019), 0, .039, .019, height-.022, .037)
      f.box(trim, 0, side * (y+.031), .058, width-.025, .085, .114)
    }
    f.box(white, 0, y+.061, .119, width+.195, .068, .052)
    if (width > .8) f.box(trim, width * (transom ? .04 : .205), 0, .067, .043, height-.019, .074)
    if (transom) f.box(trim, 0, height*.23, .071, width-.018, .047, .074)
    f.box(0x7d9091, 0, -y-.102, .121, width+.163, .065, .185)
    f.shape('box', trim, 0, -y-.048, .142, width+.215, .063, .226, 0, .091)
    f.box(0xc1cdca, 0, -y-.073, .248, width+.217, .044, .025)
  }

  // The door lights are part of the leaves, separate from the eight windows
  // on each long wall. The over-door light in the flag photo is horizontal.
  function entrance(door: Frame, mountain: boolean) {
    const finish = mountain ? 0x36515a : 0x77332d
    const width = .9, height = 2.04, y = .346 + height/2
    door.box(dark, 0, y, .008, width+.06, height+.04, .014)
    door.box(finish, 0, y, .021, width-.04, height-.025, .013)
    for (const side of sides) {
      door.box(trim, side*(width/2+.04), y, .068, .096, height+.14, .118)
      door.box(white, side*(width/2+.068), y, .117, .064, height+.17, .043)
    }
    door.box(white, 0, y+height/2+.043, .073, width+.20, .09, .13)
    const pane = door.at(0, 1.67, 0)
    const tint = 0xffc477
    pane.shape('pane', tint, 0, 0, .032, .318, .826, .008)
    detail.glass(pane.at(0,0,.037), .318, .826, tint, true)
    for (const side of sides) {
      pane.box(0xd6cfb7, side*.174, 0, .05, .034, .88, .041)
      pane.box(0xd6cfb7, 0, side*.425, .05, .32, .033, .041)
    }
    door.box(mountain ? dark : 0x59241f, 0, .86, .034, .64, .57, .019)
    door.box(finish, 0, .86, .052, .59, .52, .026)
    door.box(0xabb7b4, 0, .415, .049, .85, .083, .035)
    door.box(0x9da3a1, .334, 1.3, .056, .084, .225, .048)
    door.box(0x51615d, .334, 1.26, .085, .025, .041, .014)
    door.box(0x967855, .334, 1.35, .098, .046, .049, .067)
    door.beam(0xe1bb83, [.334,1.35,.12], [.197,1.34,.137], .032, .03)
    door.beam(0xffddb0, [.197,1.34,.137], [.176,1.34,.119], .028)
    door.box(stone, 0, -.55, .45, 1.42, 1.73, .9)
    door.box(stone, 0, -.66, 1.07, 1.71, 1.49, .38)
    door.box(0xb6bdba, 0, .313, .47, 1.48, .066, .93)
    door.box(0xb6bdba, 0, .086, 1.09, 1.75, .066, .43)
    detail.step(door, .346, .47, 1.48, .93)
    detail.step(door, .119, 1.09, 1.75, .43)
    door.box(0xaab4b0, 0, 2.86, .178, .68, .16, .20)
    door.shape('pane', 0xffedb4, 0, 2.824, .233, .57, .116, .109)
    door.shape('halo', 0xffac4f, 0, 2.57, .31, 4.2, 4.1, 1)
    door.at(0, 0, 1.6).pool(5.1, 6.4, .19)
    return { width, height, y, doorPaint: finish }
  }

  // Positions run from the viewer's left to right on each wall, as fractions
  // of its length. Leave the broad blank corner on the Brekkufjall side.
  // One room on three of the walls is never lit: the same as in the modelled house.
  type Window = [fraction: number, width: number, height?: number]
  function row(f: Frame, span: number, upper: boolean, windows: Window[], unlit = -1, mountain = false, door?: number) {
    const lintel = upper ? 4.675 : 2.055
    const openings = windows.map(([fraction, width, height = 1.15], i) => {
      const y = lintel - height/2
      const x = (fraction - .5) * span
      const end = windows.length === 2
      const tint = i === unlit ? 0 : end ? (upper ? 0xffce82 : i ? 0xee9951 : 0xffb567)
        : (i + Number(upper)) % 2 ? 0xffb567 : 0xe89351
      sash(f.at(x,y,0), width, height, tint, mountain || width < .7)
      if (end && i && !upper) f.at(x, 0, .6).pool(3.3, 5.7, .13)
      return { x, y, width, height }
    })
    if (door !== undefined) openings.push({ x: door, ...entrance(f.at(door,0,0), mountain) })
    detail.wall(f, span, upper, openings)
  }

  for (const upper of [false, true]) {
    row(p.at(0,0,d/2), w, upper, [[.25,1.08], [.75,1.08]], upper ? 0 : -1)
    // Keep the heads aligned while lifting the sea sills clear of the stair.
    row(p.at(0,0,-d/2,Math.PI), w, upper, [[.17,1.04,.94], [.83,1.04,.94]])
    row(p.at(-w/2,0,0,-Math.PI/2), d, upper,
      [[.15,1.14], [.41,1.14], upper ? [.62,1.08] : [.56,.57], [.85,1.14]], upper ? 1 : -1, false, upper ? undefined : 2.3)
    row(p.at(w/2,0,0,Math.PI/2), d, upper,
      [[.37,.88], [.51,.92], [.70,.62], [.84,.94]], upper ? -1 : 2, true, upper ? undefined : 1.5)
  }

  // The white stair climbs across the sea end, with no door on either
  // floor. The landing, supports and open space below are inferred.
  const stair = p.at(0, 0, -d/2-.85)
  const foot = -2.95, count = 17, tread = .28, floor = 2.65, riser = floor/count
  const run = (count-1)*tread, head = foot+run, end = 3.28, landing = (head+end)/2
  // Embed the inner edges into the structural wall, even at the distant LOD.
  for (let i = 0; i < count-1; ++i) {
    const x = foot + (i+.5)*tread, y = (i+1)*riser
    stair.box(white, x, y-.10, .10, tread, .20, 1.55)
    detail.paintedTread(stair, x-tread/2, x+tread/2, y)
  }
  stair.box(white, landing, floor-.18, .08, end-head, .36, 1.59)
  detail.paintedTread(stair, head, end, floor)
  for (const x of [head+.14, end-.14]) {
    stair.box(white, x, floor-2, -.606, .205, 3.32, .205)
  }
  stair.box(white, foot+.15, -.54, .10, .30, 1.34, 1.55)

  // A solid painted cheek follows the pitch. Align the upper edge with
  // the parapet around the landing and leave the underside clear.
  const angle = Math.atan2(riser, tread)
  const length = Math.hypot(run, floor-riser)
  function incline(colour: number, z: number, top: number, depth: number, width: number) {
    const x = foot + run/2 + depth/2*Math.sin(angle)
    const y = (floor+riser)/2 + top - depth/2*Math.cos(angle)
    stair.box(colour, x, y, z, length, depth, width, angle)
  }
  // Keep the inclined slab below each tread's back edge, with its smooth
  // underside just below the front toes of the steps.
  incline(white, .10, -.18, .18, 1.57)
  const parapet = .74
  incline(white, -.67, parapet, .96, .16)
  incline(trim, -.67, parapet+.04, .048, .185)
  stair.box(white, foot+.25, .15, -.67, .50, 1.49, .156)
  stair.box(white, landing, floor+parapet/2-.1, -.67, end-head, parapet+.2, .157)
  stair.box(trim, landing, floor+parapet+.015, -.67, end-head, .05, .18)
  stair.box(white, end-.08, floor+parapet/2, .06, .16, parapet, 1.61)
  stair.box(trim, end-.08, floor+parapet+.015, .06, .18, .05, 1.62)
  detail.finish()
}

export type Dwelling = 'brekka' | 'hraun' | 'astun' | 'saebol' | 'west' | 'south' | 'vonarland'

// What a modelled house does to the ground: its shade, and at night the light
// from its windows and porches (x, z, width, depth, strength).
const pools: Partial<Record<Dwelling, readonly (readonly [number, number, number, number, number])[]>> = {
  brekka: [[-5.2, 2.3, 5.4, 6.4, .2], [5.2, -1.5, 5.4, 6.4, .2], [1.8, 7.5, 3.4, 4.8, .13], [-1.8, 7.5, 3.4, 4.8, .13], [4.3, 2.1, 4, 5, .1], [-4.3, -4.6, 4, 5, .1]],
  hraun: [[-7.6, -3.3, 5.4, 6.2, .2], [-1, 9.6, 4.6, 6, .14], [3.4, 9.6, 4.6, 6, .14], [8, 5.2, 4.6, 5, .12], [8, -1.3, 4.6, 5, .1]],
  astun: [[-6.3, -1.9, 5.2, 6, .2], [-2, 7.8, 4, 5.4, .14], [1.9, 7.8, 4, 5.4, .12], [6.6, 3.7, 4.4, 5, .12], [6.6, -3.5, 4.4, 5, .12]],
  saebol: [[-6.9, -5.1, 5.2, 6, .2], [10.9, -3.4, 5.6, 10, .2], [-7, 4.6, 4.6, 8, .1]],
  south: [[-3, 9.3, 5, 6, .15], [3.3, 9.3, 5, 6, .15], [-8.2, .6, 5, 6, .12], [.9, -9, 5, 6, .18], [8, 0, 5, 11, .1]],
  west: [[8.4, 2.8, 5.2, 6, .2], [8.4, -6.7, 4.4, 5, .1], [-8.4, -2.4, 5.2, 6, .2], [-2.9, 11, 4.4, 5, .12], [4.2, 11, 4.4, 5, .12]],
  vonarland: [[0, 8.2, 4.6, 6, .2], [-4.6, -.2, 5, 11, .16], [4.6, 2.6, 4, 5, .1]],
}

export function dwelling(p: Frame, type: Dwelling, w: number, d: number) {
  if (standFarm(p, type)) {
    p.kit.foot(p, type, () => {
      p.shade(w + 3, d + 3)
      for (const [x, z, wide, deep, strength] of pools[type] ?? []) p.at(x, 0, z).pool(wide, deep, strength)
    })
    if (type === 'vonarland') {
      const front = p.at(0, 0, d / 2)
      hallLetters(front.at(0, 3.25, .105))
      icelandicFlag(front.at(0, 3.35 + 2.08 + 3.23, .18, Math.PI))
    }
    return
  }
  p.kit.house(type, p, () => byHand(p, type, w, d))
}

function byHand(p: Frame, type: Dwelling, w: number, d: number) {
  if (type === 'brekka') return brekkaHouse(p, w, d)
  if (type === 'astun' || type === 'hraun') return homestead(p, type, w, d)
  if (type === 'saebol') return saebolHouse(p,w,d)
  if (type === 'south') return saebolSouth(p,w,d)
  if (type === 'west') return saebolWest(p,w,d)
  shell(p, w, d, 3.35, 2.08, 0xf4f5ef, 0xb7463c, 'hall')
  communityHall(p, w, d, 3.35 + 2.08)
}

// The three survey views (Húsakönnun 209, p. 43) show a blank rear
// gable and very different long walls. Local +Z faces the entrance lane.
// The grey verge and stepped footing are artistic choices. Smooth white
// walls keep the thin formwork lines from flickering at racing speed.
function communityHall(p: Frame, w: number, d: number, ridge: number) {
  // A pale concrete ledge steps back 30 mm from the darker foot.
  p.box(0xa9aaa2, 0, .2425, 0, w + .10, .255, d + .10)
  const wood = 0x78503b
  function sash(frame: Frame, width: number, height: number, light: number, rows = 2) {
    frame.box(wood, 0, 0, .025, width, height, .087)
    if (light) {
      frame.shape('pane', light, 0, 0, .077, width - .085, height - .085, .03)
      frame.shape('halo', 0xff9539, 0, 0, .145, width * 2.45, height * 2.5, 1)
    } else frame.box(dark, 0, 0, .077, width - .085, height - .085, .03)
    for (let i = 1; i < rows; ++i) {
      frame.box(wood, 0, (i / rows - .5) * height, .098, width, .043, .026)
    }
    frame.box(chalk, 0, -.5 * height - .025, .055, width + .086, .056, .17)
  }
  const south = p.at(-w / 2, 0, 0, -Math.PI / 2)
  for (let i = 0; i < 8; ++i) {
    const x = -4.5 + i * 1.22
    sash(south.at(x, 2.08, 0), .94, 1.12, i === 1 || i === 6 ? 0 : i % 2 ? warm : 0xffda95)
  }
  south.at(-.16, 0, .55).pool(11, 4.65, .14)
  const north = p.at(w / 2, 0, 0, Math.PI / 2)
  for (const x of [-3.66, -1.55]) sash(north.at(x, 2.28, 0), .76, .68, warm)

  // The hall comes into view beyond the moving sun shadow. Keep the
  // eave wash above the 2.64 m window heads even at grazing angles.
  // Only the verge and foundation shade the windowless west gable.
  for (const wall of [north, south]) {
    p.kit.wallShade(wall, d, 3.01, 2.66, .18)
    p.kit.wallShade(wall, d, .37, .94, .13)
  }
  const rear = p.at(0, 0, -d / 2, Math.PI)
  p.kit.wallShade(rear, w, .37, .94, .13)
  const verge = (ridge + 3.35) / 2
  for (const side of sides) {
    p.kit.wallShade(rear.at(side * w / 4, 0, 0), w / 2, verge, verge - .8, .18, -side * (ridge - 3.35))
  }

  const front = p.at(0, 0, d / 2)
  for (const s of sides) sash(front.at(s * 2.05, 2.46, 0), .77, .68, warm)
  sash(front.at(0, 4.34, 0), .52, .86, 0, 3)
  front.box(wood, 0, 1.55, .04, 1.10, 2.43, .12)
  front.box(0xc76128, 0, 1.55, .115, .98, 2.31, .065)
  for (let i = -3; i <= 3; ++i) front.box(0x9d4617, i * .135, 1.55, .15, .016, 2.29, .014)
  front.box(wood, .26, 1.94, .165, .29, .94, .036)
  front.shape('pane', 0xffdb99, .26, 1.94, .19, .215, .855, .02)
  front.box(0xc4aa76, -.34, 1.46, .2, .17, .041, .074)
  for (let i = 0; i < 3; ++i) {
    const top = .39 - i * .155
    front.box(0x646567, 0, top - .84, .27 + .38 * i, 1.62 + i * .34, 1.68, i ? .4 : .54)
  }
  front.box(eaves, 0, 3.25, .04, 1.28, .317, .063)
  front.box(chalk, 0, 3.25, .078, 1.248, .284, .04)
  hallLetters(front.at(0, 3.25, .124))
  lamp(front.at(0, 3.66, .025))
  front.box(chalk, 0, ridge + 1.40, .18, .082, 3.88, .082)
  front.box(wood, 0, ridge - .50, .115, .146, .071, .235)
  front.box(chalk, 0, ridge + 3.36, .18, .117, .10, .117)
  icelandicFlag(front.at(0, ridge + 3.23, .18, Math.PI))
}

// The gable of Vorblóm's community hall reads VONALAND in the reference photo.
function hallLetters(p: Frame) {
  const strokes = ['063066', '0006666000', '00066066', '003660:1353',
    '060060', '003660:1353', '00066066', '00064665614000']
  strokes.forEach((glyph, i) => {
    const f = p.at((i - 3.5) * .149, -.087, 0)
    for (const stroke of glyph.split(':')) {
      for (let k = 0; k + 3 < stroke.length; k += 2) {
        const [x, y, u, v] = stroke.slice(k, k + 4).split('').map(Number)
        f.beam(dark, [(x - 3) * .017, y * .029, 0], [(u - 3) * .017, v * .029, 0], .022)
      }
    }
  })
}

export type Shed = 'oxide' | 'slate'
export function shed(p: Frame, w: number, d: number, h: number, style: Shed) {
  const pool = style === 'slate' ? [[.4, d / 2 + 1.4, 3.6, 4, .16]] as const : w < 6 ? [[.8, d / 2 + 1.6, 4.4, 4.6, .18]] as const
    : w > 18 ? [[-w / 4, d / 2 + 2, 9, 6, .18], [w / 4, d / 2 + 2, 9, 6, .18]] as const : [[-2.4, d / 2 + 2, 7, 6, .2]] as const
  if (standBarn(p, buildingModel(style, w, d), w, d, ...pool)) return
  const roof = {oxide: 0x984530, slate: 0x374955}[style]
  const wall = style === 'oxide' ? 0xe7d9c3 : 0xe1e1d8
  const rise = Math.min(2.5, w * .24)
  shell(p, w, d, h, rise, wall, roof)
  const doors = Math.max(1, Math.floor(w / 4.7))
  const dw = Math.min(3.2, w / doors - .9), dh = Math.min(h - .56, 3.25)
  for (let i = 0; i < doors; ++i) {
    const face = p.at(((i + .5) / doors - .5) * w, 0, d / 2)
    face.box(dark, 0, dh / 2, .06, dw + .23, dh + .24, .16)
    face.box(claret, 0, dh / 2, .15, dw, dh, .14)
    face.box(eaves, 0, dh / 2, .24, .04, dh, .05)
    for (let j = 1; j <= 5; ++j) face.box(0x5b3b36, 0, dh * j / 6, .232, dw, .025, .025)
    for (const j of sides) face.shape('pane', warm, j * dw / 4, dh * .79, .248, dw * .34, .25, .032)
    if (i === 0) lamp(face.at(0, dh + .34, .12))
  }
  for (const s of sides) {
    const flank = p.at(s * w / 2, 0, 0, s * Math.PI / 2)
    const n = Math.max(2, Math.round(d / 3.6))
    for (let i = 0; i < n; ++i) {
      const x = ((i + .5) / n - .5) * d
      flank.box(zinc, x - d / (2 * n), h / 2, .065, .125, h, .14)
      flank.box(eaves, x, h * .65, .04, 1.58, .67, .115)
      if (i % 3 !== 0) flank.shape('pane', 0xffbd73, x, h * .65, .115, 1.42, .52, .036)
      flank.box(zinc, x, h * .65, .15, .055, .61, .045)
    }
  }
  if (w > 7) for (const j of sides) {
    p.box(eaves, 0, h + rise + .34, j * d * .21, .74, .52, .74)
    p.box(zinc, 0, h + rise + .61, j * d * .21, 1, .1, 1)
  }
}
