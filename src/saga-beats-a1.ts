import * as T from 'three'
import { prologue } from './prologue'
import type { BeatContext, SagaUnit } from './saga-beats'
import type { Story } from './story'
import { Parts, pivot } from './story-machinery-parts'
import type { HeldCue } from './scene-sound'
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

// A short cut in the original field. Leave checkpoints, steering, the page
// and the horn game in charge of the mission. Only advance the cut's clock
// while it has the camera, and restore the exact instance before returning.
export function sheepBeats({field,ctx}:BeatContext) {
  if(!field||!ctx||!('story' in field))return
  const {story}=field as Story
  const flock=ctx.root.getObjectByName('Heim · flock')
  if(!(flock instanceof T.InstancedMesh))return
  const {ground}=ctx,arch=finishArch(ctx.root,story,ground)
  const saved=new T.Matrix4(),turned=new T.Matrix4(),ewe=new T.Vector3()
  const stride=flock.geometry.getAttribute('stride')
  const signs=['Heim · sign','Heim · destination'].map(name=>ctx.root.getObjectByName(name))
  const visible:boolean[]=[]
  const eye=new T.Vector3(),aim=new T.Vector3()
  const drive=field.update.bind(field),advance=field.advance.bind(field),dispose=field.dispose.bind(field)
  let beat:'rim'|'pen'|undefined,stopped=false,closed=false,age=0,approach=0
  let hidden=false,cue:HeldCue|undefined
  let oldPace=0,oldLook=0
  ctx.prepareCue?.('ghost')
  ctx.prepareCue?.('bleat')
  arch(0)
  const release=()=>{
    if(!beat)return
    if(beat==='rim'){
      flock.setMatrixAt(0,saved)
      stride.setY(0,oldPace);stride.setZ(0,oldLook)
      flock.instanceMatrix.needsUpdate=stride.needsUpdate=true
    } else arch(4)
    cue?.stop(.1)
    cue=undefined
    field.sagaBusy=false
    ctx.hud.hidden=hidden
    signs.forEach((object,i)=>{if(object)object.visible=visible[i]})
    beat=undefined
  }
  field.advance=()=>beat?release():advance()
  field.dispose=()=>{release();dispose()}
  field.update=(dt,input)=>{
    if(!beat){
      drive(dt,input)
      if(story.step!==1||story.game)return
      if(story.phase==='drive'&&!stopped){
        // Let the black ewe crest the rim first, clear of her leap.
        approach+=dt
        if(approach<.86)return
        stopped=true
        beat='rim'
        flock.getMatrixAt(0,saved)
        ewe.setFromMatrixPosition(saved)
        oldPace=stride.getY(0);oldLook=stride.getZ(0)
        cue=ctx.sceneCue?.('ghost',{pan:-.65,gain:.1585})
      } else if(story.phase==='outro'&&!closed){
        closed=true
        beat='pen'
      } else return
      age=0
      field.sagaBusy=true
      hidden=ctx.hud.hidden
      ctx.hud.hidden=true
      signs.forEach((object,i)=>{if(object){visible[i]=object.visible;object.visible=false}})
    }
    if(input.item){release();return}
    const before=age
    age+=dt
    if(beat==='rim'){
      const barn=marks['brekka.barn'],angle=Math.atan2(barn.x-ewe.x,barn.z-ewe.z)
      const yaw=Math.atan2(saved.elements[8],saved.elements[10])
      const d=angle-yaw,look=smooth(age,.15,.86)*(1-smooth(age,2.36,3))
      turned.makeRotationY(yaw+look*Math.atan2(Math.sin(d),Math.cos(d))).setPosition(ewe)
      const size=Math.hypot(saved.elements[0],saved.elements[2])
      turned.scale(aim.setScalar(size))
      flock.setMatrixAt(0,turned)
      stride.setY(0,0);stride.setZ(0,look)
      flock.instanceMatrix.needsUpdate=stride.needsUpdate=true
      // Catch her eyes as she stops, then cut to what she heard.
      if(age<1.67){
        const boom=angle-1.03,distance=3.48
        eye.set(ewe.x+distance*Math.sin(boom),ewe.y+1.04,ewe.z+distance*Math.cos(boom))
        aim.set(ewe.x+.29*Math.sin(angle),ewe.y+.82,ewe.z+.29*Math.cos(angle))
      } else {
        const shoulder=angle+Math.PI-.68
        eye.set(ewe.x+1.85*Math.sin(shoulder),ewe.y+1.48,ewe.z+1.85*Math.cos(shoulder))
        aim.set(barn.x,ground(barn.x,barn.z)+2.5,barn.z)
      }
      if(before<2.4&&age>=2.4)ctx.sceneCue?.('bleat',{gain:.78,pan:.08})
    } else {
      arch(age)
      const pen=story.route[1][0],house=marks['brekka.house']
      const yaw=Math.atan2(pen.x-house.x,pen.z-house.z)
      // Include the stopped Mazda, the flock and the unlit roof. Rise
      // above the verge as the leaves meet so the lambs stay in sight.
      const u=smooth(age,0,4),boom=18.75+u*1.74
      eye.set(pen.x+boom*Math.sin(yaw),0,pen.z+boom*Math.cos(yaw))
      eye.y=ground(eye.x,eye.z)+3.16+u*1.09
      aim.set(pen.x-2.6*Math.cos(yaw),ground(pen.x,pen.z)+1.52,pen.z+2.6*Math.sin(yaw))
      if(before<2.58&&age>=2.58)ctx.sceneCue?.('thunk',{gain:.57})
    }
    ctx.draw(eye,aim,beat==='pen'?43:age<1.67?34:21,dt)
    if(age>=(beat==='rim'?3:4))release()
  }
}

export const beatsA1:SagaUnit={
  prologue,
  beats:[{mission:'sheep',moment:'intro',run:sheepBeats}],
  relief:[{scene:'s01-myrkrid',at:12.5,relief:15.5}],
}
