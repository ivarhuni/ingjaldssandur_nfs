import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { homeOf } from './flight-routes'
import { pivot, tau } from './story-machinery-parts'

const aqua=0x55ffed, gold=0xffd22b, pink=0xff68ac

// A big round shadow straight below every aircraft is the aiming aid for
// drops, hooks and landings (decision P13), and a height cue even when the
// directional shadow is outside the chase view. A full disc with a firm
// rim reads as "it lands here" without words; it widens a little with
// height so it stays visible from a high pass.
export const shadowRadius=(height:number)=>4.6+T.MathUtils.smoothstep(height,0,47)*2.2
function shadow(ctx:FieldContext,p:FlightPlay){
  const geometry=new T.PlaneGeometry(2,2,10,10).rotateX(-Math.PI/2)
  const pos=geometry.getAttribute('position')
  const color=new T.BufferAttribute(new Float32Array(pos.count*4),4)
  for(let i=0;i<pos.count;i++){
    const r=Math.hypot(pos.getX(i),pos.getZ(i))
    color.setXYZW(i,0,0,.018,1-T.MathUtils.smoothstep(r,.78,1))
  }
  geometry.setAttribute('color',color)
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,opacity:.55})
  const patch=new T.Mesh(geometry,mat)
  patch.name='Flight · shadow'
  ctx.root.add(patch)
  patch.frustumCulled=false
  if(pos instanceof T.BufferAttribute)pos.setUsage(T.DynamicDrawUsage)
  return ()=>{
    const radius=shadowRadius(p.height)
    patch.position.set(p.x,0,p.z)
    patch.scale.set(radius,1,radius)
    for(let i=0;i<pos.count;i++){
      const x=p.x+pos.getX(i)*radius,z=p.z+pos.getZ(i)*radius
      pos.setY(i,Math.max(0,ctx.ground(x,z))+.12)
    }
    pos.needsUpdate=true
  }
}

function streamers(root:T.Group,p:FlightPlay,craft:T.Group) {
  const steps=44
  const geometry=new T.BufferGeometry()
  const points=new T.BufferAttribute(new Float32Array((steps+1)*4*3),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(points.count*4),4)
  const indices:number[]=[]
  const path=Array.from({length:2},()=>Array.from({length:steps+1},()=>new T.Vector3()))
  const color=new T.Color()
  // The Spitfire trails white vapour from its wingtip hooks instead of silk.
  const tips=['port','starboard'].map(s=>craft.getObjectByName('hook:wingtip_streamer_'+s))
  const vapour=p.id==='plane'&&tips.every(Boolean)
  for(let side=0;side<2;side++)for(let j=0;j<=steps;j++){
    const i=2*(side*(steps+1)+j)
    if(j<steps)indices.push(i,i+1,i+2,i+2,i+1,i+3)
    for(let k=0;k<2;k++) {
      color.setHex(vapour?0xf3f6fa:k===0?gold:side?aqua:pink)
      colors.setXYZW(i+k,color.r,color.g,color.b,1-(j/steps)**2)
    }
  }
  geometry.setAttribute('position',points)
  geometry.setAttribute('color',colors)
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
    forceSinglePass:true,depthWrite:false,toneMapped:false})
  const ribbon=new T.Mesh(geometry,material)
  ribbon.name='Flight · silk streamers'
  ribbon.frustumCulled=false
  root.add(ribbon)
  let tail=0
  return (time:number,dt:number)=>{
    const active=p.goal.action==='streamer'&&p.progress>0
    const gust=p.goal.action==='gust'&&p.progress>0
    const show=(active||gust||p.boost>.15)&&p.height>2
    const reset=!tail||Math.abs(path[0][0].x-p.x)+Math.abs(path[0][0].z-p.z)>60
    tail=show?1:Math.max(0,tail-dt*2.2)
    ribbon.visible=tail>0
    if(!ribbon.visible)return
    material.opacity=tail*(vapour?.68:active?.99:.7)
    // Sample the actual wingtip transform, including bank and pitch. Each
    // point follows its predecessor with a time-based decay at all rates.
    const span=1-Math.exp(-dt*43)
    for(let side=0;side<2;side++){
      const chain=path[side]
      const s=side===0?-1:1
      const hay=p.id==='haywing'
      if(vapour)tips[side]!.getWorldPosition(chain[0])
      else chain[0].set(hay?3.124*s:5.095*s,hay?1.982:2.44,hay?1.041:.229)
        .applyQuaternion(craft.quaternion).add(craft.position)
      for(let j=steps;j>0;j--){
        if(reset)chain[j].copy(chain[0])
        else chain[j].lerp(chain[j-1],span)
      }
      for(let j=0;j<=steps;j++){
        const v=chain[j],t=j/steps
        const pulse=Math.sin(j*.41-time*9+side)
        const width=(vapour?.2:active?.54:.19)*tail*(1-t*.58)
        const flutter=vapour?.1:1
        const x=v.x+flutter*s*t*(1.22+Math.cos(time*6-j*.24))
        const y=v.y+flutter*t*(pulse*1.19-1)
        const i=(side*(steps+1)+j)*2
        points.setXYZ(i,x+width*pulse,y-width,v.z)
        points.setXYZ(i+1,x-width*pulse,y+width,v.z)
      }
    }
    points.needsUpdate=true
  }
}

