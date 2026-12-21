import * as T from 'three'
import { cars, makeTune } from './cars'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import type { HeliControls } from './flight-heli'
import { Parts, dark, pivot, steel, tau, yellow } from './story-machinery-parts'
import { drapeRing } from './flight-heli-effects'
import { makeWheel } from './wheel'

// Þyrlubjörgun's cargo (spec heli 11.2): Gummi's runaway Massey wheel in a
// three-strap sling, the soft net basket for Kolla's lamb, the hoist cable
// and hook, the lamp's cone and ground pool, and the gold pillars of light
// that mark found cargo and the drop site from far away. Every state follows
// play.target and play.progress, so a resumed flight draws the same scene.
// No light is added to the scene: the lamp and pillars are additive meshes.

const up=new T.Vector3(0,1,0)
const gold=0xffd23f, warm=0xffe7a0
// Loads hang this far below the hoist: the lamb's basket stays 10 m clear of
// the rotor (spec heli 3), the wheel rides a little closer to show its swing.
export const wheelLine=7.5, basketLine=11.6

function soft(size=64,fall=2) {
  const rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const d=Math.hypot(i%size-(size-1)/2,Math.floor(i/size)-(size-1)/2)/(size/2)
    rgba.set([255,255,255,255*Math.max(0,1-d)**fall],4*i)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
// A knotted rope net: a diamond mesh read as soft from the chase camera.
function net() {
  const size=64,rgba=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const u=(x+y)%16,v=(x-y+64)%16
    const cord=Math.min(u,16-u)<2.2||Math.min(v,16-v)<2.2
    rgba.set(cord?[255,236,214,255]:[0,0,0,0],4*(y*size+x))
  }
  const map=new T.DataTexture(rgba,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}
const glowing=(color:number,opacity:number,map?:T.Texture)=>new T.MeshBasicMaterial({
  color,map,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
  side:T.DoubleSide,forceSinglePass:true,
})

function cable(root:T.Group) {
  const line=new T.Mesh(new T.CylinderGeometry(.035,.035,1,6),new T.MeshStandardMaterial({color:0x2b3440,metalness:.5,roughness:.4}))
  line.name='Flight · Cable'
  root.add(line)
  const parts=new Parts()
  parts.box(yellow,[.26,.3,.2],[0,-.15,0],.04)
  parts.bar(dark,.05,[0,-.3,0],[0,-.5,0])
  parts.add(steel,new T.TorusGeometry(.17,.045,6,14,tau*.78).rotateZ(-1.95).translate(0,-.66,0))
  const hook=parts.finish(root,'Flight · hook')
  return {line,hook}
}

function sling(wheel:T.Group) {
  const parts=new Parts()
  // Three orange straps from the rim to a ring 1.9 m above the hub.
  for(let i=0;i<3;i++) {
    const a=i*tau/3+.4
    parts.bar(0xff7a1a,.035,[.72*Math.cos(a),.12,.72*Math.sin(a)],[0,1.9,0],5)
  }
  parts.add(steel,new T.TorusGeometry(.12,.035,6,12).rotateX(Math.PI/2).translate(0,1.92,0))
  return parts.finish(wheel,'Flight · sling')
}

function basket(root:T.Group) {
  const group=pivot(root,'Flight · Basket')
  const parts=new Parts()
  parts.add(0x1d4f8c,new T.CylinderGeometry(.66,.62,.08,24).translate(0,.04,0))
  parts.add(0xff8a2a,new T.TorusGeometry(.74,.09,8,28).rotateX(Math.PI/2).translate(0,.78,0))
  for(let i=0;i<8;i++) {
    const a=i*tau/8
    parts.bar(0xff8a2a,.03,[.62*Math.cos(a),.06,.62*Math.sin(a)],[.74*Math.cos(a),.76,.74*Math.sin(a)],5)
  }
  for(let i=0;i<4;i++) {
    const a=i*tau/4+tau/8
    parts.bar(0xfff3d9,.022,[.74*Math.cos(a),.8,.74*Math.sin(a)],[0,2.5,0],4)
  }
  parts.add(steel,new T.TorusGeometry(.11,.033,6,12).rotateX(Math.PI/2).translate(0,2.52,0))
  parts.finish(group,'Flight · basket frame')
  const mesh=new T.Mesh(new T.CylinderGeometry(.74,.63,.72,24,1,true).translate(0,.42,0),
    new T.MeshStandardMaterial({map:net(),color:0xffc48a,alphaTest:.4,side:T.DoubleSide,roughness:.85}))
  ;(mesh.material.map as T.Texture).repeat.set(6,1.2)
  mesh.name='Flight · basket net'
  group.add(mesh)
  return group
}

function lamp(root:T.Group) {
  const halo=soft()
  const cone=new T.Mesh(new T.CylinderGeometry(.22,4.6,1,28,1,true),glowing(0xfff1b8,.2))
  cone.name='Flight · lamp cone'
  const pool=new T.Mesh(new T.CircleGeometry(4.5,30).rotateX(-Math.PI/2),glowing(0xffe089,.9,halo))
  pool.name='Flight · Lamp pool'
  pool.frustumCulled=false
  const head=new T.Mesh(new T.PlaneGeometry(2.6,2.6),glowing(0xfff6d4,1,halo))
  head.name='Flight · lamp glow'
  root.add(cone,pool,head)
  return {cone,pool,head}
}

function pillar(root:T.Group) {
  const g=new T.CylinderGeometry(1.7,2.3,60,24,6,true).translate(0,30,0)
  const a=g.getAttribute('position'),colors=new T.BufferAttribute(new Float32Array(a.count*4),4)
  for(let i=0;i<a.count;i++) {
    const h=a.getY(i)/60
    colors.setXYZW(i,1,1,1,(1-h)**1.6*(.35+.65*T.MathUtils.smoothstep(h,0,.05)))
  }
  g.setAttribute('color',colors)
  const material=glowing(gold,.55)
  material.vertexColors=true
  const mesh=new T.Mesh(g,material)
  mesh.name='Flight · light pillar'
  // The ring at its foot is laid on the slope (drapeRing), so it stands beside the pillar.
  const foot=new T.Mesh(new T.RingGeometry(.65,1,32,2).rotateX(-Math.PI/2),glowing(gold,.75))
  foot.name='Flight · pillar ring'
  foot.frustumCulled=false
  root.add(mesh,foot)
  return {column:mesh,foot}
}

export type HeliCargo=ReturnType<typeof heliCargo>

export function heliCargo(ctx:FieldContext,p:FlightPlay,craft:T.Group) {
  const root=pivot(ctx.root,'Flight · rescue cargo')
  const massey=cars.find(c=>c.id==='massey')!
  const tune=makeTune(massey)
  const wheel=pivot(root,'Flight · Wheel')
  const tyre=makeWheel(.92,.55,tune.accent,1,true,undefined,'massey',tune)
  // The tyre turns about its own x axis; stand it on its tread at the pivot.
  const spin=pivot(wheel,'Flight · wheel spin')
  spin.add(tyre)
  const straps=sling(wheel)
  const glint=new T.Mesh(new T.PlaneGeometry(2.4,2.4),glowing(0xfff6c8,1,soft(64,3)))
  glint.name='Flight · wheel glint'
  root.add(glint)
  const net=basket(root)
  const {line,hook}=cable(root)
  const beam=lamp(root)
  const {column,foot}=pillar(root)
  const hoist=new T.Vector3(),lens=new T.Vector3(),end=new T.Vector3(),dir=new T.Vector3()
  const load=new T.Vector3(),rest=new T.Vector3(),hang=new T.Vector3()
  const rollFrom=new T.Vector3()
  let found=-1,raised=0,rolling=-1,rolled=false,firstTarget=-1,lampOn=0
  // Craft attach points: the model's named nodes once they exist, else the
  // fixed offsets the old winch used.
  const node=(name:string,x:number,y:number,z:number,out:T.Vector3)=>{
    const part=craft.getObjectByName(name)
    if(part){part.updateWorldMatrix(true,false);return part.getWorldPosition(out)}
    return out.set(x,y,z).applyQuaternion(craft.quaternion).add(craft.position)
  }
  function connect(mesh:T.Mesh,a:T.Vector3,b:T.Vector3) {
    dir.subVectors(a,b)
    mesh.position.copy(b).lerp(a,.5)
    mesh.scale.y=Math.max(.01,dir.length())
    mesh.quaternion.setFromUnitVectors(up,dir.normalize())
  }
  const goals=p.goals
  const lifts=goals.flatMap((g,i)=>g.action==='lift'?[i]:[])
  const drops=goals.flatMap((g,i)=>g.action==='deliver'?[i]:[])
  const ground=(x:number,z:number)=>ctx.ground(x,z)
  return {
    root,wheel,basket:net,load,
    // hub: where the Massey's missing wheel goes, from the cast.
    update(time:number,dt:number,hub?:T.Vector3) {
      // Billboards face the chase camera, which rides just behind the craft.
      const eye=craft.position
      if(firstTarget<0)firstTarget=p.target
      const {goal,progress,target}=p
      const search=goal.action==='search',lift=goal.action==='lift',drop=goal.action==='deliver'
      // Which load this part of the flight is about: the wheel up to the
      // first drop, the lamb's basket after it.
      const second=target>drops[0]
      const pick=goals[second?lifts[1]:lifts[0]],place=goals[second?drops[1]:drops[0]]
      const carry=lift?(progress>0?T.MathUtils.smootherstep(progress,0,1):0):
        drop?(progress>0?1-T.MathUtils.smootherstep(progress,0,1):p.cargo?1:0):p.cargo?1:0
      const attached=(lift&&progress>0)||p.cargo||(drop&&progress>0&&progress<1)
      node('Hoist',-.95,.5,-.3,hoist)
      const length=second?basketLine:wheelLine
      // A view-only pendulum: it trails back on boosts and swings out in turns.
      const sway=Math.min(1,p.speed/14)*carry
      const back=-(p.boost*1.6+sway*.9)
      hang.set(Math.sin(time*1.5)*sway*.7+Math.sin(p.yaw)*back,-length,Math.cos(time*1.13)*sway*.6-Math.cos(p.yaw)*back)
      const from=drop?place:pick
      rest.set(from.x,ground(from.x,from.z),from.z)
      load.copy(rest).lerp(end.copy(hoist).add(hang),carry)
      // The wheel: half buried in the sand, lifted in its sling, set down
      // upright beside the tractor and rolled onto the axle.
      const wheelDone=target>drops[0]
      const onSand=!wheelDone && target<=lifts[0] && !(lift&&progress>0) && target>=0
      wheel.visible=!second&&(onSand||attached||(drop&&!second))
      if(wheelDone && hub && !rolled && firstTarget<=drops[0] && p.since<1.2) {
        rolled=true
        rolling=0
        rollFrom.set(place.x,ground(place.x,place.z)+.92,place.z)
      }
      if(rolling>=0) {
        rolling=Math.min(1,p.since/.9)
        wheel.visible=rolling<1
        if(hub)wheel.position.lerpVectors(rollFrom,hub,T.MathUtils.smoothstep(rolling,0,1))
        wheel.rotation.set(0,Math.atan2((hub?.x??0)-rollFrom.x,(hub?.z??0)-rollFrom.z),0)
        spin.rotation.set(0,0,0)
        tyre.rotation.x=-rolling*3.4
        tyre.rotation.z=0
        straps.visible=false
        if(rolling>=1)rolling=-1
      } else if(wheel.visible) {
        straps.visible=!onSand
        if(onSand) {
          wheel.position.set(pick.x,ground(pick.x,pick.z)+.28,pick.z)
          wheel.rotation.set(0,.7,0)
          spin.rotation.set(0,0,1.18)
        } else {
          // Hanging flat in the sling until it nears the ground at the drop.
          const stand=drop&&progress>.82?T.MathUtils.smoothstep(progress,.82,1):0
          wheel.position.copy(load).y+=T.MathUtils.lerp(.3,.92,stand)
          wheel.rotation.set(0,-p.yaw*carry,0)
          spin.rotation.set(0,0,T.MathUtils.lerp(Math.PI/2,0,stand))
          straps.visible=stand<.5
          if(lift&&progress<.15)spin.rotation.z=T.MathUtils.lerp(1.18,Math.PI/2,progress/.15)
        }
      }
      // Found: a glint on the wheel until it leaves the sand.
      const glinting=!second&&((search&&target<lifts[0]&&progress>=.85)||(onSand&&target===lifts[0]))
      glint.visible=glinting
      if(glinting) {
        glint.position.set(pick.x,ground(pick.x,pick.z)+1.1,pick.z)
        glint.lookAt(eye)
        glint.rotation.z=time*1.7
        glint.scale.setScalar(.8+.5*Math.abs(Math.sin(time*5)))
      }
      // The lamb's basket goes down, comes up with the lamb and is left in
      // Brekka's home field after the drop.
      const basketDone=second&&target>drops[1]
      net.visible=second&&((lift&&target===lifts[1]&&progress>0)||(p.cargo&&target>lifts[1])||(drop&&target===drops[1])||basketDone)
      if(net.visible) {
        if(basketDone) {
          net.position.set(place.x,ground(place.x,place.z),place.z)
          net.rotation.set(0,0,.24)
        } else {
          net.position.copy(load)
          net.rotation.set(Math.sin(time*1.3)*.05*carry,-p.yaw*carry,Math.cos(time*1.1)*.05*carry)
        }
      }
      raised=net.visible&&!basketDone?carry:0
      // The cable runs from the hoist to the load while one is attached.
      line.visible=hook.visible=attached
      if(attached) {
        end.copy(load)
        end.y+=second?2.55:wheel.visible?2.3+(spin.rotation.z>1?0:.6):2.3
        connect(line,hoist,end)
        hook.position.copy(end)
        hook.position.y+=.66
        hook.rotation.y=-p.yaw
      }
      // The lamp: a cone from the pod under the nose to a pool that sweeps
      // the ground and settles on what it finds. Three bright frames first.
      const lit=search&&progress>0
      beam.cone.visible=beam.pool.visible=beam.head.visible=lit
      if(lit) {
        const spot=goals[target+1]??goal
        const sweep=(1-T.MathUtils.smoothstep(progress,.25,.85))*Math.sin(progress*7.5)*13
        const x=spot.x+sweep*Math.cos(p.yaw),z=spot.z+sweep*Math.sin(p.yaw)
        end.set(x,ground(x,z)+.18,z)
        beam.pool.position.copy(end)
        const points=beam.pool.geometry.getAttribute('position')
        for(let i=0;i<points.count;i++)points.setY(i,ground(x+points.getX(i),z+points.getZ(i))+.18-end.y)
        points.needsUpdate=true
        node('Lamp',0,-.75,-2.1,lens)
        connect(beam.cone,lens,end)
        beam.head.position.copy(lens)
        beam.head.lookAt(eye)
        const flash=progress<.03?2.2:1
        ;(beam.cone.material as T.MeshBasicMaterial).opacity=.16*flash
        ;(beam.pool.material as T.MeshBasicMaterial).opacity=Math.min(1,.82*flash)
      }
      // The model's rotor blur, lamp pod and stowed hook follow the play.
      const model=craft.userData.heli as HeliControls|undefined
      lampOn=T.MathUtils.clamp(lampOn+(lit?dt:-dt)*2.5,0,1)
      model?.rotor(p.rotor)
      model?.lamp(lampOn)
      model?.hoist(attached)
      // Gold pillars: on cargo once found, on the drop site while carrying.
      const showing=(search&&progress>=.85)?goals[target+1]:lift&&progress===0?goal:
        (p.cargo||drop&&progress===0)&&goals.slice(target).find(g=>g.action==='deliver')||undefined
      if(showing && found!==goals.indexOf(showing)) {found=goals.indexOf(showing);column.scale.y=.02}
      column.visible=foot.visible=!!showing
      if(showing) {
        column.position.set(showing.x,ground(showing.x,showing.z),showing.z)
        column.scale.y=Math.min(1,column.scale.y+dt*1.7)
        column.scale.x=column.scale.z=1+.06*Math.sin(time*2.2)
        drapeRing(foot,ground,showing.x,showing.z,3.4*column.scale.x,.12)
        ;(column.material as T.MeshBasicMaterial).opacity=.42+.12*Math.sin(time*2.2)
      } else found=-1
      return raised
    },
  }
}
