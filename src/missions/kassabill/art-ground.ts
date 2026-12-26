import * as T from 'three'
import { fastNormals } from '../../fast-normals'
import { dressGround, hasMaterial, layerOf } from '../../material-library'
import { apron, type Carve } from './carve'
import { covers, smooth, type Course, type Cover } from './course'
import { dice } from './kit'

// The run itself, as the hill wears it: packed snow, scree, wheel ruts in the
// gravel, trodden turf and mud, laid over each other with the real grounds of
// the library. Tufts and flowers stand along both edges and whip by.

const plain:Record<Cover,number>={snow:0xe9eff4,scree:0x77736c,gravel:0x8f7f68,turf:0x5c7a34,mud:0x54422f,hay:0xb79a4e,planks:0xa88a62,stubble:0x9c9147}
/** Where each cover's weight is kept in the two attributes. */
const slot:Partial<Record<Cover,number>>={snow:0,scree:1,gravel:2,turf:3,mud:4,stubble:5,hay:5}

export function groundMaterial() {
  const real=hasMaterial('gravel-loose')&&hasMaterial('snow')
  const m=new T.MeshStandardMaterial({roughness:1,metalness:0,vertexColors:!real})
  m.name='Kassabill ground'
  if(!real)return m
  m.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 wearA; attribute vec4 wearB; varying vec4 vWearA; varying vec4 vWearB;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvWearA=wearA; vWearB=wearB;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vWearA; varying vec4 vWearB;')
  }
  const lay=(id:Parameters<typeof layerOf>[0],w:string,soft:string,tint='vec3(1.)')=>`
    if(${w}>.02) {
      Ground h=ground(${layerOf(id)},at.xz,dx.xz,dy.xz);
      h.colour*=${tint};
      if(sum<=0.){g=h;sum=${w};} else {sum+=${w};g=groundMix(g,h,${w}/sum,${soft});}
    }`
  return dressGround(m,'gravel-loose',{code:`
    float sum=0.;
    // wearB: mud, dry grass, how far over the rim, metres to the right.
    float over=vWearB.z, side=vWearB.w;
    vec2 cell=at.xz*.9;
    float n=fract(sin(dot(floor(cell),vec2(12.9898,78.233)))*43758.5453), n2=.5+.5*sin(at.x*1.7+sin(at.z*1.3)*2.)*sin(at.z*1.9);
    if(over>.45&&over>.5+.5*mix(n2,fract(sin(dot(floor(at.xz*7.),vec2(39.34,11.13)))*24634.6345),.45))discard;
    // A track worn by sheep and carts: bare in the middle, grass where nobody treads, dry and damp patches.
    float broad=.5+.5*sin(at.x*.083+1.7*sin(at.z*.061))*sin(at.z*.097+at.x*.021);
    float trod=1.-smoothstep(1.7,3.7,abs(side+.5*sin(at.x*.07+at.z*.09))+(n2-.5)*1.7+(broad-.5)*1.5);
    float mane=smoothstep(.5,.1,abs(side+.35*sin(at.x*.11+at.z*.07)))*smoothstep(.35,.75,n2+.3*broad);
    float bareness=clamp(trod*(1.-.75*mane),0.,1.);
    float stony=vWearA.z*bareness, green=vWearA.w+vWearA.z*(1.-bareness);
    ${lay('snow','vWearA.x','.03')}
    ${lay('scree','vWearA.y','.05')}
    ${lay('gravel-loose','stony','.05','mix(vec3(1.12,1.02,.86),vec3(.86,.78,.66),broad)')}
    ${lay('turf','green','.05','mix(vec3(1.44,1.13,1.3),vec3(1.06,.94,.96),broad)')}
    ${lay('mud','vWearB.x','.04','vec3(1.28,1.12,.8)')}
    ${lay('stubble','vWearB.y','.05','vec3(1.); h.colour=mix(vec3(dot(h.colour,vec3(.3,.55,.15))),h.colour,.60)*mix(vec3(1.62,1.42,1.12),vec3(1.24,1.12,.90),smoothstep(.3,.7,.5+.5*sin(side*1.9+.4*sin(at.z*.05))))')}
    // Two ruts and the crown between them, worn by a hundred years of carts and sheep.
    float wave=.35*sin(at.x*.11+at.z*.07), rut=exp(-pow((abs(side+wave)-.82)/.34,2.));
    float bare=1.-smoothstep(2.4,5.2,abs(side+wave)+n2*.8);
    g.colour*=1.-.22*rut*(1.-vWearA.x*.55);
    g.colour*=mix(1.,.93,bare);
    if(vWearA.x>.3)g.colour*=mix(vec3(1.),vec3(.8,.89,1.),rut*.8);
    up=groundNormal(up,vec3(1.,0.,0.),vec3(0.,0.,1.),g.slope);`})
}

