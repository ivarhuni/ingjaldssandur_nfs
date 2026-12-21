import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { cars, makeTune } from '../cars'
import { sceneActs, type ActorId, type MarkId } from '../cutscene'
import { heroPose, makeHeroes, tappedActs } from '../cutscene-actors'
import { muteCast, stampArt } from '../cutscene-ui'
import { Company, emptySeat } from '../cutscene-cast'
import type { Pose } from '../cutscene-camera'
import { settle, type Marks, type SetBuilder } from '../cutscene-set'
import { DuvetCover, onKolla } from '../duvet-cover'
import type { FieldContext } from '../field'
import { FlightCraft } from '../flight-craft'
import { runway, runwayYaw } from '../flight-routes'
import { Kolla, kollaAt, track } from '../kolla-ghost'
import { grandpaName, withPlate } from '../plates'
import { makeVehicle } from '../vehicle'
import { Glows, neon, Puffs } from './night-lights'
import { marksA4, stripMark } from './marks-a4'

const tau=Math.PI*2, smooth=T.MathUtils.smoothstep
const point=(ctx:FieldContext,mark:{x:number,z:number,yaw:number}):Pose=>({...mark,y:ctx.ground(mark.x,mark.z)})
/** The runway itself is the valley's surveyed gravel, not an elevated deck.
 * The portable race lights and the windsock are story dressing. The stakeout
 * uses the same set with its circuit dimmer down at a tenth. */
export function buildAirstrip(ctx:FieldContext,level=1) {
  const root=new T.Group()
  root.name='Gamli flugvöllurinn'
  const site=point(ctx,marksA4['astun.sock'])
  const pole=new T.Group()
  pole.position.set(site.x,site.y,site.z)
  pole.rotation.y=-site.yaw
  root.add(pole)
  const shell=new T.MeshLambertMaterial({color:0xefe6d9})
  const mast=new T.Mesh(new T.CylinderGeometry(.038,.085,6,12),shell)
  mast.position.y=3;pole.add(mast)
  const rim=new T.Mesh(new T.TorusGeometry(.39,.032,6,24),shell)
  rim.position.set(.42,5.75,0);rim.rotation.y=Math.PI/2;pole.add(rim)
  const post=new T.Mesh(new T.BoxGeometry(.42,.56,.28),new T.MeshLambertMaterial({color:0x364659}))
  post.position.set(0,1,.12);pole.add(post)
  const lever=new T.Mesh(new T.CylinderGeometry(.046,.046,.32,10),new T.MeshLambertMaterial({color:0xe24232}))
  lever.rotation.z=Math.PI/2;lever.position.set(0,1.18,.31);pole.add(lever)
  const cloth=new T.PlaneGeometry(1,1,30,16), v=cloth.getAttribute('position')
  const rgb=new T.BufferAttribute(new Float32Array(v.count*3),3)
  const color=new T.Color()
  for(let i=0;i<v.count;i++)color.setHex(Math.floor((i%31)/6)%2?0xfff4d7:0xff471f).toArray(rgb.array,3*i)
  cloth.setAttribute('color',rgb)
  const sock=new T.Mesh(cloth,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x351505}))
  sock.frustumCulled=false;pole.add(sock)
  // 22 pairs, two triangles per stroke. Lit gravel and pools share the
  // leading edge, so the light never skips ahead of its reflection.
  const lamps=new Glows(90), blade=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const arrows=new T.InstancedMesh(blade,new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false}),88)
  const m=new T.Matrix4()
  for(let k=0;k<44;k++) {
    const along=56+Math.floor(k/2)*10, side=k%2?1:-1
    const p=point(ctx,stripMark(along,side*7))
    lamps.add(neon.strip,4,.006,p.x,p.y+.14,p.z,1,.32)
    lamps.add(neon.strip,8,.004,p.x,p.y+.04,p.z,.4,0)
    for(const s of [-1,1]) {
      const q=point(ctx,stripMark(along,side*7+s*.95))
      m.makeRotationY(-runwayYaw+s*.73).scale(new T.Vector3(2.65,1,.28))
      arrows.setMatrixAt(k*2+(s+1)/2,m.setPosition(q.x,q.y+.086,q.z))
    }
  }
  lamps.add(neon.tail,.86,.004,site.x,site.y+6,site.z)
  root.add(arrows,lamps.mesh)
  const frame=(t:number)=>{
    for(let i=0;i<v.count;i++) {
      const u=(i%31)/30,a=Math.floor(i/31)/16*tau
      const phase=t*4-u*6, r=(.39-.22*u)*(1+u*.07*Math.sin(phase+a*3))
      v.setXYZ(i,.42+u*2.7,5.75+r*Math.cos(a)-u*u*.7+u*.1*Math.sin(phase),
        r*Math.sin(a)+u*(.42*Math.cos(t*1.4)+.21*Math.sin(phase)))
    }
    v.needsUpdate=true;fastNormals(cloth)
    for(let k=0;k<44;k++) {
      const phase=(t*8-Math.floor(k/2)+110)%11
      const pulse=level*(.33+.95*Math.exp(-phase*phase*.4))
      lamps.dim(k*2,pulse);lamps.dim(k*2+1,pulse*.6)
      color.setHex(neon.strip).multiplyScalar(.25*level+1.6*pulse)
      arrows.setColorAt(k*2,color);arrows.setColorAt(k*2+1,color)
    }
    arrows.instanceColor!.needsUpdate=true
    lamps.dim(88,.45+.5*Math.sin(t*3.2)**8)
  }
  frame(0)
  return {root,frame}
}

