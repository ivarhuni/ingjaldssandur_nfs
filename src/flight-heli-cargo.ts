import * as T from 'three'
import { cars, makeTune } from './cars'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import type { HeliControls } from './flight-heli'
import { liftAt, liftSeconds, underHoist, type FlightGoal } from './flight-routes'
import { aimSearch } from './vehicle-light'
import { Parts, dark, pivot, steel, tau, yellow } from './story-machinery-parts'
import { drapeRing } from './flight-heli-effects'
import { laidPlate, SandHollow, type RotorWash } from './rotor-wash'
import { spread } from './toy-flecks'
import { makeWheel } from './wheel'

// Þyrlubjörgun's cargo (spec heli 11.2, order 11): Gummi's runaway Massey wheel
// in the sand and in its three straps, the soft net basket for Kolla's lamb, the
// hoist cable and hook, the lamp's light on the ground, and the gold ring round
// found cargo and round the drop site. Every state follows play.target and
// play.progress, so a resumed flight draws the same scene.

const up=new T.Vector3(0,1,0)
const gold=0xffd23f
// Loads hang this far below the hoist: the lamb's basket stays 10 m clear of
// the rotor (spec heli 3), the wheel rides a little closer to show its swing.
export const wheelLine=6.3, basketLine=11.6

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

// Three orange straps from the ring on the hook to the rim. Slack they hang in a
// bow, taut they are straight. One drawing, its corners moved while it is out.
const strapSteps=8
function webbing(root:T.Group) {
  const geometry=new T.BufferGeometry(),index:number[]=[]
  const at=new T.BufferAttribute(new Float32Array(3*(strapSteps+1)*4*3),3).setUsage(T.DynamicDrawUsage)
  for(let strap=0;strap<3;strap++)for(let j=0;j<strapSteps;j++)for(let k=0;k<4;k++) {
    const a=4*(strap*(strapSteps+1)+j)+k,b=a-k+(k+1)%4
    index.push(a,b,a+4,a+4,b,b+4)
  }
  geometry.setAttribute('position',at)
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0xff7a1a,roughness:.8,side:T.DoubleSide,flatShading:true}))
  mesh.name='Flight · sling'
  mesh.frustumCulled=false
  root.add(mesh)
  const ring=new T.Mesh(new T.TorusGeometry(.12,.035,6,12).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:steel,metalness:.7,roughness:.35}))
  ring.name='Flight · sling ring'
  root.add(ring)
  const along=new T.Vector3(),out=new T.Vector3(),side=new T.Vector3(),flat=new T.Vector3(),point=new T.Vector3()
  return {mesh,ring,
    /** out of the middle it bows, by `slack` metres. */
    lay(strap:number,from:T.Vector3,to:T.Vector3,slack:number) {
      along.subVectors(to,from).normalize()
      out.set(to.x-from.x,0,to.z-from.z).normalize()
      side.crossVectors(along,out).normalize()
      flat.crossVectors(side,along)
      for(let j=0;j<=strapSteps;j++) {
        const t=j/strapSteps,bow=4*t*(1-t)*slack
        point.copy(from).lerp(to,t).addScaledVector(out,bow)
        point.y-=.45*bow
        for(let k=0;k<4;k++) {
          const u=(k===0||k===3?-1:1)*.045,v=(k<2?-1:1)*.009
          at.setXYZ(4*(strap*(strapSteps+1)+j)+k,point.x+side.x*u+flat.x*v,point.y+side.y*u+flat.y*v,point.z+side.z*u+flat.z*v)
        }
      }
      at.needsUpdate=true
    }}
}
// The shadow straight under what hangs on the cable, as round as the load and as
// wide, and softer and paler the higher it hangs.
function loadShade(root:T.Group,ground:(x:number,z:number)=>number) {
  const mesh=laidPlate('Flight · load shadow',7,28,new T.MeshBasicMaterial({color:0,vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-16}))
  mesh.renderOrder=2
  const p=mesh.geometry.getAttribute('position') as T.BufferAttribute
  const c=new T.BufferAttribute(new Float32Array(p.count*4),4).setUsage(T.DynamicDrawUsage)
  mesh.geometry.setAttribute('color',c)
  root.add(mesh)
  return {mesh,lay(x:number,z:number,high:number,radius:number) {
    const blur=Math.min(.75,.08+high*.055),wide=radius*(1+.5*blur)
    mesh.position.set(x,0,z)
    mesh.scale.set(wide,1,wide)
    for(let i=0;i<p.count;i++) {
      const px=p.getX(i),pz=p.getZ(i)
      p.setY(i,ground(x+px*wide,z+pz*wide)+.05)
      c.setXYZW(i,0,0,0,(1-T.MathUtils.smoothstep(Math.hypot(px,pz),1-blur,1))*(.55-.02*Math.min(12,high)))
    }
    p.needsUpdate=c.needsUpdate=true
    mesh.visible=true
  }}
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
  const head=new T.Mesh(new T.PlaneGeometry(1.5,1.5),glowing(0xfff6d4,1,soft()))
  head.name='Flight · lamp glow'
  root.add(head)
  return head
}
/** A gold ring where the load is, or where it goes. It is laid on the slope (drapeRing). */
function marker(root:T.Group) {
  const foot=new T.Mesh(new T.RingGeometry(.65,1,32,2).rotateX(-Math.PI/2),glowing(gold,.75))
  foot.name='Flight · job ring'
  foot.frustumCulled=false
  root.add(foot)
  return foot
}

