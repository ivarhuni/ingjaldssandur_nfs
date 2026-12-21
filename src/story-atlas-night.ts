import { bridgeColors, neonHex, neonPlaces, type NeonPlace } from './neon-save'
import { neonSign, neonTube } from './neon-art'
import { isMission, missionPin, sagaChapters, type SagaPath, type SagaStep } from './saga-chapters'
import type { AtlasId } from './story-atlas'

// Ljósakortið: the painted valley after dark, ten signs on it, and the trail
// of lamps that walks the year from one sign to the next.
type Point=readonly [number,number]
type Colour=readonly [number,number,number]
const stops:readonly (readonly [number,Colour])[]=[[0,[5,11,21]],[.35,[12,27,43]],[.66,[24,46,68]],[1,[88,121,154]]]
const hex=(c:readonly number[])=>'#'+c.map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join('')
function moonlit(r:number,g:number,b:number,keep:number):Colour {
  const light=(r*.3+g*.59+b*.11)/255
  const at=Math.max(1,stops.findIndex(([x])=>x>=light)),[x0,a]=stops[at-1],[x1,c]=stops[at]
  const u=(light-x0)/(x1-x0),own=[r*.34,g*.44,b*.62]
  return own.map((v,i)=>(a[i]+(c[i]-a[i])*u)*(1-keep)+v*keep) as unknown as Colour
}
/** Repaints a drawing by moonlight. keep: how much of its own hue stays.
    Windows and lamps burn on as they are. */
export function nightPaint(art:string,keep=.36) {
  return art.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi,(all,code:string)=>{
    if(burning.has(all))return all
    const full=code.length===3?[...code].map(c=>c+c).join(''):code
    return hex(moonlit(parseInt(full.slice(0,2),16),parseInt(full.slice(2,4),16),parseInt(full.slice(4),16),keep))
  }).replace(/(fill|stroke)="white"/g,'$1="#8fa9bf"')
}
// The cottage windows and Bettý's lamps.
const burning=new Set(['#ffe3a4','#ffd45c'])
/** What the family has earned stands in lamplight. Eight digits: the moon
    above passes it by. */
export const lampLit=(art:string)=>art.replace(/#([0-9a-f]{6})\b/gi,(_,code:string)=>
  hex([.84,.82,.84].map((v,i)=>parseInt(code.slice(i*2,i*2+2),16)*v))+'ff')

// Aurora behind the mountains, then a few stars. Painted with the sky.
export const nightSky=()=>{
  const star=([x,y,r]:readonly number[])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#e6f4ff" opacity="${(.4+r*.22).toFixed(2)}"/>`
  const stars=Array.from({length:74},(_,i)=>[(i*397+53*(i%7))%1600,8+(i*61+17*(i%5))%148,.7+(i*13%10)/7])
  return `<rect width="1600" height="190" fill="url(#sa-night)"/>
    <g class="sa-aurora" fill="none" stroke-linecap="butt">
      <path d="M-20 96Q140 22 330 70T700 34T1080 60T1370 24T1640 66" stroke="url(#sa-veil)" stroke-width="120" opacity=".85"/>
      <path d="M-20 70Q170 120 360 44T780 20T1200 52T1640 12" stroke="url(#sa-veil)" stroke-width="66" opacity=".7"/>
    </g>${stars.map(star).join('')}`
}
// Green light from the sky, on the slopes as well.
export const nightVeil='<rect width="1600" height="330" fill="url(#sa-cast)"/>'
export const nightDefs=()=>`<linearGradient id="sa-cast" x2="0" y2="1"><stop stop-color="#23e0a4" stop-opacity=".3"/><stop offset=".5" stop-color="#2bbfb4" stop-opacity=".11"/><stop offset="1" stop-color="#2bbfb4" stop-opacity="0"/></linearGradient>
  <linearGradient id="sa-night" x2="0" y2="1"><stop stop-color="#040a18"/><stop offset=".6" stop-color="#0a2138"/><stop offset="1" stop-color="#14444f"/></linearGradient>
  <linearGradient id="sa-veil" gradientUnits="userSpaceOnUse" x2="1600" y2="60">${[['#2affa0',0],['#2affa0',.5],['#23d5c4',.34],['#8a5cff',.42],['#2affa0',.62],['#19c9a4',.3],['#9a62ff',.38],['#2affa0',.55]]
    .map(([c,o],i,{length})=>`<stop offset="${(i/(length-1)).toFixed(3)}" stop-color="${c}" stop-opacity="${o}"/>`).join('')}</linearGradient>
  ${neonPlaces.map(id=>`<radialGradient id="sa-pool-${id}"><stop stop-color="${neonHex[id]}" stop-opacity=".62"/><stop offset=".45" stop-color="${neonHex[id]}" stop-opacity=".24"/><stop offset="1" stop-color="${neonHex[id]}" stop-opacity="0"/></radialGradient>`).join('')}
  <linearGradient id="sa-rails">${bridgeColors.map((c,i)=>`<stop offset="${(i/8).toFixed(3)}" stop-color="#${c.toString(16).padStart(6,'0')}"/>`).join('')}</linearGradient>`

