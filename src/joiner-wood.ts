import * as T from 'three'

// Sawn wood. Every board of a building site in one draw: planks, beams, laths,
// shingles, chips. A board is not a box with a picture on it: it is a piece cut
// out of a trunk, and the shader knows where in the trunk. So the rings run
// through it, a knot comes out again on the other side, the end shows round
// rings, and wherever somebody saws, the new end is the true inside.
//
//   const timber=new Timber(600); root.add(timber.mesh)
//   const b=timber.board({size:[2.4,.14,.03], kind:'pine'})   // length, width, thickness in metres
//   b.at.set(..); b.turn.copy(..); b.moved()
//   const rest=b.saw(.7)                                      // cut .7 m from its left end; rest is the piece on the right
//   b.bend=.4                                                 // curvature, 1/m: it bends over its flat side
//   b.paint(0xd51c29,.8)
//   timber.flush()                                            // once a frame
//
// A wall or half a roof that is carried, raised and painted is one solid piece:
//
//   const wall=solid(planks,solidWood(),'Wall'); root.add(wall)   // planks: size, place, turn, kind of each board
//   new Coat([{mesh:wall}],{dirt:[noDirt],paint:true})            // it takes a roller: the grain stays to be seen

export type WoodKind='pine'|'larch'|'driftwood'|'birch'|'tarred'
const kinds:readonly WoodKind[]=['pine','larch','driftwood','birch','tarred']
export interface BoardSpec {
  size:readonly [length:number,width:number,thickness:number]
  kind?:WoodKind
  at?:readonly [number,number,number]
  seed?:number
  tint?:number
  coat?:number
}

/** A box with rounded edges whose rounding keeps its width whatever the size: position is the corner, inset how it draws back. */
function boardCorners(along:number) {
  const p:number[]=[], n:number[]=[], inset:number[]=[], index:number[]=[]
  // Round the section: each side owns two corners, so the narrow strip between two sides shades round.
  const ring:readonly (readonly [y:number,z:number,iy:number,iz:number,ny:number,nz:number])[]=[
    [.5,-.5,0,-1,1,0],[.5,.5,0,1,1,0],[.5,.5,1,0,0,1],[-.5,.5,-1,0,0,1],[-.5,.5,0,1,-1,0],[-.5,-.5,0,-1,-1,0],[-.5,-.5,-1,0,0,-1],[.5,-.5,1,0,0,-1]]
  const row=(x:number,ix:number,cap=0)=>{for(const [y,z,iy,iz,ny,nz] of ring){p.push(x,y,z);inset.push(ix,cap?Math.sign(y):iy,cap?Math.sign(z):iz);n.push(cap,cap?0:ny,cap?0:nz)}}
  for(let i=0;i<=along;i++)row(i/along-.5,i===0?-1:i===along?1:0)
  for(let i=0;i<along;i++)for(let k=0;k<8;k++){const a=i*8+k,b=i*8+(k+1)%8;index.push(a,a+8,b,b,a+8,b+8)}
  for(const end of [-1,1]) {
    const first=p.length/3, from=end<0?0:along*8
    row(end*.5,0,end)
    for(let k=0;k<8;k++){const a=from+k,b=from+(k+1)%8,c=first+k,d=first+(k+1)%8;if(end>0)index.push(a,c,b,b,c,d);else index.push(a,b,c,b,d,c)}
    for(let k=1;k<7;k++)if(end>0)index.push(first,first+k+1,first+k);else index.push(first,first+k,first+k+1)
  }
  return {p,n,inset,index:index.map((_,i)=>index[i-i%3+[0,2,1][i%3]])}
}
function boardShape() {
  const {p,n,inset,index}=boardCorners(10), g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('inset',new T.Float32BufferAttribute(inset,3));g.setIndex(index)
  return g
}

