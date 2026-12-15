import * as T from 'three'
import type { SiteContext } from './roadworks-site'
import { gravelTexture } from './road-gravel'

const smooth=T.MathUtils.smoothstep
const side=22, length=34, count=(side+1)*(length+1)
const earth=new T.Color(0x6c4632), scoured=new T.Color(0x50443c)
const basalt=new T.Color(0x69635f), fines=new T.Color(0xb29777)
export const stone=[0x514e4b,0x767069,0x827468,0x595250,0x45464a]
export const scoopRelease=.68
const grit=[0x877568,0xb4a18b,0x8e7e6e,0xa2907a]
const mud=[0x594031,0x8e6041,0x654333,0x633729]

// The washout is staged above the ordinary drivable 624 ribbon. The
// roller reveals the real road behind its drum. No old mesh survives
// on top of the tyre tracks when a family returns to the repaired patch.
function bed(ctx:SiteContext,stations:readonly number[],lanes:readonly number[]) {
  const surface=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(stations.length*count*3),3).setUsage(T.DynamicDrawUsage)
  const rgb=new T.BufferAttribute(new Float32Array(pos.count*3),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(pos.count*2),2)
  const base=new Float32Array(pos.count), rough=new Float32Array(pos.count), radius=new Float32Array(pos.count)
  const indices:number[]=[]
  for(let p=0;p<stations.length;p++) for(let i=0;i<=length;i++) {
    const z=i*.2-3.4
    const {position,right}=ctx.track.at(stations[p]+z)
    for(let j=0;j<=side;j++) {
      const x=j*.2-2.2, k=p*count+i*(side+1)+j
      const u=position.x+(lanes[p]+x)*right.x, v=position.z+(lanes[p]+x)*right.z
      base[k]=ctx.ground(u,v)
      pos.setXYZ(k,u,base[k],v)
      uv.setXY(k,x*.41,z*.41)
      rough[k]=.5+.24*Math.sin(k*25.25)+.26*Math.sin(j*4.52+i*3.9)
      radius[k]=Math.hypot(x*.49,z*.32)+.14*(rough[k]-.5)
      if(i&&j)indices.push(k-side-2,k-side-1,k,k,k-1,k-side-2)
    }
  }
  surface.setAttribute('position',pos)
  surface.setAttribute('color',rgb)
  surface.setAttribute('uv',uv)
  surface.setIndex(indices)
  const material=new T.MeshLambertMaterial({map:gravelTexture(),vertexColors:true})
  // The shared road grain packs albedo into blue and slopes into red/green.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb *= .44 + 1.12 * texture2D(map,vMapUv).b;')
  }
  material.userData.castShadow=false
  const mesh=new T.Mesh(surface,material)
  mesh.name='624 · fill and compaction'
  ctx.root.add(mesh)
  const color=new T.Color()
  const last=stations.map(()=>-1)
  return (step:number,target:number,work:number)=>{
    let changed=false
    for(let p=0;p<stations.length;p++) {
      const at=step+(p<target?1:p===target?work:0)
      if(last[p]===at) continue
      last[p]=at
      changed=true
      const lift=smooth(at,1.28,1.5), dump=smooth(at,2.37,2.84), cover=smooth(at,3.37,3.84)
      const blade=-3+6*smooth(at,4,5), drum=-3+6*smooth(at,5,6)
      for(let k=p*count;k<(p+1)*count;k++) {
        const z=Math.floor((k%count)/(side+1))*.2-3.4
        const n=rough[k], r=radius[k]
        const bank=1-smooth(r,.64,1), peak=(1-smooth(r,.02,.84))*(.84+.16*n)
        // The muddy banks recede under the bucket before backfilling.
        const tooth=smooth(lift+z*.28*lift*(1-lift),.01,.99)
        const wet=bank*(.09+.23*n)*(1-tooth)
        const spread=at<=4?0:at>=5?1:smooth(blade-z,-.43,.28)
        const pressed=at<=5?0:at>=6?1:smooth(drum-z,-.27,.14)
        const rubble=.56*dump+.38*cover
        const ridge=.11*Math.max(0,1-Math.abs(z-blade-.19)*1.46)*spread*(1-spread)*4
        const loose=(peak*rubble+wet)*(1-spread)+bank*(spread*(.146+.05*n)+ridge)
        const y=base[k]-.025+(.067*bank+loose)*(1-pressed)
        pos.setY(k,y)
        color.copy(earth).lerp(scoured,tooth).lerp(basalt,dump).lerp(fines,cover)
        const tint=(.68+.48*n)*(1-.25*tooth*(1-dump))*(1-.22*spread)
        rgb.setXYZ(k,color.r*tint,color.g*tint,color.b*tint)
      }
    }
    if(!changed)return
    pos.needsUpdate=rgb.needsUpdate=true
    surface.computeVertexNormals()
    mesh.visible=last.some(n=>n<6)
  }
}

