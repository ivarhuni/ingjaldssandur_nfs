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
