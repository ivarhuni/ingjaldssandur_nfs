import type { Frame } from './farm-kit'

// In Brekka's frame the valley road is +Z and the parking apron is +X.
// Both borders leave about 3.45 m of garden against the house. The spans,
// post spacing and the size of the wicket are artistic estimates.
export const mast = [-10.6, -7.8] as const
export const gardenEnd = 10.25
export const gardenEast = 7
export const gardenDoor = -1.5

export function brekkaGarden(home: Frame) {
  const timber = 0x262a29, wire = 0x258447
  let last: [number,number,number] | undefined
  function upright(x:number,z:number) {
    const post = home.ground(x,z)
    const y = post.origin.y - home.origin.y
    post.box(timber,0,.27,0,.091,.77,.091)
    post.box(0x383b39,0,.662,0,.11,.038,.11)
    post.shade(.39,.39,.36)
    if (last) {
      for (const h of [.15,.36,.57]) {
        home.beam(wire,[last[0],last[1]+h,last[2]],[x,y+h,z],.012)
      }
    }
    last = [x,y,z]
  }

  // The wire stops at the left edge of the road frontage. Only the
  // Brekkufjall corner turns, stopping level with the sea end of the house.
  const left = -4.35, sea = -6.8
  const hinge = gardenDoor + .69, latch = gardenDoor - .69
  for (let i=0;i<=6;i++) upright(left+(gardenEast-left)*i/6,gardenEnd)
  for (let i=1;i<=6;i++) upright(gardenEast,gardenEnd+(hinge-gardenEnd)*i/6)
  last = undefined
  for (let i=0;i<=3;i++) upright(gardenEast,latch+(sea-latch)*i/3)

  // Looking from the parked cars, the leaf swings out from the left
  // jamb. The opening lines up with the blue-grey door and both steps.
  const gate = home.ground(gardenEast,hinge)
  for (const y of [.13,.54]) gate.box(timber,.66,y,0,1.29,.065,.05)
  for (const x of [.065,1.26]) gate.box(timber,x,.33,0,.058,.54,.062)
  gate.beam(timber,[.09,.15,0],[1.24,.53,0],.055)
}
