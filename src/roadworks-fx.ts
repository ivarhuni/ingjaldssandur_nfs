import * as T from 'three'

// Things that fly on their own clocks: pebbles, mud blobs, dust, splash,
// confetti and the rainbow. Once released, a bit always lands, whatever the
// child does next. Pool sizes are fixed when the site is built.
export type FxContext={root:T.Object3D,ground:(x:number,z:number)=>number}
export const bitPool=320, dustPool=360, splashPool=240, confettiPool=400
const gravity=9.8
const stone=[0x4d4a47,0x5e5852,0x3f3d3c,0x6a625b]
export const paleStone=[0xc9c2b4,0xb8b0a2,0xd8d2c5,0xa9a092]
export const mud=[0x5c4636,0x6e5240,0x4f3c2f]
const confettiColours=[0xffc126,0xfff6e0,0xe8392a,0xffc126,0xfff6e0]

type Bit={x:number,y:number,z:number,vx:number,vy:number,vz:number,r:number,
  spin:number,a:number,age:number,landed:number,life:number,hex:number}
type Puff={x:number,y:number,z:number,vx:number,vy:number,vz:number,age:number,life:number,
  r:number,g:number,b:number,alpha:number}
type Paper={x:number,y:number,z:number,vx:number,vy:number,vz:number,age:number,a:number,b:number,spin:number,hex:number}

function softDot() {
  const pixels=new Uint8Array(32*32*4).fill(255)
  for(let i=0;i<1024;i++) {
    const edge=Math.hypot(i%32-15.5,Math.floor(i/32)-15.5)/16
    pixels[4*i+3]=255*(1-T.MathUtils.smoothstep(edge,.1,1))
  }
  const map=new T.DataTexture(pixels,32,32)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}

export class RoadworksFx {
  readonly bits:Bit[]=[]
  readonly puffs:Puff[]=[]
  readonly papers:Paper[]=[]
  private readonly stones:T.InstancedMesh
  private readonly dust:T.Points
  private readonly splash:T.Points
  private readonly confetti:T.InstancedMesh
  readonly rainbow:T.Mesh
  private rainbowTarget=0
  private readonly pose=new T.Matrix4()
  private readonly euler=new T.Euler()
  private readonly size=new T.Vector3()
  private readonly tint=new T.Color()