/** The skin curls back around the bite to expose the pale flesh. */
export function bittenTurnip() {
  const root=new T.Group(),g=new T.SphereGeometry(.136,64,36)
  const p=g.getAttribute('position'),rgb=new T.BufferAttribute(new Float32Array(p.count*3),3)
  const pt=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<p.count;i++) {
    pt.fromBufferAttribute(p,i)
    const h=pt.y/.136
    const bite=Math.max(0,1-Math.hypot(pt.x-.105,pt.y-.05,pt.z-.087)/.095)
    pt.y*=.83;pt.x*=1+.12*h;pt.z*=1+.12*h
    pt.multiplyScalar(1-bite*.87)
    p.setXYZ(i,pt.x,pt.y,pt.z)
    tint.setHex(bite>.028?0xffefad:h>.16?0xad2856:0xffb13c)
    tint.multiplyScalar(.95+.05*Math.cos(11*Math.atan2(pt.x,pt.z)+h))
    tint.toArray(rgb.array,3*i)
  }
  g.setAttribute('color',rgb);fastNormals(g)
  root.add(new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.64,emissive:0x381803})))
  for(const s of [-1,0,1]) {
    const leaf=new T.Mesh(new T.SphereGeometry(1,10,6),new T.MeshLambertMaterial({color:s?0x688e26:0x9cb840}))
    leaf.position.set(s*.036,.14,.01*s);leaf.scale.set(.021,.061,.012);leaf.rotation.z=-s*.89;root.add(leaf)
  }
  const tail=new T.Mesh(new T.ConeGeometry(.016,.06,8),new T.MeshLambertMaterial({color:0xffcd6c}))
  tail.position.y=-.124;tail.rotation.z=Math.PI+.3;root.add(tail)
  return root
}

export function sceneVehicle(ctx:FieldContext,id:'cx30'|'lancer',driving=false) {
  const car=cars.find(x=>x.id===id)!
  const model=withPlate(id,id==='cx30'?grandpaName:muteCast.logi.name,()=>makeVehicle(car,{...makeTune(car),wing:false,neon:false}))
  ctx.prepareVehicle?.(model)
  if(!driving)emptySeat(model.root)
  return model
}

