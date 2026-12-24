import { tr } from './i18n'

// Which of the five crashes, and which of the four ways out of it. Where the
// machine is and how it flies decide what is possible; what the family has not
// seen yet comes first, and nothing comes twice in a row. No three.js here.

export const crashIds=['hay','sea','barn','snow','bits'] as const
export type CrashId=typeof crashIds[number]
export const wayIds=['chutes','wings','balloon','umbrella','birds'] as const
export type WayId=typeof wayIds[number]
/** The ways out there are. The terns with the blanket stay on the ground: only old books of stickers still know them. */
export const waysOut:readonly WayId[]=wayIds.filter(id=>id!=='birds')
export interface Place { x:number, y:number, z:number, height:number, speed:number, pitch:number }
export interface CrashBook { readonly crashes:Partial<Record<CrashId,number>>, readonly ways:Partial<Record<WayId,number>>, readonly last?:readonly [CrashId,WayId], /** How many there had been when the grand one came last. */ readonly grand?:number }
export const emptyBook:CrashBook={crashes:{},ways:{}}

export const crashTitle=(id:CrashId)=>({
  hay:tr('Hay harvest','Heyskapur'),sea:tr('Skipping stone','Fleytir kerlingar'),barn:tr('Through the barn','Í gegnum hlöðuna'),
  snow:tr('Backwards sledge','Öfugur sleði'),bits:tr('Nuts and bolts','Skrúfur og rær'),
})[id]
export const wayTitle=(id:WayId)=>({
  chutes:tr('The quilt','Sængin'),wings:tr('Flying squirrels','Fljúgandi íkornar'),balloon:tr('The sheep balloon','Kindablaðran'),
  umbrella:tr('Afi’s umbrella','Regnhlífin hans afa'),birds:tr('Tern taxi','Kríutaxi'),
})[id]

// Level strips of heath and hayfield, 190 m long: x, z, the way they run
// (0 north, clockwise) and what stands within sight. Measured on the real
// ground: nothing is built, wet or fenced within 14 m of any of them, and the
// valley's power line is more than 30 m away.
export interface Strip { readonly x:number, readonly z:number, readonly yaw:number }
export const strips:readonly Strip[]=([
  [-180,-1560,3.665],[-360,-1920,1.047],[-660,-1620,0],[-480,-2280,.524],[-240,-1200,.524],
  [-660,-540,0],[-240,-540,3.665],[240,1020,5.760],[-180,-2520,2.618],[-720,-2040,0],[-300,240,0],[180,180,5.760],[180,600,0],
  [-60,-900,3.142],[-60,-240,2.618],[-600,-180,2.618],[0,-1920,5.760],
] as const).map(([x,z,yaw])=>({x,z,yaw}))
/** Even gullies down the mountainsides: from the top to the foot. */
export interface Slope { readonly from:readonly [number,number], readonly to:readonly [number,number] }
export const slopes:readonly Slope[]=([
  [-1230,-1420,-781,-1569],[530,-1340,56,-1297],[-1190,-1020,-720,-1085],[610,-460,204,-438],[370,-2380,-36,-2351],[-1150,-540,-723,-560],
  [690,20,214,66],[-870,420,-584,53],[370,-1980,-51,-1936],[-750,580,-302,470],[-1270,-1900,-900,-2060],[-510,1060,-144,885],
] as const).map(([a,b,c,d])=>({from:[a,b],to:[c,d]}))
/** Along the beach, 60 m out. */
export const waters:readonly Strip[]=[{x:-1080,z:-2850,yaw:Math.PI/2},{x:-620,z:-2860,yaw:-Math.PI/2}]

export const nearest=<S>(sites:readonly S[],at:(site:S)=>readonly [number,number],x:number,z:number,avoid?:S)=>{
  let best=sites[0], far=Infinity
  for(const site of sites) {
    const [sx,sz]=at(site), d=Math.hypot(sx-x,sz-z)+(site===avoid?4000:0)
    if(d<far){far=d;best=site}
  }
  return best
}

/** What the place and the flying ask for: 0 not at all, 1 and more by itself. */
export function asks(id:CrashId,p:Place):number {
  switch(id) {
    case 'sea':return p.z<-2250?2.2:p.z<-1400?.7:.25
    case 'snow':return p.y>110||p.height>70&&Math.abs(p.x)>450?1.8:.6
    case 'bits':return p.height>38?1.4:.5
    case 'barn':return p.height<26?1.5:.7
    case 'hay':return p.height<40?1.1:.7
  }
}
/** roll: 0 to 1, for ties and for the taste of the day. */
export function choose(place:Place,book:CrashBook,roll:()=>number):{crash:CrashId,way:WayId} {
  const pick=<I extends string>(ids:readonly I[],seen:Partial<Record<I,number>>,last:I|undefined,wish:(id:I)=>number)=>{
    const least=Math.min(...ids.filter(id=>id!==last).map(id=>seen[id]??0))
    let best=ids[0], top=-1
    for(const id of ids) {
      if(id===last)continue
      // One not seen as often as the rest beats any place, and the place beats the roll.
      const n=((seen[id]??0)===least?10:0)+wish(id)+.35*roll()
      if(n>top){top=n;best=id}
    }
    return best
  }
  return {crash:pick(crashIds,book.crashes,book.last?.[0],id=>asks(id,place)),way:pick(waysOut,book.ways,book.last?.[1],()=>roll())}
}
export const flown=(book:CrashBook)=>crashIds.reduce((n,id)=>n+(book.crashes[id]??0),0)
export const seen=(book:CrashBook,crash:CrashId,way:WayId,grand=false):CrashBook=>({
  crashes:{...book.crashes,[crash]:(book.crashes[crash]??0)+1},ways:{...book.ways,[way]:(book.ways[way]??0)+1},last:[crash,way],
  ...(grand?{grand:flown(book)+1}:book.grand?{grand:book.grand}:{}),
})
export const stickers=(book:CrashBook)=>crashIds.filter(id=>book.crashes[id]).length+waysOut.filter(id=>book.ways[id]).length
/** With all nine in the book the button turns to gold: everything in one flight. After that every fifth time. */
export const goldenNow=(book:CrashBook)=>stickers(book)===crashIds.length+waysOut.length&&(!book.grand||flown(book)-book.grand>=4)

const key='sandur.crash.v1'
export function readBook(storage:Pick<Storage,'getItem'>|undefined=globalThis.localStorage):CrashBook {
  try {
    const raw=JSON.parse(storage?.getItem(key)??'null') as CrashBook|null
    if(!raw||typeof raw!=='object')return emptyBook
    const counts=<I extends string>(ids:readonly I[],from:unknown)=>Object.fromEntries(ids.flatMap(id=>{const n=(from as Record<string,unknown>|undefined)?.[id];return typeof n==='number'&&n>0?[[id,Math.floor(n)]]:[]})) as Partial<Record<I,number>>
    const [a,b]=raw.last??[]
    return {crashes:counts(crashIds,raw.crashes),ways:counts(wayIds,raw.ways),...(crashIds.includes(a as CrashId)&&wayIds.includes(b as WayId)?{last:[a as CrashId,b as WayId] as const}:{}),...(typeof raw.grand==='number'&&raw.grand>0?{grand:Math.floor(raw.grand)}:{})}
  } catch {return emptyBook}
}
export function keepBook(book:CrashBook,storage:Pick<Storage,'setItem'>|undefined=globalThis.localStorage) {
  try {storage?.setItem(key,JSON.stringify(book))} catch {/* A full or closed store loses a sticker, never the flight. */}
}