const vertexHead=/* glsl */`
  attribute vec3 inset, aSize;
  attribute vec4 aLog, aCoat, aBend;
  vec3 boardPlace(out vec3 rest) {
    float edge=min(.0055,.16*min(aSize.y,aSize.z));
    rest=position*aSize-inset*edge;
    // It twists round its length, then bends over the flat side and over the edge.
    float a=aBend.z*rest.x, c=cos(a), s=sin(a);
    vec3 q=vec3(rest.x,c*rest.y-s*rest.z,s*rest.y+c*rest.z);
    if(abs(aBend.x)>1e-4){float u=aBend.x*q.x;q=vec3(sin(u)*(1./aBend.x-q.z),q.y,1./aBend.x-cos(u)*(1./aBend.x-q.z));}
    if(abs(aBend.y)>1e-4){float u=aBend.y*q.x;q=vec3(sin(u)*(1./aBend.y-q.y),1./aBend.y-cos(u)*(1./aBend.y-q.y),q.z);}
    return q;
  }`
const vertexNormal=/* glsl */`
  vec3 boardNormal(vec3 n,float x) {
    float a=aBend.z*x, c=cos(a), s=sin(a);
    n=vec3(n.x,c*n.y-s*n.z,s*n.y+c*n.z);
    float u=aBend.x*x;n=vec3(cos(u)*n.x-sin(u)*n.z,n.y,sin(u)*n.x+cos(u)*n.z);
    u=aBend.y*x;return vec3(cos(u)*n.x-sin(u)*n.y,sin(u)*n.x+cos(u)*n.y,n.z);
  }`

