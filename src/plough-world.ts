import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Lights, berry, cream, gold, ice, leaf, night, starShape, type Point } from './christmas-world-lights'
import { houses, lantern, treeLocation, type ChristmasSite } from './christmas-world-sites'
import { FarmKit, type Frame } from './farm-kit'
import { parcels } from './farm-parcels'
import { tapeInk, tapeYellow } from './arena-signal'
import { profile } from './pass-drifts'
import { blade } from './plough-blade'
import { ploughTracks } from './plough-tracks'
import { PloughSpray } from './plough-spray'
import { routeAt, type Drift, type PloughPlay, type PloughRoute } from './plough-play'
import { road624 } from './road-624'

// The world of Ljósin á Sæbóli: drifts across the last stretch of road
// 624, a lamp every 45 m that wakes as the blade passes, faceless snow
// skittles the children built, and Bettý at Sæból with her church lights.
// R8, "Gult brotnar": everything the blade breaks wears the game's yellow
// and black tape, and nothing else near the road comes close to that yellow.
type Site=ChristmasSite & {ground(x:number,z:number):number}
const turn=Math.PI*2
export const tapeColours={yellow:parseInt(tapeYellow.slice(1),16),ink:parseInt(tapeInk.slice(1),16)}
const snowWhite=0xf3f7ff
export { bladeSteel } from './plough-blade'
// Fresh drift snow, brighter than anything else on the road at night.
const driftSnow=[0xdfe8f6,0xf4f8ff,0xffffff,0xedf2fb,0xe2eaf6] as const

// Stripes of tape as two meshes, yellow with its lit floor and ink, built
// from quads that `quad` pushes in local coordinates.
function tapeMeshes(build:(quad:(yellow:boolean,a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3)=>void)=>void) {
  const parts={yellow:[] as number[],ink:[] as number[]}
  build((yellow,a,b,c,d)=>{parts[yellow?'yellow':'ink'].push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,a.x,a.y,a.z,c.x,c.y,c.z,d.x,d.y,d.z)})
  const group=new T.Group()
  group.name='Ljósin · tape'
  for(const [key,xyz] of Object.entries(parts)) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    fastNormals(geometry)
    const yellow=key==='yellow'
    // The reserved yellow keeps a lit floor so night cannot turn it orange.
    const colour=new T.Color(yellow?tapeColours.yellow:tapeColours.ink)
    const material=new T.MeshLambertMaterial({color:colour,side:T.DoubleSide,
      emissive:yellow?colour.clone().multiplyScalar(.35):0x000000})
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Ljósin · tape '+key
    group.add(mesh)
  }
  return group
}
// The tape's stripe pattern: three parts yellow to one part ink.
const stripe=(t:number,period:number)=>((t/period)%1+1)%1<.75

const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}

// Past the timed course's end the shared driving surface is the terrain
// under road 624, about a hand below the road the player sees. On the road
// part of the run, whatever this mission lays on the carriageway stands on
// the road's own surface: `roadTop` is that height s metres along the run
// (minus infinity off the road part), `across` metres from its centre.
const roadFrame=road624.at(0)
const roadHalf=road624.width/2+.2
export function roadTop(route:PloughRoute,s:number,across=0) {
  if(s<0 || s>route.road || Math.abs(across)>roadHalf)return -Infinity
  return road624.at(route.from+s,roadFrame).position.y
}
const groundAt=(site:Site,route:PloughRoute,s:number,across:number,x:number,z:number)=>
  Math.max(site.ground(x,z),roadTop(route,s,across))