// How it lies in the beach: up to a third in the sand, its open side to the winch eye.
const lies=1.06,lieHigh=.22,quarter=Math.PI/2

export function heliCargo(ctx:FieldContext,p:FlightPlay,craft:T.Group,wash:RotorWash) {
  const root=pivot(ctx.root,'Flight · rescue cargo')
  const massey=cars.find(c=>c.id==='massey')!
  const tune=makeTune(massey)
  const wheel=pivot(root,'Flight · Wheel')
  const tyre=makeWheel(.92,.55,tune.accent,1,true,undefined,'massey',tune)
  // The tyre turns about its own x axis; stand it on its tread at the pivot.
  const spin=pivot(wheel,'Flight · wheel spin')
  spin.add(tyre)
  // The sand that lies in the hub until it runs out of it.
  const fill=new T.Mesh(new T.SphereGeometry(.56,22,7,0,tau,0,Math.PI/2).scale(1,.3,1).rotateZ(-Math.PI/2),
    new T.MeshStandardMaterial({color:0xb49c76,roughness:1}))
  fill.name='Flight · sand in the hub'
  fill.position.x=.1
  spin.add(fill)
  const straps=webbing(root)
  const net=basket(root)
  const {line,hook}=cable(root)
  const glow=lamp(root)
  const foot=marker(root)
  const hoist=new T.Vector3(),lens=new T.Vector3(),lamped=new T.Vector3(),end=new T.Vector3(),dir=new T.Vector3()
  const load=new T.Vector3(),rest=new T.Vector3(),hang=new T.Vector3()
  const rollFrom=new T.Vector3(),knot=new T.Vector3(),rim=new T.Vector3()
  let raised=0,due=0,rolling=-1,rolled=false,firstTarget=-1,lampOn=0,near=false,burnt=false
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
  const lying=goals[lifts[0]],under=lifts.map(i=>underHoist(goals[i])),[bed]=under
  /** Where the thing itself is that this part of the flight is about. */
  const seen=(g:FlightGoal)=>g===lying?bed:g
  const hollow=new SandHollow(wash.ground,bed.x,bed.z),{mesh:shadeMesh,lay:shade}=loadShade(root,ground)
  root.add(hollow.mesh)
  const {smoothstep,smootherstep,lerp}=T.MathUtils
  // Sand runs out of the hub and off the rim on the side of the lens: two thin ropes that the wind takes along.
  function pour(dt:number,much:number) {
    due=Math.min(32,due+440*much*Math.min(dt,.05))
    const fx=Math.sin(p.yaw),fz=-Math.cos(p.yaw)
    for(;due>=1;due--) {
      const hub=due%2>=1
      if(hub)rim.set(-.2,0,0).applyMatrix4(spin.matrixWorld)
      else rim.set(wheel.position.x-.86*fz+.2*fx,wheel.position.y-.2,wheel.position.z+.86*fx+.2*fz)
      const wind=.95+.2*Math.sin(p.progress*170)+.08*spread()
      wash.grain(rim.x+.03*spread(),rim.y+.05*spread(),rim.z+.03*spread(),-fx*wind+.05*spread(),-.2+.1*spread(),-fz*wind+.05*spread(),
        .026+.016*Math.abs(spread()),1.5,undefined,1.45)
    }
  }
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
      // Seconds of the winch's work: the hook goes down, the straps pull taut, the load comes up.
      const at=lift&&progress>0?progress*liftSeconds:0
      const down=smootherstep(at,liftAt.eye,liftAt.hook)
      const carry=lift?smootherstep(at,liftAt.taut,liftAt.clear):
        drop?(progress>0?1-smootherstep(progress,0,1):p.cargo?1:0):p.cargo?1:0
      const attached=at>=liftAt.eye||p.cargo||(drop&&progress>0&&progress<1)
      node('Hoist',-1.52,2.45,-.42,hoist)
      const length=second?basketLine:wheelLine
      // A view-only pendulum: it trails back on boosts and swings out in turns.
      const sway=Math.min(1,p.speed/14)*carry
      const back=-(p.boost*1.6+sway*.9)
      hang.set(Math.sin(time*1.5)*sway*.7+Math.sin(p.yaw)*back,-length,Math.cos(time*1.13)*sway*.6-Math.cos(p.yaw)*back)
      const from=drop?place:under[second?1:0]
      rest.set(from.x,ground(from.x,from.z),from.z)
      load.copy(rest).lerp(end.copy(hoist).add(hang),carry)
      // The cable sways a hand's breadth on its way down and comes to rest.
      const swing=lift?.12*(1-smoothstep(at,4,liftAt.hook))*Math.sin(at*2.6):0
      // The wheel: half buried in the sand, lifted in its straps, set down
      // upright beside the tractor and rolled onto the axle.
      const wheelDone=target>drops[0]
      const onSand=!wheelDone && target<=lifts[0] && at<liftAt.taut
      wheel.visible=!second&&(onSand||attached||(drop&&!second))
      if(wheelDone && hub && !rolled && firstTarget<=drops[0] && p.since<1.2) {
        rolled=true
        rolling=0
        // From where it was set down: the place of this part is the lamb's already.
        const {x,z}=goals[drops[0]]
        rollFrom.set(x,ground(x,z)+.92,z)
      }
      straps.mesh.visible=straps.ring.visible=false
      if(rolling>=0) {
        rolling=Math.min(1,p.since/.9)
        wheel.visible=rolling<1
        if(hub)wheel.position.lerpVectors(rollFrom,hub,smoothstep(rolling,0,1))
        wheel.rotation.set(0,Math.atan2((hub?.x??0)-rollFrom.x,(hub?.z??0)-rollFrom.z),0)
        spin.rotation.set(0,0,0)
        tyre.rotation.x=-rolling*3.4
        tyre.rotation.z=0
        if(rolling>=1)rolling=-1
      } else if(wheel.visible) {
        // Taut straps give it one tug before it comes.
        const tug=at?.05*Math.sin(smoothstep(at,5.55,liftAt.taut)*tau):0
        if(onSand) {
          wheel.position.copy(rest).y+=lieHigh
          wheel.rotation.set(0,-lying.yaw,0)
          spin.rotation.set(0,0,lies+tug)
        } else {
          // Hanging flat until it nears the ground at the drop.
          const stand=drop&&progress>.82?smoothstep(progress,.82,1):0
          wheel.position.copy(load).y+=lerp(lift?lerp(lieHigh,.3,carry):.3,.92,stand)
          // Out of the sand it turns a quarter on the cable, and stops.
          const turned=lift?quarter*smoothstep(at,6.4,8.7):quarter*carry
          wheel.rotation.set(0,lift?turned-lying.yaw:turned-p.yaw*carry,0)
          spin.rotation.set(0,0,lerp(lift?lerp(lies,quarter,smoothstep(at,liftAt.taut,7)):quarter,0,stand))
        }
        wheel.updateMatrixWorld(true)
        // The straps come down on the hook and catch the rim one after another.
        const out=attached&&!(drop&&progress>.91)
        straps.mesh.visible=straps.ring.visible=out
        if(out) {
          knot.copy(wheel.position).y+=1.92
          if(at&&at<liftAt.hook) {
            end.copy(hoist).y-=.9
            knot.lerpVectors(end,knot,down)
          }
          knot.x+=swing*Math.cos(p.yaw)
          knot.z+=swing*Math.sin(p.yaw)
          straps.ring.position.copy(knot)
          for(let i=0;i<3;i++) {
            const a=i*tau/3+.4,held=at?smoothstep(at,liftAt.hook+.25*i,liftAt.hook+.25*i+.22):1
            // Before it is caught it dangles under the hook, clear of the wheel.
            rim.set(.14,.72*Math.cos(a),.72*Math.sin(a)).applyMatrix4(spin.matrixWorld)
            end.set(knot.x+.3*Math.cos(a+1),knot.y-1.15,knot.z+.3*Math.sin(a+1))
            straps.lay(i,knot,rim.lerpVectors(end,rim,held),.16*(1-held))
          }
        }
      }
      // It leaves a hollow that falls in behind it, and loses its sand on the way up.
      hollow.mesh.visible=Math.hypot(p.x-bed.x,p.z-bed.z)<500
      hollow.shape(lift&&!second?smoothstep(at,liftAt.taut,8.2):target>lifts[0]?1:0)
      const runs=lift&&!second?smoothstep(at,6.6,6.9)*(1-smoothstep(at,8.7,9.2)):0
      fill.visible=onSand||runs>0
      fill.scale.setScalar(lift&&!second?1-.93*smoothstep(at,6.5,8.6):1)
      if(runs)pour(dt,runs)
      // The walls slide in after it.
      if(lift&&!second&&at>liftAt.taut&&at<7.8)for(let i=0;i<2;i++) {
        const a=tau*Math.abs(spread()),r=1.05+.3*Math.abs(spread()),x=bed.x+Math.cos(a)*r,z=bed.z+Math.sin(a)*r
        wash.grain(x,ground(x,z)+.2,z,-Math.cos(a)*1.3,.2,-Math.sin(a)*1.3,.026,.9)
      }
      // The lamb's basket hangs by the door, goes down on the hook, comes up with
      // the lamb and is left in Brekka's home field after the drop.
      const basketDone=second&&target>drops[1]
      net.visible=second&&target>=lifts[1]
      if(net.visible) {
        if(basketDone) {
          net.position.set(place.x,ground(place.x,place.z),place.z)
          net.rotation.set(0,0,.24)
        } else {
          net.position.copy(load)
          if(lift&&at<liftAt.hook) {
            end.copy(hoist).y-=3.9
            net.position.lerpVectors(end,rest,down)
            net.position.x+=swing*Math.cos(p.yaw)
            net.position.z+=swing*Math.sin(p.yaw)
          }
          // The rotor's wind plucks at it until it hangs still under the belly.
          const wind=.05*(lift?1+Math.sin(at*5.3)*(1-carry):carry)
          net.rotation.set(Math.sin(time*1.3)*wind,-p.yaw*(lift?1:carry),Math.cos(time*1.1)*wind)
        }
      }
      // Out of the door when the lamb is found.
      net.scale.setScalar(lift&&!at?Math.max(.01,smoothstep(p.since,0,.5)):1)
      raised=net.visible&&!basketDone?carry:0
      // The cable runs from the hoist to the load while one is on it.
      const cabled=attached||second&&lift
      line.visible=hook.visible=cabled&&!basketDone
      if(line.visible) {
        if(second)end.copy(net.position).y+=2.55
        else end.copy(straps.mesh.visible?knot:load)
        hook.position.copy(end)
        hook.position.y+=.66
        connect(line,hoist,hook.position)
        hook.rotation.y=-p.yaw
      }
      // Its own shadow straight under it.
      const hung=second?net:wheel,above=hung.position.y-ground(hung.position.x,hung.position.z)-(second?0:.3)
      shadeMesh.visible=false
      if(line.visible&&hung.visible&&rolling<0&&above>.12)shade(hung.position.x,hung.position.z,above,second?.8:.94)
      // The lamp under the nose sweeps the ground and settles on what it finds.
      // In the dim heath by the river it stays on the lamb until the basket is on its way up.
      const low=lift&&second&&progress>0&&at<liftAt.clear,lit=search&&progress>0||low
      lampOn=T.MathUtils.clamp(lampOn+(lit?dt:-dt)*2.5,0,1)
      glow.visible=lampOn>0
      if(low) {
        near=true
        lamped.copy(rest)
        node('Lamp',0,-.75,-2.1,lens)
      } else if(lit) {
        near=false
        const spot=seen(goals[target+1]??goal)
        const sweep=(1-T.MathUtils.smoothstep(progress,.25,.85))*Math.sin(progress*7.5)*13
        const x=spot.x+sweep*Math.cos(p.yaw),z=spot.z+sweep*Math.sin(p.yaw)
        end.set(x,ground(x,z)+.18,z)
        node('Lamp',0,-.75,-2.1,lens)
        lamped.copy(end)
      } else if(lampOn)node('Lamp',0,-.75,-2.1,lens)
      if(lampOn||burnt) {
        // From up there a narrow beam that can be seen by the light of evening, close by a wide soft one.
        if(near)aimSearch(lens,lamped,lampOn,0,46)
        else aimSearch(lens,lamped,0,lampOn,4000)
        glow.position.copy(lens)
        glow.lookAt(eye)
        glow.scale.setScalar(Math.max(.01,lampOn))
      }
      burnt=lampOn>0
      // The model's rotor, lamp pod and stowed hook follow the play.
      const model=craft.userData.heli as HeliControls|undefined
      model?.rotor(p.rotor)
      model?.lamp(lampOn)
      model?.hoist(line.visible)
      // The ring on the ground: round the cargo once it is found, round the drop site while carrying.
      const showing=(search&&progress>=.85)?goals[target+1]:lift&&progress===0?goal:
        (p.cargo||drop&&progress===0)&&goals.slice(target).find(g=>g.action==='deliver')||undefined
      foot.visible=!!showing
      if(showing) {
        const {x,z}=seen(showing)
        drapeRing(foot,ground,x,z,3.4,.12)
      }
      return raised
    },
  }
}
