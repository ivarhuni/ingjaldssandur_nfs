import * as T from 'three'
import { fastNormals } from './fast-normals'
import { wetted } from './fishing-wet'

// The fish of Áin. One body plan for the salmon family, drawn in body lengths
// with the nose at +z, and a species is its outline and its skin. Everything
// that lives is in the vertex shader: the wave that runs down the body and
// drives the tail, the fins that scull, the gill cover and the jaw. The skin is
// drawn scale by scale, each a little tilted, so a turning fish flashes.
export type Species='bleikja'|'urridi'|'lax'|'sili'

type Station=readonly [u:number,up:number,down:number,half:number]
const salmonid:readonly Station[]=[
  [0,.002,.002,.002],[.012,.014,.009,.012],[.035,.026,.019,.022],[.062,.036,.028,.030],[.09,.044,.036,.036],[.115,.050,.043,.040],
  [.15,.058,.053,.045],[.185,.066,.062,.049],[.23,.075,.073,.053],[.29,.084,.083,.056],[.35,.089,.090,.057],[.41,.091,.092,.056],[.47,.088,.089,.053],
  [.53,.081,.081,.048],[.59,.072,.071,.042],[.65,.061,.059,.035],[.71,.051,.047,.028],[.765,.042,.038,.021],[.81,.036,.033,.016],[.85,.035,.033,.011],[.885,.038,.037,.005],
]
export interface SkinPlan {
  back:number, flank:number, belly:number, fin:number, edge:number
  /** Dark spots, bright spots and what they are ringed with: share of the cells that carry one, and the colour. */
  dark:readonly [number,number], bright:readonly [number,number], halo:number
  /** 0 dull to 1 a mirror. */
  silver:number
  /** Rows of scales along the body. */
  rows:number
}
export const skins:Record<Species,SkinPlan>={
  bleikja:{back:0x3f6660,flank:0xa9b79a,belly:0xff5a1a,fin:0xf04a18,edge:0xfff6e6,dark:[0,0],bright:[.62,0xffd9c0],halo:0xa9b79a,silver:.22,rows:74},
  urridi: {back:0x5a4418,flank:0xdba23a,belly:0xf6d27a,fin:0xb0761f,edge:0xf3dc9a,dark:[.55,0x1c1408],bright:[.30,0xd42a12],halo:0xf3d9a0,silver:.2,rows:62},
  lax:    {back:0x2b5068,flank:0xd3dfe4,belly:0xf5f8f7,fin:0x2c4251,edge:0x6f8792,dark:[.34,0x0e151b],bright:[0,0],halo:0xd3dfe4,silver:.72,rows:70},
  sili:   {back:0x39502f,flank:0xa9bfae,belly:0xe8efe6,fin:0x9fb0a0,edge:0xc8d4c8,dark:[.3,0x26331f],bright:[0,0],halo:0xa9bfae,silver:.6,rows:26},
}

