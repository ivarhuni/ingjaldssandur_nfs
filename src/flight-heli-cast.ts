import { fastNormals } from './fast-normals'
import * as T from 'three'
import { cars, makeTune } from './cars'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { ring } from './ear'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { runway } from './flight-routes'
import { Parts, dark, pivot, yellow } from './story-machinery-parts'
import { terrainFor } from './terrain-height'
import { makeVehicle } from './vehicle'
import { visitors } from './wildlife-models'
import { castMaterial } from './cast-kit'
import { blocking, CastFigure, perform, type Act } from './cutscene-cast'

// Þyrlubjörgun's cast (spec heli 3 and 11.2): Gummi í Ástúni beside his red
// Massey with one rear wheel gone and a rut leading north, a storybook puffin
// on a driftwood log by the wheel, the lamb on a gravel bar in Áin and black
// Kolla in Brekka's home field. Every state follows play.target, progress
// and since, so a resumed flight shows the same scene without replaying it.
// Nobody and no animal comes within 10 m of a turning rotor.

const smooth=T.MathUtils.smoothstep

// Gummi í Ástúni from the story's cast (src/cutscene-cast.ts).
function gummi(parent:T.Group) {
  const rig=pivot(parent,'Flight · Gummi'), figure=new CastFigure('gummi',castMaterial())
  rig.add(figure.root)
  const stand=blocking({x:0,z:0,yaw:0},[],figure)
  return {rig,act:(acts:readonly Act[],time:number)=>figure.pose(perform(figure,acts,time,{blocking:stand}))}
}

function jack(parent:T.Group) {
  const parts=new Parts()
  parts.box(dark,[.34,.08,.26],[0,.04,0],.02)
  parts.bar(yellow,.09,[0,.08,0],[0,.42,0],10)
  parts.bar(0xa9bac4,.05,[0,.42,0],[0,.62,0],8)
  parts.box(dark,[.16,.04,.16],[0,.64,0])
  return parts.finish(parent,'Flight · jack')
}

// The rut the runaway wheel left in the apron gravel, laid on the relief.
function rut(ctx:FieldContext,root:T.Group,x:number,z:number,heading:number) {
  const length=60,steps=40,g=new T.PlaneGeometry(.5,length,1,steps).rotateX(-Math.PI/2).translate(0,0,-length/2)
  const a=g.getAttribute('position'),colors=new T.BufferAttribute(new Float32Array(a.count*4),4)
  const c=Math.cos(heading),s=Math.sin(heading)
  for(let i=0;i<a.count;i++) {
    const along=-a.getZ(i),wobble=Math.sin(along*.17)*.6
    const lx=a.getX(i)+wobble,wx=x+lx*c+along*s,wz=z-lx*s-along*c
    a.setXYZ(i,wx,ctx.ground(wx,wz)+.06,wz)
    colors.setXYZW(i,1,1,1,.62*(1-smooth(along,length*.6,length)))
  }
  g.setAttribute('color',colors)
  fastNormals(g)
  const mesh=new T.Mesh(g,new T.MeshBasicMaterial({color:0x3a2b1f,vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2}))
  mesh.name='Flight · rut'
  root.add(mesh)
  return mesh
}

function puffs(root:T.Group) {
  const material=new T.MeshStandardMaterial({color:0x58606b,transparent:true,depthWrite:false,roughness:1})
  return [0,1,2].map(i=>{
    const mesh=new T.Mesh(new T.IcosahedronGeometry(.32,1),material.clone())
    mesh.name='Flight · smoke '+i
    mesh.visible=false
    root.add(mesh)
    return mesh
  })
}

export type HeliCast=ReturnType<typeof heliCast>

