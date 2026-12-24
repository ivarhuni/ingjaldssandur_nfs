import * as T from 'three'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import { clamp, dice, mix } from './sub-make'
import { soak } from './sub-light'

// Shapes for things that swim, and one quiet school of cod.

const matrix=new T.Matrix4(), turn=new T.Quaternion(), place=new T.Vector3(), size=new T.Vector3(), euler=new T.Euler(0,0,0,'YXZ'), tint=new T.Color()

/** Sections along a body: where, how high its middle is, half width, half height. The skin runs round, y up. Closed at both ends. */
export function loft(sections:readonly (readonly [z:number,y:number,w:number,h:number,x?:number])[],round=16,colour?:(a:number,k:number,y:number,z:number,c:T.Color)=>void) {
  const at:number[]=[], rgb:number[]=[], index:number[]=[], n=sections.length
  sections.forEach(([z,y,w,h,x=0],k)=>{for(let i=0;i<round;i++) {
    const a=i/round*Math.PI*2, py=y+Math.sin(a)*h
    at.push(x+Math.cos(a)*w,py,z);tint.setRGB(1,1,1);colour?.(a,k/(n-1),Math.sin(a),z,tint);rgb.push(tint.r,tint.g,tint.b)
    if(k) {const p=(k-1)*round+i, q=(k-1)*round+(i+1)%round;index.push(p,q,p+round,q,q+round,p+round)}
  }})
  for(const [k,flip] of [[0,true],[n-1,false]] as const) {
    const [z,y,,,x=0]=sections[k], c=at.length/3
    at.push(x,y,z);tint.setRGB(1,1,1);colour?.(0,k?1:0,0,z,tint);rgb.push(tint.r,tint.g,tint.b)
    for(let i=0;i<round;i++) {const p=k*round+i, q=k*round+(i+1)%round;if(flip)index.push(c,q,p);else index.push(c,p,q)}
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('color',new T.Float32BufferAttribute(rgb,3)).setIndex(index)
  return fastNormals(g)
}
/** A fin or a blade: an outline that is a little thick in the middle and seen from both sides. */
export function fin(outline:readonly (readonly [x:number,y:number,z:number])[],root:readonly [number,number,number],colour:T.ColorRepresentation,edge:T.ColorRepresentation=colour) {
  const at=[...root], c0=new T.Color(colour), c1=new T.Color(edge), rgb=[c0.r,c0.g,c0.b], index:number[]=[]
  outline.forEach((p,i)=>{at.push(...p);rgb.push(c1.r,c1.g,c1.b);if(i)index.push(0,i,i+1,0,i+1,i)})
  const flat=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('color',new T.Float32BufferAttribute(rgb,3)).setIndex(index)
  // Two sides, each with a normal of its own.
  const g=flat.toNonIndexed()
  g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i))
  return fastNormals(g)
}
export function weld(parts:readonly T.BufferGeometry[]) {
  let n=0, m=0
  for(const g of parts) {n+=g.getAttribute('position').count;m+=g.index!.count}
  const at=new Float32Array(n*3), nn=new Float32Array(n*3), rgb=new Float32Array(n*3), index:number[]=new Array(m)
  let k=0, j=0
  for(const g of parts) {
    at.set(g.getAttribute('position').array,k*3);nn.set(g.getAttribute('normal').array,k*3);rgb.set(g.getAttribute('color').array,k*3)
    for(let i=0;i<g.index!.count;i++)index[j++]=g.index!.getX(i)+k
    k+=g.getAttribute('position').count
    g.dispose()
  }
  return new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(at,3)).setAttribute('normal',new T.BufferAttribute(nn,3)).setAttribute('color',new T.BufferAttribute(rgb,3)).setIndex(index)
}

