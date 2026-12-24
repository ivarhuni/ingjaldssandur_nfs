import * as T from 'three'
import { opening } from './cutscenes/set-a2-brekka'
import type { Roadworks } from './roadworks'
import type { BeatContext, SagaBeat, SagaUnit } from './saga-beats'
import { capSalute, partyHat } from './saga-props-a2'
import type { Story } from './story'

// What happens inside the missions of chapters 2 and 3: somebody answers the
// call and a cone rides on a digger. Every job keeps its own checkpoints, steering, page and horn.
const smooth=T.MathUtils.smoothstep
type P=readonly [x:number,y:number,z:number]
type View={eye:P,aim:P,fov:number}
const phaseOf=(field:NonNullable<BeatContext['field']>)=>'story' in field?(field as Story).story.phase:field.phase

/** "Heyrt og kvittað!", two seconds after a job gets under way from its start. */
const answered=(cue:string)=>({field,say}:BeatContext)=>{
  if(!field||(field as Partial<Roadworks>).play?.mode!==undefined&&(field as Roadworks).play.mode!=='open')return
  const update=field.update.bind(field)
  let driven=0
  field.update=(dt,input)=>{
    update(dt,input)
    if(driven<0||phaseOf(field)!=='drive')return
    // A job taken up again halfway was answered the first time.
    if(!driven&&'story' in field&&((field as Story).story.step||(field as Story).story.target)){driven=-1;return}
    driven+=dt
    if(driven>=2){driven=-1;say(cue)}
  }
}

/**
 * Its film has just said the first two lines of the mowing, so the Massey
 * rolls out of the yard with the job under way. What was skipped comes over
 * the radio, and a replay from the map keeps the whole conversation.
 */
export function mowingAlready({field,ctx}:BeatContext) {
  if(ctx?.sagaOpening!=='s03-open'||!field||!('story' in field))return
  const {story,run}=field as Story
  if(story.phase!=='intro')return
  run.speed=7
  story.enter(run,([['mow-intro-1',.6],['mow-intro-2',5]] as const).filter(([,at])=>opening.watched<=at).map(([cue])=>cue))
}

/** A thumb still busy with the last bale is not asking to leave the next cut. */
const busyThumb=.8
/**
 * One short cut in the middle of a job. The field waits behind it with its
 * host and its clock, an item press or Confirm ends it, and the drive goes on
 * from the same place at the same speed. Its line is heard even then.
 */
function cut({field,ctx,say}:BeatContext,{length,line,when,begin,view}:{
  length:number,line:{cue:string,at:number},when:(dt:number)=>boolean,begin?:()=>void,
  /** The lens at this age, and whatever moves in front of it. */
  view:(age:number)=>View}) {
  if(!field||!ctx)return
  const update=field.update.bind(field), advance=field.advance.bind(field), dispose=field.dispose.bind(field)
  const eye=new T.Vector3(), aim=new T.Vector3()
  let age=-1, shown=false, hidden=false, told=false
  const tell=()=>{if(!told){told=true;say(line.cue)}}
  const release=()=>{
    if(age<0)return
    age=-1
    field.sagaBusy=false
    ctx.hud.hidden=hidden
  }
  const leave=()=>{if(age>=busyThumb){tell();release()}}
  field.advance=()=>age>=0?leave():advance()
  field.dispose=()=>{release();dispose()}
  field.update=(dt,input)=>{
    if(age<0) {
      update(dt,input)
      if(shown||!when(dt))return
      shown=true
      age=0
      field.sagaBusy=true
      hidden=ctx.hud.hidden
      ctx.hud.hidden=true
      begin?.()
    } else if(input.item) {
      leave()
      if(age<0)return
    }
    age+=dt
    if(age>=line.at)tell()
    const at=view(ctx.motion===false?Math.floor(age*2)/2:age)
    ctx.draw(eye.set(...at.eye),aim.set(...at.aim),at.fov,dt)
    // The engine ticks over while nobody is driving.
    ctx.motor?.(dt,0,0,false,0,false)
    if(age>=length)release()
  }
}

/**
 * The parade of the road crew: a cone has landed on the bucket of the digger
 * like a party hat. The digger lifts it once for the lens, and afi touches the
 * peak of his hat to it. The row stays live, so the horn is still answered.
 */