export function heliCast(ctx:FieldContext,p:FlightPlay) {
  const root=pivot(ctx.root,'Flight · rescue cast')
  const land=terrainFor(ctx.track)
  const kit=new FarmKit(ctx.ground,ctx.light,land.time)
  const goals=p.goals
  const lifts=goals.flatMap((g,i)=>g.action==='lift'?[i]:[])
  const drops=goals.flatMap((g,i)=>g.action==='deliver'?[i]:[])
  const pad=goals[drops[0]],lap=goals.findIndex((g,i)=>i>drops[1]&&g.action==='ring')
  const landing=goals[goals.length-1],field=goals[drops[1]]

  // Gummi's Massey beside the pad, its bare hub 3 m from the drop.
  const car=cars.find(c=>c.id==='massey')!
  const model=makeVehicle(car,makeTune(car))
  const massey=pivot(root,'Flight · Massey')
  massey.add(model.root)
  const spindles:T.Object3D[]=[]
  model.root.traverse(node=>{if(node.name==='Rear spindle')spindles.push(node)})
  const bare=spindles.find(s=>s.position.x>0)
  const missing=bare?.children[0]
  const hubLocal=bare?bare.position.clone():new T.Vector3(1,.92,1.18)
  const toward=new T.Vector3(pad.x,0,pad.z).sub(new T.Vector3(runway.at(48,-22).x,0,runway.at(48,-22).z)).normalize()
  const yaw=Math.atan2(-toward.z,toward.x)
  const hubAt=new T.Vector3(pad.x,0,pad.z).addScaledVector(toward,-3)
  const apron=hubAt.clone().sub(new T.Vector3(hubLocal.x,0,hubLocal.z).applyAxisAngle(new T.Vector3(0,1,0),yaw))
  const lift=jack(massey)
  lift.position.set(hubLocal.x-.25,0,hubLocal.z)
  const smoke=puffs(root)
  const lamps=[-1,1].map(s=>{
    const glow=new T.Mesh(new T.PlaneGeometry(.9,.9),new T.MeshBasicMaterial({color:0xfff2c2,transparent:true,opacity:.9,
      blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))
    glow.name='Flight · Massey lamp'
    const [x,y,z]=model.lamps.front
    glow.position.set(s*x,y,z-.06)
    glow.rotation.y=Math.PI
    model.lamps.frame.add(glow)
    return glow
  })
  // At Brekka from the lap onward, parked at the field edge facing the H.
  const parked=new T.Vector3(landing.x-21,0,landing.z+9)
  const parkedYaw=Math.atan2(-(landing.z-parked.z),landing.x-parked.x)+Math.PI/2
  rut(ctx,root,hubAt.x,hubAt.z,Math.atan2(goals[lifts[0]].x-hubAt.x,-(goals[lifts[0]].z-hubAt.z)))

  const man=gummi(root)
  const gummiAt=new T.Vector3(pad.x,0,pad.z).addScaledVector(toward.clone().applyAxisAngle(new T.Vector3(0,1,0),.62),-12)
  const gummiBrekka=new T.Vector3(parked.x+2.2,0,parked.z+2.4)

  // The puffin, storybook size, on a log 14 m from the wheel.
  const wheelSpot=goals[lifts[0]]
  const birds=visitors(true)
  const bird=birds[0]
  bird.root.name='Flight · Puffin'
  bird.root.scale.setScalar(.012*2.2)
  root.add(bird.root)
  const logAt=new T.Vector3(wheelSpot.x+11,0,wheelSpot.z+8.6)
  logAt.y=ctx.ground(logAt.x,logAt.z)
  const logParts=new Parts()
  logParts.bar(0x8a6a4c,.26,[-1.6,.24,0],[1.7,.2,.3],10,.2)
  logParts.bar(0x8a6a4c,.09,[.8,.3,.1],[1.3,.7,-.3],6)
  const log=logParts.finish(root,'Flight · driftwood')
  log.position.copy(logAt)
  log.rotation.y=.5

  // The lamb on the gravel bar and Kolla in Brekka's home field.
  const clock=new T.Uniform(0)
  const lambAt=goals[lifts[1]]
  const kollaAt=new T.Vector3(field.x-6,0,field.z-8)
  kollaAt.y=ctx.ground(kollaAt.x,kollaAt.z)
  const sheep=(name:string,black:boolean,x:number,z:number,yaw:number)=>{
    const mesh=makeSheep([{p:kit.world.ground(x,z,yaw),black}],ctx.light,clock) as T.InstancedMesh
    mesh.name=name
    mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.castShadow=true
    root.add(mesh)
    return mesh
  }
  const lamb=sheep('Flight · Lamb',false,lambAt.x,lambAt.z,0)
  const kolla=sheep('Flight · Kolla',true,kollaAt.x,kollaAt.z,0)
  const pose=new T.Matrix4(),q=new T.Quaternion(),scale=new T.Vector3(),at=new T.Vector3(),drop=new T.Vector3()
  const place=(mesh:T.InstancedMesh,position:T.Vector3,yaw:number,size:number)=>{
    q.setFromAxisAngle(new T.Vector3(0,1,0),yaw)
    mesh.setMatrixAt(0,pose.compose(position,q,scale.setScalar(size)))
    mesh.instanceMatrix.needsUpdate=true
  }

  const hub=new T.Vector3()
  const first=p.target
  let honks=0,bleated=-1,reunited=false
  return {
    root,hub,massey,gummi:man.rig,lamb,kolla,puffin:bird.root,
    // basket: the basket's world position from the cargo while the lamb rides.
    update(time:number,basket?:T.Object3D) {
      clock.value=time
      const {target,progress,since,phase}=p
      const outro=phase==='outro'||phase==='done'
      const fixed=target>drops[0]
      const atBrekka=target>=lap||outro
      // The tractor: tilted on its jack with a bare hub, then the wheel rolls
      // on, the jack drops, it levels, coughs smoke, lights up and hops.
      const fresh=fixed&&target===drops[0]+1&&first<=drops[0]
      const t=fresh?since:9
      const levelled=fixed?smooth(t,.8,1.2):0
      const spot=atBrekka?parked:apron,turn=atBrekka?parkedYaw:yaw
      massey.position.set(spot.x,ctx.ground(spot.x,spot.z),spot.z)
      massey.rotation.set(0,turn,-.12*(1-levelled))
      const hop=fixed?Math.max(0,Math.sin(T.MathUtils.clamp((t-1.6)/.8,0,1)*Math.PI*2))*.28:0
      const bounce=outro?Math.abs(Math.sin(p.outroTime*5))*.16*smooth(p.outroTime,1,1.3)*(1-smooth(p.outroTime,4,5)):0
      massey.position.y+=.12*(1-levelled)+hop+bounce
      massey.visible=atBrekka||Math.hypot(p.x-spot.x,p.z-spot.z)<1200
      if(missing)missing.visible=fixed&&t>=.9
      lift.visible=!fixed||t<1.2
      lift.rotation.z=fixed?-smooth(t,.8,1.2)*1.45:0
      lift.position.y=fixed?-.1*smooth(t,.8,1.2):0
      const lit=fixed&&t>=1.4
      for(const glow of lamps)glow.visible=lit
      massey.updateMatrixWorld(true)
      hub.copy(hubLocal).applyMatrix4(model.root.matrixWorld)
      // Two honks as she starts.
      if(fresh&&t<4&&honks<2&&t>=1.4+honks*.9){honks++;ctx.horn?.('tractor')}
      smoke.forEach((puff,i)=>{
        const age=t-1.2-i*.4
        puff.visible=fixed&&age>0&&age<1.6&&!atBrekka
        if(!puff.visible)return
        at.set(0,2.6,-1.75).applyMatrix4(model.root.matrixWorld)
        puff.position.copy(at).y+=age*1.6
        puff.scale.setScalar(1+age*2.2)
        ;(puff.material as T.MeshStandardMaterial).opacity=.75*(1-age/1.6)
      })
      // Gummi waits, waves at the helicopter, points north, jumps when the
      // Massey starts, and cheers at Brekka for the finisher.
      const stand=atBrekka?gummiBrekka:gummiAt
      man.rig.position.set(stand.x,ctx.ground(stand.x,stand.z),stand.z)
      const face=Math.atan2(p.x-stand.x,p.z-stand.z)
      man.rig.rotation.y=face
      // Seen from where he stands, the helicopter is straight ahead and the
      // wheel he wants back is wherever the rut leads.
      const ahead=Math.max(1,Math.hypot(p.x-stand.x,p.z-stand.z)), wheel=goals[lifts[0]]
      const dx=wheel.x-stand.x,dz=wheel.z-stand.z,c=Math.cos(face),s=Math.sin(face)
      const acts:Act[]=[{do:'look',t:-9,toward:[0,Math.max(1.7,p.y-man.rig.position.y),ahead]}]
      if(outro)acts.push({do:'cheer',t:time-p.outroTime+.8})
      else if(fixed)acts.push({do:'cheer',t:time-t+1.6,dur:2.4},{do:'thumb',t:time-t+4.2,dur:3})
      else {
        const beat=Math.floor(time/6.4)*6.4
        acts.push({do:'wave',t:beat,dur:target<=1?2.8:5.8})
        if(target<=1)acts.push({do:'point',t:beat+3.3,dur:2.4,toward:[dx*c-dz*s,1,dx*s+dz*c]})
      }
      man.act(acts,time)
      man.rig.visible=atBrekka||Math.hypot(p.x-stand.x,p.z-stand.z)<1200

      // The puffin: idle on its log, startled by the lamp, then off past
      // the camera in an arc. Gone once the wheel is found.
      const search=goals[target]?.action==='search'&&target<lifts[0]
      const startle=search?progress-.35:target<lifts[0]?-1:9
      bird.root.visible=startle<.6&&target<=lifts[0]&&!(target===lifts[0]&&first===target)
      if(bird.root.visible) {
        const flight=Math.max(0,startle)/.6
        at.copy(logAt)
        at.y+=.62
        if(flight>0) {
          at.x+=(p.x-logAt.x)*.5*flight+Math.sin(flight*3)*6
          at.z+=(p.z-logAt.z)*.5*flight
          at.y+=flight*flight*22+Math.sin(flight*Math.PI)*6
        }
        bird.root.position.copy(at)
        bird.root.rotation.set(0,Math.atan2(p.x-logAt.x,p.z-logAt.z)-Math.PI/2,flight*.5)
        bird.pose(time,startle>0?1:0,startle>0?1:0)
      }

      // The lamb: bleating on the bar, riding in the basket, hopping to
      // Kolla after the drop, and beside her at the finisher.
      const riding=basket?.visible&&target>=lifts[1]&&target<=drops[1]&&!(target===lifts[1]&&progress===0)
      const home=target>drops[1]||outro
      let lambYaw=0,lambSize=.55
      if(riding&&basket) {
        basket.getWorldPosition(at)
        at.y+=.32
        lambYaw=-p.yaw
        lambSize=.5
      } else if(home) {
        drop.set(field.x,ctx.ground(field.x,field.z),field.z)
        const run=first>drops[1]?1:smooth(target===drops[1]+1?since:9,.3,2.1)
        at.lerpVectors(drop,kollaAt,run*.86)
        at.y=ctx.ground(at.x,at.z)+Math.abs(Math.sin(run*Math.PI*4))*.35*(1-run)
        lambYaw=Math.atan2(kollaAt.x-drop.x,kollaAt.z-drop.z)
        if(outro) {
          const towards=smooth(p.outroTime,1.5,3)
          at.lerp(new T.Vector3(landing.x+12,0,landing.z-6),towards*.25)
          at.y=ctx.ground(at.x,at.z)+Math.abs(Math.sin(p.outroTime*7))*.3*(1-smooth(p.outroTime,4,6))
        }
        if(run>.85&&!reunited){reunited=true;ctx.horn?.('bleat')}
      } else {
        at.set(lambAt.x,ctx.ground(lambAt.x,lambAt.z)+Math.abs(Math.sin(time*2.6))*.06,lambAt.z)
        lambYaw=Math.sin(time*.7)*.8
        if(goals[target]?.action==='search'&&target===lifts[1]-1&&progress>=.85&&bleated!==target){bleated=target;ctx.horn?.('bleat')}
      }
      place(lamb,at,lambYaw,lambSize)
      const kollaPos=kollaAt.clone()
      if(outro)kollaPos.lerp(new T.Vector3(landing.x+12,0,landing.z-8),smooth(p.outroTime,1.5,3)*.25)
      kollaPos.y=ctx.ground(kollaPos.x,kollaPos.z)+(outro?Math.abs(Math.sin(p.outroTime*6.4+1))*.25*(1-smooth(p.outroTime,4,6)):0)
      ring('kolla',kollaPos.x,kollaPos.y,kollaPos.z)
      place(kolla,kollaPos,Math.atan2(at.x-kollaPos.x,at.z-kollaPos.z),1)
    },
  }
}