// Work phase doubles as the particle clock. Pausing or returning to a
// checkpoint cannot leave an old cloud hanging over a new vehicle.
function gritCloud(ctx:SiteContext) {
  const pixels=new Uint8Array(32*32*4).fill(255)
  for(let i=0;i<1024;i++) {
    const edge=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16
    pixels[4*i+3]=255*(1-smooth(edge,.05,.985))*(.75+.16*Math.sin(i*84))
  }
  const map=new T.DataTexture(pixels,32,32)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const position=new T.BufferAttribute(new Float32Array(36*3),3).setUsage(T.DynamicDrawUsage)
  const rgba=new T.BufferAttribute(new Float32Array(36*4),4).setUsage(T.DynamicDrawUsage)
  const geo=new T.BufferGeometry().setAttribute('position',position).setAttribute('color',rgba)
  const cloud=new T.Points(geo,new T.PointsMaterial({
    size:1.64,map,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false,
  }))
  cloud.name='624 · dust at the working edge'
  cloud.visible=cloud.frustumCulled=false
  ctx.root.add(cloud)
  return (step:number,work:number,patch?:{centre:T.Vector3,right:T.Vector3,forward:T.Vector3})=>{
    cloud.visible=false
    if(!patch||work<=0||work>=1)return
    const {centre:c,right,forward}=patch
    const scrape=step<2, tip=step===2||step===3
    let n=0
    for(let i=0;i<position.count;i++) {
      const born=(scrape?.255:tip?.4:.1)+(i/position.count)*(scrape?.16:tip?.41:.74)
      const t=(work-born)/.24
      if(t<0||t>=1)continue
      const angle=2.41*i
      const x=Math.cos(angle)*(.75+1.25*t)
      const z=(scrape?-.5:tip?-.87:-2.55+5.1*smooth(born,.06,.96))+.56*Math.sin(angle)
      const y=(tip?.37:.17)+t*(.37+.33*Math.sin(i*2.17))
      position.setXYZ(n,c.x+x*right.x+z*forward.x,c.y+z*forward.y+y,c.z+x*right.z+z*forward.z)
      rgba.setXYZW(n++,.64,.488,.347,(step===1||step===5?.075:.167)*Math.sin(t*Math.PI)*(1-smooth(work,.89,1)))
    }
    if(!n)return
    geo.setDrawRange(0,n)
    position.needsUpdate=rgba.needsUpdate=true
    cloud.visible=true
  }
}