const half=11, around=2*half, hinge=5
/** Where the jaw turns: metres of the body behind the nose, and below the middle line. */
const hingeU=.115
/** part: what it is (0 skin, 1 fin, 2 eye, 3 mouth), how much it follows the jaw, how far out on a fin, and which side a paired fin is on. */
export function fishGeometry(kind:Species='lax') {
  const plan=salmonid, hook=kind==='lax'?.25:0
  const position:number[]=[], skin:number[]=[], part:number[]=[], index:number[]=[]
  const put=(x:number,y:number,z:number,u:number,v:number,...p:[number,number,number,number])=>{
    position.push(x,y,z)
    skin.push(u,v)
    part.push(...p)
    return position.length/3-1
  }
  const outline=(u:number):readonly [number,number,number]=>{
    let i=1
    while(i<plan.length-1&&plan[i][0]<u)i++
    const a=plan[i-1], b=plan[i], t=Math.max(0,Math.min(1,(u-a[0])/(b[0]-a[0])))
    return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t]
  }
  const ring=(row:number,k:number):[number,number,number,number,number]=>{
    const [u,up,down,wide]=plan[row], a=Math.PI*(k<=half?k:around-k)/half, s=k<=half?1:-1
    const c=Math.cos(a), w=Math.sin(a)**.92
    return [s*wide*w,(c>0?up:down)*Math.sign(c)*Math.abs(c)**.96,.5-u,u,a/Math.PI]
  }
  // Seven columns down each side lies the mouth. Before the hinge the head is two shells with a dark mouth between.
  const lip=7, jawAt=(row:number,k:number)=>{
    const u=plan[row][0], low=k>=lip&&k<=around-lip
    return !low?0:u<=hingeU?1:Math.max(0,1-(u-hingeU)/.085)*Math.min(1,Math.min(k-lip,around-lip-k)/2)
  }
  const shape=(row:number,k:number,jaw:number)=>{
    const [x,y,z,u,v]=ring(row,k)
    let up=y, out=z
    if(hook&&u<.07) {
      // A cock salmon: the lower jaw grows a small hook, the snout a beak over it.
      const tip=(1-u/.07)**2
      if(jaw)up+=hook*.03*tip
      else {out+=hook*.022*tip;up-=hook*.008*tip}
    }
    return put(x,up,out,u,v,0,jaw,0,0)
  }
  const patch=(rows:readonly [number,number],columns:readonly number[],jaw:(row:number,k:number)=>number)=>{
    const grid:number[][]=[]
    for(let row=rows[0];row<=rows[1];row++)grid.push(columns.map(k=>shape(row,(k+around)%around,jaw(row,(k+around)%around))))
    for(let r=0;r+1<grid.length;r++)for(let i=0;i+1<columns.length;i++) {
      const a=grid[r][i], b=grid[r][i+1], c=grid[r+1][i], d=grid[r+1][i+1]
      index.push(a,b,c,b,d,c)
    }
    return grid
  }
  const upper=Array.from({length:2*lip+1},(_,i)=>i-lip), lower=Array.from({length:around-2*lip+1},(_,i)=>i+lip)
  const head=patch([0,hinge],upper,()=>0), jaw=patch([0,hinge],lower,()=>1)
  patch([hinge,plan.length-1],Array.from({length:around+1},(_,i)=>i),jawAt)
  // The mouth: a palate, a floor and the dark behind them.
  const roof=(grid:number[][],left:number,right:number,rise:number,follows:number)=>grid.map((row,r)=>{
    const a=row[left], b=row[right], u=plan[r][0], at=(i:number,k:number)=>position[3*i+k]
    const copy=(i:number,v:number)=>put(at(i,0)*.94,at(i,1),at(i,2),u,v,3,follows,0,0)
    return [copy(a,0),put(0,(at(a,1)+at(b,1))/2+rise*(r+.6)/hinge,at(a,2)-.002,u,.5,3,follows,0,0),copy(b,0)]
  })
  const palate=roof(head,2*lip,0,.018,0), floor=roof(jaw,0,lower.length-1,-.012,1)
  for(const [strip,flip] of [[palate,false],[floor,true]] as const)for(let r=0;r<hinge;r++)for(let i=0;i<2;i++) {
    const a=strip[r][i], b=strip[r][i+1], c=strip[r+1][i], d=strip[r+1][i+1]
    index.push(...flip?[a,c,b,b,c,d]:[a,b,c,b,d,c])
  }
  const [p,f]=[palate[hinge],floor[hinge]]
  for(let i=0;i<2;i++)index.push(p[i],p[i+1],f[2-i],f[2-i],p[i+1],f[1-i])

  // Eyes stand a little out of the head.
  const [eu,ey]=[.077,.36], [up,,wide]=outline(eu), er=kind==='sili'?.024:.0158
  for(const s of [-1,1]) {
    const start=position.length/3, cx=s*(wide*Math.sqrt(1-ey*ey)-er*.42), cy=up*ey
    for(let j=0;j<=6;j++)for(let i=0;i<12;i++) {
      const a=j/6*Math.PI*.6, b=i/12*Math.PI*2
      put(cx+s*er*Math.cos(a),cy+er*Math.sin(a)*Math.cos(b),.5-eu+er*Math.sin(a)*Math.sin(b),i/12,j/6,2,0,0,0)
    }
    for(let j=0;j<6;j++)for(let i=0;i<12;i++) {
      const a=start+j*12+i, b=start+j*12+(i+1)%12, c=a+12, d=b+12
      index.push(...s>0?[a,c,b,b,c,d]:[a,b,c,b,d,c])
    }
  }
  // Fins: a net between the root on the body and a free edge.
  const fin=(root:(t:number)=>readonly [number,number,number],edge:(t:number)=>readonly [number,number,number],side:number,nu=8,nv=4)=>{
    const start=position.length/3
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++) {
      const t=i/nu, v=j/nv, a=root(t), b=edge(t), bow=Math.sin(Math.PI*v)*.0
      put(a[0]+(b[0]-a[0])*v+bow,a[1]+(b[1]-a[1])*v,a[2]+(b[2]-a[2])*v,t,v,1,0,v,side)
    }
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++) {
      const a=start+j*(nu+1)+i, b=a+1, c=a+nu+1, d=c+1
      index.push(a,b,c,b,d,c)
    }
  }
  const lerp=T.MathUtils.lerp, z=(u:number)=>.5-u
  const crest=(from:number,to:number,front:number,rear:number,sweep:number,over:1|-1,round=.35)=>fin(
    t=>{const u=lerp(from,to,t), o=outline(u);return [0,over*((over>0?o[0]:o[1])-.006),z(u)]},
    t=>{const u=lerp(from,to,t), o=outline(u), h=lerp(front,rear,t**.8)*(1-round*(1-t)**6);return [0,over*((over>0?o[0]:o[1])+h),z(u+sweep*(1-.35*t))]},0)
  crest(.41,.535,.074,.03,.052,1)
  crest(.70,.778,.056,.02,.045,-1)
  if(kind!=='sili')crest(.752,.77,.024,.012,.028,1,.1)
  for(const s of [1,-1]) {
    fin(t=>[s*.022,-outline(.53)[1]+.006,z(lerp(.52,.555,t))],t=>[s*lerp(.046,.03,t),-outline(.53)[1]-lerp(.045,.02,t),z(lerp(.575,.6,t))],s,4,3)
  }
  for(const s of [1,-1]) {
    const o=outline(.215), y=-o[1]*.55, x=o[2]*.86
    fin(t=>[s*x,y+lerp(.008,-.008,t),z(lerp(.205,.222,t))],t=>[s*(x+lerp(.05,.028,t)),y-lerp(.026,.05,t),z(lerp(.315,.262,t))],s*2,5,4)
  }
  const fork=kind==='sili'?.004:.042, tall=.112
  fin(t=>[0,lerp(.037,-.037,t),z(.874)],t=>{const k=Math.abs(2*t-1);return [0,lerp(tall,-tall,t)*(.9+.1*k),z(1-fork*(1-k**1.5)-.012*k**8)]},0,14,6)

  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setIndex(index)
  fastNormals(g)
  g.setAttribute('skin',new T.Float32BufferAttribute(skin,2))
  g.setAttribute('part',new T.Float32BufferAttribute(part,4))
  return g
}

