import * as T from 'three'
import { mixed } from './cast-body'
import { castMaterial, columns, limb, Sculpt, type P, type SkinRig, type Weight } from './cast-kit'
import { berry, gold, ice, leaf } from './christmas-world-lights'

// Kolla herself, close enough for a portrait: the black ewe with no horns, the
// coral collar and the amber eyes. The flocks keep their instanced sheep.
// Her costume goes on in the order the valley lost it: fairy lights, then a
// bell, then more bells. The duvet cover is cloth and lives in duvet-cover.ts.
const joints=['body','neck','head','jaw','lids','earL','earR','tail',
  'upperFL','lowerFL','upperFR','lowerFR','upperBL','lowerBL','upperBR','lowerBR'] as const
const bellJoints=['bell0','bell1','bell2','bell3','bell4'] as const
const all=[...joints,...bellJoints] as const
export type KollaJoint=typeof all[number]
type Leg='FL'|'FR'|'BL'|'BR'
const legs:readonly Leg[]=['FL','FR','BL','BR']

const {smoothstep,clamp,lerp}=T.MathUtils
const wool=0x463d40, woolLight=0x635553, rust=0x765142, woolDark=0x2c262b, face=0x352e32, faceLight=0x4d4345, muzzle=0x746361, hoof=0x191619
export const collarCoral=0xff5b43
const brass=0xe9a933, brassLight=0xffe08a, brassDark=0x8d5518

// Centimetres above the hooves, nose toward +Z. The head is drawn level and
// the pose tips it down.
const headAt:P=[0,102,55.5], neckAt:P=[0,74,33], headSize=1.2
const onHead=(x:number,y:number,z:number):P=>[headAt[0]+headSize*x,headAt[1]+headSize*y,headAt[2]+headSize*z]
const rest=(()=>{
  const at:Partial<Record<KollaJoint,P>>={body:[0,62,-8],neck:neckAt,head:headAt,jaw:onHead(0,-3.4,4),
    lids:onHead(0,3.2,8),earL:onHead(7.6,5.6,1.4),earR:onHead(-7.6,5.6,1.4),tail:[0,75,-53]}
  for(const leg of legs) {
    const s=leg[1]==='L'?1:-1, front=leg[0]==='F', x=s*(front?13.4:15), z=front?24:-35
    at[('upper'+leg) as KollaJoint]=[x,48,z]
    at[('lower'+leg) as KollaJoint]=[x,22.5,z]
  }
  // Five bells on a cord across the chest, the biggest in the middle.
  bellJoints.forEach((b,i)=>{
    const side=[0,-1,1,-2,2][i], a=side*31*Math.PI/180
    at[b]=[20*Math.sin(a),66-6*Math.cos(a)+Math.abs(side)*1.8,33+20.5*Math.cos(a)]
  })
  return at as Record<KollaJoint,P>
})()

type Ring=readonly [x:number,y:number,z:number,rx:number,ry:number,lean:number]
/** More rings between the ones that were drawn, on a smooth line. */
function refine(rings:readonly Ring[],n:number) {
  return Array.from({length:n},(_,i):Ring=>{
    const f=i/(n-1)*(rings.length-1), a=Math.min(rings.length-2,Math.floor(f)), t=f-a, at=(j:number)=>rings[clamp(j,0,rings.length-1)]
    return [0,1,2,3,4,5].map(c=>{
      const [p,q,r,s]=[at(a-1)[c],at(a)[c],at(a+1)[c],at(a+2)[c]]
      return .5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+(3*q-p-3*r+s)*t*t*t)
    }) as unknown as Ring
  })
}
const chance=(a:number,b:number)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5;return v-Math.floor(v)}

