import { cupArt } from './cup-art'
import { cupPostcard } from './cup-postcards'
import { cupRouteIndex, cupRouteName, cupRoutes } from './cup-routes'
import { tr } from './i18n'
import type { Cup } from './cup'
import type { Nav } from './input'
import type { Track } from './types'

type Checkpoint = (split:boolean,route:readonly Track[])=>Cup|undefined
export const cupAction = (index:number) => 'choose-'+cupRoutes[index].id
export const actionIndex = (action:string) => cupRoutes.findIndex((_,i)=>cupAction(i)===action)

function difficulty(index:number) {
  return `<div class="cup-meter" aria-hidden="true">${cupRoutes.map((_,n)=>`<i class="${n<=index?'lit':''}"></i>`).join('')}</div>`
}

export function cupGrid(selected:number,checkpoint:Checkpoint) {
  return `<div class="cup-grid" role="group" aria-label="${tr('Choose a cup','Veldu bikar')}">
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
  const label=tr('Difficulty','Erfiðleikar')
  return `<header class="cup-heading" aria-live="polite">
    <h2>${cupRouteName(rounds)}</h2>
    ${index<0?'':`<div aria-label="${label} ${index+1}/${cupRoutes.length}">${label}
      ${difficulty(index)}
    </div>`}
  </header>`
}

export function cupRounds(rounds:readonly Track[],left:string,right:string) {
  return `<div class="cup-legs">${rounds.map((track,i)=>
    `<button data-act="round-${i+1}" data-cycle="true"
        aria-label="${tr('Round ','Umferð ')}${i+1} · ${track.name} · ${tr('Change circuit','Skipta um braut')}">
      <div class="cup-land">${cupPostcard(track)}<b>${i+1}</b></div>
      <i data-delta="-1">${left}</i><strong>${track.name}</strong><i data-delta="1">${right}</i>
    </button>`).join('')}</div>`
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