/** Where each sign stands on the map, clear of the fifteen pins. */
export const signPoints:Readonly<Record<NeonPlace,Point>>={
  brekka:[1042,254], astun:[575,470], bales:[996,362], saebol:[222,322], hall:[646,566],
  airstrip:[464,394], alfadalur:[890,592], hraun:[1214,500], gudnabud:[1548,262], bridge:[1026,425],
}
/** Where its switch stands while it waits, between the pins around it. */
export const leverPoints:Readonly<Record<NeonPlace,Point>>={...signPoints,
  brekka:[1042,200], saebol:[228,446], hall:[632,536], hraun:[1200,488], gudnabud:[632,536]}
const size:Partial<Record<NeonPlace,number>>={hall:1.86,saebol:1.14,gudnabud:1.2,hraun:1.12,astun:1.1,alfadalur:1.06,brekka:1.12}
const pools:Readonly<Record<NeonPlace,readonly [number,number,number,number]>>={
  brekka:[950,330,170,66], astun:[565,520,150,62], bales:[995,360,140,56], saebol:[240,366,160,74], hall:[630,606,150,50],
  airstrip:[464,396,150,42], alfadalur:[890,628,120,46], hraun:[1210,580,150,66], gudnabud:[1540,300,130,64], bridge:[1026,426,96,60],
}
function bales(lit:boolean) {
  // Twelve wrapped bales along the lane, from the road up to the house.
  const route:readonly Point[]=[[1094,402],[1004,356],[872,366]],lengths=[101.1,132.4],total=233.5
  return Array.from({length:12},(_,i)=>{
    let d=total*(i+.35)/12,leg=0
    if(d>lengths[0]) {d-=lengths[0];leg=1}
    const [a,b]=[route[leg],route[leg+1]],u=d/lengths[leg],side=i%2?1:-1
    const x=a[0]+(b[0]-a[0])*u+side*(leg?1:5),y=a[1]+(b[1]-a[1])*u+side*(leg?-6:-7)
    return `<g class="neon-bale" style="--i:${i}">${lit?`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="#ffe49c" opacity=".26"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#ffd98a" opacity=".7"/>`:''}
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.6" fill="${lit?'#fff6dc':'#3a4658'}" stroke="${lit?'#ffe49c':'#1a2838'}" stroke-width="1.6"/></g>`
  }).join('')
}
const chevrons=(lit:boolean)=>`<g transform="translate(464 394) rotate(5.3)">${Array.from({length:6},(_,i)=>
  neonTube(`M${88-i*34} -10 ${74-i*34} 0 ${88-i*34} 10`,neonHex.airstrip,lit,3.4,` class="neon-chase-${i%3}"`)).join('')}</g>`
const rails=(lit:boolean)=>`<g transform="translate(1026 425) rotate(-36)">${['M-42 -16Q0 -22 42 -16','M-42 15Q0 9 42 15'].map(d=>
  neonTube(d,'url(#sa-rails)',lit,4.2)).join('')}</g>`
function sign(id:NeonPlace,lit:boolean) {
  if(id==='bales')return bales(lit)
  if(id==='airstrip')return chevrons(lit)
  if(id==='bridge')return rails(lit)
  const [x,y]=signPoints[id],s=size[id]??1
  return `<g transform="translate(${x} ${y}) scale(${s}) translate(-36 -36)">${neonSign(id,lit,'-map')}</g>`
}