class Ewe extends Sculpt<KollaJoint> {
  constructor() {super(all)}
  /** Cross sections from her tail to her chest: a round barrel of wool. */
  readonly barrel:readonly Ring[]=[[0,67,-55,9,10,0],[0,66,-49,22,21,0],[0,64.5,-38,30,28.5,0],[0,63.5,-22,33,30.5,0],[0,63.5,-4,33.4,30.5,0],
    [0,64.5,13,32,29.5,0],[0,67,27,27.5,27,0],[0,70,37.5,19.5,21,0],[0,72,43.5,9,11,0]]
  /** A point on the fleece: degrees round from the top to her left, centimetres along. */
  side(deg:number,z:number,lift=0):P {
    const rings=this.barrel, i=Math.max(1,rings.findIndex(r=>r[2]>=z)<0?rings.length-1:rings.findIndex(r=>r[2]>=z))
    const a=rings[i-1], b=rings[i], t=clamp((z-a[2])/(b[2]-a[2]),0,1), m=(k:1|3|4)=>lerp(a[k],b[k],t), r=deg*Math.PI/180
    return [(m(3)+lift)*Math.sin(r),m(1)+(m(4)+lift)*Math.cos(r),z]
  }
  neckTo=(_:number,y:number,z:number):Weight<KollaJoint>=>{
    const u=clamp(((y-72)*.75+(z-34)*.62)/32,0,1), n=smoothstep(u,-.1,.5), h=smoothstep(u,.62,1.02)
    return [['body',1-n],['neck',n*(1-h)],['head',n*h]]
  }
  /** Rings along a bent axis. With curl, every other point swells into a tuft and the hollows between go dark. */
  pipe(rings:readonly Ring[],n:number,tint:(i:number,row:number)=>number,bind:Parameters<Sculpt<KollaJoint>['surface']>[2],
    ends:readonly [P|undefined,P|undefined],curl=0) {
    const points:P[]=[], tones:number[]=[], faces:[number,number,number,number][]=[]
    rings.forEach(([x,y,z,rx,ry,lean],row)=>{
      for(let i=0;i<n;i++) {
        const tuft=(i+row)%2?-1:1, wild=chance(i,row)-.5, a=2*Math.PI*(i+(curl?wild*.36:0))/n
        const k=1+curl*(tuft*.7+wild*.9), c=ry*Math.cos(a)*k
        points.push([x+rx*Math.sin(a)*k,y+c*Math.cos(lean),z-c*Math.sin(lean)+(curl?(chance(row,i+9)-.5)*2.4:0)])
        tones.push(curl?(tuft>0?1.5+wild*.5:.5)*(.86+.26*Math.cos(a)):1)
      }
    })
    for(let row=0;row+1<rings.length;row++)for(let i=0;i<n;i++) {
      const a=row*n+i, b=row*n+(i+1)%n, hex=tint(i,row)
      // The seam runs along the ridge between two tufts, never across one.
      if((i+row)%2)faces.push([a,a+n,b,hex],[b,a+n,b+n,hex])
      else faces.push([a,a+n,b+n,hex],[a,b+n,b,hex])
    }
    ends.forEach((end,far)=>{
      if(!end)return
      const c=points.push(end)-1, row=far?rings.length-1:0
      tones.push(curl?.9:1)
      for(let i=0;i<n;i++) {
        const a=row*n+i, b=row*n+(i+1)%n, hex=tint(i,Math.min(row,rings.length-2))
        faces.push(far?[c,b,a,hex]:[c,a,b,hex])
      }
    })
    this.surface(points,faces,bind,tones)
  }
  /** One hanging lock of wool. */
  lock([x,y,z]:P,[ox,oz]:readonly [number,number],drop:number,width:number,tint:number,tip:number,bind:Parameters<Sculpt<KollaJoint>['surface']>[2]) {
    this.tube([[x-ox*3,y+drop*.3,z-oz*3],[x+ox*.8,y-drop*.12,z+oz*.8],[x+ox*.6,y-drop*.6,z+oz*.6],[x-ox*.8,y-drop,z-oz*.8]],
      [[width*.7,2],[width,2.8],[width*.72,2.2],[0,0]],(_,row)=>row===2?tip:tint,bind,4,[ox||.01,0,oz||.01])
  }
  draw() {
    // The curls are light and shade, not patches: one dye, a little warmer along the spine.
    const coat=(i:number)=>i<3||i>19?mixed(wool,rust,.22):wool
    this.pipe(refine(this.barrel,18),26,coat,'body',[[0,67,-57.5],[0,73,45.5]],.058)
    // The long Icelandic coat hangs below the curls, sun-bleached at the tips.
    for(const s of [1,-1])for(let i=0;i<9;i++) {
      const z=-44+i*10+chance(i,s)*2
      this.lock(this.side(s*(116+6*chance(i,3)),z,1),[s*.9,0],11+chance(i,s+5)*4,6.4,i%2?woolDark:wool,i%3?rust:woolLight,'body')
    }
    for(const x of [-15,-5,5,15])this.lock([x,50,-49+Math.abs(x)*.3],[x*.03,-1],13,6,wool,rust,'body')
    this.pipe([[0,78,-52,5.6,5.6,.9],[0,74,-58,6.6,6.2,1.5],[0,65,-60.4,5.6,5,1.7],[0,56,-58.4,3.2,3,1.6]],7,(i,row)=>row===2?rust:i%2?wool:woolLight,'tail',[undefined,[0,50.6,-56.6]])
    // A thick woollen neck, up into the fringe.
    this.pipe(refine([[0,70,30,22,24,.35],[0,79,38.5,19.6,20.5,.62],[0,89,46,16.4,16.6,.82],[0,97,51.5,13.8,13.6,.9],[0,103.4,54.6,11.6,11,.7]],10),18,()=>wool,this.neckTo,[undefined,undefined],.06)
    this.head()
    for(const leg of legs) {
      const upper=('upper'+leg) as KollaJoint, lower=('lower'+leg) as KollaJoint
      const [x,,z]=rest[upper], front=leg[0]==='F', s=Math.sign(x)
      const soft=(_:number,y:number):Weight<KollaJoint>=>{const w=smoothstep(y,19,26);return [[lower,1-w],[upper,w]]}
      this.loft([{y:2.6,rx:4.3,rz:4.8,x,z:z+.4},{y:7,rx:3.7,rz:3.9,x,z},{y:14,rx:3.7,rz:3.9,x,z},{y:20.5,rx:4.5,rz:4.8,x,z:z+(front?.6:-.6)}],columns(8),
        (i,row)=>row===0?faceLight:i===1||i===6?faceLight:face,soft,'none')
      // Woollen breeches down to the knee.
      this.loft([{y:18.6,rx:4.6,rz:5,x,z},{y:22,rx:7.4,rz:8,x,z},{y:30,rx:9.2,rz:10.4,x:x-s*.6,z},{y:42,rx:9.4,rz:front?11:13.4,x:x-s*2.4,z}],columns(9),
        (i,row)=>row===0?rust:(i+row)%3?wool:woolLight,soft,'none',(deg,row)=>.09*Math.sin(deg*.08+row*2.4))
      // Two toes.
      for(const toe of [1,-1])this.loft([{y:0,rx:2.4,rz:5.5,x:x+toe*2.1,z:z+1.4},{y:4,rx:2,rz:4.2,x:x+toe*1.9,z:z+.7},{y:5.6,rx:1.2,rz:3,x:x+toe*1.3,z}],columns(6),hoof,lower,'both')
    }
    // The woven collar, rising behind the ears and dipping under the chin.
    const ring=Array.from({length:17},(_,i)=>[i*22.5,0] as const)
    this.ribbon(collar(0),ring,6.4,collarCoral,'neck')
    for(const v of [2.9,-2.9])this.ribbon(collar(.25),ring.map(([d])=>[d,v] as const),.9,0x2e1727,'neck')
    for(let i=0;i<14;i++)this.plate(collar(.4),[[i*25.7-5.4,0],[i*25.7,1.7],[i*25.7+5.4,0],[i*25.7,-1.7]],0xffc761,'neck')
  }
  private head() {
    const k=headSize
    this.origin=headAt
    this.size=k
    const skull:readonly Ring[]=[[0,.6,-6,7.8,8.4,0],[0,1,0,9.3,9.8,0],[0,.8,6,9.5,9.4,0],[0,-.8,11.5,8.1,7.8,0],[0,-2.2,16.4,6.8,6.1,0],[0,-2.9,20.4,6.3,5.1,0],[0,-3.2,23,5,3.9,0]]
    this.pipe(skull,12,(i,row)=>row>=4?(i>2&&i<10?muzzle:mixed(face,muzzle,.6)):i===0||i===11?faceLight:row===1&&(i===2||i===9)?faceLight:face,'head',[undefined,[0,-3.4,24.4]])
    /** The side of her face at a height, for the mouth. */
    const cheek=(z:number,y:number,lift:number)=>{
      const i=clamp(skull.findIndex(r=>r[2]>=z),1,skull.length-1), a=skull[i-1], b=skull[i], t=(z-a[2])/(b[2]-a[2]), v=(y-lerp(a[1],b[1],t))/lerp(a[4],b[4],t)
      return lerp(a[3],b[3],t)*Math.sqrt(Math.max(.05,1-v*v))+lift
    }
    // Nose leather, nostrils and the line of the mouth.
    const nose=(lift:number)=>(u:number,v:number):P=>[u,v,24.4+lift-.045*u*u-.1*(v+3)*(v+3)]
    this.plate(nose(.1),[[-3.4,-.8],[0,0],[3.4,-.8],[1.5,-3.8],[0,-4.8],[-1.5,-3.8]],0xa87672,'head')
    for(const s of [1,-1])this.plate(nose(.3),[[s*1.2,-2.2],[s*2.2,-1.1],[s*3,-1.4],[s*2.1,-2.5]],0x1c1418,'head')
    this.ribbon(nose(.2),[[0,-4.6],[0,-6.1]],.5,0x1c1418,'head')
    // The jaw works sideways when she chews.
    this.pipe([[0,-5.4,4,5.8,3.4,0],[0,-6,11,5.4,3,0],[0,-6.4,17,5,2.4,0],[0,-6.5,21.4,4,1.8,0]],8,(i,row)=>row===2?muzzle:i>1&&i<7?faceLight:0x8d5a58,'jaw',[undefined,[0,-6.2,23]])
    // A soft smile at each corner.
    for(const s of [1,-1])this.ribbon((z,y)=>[s*cheek(z,y,.28),y,z],[[11.6,-3],[13,-4.4],[16,-5.2],[20,-5.2],[22.6,-5.1]],[.4,.8,.9,.8,.4],0x191318,'head')
    for(const s of [1,-1]) {
      // Amber eyes with a level pupil, big and dark enough to be kind, under a heavy upper lid.
      const centre:P=[s*8.5,3.2,8.6], out=new T.Vector3(s*.76,.14,.64).normalize(), along=new T.Vector3(0,1,0).cross(out).normalize(), up=out.clone().cross(along)
      // She carries her head low, so the front corner is drawn high: that keeps her brow open and her pupils level.
      const on=(r:number)=>(x:number,y:number):P=>{
        const u=x*.94+s*y*.34, v=y*.94-s*x*.34
        const d=out.clone().multiplyScalar(Math.sqrt(Math.max(.1,r*r-u*u-v*v))).addScaledVector(along,u).addScaledVector(up,v)
        return [centre[0]+d.x*.9-out.x*1.5,centre[1]+d.y,centre[2]+d.z-out.z*1.5]
      }
      const oval=(w:number,h:number,x=0,y=0,n=10)=>Array.from({length:n},(_,i)=>[x+w*Math.cos(2*Math.PI*i/n),y+h*Math.sin(2*Math.PI*i/n)] as const)
      this.plate(on(4.7),oval(4.5,4),mixed(face,muzzle,.75),'head')
      this.plate(on(4.95),oval(3.8,3.3),0x120d10,'head')
      this.plate(on(5.15),oval(3.25,2.8),0xdc8a22,'head')
      this.plate(on(5.2),oval(2.6,1.2,0,-1.35,8),0xffc558,'head')
      this.plate(on(5.35),oval(2.15,1.5),0x140d08,'head')
      this.plate(on(5.55),oval(.95,.95,-.9,1.1,6),0xfffaf0,'head')
      this.plate(on(5.5),oval(.4,.4,1.1,-.9,5),0xffe9c4,'head')
      this.plate(on(5.6),[[-4,1.3],[-2.9,3.2],[0,4.3],[2.9,3.2],[4,1.1],[2.2,2],[0,2.35],[-2.2,2.1]],faceLight,'head')
      this.ribbon(on(5.8),[[-4.2,.9],[-2.2,2.1],[0,2.4],[2.2,2],[4.4,.5]],[.5,1,1.1,1,.4],0x110c0f,'head')
      // The lids close by growing out of the cheek.
      this.plate(on(5.85),oval(4,3.4),faceLight,'lids')
      this.ribbon(on(6.05),[[-3.7,-.9],[-1.6,-2],[1.6,-2],[3.7,-.9]],[.5,1,1,.5],0x110c0f,'lids')
      // Leaf ears, held out level.
      const ear=('ear'+(s>0?'L':'R')) as KollaJoint
      this.tube([[s*6.6,5.6,1],[s*11.6,6.3,.8],[s*17,5.6,1.6],[s*21.6,3.4,3]],[[2,1.7],[4.7,1.9],[4.2,1.3],[0,0]],(_,row)=>row===2?faceLight:face,ear,4,[0,.9,.5])
      this.tube([[s*8.8,6,2.5],[s*12.6,6.2,2.8],[s*16.6,5.4,3.2],[s*19.8,3.9,3.7]],[[1,.3],[3,.4],[2.6,.4],[0,0]],0xa8746d,ear,4,[0,.5,.9])
    }
    // Her fringe: a heap of curls that falls over the brow.
    const curls:readonly (readonly [number,number,number,number])[]=[[0,11.4,4.2,5],[-5.2,10,2.6,4.8],[5.2,10.1,2.4,4.9],[0,12.8,-2.8,5.6],[-6.2,9.6,-4,5.6],[6.2,9.6,-4,5.6],[-2.8,8.8,8.2,3.5],[2.4,9.2,8.4,3.8],[0,9.4,-8.4,6]]
    curls.forEach(([x,y,z,r],i)=>this.ball([x,y,z],[r,r*.86,r],(_,row)=>mixed(i%4===1?rust:i%2?wool:woolLight,row?woolLight:woolDark,row===2?.5:row?.1:.5),'head',7,4))
    this.origin=[0,0,0]
    this.size=1
  }
}
/** Round the collar: degrees from the nape to her left, then across the band. */
const collar=(lift:number)=>(deg:number,v:number):P=>{
  const a=deg*Math.PI/180, up=Math.cos(a), r=17.8+lift
  return [r*Math.sin(a),88+v*.78+r*.88*up*.74,46+v*.6-r*.88*up*.66]
}