// One slice of a drift in its own frame, so a bite can sink it in place.
// The along-road rise follows the pass-drifts bank profile, the ends taper
// into the verge banks and a cut face shows where the blade will bite.
// A big drift stands above the tractor's bonnet, a small one to the top of
// the blade.
export const driftHeight={big:2.35,small:1.12} as const
function sliceGeometry(site:Site,play:PloughPlay,drift:Drift,k:number,centre:T.Vector3) {
  const big=drift.size==='big'
  const count=drift.slices.length
  const length=big?5.6:2.6, height=driftHeight[drift.size], half=big?5.6:5
  const from=drift.s-length/2+length*k/count, to=drift.s-length/2+length*(k+1)/count
  const across=14,rows=7
  const xyz:number[]=[],rgb:number[]=[],index:number[]=[]
  const color=new T.Color()
  const rise=(v:number)=>{
    for(let i=1;i<profile.length;i++) {
      const a=profile[i-1],b=profile[i]
      if(v<=b[0]){const t=(v-a[0])/(b[0]-a[0]),h=a[1]+(b[1]-a[1])*t;return {h,c:driftSnow[Math.min(4,Math.max(0,Math.round(h*2+(v>.4?2:0))))]}}
    }
    return {h:profile.at(-1)![1],c:driftSnow[0]}
  }
  const vertex=(s:number,u:number,lift:number,hex:number)=>{
    const {x,z,yaw}=routeAt(play.route,s)
    const wx=x+Math.cos(yaw)*u*half,wz=z+Math.sin(yaw)*u*half
    const y=groundAt(site,play.route,s,u*half,wx,wz)
    xyz.push(wx-centre.x,y+lift-centre.y,wz-centre.z)
    color.setHex(hex)
    rgb.push(color.r,color.g,color.b)
    return xyz.length/3-1
  }
  const top:number[][]=[]
  for(let r=0;r<=rows;r++) {
    const s=from+(to-from)*r/rows
    const v=(s-(drift.s-length/2))/length
    const {h,c}=rise(Math.min(1,Math.max(0,v)))
    const row:number[]=[]
    for(let a=0;a<=across;a++) {
      const u=a/across*2-1
      const taper=1-Math.abs(u)**5
      const bump=.07*(hash(drift.index*31+r*7+a)-.5)
      row.push(vertex(s,u,Math.max(.02,(Math.max(0,h)*height+bump)*taper),c))
    }
    top.push(row)
  }
  for(let r=0;r<rows;r++)for(let a=0;a<across;a++) {
    // Wound counter-clockwise seen from above, so the snow faces the sky.
    const p=top[r][a],q=top[r][a+1],m=top[r+1][a],n=top[r+1][a+1]
    index.push(p,q,m,q,n,m)
  }
  // Upright cut faces at both ends of the slice. The blade shows the packed
  // blue layers inside, as the plough does on the pass.
  for(const [r,s] of [[0,from],[rows,to]] as const) {
    const base:number[]=[]
    for(let a=0;a<=across;a++)base.push(vertex(s,a/across*2-1,-.04,0xbccde6))
    for(let a=0;a<across;a++) {
      const p=top[r][a],q=top[r][a+1],m=base[a],n=base[a+1]
      if(r===0)index.push(p,m,q,m,n,q)
      else index.push(p,q,m,m,q,n)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  fastNormals(geometry)
  if(k>0)return {geometry}
  // Lay the tape on the actual triangles. The sampled lip and its wind bumps
  // can be several centimetres above the smooth profile between rows.
  const level=.2135*count*rows, row=Math.floor(level), mid=level-row
  const lift=new T.Vector3(-.022*Math.sin(drift.yaw),.018,.022*Math.cos(drift.yaw))
  const point=(m:number,v:number)=>{
    const col=(1+m/half)*across/2, i=Math.floor(col), u=col-i
    const p=top[row][i],q=top[row][i+1],a=top[row+1][i],b=top[row+1][i+1]
    const mix=(k:number)=>u+v<=1
      ?xyz[3*p+k]*(1-u-v)+xyz[3*q+k]*u+xyz[3*a+k]*v
      :xyz[3*b+k]*(u+v-1)+xyz[3*q+k]*(1-v)+xyz[3*a+k]*(1-u)
    return new T.Vector3(mix(0),mix(1),mix(2)).add(lift)
  }
  // Keep a similar physical tape width on the steep and shallow drifts.
  const edge=Math.min(mid,1-mid,.078/point(0,0).distanceTo(point(0,1)))
  const band=tapeMeshes(quad=>{
    const width=half*.82,step=.15
    for(let i=0;i<Math.ceil(2*width/step);i++) {
      const m=i*step-width,n=Math.min(width,m+step)
      quad(i%4!==3,point(m,mid-edge),point(n,mid-edge),point(n,mid+edge),point(m,mid+edge))
    }
  })
  band.name='Ljósin · drift tape band'
  return {geometry,band}
}

// Tape strung across the road between two stakes in front of a drift. The
// blade snaps it on the way in.
function roadTape(site:Site,drift:Drift,x:number,z:number,yaw:number) {
  const reach=drift.size==='big'?6.4:5.8
  const group=new T.Group()
  group.name='Ljósin · road tape'
  const cx=Math.cos(yaw),cz=Math.sin(yaw)
  const end=(side:number)=>{const px=x+cx*side*reach,pz=z+cz*side*reach;return new T.Vector3(px,site.ground(px,pz),pz)}
  const a=end(-1),b=end(1)
  const stake=new T.MeshLambertMaterial({color:0x2b2c31})
  for(const p of [a,b]) {
    const post=new T.Mesh(new T.BoxGeometry(.08,1.35,.08),stake)
    post.position.set(p.x,p.y+.67,p.z)
    group.add(post)
  }
  const tape=tapeMeshes(quad=>{
    const parts=Math.round(reach*2/.15),top=new T.Vector3(),low=new T.Vector3()
    for(let i=0;i<parts;i++) {
      const p=(t:number,dy:number)=>{
        const sag=.14*4*t*(1-t)
        return new T.Vector3(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t+1.18-sag+dy,a.z+(b.z-a.z)*t)
      }
      const t0=i/parts,t1=(i+1)/parts
      top.copy(p(t0,.06));low.copy(p(t0,-.06))
      quad(stripe(i*.15,.6),low.clone(),p(t1,-.06),p(t1,.06),top.clone())
    }
  })
  group.add(tape)
  return {group,tape}
}

// Children's snow skittles: one turned pin of packed snow with a long
// neck, no face, no buttons, no arms, no carrot, and a band of tape round
// its belly because the blade knocks it flat.
const skittleScale=1.45
const skittleOutline=[[0,0],[.2,0],[.27,.1],[.3,.25],[.27,.4],[.18,.54],[.11,.64],[.1,.72],[.13,.81],[.14,.88],[.11,.95],[.05,.99],[0,1]]
export function snowSkittle() {
  const outline=skittleOutline.map(([r,y])=>new T.Vector2(r*skittleScale,y*skittleScale))
  const shape=new T.LatheGeometry(outline,16)
  const mesh=new T.Mesh(shape,new T.MeshLambertMaterial({color:snowWhite}))
  mesh.name='Ljósin · snow skittle'
  // The belly band hugs the widest part of the pin, just proud of it.
  const y0=.2*skittleScale,y1=.33*skittleScale,r=.305*skittleScale,parts=32
  const band=tapeMeshes(quad=>{
    for(let i=0;i<parts;i++) {
      const a=i/parts*turn,b=(i+1)/parts*turn
      const p=(t:number,y:number)=>new T.Vector3(Math.sin(t)*r,y,Math.cos(t)*r)
      quad(i%4!==3,p(a,y0),p(b,y0),p(b,y1),p(a,y1))
    }
  })
  band.name='Ljósin · skittle tape band'
  mesh.add(band)
  return mesh
}

// A lamp post with a lantern on an arm over the road and a red bow.
function lampPost(p:Frame,lights:Lights,side:number,delay:number) {
  const h=3.3,reach=-side*.78
  p.box(0x173a33,0,h*.5,0,.13,h,.13)
  p.box(0x0f2a25,0,.16,0,.3,.32,.3)
  p.beam(0x173a33,[0,h-.12,0],[reach,h+.1,0],.08)
  p.beam(0x173a33,[0,h-.62,0],[reach*.55,h+.02,0],.05)
  const head=p.at(reach,h-.45,0)
  head.box(night,0,.42,0,.5,.07,.5)
  head.box(0xfff1c4,0,.14,0,.3,.42,.3)
  head.box(night,0,-.1,0,.38,.06,.38)
  lights.bulb(head.point(0,.14,0),cream,1.25,delay)
  lights.bulb(head.point(0,.14,0),gold,.55,delay)
  // A bow of berry ribbon under the arm.
  p.box(0xc4162f,side*.02,h-.84,0,.36,.16,.16,.5)
  p.box(0xc4162f,side*.02,h-.84,0,.36,.16,.16,-.5)
  p.box(0xe11a39,0,h-.84,0,.12,.14,.18)
}

// Warm pools under each lamp in one draw, each fading in with its lamp.
// A normal blend in the lantern's warm orange, as the farm lanterns' pools:
// an additive glow vanishes on white snow. On the road part a pool lies
// just above the fresh snow, so it shows on the snow ahead of the blade and
// on the lane behind it; on the farm track it lies on the lane.
function lampPools(site:Site,play:PloughPlay,power:T.Uniform<number>,order:(i:number)=>number) {
  const xyz:number[]=[],rim:number[]=[],level:number[]=[],index:number[]=[]
  const n=16,radius=7
  for(const lamp of play.lamps) {
    const {x:rx,z:rz,yaw}=routeAt(play.route,lamp.s)
    // Centred at the road's edge under the lantern's arm, so the pool
    // spills across the snow on the road.
    const cx=lamp.x-Math.cos(yaw)*lamp.side*2,cz=lamp.z-Math.sin(yaw)*lamp.side*2
    const onRoad=lamp.s<=play.route.road
    const start=xyz.length/3
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++) {
      const u=i/n*2-1,v=j/n*2-1
      const x=cx+u*radius,z=cz+v*radius
      const across=(x-rx)*Math.cos(yaw)+(z-rz)*Math.sin(yaw)
      const along=(x-rx)*Math.sin(yaw)-(z-rz)*Math.cos(yaw)
      const lift=onRoad?liftAt(snowProfile,across):liftAt(laneProfile,across)
      xyz.push(x,groundAt(site,play.route,lamp.s+along,across,x,z)+lift+.13,z)
      rim.push(u,v)
      level.push(order(lamp.index))
    }
    for(let i=0;i<n;i++)for(let j=0;j<n;j++) {
      const a=start+i*(n+1)+j,b=a+n+1
      index.push(a,a+1,b,a+1,b+1,b)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('rim',new T.Float32BufferAttribute(rim,2))
  geometry.setAttribute('order',new T.Float32BufferAttribute(level,1))
  geometry.setIndex(index)
  const material=new T.ShaderMaterial({
    uniforms:{power},
    vertexShader:`
      attribute vec2 rim;
      attribute float order;
      uniform float power;
      varying vec2 spot;
      varying float level;
      void main(){
        spot=rim;
        level=smoothstep(order,order+.18,power);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 spot;
      varying float level;
      void main(){
        // A bright core and a long soft skirt: seen low along the road
        // from the cab, a pool is a wide warm ellipse on the snow.
        float r=length(spot);
        float fall=max(0.,1.-r);
        float glow=(.55*smoothstep(0.,.55,fall)+.45*pow(fall,1.3))*level;
        gl_FragColor=vec4(1.,.6,.2,glow*.9);
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Ljósin · lamp pools'
  mesh.frustumCulled=false
  mesh.renderOrder=2
  return mesh
}

// A round soft dot for the powder, made in memory without a canvas.
function dot() {
  const size=32,data=new Uint8Array(size*size*4)
  for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
    const r=Math.hypot(x+.5-size/2,y+.5-size/2)/(size/2)
    const a=Math.max(0,1-r)**1.6
    const k=(y*size+x)*4
    data[k]=data[k+1]=data[k+2]=255
    data[k+3]=Math.round(a*255)
  }
  const texture=new T.DataTexture(data,size,size)
  texture.needsUpdate=true
  return texture
}

// Pooled snow: chunks that tumble and settle, powder that hangs in the
// lamplight, and gold stars for a drift burst in one go.
const chunkCount=360,dustCount=900
class Snow {
  readonly chunks:T.InstancedMesh
  readonly powder:T.Points
  readonly stars:T.InstancedMesh
  private readonly c={p:new Float32Array(chunkCount*3),v:new Float32Array(chunkCount*3),life:new Float32Array(chunkCount),size:new Float32Array(chunkCount),spin:new Float32Array(chunkCount)}
  private readonly d={v:new Float32Array(dustCount*3),life:new Float32Array(dustCount),span:new Float32Array(dustCount),weight:new Float32Array(dustCount)}
  private readonly s={p:new Float32Array(36*3),v:new Float32Array(36*3),life:new Float32Array(36)}
  private readonly dust:T.BufferAttribute
  private readonly alpha:T.BufferAttribute
  private readonly grain:T.BufferAttribute
  private nextChunk=0
  private nextDust=0
  private nextStar=0
  private seed=1
  private readonly pose=new T.Matrix4()
  private readonly turnQ=new T.Quaternion()
  private readonly euler=new T.Euler()
  private readonly scale=new T.Vector3()
  private readonly at=new T.Vector3()
  constructor(private readonly ground:(x:number,z:number)=>number) {
    // Small soft lumps: the powder does most of the work.
    const chunk=new T.IcosahedronGeometry(.12,1)
    // A broken slab has broad faces and a short axis. A sphere doesn't
    // change its silhouette as it tumbles.
    const stone=chunk.getAttribute('position')
    for(let i=0;i<stone.count;i++) {
      const x=stone.getX(i),y=stone.getY(i),z=stone.getZ(i)
      const rind=1+.12*Math.sin(45*x+21*y+17*z)
      stone.setXYZ(i,x*rind*1.15,y*rind*.66,z*rind)
    }
    fastNormals(chunk)
    this.chunks=new T.InstancedMesh(chunk,new T.MeshLambertMaterial({color:0xffffff,emissive:0x1a2230}),chunkCount)
    this.chunks.name='Ljósin · snow chunks'
    this.chunks.frustumCulled=false
    const tint=new T.Color()
    for(let i=0;i<chunkCount;i++) {
      this.chunks.setMatrixAt(i,this.pose.makeScale(0,0,0))
      this.chunks.setColorAt(i,tint.setHex([0xffffff,0xf7faff,0xedf3fc][i%3]))
    }
    const geometry=new T.BufferGeometry()
    this.dust=new T.BufferAttribute(new Float32Array(dustCount*3),3)
    this.alpha=new T.BufferAttribute(new Float32Array(dustCount),1)
    this.grain=new T.BufferAttribute(new Float32Array(dustCount),1)
    for(let i=0;i<dustCount;i++)this.grain.setX(i,.5+hash(i)*1.1)
    geometry.setAttribute('position',this.dust)
    geometry.setAttribute('alpha',this.alpha)
    geometry.setAttribute('grain',this.grain)
    this.powder=new T.Points(geometry,new T.ShaderMaterial({
      uniforms:{map:{value:dot()}},
      vertexShader:`
        attribute float alpha,grain;
        varying float level;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          level=alpha;
          gl_Position=projectionMatrix*p;
          gl_PointSize=alpha>0.?clamp(grain*260./max(1.,-p.z),1.,64.):0.;
        }`,
      fragmentShader:`
        uniform sampler2D map;
        varying float level;
        void main(){
          float a=texture2D(map,gl_PointCoord).a*level;
          vec3 ice=mix(vec3(.75,.87,.98),vec3(.31,.47,.68),gl_PointCoord.y);
          gl_FragColor=vec4(ice,a*.78);
          #include <colorspace_fragment>
        }`,
      transparent:true,depthWrite:false,toneMapped:false,
    }))
    this.powder.name='Ljósin · powder'
    this.powder.frustumCulled=false
    this.powder.renderOrder=4
    this.stars=new T.InstancedMesh(starShape(),new T.MeshBasicMaterial({color:gold,vertexColors:true,side:T.DoubleSide,toneMapped:false}),36)
    this.stars.name='Ljósin · gold stars'
    this.stars.frustumCulled=false
    for(let i=0;i<36;i++)this.stars.setMatrixAt(i,this.pose.makeScale(0,0,0))
  }
  private random(){this.seed=(this.seed*16807)%2147483647;return this.seed/2147483647}

  // A heave of snow from the blade at (x, y, z), thrown along the road.
  burst(x:number,y:number,z:number,fx:number,fz:number,amount:number,gold:boolean) {
    const rx=-fz,rz=fx,R=()=>this.random()
    const lumps=Math.round(22+amount*64),puffs=Math.round(50+amount*190)
    for(let n=0;n<lumps;n++) {
      const i=this.nextChunk=(this.nextChunk+1)%chunkCount,k=i*3
      const side=(R()*2-1),lift=2.6+R()*4.6*(.5+amount),push=2+R()*5*(.4+amount)
      this.c.p[k]=x+rx*side*2.2;this.c.p[k+1]=y+.3+R()*.9;this.c.p[k+2]=z+rz*side*2.2
      this.c.v[k]=fx*push+rx*side*(2+R()*3.2);this.c.v[k+1]=lift;this.c.v[k+2]=fz*push+rz*side*(2+R()*3.2)
      this.c.life[i]=1.6+R()*1.1
      this.c.size[i]=.4+R()*.9*(.6+amount*.5)
      this.c.spin[i]=R()*turn
    }
    for(let n=0;n<puffs;n++) {
      const i=this.nextDust=(this.nextDust+1)%dustCount,k=i*3
      const side=R()*2-1,lift=.8+R()*3.4*(.4+amount)
      this.dust.setXYZ(i,x+rx*side*2.6+fx*R(),y+.2+R()*1.3,z+rz*side*2.6+fz*R())
      this.d.v[k]=fx*(1+R()*3)+rx*side*(1.4+R()*2.2);this.d.v[k+1]=lift;this.d.v[k+2]=fz*(1+R()*3)+rz*side*(1.4+R()*2.2)
      this.d.span[i]=this.d.life[i]=1.4+R()*1.6
      this.d.weight[i]=1
    }
    if(gold)for(let n=0;n<18;n++) {
      const i=this.nextStar=(this.nextStar+1)%36,k=i*3,a=n/18*turn
      this.s.p[k]=x;this.s.p[k+1]=y+1.2;this.s.p[k+2]=z
      this.s.v[k]=Math.cos(a)*(2+R()*2.5)+fx*2;this.s.v[k+1]=5+R()*3.5;this.s.v[k+2]=Math.sin(a)*(2+R()*2.5)+fz*2
      this.s.life[i]=1.8+R()*.7
    }
  }
  // Loose spray off the blade's ends while it rolls through snow.
  spray(x:number,y:number,z:number,fx:number,fz:number,side:number,speed:number) {
    const i=this.nextDust=(this.nextDust+1)%dustCount,k=i*3,R=()=>this.random()
    // The lip turns the flow outwards. Fine powder rises in the shear
    // above the heavier stream which slides along the road.
    const force=Math.min(1,speed/10),roll=R(),out=side*(.7+force*(1.5+R()*2.8))
    const carry=speed*(.34+R()*.45)
    this.dust.setXYZ(i,x,y+.23*roll,z)
    this.d.v[k]=-fz*out+fx*carry
    this.d.v[k+1]=.45+force*(.62+2.4*roll)
    this.d.v[k+2]=fx*out+fz*carry
    this.d.span[i]=this.d.life[i]=.46+roll*.46+R()*.22
    this.d.weight[i]=(.28+.37*force)*(1-.3*roll)
  }
  update(dt:number) {
    const {c,d,s,pose,scale,at}=this
    let moved=false
    for(let i=0;i<chunkCount;i++) {
      if(c.life[i]<=0)continue
      moved=true
      const k=i*3
      c.life[i]-=dt
      if(c.v[k+1]!==0 || c.v[k]!==0 || c.v[k+2]!==0) {
        c.p[k]+=c.v[k]*dt;c.p[k+1]+=(c.v[k+1]-4.9*dt)*dt;c.p[k+2]+=c.v[k+2]*dt
        c.v[k+1]-=9.8*dt
        const floor=this.ground(c.p[k],c.p[k+2])+.08*c.size[i]
        if(c.p[k+1]<floor){
          c.p[k+1]=floor
          if(c.v[k+1]>-2.4)c.v[k]=c.v[k+1]=c.v[k+2]=0
          else {c.v[k]*=.55;c.v[k+2]*=.55;c.v[k+1]*=-.18}
        } else c.spin[i]+=dt*5
      }
      const size=c.size[i]*Math.min(1,c.life[i]/.5)*(c.life[i]>0?1:0)
      this.turnQ.setFromEuler(this.euler.set(c.spin[i],c.spin[i]*.7,0))
      pose.compose(at.set(c.p[k],c.p[k+1],c.p[k+2]),this.turnQ,scale.setScalar(Math.max(0,size)))
      this.chunks.setMatrixAt(i,pose)
    }
    if(moved)this.chunks.instanceMatrix.needsUpdate=true
    let dusty=false
    // Integrate linear drag exactly so the hanging mist travels the same
    // distance at 30 Hz as it does above the simulation rate.
    const wind=Math.exp(-dt*1.6),rise=Math.exp(-dt*1.2)
    const drift=(1-wind)/1.6,lift=(1-rise)/1.2,fall=1.1/1.2
    for(let i=0;i<dustCount;i++) {
      if(d.life[i]<=0){if(this.alpha.getX(i)!==0){this.alpha.setX(i,0);dusty=true};continue}
      dusty=true
      const k=i*3
      d.life[i]-=dt
      this.dust.setXYZ(i,this.dust.getX(i)+d.v[k]*drift,this.dust.getY(i)+(d.v[k+1]+fall)*lift-fall*dt,this.dust.getZ(i)+d.v[k+2]*drift)
      d.v[k]*=wind;d.v[k+2]*=wind;d.v[k+1]=(d.v[k+1]+fall)*rise-fall
      const t=d.life[i]/d.span[i]
      this.alpha.setX(i,d.weight[i]*Math.max(0,Math.min(1,t*1.6))*Math.min(1,(1-t)*8+.2))
    }
    if(dusty){this.dust.needsUpdate=true;this.alpha.needsUpdate=true}
    let shining=false
    for(let i=0;i<36;i++) {
      if(s.life[i]<=0)continue
      shining=true
      const k=i*3
      s.life[i]-=dt
      s.v[k+1]-=4.2*dt
      s.p[k]+=s.v[k]*dt;s.p[k+1]+=s.v[k+1]*dt;s.p[k+2]+=s.v[k+2]*dt
      const size=Math.max(0,.34*Math.min(1,s.life[i]/.6))
      this.turnQ.setFromEuler(this.euler.set(0,s.life[i]*6+i,Math.sin(s.life[i]*9)*.4))
      pose.compose(at.set(s.p[k],s.p[k+1],s.p[k+2]),this.turnQ,scale.setScalar(size))
      this.stars.setMatrixAt(i,pose)
    }
    if(shining)this.stars.instanceMatrix.needsUpdate=true
  }
}

function churchFrame(kit:FarmKit,site:Site) {
  const [,lat,lon,bearing,w,d]=parcels.find(([id])=>id==='church')!
  const x=(lon-site.track.lon)*45400,z=(site.track.lat-lat)*111500
  const p=kit.world.at(x,0,z,(180-bearing)*Math.PI/180)
  const g=p.ground(0,0)
  let high=g.origin.y
  for(let i=0;i<=3;i++)for(let j=0;j<=4;j++)high=Math.max(high,p.ground(w*(i/3-.5),d*(j/4-.5)).origin.y)
  g.origin.y=Math.max(g.origin.y,high-.39)
  return g
}

// Strings along both eaves and up both gables of Sæból church, switched
// on in installation order so the light runs round the roof.
function churchLights(site:Site,root:T.Group) {
  const kit=new FarmKit(site.ground,site.light),lights=new Lights()
  const p=churchFrame(kit,site)
  const palette=[cream,gold,berry,cream,leaf,gold,ice]
  const runs:[Point,Point][]=[
    [[-3.42,3.22,4.95],[0,6.62,4.95]],[[0,6.62,4.95],[3.42,3.22,4.95]],
    [[3.42,3.22,4.9],[3.42,3.22,-4.9]],
    [[3.42,3.22,-4.95],[0,6.62,-4.95]],[[0,6.62,-4.95],[-3.42,3.22,-4.95]],
    [[-3.42,3.22,-4.9],[-3.42,3.22,4.9]],
  ]
  runs.forEach(([a,b],i)=>lights.strand(p,a,b,palette,i===2||i===5?.16:0,.42,.6,i*.13,.13))
  lights.bulb(p.point(0,8.05,5.02),gold,1.6,.82)
  lantern(p.ground(-1.6,7.2),lights,cream,1.36)
  lantern(p.ground(1.6,7.2),lights,cream,1.36)
  const group=kit.finish()
  group.name='Ljósin · church'
  const mesh=lights.mesh()
  group.add(mesh)
  root.add(group)
  return {lights,mesh,at:p.origin.clone()}
}

// Bettý in her winter coat and red scarf. She comes out when the
// tractor stops in her yard and waves to the family.
function betty() {
  const group=new T.Group()
  group.name='Ljósin · Bettý'
  const lambert=(color:number)=>new T.MeshLambertMaterial({color})
  const part=(geometry:T.BufferGeometry,color:number,x:number,y:number,z:number)=>{
    const mesh=new T.Mesh(geometry,lambert(color))
    mesh.position.set(x,y,z)
    group.add(mesh)
    return mesh
  }
  part(new T.CylinderGeometry(.24,.36,1.05,10),0x28687a,0,.62,0)
  part(new T.CylinderGeometry(.11,.11,.3,8),0x1d2a33,-.1,.15,0)
  part(new T.CylinderGeometry(.11,.11,.3,8),0x1d2a33,.1,.15,0)
  part(new T.TorusGeometry(.17,.07,6,12),0xde4145,0,1.18,0).rotation.x=Math.PI/2
  part(new T.SphereGeometry(.19,12,10),0xf2c9a7,0,1.38,0)
  part(new T.SphereGeometry(.2,12,8,0,turn,0,Math.PI*.55),0xc9ccd2,0,1.41,.01)
  part(new T.SphereGeometry(.09,8,6),0xc9ccd2,0,1.5,.17)
  part(new T.CylinderGeometry(.07,.07,.5,6),0x28687a,-.33,.85,0).rotation.z=-.25
  const arm=new T.Group()
  arm.position.set(.3,1.08,0)
  const sleeve=new T.Mesh(new T.CylinderGeometry(.07,.07,.5,6),lambert(0x28687a))
  sleeve.position.y=.22
  const mitten=new T.Mesh(new T.SphereGeometry(.08,6,5),lambert(0xde4145))
  mitten.position.y=.5
  arm.add(sleeve,mitten)
  group.add(arm)
  group.visible=false
  return {group,arm}
}

// A windrow: a low bank of thrown snow, long along the road, rounded across
// and tapered at both ends. Raised from flat as its drift goes.
function windrow(length:number) {
  const along=12,across=8,xyz:number[]=[],rgb:number[]=[],index:number[]=[]
  const color=new T.Color()
  for(let i=0;i<=along;i++)for(let j=0;j<=across;j++) {
    const a=i/along*2-1,b=j/across*2-1
    const end=Math.max(0,1-Math.abs(a)**3)**.6
    const h=.62*Math.max(0,1-b*b)**.8*end*(1+.08*(hash(i*13+j)-.5))
    xyz.push(b*.95*(.6+.4*end),h,a*length/2)
    color.setHex(h>.45?0xffffff:h>.2?0xf1f5fc:0xdde6f3)
    rgb.push(color.r,color.g,color.b)
  }
  for(let i=0;i<along;i++)for(let j=0;j<across;j++) {
    const p=i*(across+1)+j,q=p+across+1
    index.push(p,q,p+1,p+1,q,q+1)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  fastNormals(geometry)
  return geometry
}

// The ploughed lane: a dark packed surface with a low continuous bank at
// each side, the whole run from the first metre to Sæból's yard. On road
// 624 it lies where the blade has cleared the fresh snow; past the road's
// end it is a creative interpretation of Sæból's farm track, cut through
// the deep snow. Built once; the draw range reveals it metre by metre just
// behind the blade.
type Profile=readonly (readonly [across:number,lift:number,hex:number])[]
const laneProfile:Profile=[
  [-4.3,0,0xdde6f3],[-3.6,.42,0xf3f7fd],[-3.1,.36,0xe3ebf7],[-2.7,.06,0x9fb2ce],
  [-2.2,.05,0x8495ac],[0,.05,0x687b95],[2.2,.05,0x8495ac],
  [2.7,.06,0x9fb2ce],[3.1,.36,0xe3ebf7],[3.6,.42,0xf3f7fd],[4.3,0,0xdde6f3],
]
// Ruled for this mission only: fresh snow lies on the stretch of road 624
// the plough drives, the full width of the road and feathered onto the
// verges. The blade takes it away and the lane shows behind it. Races,
// free roam and every other mission keep the bare gravel road. One mesh;
// the draw range drops the rows behind the blade.
// A shade cooler than the drifts, which stay the brightest thing on the road.
const snowProfile:Profile=[
  [-4.3,0,0xd3ddec],[-3.8,.08,0xdfe7f3],[-3.1,.13,0xe7eef8],[-1.6,.15,0xeef3fb],
  [0,.16,0xeaf0f9],[1.6,.15,0xeef3fb],[3.1,.13,0xe7eef8],[3.8,.08,0xdfe7f3],[4.3,0,0xd3ddec],
]
// A profile's height at a distance across the route, for anything that
// must lie on top of it.
function liftAt(profile:Profile,across:number) {
  if(across<=profile[0][0] || across>=profile[profile.length-1][0])return 0
  for(let i=1;i<profile.length;i++) {
    const [u0,h0]=profile[i-1],[u1,h1]=profile[i]
    if(across<=u1)return h0+(h1-h0)*(across-u0)/(u1-u0)
  }
  return 0
}
// Both strips share these columns, so the cut edge behind the blade joins
// each of them vertex to vertex.
const columns=[-4.3,-3.8,-3.6,-3.1,-2.7,-2.2,-1.6,-1.3,0,1.3,1.6,2.2,2.7,3.1,3.6,3.8,4.3] as const
// A strip that follows the route a row per metre from `from` to `to`,
// shaped across by `profile`. `grow` ramps the lift in over the first
// metres; `grain` scuffs the surface so fresh snow is not a sheet.
function ribbon(site:Site,play:PloughPlay,profile:Profile,from:number,to:number,grow=0,grain=0) {
  const {route}=play
  const xyz:number[]=[],rgb:number[]=[],index:number[]=[],ground:number[]=[]
  const color=new T.Color(),n=columns.length
  const tones=profile.map(([,,hex])=>new T.Color(hex))
  // Each column lies on one span of the profile, `t` of the way along it.
  const spans=columns.map(u=>{
    const b=Math.max(1,profile.findIndex(([v])=>u<=v))
    return {b,t:(u-profile[b-1][0])/(profile[b][0]-profile[b-1][0])}
  })
  for(let s=from;s<=to;s++) {
    const {x,z,yaw}=routeAt(route,s)
    const rise=grow?Math.min(1,(s-from)/grow):1
    const lifts=profile.map(([,lift],j)=>lift+(lift>0?grain*(hash(s*17+j*3)-.5)*(lift>.2?6:1):0))
    for(let j=0;j<n;j++) {
      const u=columns[j],{b,t}=spans[j]
      const wx=x+Math.cos(yaw)*u,wz=z+Math.sin(yaw)*u
      const y=groundAt(site,route,s,u,wx,wz)
      ground.push(y)
      xyz.push(wx,y+(lifts[b-1]+(lifts[b]-lifts[b-1])*t)*rise+.03,wz)
      color.lerpColors(tones[b-1],tones[b],t).multiplyScalar(1+(hash(s*11+j*17)-.5)*.16)
      rgb.push(color.r,color.g,color.b)
    }
  }
  for(let r=0;r<to-from;r++)for(let j=0;j<n-1;j++) {
    const p=r*n+j,q=p+n
    index.push(p,p+1,q,p+1,q+1,q)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  fastNormals(geometry)
  // Index entries per metre, and the metres the strip spans.
  return {geometry,ground,perMetre:(n-1)*6,from,to,total:index.length}
}
type Strip=ReturnType<typeof ribbon>
function farmLane(site:Site,play:PloughPlay) {
  const strip=ribbon(site,play,laneProfile,0,Math.floor(play.route.length),0,.018)
  strip.geometry.setDrawRange(0,0)
  const mesh=new T.Mesh(strip.geometry,new T.MeshLambertMaterial({vertexColors:true,emissive:0x101622,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Ljósin · farm lane'
  mesh.frustumCulled=false
  const stamp=ploughTracks(strip.geometry,mesh.material,columns)
  return {...strip,mesh,stamp}
}
function roadSnow(site:Site,play:PloughPlay) {
  const strip=ribbon(site,play,snowProfile,0,Math.floor(play.route.road),4,.035)
  // A faint cold floor, as the drifts have, keeps fresh snow bright at night.
  const mesh=new T.Mesh(strip.geometry,new T.MeshLambertMaterial({vertexColors:true,emissive:0x101622,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Ljósin · road snow'
  mesh.frustumCulled=false
  return {...strip,mesh}
}

// The working edge. The lane and the fresh snow are rows a metre apart, so
// where one took over from the other the lane's bank used to end as an open
// sheet beside the blade, with the bare ground showing in the gap. This patch
// is the snow between them: the fresh snow's edge runs back from the blade's
// ends, turns over in a low roll and climbs into the bank. It follows the
// blade itself, not the metre, and its first and last rows are the strips' own.
const edgeRows=[-2.4,-1.5,-.9,-.5,-.2,.05,.35,.8,1.5] as const
const edgeBehind=5.3,edgeAhead=1.5
const clamp01=(v:number)=>Math.min(1,Math.max(0,v))
const edgeShape=columns.map(u=>{
  const off=Math.abs(u)
  return {
    // How far the fresh snow's edge trails the blade.
    lag:Math.max(0,off-1.3)*.9,
    // How far behind that edge the lane has its full shape.
    climb:.25+2.05*clamp01((off-1.6)/1.5),
    roll:.24*clamp01((off-1.1)/.6)*clamp01((4.3-off)/.9),
  }
})
function cutEdge(lane:ReturnType<typeof farmLane>,cover:Strip) {
  const n=columns.length,rows=edgeRows.length+2
  const xyz=new Float32Array(n*rows*3),rgb=new Float32Array(n*rows*3),glow=new Float32Array(n*rows),index:number[]=[]
  for(let r=0;r<rows-1;r++)for(let j=0;j<n-1;j++) {
    const p=r*n+j,q=p+n
    index.push(p,p+1,q,p+1,q+1,q)
  }
  const geometry=new T.BufferGeometry()
  const attribute=(name:string,array:Float32Array,size:number)=>{
    const a=new T.BufferAttribute(array,size)
    a.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,a)
    return a
  }
  const position=attribute('position',xyz,3),colour=attribute('color',rgb,3),lit=attribute('glow',glow,1)
  attribute('normal',new Float32Array(n*rows*3),3)
  geometry.setIndex(index)
  // The same tyre impressions span the moving seam and the stationary lane.
  const uv=attribute('uv',new Float32Array(n*rows*2),2)
  const track=lane.geometry.getAttribute('uv')
  const mesh=new T.Mesh(geometry,lane.mesh.material)
  mesh.name='Ljósin · cut edge'
  mesh.frustumCulled=false
  const strips={lane:lane.geometry,cover:cover.geometry}
  const laneAt=strips.lane.getAttribute('position').array,laneRgb=strips.lane.getAttribute('color').array
  const coverAt=strips.cover.getAttribute('position').array,coverRgb=strips.cover.getAttribute('color').array
  let last=NaN
  /** Moves the edge to the blade. Answers the last lane row and the first snow row to draw. */
  const move=(blade:number)=>{
    const back=Math.min(lane.to,Math.max(0,Math.floor(blade-edgeBehind)))
    const front=Math.min(lane.to,Math.floor(blade+edgeAhead)+1)
    if(blade===last)return {back,front}
    last=blade
    for(let r=0;r<rows;r++)for(let j=0;j<n;j++) {
      const {lag,climb,roll}=edgeShape[j],edge=blade-lag
      const s=r===0 ? back : r===rows-1 ? front : Math.min(front,Math.max(back,edge+edgeRows[r-1]))
      const d=s-edge,m=Math.min(lane.to-1,Math.floor(s)),t=s-m
      const a=(m*n+j)*3,b=a+n*3,at=(r*n+j)*3
      const mix=(array:ArrayLike<number>,k:number)=>array[a+k]+(array[b+k]-array[a+k])*t
      // Past the road's end there is no fresh strip: the snow there is the
      // ground itself, and the edge sinks into it.
      const freshY=(row:number)=>row<=cover.to ? coverAt[(row*n+j)*3+1] : lane.ground[row*n+j]-.06
      const freshRgb=(row:number,k:number)=>coverRgb[(Math.min(cover.to,row)*n+j)*3+k]
      const part=clamp01((d+climb)/climb),fresh=part*part*(3-2*part)
      const turned=d>-2.5 && d<1.5 ? Math.exp(-(((d+.15)/.42)**2)) : 0
      const laneY=mix(laneAt,1),snowY=freshY(m)+(freshY(m+1)-freshY(m))*t
      xyz[at]=mix(laneAt,0)
      xyz[at+1]=laneY+(snowY-laneY)*fresh+roll*turned
      xyz[at+2]=mix(laneAt,2)
      const white=roll ? turned*.55 : 0
      for(let k=0;k<3;k++) {
        const dark=mix(laneRgb,k),light=freshRgb(m,k)+(freshRgb(m+1,k)-freshRgb(m,k))*t
        const tone=dark+(light-dark)*fresh
        rgb[at+k]=tone+(.93-tone)*white
      }
      glow[r*n+j]=fresh
      const u=track.getX(m*n+j)
      uv.setXY(r*n+j,u+(track.getX((m+1)*n+j)-u)*t,s)
    }
    position.needsUpdate=colour.needsUpdate=lit.needsUpdate=uv.needsUpdate=true
    fastNormals(geometry)
    // The border rows keep the strips' own normals, so no line shows.
    const normal=geometry.getAttribute('normal') as T.BufferAttribute
    const borrow=(strip:T.BufferGeometry,row:number,to:number)=>{
      const from=strip.getAttribute('normal').array as Float32Array
      normal.array.set(from.subarray(row*n*3,(row+1)*n*3),to*n*3)
    }
    if(back>0)borrow(strips.lane,back,0)
    if(front<=cover.to)borrow(strips.cover,front,rows-1)
    normal.needsUpdate=true
    return {back,front}
  }
  return {mesh,move}
}

type Fall={mesh:T.Object3D,time:number,axis:T.Vector3,base:T.Quaternion}

export class PloughWorld {
  readonly root=new T.Group()
  readonly snow:Snow
  readonly bettyFigure
  private readonly slices:T.Mesh[][]
  private readonly sinking:{mesh:T.Mesh,time:number}[]=[]
  private readonly berms:T.Mesh[][]
  private readonly rising:{mesh:T.Mesh,time:number,size:number}[]=[]
  private readonly skittles:T.Mesh[]
  private readonly falls:Fall[]=[]
  private readonly lamps:Lights
  private readonly lampPower=new T.Uniform(0)
  private readonly church
  private readonly farms
  private readonly drifts:T.Group
  private readonly tapes:{tape:T.Object3D,s:number}[]=[]
  private readonly lane
  private readonly cover
  private readonly edge
  private readonly spray=new PloughSpray()
  private waveTime=0
  private time=0
  private churchPower=0
  private bettyTime=0
  private readonly spin=new T.Quaternion()
  private readonly home=new T.Vector3()
  private readonly door=new T.Vector3()

  constructor(private readonly site:Site,private readonly play:PloughPlay) {
    site.root.add(this.root)
    this.root.name='Ljósin á Sæbóli'
    const centre=new T.Vector3()
    this.drifts=new T.Group()
    this.drifts.name='Ljósin · drifts'
    // A faint cold floor keeps the drifts the brightest thing on the road.
    const cover=new T.MeshLambertMaterial({vertexColors:true,emissive:0x1c2533})
    this.slices=play.drifts.map(drift=>drift.slices.map((_,k)=>{
      const {x,z}=routeAt(play.route,drift.slices[k].s)
      centre.set(x,site.ground(x,z),z)
      const {geometry,band}=sliceGeometry(site,play,drift,k,centre)
      const mesh=new T.Mesh(geometry,cover)
      mesh.position.copy(centre)
      mesh.name='Ljósin · drift '+drift.index+' slice '+k
      if(band)mesh.add(band)
      this.drifts.add(mesh)
      return mesh
    }))
    this.root.add(this.drifts)
    // Tape across the road in front of every drift: this breaks.
    for(const drift of play.drifts) {
      const length=drift.size==='big'?5.6:2.6,s=drift.s-length/2-.5
      const {x,z,yaw}=routeAt(play.route,s)
      const {group,tape}=roadTape(site,drift,x,z,yaw)
      this.root.add(group)
      this.tapes.push({tape,s})
    }
    // Low windrows the blade leaves at both sides, raised as each drift goes.
    const banks={big:windrow(7.5),small:windrow(4.4)}
    const bankCover=new T.MeshLambertMaterial({vertexColors:true,emissive:0x141b26})
    this.berms=play.drifts.map(drift=>[-1,1].map(side=>{
      const off=side*(drift.size==='big'?6.6:5.9)
      const x=drift.x+Math.cos(drift.yaw)*off,z=drift.z+Math.sin(drift.yaw)*off
      const mesh=new T.Mesh(banks[drift.size],bankCover)
      mesh.position.set(x,site.ground(x,z)-.08,z)
      mesh.rotation.y=-drift.yaw
      mesh.scale.set(0,0,0)
      mesh.name='Ljósin · windrow'
      this.root.add(mesh)
      return mesh
    }))
    this.skittles=play.skittles.map(k=>{
      const mesh=snowSkittle()
      mesh.position.set(k.x,site.ground(k.x,k.z)-.04,k.z)
      this.root.add(mesh)
      return mesh
    })
    // Lamps: one draw for every bulb, each waking in road order.
    const kit=new FarmKit(site.ground,site.light)
    this.lamps=new Lights()
    for(const lamp of play.lamps) {
      const {yaw}=routeAt(play.route,lamp.s)
      lampPost(kit.world.ground(lamp.x,lamp.z,-yaw),this.lamps,lamp.side,lamp.index*.2)
    }
    const posts=kit.finish()
    posts.name='Ljósin · lamp posts'
    this.lamps.power.value=-1
    posts.add(this.lamps.mesh(),lampPools(site,play,this.lampPower,i=>i*.2))
    this.root.add(posts)
    this.lane=farmLane(site,play)
    this.cover=roadSnow(site,play)
    this.edge=cutEdge(this.lane,this.cover)
    this.root.add(this.lane.mesh,this.cover.mesh,this.edge.mesh)
    this.church=churchLights(site,this.root)
    this.church.lights.power.value=0
    this.church.mesh.visible=false
    this.farms=houses(site,this.root,3)
    this.snow=new Snow(site.ground)
    this.root.add(this.snow.chunks,this.snow.powder,this.snow.stars)
    this.bettyFigure=betty()
    this.root.add(this.bettyFigure.group)
    const end=routeAt(play.route,play.route.length)
    const house=parcels.find(([id])=>id==='saebol')!
    const hx=(house[2]-site.track.lon)*45400,hz=(site.track.lat-house[1])*111500
    const dx=end.x-hx,dz=end.z-hz,l=Math.hypot(dx,dz)||1
    this.door.set(hx+dx/l*11.5,0,hz+dz/l*11.5)
    this.home.set(end.x-dx/l*5.5,0,end.z-dz/l*5.5)
  }

  bladeFor(front:number){return blade(front)}

  // A drift slice sinks in a quarter second while its snow flies.
  burst(drift:Drift,gold:boolean,fx:number,fz:number) {
    const meshes=this.slices[drift.index]
    for(let k=0;k<meshes.length;k++)if(meshes[k].visible && !this.sinking.some(s=>s.mesh===meshes[k]))this.sinking.push({mesh:meshes[k],time:0})
    const amount=drift.size==='big'?(gold?1:.7):.45
    const {x,z}=routeAt(this.play.route,drift.s)
    this.snow.burst(x,this.site.ground(x,z),z,fx,fz,amount,gold)
    this.raise(drift.index)
  }
  bite(drift:Drift,slice:number,fx:number,fz:number) {
    const mesh=this.slices[drift.index][slice]
    this.sinking.push({mesh,time:0})
    const {x,z}=routeAt(this.play.route,drift.slices[slice].s)
    this.snow.burst(x,this.site.ground(x,z),z,fx,fz,.28,false)
  }
  private raise(index:number) {
    const big=this.play.drifts[index].size==='big'
    for(const mesh of this.berms[index])this.rising.push({mesh,time:0,size:big?1:.7})
  }
  // A drift nobody hit sinks quietly as the lights come on.
  sink(drift:Drift) {
    for(const mesh of this.slices[drift.index])if(mesh.visible)this.sinking.push({mesh,time:-.4*Math.random()})
    const {x,z}=routeAt(this.play.route,drift.s)
    this.snow.burst(x,this.site.ground(x,z),z,0,0,.2,false)
  }
  // A press in the yard before the finish: Bettý waves both arms' worth.
  wave(){this.waveTime=1.4}
  topple(index:number,fx:number,fz:number) {
    const mesh=this.skittles[index]
    this.falls.push({mesh,time:0,axis:new T.Vector3(-fz,0,fx).normalize(),base:mesh.quaternion.clone()})
  }

  update(dt:number,model:{x:number,z:number,yaw:number,speed:number}) {
    const {play}=this
    this.time+=dt
    for(let i=this.sinking.length-1;i>=0;i--) {
      const s=this.sinking[i]
      s.time+=dt
      const t=Math.min(1,s.time/.26)
      s.mesh.scale.set(1+.12*t,Math.max(.001,1-t*t),1+.12*t)
      if(t>=1){s.mesh.visible=false;this.sinking.splice(i,1)}
    }
    for(let i=this.rising.length-1;i>=0;i--) {
      const r=this.rising[i]
      r.time+=dt
      const t=Math.min(1,r.time/.45),pop=1+.18*Math.sin(Math.PI*t)
      r.mesh.scale.set(r.size*pop,r.size*t*pop,pop)
      if(t>=1)this.rising.splice(i,1)
    }
    for(let i=this.falls.length-1;i>=0;i--) {
      const f=this.falls[i]
      f.time+=dt
      const t=Math.min(1,(f.time/.55)**2)
      f.mesh.quaternion.copy(f.base).premultiply(this.spin.setFromAxisAngle(f.axis,t*Math.PI*.5))
      if(f.time>1.6)f.mesh.position.y-=dt*.35
      if(f.time>3.2){f.mesh.visible=false;this.falls.splice(i,1)}
    }
    // The blade snaps the tape in front of a drift as it reaches it.
    const blade=play.far+2.5
    for(const t of this.tapes)if(t.tape.visible && blade>=t.s)t.tape.visible=false
    // The lane opens behind the blade, the fresh snow on the road ends at
    // it, and the edge between them moves with it.
    // The rear spindle is 1.18 m aft of the tractor origin.
    this.lane.stamp(play.s-1.18,play.lateral)
    const {back,front}=this.edge.move(blade)
    const open=back*this.lane.perMetre
    if(this.lane.geometry.drawRange.count!==open)this.lane.geometry.setDrawRange(0,open)
    const left=Math.min(this.cover.to,front)*this.cover.perMetre
    if(this.cover.geometry.drawRange.start!==left)this.cover.geometry.setDrawRange(left,this.cover.total-left)
    // Lamp power ramps to just past the newest lit lamp's delay.
    const target=play.lit?(play.lit-1)*.2+.19:-1
    const power=this.lamps.power.value
    this.lamps.power.value=power<target?Math.min(target,Math.max(power,target-.2)+dt*.5):target
    this.lampPower.value=this.lamps.power.value
    this.lamps.time.value=this.time
    if(play.lightsOn) {
      this.church.mesh.visible=true
      this.churchPower=Math.min(1.2,this.churchPower+dt*.42)
      this.church.lights.power.value=this.churchPower
      this.church.lights.time.value=this.time
    }
    this.farms(dt,this.time,model.x,model.z,play.lightsOn?4:3)
    this.snow.update(dt)
    // Spray off the blade ends while the tractor rolls through snow.
    if(!play.parked && blade<play.route.road && play.s===play.far) {
      const fx=Math.sin(model.yaw),fz=-Math.cos(model.yaw)
      this.spray.advance(play.far,model.speed,behind=>{
        for(let side=-1;side<=1;side+=2) {
          const x=model.x+fx*(2.5-behind)-fz*side*1.33,z=model.z+fz*(2.5-behind)+fx*side*1.33
          const y=groundAt(this.site,play.route,blade-behind,play.lateral+side*1.33,x,z)
          this.snow.spray(x,y+.23,z,fx,fz,side,model.speed)
        }
      })
    }
    const b=this.bettyFigure
    if(play.bettyOut) {
      if(!b.group.visible){b.group.visible=true;this.bettyTime=0}
      this.bettyTime+=dt
      const t=Math.min(1,this.bettyTime/3.2),e=t*t*(3-2*t)
      const x=this.door.x+(this.home.x-this.door.x)*e,z=this.door.z+(this.home.z-this.door.z)*e
      b.group.position.set(x,this.site.ground(x,z),z)
      b.group.rotation.y=Math.atan2(this.home.x-this.door.x,this.home.z-this.door.z)
      b.group.position.y+=t<1?Math.abs(Math.sin(this.bettyTime*7))*.05:0
      this.waveTime=Math.max(0,this.waveTime-dt)
      // She reaches up to the switch as the lights come on, then waves;
      // a press in the yard gets a big quick wave and a little hop.
      const reach=play.lightsOn?0:Math.min(1,Math.max(0,(play.arrival-4.9)/.4))
      b.arm.rotation.z=this.waveTime>0?-2.7+.7*Math.sin(this.bettyTime*15):
        t<1?.2:-2.4*(1-reach)-3.0*reach+.45*(1-reach)*Math.sin(this.bettyTime*6)
      if(this.waveTime>0)b.group.position.y+=Math.abs(Math.sin(this.waveTime*9))*.08
    }
  }
  get bettyAt(){return this.bettyFigure.group.position}
  // Worked out with the church lights: the outro camera reads it every frame.
  get churchAt(){return this.church.at}
  get tree(){return treeLocation}

  dispose(){this.root.visible=false}
}
