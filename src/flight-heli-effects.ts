import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { terrainFor } from './terrain-height'
import { pivot, tau } from './story-machinery-parts'

// Þyrlubjörgun's effects (spec heli 11.3): the rotor wash spreading over
// sand, water and grass under a low helicopter, the grass flattened in a
// widening ring and a gold shock ring at touchdown. None adds a light.

const gold=0xffd23f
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
function sprites(root:T.Group,name:string,count:number,map:T.Texture) {
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    toneMapped:false,side:T.DoubleSide}),count)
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
  const goals=p.goals
  const landing=goals[goals.length-1]
  const pose=new T.Object3D(),eye=new T.Vector3()
  let lastTarget=p.target,touched=-1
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
    if(p.target!==lastTarget) {
      // The wheel and the basket touch down with a soft boom.
      if(goals[lastTarget]?.action==='deliver')ctx.impact?.('landing',.45,{pan:0,distance:18})
      lastTarget=p.target
    }
  }
}