  constructor(private readonly ctx:FxContext) {
    const material=new T.MeshLambertMaterial({flatShading:true})
    this.stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),material,bitPool)
    this.stones.name='624 · flying stones and mud'
    this.confetti=new T.InstancedMesh(new T.PlaneGeometry(.11,.16),
      new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false}),confettiPool)
    this.confetti.name='624 · confetti'
    for(const mesh of [this.stones,this.confetti]) {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      mesh.count=0
      mesh.setColorAt(0,this.tint.setHex(0xffffff))
      ctx.root.add(mesh)
    }
    const map=softDot()
    const cloud=(count:number,size:number,name:string)=>{
      const geo=new T.BufferGeometry()
        .setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage))
        .setAttribute('color',new T.BufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage))
      const points=new T.Points(geo,new T.PointsMaterial({size,map,vertexColors:true,transparent:true,depthWrite:false}))
      points.name=name
      points.frustumCulled=false
      points.visible=false
      ctx.root.add(points)
      return points
    }
    this.dust=cloud(dustPool,1.5,'624 · dust')
    this.splash=cloud(splashPool,.34,'624 · splash')
    this.rainbow=rainbowArc()
    this.rainbow.visible=false
    ctx.root.add(this.rainbow)
  }

  // A handful of bits on ballistic paths from one point to land near another.
  throw(from:T.Vector3,to:T.Vector3,count:number,radius:number,palette:readonly number[],flight=.8,scatter=.6) {
    for(let i=0;i<count;i++) {
      const a=i*2.4+from.x, d=scatter*Math.sqrt((i+.5)/count)
      const tx=to.x+Math.cos(a)*d, tz=to.z+Math.sin(a)*d
      const ty=this.ctx.ground(tx,tz)
      const t=flight*(.85+.3*((i*.618)%1))
      const r=radius*(.6+.6*((i*.37)%1))
      this.bit(from.x,from.y,from.z,(tx-from.x)/t,(ty+r-from.y)/t+.5*gravity*t,(tz-from.z)/t,r,palette[i%palette.length])
    }
  }
  // Stone falling straight off a tailboard or a bucket lip.
  drop(from:T.Vector3,dir:T.Vector3,count:number,radius:number,palette:readonly number[],speed=1.2) {
    for(let i=0;i<count;i++) {
      const a=i*2.4
      this.bit(from.x+Math.cos(a)*.35,from.y,from.z+Math.sin(a)*.35,dir.x*speed+Math.cos(a)*.3,-.2,dir.z*speed+Math.sin(a)*.3,
        radius*(.7+.5*((i*.37)%1)),palette[i%palette.length])
    }
  }
  private bit(x:number,y:number,z:number,vx:number,vy:number,vz:number,r:number,hex:number) {
    if(this.bits.length>=bitPool)this.bits.shift()
    this.bits.push({x,y,z,vx,vy,vz,r,spin:3+r*20,a:x*7,age:0,landed:-1,life:4,hex})
  }

  // Dust ring or ball. Splash is the wet, fast version.
  puff(at:T.Vector3,count:number,reach=1.6,rgb:readonly [number,number,number]=[.72,.62,.5],rise=1,wet=false) {
    const list=this.puffs
    for(let i=0;i<count;i++) {
      const a=i*2.4+at.x, s=reach*(.6+.5*((i*.37)%1))
      if(list.length>=dustPool+splashPool)list.shift()
      list.push({x:at.x,y:at.y+.15,z:at.z,vx:Math.cos(a)*s,vy:rise*(wet?3.2+2*((i*.61)%1):.5+.6*((i*.61)%1)),vz:Math.sin(a)*s,
        age:0,life:wet?.9:1.6+.8*((i*.29)%1),r:rgb[0],g:rgb[1],b:rgb[2],alpha:wet?-.9:.42})
    }
  }

  burst(at:T.Vector3,toward:T.Vector3,count=200) {
    for(let i=0;i<count;i++) {
      if(this.papers.length>=confettiPool)this.papers.shift()
      const a=i*2.4, up=5+3*((i*.61)%1)
      this.papers.push({x:at.x,y:at.y+1.2,z:at.z,vx:toward.x*3+Math.cos(a)*2.2,vy:up,vz:toward.z*3+Math.sin(a)*2.2,
        age:0,a:a,b:a*1.7,spin:4+6*((i*.37)%1),hex:confettiColours[i%confettiColours.length]})
    }
  }

  showRainbow(at:T.Vector3,yaw:number,on=true) {
    this.rainbow.position.copy(at)
    this.rainbow.rotation.set(0,yaw,0)
    this.rainbowTarget=on?1:0
    if(on)this.rainbow.visible=true
  }

  get live(){return this.bits.length+this.puffs.length+this.papers.length}
  get flying(){return this.bits.filter(b=>b.landed<0).length}

  update(dt:number) {
    const {ground}=this.ctx
    const {pose,euler,size,tint}=this
    // Pebbles and mud.
    let n=0
    for(let i=this.bits.length-1;i>=0;i--) {
      const b=this.bits[i]
      b.age+=dt
      if(b.landed<0) {
        b.vy-=gravity*dt
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt
        b.a+=b.spin*dt
        const floor=ground(b.x,b.z)+b.r*.6
        if(b.y<=floor){b.y=floor;b.landed=b.age}
        // Nothing is left hanging: a bit that has flown four seconds lands.
        if(b.age>4){b.y=floor;b.landed=b.age}
      } else if(b.age-b.landed>b.life){this.bits.splice(i,1);continue}
    }
    for(const b of this.bits) {
      const fade=b.landed<0?1:1-T.MathUtils.smoothstep(b.age-b.landed,b.life-1,b.life)
      pose.makeRotationFromEuler(euler.set(b.a*.7,b.a,b.a*.3))
      pose.scale(size.set(b.r*1.25*fade,b.r*.85*fade,b.r*fade))
      pose.setPosition(b.x,b.y,b.z)
      this.stones.setMatrixAt(n,pose)
      this.stones.setColorAt(n++,tint.setHex(b.hex))
    }
    this.stones.count=n
    this.stones.instanceMatrix.needsUpdate=true
    if(this.stones.instanceColor)this.stones.instanceColor.needsUpdate=true
    // Dust and splash.
    const dust=this.dust.geometry, splash=this.splash.geometry
    const dp=dust.getAttribute('position') as T.BufferAttribute, dc=dust.getAttribute('color') as T.BufferAttribute
    const sp=splash.getAttribute('position') as T.BufferAttribute, sc=splash.getAttribute('color') as T.BufferAttribute
    let nd=0,ns=0
    for(let i=this.puffs.length-1;i>=0;i--) {
      const p=this.puffs[i]
      p.age+=dt
      if(p.age>=p.life){this.puffs.splice(i,1);continue}
    }
    for(const p of this.puffs) {
      const wet=p.alpha<0
      if(wet)p.vy-=gravity*dt
      else {p.vx*=1-dt*1.6;p.vz*=1-dt*1.6;p.vy*=1-dt*.8}
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
      const u=p.age/p.life
      const alpha=Math.abs(p.alpha)*Math.sin(Math.PI*Math.min(1,u*1.3+.05))
      if(wet&&ns<splashPool){sp.setXYZ(ns,p.x,p.y,p.z);sc.setXYZW(ns++,p.r,p.g,p.b,alpha)}
      else if(!wet&&nd<dustPool){dp.setXYZ(nd,p.x,p.y,p.z);dc.setXYZW(nd++,p.r,p.g,p.b,alpha)}
    }
    dust.setDrawRange(0,nd);splash.setDrawRange(0,ns)
    dp.needsUpdate=dc.needsUpdate=sp.needsUpdate=sc.needsUpdate=true
    this.dust.visible=nd>0
    this.splash.visible=ns>0
    // Confetti flutters down slower than it rose.
    n=0
    for(let i=this.papers.length-1;i>=0;i--) {
      const p=this.papers[i]
      p.age+=dt
      if(p.age>6){this.papers.splice(i,1);continue}
    }
    for(const p of this.papers) {
      p.vx*=1-dt*1.2;p.vz*=1-dt*1.2
      p.vy=Math.max(p.vy-gravity*.5*dt,-1.1)
      p.x+=p.vx*dt+Math.sin(p.age*3+p.a)*.4*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
      const floor=ground(p.x,p.z)+.02
      if(p.y<floor){p.y=floor;p.vx=p.vz=0}
      p.a+=p.spin*dt;p.b+=p.spin*.7*dt
      pose.makeRotationFromEuler(euler.set(p.a,p.b,0))
      pose.setPosition(p.x,p.y,p.z)
      this.confetti.setMatrixAt(n,pose)
      this.confetti.setColorAt(n++,tint.setHex(p.hex))
    }
    this.confetti.count=n
    this.confetti.instanceMatrix.needsUpdate=true
    if(this.confetti.instanceColor)this.confetti.instanceColor.needsUpdate=true
    // The rainbow fades in over two seconds.
    const m=this.rainbow.material as T.MeshBasicMaterial
    m.opacity+=(this.rainbowTarget*.55-m.opacity)*Math.min(1,dt*1.2)
    this.rainbow.visible=m.opacity>.01
  }
}

// One additive arc, red outside to violet inside, standing on the ground.
function rainbowArc() {
  const geo=new T.TorusGeometry(70,4.2,8,64,Math.PI)
  const pos=geo.getAttribute('position')
  const colours=new Float32Array(pos.count*3)
  const bands=[0xff3b30,0xff9500,0xffd60a,0x34c759,0x0a84ff,0x5e5ce6,0xbf5af2]
  const c=new T.Color()
  for(let i=0;i<pos.count;i++) {
    const r=Math.hypot(pos.getX(i),pos.getY(i))
    const u=T.MathUtils.clamp((r-65.8)/8.4,0,.999)
    c.setHex(bands[Math.floor((1-u)*bands.length)])
    colours.set([c.r,c.g,c.b],i*3)
  }
  geo.setAttribute('color',new T.BufferAttribute(colours,3))
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0,
    blending:T.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false,side:T.DoubleSide}))
  mesh.name='624 · rainbow over Áin'
  mesh.renderOrder=3
  return mesh
}
export {stone as darkStone}