/** Snow that is melting away: over the last metres of a patch it thins to nothing, in tongues and holes, and the heath shows through. */
export function oldSnowMaterial() {
  const m=groundMaterial(), before=m.onBeforeCompile, key=m.customProgramCacheKey.bind(m)
  m.name='Kassabill old snow';m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-4;m.polygonOffsetUnits=-8
  m.onBeforeCompile=function(shader,renderer) {
    before.call(this,shader,renderer)
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float thin; varying vec3 vThin;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvThin=vec3(position.xz,thin);')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vThin;
      float meltDice(vec2 p) {return fract(sin(dot(mod(p,289.),vec2(12.9898,78.233)))*43758.5453);}
      float meltLump(vec2 p) {vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(meltDice(i),meltDice(i+vec2(1.,0.)),f.x),mix(meltDice(i+vec2(0.,1.)),meltDice(i+1.),f.x),f.y);}`)
      .replace('#include <opaque_fragment>',`
      float left=1.-vThin.z+.42*(meltLump(vThin.xy*.45)-.5)+.34*(meltLump(vThin.xy*1.9)-.5);
      diffuseColor.a*=smoothstep(.12,.62,left)*smoothstep(0.,.18,1.-vThin.z);
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey=()=>key()+'|melting'
  return m
}

