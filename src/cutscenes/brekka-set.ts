import * as T from 'three'
import { Parts, pivot } from '../story-machinery-parts'
import type { Pose } from '../cutscene-camera'
import type { FieldContext } from '../field'
import type { MarkPoint } from '../cutscene-set'
import { marksA1 as marks } from './marks-a1'
import { Glows, neon } from './night-lights'
import { makeHeroes, heroPose, tappedActs } from '../cutscene-actors'
import { sceneActs, type ActorId, type Cutscene, type MarkId } from '../cutscene'
import type { SceneTaps } from '../cutscene-set'
import { makeVehicle } from '../vehicle'
import { marks as allMarks } from './marks'
import { Shadows } from '../shadows'
import { emptySeat } from '../cutscene-cast'

const ivory=0xffebba, brass=0xcf8d43, dark=0x261f2a, wood=0x884525

/** Same placement and high-corner correction as scenery.ts. Reuse the actual
 * farmhouse and L-shaped sheep shed, including their weathering, at every
 * season. Only the film props are children of this group. */
function floor(ctx:Pick<FieldContext,'ground'>,m:MarkPoint){
  let y=ctx.ground(m.x,m.z)
  for(let i=0;i<=3;i++)for(let j=0;j<=5;j++){
    const a=7.1*(i/3-.5),b=13.6*(j/5-.5)
    y=Math.max(y,ctx.ground(m.x+a*Math.sin(m.yaw)+b*Math.cos(m.yaw),
      m.z-a*Math.cos(m.yaw)+b*Math.sin(m.yaw))-.39)
  }
  return y
}

function receiver(parent:T.Group) {
  const p=new Parts()
  // Rounded walnut case, gold bezel, green cloth, Bakelite tuning wheels.
  p.box(0xd5bd8f,[1.22,.09,.55],[0,-.06,-.04],.018)
  p.box(0x5f2d21,[.83,.46,.31],[0,.23,0],.06)
  p.box(brass,[.8,.422,.064],[0,.23,.133],.029)
  p.box(dark,[.77,.396,.04],[0,.23,.16],.018)
  p.box(0x315350,[.365,.35,.018],[-.18,.23,.184],.014)
  for(let i=0;i<15;i++)p.box(0xc99b62,[.345,.008,.012],[-.18,.078+i*.022,.196])
  for(const x of [.097,.28]){
    p.bar(brass,.059,[x,.132,.18],[x,.132,.203],18)
    p.bar(dark,.047,[x,.132,.203],[x,.132,.23],18)
    p.box(ivory,[.009,.031,.007],[x,.151,.231])
  }
  p.box(brass,[.324,.137,.021],[.185,.307,.189],.01)
  for(let j=0;j<23;j++)p.box(dark,[.003,j%5?.022:.045,.004],[.045+j*.0126,.337,.211])
  p.bar(0xa5a8a0,.006,[-.31,.45,-.015],[.09,.95,-.035],6)
  p.finish(parent,'Útvarp Sandur · walnut and woven cloth')
  const glass=new T.Mesh(new T.BoxGeometry(.307,.12,.007),new T.MeshBasicMaterial({color:0xffc24e}))
  glass.position.set(.185,.307,.204)
  const needle=new T.Mesh(new T.BoxGeometry(.009,.113,.006),new T.MeshBasicMaterial({color:0xe83920}))
  needle.position.set(.17,.307,.217)
  const glow=new Glows(1)
  glow.add(0xffaa39,.51,0,.182,.298,.24,.45,0)
  parent.add(glass,needle,glow.mesh)
  return (t:number,power:number)=>{
    needle.position.x=.19+.014*Math.sin(t*4)
    glass.material.color.setHex(0xffc24e).multiplyScalar(.15+.85*power)
    glow.dim(0,power*(.42+.10*Math.sin(8*t)))
  }
}

/** Add root to the film's set. frame(t, power) takes a continuous lamp
 * level from zero to one and never touches the player's saved sign state. */
