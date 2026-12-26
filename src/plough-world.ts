import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Lights, berry, cream, gold, ice, leaf, night, type Point } from './christmas-world-lights'
import { houses, lantern, parcel, treeLocation, type ChristmasSite } from './christmas-world-sites'
import { Company, type Act } from './cutscene-cast'
import { FarmKit, type Frame } from './farm-kit'
import { Machined, settle, workWheel } from './machine-parts'
import { parcels } from './farm-parcels'
import { profile } from './pass-drifts'
import { blade } from './plough-blade'
import { ploughSnow } from './plough-snow'
import { ploughTracks } from './plough-tracks'
import { PloughSpray } from './plough-spray'
import { ploughOutro, routeAt, routeInto, type Drift, type PloughPlay, type PloughRoute } from './plough-play'
import { road624 } from './road-624'

// The world of Ljósin á Sæbóli: drifts across the last stretch of road
// 624, a lamp every 45 m that wakes as the blade passes, faceless snow
// skittles the children built, and Bettý at Sæból with her church lights.
// A drift is snow and nothing else, and so is a skittle: no tape bars a road
// that is open, and nothing near it comes close to the game's yellow.
type Site=ChristmasSite & {ground(x:number,z:number):number}
const turn=Math.PI*2
const snowWhite=0xf3f7ff
export { bladeSteel } from './plough-blade'
// Fresh drift snow, brighter than anything else on the road at night.
const driftSnow=[0xdfe8f6,0xf4f8ff,0xffffff,0xedf2fb,0xe2eaf6] as const

const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}

// Past the timed course's end the shared driving surface is the terrain
// under road 624, about a hand below the road the player sees. On the road
// part of the run, whatever this mission lays on the carriageway stands on
// the road's own surface: `roadTop` is that height s metres along the run
// (minus infinity off the road part), `across` metres from its centre.
const roadFrame=road624.at(0)
const roadHalf=road624.width/2+.2
export function roadTop(route:PloughRoute,s:number,across=0) {
  const past=s-route.road
  if(s<0 || past>roadEbb || Math.abs(across)>roadHalf)return -Infinity
  // The road ends a hand above the field: the snow makes a ramp of it.
  return road624.at(route.from+Math.min(s,route.road),roadFrame).position.y-Math.max(0,past-1)/8
}
const roadEbb=7
/** The last metre of the fresh snow: it runs out over the end of the road onto the field. */
export const snowEnd=(route:PloughRoute)=>Math.floor(route.road)+6
const ebbing=(route:PloughRoute,s:number)=>1-T.MathUtils.smoothstep(s,snowEnd(route)-3.5,snowEnd(route))
// The gravel's shoulders fall away in two slopes, as in road-contact.ts, and
// the snow lies on them: where the road stands high over the field it would
// otherwise drop off at the road's edge and leave a dark ditch.
const groundAt=(site:Site,route:PloughRoute,s:number,across:number,x:number,z:number)=>{
  const shoulder=Math.max(0,Math.abs(across)-road624.width/2)
  return Math.max(site.ground(x,z),shoulder>2?-Infinity:roadTop(route,s)-shoulder/15-Math.max(0,shoulder-.9)*2/15)
}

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
  return geometry
}

// Children's snow skittles: one turned pin of packed snow with a long
// neck, no face, no buttons, no arms, no carrot. A cold floor of light keeps
// it white against the night, whichever side of it the moon is on.
const skittleScale=1.45
const skittleOutline=[[0,0],[.2,0],[.27,.1],[.3,.25],[.27,.4],[.18,.54],[.11,.64],[.1,.72],[.13,.81],[.14,.88],[.11,.95],[.05,.99],[0,1]]
export function snowSkittle() {
  const outline=skittleOutline.map(([r,y])=>new T.Vector2(r*skittleScale,y*skittleScale))
  const shape=new T.LatheGeometry(outline,16)
  const mesh=new T.Mesh(shape,ploughSnow({color:snowWhite,emissive:0x7585a2}))
  mesh.name='Ljósin · snow skittle'
  return mesh
}

