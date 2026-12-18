import { isTractor } from './cars'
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
    <i style="--paint:${color}"></i></button>`).join('')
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
    slot==='spoiler'?tr('Aero','Loftflæði'):tr('Style only','Útlit eingöngu')
  return '<div><b>'+partLabel(car,slot,id)+'</b><strong>'+data+'</strong></div><p>'+description+'</p>'
}

// Side elevations and wheel faces stay legible even at the minimum desktop size.
function diagram(car:Car, t:Tune, slot:Slot, id:string) {
  const svg=(drawing:string)=>'<svg aria-hidden="true" viewBox="0 0 64 40" fill="currentColor">'+drawing+'</svg>'
  if(slot==='cab') {
    const frame='M12 29L18 9h29l3 20H12Z'
    return svg('<path d="M10 4h42l3 5H9zM11 30h41v6H11z"/>'+
      '<path d="'+frame+'M33 9v20" fill="none" stroke="currentColor" stroke-width="3"/>'+
      (id==='glazed'?'<path d="'+frame+'" opacity=".35"/><path d="M18 23l9-10h3L19 26zm18 1 8-10v4l-7 9z"/>':''))
  }
  if(slot==='spoiler') {
    const shapes: Record<string,string> = {
      off:'M18 6l3-3 25 22-3 3z',
      lip:'M34 29l17-7 4 1-4 6z',
      blade:'M12 13L55 7l3 6-22 2-3 13h-4l2-12-19 1z',
      gt:'M6 7L54 1l4 4-27 5-3 3 29-4 2 4-27 4 6 11h-6l-9-14 3-4-19 1z'
    }
    return svg('<path opacity=".6" d="M4 33l19-7h28l5 7H4Z"/><path d="'+shapes[id]+'"/>')
  }
  if(slot==='nitrous') {
    const tank=(x:number,w:number)=>'<g transform="translate('+x+' 0)"><path d="M-4 3h8v3H2v3h-4V6h-2Z"/>'+
      '<rect x="'+(-w/2)+'" width="'+w+'" y="8" height="29" rx="5"/><path fill="#0a182a" d="M1 13l-6 10h4l-1 8 7-11H1Z"/></g>'
    return svg(id==='twin'?tank(22,15)+tank(42,15):tank(32,id==='shot'?23:17)+
      (id==='drift'?'<path d="M48 16l6 5-6 5v-3l2-2-2-2zm6 0 6 5-6 5v-3l2-2-2-2z"/>':''))
  }
  if(slot==='tyres') {
    const rows=Array.from({length:5},(_,i)=>'<path transform="translate(0 '+i*6+')" d="M21 4l11 4 11-4" stroke="#0a182a" stroke-width="2" fill="none"/>').join('')
    return svg('<rect x="20" y="3" width="24" height="34" rx="6"/>'+(id==='gravel'||(id==='standard'&&isTractor(car))?rows:
      id==='slick'?'':'<path stroke="#0a182a" stroke-width="2" d="M26 3v34m6-34v34m6-34v34"/>'))
  }
  const rim=roadRim(car.id,slot==='rim'?id as Tune['rim']:t.rim,slot==='finish'?id as Tune['finish']:t.finish)
  const count=rim?.count ?? (id==='mesh'?10:id==='rally'?8:4)
  const shape=rim?.style==='fork'?'M-2 0v-9l-4-7h3l3 5 3-5h3l-4 7v9Z':
    rim?.style==='turbine'?'M-1 -2Q-7 -12 5 -16L12 -11Q-1 -12 2 -2Z':
    rim?.style==='pair'?'M-4 0v-16h2V0H2v-16h2V0Z':
    rim?.style==='blade'||rim?.style==='sweep'?'M-2 0Q-4-10 3-16h4Q0-9 2 0Z':
    count>9?'M-1 0l-1-16h2L1 0Z':'M-3 0l-1-16h8L3 0Z'
  const spokes=Array.from({length:count},(_,i)=>'<path transform="rotate('+360*i/count+')" d="'+shape+'"/>').join('')
  const face=rim?.face ?? (id==='bronze'?0xc58042:id==='graphite'?0x303845:0xe7eff5)
  const colour='#'+face.toString(16).padStart(6,'0')
  if(slot==='finish') return svg('<circle cx="29" cy="21" r="16" stroke="currentColor" stroke-width="2" fill="'+colour+'"/>'+
    '<path d="M14 20L28 6a15 15 0 0 1 9 2L16 29a15 15 0 0 1-2-9M20 33l21-21 2 3-20 20z" fill="#fff" opacity=".46"/>'+
    '<path d="M46 0l3 9 10 3-10 3-3 9-3-9-10-3 10-3z" fill="white" stroke="#0a182a" stroke-width="1.5"/>')
  return svg('<g transform="translate(32 20)"><circle r="17" stroke="currentColor" stroke-width="2" fill="#0a182a"/>'+
    '<g fill="'+colour+'" stroke="currentColor" stroke-width=".42">'+spokes+'</g><circle r="4"/><circle r="2" fill="#0a182a"/></g>')
}

export function partStrip(car:Car, t:Tune, slot:Slot) {
  const current=partId(t,slot)
  const choices=options(car,slot)
  return choices.map((id,i)=>{
    const name=partLabel(car,slot,id)
    return '<button type="button" tabindex="-1" data-fit="'+slot+'" data-delta="'+(i-choices.indexOf(current))+
      '" aria-label="'+name+'" aria-pressed="'+(current===id)+'">'+diagram(car,t,slot,id)+'<span>'+name+'</span></button>'
  }).join('')
}

// The right bank is always mounted. The drawing shows the actual part, so
// changing tyres or the cab is visible even before a child can read the label.
export function partRail(car:Car, t:Tune, previous:string, next:string) {
  return slots.filter(slot=>slot!=='cab'||isTractor(car)).map(slot=>{
    const id=partId(t,slot), name=partLabel(car,slot,id)
    return `<button type="button" class="garage-part" data-act="${slot}" data-cycle="true"
      aria-label="${slotNames[slot]} · ${name}">
      <i data-delta="-1">${previous}</i>${diagram(car,t,slot,id)}
      <span><small>${slotNames[slot]}</small> <strong>${name}</strong></span>
      <i data-delta="1">${next}</i></button>`
  }).join('')
}
