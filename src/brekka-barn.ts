import { brekkaSurface } from './brekka-glass'
import { farmFinish } from './farm-finish'
import type { FarmKit, Frame } from './farm-kit'
import { activeGraphics } from './graphics'
import { standFarm } from './farm-stand'

type Part = 'garage' | 'sheepFront' | 'sheepBack'
type Skin = ReturnType<typeof farmFinish>
type Opening = [x: number, width: number, height: number, kind: 'bay' | 'service' | 'pen' | 'window']
const sides = [-1, 1]
const white = 0xeff0e8, zinc = 0xa9b7ba, slate = 0x515f66, shadow = 0x26343b
const mint = 0x92c5ae, red = 0xa54c41, teal = 0x37877f, grey = 0x929da4

// Looking in from the road, the seven lights run from the elbow of the L
// towards a narrow door at the far corner. Leave the panes back in the wall
// so the white reveals remain visible when driving alongside them.
function windowBay(p: Frame, skin: Skin, w: number, h: number) {
  const glass = p.at(0, h / 2, -.11)
  glass.box(slate, 0, 0, -.052, w, h, .08)
  glass.box(0x293f4e, 0, 0, 0, w - .12, h - .1, .04)
  skin.glass(glass.at(0, 0, .037), w - .12, h - .1, 0, 'shed')
  for (const s of sides) glass.box(0x849497, s * w / 6, 0, .055, .042, h, .045)
  p.box(0xc6cfcf, 0, -.027, -.035, w + .11, .078, .29)
}

function door(p: Frame, skin: Skin, w: number, h: number, kind: Opening[3]) {
  const pen = kind === 'pen', paint = pen ? teal : grey
  const bay = kind === 'bay', face = bay ? .122 : -.057
  p.box(shadow, 0, h / 2, -.17, w, h, .06)
  p.box(paint, 0, h / 2, face - .058, w - .1, h - .1, .08)
  p.box(0x9da5a5, 0, -.023, .046, w + .14, .106, .44)
  const x = w / 2 - .05
  skin.quad(p, paint, [6, h, x, bay ? 2 : pen ? 1 : 0],
    [-x, .05, face, -x, .05], [x, .05, face, x, .05],
    [x, h - .05, face, x, h], [-x, h - .05, face, -x, h])
  if (bay) {
    // The hay doors slide in front of the concrete piers. The narrow
    // battens cover alternate board joints on each leaf.
    const detailed = activeGraphics().shader === 'high'
    p.box(slate, 0, h + .079, .109, w * 1.53, .093, .203)
    p.box(zinc, 0, h + .142, .115, w * 1.55, .035, .234)
    p.box(shadow, 0, h / 2, face, .032, h - .1, .044)
    for (const s of sides) {
      for (let u = .292; u < x; u += .292) p.box(0x87949b, s * u, h / 2, face, .042, h - .12, .055)
      for (const u of [.19, x - .31]) {
        p.box(slate, s * u, h - .076, .155, .083, .313, .09)
        if (detailed) {
          // A dark carriage rides the rail, with a zinc foot on the leaf.
          p.box(shadow, s * u, h + .062, .222, .206, .105, .066)
          p.box(zinc, s * u, h - .191, .196, .182, .063, .036)
        }
      }
      p.box(shadow, s * .125, 1.14, .165, .047, .304, .12)
      if (detailed) {
        p.box(slate, s * x * .5, .135, .152, x - .046, .14, .034)
        p.box(zinc, s * .125, 1.14, .228, .038, .269, .036)
        p.box(shadow, s * w * .73, h + .033, .173, .085, .19, .16)
      }
    }
    return
  }
  p.box(slate, 0, h - .018, -.018, w + .1, .058, .17)
  if (pen) {
    p.box(0x1d5654, 0, h / 2, -.047, .036, h - .1, .046)
    for (const s of sides) for (const y of [.32, h - .32]) {
      p.box(0x335254, s * (x - .14), y, -.035, .314, .048, .055)
    }
  }
  p.box(slate, pen ? 0 : x - .13, 1.04, -.03, .23, .071, .086)
  p.box(zinc, pen ? .08 : x - .057, 1.04, .012, .044, .174, .052)
}

