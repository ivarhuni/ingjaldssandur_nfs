import { hasBolt, isTractor } from './cars'
import { tr, isIcelandic } from './i18n'
import { availableRims, cabStyles, compounds, finishes, nitrousSystems, spoilers } from './parts'
import { performance as buildSpec } from './performance'
import { roadRim } from './road-rims'
import { pipBar } from './stat-card'
import type { Car, Tune } from './types'
import { vehiclePips } from './vehicle-stats'

export const slots = ['spoiler','rim','finish','tyres','nitrous','cab'] as const
export type Slot = typeof slots[number]
export const slotNames = {
  get spoiler() { return tr('Spoiler','Vængur') },
  get rim() { return tr('Rims','Felgur') },
  get finish() { return tr('Rim finish','Felguáferð') },
  get tyres() { return tr('Tyres','Dekk') },
  get nitrous() { return tr('Nitrous','Nitró') },
  get cab() { return tr('Cab','Hús') }
}

type Phrase = readonly [string, string]
const label = (pair:Phrase) => tr(...pair)
const names = {
  cab: {glazed:['Glazed','Með gleri'], retro:['Retro','Gamaldags']},
  spoiler: {off:['None','Enginn'], lip:['Low lip','Lág brún'], blade:['Club wing','Stakur'], gt:['Twin GT','Tvöfaldur GT']},
  rim: {stock:['Factory','Upprunalegar'], mesh:['Mesh 12','Net 12'], rally:['Rally 6','Rall 6'], blade:['Blade 7','Blað 7'],
    fork:['Split 5','Kvísl 5'], sweep:['Sweep 8','Svig 8'], pair:['Twin 5','Pör 5'], clover:['Clover 4','Smári 4'],
    turbine:['Turbine 5','Túrbína 5']},
  finish: {stock:['Original','Upprunaleg'], bronze:['Bronze','Brons'], graphite:['Graphite','Grafít'], polished:['Polished','Fægð']},
  tyres: {standard:['Road','Götudekk'], gravel:['Gravel','Malardekk'], slick:['Slicks','Slétt dekk']},
  nitrous: {single:['Single','Einn kútur'], twin:['Twin tank','Tveir kútar'], shot:['Big shot','Kraftskot'], drift:['Drift feed','Drifthleðsla']}
} as const
const details = {
  cab: {
    glazed:['Tinted glass and fresh red paint.','Litað gler og nýtt rautt lakk.'],
    retro:['No glass. Light rust on red steel.','Án glers. Stálgrind, þak og smá ryð.']
  },
  spoiler: {
    off:['Clean tail. Highest speed and less grip.','Án vængs. Mesti hraðinn en minna grip.'],
    lip:['A little more speed for a little less grip.','Aðeins meiri hraði en örlítið minna grip.'],
    blade:['Balanced for straights and corners.','Gott jafnvægi á beinum köflum og í beygjum.'],
    gt:['More grip in bends. Lower top speed.','Meira grip í beygjum en lægri hámarkshraði.']
  },
  tyres: {
    standard:['Balanced on the road and shoulder.','Henta bæði á vegi og vegöxl.'],
    gravel:['Less drag on loose shoulders. Less grip on the racing line.','Minni mótstaða á lausri vegöxl. Minna grip í hjólförum.'],
    slick:['Extra grip on the racing line. More drag on loose shoulders.','Meira grip í hjólförum. Meiri mótstaða á lausri vegöxl.']
  },
  nitrous: {
    single:['A balanced push. Slide to recharge.','Jafnt afl. Hleðst í hliðarskriði.'],
    twin:['Gentle and long for open straights.','Milt afl sem endist á beinum köflum.'],
    shot:['A short, hard kick out of corners.','Stutt og kröftug hröðun út úr beygjum.'],
    drift:['Slides refill fast. Straights refill slowly.','Hleðst hratt í hliðarskriði en hægt á beinum köflum.']
  }
} as const
const paints: Record<string,Phrase> = {
  '#19bbe5':['Lagoon blue','Lónblár'], '#ff6823':['Puffin orange','Lundagoggur'],
  '#ffb720':['Marigold','Sóleyjargulur'], '#00616b':['Deep teal','Dökkblágrænn'],
  '#efc8b2':['Peach beige','Ferskjulitur'],
  '#ac0922':['Soul Red Crystal','Soul Red Crystal'], '#22604f':['Moss green','Mosagrænn'],
  '#267553':['Pine','Furugrænn'], '#f7cc39':['Sunburst','Sólgulur'], '#cd192e':['Ruby','Rúbínrauður'],
  '#127459':['Spruce','Grenigrænn'], '#f02522':['Scarlet','Skarlatsrauður'], '#858e98':['Steel','Stálgrár'],
  '#f7f8f9':['Snow','Mjallhvítur'], '#ff471e':['Ember','Glóð'], '#dc122b':['Crimson','Karmínrauður'],
  '#33e2ed':['Ice','Ísblár'], '#475cdf':['Cobalt','Kóbaltblár'], '#af53ed':['Violet','Fjólublár'],
  '#1a2027':['Basalt','Blágrýti'], '#edc56e':['Honey','Hunangsgulur'], '#e44534':['Vermilion','Eldrauður'],
  '#efb854':['Gold','Gylltur'], '#f3c754':['Amber','Rafgulur'], '#f7f4ee':['Ivory','Fílabeinshvítur'],
  '#ff4030':['Flame','Logi'], '#ff3424':['Fire','Eldur'], '#ff4d27':['Lava','Hraun'],
  '#ff1d13':['Signal red','Merkjarauður'], '#ff331e':['Poppy','Valmúi']
}

