import * as T from 'three'
import { wornGround } from './cutscenes/hall-day-set'
import { opening } from './cutscenes/set-a2-brekka'
import type { Roadworks } from './roadworks'
import type { BeatContext, SagaBeat, SagaUnit } from './saga-beats'
import { capSalute, emptyHook, hoofprints, partyHat, trail, turnipRow } from './saga-props-a2'
import type { Story } from './story'
import type { Trailride } from './trailride'

// What happens inside the missions of chapters 2 and 3: somebody answers the
// call, a cone rides on a digger, a hook hangs empty and a turnip has been
// tasted. Every job keeps its own checkpoints, steering, page and horn.
const smooth=T.MathUtils.smoothstep, lerp=T.MathUtils.lerp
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

/** The last post of the bell trail on the quad: the hook still swings, nothing hangs on it, and small prints lead away. */
export function bellGone(context:BeatContext) {
  const {field,ctx}=context
  if(!field||!ctx||(field as Trailride).kind!=='quad')return
  const {play,run}=field as Trailride, {ground}=ctx, {path,stops}=play.route
  const from=path[stops.at(-2)!], to=path[stops.at(-2)!+4], long=Math.hypot(to.x-from.x,to.z-from.z)
  // Beside the way home, 26 m after the last bell and on the right of it.
  const dx=(to.x-from.x)/long, dz=(to.z-from.z)/long
  const spot=(ahead:number,right:number)=>({x:from.x+dx*(26+ahead)-dz*(3.1+right),z:from.z+dz*(26+ahead)+dx*(3.1+right)})
  const on=(ahead:number,right:number,y:number):P=>{const p=spot(ahead,right);return [p.x,ground(p.x,p.z)+y,p.z]}
  const post=spot(0,0), hook=emptyHook(), group=new T.Group()
  group.name='Bjallan sem vantar'
  hook.root.position.set(post.x,ground(post.x,post.z),post.z)
  // The arm reaches out over the trail.
  hook.root.rotation.y=Math.atan2(dz,-dx)
  const off=spot(-1.6,7), first=spot(.15,.35)
  const worn=[post.x-9,post.z-9,post.x+9,post.z+9] as const
  group.add(hook.root,
    wornGround(ctx,worn,(x,z)=>{
      const ax=x-post.x, az=z-post.z, right=-ax*dz+az*dx, ahead=ax*dx+az*dz
      return 1.15*(1-Math.hypot(ahead+.22*Math.max(0,right),right>0?right*.16:right*.8)/1.15)
    },{hex:0x68624b,dark:0x463f30,cell:.35}),
    hoofprints(trail([first.x,first.z],[off.x,off.z],.4,.1),ground,0x1d130c,2.1))
  hook.frame(9)
  ctx.root.add(group)
  cut(context,{length:6,line:{cue:'s02-mid-2',at:1},
    when:()=>play.phase==='drive'&&play.home&&Math.hypot(run.x-post.x,run.z-post.z)<13,
    begin:()=>{ctx.sceneCue?.('creak',{gain:.8})},
    view:age=>{
      hook.frame(age)
      if(age<2.75)return {eye:on(1.95-.06*age,-1.25,1.22),aim:on(-1.6,-.62,1.24),fov:44}
      const u=smooth(age,2.9,5.5)
      return {eye:on(1.05,-.75,1.5),aim:[0,1,2].map(i=>lerp(on(-.05,.7,0)[i],on(-1.1,5.2,.35)[i],u)) as unknown as P,fov:42}
    }})
}

/** Between two rows at sunset: somebody has been in Una's vegetable patch. */
export function tastedTurnip(context:BeatContext) {
  const {field,ctx}=context
  if(!field||!ctx||!('story' in field))return
  const {story}=field as Story, {ground}=ctx, bed={x:-4.81,z:-10.1,yaw:.129}
  const c=Math.cos(bed.yaw), s=Math.sin(bed.yaw)
  // The row's own frame: x along it, z out towards the lens.
  const on=(x:number,y:number,z:number):P=>{const px=bed.x+c*x+s*z, pz=bed.z-s*x+c*z;return [px,ground(px,pz)+y,pz]}
  const group=new T.Group(), a=on(-.42,0,.62), b=on(-.05,0,1.5)
  group.name='Rófurnar hennar Unu'
  group.add(turnipRow(ground,bed),
    hoofprints(trail([a[0],a[2]],[b[0],b[2]],.4,.05),ground,0x160d08,2.1))
  ctx.root.add(group)
  let quiet=0
  cut(context,{length:5,line:{cue:'s03-mid-3',at:1.1},
    // On the way to the third row, when nobody else is on the radio.
    when:dt=>{
      const between=story.phase==='drive'&&!story.step&&story.target===2&&!story.game&&!story.progress
      quiet=between?quiet+dt:0
      return quiet>=.9
    },
    begin:()=>{ctx.sceneCue?.('boots-grass',{gain:.4,pitch:1.5})},
    view:age=>{
      const u=smooth(age,.3,3.4)
      return {eye:on(lerp(1.75,.3,u),lerp(.62,.5,u),lerp(1.4,1.3,u)),aim:on(lerp(-.1,-.35,u),lerp(.3,.2,u),0),fov:lerp(48,38,u)}
    }})
}

const beats:readonly SagaBeat[]=[
  {mission:'roadworks',moment:'intro',run:answered('utkall-answer-gummi')},
  {mission:'roadworks',moment:'intro',run:partyCone},
  {mission:'quad',moment:'intro',run:bellGone},
  {mission:'mow',moment:'intro',run:mowingAlready},
  {mission:'mow',moment:'intro',run:answered('utkall-answer-gudni')},
  // The reason for the race, over the radio once Guðni has had his say at the barn.
  {mission:'rake',moment:'outro',cue:'s03-mid-2'},
  {mission:'bale',moment:'intro',run:tastedTurnip},
]

export const beatsA2:SagaUnit={
  events:{'rung-8':'duel','rung-7':'duel'},
  beats,
  relief:[{scene:'s02-open',at:11.9,relief:12.6},{scene:'s02-end',at:5,relief:8.9},{scene:'s03-end',at:5.6,relief:8.8}],
}
