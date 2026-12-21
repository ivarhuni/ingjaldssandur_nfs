import type { Material } from 'three'
import { atlas } from './body-livery'
import { type BodyMesh, type P, mix } from './body-mesh'

interface Mount {
  halfWidth: number
  centre: number
  elevation: number
  hatch: boolean
  foot: (x: number) => P
  edge: (x: number) => P
}

type Finishes = Record<'paint'|'carbon'|'accent'|'chrome'|'decals', Material>

// Everything is fixed to the sprung shell, batched into its existing finishes.
export function fitSpoiler(g: BodyMesh, style: 'lip'|'gt',
    { paint, carbon, accent, chrome, decals }: Finishes, mount: Mount) {
  if (style === 'lip') {
    // The leading edge beds into the last roof panel or the boot lid. The
    // kicked trailing edge follows the same crown, even on the square estate.
    const lip = (u: number, v: number, depth = 0): P => {
      const x = 2 * u - 1
      const [px, py, pz] = mount.edge(x)
      const rise = (mount.hatch ? .067 : .108) * (1 - .44 * x ** 6)
      return [px * (1 + .026 * v), py + .009 + rise * v ** 2 - depth * (.047 - .025 * v),
        pz + v * (mount.hatch ? .265 : .151) * (1 - .19 * x ** 4)]
    }
    g.grid(paint, 20, 4, lip)
    g.grid(carbon, 20, 4, (u,v) => lip(u,v,1))
    g.grid(paint, 20, 1, (u,v) => lip(u,0,v))
    g.grid(accent, 20, 1, (u,v) => lip(u,1,v))
    for (const u of [0,1]) g.grid(carbon, 4, 1, (v,d) => lip(u,v,d))
    return
  }

  const { centre: z, elevation: y } = mount
  const span = mount.halfWidth * 1.04
  // Raised tips and a slotted secondary element. The endplates close both
  // profiles. Both planes sweep forward to clear the corners of the car.
  function plane(x: number, chord: number, second: boolean, depth = 0): P {
    const rise = .03 * x ** 4
    const camber = Math.sin(Math.PI * chord)
    const height = second ? .099 + .047 * chord : .05 * chord
    const thickness = (second ? .014 : .019) + .012 * camber
    return [x * span, y + rise + height + .007 * camber - depth * thickness,
      z - .048 * x ** 2 + (second ? .085 + .147 * chord : -.14 + .278 * chord)]
  }
  for (const second of [false,true]) {
    for (const d of [0,1]) g.grid(carbon, 16, 4, (u,v) => plane(2*u-1,v,second,d))
    for (const e of [0,1]) g.grid(e ? accent : carbon, 16, 1, (u,d) => plane(2*u-1,e,second,d))
  }
  g.grid(decals, 12, 2, (u,v) => plane((u-.5)*.91,.762-.562*v,false,-.16),
    (u,v) => atlas(532 + u * 986, 895 - 114 * v))
  for (const s of [-1,1]) {
    // Swan necks curl over the leading edge, leaving the underside clear.
    const foot = mount.foot(s * .575)
    const x = foot[0]
    const seat = plane(x / span,.367,false)
    const bend: P = [x,y+.068,z-.193]
    const heel: P = [x,y+.097,z-.106]
    g.box(carbon, foot, .099,.052,.138)
    g.beam(carbon,foot,bend,.045,.087,.66)
    g.beam(carbon,bend,heel,.034,.051)
    g.beam(carbon,heel,seat,.034,.055)
    g.beam(chrome,[x-.031,bend[1],bend[2]],[x+.031,bend[1],bend[2]],.023,.023)
    g.box(chrome,seat,.068,.023,.069)

    // Trapezoidal endplates with a body-colour outer face, pinstripe and
    // two bright fixings. Their top and bottom edges climb with the slot.
    const cap = (t: number, h: number, out: number): P => [
      s * (span + out), y - .059 + .073 * t + h * (.151 + .058 * t),
      z + mix(-.241,.255,t) - .077*h + .134*h*(1-t)
    ]
    for (const d of [-.012,.012]) g.grid(d > 0 ? paint : carbon, 1, 1, (u,v) => cap(u,v,d))
    for (const e of [0,1]) {
      g.grid(carbon,1,1,(u,v) => cap(e,u,.024*v-.012))
      g.grid(e ? accent : carbon,1,1,(u,v) => cap(u,e,.024*v-.012))
      g.box(chrome,cap(.17 + .66*e,.398,.012),.013,.025,.025)
    }
  }
}

