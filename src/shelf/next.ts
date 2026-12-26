import type { offered, ShelfCard, ShelfStep } from './cards'

// "Næst hjá ykkur": three rows that stand above the sheet. What waits half
// done, what the trail offers, and something nobody has tried.

export type NextRow={
  /** waits: left in the middle. next: the trail's own. new: came with the last two versions. unplayed: nobody has opened it.
      again: everything else, the one that has rested longest first. */
  readonly kind:'waits'|'next'|'new'|'unplayed'|'again'
  readonly act:string
}&({readonly card:ShelfCard,readonly step?:undefined}|{readonly card?:undefined,readonly step:ShelfStep})

const rows=3
const parts=(version='0')=>version.split('.').map(Number)
/** Above zero when a is the newer one. Without a version it is from before they were written down. */
export function newer(a?:string,b?:string) {
  const x=parts(a), y=parts(b)
  for(let i=0;i<3;i++)if((x[i]??0)!==(y[i]??0))return (x[i]??0)-(y[i]??0)
  return 0
}

/** played: the order they were last played in, the latest at the end (./played.ts). */
export function nextForYou(cards:readonly ShelfCard[],offer:ReturnType<typeof offered>,played:readonly string[]):NextRow[] {
  const open=cards.filter(c=>!c.shut), when=(c:ShelfCard)=>played.lastIndexOf(c.act)
  const fresh=[...new Set(cards.flatMap(c=>c.since??[]))].sort((a,b)=>newer(b,a)).slice(0,2)
  const waits=open.filter(c=>c.resume).sort((a,b)=>when(b)-when(a))
  const never=open.filter(c=>!c.done&&!c.resume&&when(c)<0).sort((a,b)=>newer(b.since,a.since))
  const rested=open.filter(c=>!c.resume).sort((a,b)=>when(a)-when(b))

  const list:NextRow[]=[]
  const add=(kind:NextRow['kind'],card:ShelfCard|undefined)=>{
    if(card&&list.length<rows&&!list.some(row=>row.act===card.act))list.push({kind,act:card.act,card})
  }
  add('waits',waits[0])
  if(offer.step)list.push({kind:'next',act:offer.step.act,step:offer.step})
  else {
    const card=open.find(c=>c.act===offer.card)
    add(card?.resume?'waits':'next',card)
  }
  for(const card of never)add(card.since&&fresh.includes(card.since)?'new':'unplayed',card)
  for(const card of waits)add('waits',card)
  for(const card of rested)add('again',card)
  return list
}