const swimGLSL=/* glsl */`
  attribute vec2 skin;
  attribute vec4 part;
  attribute vec4 swim;   // phase, beat 0..1, bend, jaw 0..1
  attribute vec4 live;   // gill 0..1, fins 0..1, a lot of its own, how it flashes
  varying vec2 vSkin;
  varying vec4 vPart;
  varying vec3 vLive;
  varying vec3 vBody;
  void fishShape(inout vec3 p,inout vec3 n) {
    float u=.5-p.z;
    if(part.y>0.) {
      float a=-.66*swim.w*part.y;
      vec2 h=vec2(.385,-.0185), q=vec2(p.z,p.y)-h;
      float c=cos(a), s=sin(a);
      q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
      p.z=q.x+h.x; p.y=q.y+h.y;
      n.zy=vec2(c*n.z-s*n.y,s*n.z+c*n.y);
    } else if(part.x<.5&&u<.115) p.y+=.012*swim.w*(1.-u/.115);
    if(part.x<.5) {
      float cover=smoothstep(.125,.165,u)*(1.-smoothstep(.200,.212,u))*smoothstep(.034,.0,abs(p.y+.012));
      p.x+=sign(p.x)*(.0035+.017*live.x)*cover;
    }
    if(part.z>0.) {
      float lag=part.z*1.7;
      if(abs(part.w)<.5) p.x+=part.z*(.008+.05*swim.y)*sin(swim.x-6.2*u-lag);
      else {
        float beat=sin(swim.x*.62+part.w*1.3-lag);
        p.y+=part.z*(.022*beat+.03*(live.y-.5));
        p.x+=sign(part.w)*part.z*(.026*live.y+.010*beat-.012);
      }
    }
    float reach=.11+.89*u*u, phase=swim.x-5.3*u;
    float off=swim.y*.105*reach*sin(phase)+swim.z*(u-.34)*(u-.34);
    float slope=swim.y*.105*(1.78*u*sin(phase)-5.3*reach*cos(phase))+2.*swim.z*(u-.34);
    float k=inversesqrt(1.+slope*slope);
    vec2 across=vec2(k,slope*k);
    p.z+=p.x*across.y;
    p.x=off+p.x*across.x;
    n=vec3(n.x*across.x-n.z*across.y,n.y,n.x*across.y+n.z*across.x);
  }
`
const skinGLSL=/* glsl */`
  varying vec2 vSkin;
  varying vec4 vPart;
  varying vec3 vLive;
  varying vec3 vBody;
  uniform vec3 skinBack, skinFlank, skinBelly, skinFin, skinEdge, skinDark, skinBright, skinHalo;
  uniform vec4 skinPlan; // dark share, bright share, silver, rows
  float fishGloss, fishSilver;
  vec2 fishTilt;
  // One scale: how far in from its edge, and its own number.
  vec3 fishScale(vec2 at) {
    vec2 g=at; float row=floor(g.x);
    g.y+=.5*mod(row,2.);
    vec2 cell=vec2(row,floor(g.y)), f=vec2(fract(g.x),fract(g.y)-.5);
    // The scale before it lies over this one with a round edge.
    float over=f.x-.62+1.25*f.y*f.y;
    if(over<0.) { cell.x-=1.; f.x+=1.; cell.y=floor(at.y+.5*mod(cell.x,2.)); }
    return vec3(over<0.?1.+over*.6:over,cell.x,cell.y);
  }
  vec2 fishSpots(vec2 at,float share,float big,float seed) {
    vec2 cell=floor(at), f=fract(at); float best=0., ring=0.;
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) {
      vec2 c=cell+vec2(float(i),float(j));
      float lot=wetHash(c+seed);
      if(lot>share) continue;
      vec2 o=vec2(wetHash(c*1.7+seed+3.1),wetHash(c*2.3+seed+7.7))*.62+.19;
      float d=length((vec2(float(i),float(j))+o-f)*vec2(1.,1.12)), r=big*(.6+.7*wetHash(c+seed+11.));
      best=max(best,1.-smoothstep(r*.78,r,d));
      ring=max(ring,1.-smoothstep(r*1.25,r*1.75,d));
    }
    return vec2(best,ring);
  }
  vec3 fishSkin() {
    float u=vSkin.x, v=vSkin.y;
    fishTilt=vec2(0.);
    fishGloss=.55; fishSilver=.05;
    if(vPart.x>2.5) { fishGloss=.2; return mix(vec3(.42,.07,.06),vec3(.035,.008,.01),smoothstep(.0,.11,u)); }
    if(vPart.x>1.5) {
      // Gold iris, a pupil with a point to the nose, a dark rim.
      vec2 e=v*vec2(sin(u*6.2832),cos(u*6.2832));
      float pupil=length(e-vec2(.05*e.x,0.));
      vec3 c=mix(vec3(.004),mix(vec3(.78,.50,.12),vec3(1.,.82,.36),smoothstep(.9,.45,v)),smoothstep(.44,.50,pupil));
      c=mix(c,vec3(.02,.02,.016),smoothstep(.80,.92,v));
      fishGloss=2.6; fishSilver=.10;
      return c;
    }
    if(vPart.x>.5) {
      float ray=.5+.5*cos(u*6.2832*11.);
      vec3 c=mix(skinFin*.62,skinFin,ray)*(1.05-.35*vPart.z);
      float lead=vPart.w==0.&&u<.09?1.:abs(vPart.w)>.5&&u<.16?1.:0.;
      c=mix(c,skinEdge,max(lead*smoothstep(.1,.3,vPart.z),.55*smoothstep(.9,.97,vPart.z)));
      fishGloss=.25; fishSilver=.04;
      return c;
    }
    float lot=vLive.z;
    float wobble=.05*(wetNoise(vec2(u*21.,v*6.)+lot*9.)-.5);
    vec3 c=mix(skinBack,skinFlank,smoothstep(.20,.46,v+wobble));
    c=mix(c,skinBelly,smoothstep(.58,.82,v+wobble*1.4));
    float body=smoothstep(.195,.225,u), shine=skinPlan.z*smoothstep(.16,.40,v)*(1.-.35*smoothstep(.8,.98,v));
    // Scales, each with a light of its own.
    float rows=skinPlan.w, columns=rows*.36;
    vec2 at=vec2((u-.2)*rows*1.16,v*columns);
    float fine=1.-smoothstep(.28,.85,max(length(fwidth(at)),0.));
    vec3 s=fishScale(at);
    float own=wetHash(s.yz+3.);
    float rim=smoothstep(.0,.2,s.x)*(1.-.45*smoothstep(.7,1.,s.x));
    c*=mix(1.,(.70+.36*rim)*(.86+.28*own),body*fine);
    fishTilt=body*fine*vec2((s.x-.45)*.42+(own-.5)*.36,(wetHash(s.yz+17.)-.5)*.44);
    // Spots above the lateral line, a few below.
    float place=body*(1.-smoothstep(.50,.72,v))+.7*(1.-body)*step(.13,u)*(1.-smoothstep(.2,.4,v));
    vec2 grid=vec2(u*24.,v*9.);
    if(skinPlan.y>0.) { vec2 b=fishSpots(grid*vec2(.9,1.),skinPlan.y,.24,5.+floor(lot*7.)); float show=body*(1.-smoothstep(.66,.8,v))*smoothstep(.16,.26,v); c=mix(c,skinHalo,b.y*.55*show); c=mix(c,skinBright,b.x*show); }
    if(skinPlan.x>0.) { vec2 d=fishSpots(grid*1.12+3.3,skinPlan.x,.25,41.+floor(lot*7.)); c=mix(c,skinHalo,d.y*.35*place); c=mix(c,skinDark,d.x*place); shine*=1.-.8*d.x*place; }
    // The gill cover's edge, the line along the side, the mouth's corner.
    float gill=1.-smoothstep(.0,.0045,abs(u-.206-.020*sin(v*3.1416)+.012));
    c=mix(c,vec3(.10,.018,.015),gill*step(.18,v)*step(v,.92)*(1.-.0));
    float line=1.-smoothstep(.004,.010,abs(v-.47+.02*sin(u*6.)));
    c*=1.-.32*line*body;
    fishSilver=shine*mix(.62,.45+1.1*own*own,body*fine)*(1.+1.4*vLive.x);
    fishGloss=.5+.9*skinPlan.z+vLive.x;
    return c;
  }
`
const names:readonly (keyof SkinPlan)[]=['back','flank','belly','fin','edge','halo']
export function fishMaterial(species:Species) {
  const plan=skins[species], own:Record<string,{value:unknown}>={
    skinDark:{value:new T.Color(plan.dark[1])},skinBright:{value:new T.Color(plan.bright[1])},
    skinPlan:{value:new T.Vector4(plan.dark[0],plan.bright[0],plan.silver,plan.rows)}}
  for(const n of names)own['skin'+n[0].toUpperCase()+n.slice(1)]={value:new T.Color(plan[n] as number)}
  const material=new T.MeshStandardMaterial({roughness:.3,metalness:0,side:T.DoubleSide})
  material.name='Fish | '+species
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,own)
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+swimGLSL)
      .replace('#include <beginnormal_vertex>',`
        vec3 fishAt=position, objectNormal=normal;
        vBody=position; vSkin=skin; vPart=part; vLive=vec3(live.w,live.y,live.z);
        fishShape(fishAt,objectNormal);`)
      .replace('#include <begin_vertex>','vec3 transformed=fishAt;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','diffuseColor.rgb=fishSkin();')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=vPart.x>1.5&&vPart.x<2.5?.04:mix(.36,.17,min(1.,fishSilver));')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor=min(.45,fishSilver*.45);')
      .replace('#include <normal_fragment_maps>',`{
        vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition);
        vec2 s0=dFdx(vBody.zy), s1=dFdy(vBody.zy);
        vec3 alongU=normalize(q0*s1.y-q1*s0.y+1e-9), alongV=normalize(q1*s0.x-q0*s1.x+1e-9);
        float turn=sign(s0.x*s1.y-s0.y*s1.x);
        if(vPart.x<.5) normal=normalize(normal-turn*(alongU*fishTilt.x+alongV*fishTilt.y)*.55);
      }`)
  }
  material.customProgramCacheKey=()=>'fish'
  wetted(material,{key:'fish',gloss:'fishGloss',silver:'fishSilver',veil:'wetOver'})
  // The skin borrows the noise of the water, which wetted has just put above main().
  const patch=material.onBeforeCompile
  material.onBeforeCompile=function(shader,renderer) {
    patch.call(this,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',skinGLSL+'\nvoid main() {')
  }
  return material
}

export interface FishPose {
  phase:number, beat:number, bend:number, jaw:number
  gill:number, fins:number, lot:number, flash:number
}
export const restPose=():FishPose=>({phase:0,beat:.2,bend:0,jaw:0,gill:.2,fins:.5,lot:0,flash:0})
/** Every fish of one species in one draw. */
export class Shoal {
  readonly mesh:T.InstancedMesh
  private readonly swim:T.InstancedBufferAttribute
  private readonly live:T.InstancedBufferAttribute
  private used=0
  constructor(readonly species:Species,readonly room:number) {
    const g=fishGeometry(species)
    this.swim=new T.InstancedBufferAttribute(new Float32Array(room*4),4)
    this.live=new T.InstancedBufferAttribute(new Float32Array(room*4),4)
    this.swim.setUsage(T.DynamicDrawUsage)
    this.live.setUsage(T.DynamicDrawUsage)
    g.setAttribute('swim',this.swim)
    g.setAttribute('live',this.live)
    this.mesh=new T.InstancedMesh(g,fishMaterial(species),room)
    this.mesh.name='Fish | '+species
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.renderOrder=3
  }
  begin() { this.used=0 }
  add(matrix:T.Matrix4,p:FishPose) {
    if(this.used>=this.room)return
    const i=this.used++
    this.mesh.setMatrixAt(i,matrix)
    this.swim.setXYZW(i,p.phase,p.beat,p.bend,p.jaw)
    this.live.setXYZW(i,p.gill,p.fins,p.lot,p.flash)
  }
  end() {
    this.mesh.count=this.used
    this.mesh.visible=this.used>0
    if(!this.used)return
    this.mesh.instanceMatrix.needsUpdate=this.swim.needsUpdate=this.live.needsUpdate=true
  }
}