// ---------- costume ----------
const palette=[gold,berry,ice,leaf,0xff8a2a,0xc77bff]
interface Bulb {at:P, joint:KollaJoint, hex:number}
/** The hall's own string, wound twice round her and once about the neck. */
const strand=(()=>{
  const ewe=new Ewe(), path:{at:P,joint:KollaJoint}[]=[], bulbs:Bulb[]=[]
  for(let i=0;i<=62;i++) {
    const u=i/62, deg=-40+u*360*2.6, z=-45+u*76+4*Math.sin(u*23)
    const p=ewe.side(deg,z,2.6+.6*Math.sin(i*1.9)), sag=Math.cos(deg*Math.PI/180)<-.5?-2.4:0
    path.push({at:[p[0],p[1]+sag,p[2]],joint:'body'})
  }
  const loop=(deg:number):P=>{const a=deg*Math.PI/180, up=Math.cos(a);return [21.6*Math.sin(a),80+20.4*up*.82,40+3*Math.sin(a*2)-20.4*up*.62]}
  const neck=Array.from({length:17},(_,i)=>({at:loop(-30+i*22.5),joint:'neck' as KollaJoint}))
  const cord=(line:{at:P,joint:KollaJoint}[],every:number,from:number)=>{
    for(let i=from;i<line.length-1;i+=every)bulbs.push({at:[line[i].at[0]*1.04,line[i].at[1]-.6,line[i].at[2]],joint:line[i].joint,hex:palette[bulbs.length%palette.length]})
  }
  cord(path,3,1)
  cord(neck,3,0)
  return {path,neck,bulbs}
})()
export const kollaBulbs:readonly Bulb[]=strand.bulbs