const wood=/* glsl */`
  varying vec3 vLog, vRest, vFace;
  flat varying vec3 vSize;
  flat varying vec4 vCoat, vLot;
  float wHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
  float wNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(wHash(i),wHash(i+vec3(1,0,0)),f.x),mix(wHash(i+vec3(0,1,0)),wHash(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(wHash(i+vec3(0,0,1)),wHash(i+vec3(1,0,1)),f.x),mix(wHash(i+vec3(0,1,1)),wHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
  struct Wood {vec3 tone; float rough; float height;};
  Wood woodAt() {
    Wood w; vec3 p=vLog; float kind=vLot.x, lot=vLot.y;
    // The trunk is never quite straight, and never quite round.
    float way=.016*sin(p.x*1.6+lot*20.)+.007*sin(p.x*4.3+lot*7.);
    vec2 c=p.yz+vec2(way,-.7*way);
    float r=length(c)*(1.+.05*sin(3.*atan(c.y,c.x)+lot*9.));
    // Branches: from the heart outwards, slanting up the trunk, one in every sixty centimetres or so.
    float knot=9.;
    for(int i=-1;i<=1;i++) {
      float cell=floor(p.x/.62)+float(i), h=wHash(vec3(cell,lot*91.,3.)), g=wHash(vec3(cell,lot*57.,8.));
      float a=g*6.2832, kx=(cell+.2+.6*h)*.62; vec2 d=vec2(cos(a),sin(a)); float t=dot(c,d);
      if(t>.0&&h<.82)knot=min(knot,length(vec3((p.x-kx-.22*t)*.78,c-d*t))/(.0055+.085*min(t,.22)*(.5+h)));
    }
    float bulge=exp(-.30*knot*knot);
    float slow=wNoise(p*vec3(1.1,17.,17.)+lot*31.);
    float u=(r+.013*bulge)*(150.+60.*lot)+1.3*slow, blur=fwidth(u);
    float ring=fract(u), late=smoothstep(.35,.86,ring)*(1.-smoothstep(.93,1.,ring));
    // From further off than two metres the single rings are finer than the picture: seven of them together make the grain that is left.
    float wide=blur*.9;
    late=mix(late,.36+.20*sin(u*.9+3.*slow)*(1.-smoothstep(.5,1.7,wide)),smoothstep(.10,.38,blur));
    // Fibres along the trunk, seen as streaks on the sides and as pores on the ends.
    vec3 q=p*vec3(7.,520.,520.); float fine=max(fwidth(q.y),fwidth(q.z)), fibre=mix(wNoise(q+lot*13.),.5,smoothstep(.22,.70,fine));
    vec3 q2=p*vec3(2.6,120.,120.); float fine2=max(fwidth(q2.y),fwidth(q2.z)), streak=mix(wNoise(q2+lot*5.),.5,smoothstep(.25,.80,fine2));
    vec3 pale, dark; float heart=smoothstep(.10,.03,r);
    if(kind<.5){pale=vec3(.76,.57,.345);dark=vec3(.47,.265,.115);}
    else if(kind<1.5){pale=vec3(.57,.335,.185);dark=vec3(.31,.145,.065);}
    else if(kind<2.5){pale=vec3(.45,.42,.375);dark=vec3(.23,.20,.17);}
    else if(kind<3.5){pale=vec3(.80,.66,.46);dark=vec3(.60,.42,.24);}
    else {pale=vec3(.085,.052,.032);dark=vec3(.030,.019,.013);}
    vec3 tone=mix(pale,dark,late*(.62+.25*streak));
    tone*=.86+.28*slow; tone=mix(tone,tone*vec3(.93,.80,.66),heart*.8*step(kind,1.5));
    tone*=.88+.24*fibre; tone*=.93+.14*streak;
    float knotty=smoothstep(1.12,.88,knot), rings=.5+.5*sin(min(knot,1.2)*26.);
    tone=mix(tone,mix(dark*.50,dark*.24,smoothstep(.62,.98,knot))*(.8+.4*rings*(1.-smoothstep(.4,1.4,fwidth(knot)*26.))),knotty*.92);
    tone*=1.-.35*smoothstep(2.2,1.,knot)*(1.-knotty);
    float end=smoothstep(.55,.9,abs(vFace.x)), way2=atan(c.y,c.x);
    // A cut end drinks light, and dries in cracks from the heart.
    float crack=smoothstep(.93,.985,wNoise(vec3(way2*3.4+lot*40.,lot*9.,r*9.)))*smoothstep(.004,.02,r);
    tone=mix(tone,tone*.70*(1.-.7*crack),end);
    w.height=(late*.00022-.00010*fibre-.00026*knotty+.00012*streak)*(1.-.4*end)-crack*end*.0006;
    w.rough=.70-.10*late+.12*end+.05*fibre;
    // Silvered wood has open grain.
    if(kind>1.5&&kind<2.5){float open=smoothstep(.62,.80,streak);tone*=1.-.45*open;w.height-=.0007*open;w.rough=.86;}
    if(kind>3.5){w.rough=.34+.2*streak;}
    // ---- paint: fills the grain, thin on the edges, and the brush shows
    vec3 far=vSize*.5-abs(vRest); float edge=min(min(max(far.x,far.y),max(far.x,far.z)),max(far.y,far.z));
    float much=vCoat.a;
    if(much>.003) {
      float hold=.52*wNoise(p*vec3(5.,34.,34.)+4.)+.30*fibre+.18*late, cover=smoothstep(hold-.10,hold+.06,much*1.16);
      float worn=(1.-smoothstep(.0012,.0055,edge+.004*(slow-.5)))*(1.-smoothstep(.92,1.02,much));
      cover*=1.-.85*worn;
      vec3 q3=p*vec3(3.,210.,210.); float strokes=mix(wNoise(q3+lot),.5,smoothstep(.22,.70,max(fwidth(q3.y),fwidth(q3.z))));
      tone=mix(tone,vCoat.rgb*(.90+.14*strokes+.06*late),cover);
      w.rough=mix(w.rough,.40+.10*strokes,cover);
      w.height=mix(w.height,w.height*.5+.00016*strokes+.00016,cover);
    }
    // Dirt gathers where hands and feet do not reach.
    tone*=1.-vLot.z*.55*(.4+.6*slow);
    // Wet: darker and shining.
    tone*=mix(1.,.55,vLot.w);w.rough=mix(w.rough,.16,vLot.w*.8);
    w.tone=max(tone,0.);
    return w;
  }`

