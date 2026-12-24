import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { StoryPlay } from './story-play'
import { feedRack } from './story-racks'
import type { StoryScene, StorySite } from './story-world'

const handfuls=12

// Overlapping fibres of two widths. A small repeatable mipmapped tile
// keeps the pressed hay readable in the close-up and quiet at a distance.
function straw() {
  const size=128,pixels=new Uint8Array(size*size*4).fill(255)
  let seed=406
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<750;i++) {
    const x=random()*size,y=random()*size,angle=(random()-.5)*1.7
    const c=Math.cos(angle),s=Math.sin(angle),length=12+42*random()
    const tone=78+177*random(),bend=6*random()-3
    for(let j=0;j<length;j++) {
      const u=Math.floor(x+c*j)%size,v=Math.floor(y+s*j+bend*Math.sin(j*Math.PI/length))
      for(let k=0;k<(i%3?1:2);k++) {
        const p=((v+k+size)%size*size+u)*4
        pixels[p]=pixels[p+1]=pixels[p+2]=tone
      }
    }
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

// One handful per fill increment. The shaded, overlapping cores close the
// gaps at driving distance. Bent stems catch the light above the trough.
function handful() {
  const vertices:number[]=[],colors:number[]=[],uv:number[]=[],indices:number[]=[]
  const tint=new T.Color()
  function point(x:number,y:number,z:number,hex:number,brightness:number) {
    vertices.push(x,y,z)
    // Unfold the sides around the crown, keeping each fibre continuous.
    const spread=1.68+Math.max(0,.44-y)*4.4
    uv.push(x*spread,z*spread)
    tint.setHex(hex).multiplyScalar(brightness)
    colors.push(tint.r,tint.g,tint.b)
  }
  const sides=12
  for(const [radius,height,shade] of [[.32,0,0xa46c36],[.386,.25,0xe3ae64],[.25,.44,0xffdb8d]]) {
    const base=vertices.length/3
    for(let i=0;i<sides;i++) {
      const a=i*Math.PI*2/sides,r=radius*(1+.047*Math.sin(i*4))
      point(r*Math.cos(a),height*(1+.053*Math.sin(i*2)),r*Math.sin(a),shade,.93+.1*Math.sin(i*5))
      if(!base)continue
      const j=base+i,k=base+(i+1)%sides
      indices.push(j-sides,j,k-sides,k-sides,j,k)
    }
  }
  const peak=vertices.length/3
  point(.045,.506,-.022,0xffdf93,1)
  for(let i=0;i<sides;i++)indices.push(peak-sides+i,peak,peak-sides+(i+1)%sides)

  let seed=173
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  for(let i=0;i<22;i++) {
    const a=i*2.4,c=Math.cos(a),s=Math.sin(a)
    const reach=i<6?.21+.15*random():.396+.13*random(),bend=(random()-.5)*.29
    const rise=.065+.139*random(),width=.008+.011*random(),tone=.71+.54*random()
    const fall=i<6?.052:.23+.21*random()
    const base=vertices.length/3
    for(const t of [0,.42,.76,1]) {
      const r=.02+reach*t,y=.456+rise*t-fall*t*t*t
      const w=width*(1-t*t)
      const shade=t===0?0xaf7932:t<.6?0xf6cc77:t<1?0xffda91:0xffe8ad
      for(const side of t===1?[0]:[-1,1]) {
        const across=side*w+bend*t*t
        point(c*r-s*across,y,s*r+c*across,shade,tone)
      }
    }
    for(const j of [base,base+2])indices.push(j,j+1,j+2,j+1,j+3,j+2)
    indices.push(base+4,base+5,base+6)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}

let bundle:T.BufferGeometry|undefined
export function feedHay({ground,root,motion}:StorySite,story:StoryPlay):StoryScene {
  const racks=story.route[1]
  // Each valley shader hook captures its own sky. Share only the geometry.
  const coat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:straw()})
  const hay=new T.InstancedMesh(bundle??=handful(),coat,racks.length*handfuls)
  hay.name='Heim · winter feed'
  const matrix=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color()
  const heights=new Float32Array(hay.count)
  racks.forEach((spot,i)=>{
    const {x,z,yaw}=feedRack(spot,i)
    const c=Math.cos(yaw),s=Math.sin(yaw),floor=ground(x,z)+.35
    for(let j=0;j<handfuls;j++) {
      const n=i*handfuls+j
      const u=(j-5.5)*.296,v=.044*Math.sin(n*2.2)
      const radius=j===0||j===handfuls-1 ? .81 : .95+.054*Math.sin(n*4)
      // A hollow where Kolla has already taken a mouthful.
      const hollow=i===0?.205*(1-T.MathUtils.smoothstep(Math.abs(u),.18,.85)):0
      heights[n]=.84+.074*Math.sin(n*1.77)+.03*Math.cos(n*3)-hollow
      hay.setColorAt(n,tint.setRGB(1,.94+.06*Math.sin(n*4),.87+.12*Math.cos(n*3)))
      hay.setMatrixAt(n,matrix.makeRotationY(yaw+n*2.4).scale(scale.set(radius,heights[n],radius))
        .setPosition(x+c*u+s*v,floor,z-s*u+c*v))
    }
  })
  hay.computeBoundingSphere()
  hay.boundingSphere!.radius+=.16
  hay.count=0
  root.add(hay)

  // Lift the tips in a short ripple while the base stays on the boards.
  // Updating one vertical scale also keeps the shadow on the same pose.
  let previous=-1,active=-1,start=0
  function settle(elapsed:number) {
    for(let j=0;j<handfuls;j++) {
      const n=active*handfuls+j
      const t=T.MathUtils.clamp((elapsed-j*.009)/.39,0,1)
      const lift=.27*Math.sin(Math.PI*2*t)*(1-t)**2
      hay.getMatrixAt(n,matrix)
      matrix.elements[5]=heights[n]*(1+lift)
      hay.setMatrixAt(n,matrix)
    }
    hay.instanceMatrix.needsUpdate=true
    if(elapsed>=.5)active=-1
  }
  return (run,dt,time)=>{
    const complete=story.step>1||story.phase==='outro'||story.phase==='done'
    const delivered=complete?racks.length:story.step?story.target:0
    hay.count=complete?racks.length*handfuls:story.step?Math.round(handfuls*(story.target+story.progress)):0
    const live=motion!==false && story.step===1 && !story.game && !run.recovered && story.phase!=='done'
    if(active>=0 && (!live || delivered!==previous))settle(1)
    if(live && dt>0 && previous>=0 && delivered===previous+1) {
      active=previous
      start=time-dt
    }
    previous=live?delivered:-1
    if(active>=0 && dt>0)settle(time-start)
  }
}