export function paintSample(color:string) {
  return '<span class="paint" style="--paint:'+color+'"></span><small class="paint-name">'+paintName(color)+'</small>'
}

const paintName=(color:string)=>paints[color] ? label(paints[color]) : tr('Factory','Upprunalegur')

export function paintStrip(slot:'paint'|'accent', colors:readonly string[], current:string) {
  return colors.map((color,i)=>`<button type="button" tabindex="-1" data-fit="${slot}"
    data-delta="${i-colors.indexOf(current)}" aria-pressed="${color===current}"
    aria-label="${paintName(color)}" title="${paintName(color)}">
    ${drop(color)}</button>`).join('')
}

export function isSlot(name:string): name is Slot {
  return slots.some(slot=>slot===name)
}

export function options(car:Car, slot:Slot): readonly string[] {
  switch(slot) {
    case 'cab': return isTractor(car) ? cabStyles : []
    case 'spoiler': return [...spoilers,'off']
    case 'rim': return availableRims(car).filter(id=>id!==roadRim(car.id)?.style)
    case 'finish': return finishes
    case 'tyres': return compounds
    case 'nitrous': return nitrousSystems
  }
}

export function partId(t:Tune, slot:Slot) {
  return slot==='spoiler' && !t.wing ? 'off' : t[slot] ?? ''
}

export function changePart(car:Car, t:Tune, slot:Slot, delta:number) {
  const choices=options(car,slot)
  if(!choices.length) return
  const i=Math.max(0,choices.indexOf(partId(t,slot)))
  const id=choices[(i+choices.length+delta)%choices.length]
  if(slot==='spoiler') {
    t.wing=id!=='off'
    if(!t.wing) return
  }
  // Only IDs from the slot's allow-list reach the profile.
  const set = <K extends Slot>(key:K)=>{ t[key]=id as Tune[K] }
  set(slot)
}

export function partLabel(car:Car, slot:Slot, id:string) {
  if(slot==='rim') {
    if(isTractor(car)) return id==='mesh'?tr('Cross web','Krossnet'):
      id==='rally'?tr('Rally plate','Rallplata'):tr('Steel dish','Stálfelga')
    if(id==='stock') return label(names.rim[roadRim(car.id)!.style])
  }
  if(slot==='tyres' && id==='standard' && isTractor(car)) return tr('Chevron','V-mynstur')
  if(slot==='spoiler' && id==='lip' && isTractor(car)) return tr('Short deck','Stutt brún')
  return label((names[slot] as Record<string,Phrase>)[id])
}

