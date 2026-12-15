import { tr } from './i18n'
import { familyPlate, grandpaName, plateOptions, validPlate, validPlateStyle, type PlateStyle } from './plates'
import { plateReward } from './progression'
import type { Car } from './types'

const roster = [
  ['joi',grandpaName,'cx30','Grandpa at Brekka · 62','Afi á Brekku · 62 ára'],
  ['siggi','Siggi á Sæbóli','volvo','Coast road veteran','Vanur strandveginum'],
  ['betty','Bettý','rover','Sheep farmer at Sæból','Sauðfjárbóndi á Sæbóli'],
  ['gudni','Guðni','massey','Farmer at Sæból','Bóndi á Sæbóli'],
  ['mundi','Mundi','massey-rod','Farmer at Sæból','Bóndi á Sæbóli'],
  ['gummi','Gummi í Ástúni','massey-rally','Mechanic','Vélvirki'],
  ['aron','Aron Máni','cx30','Super racer · Age 4','Ofurkappi · 4 ára'],
  ['brodir','Mummi','legacy03','Mechanic','Vélvirki'],
  ['halli','Halli í Hrauni','corolla','Hraun local','Heimamaður í Hrauni'],
  ['sigurvins','Mummi Sigurvins','lancer','Guitarist','Gítarleikari'],
  ['halla','Halla Signý','cx3','Coast road racer','Kappi á strandveginum'],
  ['oskar','Kristján Óskar','massey-super','Two-metre athlete','Tveggja metra íþróttamaður'],
  ['kristjan','Kristján Guðmunds','motorbike','Motorcyclist','Mótorhjólamaður'],
  ['eyrun','Eyrún Mamma','cx30','Athlete · Age 38','Íþróttakona · 38 ára'],
  ['logi','Logi Bróðir','lancer','Athlete · Age 15 · 184 cm','Íþróttamaður · 15 ára · 184 cm']
] as const satisfies readonly (readonly [string,string,Car['id'],string,string])[]

export type DriverId = typeof roster[number][0]
export type Driver = {id:DriverId,name:string,car:Car['id'],plate:string,tag:string}
export const drivers:readonly Driver[] = roster.map(([id,name,car,en,is])=>({
  id,name,car,plate:name,get tag(){return tr(en,is)}
}))
const defaultDriver=drivers.find(d=>d.id==='aron')!
export function driverById(id:string):Driver {
  return drivers.find(d=>d.id===id) ?? defaultDriver
}
export type DriverCard = {id:DriverId, plate:string, style?:PlateStyle, custom?:true}
export const driverKey = 'sandur.driver.v1'
export function readDriver(raw:string|null,available:(style:PlateStyle)=>boolean=style=>plateReward(style).unlocked):DriverCard {
  let saved
  try { saved=JSON.parse(raw??'null') } catch { saved=null }
  // The retired driver was replaced by Aron. Preserve personal lettering
  // while replacing the old family inscription even on another driver's card.
  const id=saved?.id==='kolski'?'aron':saved?.id
  const driver=driverById(id)
  const retired=!validPlateStyle(saved?.style) && typeof saved?.plate==='string' && saved.plate.toLowerCase()==='kölski'
  const plate=id===driver.id && validPlate(saved?.plate) && !retired
    ? (saved.custom===true?saved.plate:familyPlate(saved.plate)) : driver.plate
  const card:DriverCard={id:driver.id,plate}
  if(familyPlate(plate)!==plate)card.custom=true
  if(id===driver.id && validPlateStyle(saved?.style) && available(saved.style)) card.style=saved.style
  return card
}

// A draft belongs to one seat. Backing out cannot edit the saved driver.
// Keep the original casing of a typed plate while folding duplicates in the carousel.
export class DriverDraft {
  private personal?:string
  private readonly saved:string
  card:DriverCard
  constructor(card:DriverCard) {
    this.card={id:card.id,plate:card.plate}
    if(card.custom)this.card.custom=true
    if(card.style)this.card.style=card.style
    this.saved=card.plate
    if(!drivers.some(d=>d.plate===card.plate) && !plateOptions.includes(card.plate)) this.personal=card.plate
  }
  get options() {
    const labels=[driverById(this.card.id).plate,...drivers.map(d=>d.plate),...plateOptions,this.saved]
    if(this.personal)labels.push(this.personal)
    const options=new Map(labels.map(s=>[s.toLowerCase(),s]))
    // Prefer the spelling on the driver's card over historic family aliases.
    for(const d of drivers) options.set(d.plate.toLowerCase(),d.plate)
    if(this.personal)options.set(this.personal.toLowerCase(),this.personal)
    options.set(this.card.plate.toLowerCase(),this.card.plate)
    return [...options.values()]
  }
  choose(value:string) {
    if(!this.options.includes(value))return false
    this.assign(value)
    return true
  }
  private assign(value:string) {
    this.card.plate=value
    if(familyPlate(value)!==value)this.card.custom=true
    else delete this.card.custom
  }
  write(value:string) {
    if(!validPlate(value))return false
    this.personal=value
    // Track an explicit re-entry of the retired preset across reloads.
    this.assign(value)
    this.card.style??='classic'
    return true
  }
  pick(next:Driver) {
    if(next.id===this.card.id)return
    // The current portrait's own name always means automatic naming, even
    // when typed or selected before reaching that portrait.
    const automatic=this.card.plate===driverById(this.card.id).plate
    this.card={...this.card,id:next.id,plate:automatic?next.plate:this.card.plate}
  }
}