// The standard blade is cut to suit each boot or roof. The other two upgrades
// stay interchangeable. Keep the reflected footprint on the sprung mount.
export function fitBlade(g: BodyMesh, id: string, { paint, carbon, accent, chrome, decals }: Finishes,
    { halfWidth, centre: z, elevation: y, hatch, foot }: Omit<Mount, 'edge'>) {
  const canopy = id === 'legacy01' || id === 'volvo'
  const bridge = id === 'legacy03' || id === 'corolla'
  const rally = id === 'lancer'
  const span = halfWidth * (canopy ? .857 : hatch ? .919 : bridge ? .984 : 1.011)
  const chord = canopy ? .285 : bridge ? .19 : .244
  const kick = bridge ? -.057 : rally ? .056 : .032
  const blade = (x: number, v: number, depth = 0): P => {
    const arch = Math.sin(Math.PI * v)
    const rise = kick * x ** 4 + (v - .5) * (canopy ? .081 : .046)
    return [x * span, y + rise + arch * .009 - (.029 + .024 * arch) * depth,
      z + (v - .5) * chord + (bridge ? -.094 : .044) * x ** 2]
  }
  // Join the smooth suction face and the hollowed underside with hard
  // trailing edges, so a pale sky leaves a thin unbroken highlight.
  const skin = bridge || rally ? paint : carbon
  for (const d of [0,1]) g.grid(d ? carbon : skin, 18, 4, (u,v) => blade(2*u-1, v, d))
  for (const e of [0,1]) g.grid(e ? accent : carbon,18,1,(u,d) => blade(2*u-1,e,d))
  g.grid(decals,12,2,(u,v) => blade((u - .5) * .95,.77 - .55*v,-.095),
    (u,v) => atlas(532 + u * 986, 895 - 114 * v))

  const mount = rally ? .845 : bridge ? .837 : canopy ? .928 : .624
  for (const s of [-1, 1]) {
    g.grid(skin,4,1,(u,v) => blade(s,u,v))
    const anchor = foot(s * mount)
    if (canopy || bridge || rally) {
      // Each pedestal sweeps from the pressing up into the airfoil. Flare
      // its base over the roof rails, or out to the edge of the boot lid.
      const support = (v: number, t: number, out: number): P => {
        const width = rally ? .042 : canopy ? .084 : .123
        const base = foot(s * (mount - width * (1 - out)))
        const head = blade(s * ((canopy ? .962 : rally ? .851 : .99) - width * (1 - out)), .04 + .92 * t, .61)
        return [mix(base[0],head[0],v), mix(base[1]-.012,head[1],v),
          mix(base[2] + (t-.5)*(hatch ? .128 : .233),head[2],v) - .038*Math.sin(Math.PI*v)]
      }
      for (const d of [0,1]) {
        g.grid(d ? paint : carbon,5,3,(u,v) => support(u,v,d))
        g.grid(paint,5,1,(u,v) => support(u,d,v))
      }
      if (bridge) continue
    } else {
      g.beam(carbon,anchor,blade(s*.51,.358,.63),.064,.109,.66)
      g.beam(carbon,[anchor[0],anchor[1]-.054,anchor[2]+.132], blade(s*.51,.773,.56),.034,.075)
    }
    const fin = (u: number, v: number, d: number): P => {
      const h = canopy ? .093 : rally ? .209 : .156
      const x = span + .018 * (d-.5) + (canopy ? 0 : .014 * (v-.5))
      return [s*x, y + kick - .084 + h*v + .029*u,
        z + .044 + (u-.5)*(chord+.105) + (v-.5)*.092]
    }
    // Carbon cheeks both sides of the Mazda wing. Carry the thin painted
    // return round the top so the near and far tips read as one blade.
    const mazda = id === 'cx30' || id === 'cx3'
    for (const d of [0,1]) {
      g.grid(d && !mazda ? paint : carbon,1,1,(u,v) => fin(u,v,d))
      g.grid(carbon,1,1,(u,v) => fin(d,u,v))
      g.grid(d ? accent : carbon,1,1,(u,v) => fin(u,d,v))
      g.box(chrome,fin(.2+.6*d,.44,1),.009,.019,.019)
    }
    g.grid(accent,1,1,(u,v) => fin(u,.84+.16*v,1.06))
    if (mazda) g.grid(accent,1,1,(u,v) => fin(u,.84+.16*v,-.06))
  }
  return { span, y, z, gt: false, foot: foot(mount) }
}
