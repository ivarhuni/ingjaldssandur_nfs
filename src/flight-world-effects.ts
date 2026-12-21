import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { parcels } from './farm-parcels'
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

function flash(root:T.Group,p:FlightPlay) {
  const count=42
  const dust=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),count)
  dust.name='Flight · helper signal and celebration'
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage)
  dust.frustumCulled=false
  root.add(dust)
  const pt=new T.Vector3(),matrix=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color()
  for(let i=0;i<count;i++)dust.setColorAt(i,tint.setHex([aqua,gold,0xffffe6,pink][i%4]))
  return (time:number)=>{
    const signal=p.signal>0
    const gust=p.goal.action==='gust'&&p.progress>0
    dust.visible=p.phase==='drive'&&(signal||gust||p.spark>0)
    if(!dust.visible)return
    const power=signal?p.signal:gust?1:p.spark
    for(let i=0;i<count;i++){
      const d=i/count,theta=i*2.4+time*2
      if(signal){
        const w=T.MathUtils.clamp(1.2*(1-power)-.19*d,0,1)
        pt.set(T.MathUtils.lerp(p.x,p.goal.x,w),T.MathUtils.lerp(p.y+2,p.goal.y,w)+Math.sin(w*Math.PI)*8,
          T.MathUtils.lerp(p.z,p.goal.z,w))
        size.setScalar((.54+.04*i)*(1-.83*d))
      } else {
        const r=gust?5.8+d*4:3.8+8*(1-power)
        const y=gust?(d*19+time*12)%19-10:Math.sin(d*tau*7+time)*r
        // Keep the updraft either side of the pilot, out of the path
        // between the camera and the aircraft.
        const side=(i%2?1:-1)*(5+d*3.7)
        const along=d*22-3
        if(gust)pt.set(p.x+side*Math.cos(p.yaw)+along*Math.sin(p.yaw),p.y+y,
          p.z+side*Math.sin(p.yaw)-along*Math.cos(p.yaw))
        else pt.set(p.x+r*Math.cos(theta),p.y+y,p.z+r*Math.sin(theta))
        size.set(.135,.36,.14).multiplyScalar(power*(p.precise?1.52:1))
        if(gust)size.set(.072,1.21,.072)
      }
      matrix.makeRotationZ(gust?.18:theta).scale(size).setPosition(pt)
      dust.setMatrixAt(i,matrix)
    }
    dust.instanceMatrix.needsUpdate=true
  }
}

// A warm heart rises from each farm which has received its post or crate.
// Use the existing house footprints instead of the open drop fields.
function homecoming(ctx:FieldContext,p:FlightPlay) {
  const shape=new T.Shape()
  shape.moveTo(0,-1)
  shape.bezierCurveTo(-.21,-.72,-1.12,-.28,-1.12,.39)
  shape.bezierCurveTo(-1.12,1.1,-.29,1.23,0,.63)
  shape.bezierCurveTo(.29,1.23,1.12,1.1,1.12,.39)
  shape.bezierCurveTo(1.12,-.28,.21,-.72,0,-1)
  const homes=parcels.filter(([type])=>['brekka','astun','saebol','hraun','vonarland'].includes(type))
    .map(([,lat,lon])=>({x:(lon-ctx.track.lon)*45400,z:(ctx.track.lat-lat)*111500}))
  const placements=p.goals.flatMap((g,index)=>{
    if(g.action!=='mail'&&g.action!=='deliver')return []
    const d=(h:typeof homes[number])=>Math.hypot(h.x-g.x,h.z-g.z)
    const {x,z}=homes.reduce((a,b)=>d(a)<d(b)?a:b)
    return [{x,z,y:ctx.ground(x,z)+12,index}]
  })
  if(!placements.length)return
  const hearts=new T.InstancedMesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({
    color:0xff4e5d,side:T.DoubleSide,toneMapped:false}),placements.length*2)
  hearts.name='Flight · thank you from home'
  hearts.frustumCulled=false
  hearts.instanceMatrix.setUsage(T.DynamicDrawUsage)
  ctx.root.add(hearts)
  const pose=new T.Object3D(),tint=new T.Color()
  for(let i=0;i<placements.length;i++){
    hearts.setColorAt(i*2,tint.setHex(0xffbebe))
    hearts.setColorAt(i*2+1,tint.setHex(0xffffff))
  }
  return (time:number)=>{
    let n=0
    for(const {x,y,z,index} of placements) {
      if(index>=p.target)continue
      pose.rotation.y=Math.atan2(p.x-x,p.z-z)
      for(let i=0;i<2;i++){
        pose.position.set(x,y+1.25*Math.sin(time*1.96+index)+i*4.8,z)
        pose.scale.setScalar((i?1.25:3.48)+.24*Math.sin(time*4))
        pose.updateMatrix()
        hearts.setMatrixAt(n++,pose.matrix)
      }
    }
    hearts.count=n
    hearts.instanceMatrix.needsUpdate=true
  }
}

export function flightEffects(ctx:FieldContext,p:FlightPlay,craft:T.Group) {
  const root=pivot(ctx.root,'Flight · air show')
  const shade=shadow(ctx,p)
  const silk=p.id==='heli'?undefined:streamers(root,p,craft)
  const sparkle=flash(root,p)
  const thanks=homecoming(ctx,p)
  return (time:number,dt:number)=>{
    shade()
    silk?.(time,dt)
    sparkle(time)
    thanks?.(time)
  }
}