function lightsGeometry() {
  const s=new Sculpt<KollaJoint>(all)
  for(const line of [strand.path,strand.neck])s.tube(line.map(p=>p.at),line.map(()=>[.55,.55] as const),0x16301f,(line===strand.neck?'neck':'body'),3)
  // The loose end trails from her hind leg with the fat orange plug on it.
  s.tube([[-29,50,-40],[-27,30,-43],[-19,17,-40],[-17.6,13,-35]],[[.55,.55],[.55,.55],[.55,.55],[.55,.55]],0x16301f,'lowerBR',3)
  s.ball([-17.6,11.4,-34.4],[2.4,3.4,2.4],0xff7a1a,'lowerBR',6,3)
  const hot=new T.Color(), white=new T.Color(0xffffff)
  for(const {at:[x,y,z],joint,hex} of strand.bulbs) {
    hot.setHex(hex).lerp(white,.32)
    s.ball([x,y-1.8,z],[1.5,2.3,1.5],(i,row)=>row===0?hot.getHex():hex,joint,5,3)
  }
  return s
}
function bellsGeometry() {
  const s=new Sculpt<KollaJoint>(all)
  s.tube(Array.from({length:13},(_,i):P=>{
    const a=(-90+i*15)*Math.PI/180
    return [20.4*Math.sin(a),67.6-6*Math.cos(a)+Math.abs(a)*3.2,33+20.6*Math.cos(a)]
  }),Array.from({length:13},()=>[.9,.5] as const),0x7a2a2c,'body',3,[0,1,0])
  bellJoints.forEach((bell,i)=>{
    const [x,y,z]=rest[bell], k=i?1:1.35
    s.loft([{y:y-8.2*k,rx:4.6*k,rz:4.6*k,x,z},{y:y-7.2*k,rx:4.1*k,rz:4.1*k,x,z},{y:y-4*k,rx:3*k,rz:3*k,x,z},{y:y-1.6*k,rx:2.4*k,rz:2.4*k,x,z},{y:y-.5*k,rx:1*k,rz:1*k,x,z}],
      columns(8),(c,row)=>row===0?brassDark:c===1||c===2?brassLight:c>4?0xc77f22:brass,bell,'top')
    s.ball([x,y-8.4*k,z],[1.5*k,1.5*k,1.5*k],brassDark,bell,5,3)
    s.tube([[x,y+1.6,z],[x,y-1*k,z]],[[.7,.7],[.7,.7]],brassDark,bell,3)
  })
  return s
}