function codShape(rich:boolean) {
  const skin=(a:number,_k:number,s:number,z:number,c:T.Color)=>{
    const back=clamp((s+.35)*1.1), spot=.5+.5*Math.sin(z*41+Math.sin(a*5)*2.2)*Math.cos(a*9+z*23)
    c.setRGB(mix(.80,.30,back),mix(.79,.27,back),mix(.70,.135,back))
    if(back>.35&&spot>.62)c.multiplyScalar(.62)
    // The pale line along its side.
    if(Math.abs(s-.22)<.17&&z>-.30)c.setRGB(.86,.84,.72)
  }
  const body=loft([[-.50,-.015,.016,.014],[-.485,-.01,.038,.036],[-.44,0,.060,.062],[-.37,.008,.080,.088],[-.27,.012,.094,.112],[-.14,.010,.097,.122],[.0,.006,.086,.112],[.13,.002,.064,.084],[.25,0,.040,.052],[.34,0,.024,.034],[.385,0,.016,.034]],rich?14:8,skin)
  const dark=0x4a4020, pale=0x9a8f62, parts=[body]
  const f=(p:readonly (readonly [number,number,number])[],r:readonly [number,number,number])=>parts.push(fin(p,r,dark,pale))
  f([[0,.02,.36],[0,.155,.545],[0,.135,.585],[0,.03,.52],[0,-.03,.52],[0,-.135,.585],[0,-.155,.545],[0,-.02,.36]],[0,0,.40])
  f([[0,.10,-.27],[0,.225,-.17],[0,.17,-.10],[0,.11,-.06]],[0,.09,-.17]);f([[0,.11,-.03],[0,.20,.03],[0,.15,.12],[0,.07,.15]],[0,.08,.05]);f([[0,.07,.18],[0,.135,.22],[0,.09,.30],[0,.03,.32]],[0,.04,.24])
  f([[0,-.10,-.03],[0,-.18,.04],[0,-.12,.13],[0,-.06,.15]],[0,-.07,.05]);f([[0,-.06,.18],[0,-.12,.23],[0,-.03,.31]],[0,-.04,.24])
  for(const s of [-1,1])f([[s*.09,-.01,-.27],[s*.20,-.05,-.15],[s*.17,-.09,-.11],[s*.09,-.05,-.18]],[s*.085,-.03,-.22])
  // The thread under its chin, and the eyes.
  f([[.004,-.045,-.44],[.004,-.10,-.42],[-.004,-.10,-.42]],[0,-.045,-.445])
  for(const s of [-1,1])for(const [r,x,col] of [[.024,.066,0xd8c98a],[.016,.078,0x0b0d10]] as const) {
    const g=new T.SphereGeometry(r,8,6).scale(.6,1,1).translate(s*x,.035,-.405);g.deleteAttribute('uv')
    const n=g.getAttribute('position').count;tint.set(col);g.setAttribute('color',new T.BufferAttribute(Float32Array.from({length:n*3},(_,i)=>[tint.r,tint.g,tint.b][i%3]),3));parts.push(g)
  }
  return weld(parts)
}
function swimSkin(name:string,key:string,rough:number,metal:number,wave:number,speed:number) {
  const material=new T.MeshStandardMaterial({name,vertexColors:true,roughness:rough,metalness:metal,side:T.DoubleSide})
  return soak(material,{key,vertex:/* glsl */`
    vec3 transformed = position;
    { float b = subSea.y*${speed.toFixed(1)} + float(gl_InstanceID)*1.7 - position.z*5.5, k = smoothstep(-.42,.55,position.z); transformed.x += sin(b)*${wave.toFixed(3)}*k*k + .012*sin(b + 1.); }`,code:'subThin = .15;'})
}

/** One school a long way off: they hang there and turn slowly round their own middle. Nobody comes near them, and they come near nobody. */
export class School {
  readonly mesh:T.InstancedMesh
  private readonly fish:{x:number,y:number,z:number,big:number,beat:number}[]
  private t=0
  /** How far from its middle the outermost one can get. */
  readonly reach=5.6
  constructor(readonly at:{readonly x:number,readonly y:number,readonly z:number},n:number) {
    const rich=activeGraphics().model==='high', roll=dice(404)
    this.fish=Array.from({length:Math.round(n*(rich?1:.5))},()=>{const a=roll()*6.3, r=1+Math.sqrt(roll())*4;return {x:Math.cos(a)*r,y:(roll()-.5)*2.6,z:Math.sin(a)*r,big:.75+.65*roll(),beat:roll()*6.3}})
    this.mesh=new T.InstancedMesh(codShape(rich),swimSkin('Cod','cod-1',.34,.25,.115,5),this.fish.length)
    this.mesh.name='Cod';this.mesh.frustumCulled=false;this.mesh.castShadow=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.update(0)
  }
  update(dt:number) {
    this.t+=dt
    const {t,at,mesh}=this, a=t*.11, c=Math.cos(a), s=Math.sin(a)
    this.fish.forEach((f,i)=>{
      const x=f.x*c-f.z*s, z=f.x*s+f.z*c
      mesh.setMatrixAt(i,matrix.compose(place.set(at.x+x+.2*Math.sin(t*.5+f.beat),at.y+f.y+.2*Math.sin(t*.4+f.beat*2),at.z+z),turn.setFromEuler(euler.set(0,-Math.atan2(z,x)+Math.PI,0)),size.setScalar(f.big)))
    })
    mesh.instanceMatrix.needsUpdate=true
  }
}
