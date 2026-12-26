import type { Speaker } from '../../mission-kit'
import type { StoryPerson } from '../../story-book'

// Everything that is said. A line is said once, and the caption alone does.
type Line=readonly [who:StoryPerson,icelandic:string,english:string,seconds:number]
export const lines={
  chair:['arelia','Hvar í ósköpunum er stóllinn minn?','Where on earth is my chair?',3.6],
  pick:['kristjan','Veljið skrýtna hluti! Við neglum allt á hann.','Pick funny things! We’ll nail it all on.',4],
  hands:['una','Báðar hendur í málninguna!','Both hands in the paint!',3],
  meet:['gauja','Hjálmana á! Hinir krakkarnir bíða.','Helmets on! The other children are waiting.',3.6],
  start:['gauja','Viðbúin … tilbúin … ýta!','Ready … steady … push!',3.4],
  wind:['gauja','Nú kemur hlýi vindurinn. Upp með seglið!','Here comes the warm wind. Up with the sail!',3.4],
  field:['una','Heystakkurinn! Beint á hann!','The haystack! Straight at it!',2.8],
  found:['arelia','Þarna er þá stóllinn minn!','So there’s my chair!',3.4],
} as const satisfies Record<string,Line>
export type LineId=keyof typeof lines
/** For the host of the kit: the same names as the recordings have. */
export const speakers=Object.fromEntries(Object.entries(lines).map(([id,[who,is,en,secs]])=>['kassabill-'+id,{who,is,en,secs}])) as Readonly<Record<string,Speaker>>