// Cast concrete between the apertures, with an inset core behind them.
// The same boundaries cut the rendered finish and the distant shell.
function wall(p: Frame, skin: Skin, length: number, h: number, openings: Opening[] = []) {
  const detailed = activeGraphics().shader === 'high'
  function panel(left: number, right: number, bottom: number, top: number, sill = false) {
    const x = (right - left) / 2
    const f = p.at(left + x, 0, 0)
    f.box(white, 0, (bottom + top) / 2, -.09, 2 * x, top - bottom, .18)
    if (detailed && openings.length) return
    const z = .016, u = bottom - h, v = top - h
    // Offset the virtual reveal below grade on uninterrupted concrete.
    skin.quad(f, white, [detailed ? 5 : 4, sill ? v : -h - 2, x, 0],
      [-x, bottom, z, -x, u], [x, bottom, z, x, u], [x, top, z, x, v], [-x, top, z, -x, v])
  }
  let edge = -length / 2, seam = edge
  for (const [i, [x, w, high, kind]] of openings.entries()) {
    const left = x - w / 2, right = x + w / 2, y = kind === 'window' ? .69 : 0
    panel(edge, left, -.65, h)
    panel(left, right, -.65, y, kind === 'window')
    panel(left, right, y + high, h)
    if (detailed) {
      // Carry the projection of each opening out across half the pier.
      // Sill shadows and runoff can then fade past the edge of the cut.
      const next = openings[i+1]
      const end = next ? (right + next[0] - next[1]/2)/2 : length/2
      function face(l: number, r: number, low: number, top: number) {
        skin.quad(p, white, [5, y+high/2-h, w/2, high/2],
          [l,low,.016,l-x,low-h], [r,low,.016,r-x,low-h],
          [r,top,.016,r-x,top-h], [l,top,.016,l-x,top-h])
      }
      face(seam,left,-.65,h)
      face(left,right,-.65,y)
      face(left,right,y+high,h)
      face(right,end,-.65,h)
      seam = end
    }
    if (kind === 'window') windowBay(p.at(x, y, 0), skin, w, high)
    else door(p.at(x, y, 0), skin, w, high, kind)
    edge = right
  }
  panel(edge, length / 2, -.65, h)
}

// Hlaða, the tractor bay nearest the house, doubled as a gathering place.
// A loose cord of lamps is our interpretation. Keep it above the sliding
// track and leave the little-used Fjárhúsin up the slope unlit.
function barnLights(end: Frame, w: number, h: number, rise: number) {
  const cord = 0x1b2224, day = end.kit.light === 'day'
  const peak = rise - .16
  end.box(cord, 0, h + peak, .072, .055, .055, .17)
  for (const side of sides) {
    const anchor = side * w * .45
    end.box(cord, anchor, h, .072, .055, .055, .17)
    let lastX = 0, lastY = h + peak
    for (let i = 1; i <= 6; i++) {
      const t = i / 6, x = anchor * t
      const y = h + peak * (1 - t) - .88 * t * (1 - t)
      end.beam(cord, [lastX, lastY, .144], [x, y, .144], .018)
      lastX = x
      lastY = y
      if (i === 6) break
      end.box(cord, x, y - .032, .144, .048, .08, .048)
      end.shape(day ? 'box' : 'pane', day ? 0xede4cb : 0xffdb90, x, y - .107, .144, .078, .092, .078)
      end.shape('halo', 0xff9e46, x, y - .107, .186, .64, .64, 1)
    }
  }
  end.at(0, 0, 1.05).pool(7, 5, .22)
}

function loft(p: Frame, h: number, rise: number) {
  const vent = p.at(0, h + rise * .48, 0)
  vent.box(slate, 0, 0, .023, .66, .84, .074)
  vent.box(0x192932, 0, 0, .067, .52, .72, .05)
  for (let j = -2; j <= 2; j++) vent.shape('box', slate, 0, j * .13, .104, .52, .044, .112, 0, .28)
  vent.box(zinc, 0, -.421, .057, .75, .066, .23)
}