const decimal = (value:string) => isIcelandic() ? value.replace('.',',') : value

export function stats(car:Car, t:Tune) {
  const spec=buildSpec(t)
  // The pips rate the vehicle against the fleet. Parts move only the figure.
  const pips=vehiclePips(car)
  const metric=(name:string,n:number,base:number,pip:number,unit='',digits=0)=>{
    const value=n.toFixed(digits)
    const diff=Number(value)-Number(base.toFixed(digits))
    const delta=diff ? '<span class="'+(diff>0?'gain':'loss')+'">'+(diff>0?'+':'−')+decimal(Math.abs(diff).toFixed(digits))+'</span>' : ''
    return '<div>'+name+delta+'<b>'+decimal(value)+(unit?' <small>'+unit+'</small>':'')+'</b>'+pipBar(pip)+'</div>'
  }
  return '<div class="specs build-stats">'+metric(tr('Top speed','Hámarkshraði'),car.topSpeed*spec.top,car.topSpeed,pips.speed,'km/h')+
    metric(tr('Accel.','Hröðun'),car.acceleration*spec.power,car.acceleration,pips.acceleration,'m/s²',1)+
    metric('Grip',car.grip*spec.grip*100,car.grip*100,pips.grip)+'</div>'
}

export function partDetail(car:Car, t:Tune, slot:Slot) {
  const id=partId(t,slot)
  const {boost}=buildSpec(t)
  const description = slot==='spoiler'?label(details.spoiler[t.wing?t.spoiler:'off']):
    slot==='cab' && t.cab?label(details.cab[t.cab]):
    slot==='tyres'?label(details.tyres[t.tyres]):slot==='nitrous'?label(details.nitrous[t.nitrous]):
    slot==='rim'?tr('Changes the wheel design. Same handling.','Nýjar felgur. Sama grip og hröðun.'):
      tr('Changes the metal finish. Same handling.','Ný áferð. Sama grip og hröðun.')
  const data = slot==='nitrous'? decimal((1/boost.drain).toFixed(1))+' s · '+
    (boost.thrust>10?tr('Strong','Öflugt'):boost.thrust<8?tr('Gentle','Milt'):tr('Balanced','Jafnt')) :
    slot==='tyres'? (t.tyres==='gravel'?tr('Loose shoulders','Lausar vegaxlir'):t.tyres==='slick'?tr('On the road','Á vegi'):tr('All-round','Alhliða')):
    slot==='spoiler'?tr('Aero','Loftflæði'):tr('Style only','Aðeins útlit')
  return '<div><b>'+partLabel(car,slot,id)+'</b><strong>'+data+'</strong></div><p>'+description+'</p>'
}

// Every shelf shows the thing itself, photographed from the game's own models
// (scripts/garage-parts). Nobody has to read to know what a tile does.
const shelf=(name:string)=>new URL(`./art/garage/${name}.webp`,import.meta.url).href
const photo=(name:string)=>'<img src="'+shelf(name)+'" alt="" draggable="false" decoding="sync">'

