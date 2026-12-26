import * as T from 'three'
import { empty, Make, mix, smooth, type Stuff, type V } from '../../sub-make'
import { fastNormals } from '../../fast-normals'
import { soak } from '../../sub-light'

// The three presents. A box with its lid on, paper that comes out from under
// it and folds round it, ribbon that winds on, and a bow. Opened, the same goes
// backwards.

/** Light that comes back from the snow around a parcel, on its sides. None where there is no snow with light on it. */
export const snowLight={value:new T.Vector3()}
const snowy='subOwn += subAlbedo*snowLight*(1. - max(0.,subN.y));'

export type GiftId='red'|'green'|'gold'
const inks:Record<GiftId,readonly [paper:string,ink:string,more:string]>={red:['#c4161f','#ffd257','#ffffff'],green:['#1f7a45','#fff8ea','#24302a'],gold:['#e6a934','#fff0b4','#fff8dc']}
const ribbons:Record<GiftId,number>={red:0xffd257,green:0xe22b34,gold:0xc4161f}
const pics=new Map<GiftId,T.Texture>()
/** One repeat of the paper, forty centimetres wide. */
function paperPicture(id:GiftId):T.Texture {
  const had=pics.get(id)
  if(had)return had
  if(typeof document==='undefined') {const t=new T.DataTexture(new Uint8Array([200,30,40,255]),1,1);t.needsUpdate=true;pics.set(id,t);return t}
  const n=256, canvas=document.createElement('canvas'), c=canvas.getContext('2d')!, [paper,ink,more]=inks[id];canvas.width=canvas.height=n
  c.fillStyle=paper;c.fillRect(0,0,n,n);c.lineCap=c.lineJoin='round'
  const star=(x:number,y:number,big:number)=>{c.beginPath();for(let i=0;i<10;i++) {const a=i*Math.PI/5-Math.PI/2, r=(i%2?.4:1)*big;c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}c.fill()}
  for(const [x,y,k] of [[64,64,0],[192,192,1]] as const) {
    if(id==='green') {
      const m=k?-1:1;c.fillStyle=ink;for(const [dx,dy,r] of [[-20,0,20],[0,-9,22],[20,0,20],[0,9,21]]) {c.beginPath();c.arc(x+dx,y+dy,r,0,7);c.fill()}
      c.strokeStyle=more;c.lineWidth=8;for(const d of [-14,14]) {c.beginPath();c.moveTo(x+d,y+22);c.lineTo(x+d,y+42);c.stroke()}
      c.fillStyle=more;c.beginPath();c.ellipse(x+m*40,y-8,13,17,m*.4,0,7);c.fill();c.beginPath();c.ellipse(x+m*27,y-20,10,5,-m*.5,0,7);c.fill();c.fillStyle='#fff';c.beginPath();c.arc(x+m*43,y-11,3.4,0,7);c.fill()
      continue
    }
    c.fillStyle=ink;star(x,y,id==='red'?42:26)
    c.fillStyle=more;for(const [dx,dy] of [[64,0],[0,64]])for(const m of [0,1]) {c.beginPath();c.arc((x+dx+m*k*n)%n,(y+dy+n)%n,id==='red'?5:4,0,7);c.fill()}
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.name='Paper '+id
  pics.set(id,t)
  return t
}

export interface GiftSize {readonly id:GiftId,readonly w:number,readonly h:number,readonly d:number}
/** In the order they are wrapped. The last one is wide and low: a very small boy will sit in it. */
export const giftSizes:readonly GiftSize[]=[{id:'red',w:.50,h:.40,d:.42},{id:'green',w:.42,h:.40,d:.40},{id:'gold',w:.74,h:.40,d:.62}]

interface Flap {readonly axis:0|1,readonly side:-1|1,readonly long:number,readonly wide:number,readonly from:number,readonly to:number,readonly lift:number,readonly s:readonly number[],readonly first:number}
const across=6
/** A cross of paper: four flaps that stand up along the box and lie down over the lid. */
class Paper {
  readonly mesh:T.Mesh
  private readonly flaps:Flap[]=[]
  private readonly at:T.BufferAttribute
  private readonly normal:T.BufferAttribute
  private shown=''
  /** Somebody stands close to the box: the far flap (at -z) and the near one never lie lower than this. */
  readonly steep={far:0,near:0}
  /** How far it is from the box to the edge of the table on those two sides. What does not lie on it stays on its roll until it is folded up. */
  readonly edge={far:9,near:9}
  constructor(private readonly size:GiftSize) {
    const {w,h,d}=size, uv:number[]=[], index:number[]=[]
    let n=4
    for(const [x,z] of [[-1,-1],[1,-1],[-1,1],[1,1]])uv.push(x*w/.8,z*d/.8)
    index.push(0,1,2,1,3,2)
    const flap=(axis:0|1,side:-1|1,long:number,from:number,to:number,lift:number)=>{
      const s:number[]=[], wide=axis?w:d, first=n
      for(let j=0;j<20;j++)s.push(j/20*(h-.02))
      for(let j=0;j<6;j++)s.push(h-.02+j/6*.04)
      for(let j=0;j<=13;j++)s.push(h+.02+j/13*(long-h-.02))
      for(const one of s)for(let i=0;i<=across;i++) {const a=(i/across-.5)*wide;uv.push(axis?a/.4:side*(w/2+one)/.4,axis?side*(d/2+one)/.4:a/.4)}
      const f=(axis?1:-1)*side>0
      for(let j=0;j<s.length-1;j++)for(let i=0;i<across;i++) {const p=first+j*(across+1)+i, q=p+across+1;index.push(...f?[p,p+1,q,p+1,q+1,q]:[p,q,p+1,p+1,q,q+1])}
      n+=s.length*(across+1);this.flaps.push({axis,side,long,wide,from,to,lift,s,first})
    }
    flap(0,-1,h+.07,0,.36,.0012);flap(0,1,h+.07,.07,.43,.0012);flap(1,-1,h+d/2+.02,.34,.74,.0026);flap(1,1,h+d/2+.04,.58,1,.0040)
    const g=new T.BufferGeometry()
    g.setAttribute('position',this.at=new T.Float32BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    g.setAttribute('normal',this.normal=new T.Float32BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)).setIndex(index)
    for(const [i,[x,z]] of [[-1,-1],[1,-1],[-1,1],[1,1]].entries()) {this.at.setXYZ(i,x*w/2,.0008,z*d/2);this.normal.setXYZ(i,0,-1,0)}
    const sheet=new T.MeshStandardMaterial({name:'Wrapping paper',map:paperPicture(size.id),roughness:.38,side:T.DoubleSide})
    // The inside of the paper is plain, in every light.
    sheet.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = vec3(.78,.73,.63);')}
    sheet.customProgramCacheKey=()=>'sub-paper-2'
    const material=soak(sheet,{key:'paper-3',uniforms:{snowLight},head:'uniform vec3 snowLight;',code:'if (!gl_FrontFacing) subRough = .8;'+snowy})
    this.mesh=new T.Mesh(g,material);this.mesh.name='Wrapping paper';this.mesh.castShadow=this.mesh.receiveShadow=true;this.mesh.frustumCulled=false
    this.lay(1,1)
  }
  /** Where the flaps' far edges are, for hands: left, right, behind, in front. */
  readonly tips=[new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()]
  /** Where two hands behind the far flap, or the near one, have hold of it, a hand's breadth below its edge, and how it stands there: 0 flat on the table, a quarter turn upright, a half turn over the lid. */
  readonly far={y:0,z:0,turn:0}
  readonly near={y:0,z:0,turn:0}
  /** open: 0 rolled up under the box, 1 spread out. fold: 0 spread, 1 all the way round. */
  lay(open:number,fold:number) {
    // Asked first: the last hair of paper is no other shape than none, but it must go.
    this.mesh.visible=open>.004
    const now=open.toFixed(4)+fold.toFixed(4)
    if(now===this.shown)return
    this.shown=now
    const {at,normal,flaps,size:{w,h,d},steep,edge,tips,far,near}=this, a=at.array as Float32Array, n=normal.array as Float32Array
    for(const [f,flap] of flaps.entries()) {
      const {axis,side,long,wide,from,to,lift,s,first}=flap, span=to-from, stand=smooth(fold,from,from+span*.58), down=smooth(fold,from+span*.40,to)
      const low=f===2?steep.far:f===3?steep.near:0, brink=f===2?edge.far:edge.near, t1=mix(low,Math.PI/2,stand), t2=t1+down*Math.PI/2, soft=mix(.09,.010,down), laid=Math.min(open*long,f===3&&!low?mix(brink-.085,long+1,stand):9), lag=(1-down)*.55*Math.sin(Math.PI*Math.min(1,stand))
      let out=(axis?d:w)/2+lift*.4-.14*(1-smooth(open,0,.14)), y=lift, before=0, was=t1
      for(let j=0;j<s.length;j++) {
        const l=s[j], ds=l-before;before=l
        let t=t1+(t2-t1)*smooth(l,h-soft,h+soft)-lag*l/long
        if(l>laid)t+=(l-laid)/(.055-.028*(l-laid)/long)
        const m=(t+was)/2;out+=Math.cos(m)*ds;y+=Math.sin(m)*ds;was=t
        const nx=side*Math.sin(t), ny=-Math.cos(t), narrow=wide*(1-.012*down*smooth(l,h,h+.03))
        for(let i=0;i<=across;i++) {
          const p=(first+j*(across+1)+i)*3, u=(i/across-.5)*narrow
          a[p]=axis?u:side*out;a[p+1]=y;a[p+2]=axis?side*out:u;n[p]=axis?0:nx;n[p+1]=ny;n[p+2]=axis?nx:0
        }
        // The hand holds the paper at its edge.
        if(l<=Math.min(laid,long*.97))tips[f].set(axis?0:side*out,y,axis?side*out:0)
        if(f>1&&l<=Math.max(0,Math.min(laid,long)-.085)) {const grip=f===2?far:near;grip.y=y;grip.z=side*out;grip.turn=t}
      }
    }
    at.needsUpdate=normal.needsUpdate=true
  }
}
/** Ribbon round the box both ways, wound on from 0 to 1. */
function band(size:GiftSize,wide=.034) {
  const {w,h,d}=size, e=.0065, at:number[]=[], index:number[]=[], normal:number[]=[], along:number[]=[]
  for(const axis of [0,1]) {
    const l=(axis?d:w)/2+e, corners=[[0,h+e],[l,h+e],[l,0],[-l,0],[-l,h+e],[0,h+e]], first=at.length/3, total=2*(2*l+h+e)
    let run=0, rows=0
    for(let i=0;i<5;i++) {
      const [x0,y0]=corners[i], [x1,y1]=corners[i+1], long=Math.hypot(x1-x0,y1-y0), nx=Math.abs(x1-x0)<1e-6?Math.sign(x0):0, ny=Math.abs(y1-y0)<1e-6?(y0>h/2?1:-1):0, steps=Math.max(2,Math.round(long/.03))
      for(let k=0;k<=steps;k++) {
        const x=mix(x0,x1,k/steps), y=mix(y0,y1,k/steps);run+=k?long/steps:0;rows++
        for(const m of [-1,1]) {const b=m*wide/2;at.push(...(axis?[b,y,x]:[x,y,-b]));normal.push(...(axis?[0,ny,nx]:[nx,ny,0]));along.push((axis+run/total)/2)}
      }
    }
    for(let i=0;i<rows-1;i++) {const p=first+i*2;index.push(p,p+2,p+1,p+1,p+2,p+3)}
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('normal',new T.Float32BufferAttribute(normal,3)).setAttribute('along',new T.Float32BufferAttribute(along,1)).setIndex(index)
}
function bowShape(k:number) {
  const parts:number[]=[], index:number[]=[], strip=(f:(u:number)=>readonly [V,V],n:number)=>{const first=parts.length/3;for(let i=0;i<=n;i++) {const [a,b]=f(i/n);parts.push(...a,...b)}for(let i=0;i<n;i++) {const p=first+i*2;index.push(p,p+1,p+2,p+1,p+3,p+2)}}
  const w=.030*k
  for(let i=0;i<6;i++) {
    const a=i/6*Math.PI*2+.3, big=(i%2?.088:.070)*k, tilt=i%2?.55:1.05, cx=Math.cos(a), cz=Math.sin(a)
    strip(u=>{const t=u*Math.PI*2-Math.PI/2, r=big*(1+Math.sin(t))*.9, y=big*.42*Math.cos(t)*1.1+r*tilt*.55+.012*k, x=r*(1-tilt*.18), s=w*(.45+.55*Math.sin(u*Math.PI));return [[cx*x-cz*s/2,y,cz*x+cx*s/2],[cx*x+cz*s/2,y,cz*x-cx*s/2]]},18)
  }
  for(const [a,l] of [[.9,.17],[2.5,.15],[4.3,.18]] as const)strip(u=>{const x=u*l*k, y=.012*k-.010*k*Math.sin(u*11)*u+.004, cx=Math.cos(a+.5*Math.sin(u*5)), cz=Math.sin(a+.5*Math.sin(u*5)), s=w*.8;return [[cx*x-cz*s/2,y,cz*x+cx*s/2],[cx*x+cz*s/2,y,cz*x-cx*s/2]]},16)
  const g=fastNormals(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(parts,3)).setIndex(index))
  return g.setAttribute('along',new T.BufferAttribute(new Float32Array(parts.length/3).fill(-1),1))
}

export class Gift {
  readonly root=new T.Group()
  readonly paper:Paper
  /** The lid's group stands at the top of the box when it is shut. */
  readonly lid:T.Group
  private readonly ribbon:T.Mesh
  private readonly bow:T.Mesh
  private readonly wound={value:1}
  constructor(readonly size:GiftSize,of:Stuff) {
    const {w,h,d,id}=size, {root}=this, m=new Make(of,{tint:0xc89a62,finish:{rough:.85,metal:0}}), t=.008
    root.name='Present · '+id
    m.box([w-.01,t,d-.01],[0,t/2+.002,0],{},0)
    for(const s of [-1,1])m.box([t,h-.012,d-.01],[s*(w/2-t),h/2,0],{},0).box([w-.01,h-.012,t],[0,h/2,s*(d/2-t)],{},0)
    // Tape down the middle, and the line where the lid sits.
    for(const s of [-1,1])m.box([.055,.09,.002],[0,h-.057,s*(d/2-.004)],{tint:0xe8c890},0).box([w-.008,.004,.002],[0,h-.030,s*(d/2-.0045)],{tint:0x7a5a34},0).box([.002,.004,d-.008],[s*(w/2-.0045),h-.030,0],{tint:0x7a5a34},0)
    m.done('Cardboard box',root)
    this.lid=empty('Lid',root,0,h-.006,0);const l=new Make(of,{tint:0xc89a62,finish:{rough:.85,metal:0}});l.box([w-.004,t,d-.004],[0,0,0],{},0).box([w-.03,.001,d-.03],[0,-t/2-.001,0],{tint:0xd2a46c,finish:{rough:.9,metal:0,glow:.10}},0).box([.055,.002,d-.006],[0,t/2,0],{tint:0xe8c890},0);l.done('Box lid',this.lid)
    this.paper=new Paper(size);root.add(this.paper.mesh)
    const silk=soak(new T.MeshStandardMaterial({name:'Ribbon',color:ribbons[id],roughness:.26,metalness:.12,side:T.DoubleSide}),{key:'ribbon-2',uniforms:{wound:this.wound,snowLight},vertexHead:'attribute float along; varying float vAlong;',vertex:'vec3 transformed = position; vAlong = along;',head:'uniform float wound; uniform vec3 snowLight; varying float vAlong;',code:'if (vAlong > wound) discard;'+snowy})
    this.ribbon=new T.Mesh(band(size),silk);this.ribbon.name='Ribbon';this.ribbon.receiveShadow=true;root.add(this.ribbon)
    this.bow=new T.Mesh(bowShape(.75+Math.max(w,d)*.9),silk);this.bow.name='Bow';this.bow.position.y=h+.007;this.bow.castShadow=true;root.add(this.bow)
  }
  /** How far it is: the paper spread out, the paper folded round, the ribbon, the bow. Each 0 to 1. */
  dress(open:number,fold:number,ribbon:number,bow:number) {
    this.paper.lay(open,fold);this.wound.value=ribbon;this.ribbon.visible=ribbon>.002
    this.bow.visible=bow>.01;this.bow.scale.setScalar(Math.max(.01,bow))
  }
  /** Something lies on it: the bow is pressed flat. 0 to 1. */
  press(k:number) {this.bow.scale.y=mix(1,.10,k)}
  /** Wrapped and tied, or a bare box with its lid on. */
  whole(on=true) {this.dress(+on,+on,+on,+on);this.lid.position.set(0,this.size.h-.006,0);this.lid.rotation.set(0,0,0)}
}
