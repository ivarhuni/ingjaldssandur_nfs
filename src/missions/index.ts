import { missionGroups, type MissionCard } from './mission'

export { missionGroups } from './mission'
export type { BeginMission, MissionCard, MissionField, MissionGroup } from './mission'
export { MissionBook } from './save'

// Every folder here with a card.ts is a mission. Node has no glob: a test
// imports the card it is about.
const found=import.meta.env?.MODE ? import.meta.glob<{card:MissionCard}>('./*/card.ts',{eager:true}) : {}
const built:readonly MissionCard[]=Object.values(found).map(m=>m.card)
  .sort((a,b)=>missionGroups.indexOf(a.group)-missionGroups.indexOf(b.group)||a.order-b.order)
// A mission with faults left waits here, out of the menu, until somebody has
// played it whole and found none. What a player has saved in it is kept, and
// the address ?mission=<id> still opens it for the one who repairs it.
export const waiting:readonly string[]=[
  'thvottur-brekka',
  'thvottur-hlada',
  'dilkar',
  'duflin',
  'togarinn',
  'kastalinn',
]
export const missionCards:readonly MissionCard[]=built.filter(c=>!waiting.includes(c.id))
export const missionById=(id:string|null|undefined)=>built.find(c=>c.id===id)
