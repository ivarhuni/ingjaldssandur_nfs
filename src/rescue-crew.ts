import * as T from 'three'
import { mixed, skins, type Body } from './cast-body'
import { perform, type Act } from './cast-acts'
import { CastFigure, type Pose } from './cast-figure'
import { castMaterial } from './cast-kit'
import type { Look } from './cast-people'
import { held } from './cast-props'
import { places } from './rescue-craft'
import { pivot } from './story-machinery-parts'

// The three on board, in the game's own people style. Blær, the captain, whose
// name is a gentle breeze: a walrus moustache, a mug that has never spilled.
// Garpur, the winch man, whose name means daredevil and who jumps before
// anybody has said so. Talía, the winch operator, whose name is the pulley
// itself, and who counts everything.

export type CrewId='blaer'|'garpur'|'talia'
export const crewNames:Record<CrewId,string>={blaer:'Blær',garpur:'Garpur',talia:'Talía'}

const suit=0xff6a1a, deep=0xd94a0c, silver=0xe9eef0, navy=0x14264a, strap=0x20262e, sole=0x14171c

/** An orange survival suit: silver bands that shine, a navy yoke, a harness, big boots. */
function suited(b:Body,patch:number) {
  b.torso((i,row)=>row===6?navy:row===5?(i%7===0?silver:navy):row===3?silver:row===0?strap:i===3||i===11?deep:suit)
  b.collar(navy,{gap:22,low:131,high:142,spread:1.2,n:7})
  b.zip(0xffd34d,80,130,1.2)
  b.sleeves((row,i)=>row<=1?navy:row===3?silver:row===5?silver:row===6?strap:i===2?deep:suit,1.12)
  b.legs((i,row)=>row===1?silver:row===3&&i%4===1?deep:suit)
  b.shoes(strap,sole,{top:30,cuff:navy,toe:0xffc21a})
  // Harness: over the shoulders, round the thighs, a big ring on the chest.
  for(const s of [1,-1])b.ribbon(b.chest(1.5),[[s*13,133],[s*9,118],[s*3,108]],3.2,strap,'chest')
  b.ribbon(b.round(1.5),Array.from({length:17},(_,i)=>[i*22.5,103] as const),3.6,strap,b.trunk)
  b.ball(b.chest(2.6)(0,108),[3.6,3.6,1.4],0xc9d0d5,'chest',10,3)
  b.plate(b.chest(1.7),[[6,126],[14,124.6],[13.4,117],[6,118]],patch,'chest')
}
/** A flying helmet with cups, a boom at the mouth and a visor on a hinge. */
function helmet(b:Body,shell:number,band:number,glass:number,draw?:(on:(lift:number)=>(u:number,v:number)=>readonly [number,number,number])=>void) {
  b.hair(deg=>Math.abs(deg)<52?20.5:Math.abs(deg)<76?13:1.8,(_,t)=>3.6+1.5*Math.sin(Math.PI*(.25+t*.6)),(i,row)=>row===1?band:row>3&&(i<1||i>12)?band:shell,{rows:4,crown:5.6})
  for(const s of [1,-1]) {
    b.ball([s*16.6,10.8,.4],[3.6,6.4,5.6],(_,row)=>row===1?strap:band,'head',10,4)
    b.tube([[s*15.6,3.4,4],[s*11.6,-2.2,8.6],[s*3,-4.8,11]],[[1.1,.8],[1.1,.8],[1.1,.8]],strap,'head',4)
  }
  b.tube([[17.8,8,3],[15.6,4.6,11.4],[7.4,3.4,15.6]],[[.7,.7],[.7,.7],[1.3,1.1]],strap,'head',5)
  const on=(lift:number)=>(u:number,v:number)=>b.skullAt(u,v,lift)
  b.swayAt=[0,b.headY+14*b.hs,b.hs]
  b.ribbon(on(4.4),[[-70,14.8],[-52,14.4],[-34,14.2],[-16,14],[0,14],[16,14],[34,14.2],[52,14.4],[70,14.8]],[5,8,9.4,10,10.2,10,9.4,8,5],glass,'sway')
  b.ribbon(on(4.8),[[-48,17.2],[-30,17.8],[-12,18]],[.7,1.8,.7],mixed(glass,0xffffff,.65),'sway')
  b.ribbon(on(4.6),[[-72,18.8],[-40,19.4],[0,19.6],[40,19.4],[72,18.8]],1.4,strap,'sway')
  draw?.(on)
}
const star=(cx:number,cy:number,r:number)=>Array.from({length:10},(_,i)=>{const a=Math.PI*i/5, k=i%2?r*.42:r;return [cx+k*Math.sin(a)*3,cy+k*Math.cos(a)] as const})

