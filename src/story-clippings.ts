import { fastNormals } from './fast-normals'
import * as T from 'three'
import { activeGraphics } from './graphics'
import type { StoryDriver, StorySite } from './story-world'

export type Lane={x:number,z:number,sign:number,length:number}

// One bent, tapering blade. The same pool serves all three passes.
export function mowerClippings({root,ground}:StorySite,random:()=>number) {
  const capacity={low:12,medium:20,high:28}[activeGraphics().particles]
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute([
    -.048,.095,-.235, .048,.095,-.235, -.087,0,0, .087,0,0, .065,.141,.275,
  ],3))
  geometry.setAttribute('color',new T.Float32BufferAttribute([
    .72,.72,.61, 1,1,.81, 1.32,1.21,.95, .85,.87,.72, 1.75,1.48,1.04,
  ],3))
  geometry.setIndex([0,2,1,1,2,3,2,4,3])
  fastNormals(geometry)
  const material=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
  material.userData.castShadow=false
  const mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.name='Heim · mower clippings'
  mesh.frustumCulled=mesh.visible=false
  mesh.count=0
  const pose=new T.Matrix4(),turn=new T.Euler(0,0,0,'YXZ'),size=new T.Vector3()
  const tone=new T.Color(),straw=new T.Color()
  mesh.setColorAt(0,tone)
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  const pieces=Array.from({length:capacity},()=>({x:0,y:0,z:0,dx:0,dy:0,dz:0,age:0,life:0,yaw:0,shade:0}))
  let next=0,carry=0,previous:Lane|undefined
  let left=0,right=0
  // Clip the 4.4 m deck's local side axis against both boundaries of the
  // planted rectangle. This also handles a turn across the end of a strip.
  function clip(origin:number,axis:number,min:number,max:number) {
    if(Math.abs(axis)<1e-6)return origin>=min && origin<=max
    const a=(min-origin)/axis,b=(max-origin)/axis
    left=Math.max(left,Math.min(a,b))
    right=Math.min(right,Math.max(a,b))
    return left<right
  }
  return (run:StoryDriver,dt:number,x:number,z:number,lane:Lane|undefined,gain:number,active:boolean)=>{
    if(!active || run.recovered) {
      for(const p of pieces)p.life=0
      mesh.visible=false
      mesh.count=carry=0
      previous=undefined
      return
    }
    // The next strip should start fresh. On a normal turn the last cut
    // finishes falling in world space even after the deck has moved on.
    const sin=Math.sin(run.yaw),cos=Math.cos(run.yaw)
    left=-2.2
    right=2.2
    if(!lane || !clip(z-lane.z,sin,-2.12,2.12) ||
      !clip((x-lane.x)*lane.sign,cos*lane.sign,-3,lane.length+3)) {
      lane=undefined
    }
    if(previous!==lane)carry=0
    // A checkpoint, tool reset or newly revealed row can advance the shader
    // by metres in one frame. Only continuous forward cutting earns debris.
    if(lane && previous===lane && gain>0 && gain<=Math.min(1,run.speed*dt*1.5) && sin*lane.sign>0) {
      const rate=gain*(right-left)*capacity/11
      carry+=rate
      while(carry>=1) {
        carry--
        const p=pieces[next]
        next=(next+1)%capacity
        const side=left+(right-left)*random()
        p.x=x+side*cos
        p.z=z+side*sin
        p.y=ground(p.x,p.z)
        const throwBack=.91+random()*.56
        const spread=T.MathUtils.clamp(random()-.5,left-side,right-side)
        p.dx=-sin*throwBack+cos*spread
        p.dz=cos*throwBack+sin*spread
        p.dy=ground(p.x+p.dx,p.z+p.dz)-p.y
        p.age=-dt*(1-carry/rate)
        p.life=.42+random()*.11
        p.yaw=random()*6.28
        p.shade=random()
      }
    }
    previous=lane
    mesh.count=0
    for(const p of pieces) {
      if(p.age>=p.life || (p.age+=dt)>=p.life)continue
      const t=p.age/p.life
      turn.set((1-t)*2.6,p.yaw+t*2,0)
      pose.makeRotationFromEuler(turn).scale(size.setScalar((1.14+.28*p.shade)*(1-t*t*t)))
      // A short exaggerated arc clears the deck in the chase camera.
      pose.setPosition(p.x+p.dx*t,p.y+.15+p.dy*t+10.6*p.age*(p.life-p.age),p.z+p.dz*t)
      mesh.setMatrixAt(mesh.count,pose)
      // Keep the cuttings green in flight so they stand out against the straw.
      const s=p.shade
      tone.setRGB(.11+.247*s,.30+.36*s,.025+.041*s)
      tone.lerp(straw.setRGB(.39+.385*s,.31+.318*s,.057+.153*s),T.MathUtils.smoothstep(t,.55,1))
      mesh.setColorAt(mesh.count++,tone)
    }
    mesh.visible=mesh.count>0
    if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
  }
}