export function repairBeds(ctx:SiteContext,stations:readonly number[],lanes:readonly number[]) {
  const updateBed=bed(ctx,stations,lanes)
  const dust=ctx.motion===false?undefined:gritCloud(ctx)
  const patches=stations.map((s,i)=>{
    const {position,right,forward}=ctx.track.at(s)
    const centre=position.addScaledVector(right,lanes[i])
    centre.y=ctx.ground(centre.x,centre.z)
    const spoil=centre.clone().addScaledVector(right,3.83).addScaledVector(forward,-2.96)
    spoil.y=ctx.ground(spoil.x,spoil.z)
    return {centre,right,forward,spoil}
  })
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshLambertMaterial(),stations.length*84+54)
  mesh.name='624 · rockfall, spoil and flowing gravel'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  ctx.root.add(mesh)
  const pose=new T.Matrix4(), size=new T.Vector3(), tilt=new T.Euler(), tint=new T.Color()
  let used=0
  function pebble(p:typeof patches[number],x:number,y:number,z:number,r:number,a:number,hex:number) {
    if(r<.007)return
    const {centre:c,right,forward}=p
    pose.makeRotationFromEuler(tilt.set(a*.17,a,.31*Math.sin(a)))
    pose.scale(size.set(r*1.3,r*.91,r))
    pose.setPosition(c.x+x*right.x+z*forward.x,c.y+y+z*forward.y,c.z+x*right.z+z*forward.z)
    mesh.setMatrixAt(used,pose)
    mesh.setColorAt(used++,tint.setHex(hex))
  }
  let previous=-1
  return (step:number,target:number,work:number)=>{
    const stamp=step*3+target+work
    if(stamp===previous)return
    previous=stamp
    updateBed(step,target,work)
    dust?.(step,work,patches[target])
    used=0
    for(let i=0;i<patches.length;i++) {
      const p=patches[i], at=step+(i<target?1:i===target?work:0)
      const cleared=smooth(at,.29,.49), tipped=smooth(at,.74,.99)
      const fill=smooth(at,2.42,2.77), top=smooth(at,3.44,3.82)
      const blade=-3+6*smooth(at,4,5)
      for(let j=0;j<20;j++) {
        const a=2.4*j+i*.6, distance=Math.sqrt(j/20)
        const x=Math.sin(a)*distance, z=Math.cos(a)*distance
        const radius=(.53-.31*distance)*(.92+.22*Math.cos(1.42*j))
        // The stones the excavator takes out stay on the shoulder.
        pebble(p,x*1.49,.21+radius*.44,z*1.91-cleared*.74,radius*(1-cleared),a,stone[j%5])
        const dy=p.spoil.y-p.centre.y+2.96*p.forward.y
        pebble(p,3.83+x*.88,dy+.36*(1-distance),-2.96+z*.98,radius*tipped*.78,a,stone[j%5])
      }
      if(at<2.4||at>=5)continue
      for(let j=0;j<44;j++) {
        const a=j*2.4, d=Math.sqrt(j/44)
        const x=d*Math.sin(a)*1.71, z=d*Math.cos(a)*2.52
        const exposed=1-smooth(blade-z,-.63,.11)
        const r=fill*exposed*(.12+.048*Math.cos(j*13.2))*(1-.62*top)
        pebble(p,x,.06+(.56*fill+.38*top)*(1-smooth(d,.02,1))*.94,z,r,a,top>.5?grit[j%4]:stone[j%5])
      }
    }
    // A short ballistic fall follows the lip of the raised bed or bucket.
    const p=patches[target]
    if(p&&step<4&&work>0&&work<1) {
      const scoop=step<2, begin=scoop?scoopRelease:.36, span=scoop?.12:.33
      const palette=step===3?grit:step===1?mud:stone
      for(let j=0;j<54;j++) {
        const u=(work-begin-span*j/54)/(scoop?.2:.19)
        if(u<0||u>1)continue
        const a=j*2.4
        const x=scoop?3.83+.56*u*Math.sin(a):(.61+.35*u)*Math.sin(a)
        const z=scoop?-2.96+.42*u*Math.cos(a):-.22-u*(.76+.58*Math.cos(a))
        const h=scoop?2.1:1.59
        const y=h*(1-u*u)+u*u*(scoop?p.spoil.y-p.centre.y:.31+.24*work)
        pebble(p,x,y,z,(step%2?.057:.11)*(.94+.41*Math.cos(a)),a+u*6,palette[j%palette.length])
      }
    }
    mesh.count=used
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
}