export const crewLooks:Record<CrewId,Look>={
  blaer:{name:'Blær',build:{height:182,head:1.03,shoulder:1.04,girth:1.16,waist:1.18,hip:1.04},jaw:'round',skin:skins.ruddy,habit:'easy',beat:9,lid:.34,visor:true,
    head(b) {
      b.head3(skins.ruddy)
      b.nose(skins.ruddy,'round')
      b.eyes({iris:0x5f8fb4,tired:1},skins.ruddy)
      b.brows(0xe6e8e8,{thick:2.1,tilt:-.2})
      b.mouth('smile',0x713331)
      b.moustache(0xf3f4f1,{wide:9.4,deep:3.4,droop:4.2,y:7.2})
      helmet(b,0xf6f7f4,0x0b3f8f,0x2a6f8e,on=>{
        // Four gold bars on the brow: the captain.
        for(let i=0;i<4;i++)b.plate(on(5.3),[[-9+i*5,27.6],[-6.4+i*5,27.6],[-6.4+i*5,24.4],[-9+i*5,24.4]],0xffc21a,'head')
      })
    },clothes:b=>suited(b,0xffc21a)},
  garpur:{name:'Garpur',build:{height:188,head:.98,shoulder:1.2,girth:1.06,waist:.92,limb:1.16},jaw:'square',skin:skins.copper,habit:'hips',beat:19,visor:true,
    head(b) {
      b.head3(skins.copper,{stubble:0x9c5a43})
      b.nose(skins.copper,'square')
      b.eyes({iris:0x3f9a6a},skins.copper)
      b.brows(0x5a2f1c,{thick:1.9,tilt:.9})
      b.mouth('grin')
      helmet(b,0xd3182b,0xffc21a,0xffa51f,on=>{
        b.plate(on(5.6),star(0,25.8,3.5),0xffffff,'head')
        for(const s of [1,-1])b.plate(on(5.2),[[s*36,20],[s*52,27],[s*60,22],[s*76,27],[s*86,20.4],[s*104,24],[s*112,18],[s*60,18]],0xff8a1a,'head')
      })
    },clothes:b=>suited(b,0xd3182b)},
  talia:{name:'Talía',build:{height:166,head:.99,shoulder:.9,girth:.96,waist:.94,limb:.94},jaw:'heart',skin:skins.peach,habit:'easy',beat:16,visor:true,
    head(b) {
      b.head3(skins.peach)
      b.nose(skins.peach,'fine')
      b.eyes({iris:0x7a5230},skins.peach)
      b.brows(0x7a3f22,{thick:1.2,rise:.5})
      b.mouth('smile')
      for(const s of [1,-1])for(const [x,y] of [[6.4,9.8],[8.6,10.6],[7.6,8.4],[4.8,8.8]] as const)b.plate(b.face(.3),Array.from({length:5},(_,i)=>[s*x+.42*Math.cos(i*1.257),y+.42*Math.sin(i*1.257)] as const),0xc4744f,'head')
      // Two braids out from under the helmet.
      for(const s of [1,-1])b.tube([[s*11,2,-6],[s*13.6,-5,-5],[s*13,-14,-1],[s*12,-21,2]],[[2.4,2.2],[2.9,2.5],[2.5,2.1],[1,.9]],i=>i%2?0xc8622a:0xa84a1e,'head',6)
      for(const s of [1,-1])b.ball([s*12.4,-16.6,.2],[2.6,1.4,2.4],0x25c3b4,'head',7,3)
      helmet(b,0x25c3b4,0xf6f7f4,0x35506e,on=>{
        // Her tally, five and five.
        for(let k=0;k<2;k++) {
          for(let i=0;i<4;i++)b.ribbon(on(5.6),[[-22+k*24+i*4.4,27.4],[-22+k*24+i*4.4,23.4]],.9,navy,'head')
          b.ribbon(on(5.7),[[-24+k*24,23.6],[-6+k*24,27.2]],.9,navy,'head')
        }
      })
    },clothes:b=>suited(b,0x25c3b4)},
}

export interface Role {readonly rig:T.Group, readonly figure:CastFigure, acts:Act[], voice:number, seat?:Pose['seat'], tweak?:(pose:Pose,t:number)=>void}

/** Three figures: two in the machine, one on the end of the cable. */
export class RescueCrew {
  readonly blaer:Role
  readonly garpur:Role
  readonly talia:Role
  private readonly material=castMaterial(1.15,1)
  private time=0
  constructor(cabin:T.Group,world:T.Group) {
    const role=(id:CrewId,parent:T.Group):Role=>{
      const rig=pivot(parent,'TF-LÓA · '+crewNames[id]), figure=new CastFigure(crewLooks[id],this.material)
      rig.add(figure.root)
      return {rig,figure,acts:[],voice:0}
    }
    this.blaer=role('blaer',cabin)
    this.blaer.rig.position.set(...places.captain)
    this.blaer.rig.rotation.y=Math.PI
    this.blaer.seat={height:.55,reach:.50,drop:.50}
    held.mug(this.blaer.figure,this.material,0x0b3f8f)
    this.talia=role('talia',cabin)
    this.talia.rig.position.set(...places.sill)
    this.talia.rig.rotation.y=Math.PI/2
    // She sits in the doorway with her boots out in the wind.
    this.talia.seat={height:.02,reach:.40,drop:.40}
    this.garpur=role('garpur',world)
  }
  get clock() {return this.time}
  /** Somebody does something from now on, on top of what they were doing. */
  cue(who:CrewId,...acts:Act[]) {
    const role=this[who]
    role.acts=[...role.acts.filter(a=>this.time<a.t+(a.dur??1e9)+.5),...acts.map(a=>({...a,t:this.time+a.t}))].slice(-8)
  }
  settle(who:CrewId,...acts:Act[]) {
    this[who].acts=acts.map(a=>({...a,t:this.time+a.t}))
  }
  update(dt:number) {
    this.time+=dt
    for(const role of [this.blaer,this.garpur,this.talia]) {
      if(!role.rig.visible)continue
      const pose=perform(role.figure,role.acts,this.time,{seat:role.seat,voice:role.voice||undefined})
      role.tweak?.(pose,this.time)
      role.figure.pose(pose)
    }
  }
}