const step=1.5
export function layGround(course:Course,carve:Carve,material:T.Material) {
  const root=new T.Group(), {barn,turf}=course
  root.name='Kassabill run'
  const breaks=[...course.gaps.map(g=>[g.from,g.to] as const),[barn.from-.6,barn.to-.4] as const,[turf.to-.02,turf.to+.6] as const].sort((a,b)=>a[0]-b[0])
  const spans:[number,number][]=[]
  let from=course.towerFoot-7
  for(const [a,b] of breaks) {spans.push([from,a]);from=b}
  spans.push([from,course.length-1])
  const across=[0,.34,.68,1], banks=[.2,.42,.64,.84,1], outs=[.18,.4,.66,1]
  const lanes:((half:number,run:number)=>[number,number])[]=[]
  for(const k of [...outs].reverse())lanes.push((h,r)=>[-(h+r+k*apron),k])
  for(const k of [...banks].reverse())lanes.push((h,r)=>[-(h+k*r),0])
  for(const k of [...across].reverse())lanes.push(h=>[-k*h,0])
  for(const k of across.slice(1))lanes.push(h=>[k*h,0])
  for(const k of banks)lanes.push((h,r)=>[h+k*r,0])
  for(const k of outs)lanes.push((h,r)=>[h+r+k*apron,k])
  const wide=lanes.length, tint=new T.Color(), spot={x:0,y:0,z:0}, wave=(x:number,z:number)=>.5+.5*Math.sin(x*.21+Math.sin(z*.17)*2)*Math.sin(z*.19+1.3)
  for(const [a,b] of spans) {
    const pieces=Math.max(1,Math.round((b-a)/90))
    for(let k=0;k<pieces;k++) {
      const s0=a+(b-a)*k/pieces, s1=a+(b-a)*(k+1)/pieces, rows=Math.max(1,Math.ceil((s1-s0)/step)), shut0=k===0, shut1=k===pieces-1
      const list:number[]=[]
      if(shut0&&a>course.towerFoot)list.push(-1)
      for(let j=0;j<=rows;j++)list.push(s0+(s1-s0)*j/rows)
      if(shut1)list.push(-2)
      const n=list.length*wide, position=new Float32Array(n*3), wearA=new Float32Array(n*4), wearB=new Float32Array(n*4), colour=new Float32Array(n*3), index:number[]=[]
      list.forEach((value,j)=>{
        const face=value<0, s=face?(value===-1?s0-(course.gapAt(s0-1)?3.6:0):s1):value, i=Math.max(0,Math.min(course.length,Math.round(s)))
        const half=course.width(s), run=course.edge(s)-half
        lanes.forEach((lane,q)=>{
          const [d,out]=lane(half,run), v=j*wide+q
          course.spot(s,d,spot)
          // The gap itself asks the open hill; its lip belongs to the run.
          const edge=half+run
          let y=course.middle(Math.min(Math.max(s,s0+(shut0?.05:0)),s1))+course.rise(Math.max(s,s0),Math.max(-edge,Math.min(edge,d)))
          const hill=carve.base(spot.x,spot.z)
          if(out)y+=(hill-.35-y)*smooth(out,0,1)
          if(face)y=value===-1&&course.gapAt(s0-1)?hill-.25:Math.min(y,hill-.6)
          position.set([spot.x,y+(out||face?0:.05*wave(spot.x*3,spot.z*3)-.025),spot.z],3*v)
          // What lies here: the floor in the middle, the bank's own on its sides, and the hill beyond.
          const w=new Array(6).fill(0), floor=covers[course.floor[i]], bank=covers[course.bank[i]], high=spot.y>330
          const side=smooth(Math.abs(d)+(wave(spot.x,spot.z)-.5)*2.4,half-.6,half+1.4)
          let fl=0;for(const o of [-6,-3,0,3,6]) {const c=covers[course.floor[Math.max(0,Math.min(course.length,i+o))]];w[slot[c]??2]+=(1-side)*.2;fl++}
          w[slot[bank]??3]+=side*(1-smooth(out,.05,.5));w[high?1:3]+=side*smooth(out,.05,.5)*(high?.55:1);if(high)w[3]+=side*smooth(out,.05,.5)*.45
          void fl;void floor
          wearA.set(w.slice(0,4),4*v);wearB.set([w[4],w[5],out*(high?1:.8),d],4*v)
          tint.set(plain[side>.5?bank:floor]);colour.set([tint.r,tint.g,tint.b],3*v)
        })
      })
      for(let j=0;j+1<list.length;j++)for(let q=0;q+1<wide;q++) {
        const i=j*wide+q
        index.push(i,i+1,i+wide,i+1,i+wide+1,i+wide)
      }
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(position,3))
      g.setAttribute('wearA',new T.BufferAttribute(wearA,4));g.setAttribute('wearB',new T.BufferAttribute(wearB,4));g.setAttribute('color',new T.BufferAttribute(colour,3))
      g.setIndex(index);fastNormals(g)
      const mesh=new T.Mesh(g,material)
      mesh.name='Kassabill run, metre '+Math.round(s0)
      mesh.receiveShadow=true
      root.add(mesh)
    }
  }
  return root
}