// The bottles sit behind the seats, so they are drawn instead.
function bottles(id:string) {
  const bottle=(x:number,w:number)=>'<g transform="translate('+x+' 0)"><rect x="-3.5" y="7" width="7" height="6" rx="1.5" fill="#d9dee3"/>'+
    '<path d="M-7 5h14" stroke="#e9eef2" stroke-width="3" stroke-linecap="round"/>'+
    '<rect x="'+(-w/2)+'" y="12" width="'+w+'" height="42" rx="'+Math.min(8,w/2)+'" fill="url(#nitro)" stroke="#071320" stroke-width="1.6"/>'+
    '<rect x="'+(-w/2)+'" y="25" width="'+w+'" height="17" fill="#f3f6f8"/><path d="M1.6 26-5 35.4h4.3L-1.6 41 5 31.8H.8L3 26Z" fill="#e4431f"/>'+
    '<rect x="'+(-w/2+2)+'" y="16" width="2.4" height="33" rx="1.2" fill="#fff" opacity=".5"/></g>'
  const drawn=id==='twin'?bottle(22,17)+bottle(43,17):id==='shot'?bottle(32,28):
    id==='drift'?bottle(23,18)+'<path d="M40 46c12 0 15-9 11-20" fill="none" stroke="#5de8ee" stroke-width="4.4" stroke-linecap="round"/><path d="M44 28l5-10 8 8z" fill="#5de8ee"/>':bottle(32,19)
  return '<svg aria-hidden="true" viewBox="0 0 64 60"><defs><linearGradient id="nitro"><stop stop-color="#1b5c9c"/><stop offset=".35" stop-color="#3f97de"/><stop offset="1" stop-color="#0f3a68"/></linearGradient></defs>'+drawn+'</svg>'
}
// The car from the side in its own paint, with the lightning or with the brush stroke it is born with.
function flank(t:Tune, on:boolean) {
  const wheel=(x:number)=>'<circle cx="'+x+'" cy="45" r="9" fill="#0b1019" stroke="#46535e"/><circle cx="'+x+'" cy="45" r="4.6" fill="#aeb8bf"/>'
  const art=on?'<path d="M69 20 53 19 27 34l12-1.5L20 47l38-11.5L46 32l23-6Z" fill="#eef2f4" stroke="#0b1019" stroke-width="2.2"/>':
    '<path d="M24 45Q48 41 69 29v3Q52 43 32 45Z" fill="#c0c7cb"/>'
  return '<svg aria-hidden="true" viewBox="0 0 72 60"><path d="M2 42V36Q3 31 12 29.5L24 27 34 14Q36 11.5 40 11.5H58Q62 11.5 64 16L69.5 28V43Q69.5 46 66 46H6Q2 46 2 42Z" fill="'+t.paint+'" stroke="#ffffff59"/>'+
    '<path d="M28.5 27 36.5 16H46V27ZM48 16h9.5L62 27H48Z" fill="#7fa3ba"/>'+art+wheel(16)+wheel(57)+'</svg>'
}
const kind=(car:Car)=>isTractor(car)?'tractor':car.id==='motorbike'?'bike':'road'
/** The picture of one choice for this vehicle. */
export function picture(car:Car, slot:Slot, id:string) {
  if(slot==='nitrous') return bottles(id)
  // Every road car was born with another wheel.
  const own=slot==='rim' && id==='stock' && kind(car)==='road' ? roadRim(car.id)?.style ?? id : id
  return photo(kind(car)+'-'+slot+'-'+own)
}
const kits=['street','rally','turbo'] as const
const kitNames:Record<Tune['kit'],Phrase>={street:['Street','Gata'],rally:['Rally','Rall'],turbo:['Turbo','Túrbó']}
const setups:Record<Tune['kit'],Phrase>={street:['Balanced','Jafnvægi'],rally:['Extra grip','Meira grip'],turbo:['More power','Meira afl']}
const drop=(color:string)=>'<i class="drop" style="--paint:'+color+'"></i>'

const choice=(slot:string,delta:number,name:string,pressed:boolean,art:string,look='')=>'<button type="button" tabindex="-1" class="'+look+'" data-fit="'+slot+'" data-delta="'+delta+
  '" aria-label="'+name+'" aria-pressed="'+pressed+'">'+art+'<span>'+name+'</span></button>'