// Wind over the threshold. The last band of mist crosses in front of the
// sheet, while the distant bands keep the low light of the sunset.
function runwayFog(root:T.Group,ground:FieldContext['ground']) {
  const vapour=new Puffs(61,0xb1cbea,'Runway · sea mist')
  const dust=new Puffs(78,0xb78761,'Runway · three hoof strikes')
  root.add(vapour.mesh,dust.mesh)
  return (t:number)=>{
    vapour.mesh.visible=dust.mesh.visible=t<4.5
    if(t>=4.5)return
    for(let i=0;i<vapour.capacity;i++) {
      const bank=i<40,side=bank?(i%20-9)*1.8:4.4+(i%7)*.66
      const a=runway.at((bank?265:258)+Math.cos(i*6.21+t*.61)*1.62,side+.37*Math.sin(i*3.12+t*1.1))
      const lift=.41+.35*Math.cos(t*.71+i*1.85)
      vapour.set(i,a.x,ground(a.x,a.z)+lift,a.z,bank?3.3:1.53,bank?.23:.36*smooth(t,3.43,4.29))
    }
    vapour.commit()
    let n=0
    for(let i=0;i<dust.capacity;i++) {
      const hit=Math.floor(i/13),age=t-(3.01+.225*hit+.008*(i%8))
      if(age<0||age>.69)continue
      const a=i*2.39996,r=.25+1.27*((i*17)%37)/37
      const p=runway.at(260+.19*hit+Math.sin(a)*age*r,.97*hit+Math.cos(a)*age*r)
      const grit=i%3>0,up=grit?Math.max(0,age*(1.4+r-4.905*age)):.093+.28*age
      dust.set(n++,p.x,ground(p.x,p.z)+up,p.z,grit?.012:.12+age*.42,(grit?.71:.28)*(1-smooth(age,.04,.66)))
    }
    dust.commit(n)
  }
}

