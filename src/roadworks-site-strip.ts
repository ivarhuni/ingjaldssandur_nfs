import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Track } from './types'
import { bumpStations, holeLanes, holeStations, stripEnd, stripStart, strayBoulders } from './roadworks-play'
import type { RoadworksFx } from './roadworks-fx'
import { gravelTexture } from './road-gravel'

const smooth=T.MathUtils.smoothstep
export type StripContext={root:T.Object3D,ground:(x:number,z:number)=>number,track:Pick<Track,'at'>}
// Row states only ever move forward.
export const Lay={bare:0,loose:1,spread:2,rolled:3} as const
const rowStep=.5, columns=15, halfWidth=2.5
const first=stripStart-1, rows=Math.round((stripEnd+1-first)/rowStep)+1
const loose=new T.Color(0xc7b9a0), spread=new T.Color(0xa99a83), rolled=new T.Color(0x5f5a54)

export type StripView={ribbon:number,ribbonLateral:number,spread:number,rolled:number,bumps:boolean,flattened:number}

// The new gravel: 48 m by 5 m over the pass zone, laid behind the truck,
// spread behind the blade and rolled flat and dark behind the drum.
export class GravelStrip {
  readonly state=new Uint8Array(rows)
  readonly lateral=new Float32Array(rows)
  private readonly mesh:T.Mesh
  private readonly base:Float32Array
  private readonly pos:T.BufferAttribute
  private readonly rgb:T.BufferAttribute
  private readonly pop=new Float32Array(bumpStations.length).fill(1)
  private bumps=false
  private flattened=0
  private wave=-1
  private dirty=true
  constructor(private readonly ctx:StripContext) {
    const count=rows*columns
    this.base=new Float32Array(count)
    this.pos=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    this.rgb=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
    const uv=new T.BufferAttribute(new Float32Array(count*2),2)
    const index:number[]=[]
    for(let i=0;i<rows;i++) {
      const {position,right}=ctx.track.at(first+i*rowStep)
      for(let j=0;j<columns;j++) {
        const lat=-halfWidth+2*halfWidth*j/(columns-1), k=i*columns+j
        const x=position.x+right.x*lat, z=position.z+right.z*lat
        this.base[k]=ctx.ground(x,z)
        this.pos.setXYZ(k,x,this.base[k]-.05,z)
        uv.setXY(k,lat*.55,i*rowStep*.55)
        if(i&&j)index.push(k-columns-1,k-columns,k,k,k-1,k-columns-1)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',this.pos)
    geo.setAttribute('color',this.rgb)
    geo.setAttribute('uv',uv)
    geo.setIndex(index)
    // The road's own grain: albedo in blue, so the new gravel reads as stone.
    const material=new T.MeshLambertMaterial({vertexColors:true,map:gravelTexture()})
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor.rgb *= .5 + 1.0 * texture2D(map,vMapUv).b;')
    }
    material.userData.castShadow=false
    this.mesh=new T.Mesh(geo,material)
    this.mesh.name='624 · new gravel strip'
    this.mesh.receiveShadow=true
    ctx.root.add(this.mesh)
  }
  rowAt(station:number){return Math.round((station-first)/rowStep)}
  stationOf(row:number){return first+row*rowStep}

  update(dt:number,view:StripView) {
    const {state,lateral}=this
    for(let i=0;i<rows;i++) {
      const s=this.stationOf(i)
      let want:number=Lay.bare
      if(s<=view.rolled&&s>=stripStart-.5)want=Lay.rolled
      else if(s<=view.spread&&s>=stripStart-.5)want=Lay.spread
      else if(s<=view.ribbon&&s>=stripStart-.5)want=Lay.loose
      if(want>state[i]) {
        if(state[i]===Lay.bare)lateral[i]=view.ribbonLateral
        state[i]=want
        this.dirty=true
      }
    }
    if(view.bumps!==this.bumps){this.bumps=view.bumps;this.dirty=true}
    while(this.flattened<view.flattened)this.pop[this.flattened++]=0
    // The heap ahead of the blade travels with it.
    const wave=view.spread>stripStart&&view.spread<stripEnd?view.spread:-1
    if(wave!==this.wave){this.wave=wave;this.dirty=true}
    if(!this.dirty)return
    this.dirty=false
    const c=new T.Color()
    for(let i=0;i<rows;i++) {
      const s=this.stationOf(i), st=state[i]
      for(let j=0;j<columns;j++) {
        const k=i*columns+j, lat=-halfWidth+2*halfWidth*j/(columns-1)
        const edge=1-smooth(Math.abs(lat),halfWidth-.7,halfWidth)
        let h=-.05
        if(st===Lay.loose) {
          const d=(lat-lateral[i])/1.05
          h=d*d<1?.05+.13*(1-d*d)*(.85+.15*Math.sin(k*12.9)):-.05
          c.copy(loose)
        } else if(st===Lay.spread) {
          h=.02+.06*edge+.012*Math.sin(k*7.3)
          c.copy(spread)
        } else if(st===Lay.rolled) {
          h=.008+.028*edge
          c.copy(rolled)
        }
        if(this.wave>0&&s>this.wave&&s<this.wave+1.6&&st<=Lay.loose)h=Math.max(h,.06+.2*Math.sin(Math.PI*(s-this.wave)/1.6)*edge)
        if(this.bumps&&st>=Lay.spread) for(let b=0;b<bumpStations.length;b++) {
          const u=(s-bumpStations[b])/.8
          if(Math.abs(u)<1)h+=.17*this.pop[b]*Math.cos(u*Math.PI/2)**2*edge
        }
        const shade=.86+.18*Math.sin(k*3.7)*Math.sin(i*1.3+j)
        this.rgb.setXYZ(k,c.r*shade,c.g*shade,c.b*shade)
        this.pos.setY(k,this.base[k]+h)
      }
    }
    this.pos.needsUpdate=this.rgb.needsUpdate=true
    fastNormals(this.mesh.geometry)
    this.mesh.visible=state.some(v=>v>0)
  }
}

// Octant of a rough sphere. The noise depends only on |x|, |y| and |z|,
// so the eight rotated copies meet without seams until they crack.
function octant() {
  const n=6, verts:number[]=[]
  const rough=(x:number,y:number,z:number)=>1+.09*(Math.sin(Math.abs(x)*7.1)+Math.sin(Math.abs(y)*7.1)+Math.sin(Math.abs(z)*7.1))+
    .1*Math.sin(Math.abs(x*y*z)*40)
  const point=(i:number,j:number)=>{
    // Barycentric grid on the spherical triangle between the three axes.
    const a=i/n, b=j/n, c=1-a-b
    const v=new T.Vector3(a,b,c).normalize()
    return v.multiplyScalar(rough(v.x,v.y,v.z))
  }
  const tri=(p:T.Vector3,q:T.Vector3,r:T.Vector3)=>verts.push(p.x,p.y,p.z,q.x,q.y,q.z,r.x,r.y,r.z)
  for(let i=0;i<n;i++)for(let j=0;j<n-i;j++) {
    tri(point(i,j),point(i+1,j),point(i,j+1))
    if(j<n-i-1)tri(point(i+1,j),point(i+1,j+1),point(i,j+1))
  }
  // The three flat faces of the cut.
  const o=new T.Vector3()
  for(let k=0;k<n;k++) {
    tri(o,point(0,k+1),point(0,k))
    tri(o,point(k,0),point(k+1,0))
    tri(o,point(n-k,k),point(n-k-1,k+1))
  }
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(verts,3))
  fastNormals(geo)
  return geo
}
// Rotations that carry the +x+y+z octant onto each of the eight.
const octants:[number,number,number][]=[[0,0,0],[0,0,Math.PI/2],[0,0,Math.PI],[0,0,-Math.PI/2],
  [Math.PI,0,0],[Math.PI,0,Math.PI/2],[Math.PI,0,Math.PI],[Math.PI,0,-Math.PI/2]]