const varyings='\nvarying vec3 vLog, vRest, vFace; flat varying vec3 vSize; flat varying vec4 vCoat, vLot;'
/** Adds the wood to a standard material: for the boards of a Timber, or for pieces made by solid(). */
function dress(m:T.MeshStandardMaterial,whole=false,groove=1) {
  m.onBeforeCompile=s=>{
    s.vertexShader=whole?s.vertexShader
      .replace('#include <common>','#include <common>\nattribute vec3 aRest, aFace, aSize; attribute vec4 aLog, aCoat;'+varyings)
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=aRest; vFace=aFace; vSize=aSize; vLog=aRest+aLog.xyz; vCoat=aCoat; vLot=vec4(floor(aLog.w+.001),fract(aLog.x*7.13+aLog.y*3.7+aLog.z*11.1),fract(aLog.w+.001),0.);')
    :s.vertexShader
      .replace('#include <common>','#include <common>\n'+vertexHead+vertexNormal+varyings)
      .replace('#include <beginnormal_vertex>','vec3 bRest; vec3 bPlace=boardPlace(bRest); vec3 objectNormal=boardNormal(normal,bRest.x);')
      .replace('#include <begin_vertex>','vec3 transformed=bPlace; vRest=bRest; vFace=normal; vSize=aSize; vLog=bRest+aLog.xyz; vCoat=aCoat; vLot=vec4(aLog.w<0.?-aLog.w-1.:aLog.w,fract(aLog.x*7.13+aLog.y*3.7+aLog.z*11.1),0.,aBend.w); vLot.x=floor(vLot.x+.001); vLot.z=fract(aLog.w+.001)*1.;')
    // What a coat of paint lays over it (coat.ts, just before the light) keeps the rings and the knots below.
    if(whole)s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        material.diffuseColor*=mix(1.,clamp(.72+.62*dot(grown.tone,vec3(.3333)),.70,1.10),smoothstep(.02,.12,distance(diffuseColor.rgb,bareWood)));`)
    s.fragmentShader=s.fragmentShader
      .replace('#include <common>','#include <common>\n'+wood)
      .replace('#include <color_fragment>','#include <color_fragment>\nWood grown=woodAt(); diffuseColor.rgb*=grown.tone;'+(groove<1?` if(vCoat.a<.5&&abs(vFace.y)>.5)diffuseColor.rgb*=${groove.toFixed(2)};`:'')+' vec3 bareWood=diffuseColor.rgb;')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*grown.rough;')
      .replace('#include <normal_fragment_maps>',/* glsl */`#include <normal_fragment_maps>
        { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); float near=1.-smoothstep(3.,9.,length(vViewPosition)); vec2 dh=vec2(dFdx(grown.height),dFdy(grown.height))*near;
          vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(abs(det)*normal-g*1.15); }`)
  }
  m.customProgramCacheKey=()=>whole?'joiner wood, solid 1 '+groove:'joiner wood 2'
  return m
}

// ---------- pieces that stay together
export interface Plank {
  /** Metres: length along its own x, width along y, thickness along z. */
  size:readonly [length:number,width:number,thickness:number]
  at:readonly [number,number,number]
  /** Radians round x, y and z, y first. */
  turn?:readonly [number,number,number]
  kind?:WoodKind
  tint?:number
  coat?:number
  /** Its right end is cut on the slant: so many metres longer for each metre up its width. */
  rake?:number
}
/** Wood for solid(). A piece that takes a Coat needs one of its own. groove: how light it is in the gaps between the boards, where the sky hardly comes. */
export function solidWood(groove=1) {
  const m=dress(new T.MeshStandardMaterial({roughness:1,metalness:0}),true,groove)
  m.name='Solid wood'
  return m
}
/** Boards that are nailed together for good: one shape and one draw, carried and raised as one thing. */
export function solid(planks:readonly Plank[],material:T.MeshStandardMaterial,name:string,seed=1) {
  const shape=boardCorners(1), n=shape.p.length/3, many=planks.length*n, index:number[]=[]
  const make=(size:number)=>new Float32Array(many*size), place=make(3), normal=make(3), rest=make(3), face=make(3), size=make(3), log=make(4), coat=make(4)
  const p=new T.Vector3(), q=new T.Quaternion(), e=new T.Euler(), c=new T.Color()
  planks.forEach((b,k)=>{
    const [long,wide,thick]=b.size, edge=Math.min(.0055,.16*Math.min(wide,thick)), lot=seed*37+k*3, rake=b.rake??0, first=k*n
    q.setFromEuler(e.set(...((b.turn??[0,0,0]) as [number,number,number]),'YXZ'))
    c.set(b.tint??0xffffff)
    for(let i=0;i<n;i++) {
      const at=first+i, x=shape.p[3*i], right=x>0
      p.set(x*long-shape.inset[3*i]*edge,shape.p[3*i+1]*wide-shape.inset[3*i+1]*edge,shape.p[3*i+2]*thick-shape.inset[3*i+2]*edge)
      if(right)p.x+=rake*p.y
      p.toArray(rest,3*at);p.applyQuaternion(q);p.x+=b.at[0];p.y+=b.at[1];p.z+=b.at[2];p.toArray(place,3*at)
      p.set(shape.n[3*i],shape.n[3*i+1],shape.n[3*i+2]);p.toArray(face,3*at)
      if(right&&p.x>.5)p.set(1,-rake,0).normalize()
      p.applyQuaternion(q).toArray(normal,3*at)
      size.set([long,wide,thick],3*at)
      log.set([40*scramble(lot),(.05+.13*scramble(lot+.3))*(scramble(lot+.7)<.5?-1:1),(scramble(lot+.5)-.5)*.16,kinds.indexOf(b.kind??'pine')],4*at)
      coat.set([c.r,c.g,c.b,b.coat??(b.tint===undefined?0:1)],4*at)
    }
    for(const i of shape.index)index.push(first+i)
  })
  const g=new T.BufferGeometry(), set=(id:string,a:Float32Array,k:number)=>g.setAttribute(id,new T.BufferAttribute(a,k))
  set('position',place,3);set('normal',normal,3);set('aRest',rest,3);set('aFace',face,3);set('aSize',size,3);set('aLog',log,4);set('aCoat',coat,4)
  g.setIndex(index)
  const mesh=new T.Mesh(g,material)
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

export class Board {
  readonly at=new T.Vector3()
  readonly turn=new T.Quaternion()
  readonly size=new T.Vector3()
  /** Where in the trunk its middle was. */
  readonly log=new T.Vector3()
  readonly colour=new T.Color(1,1,1)
  coat=0
  /** Over the flat side, over the edge (1/m) and round its length (rad/m). */
  bend=0
  edgeBend=0
  twist=0
  wet=0
  /** 0 clean to .9 trodden and dusty. */
  dirt=0
  shown=true
  constructor(private readonly timber:Timber,readonly index:number,public kind:number) {}
  moved() {this.timber.touch(this.index);return this}
  put(x:number,y:number,z:number) {this.at.set(x,y,z);return this.moved()}
  show(on:boolean) {if(on!==this.shown){this.shown=on;this.moved()}return this}
  paint(tint:number,much=1) {this.colour.set(tint);this.coat=much;return this.moved()}
  /** The world place of a place in the board, straight or bent. */
  place(x:number,y:number,z:number,out:T.Vector3) {
    if(Math.abs(this.bend)>1e-4) {const u=this.bend*x, r=1/this.bend;out.set(Math.sin(u)*(r-z),y,r-Math.cos(u)*(r-z))}
    else out.set(x,y,z)
    return out.applyQuaternion(this.turn).add(this.at)
  }
  /** Cuts it at that many metres from its left end, less a saw's width. This one keeps the left part; the right part comes back. */
  saw(from:number,kerf=.004):Board|undefined {
    const long=this.size.x, a=from-kerf/2, b=long-from-kerf/2
    if(a<.004||b<.004)return
    const rest=this.timber.board({size:[b,this.size.y,this.size.z],seed:0})
    rest.kind=this.kind;rest.turn.copy(this.turn);rest.colour.copy(this.colour);rest.coat=this.coat;rest.wet=this.wet;rest.dirt=this.dirt
    const mid=-long/2, x=v.set(1,0,0).applyQuaternion(this.turn), at=this.at.clone(), log=this.log.clone()
    rest.at.copy(at).addScaledVector(x,mid+from+kerf/2+b/2);rest.log.copy(log).setX(log.x+mid+from+kerf/2+b/2)
    this.at.addScaledVector(x,mid+a/2);this.log.x+=mid+a/2;this.size.x=a
    this.moved();rest.moved()
    return rest
  }
  gone() {this.timber.release(this)}
}
const v=new T.Vector3(), m4=new T.Matrix4(), one=new T.Vector3(1,1,1), none=new T.Matrix4().makeScale(0,0,0)
const scramble=(n:number)=>{const s=Math.sin(n*127.1+11.7)*43758.5453;return s-Math.floor(s)}

export class Timber {
  readonly mesh:T.InstancedMesh<T.InstancedBufferGeometry,T.MeshStandardMaterial>
  private readonly boards:(Board|undefined)[]
  private readonly free:number[]=[]
  private readonly stale=new Set<number>()
  private readonly sizes:T.InstancedBufferAttribute
  private readonly logs:T.InstancedBufferAttribute
  private readonly coats:T.InstancedBufferAttribute
  private readonly bends:T.InstancedBufferAttribute
  private top=0
  private seeds=1
  constructor(readonly room=512,shadow=true) {
    const g=boardShape()
    const extra=(name:string,n:number)=>{const a=new T.InstancedBufferAttribute(new Float32Array(room*n),n);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a}
    this.sizes=extra('aSize',3);this.logs=extra('aLog',4);this.coats=extra('aCoat',4);this.bends=extra('aBend',4)
    const material=dress(new T.MeshStandardMaterial({roughness:1,metalness:0}))
    material.name='Sawn wood'
    this.mesh=new T.InstancedMesh(g,material,room)
    this.mesh.name='Timber';this.mesh.frustumCulled=false;this.mesh.castShadow=shadow;this.mesh.receiveShadow=true
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const shade=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    shade.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+vertexHead).replace('#include <begin_vertex>','vec3 bRest; vec3 transformed=boardPlace(bRest);')}
    shade.customProgramCacheKey=()=>'joiner wood shade 1'
    this.mesh.customDepthMaterial=shade
    this.boards=new Array(room)
    this.mesh.count=0
  }
  board({size,kind='pine',at,seed,tint,coat=tint===undefined?0:1}:BoardSpec):Board {
    const i=this.free.pop()??this.top++
    if(i>=this.room)throw Error('No more room for boards: '+this.room)
    const b=new Board(this,i,kinds.indexOf(kind)), n=seed??++this.seeds
    b.size.set(...(size as [number,number,number]))
    // Mostly sawn beside the heart, now and then through it.
    b.log.set(40*scramble(n),(.05+.13*scramble(n+.3))*(scramble(n+.7)<.5?-1:1),(scramble(n+.5)-.5)*.16)
    if(at)b.at.set(...(at as [number,number,number]))
    if(tint!==undefined)b.colour.set(tint)
    b.coat=coat
    this.boards[i]=b
    this.stale.add(i)
    this.mesh.count=Math.max(this.mesh.count,i+1)
    return b
  }
  touch(i:number) {this.stale.add(i)}
  release(b:Board) {
    if(this.boards[b.index]!==b)return
    this.boards[b.index]=undefined;this.free.push(b.index);this.stale.add(b.index)
  }
  get many() {return this.top-this.free.length}
  flush() {
    if(!this.stale.size)return
    const {mesh,sizes,logs,coats,bends}=this
    for(const i of this.stale) {
      const b=this.boards[i]
      if(!b||!b.shown){mesh.setMatrixAt(i,none);sizes.setXYZ(i,0,0,0);continue}
      mesh.setMatrixAt(i,m4.compose(b.at,b.turn,one))
      sizes.setXYZ(i,b.size.x,b.size.y,b.size.z)
      logs.setXYZW(i,b.log.x,b.log.y,b.log.z,b.kind+Math.min(.95,Math.max(0,b.dirt)))
      coats.setXYZW(i,b.colour.r,b.colour.g,b.colour.b,b.coat)
      bends.setXYZW(i,b.bend,b.edgeBend,b.twist,b.wet)
    }
    this.stale.clear()
    mesh.instanceMatrix.needsUpdate=sizes.needsUpdate=logs.needsUpdate=coats.needsUpdate=bends.needsUpdate=true
  }
  dispose() {this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.customDepthMaterial?.dispose();this.mesh.dispose()}
}