const haloVertex=`
  attribute vec3 tint;attribute vec4 lamp;uniform float clock,power;varying vec3 hue;varying vec2 corner;varying float level;
  void main(){
    vec4 p=modelViewMatrix*vec4(lamp.xyz,1.);
    float wave=sin(clock*2.1+lamp.w*2.39);
    level=power*(.86+.14*wave);
    p.xy+=position.xy*(.15+.0035*max(0.,-p.z))*(.95+.05*wave);
    p.z+=.06;
    gl_Position=projectionMatrix*p;hue=tint;corner=position.xy;
  }`
const haloFragment=`
  varying vec3 hue;varying vec2 corner;varying float level;
  void main(){
    float r=length(corner), halo=pow(max(0.,1.-r),2.6), core=1.-smoothstep(.04,.16,r);
    gl_FragColor=vec4(mix(hue,vec3(1.),.4*core),(halo*.62+core*.5)*level);
    #include <colorspace_fragment>
  }`

// ---------- pose ----------
export interface Hoof {x:number,z:number,lift:number}
export interface KollaPose {
  x:number, z:number, yaw:number
  rise:number
  /** 0 standing, 1 lying with her legs folded under her. */
  lie:number
  /** Radians, nose down. */
  pitch:number
  roll:number
  neck:{pitch:number,yaw:number}
  head:{pitch:number,yaw:number,roll:number}
  /** 0 shut, 1 open; and the sideways grind of chewing. */
  jaw:number, grind:number
  /** 0 level, 1 up and forward, -1 back. */
  ears:[number,number]
  blink:number
  tail:number
  /** How far the bells swing. */
  swing:number
  /** In the parent's space: front left, front right, back left, back right. */
  feet:[Hoof,Hoof,Hoof,Hoof]
}
const home=legs.map(leg=>({x:rest[('upper'+leg) as KollaJoint][0]/100,z:rest[('upper'+leg) as KollaJoint][2]/100}))

export interface Track {length:number, at:(s:number)=>{x:number,z:number,yaw:number}}
/** A smooth line through points, measured in metres, so hooves and speed share one ruler. */
export function track(points:readonly (readonly [x:number,z:number])[],backwards=false):Track {
  const line=points.map(([x,z])=>new T.Vector3(x,0,z))
  if(line.length===2)line.splice(1,0,line[0].clone().lerp(line[1],.5))
  const curve=new T.CatmullRomCurve3(line,false,'centripetal'), n=40*line.length, table=curve.getSpacedPoints(n), length=curve.getLength()
  const heading=(i:number)=>{const a=table[Math.max(0,i-1)], b=table[Math.min(n,i+1)];return Math.atan2(b.x-a.x,b.z-a.z)+(backwards?Math.PI:0)}
  return {length,at(s) {
    const f=s/length*n, i=clamp(Math.floor(f),0,n-1), k=f-i, a=table[i], b=table[i+1], from=heading(i), to=heading(i+1)
    // Past either end she stands where the line would go on.
    return {x:lerp(a.x,b.x,k),z:lerp(a.z,b.z,k),yaw:from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*clamp(k,0,1)}
  }}
}
export type Gait='walk'|'trot'|'bound'
// Phase of each hoof, the share of a stride it stands, metres per stride, lift.
const gaits:Record<Gait,{phase:readonly number[],duty:number,stride:number,lift:number,bounce:number}>={
  walk:{phase:[.25,.75,0,.5],duty:.66,stride:1.02,lift:.07,bounce:.008},
  trot:{phase:[0,.5,.5,0],duty:.46,stride:1.3,lift:.13,bounce:.035},
  bound:{phase:[.5,.58,0,.08],duty:.34,stride:2.1,lift:.2,bounce:.1},
}

export type KollaGesture='headUp'|'chew'|'lieDown'|'tug'|'look'|'baa'|'nod'|'shake'|'reach'|'hop'|'sit'
export interface KollaAct {do:KollaGesture, t:number, dur?:number, toward?:P, amount?:number}
export interface KollaStage {
  /** Where she is going: distance along a track at each second. */
  track?:Track
  distance?:(t:number)=>number
  gait?:Gait
  stand?:{x:number,z:number,yaw:number}
  /** Under the duvet cover: her ears lie flat along the neck. */
  covered?:boolean
}

