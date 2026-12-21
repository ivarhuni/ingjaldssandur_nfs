import { barsOutAt, captionParts, clamp, dissolveSeconds, eased, fadeSeconds, irisSeconds, lineSeconds, shotIndex, whipSeconds,
  type Badge, type Cutscene, type Line, type RivalCard, type Shot, type TitleCard } from './cutscene'
import { tr } from './i18n'

export { lineSeconds }

// Everything the screen layer shows at scene time t, as numbers. Pure, so
// pause, skip, the film page and the tests need nothing else.
export interface SceneScreen {
  /** 0 away, 1 closed to 2.39 to 1. */
  bars:number
  /** 0 clear, 1 black. */
  black:number
  /** Radius of the iris as a share of the half diagonal; 1 is open. */
  iris:number
  /** A whip's veil: 0 to .3. */
  veil:number
  /** The last picture of the outgoing shot, 1 to 0 over a dissolve. */
  ghost:number
  /** Degrees the lens is thrown sideways in a whip. */
  whip:number
  caption?:{line:Line,text:string,age:number}
  /** The handset portrait: 0 outside, 1 in. */
  radio?:{line:Line,slide:number}
  title?:{card:TitleCard,age:number,left:number}
  badges:readonly {badge:Badge,age:number}[]
  rivals:readonly {card:RivalCard,age:number}[]
}
export type ClipLength = (cue:string)=>number|undefined

const radioLead=.2, radioTail=.3, captionTail=.25
export const lineText=(line:Pick<Line,'is'|'en'>)=>tr(line.en,line.is)
/** How brightly the one live letter of an unlit title burns, `age` seconds into
 *  its card: it catches three times, nearly holds, and dies. */
export const tubeDies=2.55
const catches=[[.5,.07,.5],[.72,.1,.75],[1.02,.05,.4],[1.2,1.02,1],[2.34,.06,.5],[2.46,tubeDies-2.46,.9]] as const
export function tubeLevel(age:number) {
  for(const [at,length,level] of catches)if(age>=at && age<at+length)return level*(.86+.14*Math.sin(age*83)*Math.sin(age*31))
  return 0
}

export function lineAt(scene:Cutscene,t:number,clip?:ClipLength) {
  let found:{line:Line,age:number,length:number}|undefined
  for(const shot of scene.shots)for(const line of shot.lines??[]) {
    const age=t-line.t, length=lineSeconds(line,clip)
    if(age>=0 && age<length+captionTail)found={line,age,length}
  }
  return found
}

const ramp=(t:number,a:number,b:number)=>clamp((t-a)/(b-a))
export function screenAt(scene:Cutscene,t:number,clip?:ClipLength):SceneScreen {
  const i=shotIndex(scene,t), shot:Shot=scene.shots[i], next:Shot|undefined=scene.shots[i+1], before:Shot|undefined=scene.shots[i-1]
  const age=t-shot.t0, left=shot.t0+shot.dur-t
  const out=barsOutAt(scene)
  const screen:SceneScreen={
    bars:scene.shots[0].card?0:Math.min(1,eased(ramp(t,0,.4),'out'))*(out>=scene.total?1:1-eased(ramp(t,out,scene.total),'inOut')),
    black:0,iris:1,veil:0,ghost:0,whip:0,badges:[],rivals:[],
  }
  const first=scene.shots[0].in
  if(first && t<first.black+first.fade)screen.black=1-eased(ramp(t,first.black,first.black+first.fade),'inOut')
  // Half of a fade belongs to each side of its cut.
  const half=fadeSeconds/2
  if(next && shot.out==='fade')screen.black=Math.max(screen.black,1-ramp(left,0,half))
  if(before?.out==='fade')screen.black=Math.max(screen.black,1-ramp(age,0,half))
  if(next && shot.out==='iris')screen.iris=ramp(left,0,irisSeconds)
  if(before?.out==='iris')screen.iris=Math.min(screen.iris,ramp(age,0,irisSeconds))
  if(before?.out==='dissolve')screen.ghost=1-ramp(age,0,dissolveSeconds)
  const throwing=whipSeconds/2
  if(next && shot.out==='whip' && left<throwing) {
    screen.whip=90*(1-left/throwing)
    screen.veil=.3*(1-left/throwing)
  }
  if(before?.out==='whip' && age<throwing) {
    screen.whip=-90*(1-age/throwing)
    screen.veil=.3*(1-age/throwing)
  }
  if(shot.card)screen.title={card:shot.card,age,left}
  for(const s of scene.shots)for(const line of s.lines??[])if(line.via==='radio') {
    const from=line.t-radioLead, length=lineSeconds(line,clip), to=line.t+length+radioTail
    if(t>=from && t<to)screen.radio={line,slide:Math.min(eased(ramp(t,from,line.t),'out'),1-eased(ramp(t,to-radioTail,to),'in'))}
  }
  const said=lineAt(scene,t,clip)
  // A title is read aloud by its card. Only a line of the card's own is captioned.
  if(said && (!shot.card || shot.lines?.includes(said.line))) {
    const {line,age}=said, words=lineText(line.shown??line)
    if(line.captionBreak===undefined)screen.caption={line,text:words,age}
    else {
      const second=age>=line.captionBreak
      screen.caption={line,text:captionParts(line,words)[Number(second)]??words,age:second?age-line.captionBreak:age}
    }
  }
  screen.badges=(shot.badges??[]).filter(b=>t>=b.t).map(badge=>({badge,age:t-badge.t}))
  screen.rivals=(shot.rivals??[]).filter(c=>t>=c.t && t<c.t+c.dur).map(card=>({card,age:t-card.t}))
  return screen
}

/** The world freezes while a rival card slams in, then runs at half speed.
 *  Returns the world's own clock for a scene time. */
export function worldTime(scene:Cutscene,t:number) {
  let lost=0
  for(const shot of scene.shots) {
    if(shot.t0>=t)break
    const here=Math.min(t,shot.t0+shot.dur)-shot.t0
    if(shot.speed!==undefined)lost+=here*(1-shot.speed)
  }
  return t-lost
}
