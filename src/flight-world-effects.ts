import * as T from 'three'
import type { FieldContext } from './field'
import type { FlightPlay } from './flight-play'
import { homeOf } from './flight-routes'
import { winchEye } from './flight-winch-eye'
import { pivot } from './story-machinery-parts'

const aqua=0x55ffed, gold=0xffd22b, pink=0xff68ac

// A shadow straight below every aircraft is the aiming aid for drops, hooks and
// landings (decision P13), and a height cue even when the directional shadow is
// outside the chase view. The winged ones have a full disc with a firm rim, the
// helicopter its own shape. It widens a little with height so it stays visible
// from a high pass, and it only darkens the ground: it has no colour of its own.
export const shadowRadius=(height:number)=>4.6+T.MathUtils.smoothstep(height,0,47)*2.2
const heliHalf=7
/** The helicopter from above: body, boom, fin, and the disc of the rotor as a breath. */
function heliShape(size=112) {
  const rgba=new Uint8Array(size*size*4),near=(x:number,z:number,ax:number,az:number,bx:number,bz:number)=>{
    const t=T.MathUtils.clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/((bx-ax)**2+(bz-az)**2),0,1)
    return Math.hypot(x-ax-t*(bx-ax),z-az-t*(bz-az))
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const x=(2*i/(size-1)-1)*heliHalf,z=(1-2*j/(size-1))*heliHalf
    const body=(Math.hypot(x/1.12,(z+.2)/2.7)-1)*1.12,boom=near(x,z,0,1.6,0,6)-T.MathUtils.lerp(.4,.16,T.MathUtils.clamp((z-1.6)/4.4,0,1))
    const fin=near(x,z,-1.15,5.3,1.15,5.3)-.17,skid=Math.abs(near(Math.abs(x),z,1.06,-1.9,1.06,1.4))-.07
    const solid=1-T.MathUtils.smoothstep(Math.min(body,boom,fin,skid),-.16,.16),disc=.2*(1-T.MathUtils.smoothstep(Math.hypot(x,z),3.9,4.5))
    rgba.set([255,255,255,255*Math.max(solid,disc)],4*(j*size+i))
  }
  const map=new T.DataTexture(rgba,size,size)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}
function shadow(ctx:FieldContext,p:FlightPlay){
  const heli=p.id==='heli',steps=heli?16:10
  const geometry=new T.PlaneGeometry(2,2,steps,steps).rotateX(-Math.PI/2)
  const pos=geometry.getAttribute('position')
  const color=new T.BufferAttribute(new Float32Array(pos.count*4),4)
  for(let i=0;i<pos.count;i++)color.setXYZW(i,0,0,0,heli?1:1-T.MathUtils.smoothstep(Math.hypot(pos.getX(i),pos.getZ(i)),.78,1))
  geometry.setAttribute('color',color)
  const mat=new T.MeshBasicMaterial({map:heli?heliShape():null,vertexColors:true,transparent:true,depthWrite:false,opacity:.5})
  const patch=new T.Mesh(geometry,mat)
  patch.name='Flight · shadow'
  ctx.root.add(patch)
  patch.frustumCulled=false
  if(pos instanceof T.BufferAttribute)pos.setUsage(T.DynamicDrawUsage)
  return ()=>{
    const radius=heli?heliHalf*shadowRadius(p.height)/4.6:shadowRadius(p.height)
    // Beside the cable the low sun's own shadows are the true ones.
    mat.opacity=.5*(1-winchEye(p))
    patch.visible=mat.opacity>0
    if(!patch.visible)return
    patch.position.set(p.x,0,p.z)
    patch.scale.set(radius,1,radius)
    const turn=heli?-p.yaw:0,c=Math.cos(turn)*radius,s=Math.sin(turn)*radius
    patch.rotation.y=turn
    for(let i=0;i<pos.count;i++){
      const lx=pos.getX(i),lz=pos.getZ(i),x=p.x+lx*c+lz*s,z=p.z+lz*c-lx*s
      pos.setY(i,Math.max(0,ctx.ground(x,z))+.12)
    }
    pos.needsUpdate=true
  }
}

