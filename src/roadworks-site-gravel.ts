import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { SiteContext } from './roadworks-site'
import { gravelTexture } from './road-gravel'
import { paleStone } from './roadworks-fx'

const smooth=T.MathUtils.smoothstep
const side=22, length=34, count=(side+1)*(length+1)
const earth=new T.Color(0x6c4632), scoured=new T.Color(0x7d7062)
const basalt=new T.Color(0xb3ab9d), fines=new T.Color(0xb29777)
export const stone=[0x514e4b,0x767069,0x827468,0x595250,0x45464a]
const grit=[0x877568,0xb4a18b,0x8e7e6e,0xa2907a]

// The washout is staged above the ordinary drivable 624 ribbon. The
// roller reveals the real road behind its drum. Each hole runs a stage
// value from 0 to 6: rocks out, mud out, stone in, gravel, blade, drum.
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
  return (holes:readonly number[])=>{
    let changed=false
    for(let p=0;p<stations.length;p++) {
      const at=holes[p]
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
    fastNormals(surface)
    mesh.visible=last.some(n=>n<6)
  }
}

// Dark rounded rocks wait in the holes; the ones lifted out pile on the
// right shoulder. Hole B holds the boulder instead. Pale angular stone and
// fine gravel fill the holes once Búkolla and the truck have been.
export function repairBeds(ctx:SiteContext,stations:readonly number[],lanes:readonly number[]) {
  const updateBed=bed(ctx,stations,lanes)
  const patches=stations.map((s,i)=>{
    const {position,right,forward}=ctx.track.at(s)
    const centre=position.addScaledVector(right,lanes[i])
    centre.y=ctx.ground(centre.x,centre.z)
    const spoil=centre.clone().addScaledVector(right,4.2-lanes[i]).addScaledVector(forward,-1.2)
    spoil.y=ctx.ground(spoil.x,spoil.z)
    return {centre,right,forward,spoil}
  })
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({flatShading:true}),stations.length*64)
  mesh.name='624 · rocks, spoil and new stone'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.castShadow=true
  ctx.root.add(mesh)
  const pose=new T.Matrix4(), size=new T.Vector3(), tilt=new T.Euler(), tint=new T.Color()
  let used=0
  function pebble(p:typeof patches[number],x:number,y:number,z:number,r:number,a:number,hex:number,angular=false) {
    if(r<.007)return
    const {centre:c,right,forward}=p
    pose.makeRotationFromEuler(tilt.set(a*.17,a,.31*Math.sin(a)))
    pose.scale(angular?size.set(r*1.2,r*.7,r*1.05):size.set(r*1.3,r*.91,r))
    pose.setPosition(c.x+x*right.x+z*forward.x,c.y+y+z*forward.y,c.z+x*right.z+z*forward.z)
    mesh.setMatrixAt(used,pose)
    mesh.setColorAt(used++,tint.setHex(hex))
  }
  let previous=''
  return (holes:readonly number[])=>{
    const stamp=holes.join()
    if(stamp===previous)return
    previous=stamp
    updateBed(holes)
    used=0
    for(let i=0;i<patches.length;i++) {
      const p=patches[i], at=holes[i]
      const lifted=Math.min(1,at)
      for(let j=0;j<20;j++) {
        const a=2.4*j+i*.6, distance=Math.sqrt(j/20)
        const x=Math.sin(a)*distance, z=Math.cos(a)*distance
        const radius=(.5-.28*distance)*(.92+.22*Math.cos(1.42*j))
        // Each bite takes its share of the rocks, biggest first.
        const out=j<lifted*20-1e-6
        if(i!==1&&!out)pebble(p,x*1.49,.21+radius*.44,z*1.91,radius,a,stone[j%5])
        // The rocks the excavator lifted stay on the right shoulder.
        const dy=p.spoil.y-p.centre.y
        const sx=(p.spoil.x-p.centre.x)*p.right.x+(p.spoil.z-p.centre.z)*p.right.z
        if(out||i===1&&at>=1)pebble(p,sx+x*.9,dy+.3*(1-distance),-1.2+z*1.1,radius*.8,a,stone[j%5])
      }
      const fill=smooth(at,2.3,2.95), top=smooth(at,3.3,3.9)
      if(at<2.3||at>=5)continue
      const blade=-3+6*smooth(at,4,5)
      for(let j=0;j<24;j++) {
        const a=j*2.4, d=Math.sqrt(j/24)
        const x=d*Math.sin(a)*1.6, z=d*Math.cos(a)*2.4
        const exposed=1-smooth(blade-z,-.63,.11)
        const r=fill*exposed*(.13+.05*Math.cos(j*13.2))*(1-.62*top)
        pebble(p,x,.06+(.5*fill+.3*top)*(1-smooth(d,.02,1))*.94,z,r,a,top>.5?grit[j%4]:paleStone[j%4],true)
      }
    }
    mesh.count=used
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
}
