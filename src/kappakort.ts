import { type Act, type Cutscene, type Line, type RivalCard, type SceneLight } from './cutscene'
import type { Reel } from './cutscenes'
import { hornSignature } from './horn-signature'
import { actorOf, rivalLines } from './kappakort-lines'
import { ladder, rivalCar, rivalDriver, rungOf, type Rival } from './kappalisti'
import { rivalSet } from './kappakort-set'
import type { SceneCue } from './scene-cues'
export { rivalLines } from './kappakort-lines'

export type CardId=Rival|'outline'
export function kappakort(id:CardId,t=0,half?:RivalCard['half']):RivalCard {
  if(id==='outline')return {t,who:'sigurvins',empty:true,dur:3,name:'',machine:{is:'',en:''}}
  const {boast,name}=rivalLines(id)
  const car=rivalCar(id), machine=id==='gudni'?'Massey + Massey Rod':id==='gummi'?'Massey Rally':
    car.make==='Volvo'?'Volvo':car.model
  return {t,dur:half?3:6,half,who:actorOf(id),name:name.is.slice(0,-1),machine:{is:machine,en:machine},
    mate:id==='gudni'?'mundi':undefined,heart:id==='eyrun',line:half?undefined:boast.shown??boast}
}

// Reusable inside another shot, in particular Logi's card 16 s into the
// chapter-five opening. All times are absolute scene seconds.
export function cardBeat(id:CardId,start=0,grace=false) {
  const lines:Line[]=[], acts:Act[]=[], cues:SceneCue[]=[]
  const rivals=grace?[]:[kappakort(id,start)]
  if(!grace && id!=='outline')cues.push({at:start+.15,cue:'title'},{at:start+5.4,cue:'cloth'})
  if(id!=='outline') {
    const spoken=rivalLines(id)
    if(!grace)lines.push({...spoken.name,t:start+spoken.name.t})
    if(spoken.silent)cues.push(...hornSignature(spoken.silent,start+(grace?.12:2)))
    for(const driver of id==='gudni'?['gudni','mundi'] as const:[id]) {
      const word=rivalLines(driver)[grace?'grace':'boast']
      lines.push({...word,t:start+word.t})
      acts.push({who:actorOf(driver),t:start+word.t-.14,dur:1.6,at:'hall.yard',do:grace?'wave':driver==='kristjan'?'lean':'arm'})
    }
    if(!grace)cues.push({cue:'launch',at:start+.42,gain:.52,pitch:id==='kristjan'?1.6:id==='gummi'?.68:1})
  }
  return {rivals,lines,acts,cues}
}

export function rivalReel(id:CardId,grace=false,replay=false):Reel {
  const pair=id==='gudni', outline=id==='outline', n=outline?1:id==='eyrun'?2:rungOf(id)!
  const short=replay&&!grace&&!outline
  const total=outline||short?3:grace?pair?7.6:4.1:pair?8.7:6
  const name=outline?'':rivalDriver(id).name
  const title=outline?{is:'Brekkuskotta',en:'Brekkuskotta'}:{is:name,en:name}
  const light:SceneLight=id==='eyrun'?'aurora':grace&&id==='logi'?'blue':ladder[n].light[0]
  const beat=cardBeat(id,0,grace)
  if(short) {
    // A full-width card, one call of the name, then straight to the start.
    beat.rivals[0]={...beat.rivals[0],dur:3,line:undefined}
    beat.lines=[{...beat.lines[0],t:.6}]
    beat.acts=[]
    beat.cues=[{at:.075,cue:'title'},{at:2.4,cue:'cloth'}]
  }
  const tractor=id==='gummi'||pair
  const close=grace&&!pair
  const circle=id==='halla'||id==='halli'
  // Allow room for both lamps throughout the broadside and for both cabs
  // in the crossing. A wider lens keeps the drivers close to the dolly.
  const lens=pair?49:id==='siggi'||id==='eyrun'?47:circle?45:tractor?43:37
  const scene:Cutscene={
    id:'kappakort-'+id+(grace?'-grace':''),title,site:'hall',stamp:'cup',total,open:0,
    world:{light,winter:n===3},cast:beat.acts.map(a=>a.who),
    shots:[{t0:0,dur:total,...beat,cam:{
      kind:'car',on:'hall.yard',move:'push',ease:'out',
      from:close?[-5.7,2,4.1]:pair?[-3,4.2,grace?9:18]:[-5.7,circle?4:2.1,7.6],
      to:close?[-4.4,1.65,2.7]:pair?[-2,3,grace?8:15.7]:[-4.1,circle?2.6:1.45,6],
      aim:grace?[0,tractor?1.54:1.12,0]:pair?[-4.35,1.4,-1]:[-1.95,tractor?1.18:.86,-1.5],
      fov:grace?(pair?43:36):lens,
    }}],
    handoff:{vehicle:'cx30',mark:'hall.yard',speed:8,liveAt:total},
  }
  return {id:scene.id,chapter:'rally',at:grace?'ending':'before',films:[{scene,set:rivalSet(id,grace,short)}]}
}
