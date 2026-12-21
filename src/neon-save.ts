import { tr } from './i18n'

// Neonnóttin, 1990: ten signs around the valley, dark until the family pulls
// each lever. What is lit is saved here and nowhere else. The map, the signs
// in the world and the scenes all read this one book.
export const neonPlaces=[
  'brekka','astun','bales','saebol','hall','airstrip','alfadalur','hraun','gudnabud','bridge',
] as const
export type NeonPlace=typeof neonPlaces[number]
export type NeonState='off'|'stutter'|'on'

export const neonHex:Readonly<Record<NeonPlace,string>>={
  brekka:'#29ff94', astun:'#ffbd39', bales:'#ffe49c', saebol:'#5fefff', hall:'#ff1741',
  airstrip:'#5fc4ff', alfadalur:'#ffd54a', hraun:'#9d7cff', gudnabud:'#ffa31a', bridge:'#ff5fb4',
}
export const neonColor=(id:NeonPlace)=>Number.parseInt(neonHex[id].slice(1),16)
// The bridge runs through the colours of the nine signs before it.
export const bridgeColors=neonPlaces.slice(0,9).map(neonColor)

export function neonSite(id:NeonPlace) {
  return {
    brekka:'Brekka', astun:'Ástún', bales:tr('The lane to Brekka','Heimreiðin á Brekku'), saebol:'Sæból',
    hall:'Samkomuhúsið', airstrip:tr('The old airstrip','Gamli flugvöllurinn'), alfadalur:'Álfadalur',
    hraun:'Hraun', gudnabud:'Guðnabúð', bridge:tr('The bridge over Áin','Brúin yfir Ána'),
  }[id]
}

type Slot=Pick<Storage,'getItem'|'setItem'>
export const neonKey='sandur.neon.v1'
export const isNeonPlace=(id:unknown):id is NeonPlace=>neonPlaces.includes(id as NeonPlace)

export class NeonBook {
  private saved?:Set<NeonPlace>
  private repaired=false
  private showRepair?:boolean
  private shown?:Readonly<Partial<Record<NeonPlace,NeonState>>>
  private readonly listeners=new Set<(id:NeonPlace)=>void>()
  constructor(private readonly store:()=>Slot=()=>localStorage) {}

  private get book() {
    if(this.saved)return this.saved
    const saved=this.saved=new Set<NeonPlace>()
    try {
      const data=JSON.parse(this.store().getItem(neonKey)??'null')
      const lit=data?.lit
      this.repaired=data?.repaired===true
      if(Array.isArray(lit))for(const id of lit)if(isNeonPlace(id))saved.add(id)
    } catch { /* The valley can be lit for this sitting without storage. */ }
    return saved
  }

  /** Lit places in chapter order. */
  get lit():readonly NeonPlace[] { return neonPlaces.filter(id=>this.book.has(id)) }
  isLit(id:NeonPlace) { return this.book.has(id) }

  /** Lights a sign for good. False when it was lit already. */
  light(id:NeonPlace) {
    if(this.book.has(id))return false
    this.book.add(id)
    this.save()
    for(const listener of [...this.listeners])listener(id)
    return true
  }

  private save() {
    try { this.store().setItem(neonKey,JSON.stringify({lit:this.lit,repaired:this.repaired})) }
    catch { /* Keep this sitting's lights in memory. */ }
  }

  /** Mummi taps the second N at 5.6 s in Í ár. Older saves that have
      already lit the bridge also keep the N steady. */
  get mended() { return this.showRepair??(this.isLit('bridge')||this.repaired) }
  mendHall() {
    if(this.isLit('hall') && !this.repaired) {
      this.repaired=true
      this.save()
    }
  }

  /** Called once for each newly lit sign. Returns the way out. */
  onLight(listener:(id:NeonPlace)=>void) {
    this.listeners.add(listener)
    return ()=>{this.listeners.delete(listener)}
  }

  /** What a scene shows instead of the saved valley: the all-lit cold open,
      the blackout. A place left out keeps its saved state. Never saved. */
  show(states?:Readonly<Partial<Record<NeonPlace,NeonState>>>,mended?:boolean) {
    this.shown=states
    this.showRepair=mended
  }
  get showing() { return !!this.shown }
  state(id:NeonPlace):NeonState { return this.shown?.[id]??(this.book.has(id)?'on':'off') }
}
export const neon=new NeonBook()

export const allNeon=(state:NeonState)=>
  Object.fromEntries(neonPlaces.map(id=>[id,state])) as Record<NeonPlace,NeonState>

// The two waves of the story, one sign every 0.35 s. Chapter 1 loses the
// valley from the sea, with Brekka last. The storm takes it from the pass to
// the sea. The great switch gives it back outward from the hall.
export const waveStep=.35
export const firstBlackout:readonly NeonPlace[]=
  ['saebol','airstrip','astun','hall','hraun','alfadalur','gudnabud','bridge','bales','brekka']
export const stormBlackout:readonly NeonPlace[]=
  ['gudnabud','hraun','brekka','bales','bridge','alfadalur','hall','astun','airstrip','saebol']
export const hallWave:readonly NeonPlace[]=
  ['hall','alfadalur','astun','bales','brekka','bridge','airstrip','hraun','saebol','gudnabud']

/** The valley t seconds into a wave. Only the places in `among` take part. */
export function neonWave(order:readonly NeonPlace[],t:number,to:'on'|'off',among:readonly NeonPlace[]=neonPlaces) {
  const states=allNeon('off')
  const run=order.filter(id=>among.includes(id))
  run.forEach((id,i)=>{states[id]=(t>=i*waveStep)===(to==='on')?'on':'off'})
  return states
}
export const waveLength=(places:number)=>Math.max(0,places-1)*waveStep