// A lamp post with a lantern on an arm over the road and a red bow.
const lampHeight=3.3,lampArm=.78
function lampPost(p:Frame,lights:Lights,side:number,delay:number) {
  const h=lampHeight,reach=-side*lampArm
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

// The light of each lantern on what lies under it, in one draw, each waking
// with its lamp. It is laid over the columns of the lane and of the fresh
// snow, whichever is higher, so no bank pokes through it. It is worked out
// from where the glass hangs: strongest below it, less with every metre and
// on whatever turns away, and the snow, the ruts and the grass show through.
const poolReach=8
function lampPools(site:Site,play:PloughPlay,power:T.Uniform<number>,blade:T.Uniform<number>,order:(i:number)=>number) {
  const {route}=play
  const xyz:number[]=[],glass:number[]=[],road:number[]=[],level:number[]=[],index:number[]=[]
  for(const lamp of play.lamps) {
    const {x:rx,z:rz,yaw}=routeAt(route,lamp.s)
    const out=(lamp.x-rx)*Math.cos(yaw)+(lamp.z-rz)*Math.sin(yaw)-lamp.side*lampArm
    const bx=rx+Math.cos(yaw)*out,bz=rz+Math.sin(yaw)*out,by=site.ground(bx,bz)+lampHeight-.31
    const across=[...columns.filter(u=>Math.abs(u-out)<poolReach)] as number[]
    for(let u=5;u<Math.abs(out)+poolReach+1;u++)across.push(u*lamp.side)
    across.sort((a,b)=>a-b)
    const n=across.length,start=xyz.length/3,from=Math.floor(lamp.s-poolReach),to=Math.ceil(lamp.s+poolReach)
    for(let s=from;s<=to;s++) {
      const p=routeAt(route,s)
      for(const u of across) {
        const x=p.x+Math.cos(p.yaw)*u,z=p.z+Math.sin(p.yaw)*u
        const lane=groundAt(site,route,s,u,x,z)+liftAt(laneProfile,u)
        xyz.push(x,Math.max(lane,s<=snowEnd(route)?snowTop(site,route,s,u,x,z):lane)+.09,z)
        glass.push(bx,by,bz)
        road.push(s,Math.abs(u))
        level.push(order(lamp.index))
      }
    }
    for(let r=0;r<to-from;r++)for(let j=0;j<n-1;j++) {
      const a=start+r*n+j,b=a+n
      index.push(a,a+1,b,a+1,b+1,b)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('glass',new T.Float32BufferAttribute(glass,3))
  geometry.setAttribute('road',new T.Float32BufferAttribute(road,2))
  geometry.setAttribute('order',new T.Float32BufferAttribute(level,1))
  geometry.setIndex(index)
  fastNormals(geometry)
  const material=new T.ShaderMaterial({
    uniforms:{power,blade},
    vertexShader:`
      attribute vec3 glass;
      attribute vec2 road;
      attribute float order;
      uniform float power,blade;
      varying vec3 up,way;
      varying vec2 place;
      varying float level;
      void main(){
        // It rides over the low roll of snow that runs back from the blade's ends.
        float off=road.y,behind=road.x-blade+max(0.,off-1.3)*.9;
        float roll=.24*clamp((off-1.1)/.6,0.,1.)*clamp((4.3-off)/.9,0.,1.);
        vec3 lies=position+vec3(0.,roll*smoothstep(-2.2,-1.15,behind)*(1.-smoothstep(.85,1.9,behind)),0.);
        up=normal;
        way=glass-lies;
        place=road;
        level=smoothstep(order,order+.18,power);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(lies,1.);
      }`,
    fragmentShader:`
      uniform float blade;
      varying vec3 up,way;
      varying vec2 place;
      varying float level;
      void main(){
        float far=length(way);
        float faces=max(0.,dot(normalize(up),way/far));
        // Strongest right below the glass, and always weaker than the glass itself.
        float light=.76*pow(faces*way.y*way.y/(far*far),.75)*(1.-smoothstep(${(poolReach*.45).toFixed(1)},${poolReach.toFixed(1)},length(way.xz)));
        // The dark road behind the blade gives back a third of what snow does.
        light*=1.-.66*(1.-smoothstep(2.2,2.8,place.y))*(1.-smoothstep(blade-1.6,blade,place.x));
        light*=level;
        gl_FragColor=vec4(.84,.37,.085,1.);
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*light,light*.45);
      }`,
    transparent:true,premultipliedAlpha:true,depthWrite:false,toneMapped:false,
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
// lamplight.
const chunkCount=360,dustCount=900
class Snow {
  readonly chunks:T.InstancedMesh
  readonly powder:T.Points
  private readonly c={p:new Float32Array(chunkCount*3),v:new Float32Array(chunkCount*3),life:new Float32Array(chunkCount),size:new Float32Array(chunkCount),spin:new Float32Array(chunkCount)}
  private readonly d={v:new Float32Array(dustCount*3),life:new Float32Array(dustCount),span:new Float32Array(dustCount),weight:new Float32Array(dustCount)}
  private readonly dust:T.BufferAttribute
  private readonly alpha:T.BufferAttribute
  private readonly grain:T.BufferAttribute
  private nextChunk=0
  private nextDust=0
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
    this.chunks=new T.InstancedMesh(chunk,ploughSnow({color:0xffffff,emissive:0x1a2230}),chunkCount)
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
  }
  private random(){this.seed=(this.seed*16807)%2147483647;return this.seed/2147483647}

  // A heave of snow from the blade at (x, y, z), thrown along the road.
  burst(x:number,y:number,z:number,fx:number,fz:number,amount:number) {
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
    const {c,d,pose,scale,at}=this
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

// Bettý herself, as everywhere else in the game, on the step of her own door
// at Sæból (see saebol-house.ts), with the switch for the lights beside it.
// Drawn from the second the tractor stands in the yard.
function betty(site:Site,wheel:boolean) {
  const kit=new FarmKit(site.ground,site.light)
  const {p,w,d}=parcel(kit,site,'saebol')
  const wall=p.at(-w/2,0,0,-Math.PI/2).at(-1.5*d/6,0,0)
  const group=new T.Group()
  group.name='Ljósin · Bettý'
  wall.box(0x1a1d22,.84,1.5,.1,.23,.31,.05)
  wall.box(0xf7f6ed,.84,1.5,.13,.17,.25,.07)
  wall.box(0xb3261a,.84,1.53,.18,.05,.1,.07)
  const box=kit.finish()
  box.name='Ljósin · switch'
  const at=wall.point(.3,.235,.62),step=(x:number,z:number)=>Math.hypot(x-at.x,z-at.z)<1.1?at.y:site.ground(x,z)
  const cast=new Company(['betty'],step),hand=wall.point(.84,1.5,.21)
  const path=cast.path('betty',{x:at.x,z:at.z,yaw:wall.yaw})
  group.add(box,cast.root)
  if(wheel) {
    // Her spare for Kolla's car, up against the wall on her other side.
    const spare=new T.Group(),parts=new Machined(),radius=.34
    workWheel(parts,radius,.2,0xf7f6ed)
    parts.finish(spare,'Varadekkið').rotation.y=Math.PI/2
    settle(spare)
    spare.position.copy(wall.point(-.42,.235+radius,.32))
    spare.rotation.set(-.2,wall.yaw,0,'YXZ')
    group.add(spare)
  }
  group.visible=false
  return {group,at,eye:wall.point(2.1,1.75,4.5),aim:wall.point(.55,1.28,.2),
    // t seconds after the tractor stopped: her hand stays on the switch until the lights are on.
    play(t:number,cheer:number) {
      const acts:Act[]=[{do:'hold',t:-1,dur:ploughOutro.lights+2,at:{L:[hand.x,hand.y,hand.z]}},{do:'wave',t:ploughOutro.lights+1.4,dur:2.4}]
      if(cheer>=0)acts.push({do:'wave',t:cheer,dur:1.4})
      cast.play('betty',t,acts,{blocking:path})
    }}
}

// A windrow: a low bank of thrown snow, long along the road, in heaps as the
// blade let it fall, with a soft foot and tapered ends. Raised from flat as
// its drift goes.
function windrow(length:number) {
  const along=28,across=10,xyz:number[]=[],rgb:number[]=[],index:number[]=[]
  const color=new T.Color()
  // Smooth heaps from 0 to 1, about `u` to a heap.
  const heap=(u:number,k:number)=>{const n=Math.floor(u),f=u-n,a=hash(n*13+k);return a+(hash(n*13+13+k)-a)*f*f*(3-2*f)}
  for(let i=0;i<=along;i++)for(let j=0;j<=across;j++) {
    const a=i/along*2-1,b=j/across*2-1,z=a*length/2,u=z+20
    const end=Math.max(0,1-a*a)**.8
    const h=.72*(.5+.5*Math.cos(Math.PI*b))*end*(.65+.6*heap(u*.9,3))*(.85+.3*heap(u*2.1,j*7+1))
    xyz.push(b*1.35*(.45+.55*end)+.5*(heap(u*.7,9)-.5),h,z)
    color.setHex(h>.4?0xffffff:h>.16?0xf1f5fc:0xdde6f3)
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

// The ploughed lane: the dark gravel of the road with a low continuous bank at
// each side, the whole run from the first metre to Sæból's yard. On road
// 624 it lies where the blade has cleared the fresh snow; past the road's
// end it is a creative interpretation of Sæból's farm track, cut through
// the deep snow. Built once; the draw range reveals it metre by metre just
// behind the blade.
type Profile=readonly (readonly [across:number,lift:number,hex:number])[]
const laneProfile:Profile=[
  [-4.3,0,0xdde6f3],[-3.6,.42,0xf3f7fd],[-3.1,.36,0xe3ebf7],[-2.7,.06,0x8d9db5],
  [-2.2,.05,0x646467],[0,.05,0x58544d],[2.2,.05,0x646467],
  [2.7,.06,0x8d9db5],[3.1,.36,0xe3ebf7],[3.6,.42,0xf3f7fd],[4.3,0,0xdde6f3],
]
// Ruled for this mission only: fresh snow lies on the stretch of road 624
// the plough drives, the full width of the road and feathered onto the
// verges. The blade takes it away and the lane shows behind it. Races,
// free roam and every other mission keep the bare gravel road. One mesh;
// the draw range drops the rows behind the blade.
// A shade cooler than the drifts, which stay the brightest thing on the road.
const snowProfile:Profile=[
  [-4.3,0,0xe6ebf1],[-3.8,.08,0xe7edf5],[-3.1,.13,0xe7eef8],[-1.6,.15,0xeef3fb],
  [0,.16,0xeaf0f9],[1.6,.15,0xeef3fb],[3.1,.13,0xe7eef8],[3.8,.08,0xe7edf5],[4.3,0,0xe6ebf1],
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
// metres; `grain` scuffs the surface so fresh snow is not a sheet; `sink` is
// how deep it lies under the road where it begins.
function ribbon(site:Site,play:PloughPlay,profile:Profile,from:number,to:number,grow=0,grain=0,sink=0) {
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
    const rise=grow?Math.min(1,(s-from)/grow):1,stay=sink?runOut(route,s):1,ebb=sink?1:ebbing(route,s)
    const lifts=profile.map(([,lift],j)=>lift+(lift>0?grain*(hash(s*17+j*3)-.5)*(lift>.2?6:1):0))
    for(let j=0;j<n;j++) {
      const u=columns[j],{b,t}=spans[j]
      const wx=x+Math.cos(yaw)*u,wz=z+Math.sin(yaw)*u
      const y=groundAt(site,route,s,u,wx,wz)
      ground.push(y)
      // On the farm track the bank's foot goes into the field's own snow.
      const foot=sink && s>snowEnd(route)-2 && Math.abs(u)>=4.3?.1:0,bank=Math.abs(u)>2.7
      // Not every column comes up at the same metre: no line lies across the road.
      const deep=sink*(.4+1.4*hash(j*31+5))
      xyz.push(wx,y+(lifts[b-1]+(lifts[b]-lifts[b-1])*t)*rise*(bank?stay:1)*ebb-.09*(1-ebb)-deep*(1-rise)-(bank?sink*(1-stay):0)-foot+.03,wz)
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
// Where the tractor parks the banks run out: from the front, with the family
// before it, a bank cut off beside the blade looked like a folded sheet.
const runOut=(route:PloughRoute,s:number)=>1-T.MathUtils.smoothstep(s,Math.floor(route.length)-11,Math.floor(route.length)-5)
function farmLane(site:Site,play:PloughPlay) {
  // The banks come up out of the road that is cleared already behind the start.
  const strip=ribbon(site,play,laneProfile,0,Math.floor(play.route.length),6,.018,.12)
  strip.geometry.setDrawRange(0,0)
  let stamp!:ReturnType<typeof ploughTracks>
  const material=ploughSnow({vertexColors:true,emissive:0x101622,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1},
    m=>{stamp=ploughTracks(strip.geometry,m,columns)})
  const mesh=new T.Mesh(strip.geometry,material)
  mesh.name='Ljósin · farm lane'
  mesh.frustumCulled=false
  return {...strip,mesh,stamp}
}
function roadSnow(site:Site,play:PloughPlay) {
  const strip=ribbon(site,play,snowProfile,0,snowEnd(play.route),4,.035)
  // A faint cold floor, as the drifts have, keeps fresh snow bright at night.
  const mesh=new T.Mesh(strip.geometry,ploughSnow({vertexColors:true,emissive:0x101622,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  mesh.name='Ljósin · road snow'
  mesh.frustumCulled=false
  return {...strip,mesh}
}
// The snow on the road's shoulders, out into the field: the whole road is
// buried, and what is painted and lit on the gravel for a race (the red light
// below its finish) lies under it. The blade does not reach this far.
const vergeProfile:Profile=[
  [4.3,0,0xe6ebf1],[4.8,.07,0xeaeef5],[5.6,.06,0xe8edf4],[6.3,.03,0xe8ecf3],[7,-.06,0xe8ecf3],
]
/** The top of the snow on the road before the blade comes, from verge to verge. */
const snowTop=(site:Site,route:PloughRoute,s:number,u:number,x:number,z:number)=>groundAt(site,route,s,u,x,z)+.03+
  (Math.abs(u)<4.3?liftAt(snowProfile,u):liftAt(vergeProfile,Math.abs(u)))
function vergeSnow(site:Site,{route}:PloughPlay,material:T.Material) {
  const xyz:number[]=[],rgb:number[]=[],index:number[]=[]
  const n=vergeProfile.length,to=snowEnd(route),color=new T.Color(),road=road624.at(0)
  // From behind the lens at the start: that far the road is cleared already.
  for(const side of [-1,1])for(let s=-24;s<=to;s++) {
    const row=xyz.length/3
    const {position,right}=road624.at(route.from+s,road),flat=Math.hypot(right.x,right.z),on=routeAt(route,s),ebb=ebbing(route,s)
    // Past the end of the road it goes on beside the plough's own way.
    const beyond=s>route.road,x=beyond?on.x:position.x,z=beyond?on.z:position.z
    const rx=beyond?Math.cos(on.yaw):right.x/flat,rz=beyond?Math.sin(on.yaw):right.z/flat
    for(let j=0;j<n;j++) {
      const [off,lift,hex]=vergeProfile[j]
      // A wind-worn hem, and drifts a hand high along it.
      const u=side*(off+(j>1?.3*(hash(s*5+j+side)-.5):0)),wx=x+rx*u,wz=z+rz*u
      xyz.push(wx,groundAt(site,route,s,u,wx,wz)+(lift>0?lift*(.6+.8*hash(s*13+j*7+side)):lift)*ebb-.09*(1-ebb)+.03,wz)
      color.set(hex).multiplyScalar(1+(hash(s*11+j*17+side)-.5)*.12)
      rgb.push(color.r,color.g,color.b)
    }
    if(s<to)for(let j=0;j<n-1;j++) {
      const p=row+j,q=p+n
      if(side>0)index.push(p,p+1,q,p+1,q+1,q)
      else index.push(p,q,p+1,p+1,q,q+1)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setIndex(index)
  const mesh=new T.Mesh(fastNormals(geometry),material)
  mesh.name='Ljósin · verge snow'
  mesh.frustumCulled=false
  return mesh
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
function cutEdge(lane:ReturnType<typeof farmLane>,cover:Strip,route:PloughRoute) {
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
      const turned=d>-2.5 && d<1.5 ? Math.exp(-(((d+.15)/.42)**2))*runOut(route,s) : 0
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
  private readonly blade=new T.Uniform(0)
  private readonly church
  private readonly farms
  private readonly drifts:T.Group
  private readonly lane
  private readonly cover
  private readonly edge
  private readonly spray=new PloughSpray()
  private cheer=-1
  private time=0
  private churchPower=0
  private readonly spin=new T.Quaternion()
  private readonly spot={x:0,z:0,yaw:0}

  constructor(private readonly site:Site,private readonly play:PloughPlay) {
    site.root.add(this.root)
    this.root.name='Ljósin á Sæbóli'
    const centre=new T.Vector3()
    this.drifts=new T.Group()
    this.drifts.name='Ljósin · drifts'
    // A faint cold floor keeps the drifts the brightest thing on the road.
    const cover=ploughSnow({vertexColors:true,emissive:0x1c2533})
    this.slices=play.drifts.map(drift=>drift.slices.map((_,k)=>{
      const {x,z}=routeAt(play.route,drift.slices[k].s)
      centre.set(x,site.ground(x,z),z)
      const mesh=new T.Mesh(sliceGeometry(site,play,drift,k,centre),cover)
      mesh.position.copy(centre)
      mesh.name='Ljósin · drift '+drift.index+' slice '+k
      this.drifts.add(mesh)
      return mesh
    }))
    this.root.add(this.drifts)
    // Low windrows the blade leaves at both sides, raised as each drift goes.
    const banks={big:windrow(7.5),small:windrow(4.4)}
    const bankCover=ploughSnow({vertexColors:true,emissive:0x141b26})
    this.berms=play.drifts.map(drift=>[-1,1].map(side=>{
      const off=side*(drift.size==='big'?6.6:5.9)
      const x=drift.x+Math.cos(drift.yaw)*off,z=drift.z+Math.sin(drift.yaw)*off
      const mesh=new T.Mesh(banks[drift.size],bankCover)
      mesh.position.set(x,groundAt(site,play.route,drift.s,off,x,z)-.02,z)
      mesh.rotation.y=-drift.yaw
      mesh.scale.set(0,0,0)
      mesh.name='Ljósin · windrow'
      this.root.add(mesh)
      return mesh
    }))
    this.skittles=play.skittles.map(k=>{
      const mesh=snowSkittle()
      mesh.position.set(k.x,(k.s<snowEnd(play.route)?snowTop(site,play.route,k.s,k.off,k.x,k.z):site.ground(k.x,k.z))-.04,k.z)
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
    posts.add(this.lamps.mesh(),lampPools(site,play,this.lampPower,this.blade,i=>i*.2))
    this.root.add(posts)
    this.lane=farmLane(site,play)
    this.cover=roadSnow(site,play)
    this.edge=cutEdge(this.lane,this.cover,play.route)
    this.root.add(this.lane.mesh,this.cover.mesh,vergeSnow(site,play,this.cover.mesh.material),this.edge.mesh)
    this.church=churchLights(site,this.root)
    this.church.lights.power.value=0
    this.church.mesh.visible=false
    this.farms=houses(site,this.root,3)
    this.snow=new Snow(site.ground)
    this.root.add(this.snow.chunks,this.snow.powder)
    this.bettyFigure=betty(site,play.wheel)
    this.root.add(this.bettyFigure.group)
    // A road that is taken up again: what the blade has done stays done.
    if(play.lit)this.lamps.power.value=this.lampPower.value=(play.lit-1)*.2+.19
    play.drifts.forEach((drift,i)=>{
      if(!drift.gone)return
      for(const mesh of this.slices[i])mesh.visible=false
      const size=drift.size==='big'?1:.7
      for(const mesh of this.berms[i])mesh.scale.set(size,size,1)
    })
    play.skittles.forEach((k,i)=>{this.skittles[i].visible=k.alive})
  }

  bladeFor(front:number){return blade(front)}

  // What the headlights fall on: the fresh snow that lies on the road, and the
  // ground where there is none.
  top(x:number,z:number) {
    const {site,play:{route,s}}=this,here=routeInto(route,s,this.spot)
    const along=s+(x-here.x)*Math.sin(here.yaw)-(z-here.z)*Math.cos(here.yaw)
    if(along>=snowEnd(route))return site.ground(x,z)
    const {x:rx,z:rz,yaw}=routeInto(route,along,this.spot)
    const across=(x-rx)*Math.cos(yaw)+(z-rz)*Math.sin(yaw)
    return Math.abs(across)<7?snowTop(site,route,along,across,x,z):site.ground(x,z)
  }

  // A drift slice sinks in a quarter second while its snow flies.
  burst(drift:Drift,gold:boolean,fx:number,fz:number) {
    const meshes=this.slices[drift.index]
    for(let k=0;k<meshes.length;k++)if(meshes[k].visible && !this.sinking.some(s=>s.mesh===meshes[k]))this.sinking.push({mesh:meshes[k],time:0})
    const amount=drift.size==='big'?(gold?1:.7):.45
    const {x,z}=routeAt(this.play.route,drift.s)
    this.snow.burst(x,this.site.ground(x,z),z,fx,fz,amount)
    this.raise(drift.index)
  }
  bite(drift:Drift,slice:number,fx:number,fz:number) {
    const mesh=this.slices[drift.index][slice]
    this.sinking.push({mesh,time:0})
    const {x,z}=routeAt(this.play.route,drift.slices[slice].s)
    this.snow.burst(x,this.site.ground(x,z),z,fx,fz,.28)
  }
  private raise(index:number) {
    const big=this.play.drifts[index].size==='big'
    for(const mesh of this.berms[index])this.rising.push({mesh,time:0,size:big?1:.7})
  }
  // A drift nobody hit sinks quietly as the lights come on.
  sink(drift:Drift) {
    for(const mesh of this.slices[drift.index])if(mesh.visible)this.sinking.push({mesh,time:-.4*Math.random()})
    const {x,z}=routeAt(this.play.route,drift.s)
    this.snow.burst(x,this.site.ground(x,z),z,0,0,.2)
  }
  // A press in the yard before the finish: Bettý waves.
  wave(){this.cheer=this.play.arrival}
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
    const blade=play.far+2.5
    // The lane opens behind the blade, the fresh snow on the road ends at
    // it, and the edge between them moves with it.
    // The rear spindle is 1.18 m aft of the tractor origin.
    this.lane.stamp(play.s-1.18,play.lateral)
    const {back,front}=this.edge.move(blade)
    this.blade.value=blade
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
    if(play.bettyOut) {
      this.bettyFigure.group.visible=true
      this.bettyFigure.play(play.arrival,this.cheer)
    }
  }
  // Worked out with the church lights: the outro camera reads it every frame.
  get churchAt(){return this.church.at}
  get tree(){return treeLocation}

  dispose(){this.root.visible=false}
}