/** Her performance at second t. Like the cast, a pure function of time. */
export function kollaAt(acts:readonly KollaAct[],t:number,stage:KollaStage={}):KollaPose {
  const breath=Math.sin(t*1.9)
  const pose:KollaPose={x:0,z:0,yaw:0,rise:0,lie:0,pitch:0,roll:0,neck:{pitch:.02*breath,yaw:.07*Math.sin(t*.47)},
    head:{pitch:.42+.03*Math.sin(t*.8),yaw:.1*Math.sin(t*.61+1),roll:0},jaw:0,grind:0,ears:[.1*Math.sin(t*.9),.1*Math.sin(t*.9+1.3)],
    blink:0,tail:.12*Math.sin(t*2.3),swing:0,feet:[{x:0,z:0,lift:0},{x:0,z:0,lift:0},{x:0,z:0,lift:0},{x:0,z:0,lift:0}]}
  const since=(t+.9)%3.7
  pose.blink=since<.2?Math.sin(Math.PI*since/.2):0
  // An ear flicks now and then, one at a time.
  const flick=(t*.37)%1, ear=Math.floor(t*.37)%2
  if(flick<.07)pose.ears[ear]+=.6*Math.sin(flick/.07*Math.PI*3)
  const {track:way,distance}=stage
  if(way&&distance) {
    const s=distance(t), ds=(distance(t+.02)-distance(t-.02))/.04, speed=Math.abs(ds), pace=smoothstep(speed,.04,.7)
    const gait=gaits[stage.gait??(speed>4.6?'bound':speed>1.35?'trot':'walk')]
    const here=way.at(clamp(s,0,way.length))
    Object.assign(pose,here)
    const along=s/gait.stride
    home.forEach((h,i)=>{
      const phase=along+gait.phase[i], n=Math.floor(phase), f=phase-n
      // The hoof is down while the hip passes over it, and swings to the next place after.
      const at=(k:number)=>{
        const d=clamp((k+gait.duty/2-gait.phase[i])*gait.stride,0,way.length), p=way.at(d), c=Math.cos(p.yaw), q=Math.sin(p.yaw)
        return {x:p.x+h.x*.82*c+h.z*q,z:p.z-h.x*.82*q+h.z*c}
      }
      const a=at(n), b=at(n+1), u=clamp((f-gait.duty)/(1-gait.duty),0,1), e=u*u*(3-2*u)
      pose.feet[i]={x:lerp(a.x,b.x,e),z:lerp(a.z,b.z,e),lift:gait.lift*Math.sin(Math.PI*u)*(Math.hypot(b.x-a.x,b.z-a.z)>.02?1:0)}
    })
    const beat=2*Math.PI*along*(gait===gaits.bound?1:2)
    pose.rise=gait.bounce*(.5+.5*Math.cos(beat+.5))*pace
    pose.pitch=(gait===gaits.bound?.13*Math.sin(beat+.6):.012*Math.sin(beat))*pace
    pose.roll=(gait===gaits.walk?.03:.012)*Math.sin(2*Math.PI*along)*pace
    pose.neck.pitch+=(-.1+.06*Math.sin(beat+1))*pace
    pose.head.pitch+=.05*Math.sin(beat+2)*pace
    pose.ears=[pose.ears[0]-(.35+.16*Math.sin(beat))*pace,pose.ears[1]-(.35+.16*Math.sin(beat))*pace]
    pose.tail+=.35*Math.sin(beat*.5)*pace
    pose.swing=.5*Math.sin(beat+.4)*pace
  } else {
    Object.assign(pose,stage.stand)
    const c=Math.cos(pose.yaw), q=Math.sin(pose.yaw)
    home.forEach((h,i)=>{pose.feet[i]={x:pose.x+h.x*c+h.z*q,z:pose.z-h.x*q+h.z*c,lift:0}})
  }
  for(const act of acts) {
    const u=t-act.t, dur=act.dur??Infinity
    if(u<0||u>dur+.6)continue
    const slow=act.do==='lieDown', w=(act.amount??1)*smoothstep(u,0,slow?1.5:.4)*(1-smoothstep(u,dur-.02,dur+.55))
    if(act.toward) {
      const dx=act.toward[0]-pose.x, dz=act.toward[2]-pose.z, yaw=clamp(Math.atan2(Math.sin(Math.atan2(dx,dz)-pose.yaw),Math.cos(Math.atan2(dx,dz)-pose.yaw)),-1.7,1.7)
      const pitch=-Math.atan2(act.toward[1]-1.05*(1-.45*pose.lie),Math.max(.3,Math.hypot(dx,dz)))
      pose.neck.yaw=lerp(pose.neck.yaw,yaw*.5,w)
      pose.head.yaw=lerp(pose.head.yaw,yaw*.5,w)
      pose.head.pitch=lerp(pose.head.pitch,.2+clamp(pitch,-.6,.7),w)
      for(const i of [0,1] as const)pose.ears[i]=lerp(pose.ears[i],.5,w)
    }
    switch(act.do) {
      case 'look':break
      case 'headUp':pose.neck.pitch-=.24*w;pose.head.pitch=lerp(pose.head.pitch,.1,w);for(const i of [0,1] as const)pose.ears[i]=lerp(pose.ears[i],.85,w);break
      case 'chew': {
        // Round and round, with a pause to think every few seconds.
        const think=smoothstep(Math.sin(u*.9),-.92,-.7), a=u*7.2
        pose.jaw=Math.max(pose.jaw,w*think*(.28+.26*Math.sin(a)));pose.grind+=w*think*Math.cos(a)
        pose.head.roll+=.03*w*think*Math.sin(a);pose.ears[0]+=.06*w*Math.sin(a);pose.ears[1]-=.06*w*Math.sin(a)
        break
      }
      case 'lieDown':pose.lie=Math.max(pose.lie,w);pose.roll+=.05*Math.sin(Math.PI*w);break
      case 'sit':
        // On her haunches with her front legs straight, as a driver sits.
        pose.pitch-=.56*w;pose.rise-=.185*w;pose.neck.pitch+=.36*w;pose.head.pitch=lerp(pose.head.pitch,.34,w)
        for(const i of [2,3]) {const h=pose.feet[i], c=Math.cos(pose.yaw), q=Math.sin(pose.yaw);pose.feet[i]={...h,x:h.x+.115*w*q,z:h.z+.115*w*c,lift:h.lift+.045*w}}
        break
      case 'tug': {
        // Weight on her haunches, the rope in her teeth.
        const heave=.5+.5*Math.sin(u*3.4)
        pose.pitch-=w*(.12+.05*heave);pose.rise-=.06*w
        pose.neck.pitch+=w*(.5+.1*heave);pose.head.pitch=lerp(pose.head.pitch,.12,w)
        for(const i of [0,1] as const)pose.ears[i]=lerp(pose.ears[i],-.9,w)
        pose.head.roll+=.12*w*Math.sin(u*3.4)
        break
      }
      case 'baa': {
        const shout=w*(.72+.28*Math.sin(u*34))
        pose.jaw=Math.max(pose.jaw,shout);pose.neck.pitch-=.12*w;pose.head.pitch=lerp(pose.head.pitch,-.02,w);pose.ears[0]=lerp(pose.ears[0],-.5,w);pose.ears[1]=lerp(pose.ears[1],-.5,w)
        break
      }
      case 'nod':pose.head.pitch+=.3*w*Math.max(0,Math.sin(u*9));break
      case 'shake': {
        const s=Math.sin(u*26)
        pose.head.roll+=.42*w*s;pose.neck.yaw+=.14*w*Math.sin(u*26-.6);pose.ears[0]+=.9*w*Math.sin(u*26-1);pose.ears[1]-=.9*w*Math.sin(u*26-1);pose.roll+=.05*w*s;pose.swing+=.6*w*s
        break
      }
      case 'reach':pose.neck.pitch+=1.05*w;pose.head.pitch=lerp(pose.head.pitch,.62,w);break
      case 'hop':pose.rise+=.3*w*Math.max(0,Math.sin(u*8.6));pose.tail+=.5*w*Math.sin(u*17);break
    }
  }
  pose.ears=stage.covered?[-1.7,-1.7]:[clamp(pose.ears[0],-1.2,1.2),clamp(pose.ears[1],-1.2,1.2)]
  return pose
}

