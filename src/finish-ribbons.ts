import * as T from 'three'
import type { Track } from './types'

// Folded paper in the colours of the pickup lanes. A growing fan above
// the timing arch marks each crossing.
// Sample in course metres so a photo or a rewind gets the exact same burst.
const paper = [0xff4933,0xffbc26,0x40eaff,0xfff9d2,0xec4074,0x88ffad]
const count = 216
const ribbons = 18
const steps = 18

export function finishRibbons(track: Track, span: number) {
  const {position,right}=track.at(0)
  const vertices=new T.BufferAttribute(new Float32Array((count*4+ribbons*(steps+1)*2)*3),3)
  vertices.setUsage(T.DynamicDrawUsage)
  const colors=new Float32Array(vertices.array.length)
  const index:number[]=[]
  let seed=track.seed
  const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  const parts=Array.from({length:ribbons+count},(_,i)=>{
    const ribbon=i<ribbons
    const start=ribbon?i*(steps+1)*2:ribbons*(steps+1)*2+(i-ribbons)*4
    const n=ribbon?steps:1
    const tint=new T.Color(paper[Math.floor(random()*paper.length)])
    for(let j=0;j<=n;j++){
      const base=start+2*j
      tint.toArray(colors,base*3)
      tint.clone().multiplyScalar(ribbon?.6:.82).toArray(colors,(base+1)*3)
      if(j<n)index.push(base,base+1,base+2,base+2,base+1,base+3)
    }
    return {
      start,side:i%2?1:-1,delay:random()*.28,phase:random()*6.28,
      height:8+random()*6,reach:(random()-.25)*span*1.9,depth:(random()-.5)*19,
      width:.056+random()*.07,spin:8+random()*11,
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position',vertices)
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,8,0),span*2+21)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}))
  mesh.name='Vorblóm · finish streamers'
  mesh.visible=false
  mesh.position.copy(position)
  mesh.rotation.y=Math.atan2(-right.z,right.x)
  function update(distance:number, motion:boolean) {
    const lap=Math.round(distance/track.length)
    const relative=distance-lap*track.length
    mesh.visible=motion && lap>=1 && lap<=track.laps && relative>=-95 && relative<12
    if(!mesh.visible)return
    const phase=(relative+95)/94
    const finale=lap===track.laps
    // On early laps leave most of the sky free. No work at all elsewhere.
    geometry.setDrawRange(0,6*(steps*ribbons+(finale?count:lap===1?56:124)))
    for(let i=0;i<parts.length;i++) {
      const {start,side,delay,phase:offset,height,reach,depth,width,spin}=parts[i]
      const t=Math.max(0,phase-delay)
      if(i<ribbons) {
        const spread=finale?1:lap===1?.38:.65
        for(let j=0;j<=steps;j++) {
          const u=Math.max(0,t-.33*j/steps)
          const wave=offset+u*39+t*5
          const x=side*(span-spread*reach*u+Math.sin(wave)*.32)
          const y=1+height*3.15*u*(1.12-u)+Math.cos(wave)*.42
          const z=depth*u+3+Math.sin(wave)*.36
          const w=width*Math.min(1,7*u)*(1-j/(steps+1))
          const k=start+j*2
          vertices.setXYZ(k,x-w,y,z-w)
          vertices.setXYZ(k+1,x+w,y,z+w)
        }
      } else {
        const a=offset+t*spin
        const x=side*(span-reach*t)+.36*Math.sin(a)
        // The pieces glide above the racing line, away from the driver's eyes.
        const y=Math.max(1+height*3.6*t*(1.04-t), 5.2-.042*x*x)
        const z=depth*t+3+.52*Math.cos(a)
        const w=width*Math.min(1,t*8)
        const dx=Math.cos(a)*w,dy=Math.sin(a)*w,dz=Math.cos(1.7*a)*w
        vertices.setXYZ(start,x-dx+dy,y-dy-dx,z-dz)
        vertices.setXYZ(start+1,x+dx+dy,y+dy-dx,z+dz)
        vertices.setXYZ(start+2,x-dx-dy,y-dy+dx,z-dz)
        vertices.setXYZ(start+3,x+dx-dy,y+dy+dx,z+dz)
      }
    }
    vertices.needsUpdate=true
  }
  function reset() {
    mesh.visible=false
    geometry.setDrawRange(0,Infinity)
    vertices.array.fill(0)
    vertices.needsUpdate=true
  }
  return {mesh,update,reset}
}
