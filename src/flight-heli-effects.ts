import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { terrainFor } from './terrain-height'
import { pivot, tau } from './story-machinery-parts'

// Þyrlubjörgun's effects (spec heli 11.3): the rotor wash spreading over
// sand, water and grass under a low helicopter, the grass flattened in a
// widening ring and a gold shock ring at touchdown, confetti at the gold
// gates and five firework bursts behind Brekka's roof in the finisher.
// Every effect is one instanced draw; none adds a light.

const red=0xff4b4b, gold=0xffd23f, white=0xfff7e6
function soft(size=32) {
  const rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const d=Math.hypot(i%size-(size-1)/2,Math.floor(i/size)-(size-1)/2)/(size/2)
    rgba.set([255,255,255,255*Math.max(0,1-d)**1.6],4*i)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
function sprites(root:T.Group,name:string,count:number,map:T.Texture,additive=false) {
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    toneMapped:false,blending:additive?T.AdditiveBlending:T.NormalBlending,side:T.DoubleSide}),count)
  mesh.name=name
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count=0
  root.add(mesh)
  return mesh
}
function ring(root:T.Group,name:string,color:number,inner:number) {
  const mesh=new T.Mesh(new T.RingGeometry(inner,1,64,3).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color,transparent:true,
    depthWrite:false,toneMapped:false,side:T.DoubleSide}))
  mesh.name=name
  mesh.visible=false
  mesh.frustumCulled=false
  root.add(mesh)
  return mesh
}

/** Lays a flat unit ring of this radius on the slope, `lift` above the ground. */
export function drapeRing(mesh:T.Mesh,ground:(x:number,z:number)=>number,x:number,z:number,radius:number,lift:number) {
  const a=mesh.geometry.getAttribute('position')
  mesh.position.set(x,0,z)
  mesh.scale.set(radius,1,radius)
  for(let i=0;i<a.count;i++)a.setY(i,ground(x+a.getX(i)*radius,z+a.getZ(i)*radius)+lift)
  a.needsUpdate=true
}

