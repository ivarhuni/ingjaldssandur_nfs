import { cupArt } from './cup-art'
import { courseReel, moving, runFilm, stopFilm } from './course-films'
import { cupRouteIndex, cupRouteName, cupRoutes } from './cup-routes'
import { tr } from './i18n'
import type { Cup } from './cup'
import type { Nav } from './input'
import type { SkyLight } from './sky'
import type { Track } from './types'

type Checkpoint = (split:boolean,route:readonly Track[])=>Cup|undefined
export const cupAction = (index:number) => 'choose-'+cupRoutes[index].id
export const actionIndex = (action:string) => cupRoutes.findIndex((_,i)=>cupAction(i)===action)

function difficulty(index:number) {
  return `<div class="cup-meter" aria-hidden="true">${cupRoutes.map((_,n)=>`<i class="${n<=index?'lit':''}"></i>`).join('')}</div>`
}

export function cupGrid(selected:number,checkpoint:Checkpoint) {
  // One light from the upper left lifts all eight emblems off their plates.
  return `<div class="cup-grid" role="group" aria-label="${tr('Choose a cup','Veldu bikar')}">
    <svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="cup-relief" x="-.1" y="-.1" width="1.2" height="1.25" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation=".018" result="hill"/>
      <feSpecularLighting in="hill" surfaceScale="9" specularConstant=".95" specularExponent="22" lighting-color="#fff" result="shine"><feDistantLight azimuth="235" elevation="42"/></feSpecularLighting>
      <feDiffuseLighting in="hill" surfaceScale="7" diffuseConstant="1.12" lighting-color="#fff" result="form"><feDistantLight azimuth="235" elevation="62"/></feDiffuseLighting>
      <feComposite in="SourceGraphic" in2="form" operator="arithmetic" k1="1" result="body"/>
      <feComposite in="body" in2="shine" operator="arithmetic" k2="1" k3=".7"/><feComposite in2="SourceAlpha" operator="in"/>
    </filter></svg>
    ${cupRoutes.map(({id,en,is,tracks},i)=>{
      const solo=checkpoint(false,tracks), split=checkpoint(true,tracks)
      const progress=(c:Cup|undefined)=>c?`<small>${c.secondCar?'2P':'1P'} · ${c.round}/3</small>`:''
      const title=tr(en,is)
      const saved=(c:Cup|undefined)=>c?' · '+(c.secondCar?tr('Split screen','Skiptur skjár'):tr('Solo','Einn'))+' '+c.round+'/3':''
      return `<button data-act="${cupAction(i)}" aria-pressed="${i===selected}"
        aria-label="${i+1}. ${title} · ${tracks.map(t=>t.name).join(', ')}${saved(solo)}${saved(split)}">
        <b>${i+1}</b><em>${cupArt(id)}</em><span>${title}</span>
        ${solo||split?'<div class="cup-flag">'+progress(solo)+progress(split)+'</div>':difficulty(i)}</button>`
    }).join('')}
  </div>`
}

export function cupHeading(rounds:readonly Track[]) {
  const index=cupRouteIndex(rounds)
  const label=tr('Difficulty','Þyngdarstig')
  return `<header class="cup-heading" aria-live="polite">
    <h2>${cupRouteName(rounds)}</h2>
    ${index<0?'':`<div aria-label="${label} ${index+1}/${cupRoutes.length}">${label}
      ${difficulty(index)}
    </div>`}
  </header>`
}

// The three courses lie on each other like photographs: the open one shows its
// whole line from the air and then its set piece, the others their top edge.
export function cupRounds(rounds:readonly Track[],left:string,right:string,light?:SkyLight,winter?:boolean) {
  return `<div class="cup-legs" data-open="0">${rounds.map((track,i)=>{
    const reel=courseReel(track.id,light,winter)
    return `<button data-act="round-${i+1}" data-cycle="true"
        aria-label="${tr('Round ','Umferð ')}${i+1} · ${track.name} · ${tr('Change circuit','Skipta um braut')}">
      ${reel?moving(reel):''}
      <span class="cup-leg-name"><b>${i+1}</b><strong>${track.name}</strong><i data-delta="-1">${left}</i><i data-delta="1">${right}</i></span>
    </button>`}).join('')}</div>`
}

/** Open the course with the focus. While the focus is elsewhere the three take turns. Returns the end of it. */
export function showLegs(root:HTMLElement, motion=true) {
  const legs=root.querySelector<HTMLElement>('.cup-legs')
  if(!legs) return ()=>{}
  const cards=[...legs.querySelectorAll<HTMLElement>(':scope > button')]
  let at=-1, start=0, turn=0
  const open=(next:number)=>{
    clearTimeout(turn)
    if(!cards.some(card=>card===document.activeElement)) turn=window.setTimeout(()=>open((next+1)%cards.length),9000)
    if(next===at) return
    stopFilm(cards[at]?.querySelector<HTMLElement>('.film'))
    at=next
    legs.dataset.open=String(at)
    clearTimeout(start)
    // The still tells the shape of the course first.
    if(motion) start=window.setTimeout(()=>runFilm(cards[at].querySelector<HTMLElement>('.film')),900)
  }
  const follow=(e:Event)=>{const i=cards.indexOf((e.target as HTMLElement).closest('button')!);open(i<0?Math.max(at,0):i)}
  root.addEventListener('focusin',follow)
  open(Math.max(0,cards.indexOf(document.activeElement as HTMLElement)))
  return ()=>{
    clearTimeout(turn)
    clearTimeout(start)
    root.removeEventListener('focusin',follow)
    stopFilm(cards[at]?.querySelector<HTMLElement>('.film'))
  }
}

// All devices use this same graph. A move onto a badge changes the actual
// route, so the course list can never preview a different Cup from Start.
export function cupMove(from:string,a:Nav,index:number,saved:boolean,custom:boolean) {
  const col=actionIndex(from)
  const badge=cupAction(Math.max(index,0))
  const primary=saved?'cup-resume':'cup-start'
  const tools=['cup-edit',...(custom?['cup-custom']:[]),'garage']
  const list=['round-1','round-2','round-3',...(saved?['cup-resume']:[]),'cup-start']
  const across=a==='left'||a==='right'
  const step=a==='left'||a==='up'?-1:1
  if(col>=0) {
    if(a==='confirm')return col===index?primary:undefined
    if(across)return cupAction((col+step+cupRoutes.length)%cupRoutes.length)
    if(a==='up')return col<4?'back':cupAction(col-4)
    return col<4?cupAction(col+4):tools[Math.round((col-4)*(tools.length-1)/3)]
  }
  if(a==='confirm')return
  if(from==='back')return a==='up'?'cup-start':badge
  const tool=tools.indexOf(from)
  if(tool>=0) {
    if(across)return tools[tool+step]??(step>0?primary:badge)
    return step<0?badge:'round-1'
  }
  const row=list.indexOf(from)
  if(row<0)return
  if(across)return row<3?undefined:badge // arrows edit a round
  return list[row+step]??badge
}
