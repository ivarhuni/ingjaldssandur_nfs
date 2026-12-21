import type { Marks } from '../cutscene-set'

// East and south metres in the frame of Road 624, yaw clockwise from north.
// Chapter 7 starts on the east verge of the old airstrip, nose inland and a
// little towards the strip, so the chevrons run past the bonnet into the fog.
export const marksA5={
  'astun.vaktin':{x:-506.1,z:-1494.4,yaw:3.28},
  /** Where the CX-30 is when the pedal goes live and the chase begins. */
  'astun.vaktin.ut':{x:-508.434,z:-1477.646,yaw:3.28},

  // The potato cellar at Bolaflöt looks east. Inside, the way in is west.
  'alfadalur.kjallari':{x:-680,z:-468,yaw:4.712},
  'alfadalur.kristjan.dyr':{x:-680.95,z:-468.5,yaw:1.45},
  'alfadalur.aron.dyr':{x:-678.65,z:-468.46,yaw:4.712},
  'alfadalur.joi.dyr':{x:-678.9,z:-467.46,yaw:4.75},
  'alfadalur.kristjan.vagn':{x:-681.3,z:-467.95,yaw:4.5},
  'alfadalur.aron.vagn':{x:-681.95,z:-468.4,yaw:4.05},
  'alfadalur.joi.vagn':{x:-681.4,z:-468.95,yaw:4.1},
  'alfadalur.kolla.inni':{x:-685.3,z:-467.4,yaw:3.3},
  'alfadalur.aron.inni':{x:-682.7,z:-468.28,yaw:4.7},
  'alfadalur.joi.inni':{x:-682.5,z:-469.05,yaw:4.55},
  'alfadalur.arelia.inni':{x:-680.7,z:-468.62,yaw:4.7},
  'alfadalur.snura':{x:-683.86,z:-468.17,yaw:4.712},
  /** The hall's porch last week, a room of its own under the same hill. */
  'alfadalur.skapur':{x:-680,z:-440,yaw:4.712},
  'alfadalur.skapur.kristjan':{x:-680.95,z:-440.78,yaw:1.1},
  'alfadalur.skapur.fra':{x:-681.5,z:-441.9,yaw:-.5},
  'alfadalur.tafla':{x:-680,z:-420,yaw:4.712},

  // The yard in front of its door.
  'alfadalur.hlad':{x:-677.4,z:-468.3,yaw:1.5708},
  'alfadalur.kristjan.ut':{x:-676.3,z:-467.35,yaw:1.42},
  'alfadalur.joi.ut':{x:-675.4,z:-467.95,yaw:1.5},
  'alfadalur.aron.ut':{x:-674.9,z:-468.75,yaw:1.55},
  'alfadalur.betty.ut':{x:-675.9,z:-469.8,yaw:1.6},
  'alfadalur.logi.ut':{x:-676.3,z:-470.55,yaw:1.75},
  'alfadalur.arelia.ut':{x:-676.1,z:-473.2,yaw:1.75},
  'alfadalur.kolla':{x:-672.6,z:-472.8,yaw:1.75},
  'alfadalur.fjorhjol':{x:-676.2,z:-463.6,yaw:1.25},
  'alfadalur.bill':{x:-668.5,z:-459.5,yaw:.75},
  // Gildran, in front of Samkomuhúsið. The first trap from the east, where
  // the drive leaves it: x to the north, z towards the hall.
  'hall.gildra':{x:-676.2,z:-750.6,yaw:-1.5708},
  'hall.gildra.logi':{x:-687.1,z:-757,yaw:1.5708},
  'hall.gildra.mundi':{x:-689,z:-752.1,yaw:1.5708},
  'hall.gildra.gudni':{x:-689,z:-761.9,yaw:1.5708},
  // The second one: Bettý's sheep trailer, its ramp to the south, and what
  // stands round it with its lamps on.
  'hall.kerra':{x:-688,z:-758.9,yaw:0},
  'hall.kerra.kolla':{x:-688,z:-760.95,yaw:3.1416},
  'hall.kerra.massey':{x:-697.2,z:-760.6,yaw:1.754},
  'hall.kerra.rod':{x:-695.6,z:-752.6,yaw:.879},
  'hall.kerra.bill':{x:-680.6,z:-751.2,yaw:-.765},
  'hall.kerra.rover':{x:-678.4,z:-756.6,yaw:-1.336},
  'hall.kerra.lancer':{x:-679.4,z:-762.2,yaw:-1.937},
  'hall.kerra.aron':{x:-688.95,z:-757.5,yaw:.25},
  'hall.kerra.joi':{x:-686.85,z:-757.2,yaw:-.3},
  'hall.kerra.arelia':{x:-690.7,z:-757,yaw:.6},
  'hall.kerra.logi':{x:-683.9,z:-755.8,yaw:-.7},
  'hall.kerra.betty':{x:-683.4,z:-759.7,yaw:-1.7},
  'hall.kerra.una':{x:-682.3,z:-758.4,yaw:-1.5},
  // On the ramp, an arm's length from it.
  'hall.kerra.aron.upp':{x:-688.12,z:-759.14,yaw:0},
  'hall.kerra.joi.aftar':{x:-689.9,z:-758.25,yaw:.6},
  // Afterwards, from the west: everybody who has something to say to her.
  'hall.kerra.vestur':{x:-692.2,z:-758.6,yaw:1.5708},
  'hall.kerra.aron.tveir':{x:-689.35,z:-757.95,yaw:-1.3},
  'hall.kerra.joi.tveir':{x:-689.2,z:-757.05,yaw:-1.45},
  'hall.kerra.betty.nar':{x:-686.5,z:-759.35,yaw:-1.2},
  'hall.kerra.una.nar':{x:-686.3,z:-758.15,yaw:-1.05},
  /** Where the car waits for the quad, and where it is when the pedal goes live. */
  'hall.engi':{x:-664,z:-748,yaw:3.1416},
  /** The night of the watch, in the dark at the bottom of the meadow. */
  'hall.skott':{x:-640,z:-690,yaw:0},
  /** The hall's wall last winter, a place of its own under the grass. */
  'hall.veggur':{x:-640,z:-640,yaw:3.1416},
  /** A long lens below the lower bends of 624. */
  'road.beygja':{x:560,z:1700,yaw:2.776},
} as const satisfies Marks

/** A place beside a mark: metres to its right and ahead of it. */
export const beside=(id:keyof typeof marksA5,right:number,ahead:number)=>{
  const {x,z,yaw}=marksA5[id], s=Math.sin(yaw), c=Math.cos(yaw)
  return {x:x+right*c+ahead*s,z:z+right*s-ahead*c}
}