export function heliEffects(ctx:FieldContext,p:FlightPlay) {
  const root=pivot(ctx.root,'Flight · rescue effects')
  const land=terrainFor(ctx.track)
  const map=soft()
  const wash=sprites(root,'Flight · rotor wash',24,map)
  const grass=ring(root,'Flight · flattened grass',0x3b5a2a,.35)
  const shock=ring(root,'Flight · shock ring',gold,.86)
  const confetti=sprites(root,'Flight · confetti',90,map,true)
  const sparks=sprites(root,'Flight · fireworks',5*60,map,true)
  const goals=p.goals
  const golds=goals.flatMap((g,i)=>g.action==='ring'&&i>goals.findLastIndex(g=>g.action==='deliver')?[i]:[])
  const landing=goals[goals.length-1]
  // Fireworks rise behind Brekka's roof, seen past the helicopter on the H.
  const roof=new T.Vector3(-7,ctx.ground(-7,-18)+6,-18)
  const pose=new T.Object3D(),tint=new T.Color(),eye=new T.Vector3()
  for(let i=0;i<90;i++)confetti.setColorAt(i,tint.setHex([red,gold,white,0x55ffed,0xff68ac][i%5]))
  for(let i=0;i<300;i++)sparks.setColorAt(i,tint.setHex([red,gold,white,gold,red][Math.floor(i/60)]))
  let lastTarget=p.target,burst=-1,burstAt=new T.Vector3(),touched=-1
  const booms=new Set<number>()
  return (time:number)=>{
    const {phase}=p
    eye.set(p.x,p.y+2,p.z)
    // Wash: a ring of soft puffs racing out under a low rotor, tinted by
    // what lies below.
    const h=p.height,strength=phase==='drive'||phase==='outro'?(1-T.MathUtils.smoothstep(h,4,30))*T.MathUtils.smoothstep(p.rotor,.4,.8):0
    wash.count=strength>.02?24:0
    if(wash.count) {
      const wet=land.wet(p.x,p.z),sand=land.sand(p.x,p.z)
      ;(wash.material as T.MeshBasicMaterial).color.setHex(wet?0xeaf8ff:sand>.5?0xf1dfb6:0x9a9a7a)
      ;(wash.material as T.MeshBasicMaterial).opacity=.55*strength
      for(let i=0;i<24;i++) {
        const a=i/24*tau+time*.4,age=(time*.9+i*.37)%1
        const r=2+age*(9+5*strength)
        const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r
        pose.position.set(x,ctx.ground(x,z)+.4+age*.8,z)
        pose.lookAt(eye)
        pose.scale.setScalar((1.4+age*3.2)*(1-age*.5))
        pose.updateMatrix()
        wash.setMatrixAt(i,pose.matrix)
      }
      wash.instanceMatrix.needsUpdate=true
    }
    // Touchdown: grass flattens in a widening ring, then a gold shock ring.
    const down=goals[p.target]?.action==='touchdown'&&p.progress>0||phase==='outro'
    grass.visible=down
    if(down) {
      const spread=phase==='outro'?1:p.progress
      // Under the painted H, which lies 9 cm above the ground.
      drapeRing(grass,ctx.ground,landing.x,landing.z,3+spread*7,.05)
      ;(grass.material as T.MeshBasicMaterial).opacity=.35+.2*spread
    }
    if(phase==='outro'&&touched<0){touched=time;ctx.impact?.('landing',.8,{pan:0,distance:6})}
    const shockAge=touched<0?-1:time-touched
    shock.visible=shockAge>=0&&shockAge<1.2
    if(shock.visible) {
      drapeRing(shock,ctx.ground,landing.x,landing.z,2+shockAge*24,.16)
      ;(shock.material as T.MeshBasicMaterial).opacity=1-shockAge/1.2
    }
    // Confetti bursts at each gold gate.
    if(p.target!==lastTarget) {
      if(golds.includes(lastTarget)){burst=time;burstAt.set(goals[lastTarget].x,goals[lastTarget].y,goals[lastTarget].z)}
      // The wheel and the basket touch down with a soft boom.
      if(goals[lastTarget]?.action==='deliver')ctx.impact?.('landing',.45,{pan:0,distance:18})
      lastTarget=p.target
    }
    const confettiAge=burst<0?9:time-burst
    confetti.count=confettiAge<2.4?90:0
    for(let i=0;i<confetti.count;i++) {
      const a=i*2.4,up=(i%7)/7
      const r=confettiAge*(6+up*8)
      pose.position.set(burstAt.x+Math.cos(a)*r,burstAt.y+confettiAge*(5+up*6)-confettiAge*confettiAge*4.5,burstAt.z+Math.sin(a)*r)
      pose.rotation.set(time*3+i,time*2+i*.7,0)
      pose.scale.setScalar(.55*(1-confettiAge/2.4))
      pose.updateMatrix()
      confetti.setMatrixAt(i,pose.matrix)
    }
    if(confetti.count)confetti.instanceMatrix.needsUpdate=true
    // Fireworks: five bursts from 2 to 9 s after touchdown, each with a boom.
    let n=0
    const t=phase==='outro'?p.outroTime:-1
    for(let b=0;b<5;b++) {
      const start=2+b*1.4,age=t-start
      if(age<0||age>1.8)continue
      if(!booms.has(b)){booms.add(b);ctx.impact?.('boom',.55,{pan:0,distance:60})}
      const cx=roof.x+(b-2)*9,cy=roof.y+18+(b%2)*6,cz=roof.z-6+(b%3)*3
      for(let i=0;i<60;i++) {
        const a=i*2.39996,v=(i%3)/3
        const r=Math.min(age,.9)*(9+v*5)
        pose.position.set(cx+Math.cos(a)*r*Math.sin(i),cy+Math.sin(a)*r-age*age*2.5,cz+Math.cos(i)*r*.6)
        pose.lookAt(eye)
        pose.scale.setScalar(1.1*(1-age/1.8))
        pose.updateMatrix()
        sparks.setMatrixAt(n,pose.matrix)
        sparks.setColorAt(n,tint.setHex([red,gold,white,gold,red][b]))
        n++
      }
    }
    sparks.count=n
    if(n){sparks.instanceMatrix.needsUpdate=true;if(sparks.instanceColor)sparks.instanceColor.needsUpdate=true}
    // The sticker stamps on at 4 s with a thud; its three stars pop on rising notes.
    if(t>=4&&!booms.has(10)){booms.add(10);ctx.impact?.('landing',.4,{pan:0,distance:4})}
    for(let k=0;k<3;k++)if(t>=4.45+k*.3&&!booms.has(11+k)){booms.add(11+k);ctx.chime?.([523.25,659.25,783.99][k])}
  }
}