const laid=new WeakMap<Element,string>()
/** Lays the choices of a row along the bottom. The same ones stay as they lie: somebody may have a finger on one. */
export function layStrip(strip:Element, html:string) {
  if(laid.get(strip)===html) return
  laid.set(strip,html)
  strip.innerHTML=html
}
/** A press on a picture wears it. Either way its row stays lit, also for the one that is worn already. False when it was no picture. */
export function pressPicture(target:Element, wear:(slot:string,delta:number)=>void, light:(slot:string)=>void) {
  const {fit,delta}=target.closest<HTMLElement>('[data-fit]')?.dataset ?? {}
  if(!fit) return false
  if(Number(delta)) wear(fit,Number(delta))
  else light(fit)
  return true
}

/** The seven vehicles round the one on the table. */
export function carStrip(cars:readonly Car[], car:Car, tunes:Partial<Record<Car['id'],Tune>>) {
  const at=cars.indexOf(car), n=cars.length
  return [-3,-2,-1,0,1,2,3].map(d=>{
    const other=cars[(at+d+n)%n]
    return choice('car',d,other.model,!d,photo('car-'+other.id+'-'+(tunes[other.id]?.kit??'street')),'wide far-'+Math.abs(d))
  }).join('')
}
export const kitStrip=(car:Car, t:Tune)=>kits.map((kit,i)=>choice('kit',i-kits.indexOf(t.kit),label(kitNames[kit]),kit===t.kit,photo('car-'+car.id+'-'+kit),'wide')).join('')
export const neonStrip=(t:Tune)=>[false,true].map(on=>choice('neon',Number(on!==!!t.neon),on?tr('On','Á'):tr('Off','Af'),on===!!t.neon,photo('neon-'+on),'wide')).join('')
export const boltStrip=(t:Tune)=>[false,true].map(on=>choice('bolt',Number(on!==!!t.bolt),on?tr('On','Á'):tr('Off','Af'),on===!!t.bolt,flank(t,on),'wide')).join('')

export function partStrip(car:Car, t:Tune, slot:Slot) {
  const current=partId(t,slot), choices=options(car,slot)
  return choices.map((id,i)=>choice(slot,i-choices.indexOf(current),partLabel(car,slot,id),current===id,picture(car,slot,id))).join('')
}

// One picture a row, down the left side: what the vehicle wears now. The row
// in focus opens and says its name, and its choices lie along the bottom.
const tile=(act:string,name:string,value:string,art:string,look:string)=>`<button type="button" class="garage-tile ${look}" data-act="${act}" data-cycle="true"
  aria-label="${name} · ${value}"><b class="tile-art">${art}</b><span><small>${name}</small> <strong>${value}</strong></span></button>`

export function bodyRail(car:Car, t:Tune) {
  return tile('kit',tr('Setup','Stilling'),label(kitNames[t.kit]),photo('car-'+car.id+'-'+t.kit),'setup')+
    // Every Massey is red.
    (isTractor(car)?'':tile('paint',tr('Paint','Litur'),paintName(t.paint),drop(t.paint),'dye'))+
    tile('accent',tr('Livery','Skreyting'),paintName(t.accent),drop(t.accent)+drop(t.paint),'dye two')+
    // For the Mazda alone: the one in the title picture wears it.
    (hasBolt(car)?tile('bolt',tr('Lightning','Elding'),t.bolt?tr('On','Á'):tr('Off','Af'),flank(t,!!t.bolt),'bolt'):'')+
    tile('neon',tr('Underglow','Undirlýsing'),t.neon?tr('On','Á'):tr('Off','Af'),photo('neon-'+!!t.neon),'glow')
}
export function partRail(car:Car, t:Tune) {
  return slots.filter(slot=>slot!=='cab'||isTractor(car)).map(slot=>
    tile(slot,slotNames[slot],partLabel(car,slot,partId(t,slot)),picture(car,slot,partId(t,slot)),'garage-part')).join('')
}

/** One line for whoever reads: what the chosen row does. */
export function rowDetail(car:Car, t:Tune, name:string) {
  return isSlot(name)?partDetail(car,t,name):name==='kit'?'<div><strong>'+label(setups[t.kit])+'</strong></div>':''
}