// The two ribbons that pour from the hay wing in a gold ring, and nothing else
// draws anything out behind an aircraft.
function streamers(root:T.Group,p:FlightPlay,craft:T.Group) {
  const steps=44
  const geometry=new T.BufferGeometry()
  // Silk: two plain stripes side by side, with an edge between them.
  const points=new T.BufferAttribute(new Float32Array((steps+1)*8*3),3).setUsage(T.DynamicDrawUsage)
  const colors=new T.BufferAttribute(new Float32Array(points.count*3),3)
  const indices:number[]=[]
  const path=Array.from({length:2},()=>Array.from({length:steps+1},()=>new T.Vector3()))
  const color=new T.Color()
  for(let side=0;side<2;side++)for(let j=0;j<=steps;j++){
    const i=4*(side*(steps+1)+j)
    if(j<steps)for(const k of [i,i+2])indices.push(k,k+1,k+4,k+4,k+1,k+5)
    for(let k=0;k<4;k++) {
      color.setHex(k<2?gold:side?aqua:pink)
      colors.setXYZ(i+k,color.r,color.g,color.b)
    }
  }
  geometry.setAttribute('position',points)
  geometry.setAttribute('color',colors)
  geometry.setIndex(indices)
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const ribbon=new T.Mesh(geometry,material)
  ribbon.name='Flight · silk streamers'
  ribbon.frustumCulled=false
  root.add(ribbon)
  let tail=0
  return (time:number,dt:number)=>{
    // They open when the lens has come round beside him and are in again before it goes back: from behind they would fly at it.
    const show=p.goal.action==='streamer'&&p.progress>.17&&p.progress<.84&&p.height>2
    const reset=!tail||Math.abs(path[0][0].x-p.x)+Math.abs(path[0][0].z-p.z)>60
    tail=T.MathUtils.clamp(tail+(show?dt:-dt)*2.2,0,1)
    ribbon.visible=tail>0
    if(!ribbon.visible)return
    // Sample the actual wingtip transform, including bank and pitch. Each
    // point follows its predecessor with a time-based decay at all rates.
    const span=1-Math.exp(-dt*43)
    for(let side=0;side<2;side++){
      const chain=path[side]
      const s=side===0?-1:1
      chain[0].set(3.124*s,1.982,1.041).applyQuaternion(craft.quaternion).add(craft.position)
      for(let j=steps;j>0;j--){
        if(reset)chain[j].copy(chain[0])
        else chain[j].lerp(chain[j-1],span)
      }
      for(let j=0;j<=steps;j++){
        const v=chain[j],t=j/steps
        // What has not run out yet lies in the wing tip and is not drawn as a heap.
        const open=tail*T.MathUtils.smoothstep(v.distanceTo(chain[steps]),0,5)
        const pulse=Math.sin(j*.41-time*9+side)
        const width=.54*open*(1-t*.58)
        const x=v.x+s*t*open*(1.22+Math.cos(time*6-j*.24))
        const y=v.y+t*open*(pulse*1.19-1)
        const i=(side*(steps+1)+j)*4
        points.setXYZ(i,x+width*pulse,y-width,v.z)
        points.setXYZ(i+1,x,y,v.z)
        points.setXYZ(i+2,x,y,v.z)
        points.setXYZ(i+3,x-width*pulse,y+width,v.z)
      }
    }
    points.needsUpdate=true
  }
}

// What the hay wing has painted stays in the sky until it has landed: a pair of
// ribbons for each gold ring, along the very way the wing tips went. A pair is
// shown once the pilot is well past it, so none of it ever comes near the lens.
const most=60,apart=2,behind=60
export function painted(root:T.Group,p:FlightPlay,craft:T.Group) {
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const bands=[[gold,aqua],[gold,pink]].map(pair=>pair.map(hex=>new T.Color(hex)))
  const pairs:{mesh:T.Mesh,x:number,z:number}[]=[]
  let tips:[T.Vector3,T.Vector3][]=[]
  const tip=(s:number)=>new T.Vector3(3.124*s,1.982,1.041).applyQuaternion(craft.quaternion).add(craft.position)
  const hang=()=>{
    const count=tips.length,at=new Float32Array(count*2*4*3),colors=new Float32Array(count*2*4*3),index:number[]=[]
    tips.forEach((ends,j)=>{
      const t=j/(count-1),tall=1.5*T.MathUtils.smoothstep(Math.min(t,1-t),0,.14)
      for(const side of [0,1])for(let row=0;row<4;row++){
        // Two plain stripes, one over the other, in slow waves.
        const i=(side*count+j)*4+row,v=ends[side],wave=Math.sin(j*.34+side*1.7)
        at.set([v.x+.7*wave,v.y+[-1,0,0,1][row]*tall+.8*wave,v.z],i*3)
        const tint=bands[side][row<2?0:1]
        colors.set([tint.r,tint.g,tint.b],i*3)
        if(row%2===0 && j<count-1)index.push(i,i+1,i+4,i+4,i+1,i+5)
      }
    })
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(at,3))
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    geometry.setIndex(index)
    const mesh=new T.Mesh(geometry,material),[last]=tips[count-1]
    mesh.name='Flight · painted ribbons'
    mesh.visible=false
    root.add(mesh)
    pairs.push({mesh,x:last.x,z:last.z})
  }
  return ()=>{
    if(p.goal.action==='streamer' && p.progress>0) {
      const left=tip(-1),last=tips.at(-1)
      if(tips.length<most && (!last || last[0].distanceTo(left)>=apart))tips.push([left,tip(1)])
    } else if(tips.length) {
      if(tips.length>2)hang()
      tips=[]
    }
    for(const {mesh,x,z} of pairs)mesh.visible=p.phase==='drive' && (mesh.visible || Math.hypot(p.x-x,p.z-z)>behind)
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
    for(const it of placements) {
      const home=p.target>it.index || p.target===it.index && p.progress>=it.from
      if(home && !thanked.has(it)) {
        thanked.add(it)
        from=it
        t=0
      } else if(!home && thanked.delete(it) && from===it) {
        // Taken back to the ring before: the bag never came down, and neither did the thanks.
        from=undefined
      }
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
  const silk=p.id==='haywing'?streamers(root,p,craft):undefined
  const sky=p.id==='haywing'?painted(root,p,craft):undefined
  const thanks=homecoming(ctx,p)
  return (time:number,dt:number)=>{
    shade()
    silk?.(time,dt)
    sky?.()
    thanks?.(dt)
  }
}