// The updraft under the hay wing, seen: pale streaks that climb on either side
// of the pilot, out of the path between the camera and the aircraft.
function updraft(root:T.Group,p:FlightPlay) {
  const count=42
  const air=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),count)
  air.name='Flight · updraft'
  air.instanceMatrix.setUsage(T.DynamicDrawUsage)
  air.frustumCulled=false
  root.add(air)
  const pt=new T.Vector3(),matrix=new T.Matrix4(),size=new T.Vector3(.072,1.21,.072),tint=new T.Color()
  for(let i=0;i<count;i++)air.setColorAt(i,tint.setHex([aqua,gold,0xffffe6,pink][i%4]))
  return (time:number)=>{
    air.visible=p.phase==='drive'&&p.goal.action==='gust'&&p.progress>0
    if(!air.visible)return
    for(let i=0;i<count;i++){
      const d=i/count,y=(d*19+time*12)%19-10
      const side=(i%2?1:-1)*(5+d*3.7),along=d*22-3
      pt.set(p.x+side*Math.cos(p.yaw)+along*Math.sin(p.yaw),p.y+y,
        p.z+side*Math.sin(p.yaw)-along*Math.cos(p.yaw))
      matrix.makeRotationZ(.18).scale(size).setPosition(pt)
      air.setMatrixAt(i,matrix)
    }
    air.instanceMatrix.needsUpdate=true
  }
}

// One red heart rises once from the farm that has just got its post, or its
// lamb, and it is gone again. The nearest house, not the field of the drop.
const riseFor=3.2
function homecoming(ctx:FieldContext,p:FlightPlay) {
  const shape=new T.Shape()
  shape.moveTo(0,-1)
  shape.bezierCurveTo(-.21,-.72,-1.12,-.28,-1.12,.39)
  shape.bezierCurveTo(-1.12,1.1,-.29,1.23,0,.63)
  shape.bezierCurveTo(.29,1.23,1.12,1.1,1.12,.39)
  shape.bezierCurveTo(1.12,-.28,.21,-.72,0,-1)
  // The helicopter's wheel goes to a tractor on the airstrip: only the lamb comes home to a house.
  const placements=p.goals.flatMap((g,index)=>{
    if(g.action!=='mail'&&!(g.action==='deliver'&&g.place==='Brekka'))return []
    const {x,z}=homeOf(g)
    // The bag is nearly down when the heart comes; the lamb is in Kolla's arms.
    return [{x,z,y:ctx.ground(x,z)+9,index,from:g.action==='mail'?.4:1}]
  })
  if(!placements.length)return
  const material=new T.MeshBasicMaterial({color:0xe8283c,side:T.DoubleSide,toneMapped:false,transparent:true,depthWrite:false})
  const heart=new T.Mesh(new T.ShapeGeometry(shape),material)
  heart.name='Flight · thank you from home'
  heart.visible=false
  ctx.root.add(heart)
  const thanked=new Set(placements.filter(({index})=>index<p.target))
  let from:typeof placements[number]|undefined,t=0
  return (dt:number)=>{
    for(const it of placements)if(!thanked.has(it) && (p.target>it.index || p.target===it.index && p.progress>=it.from)) {
      thanked.add(it)
      from=it
      t=0
    }
    heart.visible=!!from
    if(!from)return
    t+=dt
    const k=t/riseFor
    if(k>=1) {from=undefined;heart.visible=false;return}
    heart.position.set(from.x,from.y+13*(1-(1-k)**2),from.z)
    heart.rotation.y=Math.atan2(p.x-from.x,p.z-from.z)
    heart.scale.setScalar(3.5*T.MathUtils.smoothstep(k,0,.12))
    material.opacity=1-T.MathUtils.smoothstep(k,.72,1)
  }
}

export function flightEffects(ctx:FieldContext,p:FlightPlay,craft:T.Group) {
  const root=pivot(ctx.root,'Flight · air show')
  const shade=shadow(ctx,p)
  const silk=p.id==='heli'?undefined:streamers(root,p,craft)
  const wind=p.id==='haywing'?updraft(root,p):undefined
  const thanks=homecoming(ctx,p)
  return (time:number,dt:number)=>{
    shade()
    silk?.(time,dt)
    wind?.(time)
    thanks?.(dt)
  }
}