export function partyCone({field,ctx}:BeatContext) {
  if(!field||!ctx||!('voice' in field&&'play' in field))return
  const {play}=field as Roadworks, cone=partyHat(ctx.root)
  const crew=ctx.root.getObjectByName('Road crew · Aron Máni and Jói afi'), joi=crew?.getObjectByName('Jói afi')
  if(!cone||!crew||!joi)return
  cone.visible=false
  const salute=capSalute(joi), neck=joi.getObjectByName('Head')!
  const update=field.update.bind(field), advance=field.advance.bind(field), dispose=field.dispose.bind(field), draw=ctx.draw
  const eye=new T.Vector3(), aim=new T.Vector3(), hat=new T.Vector3(), cab=new T.Vector3(), away=new T.Vector3(), rest=new T.Vector3()
  let age=-1, shown=false, hidden=false, held=0
  const release=()=>{
    if(age<0)return
    age=-1
    ctx.draw=draw
    field.sagaBusy=false
    ctx.hud.hidden=hidden
    salute(0)
    neck.rotation.x=0
  }
  const lens:typeof draw=(_eye,_aim,_fov,dt)=>{
    const rig=crew.parent!
    ctx.root.updateMatrixWorld()
    cone.getWorldPosition(hat)
    rig.getWorldPosition(cab)
    if(age<1.55) {
      if(!rest.lengthSq())rest.copy(hat)
      // From beyond the digger, back along the row to the two in their cab.
      away.set(hat.x-cab.x,0,hat.z-cab.z).normalize()
      eye.copy(rest).addScaledVector(away,2.9-.25*age)
      eye.x+=away.z*1.25;eye.z-=away.x*1.25;eye.y+=.16
      aim.copy(hat).addScaledVector(away,-.6)
      aim.x-=away.z*.35;aim.z+=away.x*.35
      draw.call(ctx,eye,aim,40,dt)
      return
    }
    const side=Math.sign(joi.position.x)||1, touch=smooth(age,1.7,2)*(1-smooth(age,2.62,2.9))
    salute(touch)
    neck.rotation.set(.2*smooth(age,1.95,2.12)*(1-smooth(age,2.3,2.55)),.34,0)
    rig.localToWorld(eye.set(side*(1.42-.08*(age-1.55)),2.62,-2.3))
    rig.localToWorld(aim.set(side*.06,2.42,.12))
    draw.call(ctx,eye,aim,37,dt)
  }
  field.advance=()=>age<0?advance():age>=busyThumb?release():undefined
  field.dispose=()=>{release();dispose()}
  field.update=(dt,input)=>{
    const finale=play.finale
    cone.visible=!!finale||play.phase==='done'
    if(age>=0) {
      if(input.item&&age>=busyThumb||finale?.beat!=='F2') {release();update(dt,{...input,item:false});return}
      age+=dt
      if(age>=3)release()
      else finale.beatTime=held
    } else if(!shown&&finale?.beat==='F2'&&finale.beatTime>=(finale.honks?9.4:7.9)) {
      shown=true
      age=0
      held=finale.beatTime
      hidden=ctx.hud.hidden
      ctx.hud.hidden=field.sagaBusy=true
      ctx.draw=lens
      // Its own answer, once: the boom goes up and the hat with it.
      finale.events.push({kind:'answer',value:0})
    }
    update(dt,input)
  }
}

const beats:readonly SagaBeat[]=[
  {mission:'roadworks',moment:'intro',run:answered('utkall-answer-gummi')},
  {mission:'roadworks',moment:'intro',run:partyCone},
  {mission:'mow',moment:'intro',run:mowingAlready},
  {mission:'mow',moment:'intro',run:answered('utkall-answer-gudni')},
  // The reason for the race, over the radio once Guðni has had his say at the barn.
  {mission:'rake',moment:'outro',cue:'s03-mid-2'},
]

export const beatsA2:SagaUnit={
  events:{'rung-8':'duel','rung-7':'duel'},
  beats,
  relief:[{scene:'s02-open',at:11.9,relief:12.6},{scene:'s02-end',at:5,relief:8.9},{scene:'s03-end',at:5.6,relief:8.8}],
}