const gaps=[0,.02,.045,.075,.11]

type Chunk={from:T.Vector3,to:T.Vector3,lateral:number,t:number,flight:number,spin:T.Vector3}
// Hole B's boulder: four crack stages, then eight chunks to the right verge.
export class Boulder {
  readonly chunks:Chunk[]=[]
  stage=0
  shattered=false
  private readonly mesh:T.InstancedMesh
  private readonly core:T.Mesh
  private readonly centre:T.Vector3
  private readonly right:T.Vector3
  private readonly forward:T.Vector3
  private readonly pose=new T.Matrix4()
  private readonly euler=new T.Euler()
  private readonly q=new T.Quaternion()
  private readonly v=new T.Vector3()
  private readonly dir=new T.Vector3()
  private readonly scale=new T.Vector3(.95,.82,.9)
  private glow=0
  private clock=0
  private shake=0
  constructor(private readonly ctx:StripContext) {
    const {position,right,forward}=ctx.track.at(holeStations[1])
    this.centre=position.addScaledVector(right,holeLanes[1])
    this.centre.y=ctx.ground(this.centre.x,this.centre.z)+.58
    this.right=right.clone()
    this.forward=forward.clone()
    this.mesh=new T.InstancedMesh(octant(),new T.MeshLambertMaterial({color:0x6b6560,flatShading:true}),8)
    this.mesh.name='624 · the boulder'
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled=false
    this.mesh.castShadow=true
    this.core=new T.Mesh(new T.IcosahedronGeometry(.62,1),new T.MeshBasicMaterial({color:0xffc06a,toneMapped:false}))
    this.core.name='624 · glow in the cracks'
    this.core.position.copy(this.centre)
    ctx.root.add(this.mesh,this.core)
    this.place(0)
  }
  get top(){return this.centre.y+.82}
  get position(){return this.centre}
  crack(stage:number) {
    this.stage=Math.min(4,stage)
    this.shake=.25
  }
  shatter(fx?:RoadworksFx,instant=false) {
    if(this.shattered)return
    this.shattered=true
    this.stage=4
    this.core.visible=false
    for(let i=0;i<8;i++) {
      const [a,b,c]=octants[i]
      this.euler.set(a,b,c)
      const dir=new T.Vector3(1,1,1).applyEuler(this.euler).normalize()
      const from=this.centre.clone().addScaledVector(dir,.35)
      // Every chunk lands right of the centre line, on or past the verge.
      const lateral=3.6+((i*.618)%1)*2.8
      const along=(i-3.5)*.75
      const to=this.centre.clone().addScaledVector(this.right,lateral-holeLanes[1]).addScaledVector(this.forward,along)
      to.y=this.ctx.ground(to.x,to.z)+.22
      this.chunks.push({from,to,lateral,t:instant?9:0,flight:.9+.35*((i*.37)%1),spin:new T.Vector3(3+i,2-i*.5,1+i*.3)})
    }
    if(fx&&!instant)fx.puff(this.centre,40,2.4,[.6,.56,.52],1.2)
    this.place(0)
  }
  update(dt:number) {
    this.place(dt)
  }
  private place(dt:number) {
    const {pose,euler,q,v,scale}=this
    this.shake=Math.max(0,this.shake-dt)
    const target=this.stage>=3?(this.stage-2)/2:0
    this.glow+=(target-this.glow)*Math.min(1,dt*6)
    this.clock+=dt
    const pulse=.75+.25*Math.sin(this.clock*8)
    ;(this.core.material as T.MeshBasicMaterial).color.setRGB(1,.55+.35*this.glow,.25+.5*this.glow*pulse)
    this.core.scale.setScalar(.6+.4*this.glow)
    this.core.visible=!this.shattered&&this.stage>0
    for(let i=0;i<8;i++) {
      const [a,b,c]=octants[i]
      q.setFromEuler(euler.set(a,b,c))
      if(!this.shattered) {
        const dir=this.dir.set(1,1,1).applyQuaternion(q).normalize()
        const jitter=this.shake>0?.02*Math.sin(i*9+this.shake*90):0
        pose.compose(v.copy(this.centre).addScaledVector(dir,gaps[this.stage]+jitter),q,scale)
      } else {
        const ch=this.chunks[i]
        ch.t+=dt
        const u=Math.min(1,ch.t/ch.flight)
        v.lerpVectors(ch.from,ch.to,u)
        v.y+=Math.sin(Math.PI*u)*2.2
        const roll=Math.min(ch.t,ch.flight+.6)
        euler.set(a+ch.spin.x*roll,b+ch.spin.y*roll,c+ch.spin.z*roll)
        q.setFromEuler(euler)
        pose.compose(v,q,this.v.set(.42,.36,.4))
        this.v.set(0,0,0)
      }
      this.mesh.setMatrixAt(i,pose)
    }
    this.mesh.instanceMatrix.needsUpdate=true
  }
}

