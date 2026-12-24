import { fastNormals } from './fast-normals'
import * as T from 'three'
import { FarmKit, type Frame } from './farm-kit'
import { rallyOpeningGates, storyGateAxis, type StoryPlay } from './story-play'
import { baleStack } from './story-world-meadow'
import { feedHay } from './story-feed-hay'
import { tiedSack } from './story-sack'
import { storedCargo } from './story-errands'
import { snowFlags, type SnowPanel } from './story-snow-flags'
import { Parts } from './story-machinery-parts'
import type { StoryScene, StorySite } from './story-world'

const dark=0x182e3b, white=0xfff5df, ice=0x49c9ce, vermilion=0xe14627, gold=0xffc059
const colors=[vermilion,white,ice,gold]
const turn=Math.PI*2
const sides=[-1,1]

// A cable of festoons between timber poles. Use one double-sided surface
// for all the cloth, leaving the sagging line and lanterns in the farm kit.
function bunting(frame:Frame,width:number,height:number) {
  const points:number[]=[], tones:number[]=[]
  const color=new T.Color()
  for(const s of sides) {
    const pole=frame.ground(width*.5*s,0)
    pole.box(0x7a553e,0,height*.5,0,.155,height+.54,.155)
    pole.box(white,0,height-.04,0,.17,.36,.17)
    pole.shape('pane',gold,0,height+.27,0,.24,.26,.24)
  }
  const count=Math.ceil(width/.87)
  const y=(t:number)=>height-.76*Math.sin(t*Math.PI)
  for(let i=0;i<count;i++) {
    const t=i/count,x=(t-.5)*width,h=y(t)
    const next=(i+1)/count
    frame.beam(dark,[x,h,0],[(next-.5)*width,y(next),0],.032)
    frame.shape('pane',i%3?0xffe1a1:0xff9459,x,h-.08,0,.11,.16,.11)
    color.setHex(colors[i%4])
    for(const [dx,drop] of [[.11,0],[.7,0],[.39,.66+.14*Math.sin(i*2)]]) {
      const p=frame.point(x+dx,y(t+dx/width)-drop,drop*Math.sin(i*3.23)*.33)
      points.push(p.x,p.y,p.z)
      tones.push(color.r,color.g,color.b)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  fastNormals(geometry)
  const flags=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  flags.name='Heim · bunting'
  frame.kit.add(flags)
}

function firelight(site:StorySite,story:StoryPlay,kit:FarmKit):StoryScene {
  const stop=story.route.at(-1)![0]
  const axis=Math.atan2(-17,-12)
  const rail=kit.world.ground(stop.x,stop.z,axis).ground(0,4.5)
  const fire=kit.world.ground(stop.x-17,stop.z-12,axis)
  bunting(rail.ground(0,1.2),24,6.8)
  // Rope and low lamps mark the lookout. No lit fire during a drive.
  for(let i=-3;i<=3;i++) {
    const post=rail.ground(i*3.2,0)
    post.box(0x744637,0,.54,0,.145,1.11,.145)
    post.box(dark,0,1.19,0,.37,.45,.34)
    post.shape('pane',0xffc160,0,1.18,0,.39,.31,.36)
    post.pool(3.2,2,.53)
    if(i===3)continue
    post.beam(gold,[0,.91,0],[1.6,.68,0],.044)
    post.beam(gold,[1.6,.68,0],[3.2,.91,0],.044)
  }
  for(let i=0;i<24;i++) {
    const a=i*turn/24
    const rock=fire.ground(Math.cos(a)*2.03,Math.sin(a)*2.03,a)
    rock.shape('rock',i%3?0x4d555d:0x7a7a7b,0,.16,0,.62,.39+.18*Math.sin(i*7),.67)
  }
  const light=new FarmKit(site.ground,site.light)
  const center=light.world.ground(fire.origin.x,fire.origin.z,axis)
  center.pool(23,23,1.2)
  center.pool(9,9,1.3)
  const glow=light.finish()
  glow.name='Heim · warm snow'
  const geometry=new T.IcosahedronGeometry(1,1)
  const mat=new T.MeshBasicMaterial({toneMapped:false,vertexColors:true})
  const position=geometry.getAttribute('position')
  const tint=new T.BufferAttribute(new Float32Array(position.count*3),3)
  const color=new T.Color()
  for(let i=0;i<position.count;i++) {
    const h=position.getY(i),t=(h+1)*.5
    color.setHex(h<-.28?0xfffbc8:h<.15?0xffcb3c:h<.71?0xff7625:0xff431e)
    tint.setXYZ(i,color.r,color.g,color.b)
    position.setXYZ(i,position.getX(i)*(1.1-t),t,position.getZ(i)*(1.1-t))
  }
  geometry.setAttribute('color',tint)
  const flames=new T.InstancedMesh(geometry,mat,54)
  flames.name='Heim · bonfire'
  flames.position.copy(fire.origin)
  flames.frustumCulled=false
  site.root.add(glow,flames)
  const pose=new T.Matrix4(),scale=new T.Vector3()
  return (_,__,time)=>{
    flames.visible=glow.visible=story.phase==='outro'||story.phase==='done'
    if(!flames.visible)return
    for(let i=0;i<flames.count;i++) {
      const a=i*2.4, wave=Math.sin(i*7+time*6),drift=Math.cos(time*4+i*11)
      if(i<22) {
        const r=Math.sqrt(i/22),w=.78-r*.21
        pose.makeRotationZ(-.1+.113*drift).scale(scale.set(w,4.47-2.63*r+.52*wave,w))
          .setPosition(r*Math.sin(a)*1.18,.013,r*Math.cos(a)*1.18)
      } else {
        const t=(time*.44+i*.219)%1
        pose.makeRotationZ(-.35).scale(scale.set(.055,.17,.055).multiplyScalar(1-t*.72))
          .setPosition(Math.sin(a)*1.53+.33*wave+2.3*t*t,1.25+t*6,Math.cos(a)*1.62)
      }
      flames.setMatrixAt(i,pose)
    }
    flames.instanceMatrix.needsUpdate=true
  }
}

function gates(story:StoryPlay,kit:FarmKit,panels?:SnowPanel[]) {
  const rally=story.chapter.id==='rally'
  const route=story.route.flat()
  story.route[0].forEach((goal,i)=>{
    const {x,z,radius}=goal
    const aim=storyGateAxis(goal)
    const gate=kit.world.ground(x,z,Math.atan2(aim.x,aim.z))
    for(const side of sides) {
      const p=gate.ground(side*radius,0)
      const color=rally?vermilion:i%2?0xe04031:0x1d9eb5
      p.box(dark,0,1.69,0,.145,3.59,.145)
      p.box(white,0,2.19,0,.17,2.55,.17)
      p.box(color,0,3.61,0,.22,.29,.22)
      if(panels)panels.push({frame:p,side,color})
      else {
        p.box(color,.41*side,2.46,0,.89,1.89,.115)
        if(rally && i>=rallyOpeningGates) {
          // A two-sided wheel roundel above the arrows, clear of the road.
          p.shape('drum',dark,side*.42,3.66,0,.78,.14,.78,0,Math.PI/2)
          p.shape('drum',gold,side*.42,3.66,0,.45,.16,.45,0,Math.PI/2)
          p.shape('drum',white,side*.42,3.66,0,.18,.18,.18,0,Math.PI/2)
        }
        for(const dy of [-.31,.31]) {
          p.box(white,side*.42,2.52+dy,0,.71,.16,.13,side*Math.sign(dy)*.54)
        }
      }
      p.box(dark,0,.05,0,.81,.31,.72)
      p.box(color,0,.28,0,.68,.23,.62)
    }
  })
  if(!rally)return
  const finish=route.at(-1)!
  const axis=storyGateAxis(finish)
  const frame=kit.world.ground(finish.x,finish.z,Math.atan2(axis.x,axis.z))
  bunting(frame.ground(0,3),23,6.6)
  for(const s of sides) {
    const post=frame.ground(s*finish.radius,0)
    post.box(vermilion,0,2.27,0,.52,4.69,.44)
    for(let i=0;i<7;i++)post.box(white,0,.6+i*.56,0,.548,.26,.464)
    post.pool(4.8,4,.4)
  }
  for(let i=0;i<32;i++)for(let j=0;j<3;j++) {
    frame.box((i+j)%2===0?dark:white,(i-15.5)*.45,4.17+j*.43,0,.451,.432,.13)
  }
}

// Repeat the heart in Adda Langamma's last drawing. Crimson stays legible against
// the finish checks behind Bettý, even before the camera comes in close.
function welcomeFlag(crowd:T.Group) {
  const parts=new Parts()
  parts.bar(0xffce79,.022,[0,.18,0],[0,1.055,0])
  parts.oval(gold,[.039,.04,.039],[0,1.055,0])
  const cloth=new T.Shape()
  cloth.moveTo(0,.71)
  cloth.lineTo(.86,.71)
  cloth.lineTo(.72,.875)
  cloth.lineTo(.86,1.04)
  cloth.lineTo(0,1.04)
  parts.add(0xed1c39,new T.ShapeGeometry(cloth))
  const heart=new T.Shape()
  heart.moveTo(0,-.12)
  heart.bezierCurveTo(-.31,.074,-.09,.188,0,.068)
  heart.bezierCurveTo(.09,.188,.31,.074,0,-.12)
  parts.add(white,new T.ShapeGeometry(heart,10).translate(.35,.875,.006))
  // Keep the heart in the book's colours in the shade of the finish arch.
  const flag=parts.finish(crowd,'Heim · Bettý',new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  flag.matrixAutoUpdate=false
  return flag
}

// A little grandstand either side of the lane. The camera cuts to these
// spectators only after the car has stopped and driving input is locked.
function neighbours(site:StorySite,story:StoryPlay):StoryScene {
  const kit=new FarmKit(site.ground,site.light)
  const finish=story.route[1][0], axis=storyGateAxis(finish)
  const frame=kit.world.ground(finish.x,finish.z,Math.atan2(axis.x,axis.z))
  const coats=[0x5b90be,0xec6832,0x7b4485,0x116d75,0xc8ccad,0xd99121]
  // The reunion mark in StoryCinema is off to one side of the finish.
  // Local +Z points out through the railing and the spectators' faces.
  function faceFamily(place:Frame) {
    const {x,z}=place.origin
    return place.at(0,0,0,Math.atan2(-915.5-x,-2426-z)-place.yaw)
  }
  const poses:T.Matrix4[]=[]
  let flagBearer=0
  for(const side of sides) {
    const stand=faceFamily(frame.ground(side*7.8,8))
    stand.box(dark,0,.05,0,6.36,1.18,2.15)
    stand.box(0xa0754c,0,.67,0,6.46,.15,2.26)
    for(let i=-3;i<=3;i++) {
      stand.box(0xe0cfaa,i,.95,1.01,.11,1.02,.12)
      stand.box(i%2?ice:vermilion,i,.86,1.08,.92,.72,.06)
    }
    stand.box(white,0,1.45,1.02,6.41,.13,.15)
    const count=side===1?5:6
    for(let i=0;i<count;i++) {
      // Leave a gap behind Jói's head in the opening two-shot.
      const seat=(i-(count-1)*.5)*.974+(side===1?.38:0)
      const visitor=faceFamily(stand.at(seat,.74,.14*Math.cos(3*i)))
      // Leave a strip of sky between the waving cloth and the adjacent hat.
      const h=side===1&&i===2?1.43:1.48+.17*Math.cos(i*2+side)
      const betty=side===1&&i===1
      if(betty)flagBearer=poses.length
      const coat=betty?0x28687a:coats[(i+(side>0?2:0))%coats.length]
      const scarf=betty?0xde4145:colors[(i+1)%4]
      for(const s of sides) {
        visitor.box(dark,s*.115,.365,0,.175,.754,.23)
        visitor.box(0x2e2f3b,s*.115,.074,.049,.202,.15,.318)
      }
      visitor.shape('rock',coat,0,h-.47,0,.71,.99,.53)
      visitor.shape('drum',coat,0,h-.67,0,.58,.44,.46)
      visitor.shape('rock',0xe7aa7f,0,h+.041,0,.384,.459,.398)
      visitor.shape('drum',scarf,0,h-.16,0,.487,.128,.42)
      visitor.box(scarf,.119,h-.29,.223,.12,.339,.051,.15)
      if(betty) {
        visitor.shape('rock',0xabc0cc,0,h+.186,-.036,.449,.269,.446)
        visitor.shape('rock',0xfff4df,-.075,h+.18,.12,.31,.121,.122,.31)
        visitor.shape('rock',0xc4d4da,-.173,h+.302,-.06,.214,.209,.218)
        visitor.shape('drum',0xa32438,0,h-.223,0,.475,.074,.447)
      } else {
        visitor.shape('rock',coat,0,h+.212,-.016,.431,.257,.437)
        visitor.shape('drum',scarf,0,h+.157,0,.433,.083,.43)
        visitor.shape('rock',white,0,h+.35,-.01,.129,.119,.12)
      }
      for(const s of sides) {
        visitor.box(dark,s*.067,h+.062,.183,.036,.044,.034)
        visitor.box(0x713322,s*.031,h-.022,.176,.071,.023,.029,s*.32)
      }
      visitor.beam(coat,[-.184,h-.28,0],[-.371,h-.6,.16],.165)
      visitor.shape('rock',scarf,-.37,h-.63,.16,.18,.215,.18)
      visitor.beam(coat,[.207,h-.32,0],[.402,h-.032,.023],.158)
      poses.push(new T.Matrix4().makeRotationY(visitor.yaw).setPosition(visitor.point(.402,h-.032,.023)))
    }
  }
  const crowd=kit.finish()
  crowd.name='Heim · stands'
  crowd.visible=false
  const flag=welcomeFlag(crowd)
  const waves=new T.InstancedMesh(new T.CapsuleGeometry(.08,.27,3,6).translate(0,.187,0),
    new T.MeshLambertMaterial({color:white}),poses.length)
  waves.frustumCulled=false
  crowd.add(waves)
  site.root.add(crowd)
  const pose=new T.Matrix4()
  return (_,__,time)=>{
    crowd.visible=story.phase==='outro'||story.phase==='done'
    if(!crowd.visible)return
    for(let i=0;i<poses.length;i++) {
      // Wave across the shoulder, keeping the mitten clear of the eyes.
      // The short pennant has to clear the next hat and the top of the close shot.
      const angle=i===flagBearer?.072*Math.sin(3.6*time):.38*Math.sin(6.3*time+i*2.7)-.07
      pose.makeRotationZ(angle).premultiply(poses[i])
      waves.setMatrixAt(i,pose)
      if(i===flagBearer) {
        flag.matrix.copy(pose)
        flag.matrixWorldNeedsUpdate=true
      }
    }
    waves.instanceMatrix.needsUpdate=true
  }
}

// Three independently fillable racks. The sheep walk back to the hay
// only when the driver has completed the corresponding delivery.
function winterFeed(site:StorySite,story:StoryPlay):StoryScene {
  const stack=baleStack(site)
  const hay=feedHay(site,story)
  return (run,dt,time)=>{
    stack(story.step?0:3-Math.round(story.progress*3))
    hay(run,dt,time)
  }
}

function errands(site:StorySite,story:StoryPlay,kit:FarmKit):StoryScene {
  const wood=story.chapter.id==='bonfire'
  const stop=story.route[1][0]
  const bin=kit.world.ground(stop.x,stop.z).ground(0,4.3,.44)
  if(wood) {
    bunting(bin,11,4.88)
    bin.box(0x885a39,0,.35,0,3.2,.26,1.61)
    for(const s of sides)bin.box(dark,s*1.46,.62,0,.15,1.39,1.77)
  } else {
    bin.box(0x1e656c,0,.22,0,4.32,.52,2.16)
    for(const s of sides) {
      bin.box(0x247d83,s*2.08,.85,0,.18,1.46,2.16)
      bin.box(0x227377,0,.86,s*1.03,4.29,1.45,.18)
      bin.box(0x56bdb3,0,1.61,s*1.03,4.48,.15,.29)
      for(let j=-3;j<=3;j++)bin.box(0x206168,j*.59,.93,s*1.15,.11,1.18,.08)
      for(const u of sides)for(let j=0;j<4;j++) {
        bin.box(j%2?white:vermilion,u*1.93,.6+j*.23,s*1.17,.36,.22,.08)
      }
    }
    bin.shade(5,2.7,.5)
  }
  const loads=story.route[0].map(({x,z},i)=>{
    let load:T.Object3D
    if(wood) {
      const cargo=new FarmKit(site.ground,site.light)
      const p=cargo.world
      for(let j=0;j<6;j++) {
        p.box(j%2?0xd9944c:0xfac783,.03*Math.sin(j*3),.078+j*.15,0,2.14,.145,.83)
      }
      for(const s of sides)p.box(dark,s*.71,.47,0,.072,.95,.88)
      load=cargo.finish()
    } else {
      const sack=tiedSack(i)
      sack.geometry.scale(1.35,1.45,1.35)
      load=sack
    }
    load.name=wood?'Heim · clean timber':'Heim · tied bag'
    load.position.set(x,site.ground(x,z),z)
    load.rotation.y=.34+i
    site.root.add(load)
    return load
  })
  return ()=>{
    loads.forEach((load,i)=>{
      const stored=storedCargo(story,i)
      if(stored) {
        load.position.copy(bin.point(wood?0:(i-1)*1.1,wood?.48+i*.93:.39,0))
        load.rotation.y=bin.yaw
      }
      load.visible=stored||story.step===0&&i>=story.target
      load.scale.setScalar(stored?1:story.target===i?1-story.progress*.73:1)
    })
  }
}

export function farmWork(site:StorySite,story:StoryPlay):StoryScene {
  if(story.chapter.id==='feed')return winterFeed(site,story)
  const kit=new FarmKit(site.ground,site.light)
  const scenes:StoryScene[]=[]
  switch(story.chapter.id) {
    case 'bonfire':scenes.push(firelight(site,story,kit),errands(site,story,kit));break
    case 'rubbish':scenes.push(errands(site,story,kit));break
    case 'rally':scenes.push(neighbours(site,story));gates(story,kit);break
    case 'snowmobile':{
      const panels:SnowPanel[]=[]
      gates(story,kit,panels)
      scenes.push(snowFlags(site,story,kit,panels))
      break
    }
  }
  const props=kit.finish()
  props.name='Heim · '+story.chapter.id+' props'
  site.root.add(props)
  return (run,dt,time)=>{for(const scene of scenes)scene(run,dt,time)}
}