// The old road photograph fixes the break in colour halfway along the
// window wall. The fresh red, mint and zinc paint and unseen slopes are
// interpretations of the original farm before conversion.
function roof(p: Frame, skin: Skin, part: Part, w: number, d: number, h: number, rise: number) {
  const tall = part === 'garage', front = part === 'sheepFront'
  const far = -d / 2 - (tall ? .2 : 0), near = d / 2 + .2
  const pitch = rise / (w / 2), angle = Math.atan(pitch), cosine = Math.cos(angle)
  const crown = h + rise, top = crown + .12
  const split = tall ? d * .04 : d * .025
  for (const s of sides) {
    // Opposing slopes end at the centre of the valley. Only the external
    // eaves project past the walls and carry a gutter.
    const inner = !tall && (front ? s > 0 : s < 0)
    const span = w / 2 + (inner ? 0 : .21), slope = span / cosine
    const low = top - pitch * span, x = s * span / 2, y = (top + low) / 2
    const flank = p.at(0, 0, 0, s * Math.PI / 2)
    function sheets(a: number, b: number, tint: number) {
      p.box(tint, x, y - .072, (a + b) / 2, slope, .111, b - a, -s * angle)
      const left = s === 1 ? -b : a, right = s === 1 ? -a : b
      skin.quad(flank, tint, [1, .9, 0, 0],
        [left, low, span, left, 0], [right, low, span, right, 0],
        [right, top, 0, right, slope], [left, top, 0, left, slope])
    }
    sheets(far, split, tall ? zinc : mint)
    sheets(split, near, red)
    p.box(zinc, x, y, split, slope, .061, .097, -s * angle)
    if (!inner) {
      p.box(slate, s * (span - .092), low - .145, (near + far) / 2, .146, .16, near - far)
      p.box(zinc, s * span, low - .079, (near + far) / 2, .092, .12, near - far)
      for (const z of tall && s > 0 ? [d / 2 - .33] : [-d / 2 + .33, d / 2 - .28]) {
        const pipe = s * (w / 2 + .086)
        p.box(zinc, pipe, (h - .03) / 2, z, .096, h - .12, .105)
        if (tall && activeGraphics().shader === 'high') {
          p.box(slate, pipe, h - .208, z, .171, .213, .224)
          for (const y of [.44, 1.96, h - .55]) p.box(slate, pipe, y, z, .138, .074, .158)
          p.beam(zinc, [pipe, .17, z], [pipe + s * .25, .072, z], .114)
        }
      }
    }
    // Folded verge over a contrasting timber bargeboard.
    for (const z of tall ? [far, near] : [near]) {
      p.box(slate, x, y - .118, z, slope, .19, .08, -s * angle)
      p.box(zinc, x, y - .022, z, slope, .077, .14, -s * angle)
    }
  }
  p.box(zinc, 0, top + .007, (near + far) / 2, .265, .092, near - far + .14)
  if (!front) return
  p.box(slate, w / 2, h + .122, (near + far) / 2, .28, .085, near - far + .16)
  p.box(zinc, w / 2, h / 2, d / 2 + .086, .121, h, .131)
  // Low vent cowls along the ridge and flashed rooflights above the pens.
  for (const z of [-d * .2, d * .052]) {
    p.box(slate, 0, top + .088, z, .51, .21, 1.04)
    p.box(zinc, 0, top + .209, z, .69, .067, 1.18)
  }
  for (const z of [d * .065, d * .35]) {
    const x = -w * .155, light = p.at(x, top + x * pitch, z)
    light.box(zinc, 0, .04, 0, 1.72, .105, 1.44, angle)
    light.box(0x9fbfd1, 0, .104, 0, 1.51, .084, 1.24, angle)
    light.box(0xd8e2df, 0, .153, 0, 1.56, .046, .042, angle)
  }
}

// Each frame contributes to one nearby draw. Finish after the parcel loop
// because a track can reject any one of the wings on wet or steep ground.
const finishes = new WeakMap<FarmKit, Skin>()

export function finishBrekkaBarn(kit: FarmKit) {
  finishes.get(kit)?.finish('Brekka · fjárhús')
  finishes.delete(kit)
}

export function brekkaBarn(p: Frame, part: Part, w: number, d: number) {
  if (standFarm(p, 'brekka-' + part)) {
    p.kit.foot(p, 'brekka-' + part, () => {
      p.shade(w + 3, d + 3, .7)
      if (part === 'garage') barnLights(p.at(0, 0, d / 2 + .06), w, 3.87, 1.22)
    })
    return
  }
  const detailed = activeGraphics().shader === 'high'
  const skin = finishes.get(p.kit) ?? farmFinish(p, detailed ? brekkaSurface(p.kit) : undefined)
  finishes.set(p.kit, skin)
  const tall = part === 'garage', front = part === 'sheepFront'
  const h = tall ? 3.87 : 2.12, rise = tall ? 1.22 : 1.46
  p.shade(w + 3.4, d + 3.4, detailed ? .73 : .59)
  p.box(white, 0, (h - .65) / 2, 0, w - .36, h + .65, d - .36)
  const paint = tall ? 0x69747c : 0xc5cec9
  p.shape('gable', paint, 0, h, 0, w, rise, d)
  roof(p, skin, part, w, d, h, rise)
  const end = p.at(0, 0, d / 2)
  if (detailed) {
    const x = w/2, z = .016
    skin.quad(end, paint, [8, x, rise, tall ? 0 : 1],
      [0,h,z,0,0], [x,h,z,x,0], [0,h+rise,z,0,rise], [-x,h,z,-x,0])
  }
  const left = p.at(-w / 2, 0, 0, -Math.PI / 2)
  const right = p.at(w / 2, 0, 0, Math.PI / 2)
  if (tall) {
    wall(end, skin, w, h, [[0, w * .62, 3.54, 'bay']])
    barnLights(end, w, h, rise)
    wall(p.at(0, 0, -d / 2, Math.PI), skin, w, h)
    wall(left, skin, d - .36, h)
    wall(right, skin, d - .36, h, [[-3.36, 2.13, 2.79, 'service']])
  } else {
    wall(end, skin, w, h, [-1, 0, 1].map(i => [i * w / 3, w * .229, 2.016, 'pen']))
    loft(end, h, rise)
    // Only the east end needs a return. The other end butts directly
    // against the long garage wall, all the way to the outside corners.
    if (front) {
      const lights: Opening[] = Array.from({ length: 7 }, (_, i) => [d * (-.41 + i * .119), 1.72, .86, 'window'])
      wall(left.at(-.09, 0, 0), skin, d - .18, h, [...lights, [d / 2 - .965, 1.13, 1.98, 'service']])
    } else wall(right.at(.09, 0, 0), skin, d - .18, h)
  }
}