/** Snow that the summer has forgotten. It fills the hollows of the heath level and thins out over their sides; where the ground is flat or stands up there is none. */
export function layPatches(course:Course,ground:(x:number,z:number)=>number,material:T.Material,root:T.Group) {
  const roll=dice(77), position:number[]=[], wearA:number[]=[], wearB:number[]=[], colour:number[]=[], thin:number[]=[], index:number[]=[]
  for(let k=0;k<90;k++) {
    const s=course.towerFoot+roll()*(course.mark('brink')-course.towerFoot-40), side=roll()<.5?-1:1, far=course.edge(s)+13+roll()*46, r=6+roll()*12
    const c=course.spot(s,side*far), long=1.2+roll()*1.6, turn=roll()*6, rings=5, around=18, start=position.length/3
    const way=Math.atan2(course.tz[Math.round(s)],course.tx[Math.round(s)]), middle=ground(c.x,c.z)
    // How much higher the ground stands round about, on the average of eight looks and on its lowest side.
    let round=0;for(let i=0;i<8;i++)round+=ground(c.x+Math.cos(i*Math.PI/4)*r*1.3,c.z+Math.sin(i*Math.PI/4)*r*1.3)/8
    const hollow=round-middle
    if(hollow<.35)continue
    for(let j=0;j<=rings;j++)for(let i=0;i<around;i++) {
      const a=i/around*Math.PI*2, t=j/rings, rr=r*t*(1+.24*Math.sin(a*3+turn)+.13*Math.sin(a*5+turn*2))
      const u=Math.cos(a)*rr*long, v=Math.sin(a)*rr, x=c.x+u*Math.cos(way)-v*Math.sin(way), z=c.z+u*Math.sin(way)+v*Math.cos(way)
      // The hill that is drawn has larger faces than the hill one drives on, and spans its hollows: the snow lies a hand above both.
      position.push(x,ground(x,z)+Math.min(.5,.6*hollow)*(1-t*t)**2+.28,z)
      wearA.push(1,0,0,0);wearB.push(0,0,0,9);thin.push(Math.max(0,(t-Math.max(.25,1-4/r))/(1-Math.max(.25,1-4/r))));colour.push(.86,.9,.95)
      if(j<rings) {const p=start+j*around+i, q=start+j*around+(i+1)%around;index.push(p,q,p+around,q,q+around,p+around)}
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('wearA',new T.Float32BufferAttribute(wearA,4));g.setAttribute('wearB',new T.Float32BufferAttribute(wearB,4));g.setAttribute('color',new T.Float32BufferAttribute(colour,3));g.setAttribute('thin',new T.Float32BufferAttribute(thin,1))
  g.setIndex(index);fastNormals(g)
  const mesh=new T.Mesh(g,material)
  mesh.name='Kassabill snow patches';mesh.receiveShadow=true
  root.add(mesh)
}

export function grassAndStone(time:{value:number}):[T.Material,T.Material] {
  const grass=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide})
  grass.name='Kassabill verge'
  grass.onBeforeCompile=shader=>{
    shader.uniforms.vergeTime=time
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float vergeTime;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        { vec4 o=instanceMatrix[3]; float h=max(0.,position.y); transformed.xz+=h*h*(.32*sin(vergeTime*2.3+o.x*.35+o.z*.21)+.18)*vec2(.8,.5); }`)
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
  }
  const rock=new T.MeshStandardMaterial({color:0x6d6a66,roughness:.95,flatShading:true})
  rock.name='Kassabill stones'
  return [grass,rock]
}
/** Grass, flowers and stones along both edges, close to the lens. */
export function growVerge(course:Course,root:T.Group,[grass,rock]:readonly [T.Material,T.Material]) {
  const roll=dice(5), tuft=blades(roll), stone=new T.IcosahedronGeometry(1,1)
  {const p=stone.getAttribute('position');for(let i=0;i<p.count;i++){const k=.78+.3*Math.abs(Math.sin(p.getX(i)*7+p.getY(i)*5+p.getZ(i)*9));p.setXYZ(i,p.getX(i)*k,p.getY(i)*k*.62,p.getZ(i)*k)}fastNormals(stone)}
  const m=new T.Matrix4(), q=new T.Quaternion(), e=new T.Euler(), at=new T.Vector3(), size=new T.Vector3(), tint=new T.Color()
  const long=70
  for(let from=course.towerFoot;from<course.length-10;from+=long) {
    const tufts:T.Matrix4[]=[], tints:T.Color[]=[], stones:T.Matrix4[]=[]
    for(let s=from;s<Math.min(from+long,course.length-4);s+=.2) {
      if(course.gapAt(s-1)||course.gapAt(s+1)||s>course.barn.from-3&&s<course.barn.to+2)continue
      const bank=covers[course.bank[Math.round(s)]], green=bank==='turf'?1:bank==='stubble'?.75:bank==='scree'?.1:0
      for(const side of [-1,1]) {
        const far=(bank==='turf'&&roll()<.3?3.1+roll()*2:course.width(s)+.3)+roll()**1.4*(course.edge(s)-course.width(s)+3.6), d=side*far, p=course.spot(s,d), over=Math.max(0,far-course.edge(s))
        if(roll()<green) {
          const k=.55+roll()*.75
          at.set(p.x,p.y-.05-over*.05,p.z)
          tufts.push(m.compose(at,q.setFromEuler(e.set(0,roll()*6.3,0)),size.set(k*1.1,k,k*1.1)).clone())
          const dry=bank==='stubble'?.8:roll()*.5
          tints.push(tint.setRGB(.24+.3*dry,.3+.17*dry,.1+.08*dry).multiplyScalar(.75+.4*roll()).clone())
        } else if(roll()<(bank==='scree'?.32:bank==='turf'?.05:.012)) {
          const k=.09+roll()**3*.42
          at.set(p.x,p.y+k*.15,p.z)
          stones.push(m.compose(at,q.setFromEuler(e.set(roll(),roll()*6,roll())),size.set(k*1.2,k,k)).clone())
        }
      }
    }
    const lay=(g:T.BufferGeometry,mat:T.Material,list:T.Matrix4[],name:string,shades?:T.Color[])=>{
      if(!list.length)return
      const mesh=new T.InstancedMesh(g,mat,list.length)
      list.forEach((x,i)=>{mesh.setMatrixAt(i,x);if(shades)mesh.setColorAt(i,shades[i])})
      mesh.name='Kassabill '+name;mesh.receiveShadow=true
      mesh.computeBoundingSphere()
      root.add(mesh)
    }
    lay(tuft,grass,tufts,'tufts',tints);lay(stone,rock,stones,'stones')
  }
}
function blades(roll:()=>number) {
  const p:number[]=[], c:number[]=[], index:number[]=[]
  for(let i=0;i<24;i++) {
    const a=roll()*6.3, r=roll()*.26, h=.2+roll()*.36, lean=.06+roll()*.26, w=.0085+roll()*.007, b=a+roll()*2-1, x=Math.cos(a)*r, z=Math.sin(a)*r, n=p.length/3
    const px=-Math.sin(b)*w, pz=Math.cos(b)*w
    p.push(x-px,0,z-pz,x+px,0,z+pz, x-px*.7+Math.cos(b)*lean*.4,h*.6,z-pz*.7+Math.sin(b)*lean*.4, x+px*.7+Math.cos(b)*lean*.4,h*.6,z+pz*.7+Math.sin(b)*lean*.4, x+Math.cos(b)*lean,h,z+Math.sin(b)*lean)
    // A few of them carry a flower.
    const f=i===3||i===17
    for(const k of [.5,.5,.95,.95])c.push(k,k,k)
    if(f)c.push(i===3?3.2:3,i===3?2.9:2.2,i===3?5:.7)
    else c.push(1.35,1.3,1.1)
    index.push(n,n+1,n+2,n+1,n+3,n+2,n+2,n+3,n+4)
    if(f) {
      const k=p.length/3, y=h, X=x+Math.cos(b)*lean, Z=z+Math.sin(b)*lean, s=.035, col=i===3?[3.2,2.9,5]:[3,2.2,.7]
      p.push(X-s,y,Z-s,X+s,y,Z-s,X+s,y+.01,Z+s,X-s,y+.01,Z+s)
      for(let j=0;j<4;j++)c.push(...col)
      index.push(k,k+2,k+1,k,k+3,k+2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(index);fastNormals(g)
  return g
}
