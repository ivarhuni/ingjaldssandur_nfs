import * as T from 'three'
import { closing } from './closing'
import { prologue } from './prologue'
import type { BeatContext, SagaUnit } from './saga-beats'
import type { Story } from './story'
import { Parts, pivot } from './story-machinery-parts'
import { marksA1 as marks } from './cutscenes/marks-a1'

const smooth=T.MathUtils.smoothstep

// Build against the real flared posts of the fold, not the vehicle's
// stopping position. Both leaves turn clear of the three sheep inside.
function finishArch(root:T.Group,story:Story['story'],ground:(x:number,z:number)=>number) {
  const pen=story.route[1][0],last=story.route[0].at(-1)!
  const yaw=Math.atan2(pen.x-last.x,pen.z-last.z)
  const gate=pivot(root,'Brekka · markbogi',pen.x,ground(pen.x,pen.z),pen.z)
  gate.rotation.y=yaw
  const p=new Parts(),teal=0x158987,cream=0xffefc1
  const leaves=[-1,1].map(side=>{
    p.box(teal,[.21,5.2,.21],[6*side,1.8,3])
    p.bar(cream,.09,[6*side,3.26,3],[4.8*side,4.42,3])
    // The assisted outbound line crosses the approach to the fold.
    // Bi-fold leaves stack inside it. The middle hinge travels less than
    // three metres, short of the sheep already standing in their stalls.
    const half=2.8
    // Fix each hinge just inside the flare, on its two wooden rails.
    for(const y of [.38,.94])p.bar(0x435360,.073,[side*5.76,y,3.56],[side*5.6,y,3.56])
    const leaf=pivot(gate,'Hlið',2*half*side,0,3.56)
    const inner=pivot(leaf,'Hlið · löm',-side*half,0,0)
    for(const section of [leaf,inner]){
      const wood=new Parts()
      for(const y of [.38,.94])wood.box(0xd5a068,[half-.02,.115,.092],[-side*half/2,y,0])
      for(let i=section===leaf?0:1;i<=3;i++)wood.box(0x805536,[.096,1.12,.1],[-side*i*half/3,.62,0])
      wood.bar(0xd6ad74,.057,[0,.94,.06],[-side*half,.38,.06])
      wood.finish(section,'Hlið · láréttur')
    }
    return {leaf,inner,side}
  })
  p.box(teal,[12.33,.28,.23],[0,4.42,3])
  for(let i=0;i<21;i++){
    const x=(i-10)*.56
    p.box(i%2?teal:cream,[.56,.49,.08],[x,4.03,3])
  }
  p.finish(gate,'Rétt · mark')
  return (t:number)=>{
    const open=1-smooth(t,.38,2.64)
    for(const {leaf,inner,side} of leaves){
      leaf.rotation.y=side*1.1*open
      inner.rotation.y=-side*2.574*open
    }
  }
}

/** The gate falls to in this much of the last picture, and how much quicker than it was drawn. */
const shutIn=1.35, brisk=2.64/shutIn
// The gate closes behind the three ewes, in the same seconds in which the page
// ends (closing.ts). Its words stay on the glass, and its clock runs on.
export function sheepBeats({field,ctx}:BeatContext) {
  if(!field||!ctx||!('story' in field))return
  const page=field as Story, {story}=page
  const {ground}=ctx,arch=finishArch(ctx.root,story,ground)
  const sign=ctx.root.getObjectByName('The way')
  const eye=new T.Vector3(),aim=new T.Vector3()
  const drive=field.update.bind(field),advance=field.advance.bind(field),dispose=field.dispose.bind(field)
  let shutting=false,closed=false,age=0,shown=false,hidden:HTMLElement[]=[]
  arch(0)
  const release=()=>{
    if(!shutting)return
    arch(4)
    for(const part of hidden)part.hidden=false
    hidden=[]
    if(sign)sign.visible=shown
    shutting=false
  }
  field.advance=()=>{release();advance()}
  field.dispose=()=>{release();dispose()}
  field.update=(dt,input)=>{
    if(!shutting){
      drive(dt,input)
      if(closed||story.phase!=='outro')return
      closed=shutting=true
      age=0
      // Whoever speaks stays in the picture, with his words.
      hidden=([...ctx.hud.children??[]] as HTMLElement[]).filter(part=>!part.hidden&&!part.classList.contains('mission-kit'))
      for(const part of hidden)part.hidden=true
      if(sign){shown=sign.visible;sign.visible=false}
    }
    else {
      page.closes(dt,release)
      if(!shutting)return
    }
    const before=age
    age+=dt
    arch(age*brisk)
    const pen=story.route[1][0],house=marks['brekka.house']
    const yaw=Math.atan2(pen.x-house.x,pen.z-house.z)
    // Include the stopped Mazda, the flock and the unlit roof. Rise
    // above the verge as the leaves meet so the lambs stay in sight.
    const u=smooth(age,0,closing),boom=18.75+u*1.74
    eye.set(pen.x+boom*Math.sin(yaw),0,pen.z+boom*Math.cos(yaw))
    eye.y=ground(eye.x,eye.z)+3.16+u*1.09
    aim.set(pen.x-2.6*Math.cos(yaw),ground(pen.x,pen.z)+1.52,pen.z+2.6*Math.sin(yaw))
    if(before*brisk<2.58&&age*brisk>=2.58)ctx.sceneCue?.('thunk',{gain:.57})
    ctx.draw(eye,aim,43,dt)
    // Without the frame of the missions nobody ends the page: the gate gives the lens back by itself.
    if(!ctx.kit&&age>=closing)release()
  }
}

export const beatsA1:SagaUnit={
  prologue,
  beats:[
    {mission:'sheep',moment:'intro',run:sheepBeats},
    // The first lever: why it may be pulled now, in place of the cheer (readyCall).
    {mission:'brekka',moment:'ready',cue:'s01-mid-2'},
  ],
  relief:[{scene:'s01-myrkrid',at:12.5,relief:15.5}],
}
