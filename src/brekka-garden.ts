import type { Frame } from './farm-kit'
import { wired } from './farm-netting'

// In Brekka's frame the valley road is +Z and the parking apron is +X.
// The family remembers dark posts and green wire. The depth of cut grass,
// age of the timber and little iron wicket are estimates for the period.
export const mast = [-10.6, -7.8] as const
export const gardenEnd = 10.25
// Keep the original graded terrace and 1.8 m driving clearance. The open
// wicket ends at 8.54 m. Short grass extends beyond the wire to the apron.
export const gardenEast = 7
export const wireEast = 7.25
export const grassEast = 8.2
export const gardenDoor = -1.5

/** Netting on dark round posts, open at the wicket and towards the sea. */
function netted(home: Frame) {
  const left = -4.35, sea = -6.8, hinge = gardenDoor + .69, latch = gardenDoor - .69
  const lines = [
    [...Array.from({ length: 6 }, (_, i) => [left + (wireEast - left) * i / 5, gardenEnd]), ...Array.from({ length: 4 }, (_, i) => [wireEast, gardenEnd + (hinge - gardenEnd) * (i + 1) / 4])],
    Array.from({ length: 3 }, (_, i) => [wireEast, latch + (sea - latch) * i / 2]),
  ]
  for (const line of lines) {
    let last: Frame | null = null
    for (const [x, z] of line) {
      const p = home.ground(x, z)
      if (!wired(p, last, false, 'garden')) return false
      last = p
    }
  }
  return true
}

export function brekkaGarden(home: Frame) {
  const timber = [0x423e33,0x35352c,0x454235,0x3a3a30], wire = 0x46694a
  let last: [number,number,number] | undefined
  let n=0
  function upright(x:number,z:number,brace=false) {
    const post = home.ground(x,z)
    const y = post.origin.y - home.origin.y
    // Hewn ends, no caps. A short, lighter cut across the end grain
    // catches the sun. Keep the hinge posts square to the threshold.
    const h=brace?.695:.61+.042*Math.sin(2.5*n)
    const w=brace?.074:.052+.007*Math.cos(1.72*n), lean=brace?0:.026*Math.sin(1.8*n)
    post.box(timber[n++%timber.length],-lean*h*.5,(h-.08)*.5,0,w,h+.08,w,lean)
    post.box(0x746955,-lean*(h+.04),h,0,w,.009,w,lean)
    post.shade(.27,.26,.27,'oval')
    if (last) {
      for (const h of [.15,.34,.53]) {
        home.beam(wire,[last[0],last[1]+h,last[2]],[x,y+h,z],.006)
      }
    }
    last = [x,y,z]
  }

  // Open on the sea and Ástún sides. The wire turns at Brekkufjall.
  const left = -4.35, sea = -6.8
  const hinge = gardenDoor + .69, latch = gardenDoor - .69
  if (!netted(home)) {
    for (let i=0;i<=5;i++) upright(left+(wireEast-left)*i/5,gardenEnd,i===5)
    for (let i=1;i<=4;i++) upright(wireEast,gardenEnd+(hinge-gardenEnd)*i/4,i===4)
    last = undefined
    for (let i=0;i<=2;i++) upright(wireEast,latch+(sea-latch)*i/2,i===0)
  }

  // Slim, dull galvanised frame swung out from the left jamb, opposite
  // the blue-grey door. The path stays open from the steps to the cars.
  const gate = home.ground(wireEast,hinge), iron=0x686c61
  for (const y of [.13,.56]) gate.box(iron,.66,y,0,1.26,.023,.024)
  for (const x of [.046,1.28]) gate.box(iron,x,.345,0,.027,.46,.027)
  gate.box(wire,.66,.34,0,1.24,.006,.006)
  gate.beam(wire,[.05,.55,0],[1.27,.14,0],.007)
}