export const airstripSet:SetBuilder=(ctx,scene,own)=>{
  const strip=buildAirstrip(ctx),root=new T.Group(),{ground}=ctx
  root.add(strip.root)
  const cast=new Company(['logi','gummi'],ground),hero=makeHeroes('rubbish')
  const driver=own??sceneVehicle(ctx,'lancer'),acts=sceneActs(scene)
  const car=stripMark(63,-20,Math.PI),pilot=stripMark(60.72,-22.97,Math.PI+.4)
  settle(driver,ground,car.x,car.z,car.yaw)
  const bonnet=driver.root.position.y
  const heli=new FlightCraft('heli','joi','FÁLKI')
  const pad=point(ctx,stripMark(65,-25))
  heli.root.position.set(pad.x,pad.y,pad.z);heli.root.rotation.y=-runwayYaw+Math.PI*.8
  const sheep=new Kolla(),cover=new DuvetCover(),turnip=bittenTurnip()
  const mist=runwayFog(root,ground)
  const halo=new Glows(1,'Runway · through the mist')
  halo.add(0x91dfff,2.23,.0006,0,0,0,.85,0)
  root.add(halo.mesh)
  const eyes=new Glows(2,'Runway · two glints')
  // A copper rim keeps the reflected pinpoints distinct even over white
  // cloth. A broad white halo would merge the pair into a single flare.
  const sockets=[-1,1].map(s=>{
    const spot=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshBasicMaterial({color:0x723407,toneMapped:false}))
    root.add(spot);eyes.add(0xffb615,.169,.00065)
    return {s,spot}
  })
  root.add(eyes.mesh)
  // The dark core and soft perimeter lie together at the bottom of the
  // bouncing root vegetable, with the blue strip reflected on its skin.
  const patch=new T.Mesh(new T.PlaneGeometry(.47,.42).rotateX(-Math.PI/2),
    new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 at;void main(){float d=length(at-.5);gl_FragColor=vec4(.05,.04,.07,.72*(1.-smoothstep(.10,.48,d)));}'}))
  const rim=new T.PointLight(0x72e5ff,.15,.78,1.6)
  const cushion=new T.Mesh(new T.CircleGeometry(1,20).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x260a11,transparent:true,opacity:.66,depthWrite:false}))
  root.add(patch,rim,cushion)
  const spill=new Glows(1,'Runway · blue wash')
  spill.add(neon.strip,.97,0,0,0,0,.3,0)
  root.add(spill.mesh)
  sheep.dress({lights:true,bells:1,glow:1})
  const route=track([0,2,6,12].map(i=>{const p=runway.at(260+.14*i,i);return [p.x,p.z] as const}))
  const mark=marksA4['astun.logi'],logi=cast.path('logi',{...mark,yaw:-mark.yaw})
  const gummi=cast.path('gummi',{...pilot,yaw:-runwayYaw+.5})
  const card=point(ctx,marksA4['astun.aron'])
  hero.aron.rig.position.set(card.x,card.y,card.z);hero.aron.rig.rotation.y=-runwayYaw
  hero.joi.rig.visible=false
  root.add(driver.root,heli.root,cast.root,hero.root,sheep.root,cover.mesh,turnip)
  ctx.root.add(root)
  const stamp=typeof document==='undefined'?undefined:document.createElement('div')
  if(stamp) {
    stamp.style.cssText='position:absolute;z-index:4;right:9%;bottom:22%;width:13vmin;color:#49262a;background:#f6dbad;border:solid .55vmin #f8efd3;outline:.4vmin solid #5a3840;border-radius:50%;box-shadow:0 .5vmin 1.4vmin #130b1388;pointer-events:none'
    stamp.innerHTML=stampArt('hoof')
    // The film hides siblings of its screen layer while it runs.
    const screen=ctx.hud.querySelector('.cutscene')??ctx.hud
    screen.append(stamp)
  }
  const marks:Marks=marksA4
  const seat=stripMark(61.10,-20)
  const hop=(t:number)=>smooth(t,4.6,5.08)
  const onBonnet=(t:number)=>({x:T.MathUtils.lerp(mark.x,seat.x,hop(t)),z:T.MathUtils.lerp(mark.z,seat.z,hop(t)),yaw:mark.yaw})
  const pose=(id:ActorId|MarkId,t:number)=>point(ctx,
    id==='car'?car:id==='logi'?onBonnet(t):id==='gummi'?pilot:id==='aron'?card:id==='kolla'?marksA4['astun.shape']:
      id in marks?marks[id as keyof Marks]!:car)
  return {root,driver,ground,speed:()=>0,pose,rides:()=>false,
    look(id,t,out){const p=pose(id,t);return out.set(p.x,p.y+(id==='aron'?1.02:1.46),p.z)},
    dispose(){stamp?.remove()},
    frame(t,_,shot,taps) {
      if(stamp) {
        const k=smooth(t,11.34,11.55)
        stamp.style.opacity=String(k)
        stamp.style.transform='rotate(-13deg) scale('+(2-k+.08*Math.sin(Math.PI*smooth(t,11.55,11.72)))+')'
      }
      strip.frame(t);mist(t)
      strip.root.visible=t<1.74||t>=4.5
      const show=t>=4.5&&t<8.5
      hero.root.visible=t>=10
      if(hero.root.visible)hero.aron.apply(heroPose('aron',tappedActs(acts,taps.history??{}),t,undefined,taps.aron))
      cast.root.visible=show;driver.root.visible=show;heli.root.visible=show
      cushion.visible=show
      if(show) {
        // Raycasts against this Lancer put the painted lip 0.80 m above
        // the road at 61.10. His knees clear the bumper and his heels
        // swing forward as he lands, then back as the springs settle.
        const up=hop(t),land=Math.max(0,t-5.08)
        const load=land>0?Math.exp(-4.6*land)*Math.sin(land*16):0
        const bounce=.034*load
        const ride=ground(seat.x,seat.z)+.801-bounce
        driver.root.position.y=bonnet-bounce
        cushion.position.set(seat.x,ride+.006,seat.z)
        cushion.rotation.y=-runwayYaw
        cushion.scale.set(.27*up,1,.146*up)
        const height=T.MathUtils.lerp(cast.figure('logi').hip-.07,.818-bounce,up)
        const kick=up*(.114*Math.exp(-land*1.7)*Math.cos(land*9)+.028*Math.sin(land*5))
        cast.play('logi',t,[{do:'gasp',t:4.5,dur:.76},{do:'point',arm:'both',t:4.72,dur:2.76},
          {do:'shake',t:6.55,dur:.9},{do:'worry',t:7.35,dur:1}],{blocking:logi,
          seat:{height,reach:.03+.54*up+kick,drop:height-.41*up-.58*kick,wide:.156},
          tweak:p=>{
            p.rise+=.356*Math.sin(Math.PI*up)
            const landing=onBonnet(t)
            p.x=landing.x;p.z=landing.z
            p.lean+=up*(-.20+.41*load+.08*Math.sin(land*3))
            const point=smooth(t,4.76,5.2)*(1-smooth(t,7.27,7.83))
            p.look.yaw-=point*.53
            for(const side of ['L','R'] as const) {
              const arm=p.arms[side],s=side==='L'?1:-1
              arm.hand.lerp(new T.Vector3(-s*.48,.18+s*.125+.04*Math.sin(land*6),.86),point)
              arm.index*=1-point
            }
          }})
        cast.play('gummi',t,[{do:'talk',t:4.85,dur:2.8},{do:'laugh',t:7.5,dur:.9}],{blocking:gummi})
        heli.update(t,0,0,'joi')
      }
      // Pose the hidden animal for the cloth simulation. No bare feet or
      // horns show through before the unmasking in the next chapter.
      sheep.root.visible=false
      halo.mesh.visible=cover.mesh.visible=t<4.5
      eyes.mesh.visible=t<3
      for(const {spot} of sockets)spot.visible=t<3
      if(t<4.5) {
        const start=marksA4['astun.shape']
        const position=t<3?{stand:{x:start.x,z:start.z,yaw:-runwayYaw+smooth(t,2.8,3)*1.57}}:
          {track:route,distance:(age:number)=>Math.max(0,age-3)*4.6}
        sheep.pose(kollaAt([{t:.6,do:'headUp',dur:2.2}],t,{...position,gait:'trot',covered:true}),ground,t)
        const coat=onKolla(sheep,t,t>=3?4.6:0)
        // The front hem drops farther in the headwind. Pin the reflections
        // to the very same folds even as the head bobs or turns.
        const drape:typeof coat=(x,z,out)=>{
          coat(x,z+.45*smooth(z,.83,1.25),out)
          const floor=ground(out.x,out.z)
          const drop=smooth(Math.abs(x),.62,.96)+smooth(Math.abs(z),1.04,1.22)
          out.y=Math.max(floor+.018,out.y-drop*.43)
        }
        cover.drape(drape,{t,glow:1.28,face:1.069,apart:.112,eyes:t<3?.76:0})
        const glow=sheep.root.position.clone()
        glow.x+=runway.forward.x*1.69;glow.z+=runway.forward.z*1.69;glow.y+=.35
        halo.move(0,glow)
        halo.dim(0,.91*(1-smooth(t,3.1,4.26)))
        if(t<3)for(const [i,{s,spot}] of sockets.entries()) {
          drape(s*.112,1.069,spot.position)
          const blink=1-.94*Math.sin(Math.PI*smooth(t,2.04,2.23))
          spot.position.addScaledVector(new T.Vector3(runway.forward.x,0,runway.forward.z),-.103)
          spot.scale.set(.068,.077*blink,.038)
          eyes.move(i,spot.position);eyes.dim(i,blink*1.32)
        }
      }
      turnip.visible=t>=3.4&&!show&&shot.cam.kind!=='close'
      patch.visible=spill.mesh.visible=rim.visible=turnip.visible
      if(turnip.visible) {
        const age=Math.max(0,t-3.4),u=smooth(t,3.4,4.5),q=point(ctx,stripMark(260-u,1.6-.6*u))
        turnip.position.set(q.x,q.y+.134+(1-u)*(.08+.33*Math.abs(Math.cos(7*age))),q.z)
        turnip.rotation.set(6.28*u,-runwayYaw,.55*u)
        patch.position.set(q.x,q.y+.01,q.z)
        patch.scale.setScalar(1.09-(turnip.position.y-q.y))
        rim.position.copy(turnip.position);rim.position.x+=.19;rim.position.y+=.045
        spill.move(0,{x:q.x+.19,y:q.y+.073,z:q.z})
        spill.dim(0,.47+.26*Math.sin(7*t)**2)
      }
    }}
}