/** The ten signs. fresh: the one the family has just lit. */
export function atlasSigns(lit:readonly NeonPlace[],fresh?:NeonPlace) {
  return neonPlaces.map(id=>{
    const on=lit.includes(id),[x,y,w,h]=pools[id]
    return `<g data-atlas-sign="${id}"${on?' data-lit':''} class="${id===fresh?'sa-fresh':''}">${
      on?`<ellipse class="sa-pool" cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="url(#sa-pool-${id})"/>`:''}${sign(id,on)}</g>`
  }).join('')
}

// A soft curve through every stop.
function curve(points:readonly Point[]) {
  const p=(i:number)=>points[Math.max(0,Math.min(points.length-1,i))],f=(v:number)=>v.toFixed(1)
  let d=`M${f(points[0][0])} ${f(points[0][1])}`
  for(let i=0;i+1<points.length;i++) {
    const [a,b,c,e]=[p(i-1),p(i),p(i+1),p(i+2)],k=.19
    d+=`C${f(b[0]+(c[0]-a[0])*k)} ${f(b[1]+(c[1]-a[1])*k)} ${f(c[0]-(e[0]-b[0])*k)} ${f(c[1]-(e[1]-b[1])*k)} ${f(c[0])} ${f(c[1])}`
  }
  return d
}
/** The pin of a step, or undefined for one that has no pin of its own. */
export const stepPin=(id:SagaStep):AtlasId|undefined=>isMission(id)?missionPin(id):undefined

/** Lamps from the last lit sign, past this chapter's pins, to the sign that
    waits for them. Chapters behind it are one thin line of light. */
export function atlasTrail(path:SagaPath,pins:Readonly<Record<AtlasId,Point>>) {
  const last=path.current??neonPlaces.length
  const behind=neonPlaces.slice(0,last).slice(1).map((id,i)=>{
    const a=signPoints[neonPlaces[i]],b=signPoints[id],mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2
    const bend=.12*(i%2?1:-1)
    return `<path d="M${a[0]} ${a[1]}Q${(mx+(b[1]-a[1])*bend).toFixed(1)} ${(my-(b[0]-a[0])*bend).toFixed(1)} ${b[0]} ${b[1]}" stroke="${neonHex[id]}"/>`
  }).join('')
  const lines=`<g class="sa-walked" fill="none" stroke-width="2.6" stroke-linecap="round" opacity=".42">${behind}</g>`
  if(path.current===undefined)return lines
  const {place,missions}=sagaChapters[path.current],color=neonHex[place]
  const stops:{at:Point,done:boolean}[]=[{at:path.current?signPoints[neonPlaces[path.current-1]]:[1330,404],done:true}]
  for(const id of missions) {
    const pin=stepPin(id)
    if(!pin)continue
    const at=pins[pin],before=stops.at(-1)!
    if(before.at===at)before.done&&=path.done.has(id)
    else stops.push({at,done:path.done.has(id)})
  }
  stops.push({at:(path.lever||place==='gudnabud'?leverPoints:signPoints)[place],done:false})
  const walked=stops.findIndex(s=>!s.done),points=stops.map(s=>s.at)
  const ahead=points.slice(Math.max(0,walked-1))
  return lines+`<g class="sa-trail" data-trail="${place}" fill="none" stroke-linecap="round" stroke="${color}">
    ${walked>1?`<path d="${curve(points.slice(0,walked))}" stroke-width="13" opacity=".14"/><path d="${curve(points.slice(0,walked))}" stroke-width="3.4" opacity=".75"/>`:''}
    <path d="${curve(ahead)}" stroke="#081726" stroke-width="15" opacity=".5"/>
    <path d="${curve(ahead)}" stroke-width="15" stroke-dasharray="0 23" opacity=".28"/>
    <path class="sa-lamps" d="${curve(ahead)}" stroke-width="8.500" stroke-dasharray="0 23"/>
    <path class="sa-lamps" d="${curve(ahead)}" stroke="#fffdf2" stroke-width="3.6" stroke-dasharray="0 23"/></g>`
}