export function brekkaSet(ctx:Pick<FieldContext,'ground'>) {
  const root=new T.Group()
  root.name='Brekka · hlað'
  const house=marks['brekka.house'], y=floor(ctx,house)
  const place=(name:string,m:MarkPoint,height=ctx.ground(m.x,m.z))=>{
    const node=pivot(root,name,m.x,height,m.z)
    node.rotation.y=Math.PI-m.yaw
    return node
  }
  const yard=place('Hlað',marks['brekka.yard'])
  const barn=place('Hlaða · suðurstafn',marks['brekka.barn'])
  const desk=place('Eldhúsgluggi',marks['brekka.radio'],y+1.29)
  const tune=receiver(desk)
  const p=new Parts()
  // Coil the spare lead on the barn jamb, next to the ceramic switch.
  p.box(wood,[.36,.72,.12],[2.56,1.5,0],.025)
  p.box(ivory,[.25,.33,.16],[2.56,1.53,.115],.045)
  p.bar(dark,.048,[2.56,1.52,.205],[2.56,1.68,.318])
  for(let i=0;i<3;i++)p.add(0xd85921,new T.TorusGeometry(.225,.022,5,21).translate(2.56,.917,.13+i*.042))
  p.finish(barn,'Hlaða · rofi')
  // The same two runs as the working neon sign. One indexed batch for
  // the glass. The glow is brightest at each of the four corners.
  const eaves=pivot(root,'Græna þakið',house.x,y,house.z)
  eaves.rotation.y=Math.PI/2-house.yaw
  const tubes=new Parts(),lights=new Glows(42)
  const a=3.98,b=7.23,h=5.55,peak=6.86,ridge=3.023
  for(const s of [-1,1]){
    for(let j=1;j<=19;j++)lights.add(neon.brekka,1.76,0,s*(a+.04),h,(j/10-1)*b,.3,0)
    tubes.bar(neon.brekka,.106,[s*a,h,-b],[s*a,h,b],6)
    tubes.bar(neon.brekka,.104,[-a,h,s*b],[a,h,s*b],6)
    for(const q of [-1,1]){
      tubes.bar(neon.brekka,.104,[q*a,h,s*b],[0,peak,s*ridge],6)
      lights.add(neon.brekka,1.65,.009,q*a,h,s*b,.5,0)
    }
  }
  tubes.bar(neon.brekka,.104,[0,peak,-ridge],[0,peak,ridge],6)
  const glass=new T.MeshBasicMaterial({toneMapped:false})
  tubes.finish(eaves,'Brekka · gler',glass)
  eaves.add(lights.mesh)
  function frame(t:number,power=1){
    glass.color.setHex(0x1d302e).lerp(new T.Color(neon.brekka),power)
    for(let i=0;i<42;i++)lights.dim(i,power*(i%21>=19?.84:.42))
    tune(t,power)
  }
  frame(0)
  return {root,yard,barn,desk,eaves,frame}
}

// The two scenes share this stage, including both heroes and the *same*
// plain CX-30. Pose and look are time-addressable, independent of frame().
export function brekkaStage(ctx:FieldContext,scene:Cutscene) {
  const root=new T.Group(), home=brekkaSet(ctx), heroes=makeHeroes('sheep')
  root.name='Cutscene · '+scene.id
  const driver=makeVehicle(ctx.car,{...ctx.tune(ctx.car),paint:ctx.car.paint,wing:false,neon:false})
  ctx.prepareVehicle?.(driver)
  Shadows.prepare(driver.root)
  emptySeat(driver.root)
  root.add(home.root,driver.root,heroes.root)
  ctx.root.add(root)
  const acts=sceneActs(scene)
  function mark(id:MarkId|ActorId):Pose {
    const key=id==='car'?'brekka.yard':id==='rival'?'brekka.lancer':
      id==='aron'?'brekka.aron':id==='joi'?'brekka.joi':id==='arelia'?'brekka.door':id
    const m=allMarks[key as keyof typeof allMarks]
    if(!m)throw new Error('Missing stage direction for '+id)
    return {...m,y:ctx.ground(m.x,m.z)}
  }
  function stand(t:number,taps:SceneTaps,pose:(id:'aron'|'joi')=>MarkPoint,pair=heroes) {
    const played=tappedActs(acts,taps.history??{})
    for(const who of ['aron','joi'] as const){
      const hero=pair[who],p=pose(who)
      hero.bust(false)
      hero.rig.position.set(p.x,ctx.ground(p.x,p.z),p.z)
      hero.rig.rotation.y=Math.PI-p.yaw
      hero.apply(heroPose(who,played,t,act=>{
        if(!act.toward)return
        const target=mark(act.toward as MarkId)
        const x=target.x-p.x,z=target.z-p.z
        const dy=target.y+(act.toward==='brekka.house'?6:1.35)-hero.rig.position.y-hero.eyeHeight
        const a=Math.atan2(x,z)-hero.rig.rotation.y
        return {yaw:Math.atan2(Math.sin(a),Math.cos(a)),pitch:-Math.atan2(dy,Math.hypot(x,z))}
      },taps[who]))
    }
  }
  return {root,home,heroes,driver,ground:ctx.ground,mark,stand,acts}
}