const euler=new T.Euler(), one=new T.Vector3(1,1,1), scale=new T.Vector3(), hip=new T.Vector3(), foot=new T.Vector3(), pole=new T.Vector3()
const turnA=new T.Quaternion(), turnB=new T.Quaternion(), turnC=new T.Quaternion(), upperTurn=new T.Quaternion(), lowerTurn=new T.Quaternion(), knee=new T.Vector3(), spot=new T.Vector3()
const set=(q:T.Quaternion,x:number,y:number,z:number)=>q.setFromEuler(euler.set(x,y,z,'YXZ'))
const flat=(_x:number,_z:number)=>0

export class Kolla {
  readonly root:T.Group
  readonly mesh:T.SkinnedMesh
  readonly lights=new T.Group()
  readonly bells:T.SkinnedMesh
  readonly triangles:Readonly<Record<'kolla'|'lights'|'bells',number>>
  /** Metres: the line of her back and the crown of her head. */
  readonly back=.92
  readonly crown=1.14
  /** The frame the cloth lies on, refreshed by pose(). */
  readonly spine=new T.Matrix4()
  readonly poll=new T.Vector3()
  readonly nose=new T.Vector3()
  private readonly rig:SkinRig<KollaJoint>
  private readonly halo:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  private ringing=0
  constructor(material:T.Material=castMaterial(1.25,.3),readonly size=1) {
    const ewe=new Ewe()
    ewe.draw()
    const rig=this.rig=ewe.build('Kolla',material,rest)
    this.root=rig.root
    this.mesh=rig.mesh
    this.root.scale.setScalar(size)
    const wire=lightsGeometry(), chime=bellsGeometry()
    this.triangles={kolla:ewe.triangles,lights:wire.triangles,bells:chime.triangles}
    const lit=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
    const bulbs=rig.layer('Kolla · fairy lights',wire.geometry(),lit)
    bulbs.castShadow=bulbs.receiveShadow=false
    this.bells=rig.layer('Kolla · bells',chime.geometry(),material)
    const g=new T.InstancedBufferGeometry(), colour=new T.Color()
    g.setIndex([0,1,2,2,3,0])
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(kollaBulbs.flatMap(b=>colour.setHex(b.hex).toArray())),3))
    g.setAttribute('lamp',new T.InstancedBufferAttribute(new Float32Array(kollaBulbs.length*4),4).setUsage(T.DynamicDrawUsage))
    g.instanceCount=kollaBulbs.length
    this.halo=new T.Mesh(g,new T.ShaderMaterial({uniforms:{clock:{value:0},power:{value:1}},vertexShader:haloVertex,fragmentShader:haloFragment,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false}))
    this.halo.name='Kolla · glow'
    this.halo.frustumCulled=false
    this.halo.renderOrder=3
    this.lights.name='Kolla · string of lights'
    this.lights.add(bulbs,this.halo)
    this.root.add(this.lights)
    this.dress({})
    this.pose(kollaAt([],0))
  }
  /** Each layer on its own. Bells count from none to five. */
  dress({lights=false,bells=0,glow=1}:{lights?:boolean,bells?:number,glow?:number}) {
    this.lights.visible=lights
    this.ringing=bells
    this.bells.visible=bells>0
    this.halo.material.uniforms.power.value=glow
  }
  /** A joint to hang a prop on: a hat on the head, a turnip in the jaw, a cup on the neck. */
  joint(name:KollaJoint) { return this.rig.bones[name] }

  pose(p:KollaPose,ground:(x:number,z:number)=>number=flat,t=0) {
    const {rig,size:k}=this, r=rig.rest, level=ground(p.x,p.z), c=Math.cos(p.yaw), q=Math.sin(p.yaw)
    this.root.position.set(p.x,level+p.rise,p.z)
    this.root.rotation.set(0,p.yaw,0)
    const down=.34*p.lie
    const rise=(ground(p.x+q*.4,p.z+c*.4)-ground(p.x-q*.4,p.z-c*.4))/.8
    const bodyTurn=set(turnA,p.pitch-Math.atan(rise),0,p.roll)
    const body=spot.copy(r.body)
    body.y-=down
    rig.set('body',body,bodyTurn,scale.set(1+.012*Math.sin(t*1.9),1,1))
    const carried=(joint:KollaJoint,out=new T.Vector3())=>out.copy(r[joint]).sub(r.body).applyQuaternion(bodyTurn).add(body)
    const neckTurn=turnB.copy(bodyTurn).multiply(set(turnC,p.neck.pitch,p.neck.yaw,0)), neck=carried('neck')
    rig.set('neck',neck,neckTurn)
    const head=new T.Vector3().copy(r.head).sub(r.neck).applyQuaternion(neckTurn).add(neck)
    const headTurn=new T.Quaternion().copy(neckTurn).multiply(set(turnC,p.head.pitch-p.neck.pitch*.6,p.head.yaw,p.head.roll))
    rig.set('head',head,headTurn)
    const onHead=(joint:KollaJoint,turn:T.Quaternion,size=one)=>rig.set(joint,new T.Vector3().copy(r[joint]).sub(r.head).applyQuaternion(headTurn).add(head),turn,size)
    onHead('jaw',new T.Quaternion().copy(headTurn).multiply(set(turnC,.34*p.jaw,.12*p.grind,.05*p.grind)))
    const shut=smoothstep(p.blink,.2,.75)
    onHead('lids',headTurn,scale.setScalar(shut>.02?.8+.2*shut:1e-4))
    for(const [i,s] of [[0,1],[1,-1]] as const) {
      const e=p.ears[i]
      onHead(s>0?'earL':'earR',new T.Quaternion().copy(headTurn).multiply(set(turnC,-.35*e,s*-.55*Math.max(0,e)+s*.5*Math.max(0,-e),s*(.5*Math.max(0,e)-.6*Math.max(0,-e)))))
    }
    rig.set('tail',carried('tail'),new T.Quaternion().copy(bodyTurn).multiply(set(turnC,-.2*Math.abs(p.tail),p.tail,p.tail*.7)))
    legs.forEach((leg,i)=>{
      const upper=('upper'+leg) as KollaJoint, lower=('lower'+leg) as KollaJoint, front=leg[0]==='F', f=p.feet[i]
      carried(upper,hip)
      const dx=(f.x-p.x)/k, dz=(f.z-p.z)/k
      foot.set(dx*c-dz*q,(ground(f.x,f.z)-level-p.rise+f.lift)/k,dx*q+dz*c)
      // Lying down, the front knees fold back and the hind hooves come forward.
      if(p.lie) {
        foot.lerp(knee.set(r[upper].x*1.12,.05,r[upper].z+(front?-.02:.2)),p.lie)
      }
      limb(hip,foot,r[upper].y-r[lower].y,r[lower].y,pole.set(0,0,front?1:-1),front?1:-1,upperTurn,lowerTurn,knee)
      rig.set(upper,hip,upperTurn)
      rig.set(lower,knee,lowerTurn)
    })
    bellJoints.forEach((bell,i)=>rig.set(bell,carried(bell),new T.Quaternion().copy(bodyTurn).multiply(set(turnC,.5*p.swing*(1+.2*i)-p.pitch,0,.35*p.swing*Math.sin(i*2.1+1)))
      ,scale.setScalar(i<this.ringing?1:1e-4)))
    // The lamps ride the body or the neck.
    const lamp=this.halo.geometry.getAttribute('lamp') as T.InstancedBufferAttribute
    kollaBulbs.forEach((b,i)=>{
      const from=b.joint==='neck'?r.neck:r.body
      spot.set(b.at[0]/100,b.at[1]/100-.018,b.at[2]/100).sub(from).applyQuaternion(b.joint==='neck'?neckTurn:bodyTurn).add(b.joint==='neck'?neck:rig.bones.body.position)
      lamp.setXYZW(i,spot.x,spot.y,spot.z,i)
    })
    lamp.needsUpdate=true
    this.halo.material.uniforms.clock.value=t
    this.spine.compose(rig.bones.body.position,bodyTurn,one)
    this.poll.copy(head).add(spot.set(0,.19,-.01).applyQuaternion(headTurn))
    this.nose.copy(head).add(spot.set(0,-.03,.28).applyQuaternion(headTurn))
  }
}