// Four stray rocks on the strip that the blade tumbles off to the right.
export class Strays {
  readonly pushed:number[]=[]
  private readonly mesh:T.InstancedMesh
  private readonly spots:{at:T.Vector3,to:T.Vector3,right:T.Vector3}[]
  private readonly pose=new T.Matrix4()
  private readonly euler=new T.Euler()
  private readonly q=new T.Quaternion()
  private readonly v=new T.Vector3()
  private readonly s=new T.Vector3()
  private shown=false
  constructor(private readonly ctx:StripContext) {
    this.mesh=new T.InstancedMesh(new T.DodecahedronGeometry(.42,0),new T.MeshLambertMaterial({color:0x6d6761,flatShading:true}),strayBoulders.length)
    this.mesh.name='624 · stray rocks on the strip'
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.castShadow=true
    this.mesh.visible=false
    this.spots=strayBoulders.map((s,i)=>{
      const {position,right}=ctx.track.at(s+1.2)
      const at=position.clone().addScaledVector(right,[-.6,.5,-.3,.8][i])
      at.y=ctx.ground(at.x,at.z)+.3
      const to=position.clone().addScaledVector(right,4.6+.5*i)
      to.y=ctx.ground(to.x,to.z)+.3
      return {at,to,right}
    })
    ctx.root.add(this.mesh)
  }
  landingLateral(i:number){return 4.6+.5*i}
  show(on:boolean){this.shown=on}
  push(i:number,instant=false){if(this.pushed[i]===undefined)this.pushed[i]=instant?9:0}
  update(dt:number) {
    this.mesh.visible=this.shown
    if(!this.shown)return
    for(let i=0;i<this.spots.length;i++) {
      const sp=this.spots[i]
      let t=this.pushed[i]
      if(t!==undefined){t+=dt;this.pushed[i]=t}
      const u=t===undefined?0:smooth(t,0,1.4)
      this.v.lerpVectors(sp.at,sp.to,u)
      this.v.y+=Math.sin(Math.PI*u)*.5
      this.euler.set(u*7+i,i*1.3,u*5)
      this.q.setFromEuler(this.euler)
      this.pose.compose(this.v,this.q,this.s.setScalar(.9+.2*(i%2)))
      this.mesh.setMatrixAt(i,this.pose)
    }
    this.mesh.instanceMatrix.needsUpdate=true
  }
}
