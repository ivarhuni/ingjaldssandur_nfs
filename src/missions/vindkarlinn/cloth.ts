import * as T from 'three'
import { arms, chainFrom, chainLong, chainStep, girthOf, legs, rings, swell, trunk } from './body'
import type { Actor } from './acting'

// The cloth on the rings of body.ts: ripstop nylon sewn in eight gores, that
// folds where he has no air, creases on the inside of every bend, gives way in
// front of a car and lets the sun through. The graphics card lays it over the
// rings, so one drawing serves all three men in one call.

/** Texels of a man's row: two for each ring, then what the whole man has. */
const extra=2*rings, wide=extra+7
const enum E {Where,Drag,Floor,Look,Mouth,Lump0,Lump1}
const men=3

/** Numbers of the folds of cloth, once: slope along u and v, height, and how deep in a fold. It closes on itself. */
const sewn=new Map<number,T.DataTexture>()
const folds=(n:number)=>{let t=sewn.get(n);if(!t)sewn.set(n,t=crumple(n));return t}
function crumple(n:number) {
  const h=new Float32Array(n*n),data=new Uint8Array(4*n*n),tau=2*Math.PI
  let seed=77;const roll=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const waves=Array.from({length:26},(_,i)=>{const f=1+Math.floor(i/3.2),a=(roll()-.5)*2.2;return {u:Math.round(f*Math.cos(a)*1.6)||1,v:Math.round(f*Math.sin(a)*1.6),p:roll()*tau,a:1/(1+f*.75),b:roll()*tau,w:1+Math.floor(roll()*3),x:Math.floor(roll()*3)-1}})
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const u=x/n*tau,v=y/n*tau;let s=0
    // Ridges: narrow crests between wide hollows, bent by slower ones.
    for(const w of waves)s+=w.a*(1-Math.abs(Math.sin(.5*(w.u*2*u+w.v*2*v)+w.p+.55*Math.sin(w.w*v+w.x*u+w.b))))**2.4
    h[y*n+x]=s
  }
  let low=1e9,top=-1e9;for(const v of h){low=Math.min(low,v);top=Math.max(top,v)}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const at=(a:number,b:number)=>(h[(b+n)%n*n+(a+n)%n]-low)/(top-low),k=4*(y*n+x)
    data[k]=128-Math.max(-127,Math.min(127,(at(x+1,y)-at(x-1,y))*900));data[k+1]=128-Math.max(-127,Math.min(127,(at(x,y+1)-at(x,y-1))*900));data[k+2]=at(x,y)*255;data[k+3]=255
  }
  const t=new T.DataTexture(data,n,n);t.name='Vindkarlinn · folds';t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
  return t
}

/** The sewn man before the air: chain, place along it, angle and girth. */
function pattern(fine:number) {
  const chain:number[]=[],skin:number[]=[],index:number[]=[]
  let count=0
  const tube=(c:number,rows:number,round:number,part:number)=>{
    const n=chainLong[c],g=girthOf(c),L=chainStep[c],first=count
    const list:[a:number,r:number,s:number][]=[], at=(a:number)=>{const i=Math.max(0,Math.min(n-2,Math.floor(a))),u=a-i,p=(j:number)=>g[Math.max(0,Math.min(n-1,j))],p0=p(i-1),p1=p(i),p2=p(i+1),p3=p(i+2);return .5*(2*p1+(p2-p0)*u+(2*p0-5*p1+4*p2-p3)*u*u+(3*p1-p0-3*p2+p3)*u*u*u)}
    // Round ends: half a ball below the first ring and above the last.
    const cap=Math.max(3,Math.round(rows/14)),r0=g[0],r1=g[n-1],shut0=c===0||c<3,flat=c===0?.55:c<3?.35:.8
    if(shut0)for(let k=0;k<cap;k++){const q=(1-k/cap)*Math.PI/2;list.push([-Math.sin(q)*r0*flat/L,r0*Math.cos(q),k===0?1:0])}
    for(let k=0;k<=rows;k++){const a=k/rows*(n-1);list.push([a,at(a),0])}
    for(let k=1;k<=cap;k++){const q=k/cap*Math.PI/2;list.push([n-1+Math.sin(q)*r1*(c<3&&c>0?.5:.85)/L,r1*Math.cos(q),0])}
    list.forEach(([a,r],j)=>{
      const b=list[Math.min(list.length-1,j+1)],d=list[Math.max(0,j-1)],slope=(b[1]-d[1])/((b[0]-d[0])||1)
      for(let i=0;i<=round;i++){chain.push(chainFrom[c],a,i/round*2*Math.PI-Math.PI,Math.max(r,.0004));skin.push(n,L,part,Math.max(-9,Math.min(9,slope*20)));count++}
    })
    const w=round+1
    for(let j=0;j<list.length-1;j++)for(let i=0;i<round;i++){const p=first+j*w+i;index.push(p,p+1,p+w,p+1,p+w+1,p+w)}
  }
  // chain = (first ring, along s 0..1, angle at the root, across -1..1), skin = (rings, step, part, number)
  const ribbon=(c:number,angle:number,part:number,id:number,steps:number)=>{
    const first=count,n=chainLong[c]
    for(let j=0;j<=steps;j++)for(const w of [-1,0,1]){chain.push(chainFrom[c],j/steps,angle,w);skin.push(n,chainStep[c],part,id);count++}
    for(let j=0;j<steps;j++)for(let i=0;i<2;i++){const p=first+j*3+i;index.push(p,p+1,p+3,p+1,p+4,p+3)}
  }
  tube(trunk,Math.round(150*fine),Math.round(76*fine),0)
  for(const s of [0,1])tube(legs+s,Math.round(56*fine),Math.round(44*fine),1)
  for(const s of [0,1])tube(arms+s,Math.round(90*fine),Math.round(36*fine),2+s*.1)
  const hair=fine>.6?22:11
  for(let i=0;i<hair;i++)ribbon(trunk,i*2.39996,3,i,Math.round(14*Math.max(.45,fine)))
  for(const s of [0,1])for(let i=0;i<5;i++)ribbon(arms+s,(i-2)*.62+(s?1.57:-1.57),4,i+7*s,Math.round(9*Math.max(.45,fine)))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(3*count),3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(3*count).fill(1),3))
  geometry.setAttribute('chain',new T.Float32BufferAttribute(chain,4))
  geometry.setAttribute('skin',new T.Float32BufferAttribute(skin,4))
  geometry.setIndex(index)
  return geometry
}

const laying=/* glsl */`
  attribute vec4 chain, skin;
  attribute float man;
  uniform highp sampler2D men;
  uniform float seconds;
  int row;
  vec4 own(int i) { return texelFetch(men,ivec2(${extra} + i,row),0); }
  vec4 lp[4]; vec4 lf[2]; float lu, lover;
  vec3 dragged; vec4 lumpA, lumpB, under;
  float clothSoft, clothCrease, clothShort;
  void take() {
    row = int(man + .5);
    float n = skin.x - 1., a = chain.y;
    if (skin.z > 2.5) a = n;
    float c = clamp(a,0.,n);
    lover = a - c;
    float i = min(floor(c),n - 1.);
    lu = c - i;
    int b = int(chain.x + i + .5);
    lp[1] = texelFetch(men,ivec2(2*b,row),0); lp[2] = texelFetch(men,ivec2(2*b + 2,row),0);
    lp[0] = i < .5 ? 2.*lp[1] - lp[2] : texelFetch(men,ivec2(2*b - 2,row),0);
    lp[3] = i > n - 1.5 ? 2.*lp[2] - lp[1] : texelFetch(men,ivec2(2*b + 4,row),0);
    lf[0] = texelFetch(men,ivec2(2*b + 1,row),0); lf[1] = texelFetch(men,ivec2(2*b + 3,row),0);
    under = own(${E.Floor});
    dragged = own(${E.Drag}).xyz;
    lumpA = own(${E.Lump0}); lumpB = own(${E.Lump1});
  }
  vec3 around(vec3 p, vec4 lump) {
    if (lump.w <= 0.) return p;
    vec3 d = p - lump.xyz; float far = length(d), r = lump.w;
    // Under the car nothing: it stands on the ground. Over and beside it the cloth is held off.
    float push = smoothstep(r*1.55,r*.95,far);
    return far < r ? lump.xyz + d/max(far,1e-4)*r : p + d/max(far,1e-4)*push*r*.05;
  }
  // The place of the cloth at (along, angle) with radius r, all in body lengths from his middle.
  vec3 lay(float da, float ang, float r) {
    float u = lu + da, u2 = u*u, u3 = u2*u;
    vec4 p = .5*(2.*lp[1] + (lp[2] - lp[0])*u + (2.*lp[0] - 5.*lp[1] + 4.*lp[2] - lp[3])*u2 + (3.*lp[1] - lp[0] - 3.*lp[2] + lp[3])*u3);
    vec3 d = .5*((lp[2] - lp[0]).xyz + 2.*(2.*lp[0] - 5.*lp[1] + 4.*lp[2] - lp[3]).xyz*u + 3.*(3.*lp[1] - lp[0] - 3.*lp[2] + lp[3]).xyz*u2);
    vec3 k = (2.*lp[0] - 5.*lp[1] + 4.*lp[2] - lp[3]).xyz + 3.*(3.*lp[1] - lp[0] - 3.*lp[2] + lp[3]).xyz*u;
    float L = skin.y, len = max(length(d),1e-4);
    vec3 t = d/len;
    vec3 f = mix(lf[0].xyz,lf[1].xyz,u); f = normalize(f - t*dot(f,t));
    vec3 side = cross(f,t), e = f*cos(ang) + side*sin(ang);
    float soft = clamp(mix(lf[0].w,lf[1].w,u),0.,1.), along = chain.y + da;
    float shorter = clamp(1. - len/L,0.,1.);
    float inside = clamp(dot(k,e)/(L*L)*r*1.1,-1.,1.4);
    float crease = clamp(inside,0.,1.);
    // Inside of a bend it is pushed together, outside it is pulled smooth.
    r *= p.w*(1. - crease*.30*(.5 + .5*sin(along*8.4 + 1.3*sin(ang*2. + along))));
    r *= 1. + shorter*.42*sin(along*6.6 + ang*.7) - shorter*.10;
    // Without air: pleats along him, flat like a sack.
    float pleat = cos(ang*7. + 2.2*sin(along*.9 + man) + along*.4);
    r *= 1. - soft*(.16 + .20*pleat);
    r *= 1. + (.010 + .07*soft)*sin(along*2.3 - seconds*9. + 1.6*sin(ang*2. + along*.5));
    // Seams draw in a little.
    float gore = abs(fract(ang*8./6.283185 + .5) - .5);
    r *= 1. - .022*exp(-gore*gore*900.)*(1. - soft*.6);
    clothSoft = soft; clothCrease = crease; clothShort = shorter;
    vec3 q = p.xyz + t*lover*L + e*r;
    q = around(around(q,lumpA),lumpB);
    float low = under.x + q.x*under.z + q.z*under.w;
    if (q.y < low + .004) { float deep = low + .004 - q.y; q.y = low + .004*(1. + .9*pleat); q += vec3(e.x,0.,e.z)*min(deep,.05)*.55; }
    return q;
  }
  vec3 streamer(float s, float across) {
    vec3 at = lp[2].xyz, t = normalize(lp[2].xyz - lp[1].xyz), f = normalize(lf[1].xyz - t*dot(lf[1].xyz,t)), side = cross(f,t);
    float id = skin.w, h = fract(sin(id*91.7 + 3.1)*437.58), soft = lf[1].w, hair = step(skin.z,3.5);
    float len = mix(.105,.215 + .09*h,hair), rad = mix(.052,.072*sqrt(fract(id*.618 + .31)),hair)*lp[2].w;
    vec3 out3 = f*cos(chain.z) + side*sin(chain.z), away = cross(t,out3);
    vec3 p = at + t*mix(.040,.078,hair)*lp[2].w + out3*rad;
    float a = seconds*(11. + 4.*h) + id*1.7, up = 1. - .75*soft;
    p += t*len*s*up*(1. - .30*s) + out3*len*s*(.20 + .34*s) + dragged*len*s*s;
    p += out3*len*.15*s*sin(8.5*s - a) + away*len*.17*s*cos(6.6*s - a*.83);
    p.y -= len*s*s*(.12 + .75*soft);
    vec3 cross2 = normalize(away + out3*.55*sin(5.*s - a*.9));
    p += cross2*across*mix(.012,.0165,hair)*(1. - .35*s*s);
    p.y = max(p.y,under.x + p.x*under.z + p.z*under.w + .006);
    return p;
  }
`
const placing=/* glsl */`
  take();
  vec4 where = own(${E.Where});
  vec3 clothAt, clothNormal;
  if (skin.z > 2.5) {
    clothAt = streamer(chain.y,chain.w);
    vec3 on = streamer(chain.y + .02,chain.w), off = streamer(chain.y,chain.w + .3);
    clothNormal = normalize(cross(on - clothAt,off - clothAt) + vec3(0.,1e-7,0.));
    clothSoft = .4; clothCrease = 0.; clothShort = 0.;
  } else {
    float da = .05, dg = .03, slope = skin.w*.05;
    vec3 on = lay(da,chain.z,max(.0003,chain.w + slope*da)), off = lay(0.,chain.z + dg,chain.w);
    clothAt = lay(0.,chain.z,chain.w);
    clothNormal = cross(on - clothAt,off - clothAt);
    if (chain.w < .002) clothNormal = (chain.y < 0. ? -1. : 1.)*(lp[2] - lp[1]).xyz;
    clothNormal = normalize(clothNormal + vec3(0.,1e-9,0.));
  }
`

const looks=/* glsl */`
  uniform highp sampler2D men; uniform sampler2D foldMap; uniform float seconds;
  varying vec4 vCloth; varying vec4 vAir; varying vec3 vOut; flat varying float vMan; varying float vRound;
  vec4 ownOf(int i) { return texelFetch(men,ivec2(${extra} + i,int(vMan + .5)),0); }
  float edge(float d) { float w = max(fwidth(d),1e-5); return clamp(.5 - d/w,0.,1.); }
  float ellipse(vec2 p, vec2 r) { float k = length(p/r); return (k - 1.)*min(r.x,r.y); }
  vec3 over(vec3 under, vec3 top, float a) { return mix(under,top,a); }
  const vec3 ink = vec3(.0036,.0056,.0144), chalk = vec3(.90,.92,.93), vermilion = vec3(1.,.073,.019), amber = vec3(1.,.565,.0103), ice = vec3(.11,.80,.83);
  vec3 printed(vec3 c, vec2 q, vec3 skinTone) {
    // q: a head of -1 to 1. Everything here is drawn anew at any size.
    vec4 look = ownOf(${E.Look}), m = ownOf(${E.Mouth});
    if (abs(q.x) > 1.5) return c;
    // The face stands on a lighter round field.
    c = over(c,skinTone,edge(ellipse(q - vec2(0.,.02),vec2(1.18,1.02))));
    c = over(c,vec3(1.,.23,.12),edge(ellipse(vec2(abs(q.x) - .78,q.y + .20),vec2(.20,.15)))*m.w);
    float wide = ownOf(${E.Floor}).y;
    for (int s = 0; s < 2; s++) {
      float w = s == 0 ? -1. : 1.;
      vec2 e = q - vec2(w*.40,.30);
      vec2 size = vec2(.33 + .05*wide,.40 + .08*wide);
      float white = ellipse(e,size);
      c = over(c,ink,edge(white - .055));
      c = over(c,chalk,edge(white));
        vec2 p = e - vec2(look.x*.16 - w*.03,look.y*.19);
        c = over(c,ink,edge(ellipse(p,vec2(.155 + .03*wide,.19 + .03*wide)))*edge(white + .02));
        c = over(c,vec3(1.),edge(ellipse(p - vec2(.055,.075),vec2(.052,.06)))*edge(white));
      // The lid comes down in the colour of his face, with a lash line.
      float lid = (e.y - (size.y*(1. - 2.05*look.z) + (look.w < 0. ? e.x*w*-.55*look.w : -.05*look.w)));
      float shut = edge(-lid)*edge(white - .02);
      c = over(c,skinTone*.86,shut);
      c = over(c,ink,edge(abs(lid) - .032)*edge(white - .03)*step(.04,look.z + max(0.,-look.w)));
      // Brows, thick as an arm.
      vec2 b = e - vec2(w*.02,.60 + .10*max(look.w,0.) + .07*wide);
      b.y += -w*b.x*look.w*.45 + b.x*b.x*.9*max(look.w,.15);
      c = over(c,ink,edge(max(abs(b.y) - .075,abs(b.x) - .27) - .02));
    }
    // A mouth between two curves.
    vec2 o = q - vec2(0.,-.42);
    float half1 = .56 + .05*m.y - .16*m.x*(1. - .5*max(m.y,0.)), x = o.x/half1, bow = 1. - x*x;
    float top = -m.y*.20*bow + .10*m.x*bow + .06*m.y, bottom = top - (.02 + .62*m.x)*sqrt(max(bow,0.));
    float inMouth = max(max(o.y - top,bottom - o.y),(abs(x) - 1.)*half1);
    c = over(c,ink,edge(inMouth - .060));
    vec3 deep = vec3(.16,.006,.012);
    float t = ellipse(o - vec2(.02,bottom - top < -.02 ? mix(top,bottom,.5) - .28*m.x - .10*m.z : -9.),vec2(.30,.24 + .10*m.z));
    vec3 inner = over(deep,vec3(.95,.09,.11),edge(t));
    inner = over(inner,chalk,edge(-(o.y - (top - .12*min(1.,m.x*2.)))));
    c = over(c,inner,edge(inMouth)*step(.03,m.x));
    return c;
  }
`

/** The material, and the one that throws its shadow. */
export class Cloth {
  readonly root=new T.Group()
  readonly map:T.DataTexture
  private readonly data=new Float32Array(4*wide*men)
  private readonly uniforms
  private readonly material:T.MeshStandardMaterial
  private readonly depth:T.MeshDepthMaterial
  private readonly mesh:T.InstancedMesh
  private readonly fold:T.DataTexture

  /** fine: how closely they are meshed, 1 at most. */
  constructor(fine:number) {
    this.root.name='Vindkarlinn';this.fold=folds(256)
    const map=this.map=new T.DataTexture(this.data,wide,men,T.RGBAFormat,T.FloatType)
    map.name='Vindkarlinn · rings';map.magFilter=map.minFilter=T.NearestFilter;map.generateMipmaps=false;map.needsUpdate=true
    const uniforms=this.uniforms={men:{value:map},foldMap:{value:this.fold},seconds:{value:0}}
    const material=this.material=new T.MeshStandardMaterial({color:0xffffff,roughness:.46,metalness:0,side:T.DoubleSide})
    material.name='Vindkarlinn · nylon'
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+laying+'varying vec4 vCloth; varying vec4 vAir; varying vec3 vOut; flat varying float vMan; varying float vRound;')
        .replace('#include <beginnormal_vertex>',placing+'vec3 objectNormal = clothNormal;')
        .replace('#include <begin_vertex>',`vec3 transformed = where.xyz + clothAt*where.w;
          vCloth = vec4(chain.z,chain.y,skin.z,skin.w); vAir = vec4(clothSoft,clothCrease,clothShort,where.w); vMan = man; vRound = skin.z > 2.5 ? chain.w : chain.w; vOut = clothNormal;`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+looks)
        .replace('#include <color_fragment>',/* glsl */`
          float part = vCloth.z, along = vCloth.y, ang = vCloth.x, metres = vAir.w;
          vec3 base = vermilion, second = amber, limb = ice;
          vec3 cloth = base;
          float gore = fract(ang*8./6.283185 + .5), seam = min(gore,1. - gore)*6.283185/8.*vRound;
          if (part < .5) {
            // Gores in two shades, a chequered belt, a light belly with a star of the race.
            cloth = mix(base,base*vec3(.80,.62,.72),step(.5,fract(ang*4./6.283185 + .25)));
            float belt = along - 1.35;
            if (abs(belt) < 1.15) {
              vec2 cell = vec2(ang*16./6.283185,belt/.575);
              float check = step(.5,fract((floor(cell.x) + floor(cell.y))*.5 + .25));
              cloth = mix(ink*2.,chalk,check);
              cloth = mix(cloth,second,step(1.02,abs(belt)));
            }
            float chest = edge(ellipse(vec2(ang,(along - 5.6)*.44),vec2(.92,1.05)));
            cloth = mix(cloth,second,chest);
            float a = atan(ang,(along - 5.6)*.44), rad = length(vec2(ang,(along - 5.6)*.44)), star = rad*(1. + .42*cos(5.*a)) - .50;
            cloth = mix(mix(cloth,ink,edge(star - .07)),vermilion,edge(star));
            float neckBand = abs(along - 8.75) - .22;
            cloth = mix(cloth,limb,edge(neckBand));
            if (along > 9.1) cloth = printed(cloth,vec2(ang/1.02,(along - 11.35)/2.05),second);
          } else if (part < 1.5) {
            float ring = floor(along*1.0);
            cloth = along > 5.6 ? mix(ink*2.,chalk,step(.5,fract(along*.62))) : mix(base,second,step(.5,fract(ring*.5)));
          } else if (part < 2.5) {
            cloth = along > 8.3 ? limb : along > 7.7 ? ink*2. : mix(base,second,step(.72,fract(along*.42)));
          } else {
            float id = vCloth.w;
            cloth = part < 3.5 ? (mod(id,3.) < .5 ? limb : mod(id,3.) < 1.5 ? second : base) : limb;
          }
          float stitch = 0.;
          if (part < 2.5) {
            float px = max(fwidth(seam),1e-6), line = 1. - smoothstep(.0009,.0009 + px*1.5,abs(seam - .0022));
            float dash = smoothstep(.35,.5,abs(fract(along*skinStep(part)*260.) - .5)*2.);
            stitch = line*mix(dash,.5,smoothstep(.0006,.003,px));
            float fold = 1. - smoothstep(.0,.0032 + px,seam);
            cloth *= 1. - .28*fold*(1. - smoothstep(.004,.02,px));
          }
          // Threads of the ripstop, five millimetres apart. Only near by.
          vec2 thread = vec2(ang*vRound,along*skinStep(min(part,2.)))*metres/.0075;
          float finest = max(fwidth(thread.x),fwidth(thread.y));
          vec2 grid = abs(fract(thread) - .5);
          float rip = smoothstep(.40,.47,max(grid.x,grid.y))*(1. - smoothstep(.16,.5,finest));
          cloth *= 1. - .10*rip;
          cloth = mix(cloth,chalk,stitch*.35);
          diffuseColor.rgb *= cloth;
          vec2 fuv = vec2(ang*vRound*2.6*(part < .5 ? 1. : 1.6),along*skinStep(min(part,2.))*1.7);
          vec3 fine1 = texture2D(foldMap,fuv*1.6 + vMan*.37).xyz, fine2 = texture2D(foldMap,fuv.yx*5.1 + .3).xyz;
          float loose = clamp(.16 + vAir.x*1.2 + vAir.y*1.1 + vAir.z*1.3,0.,1.35);
          diffuseColor.rgb *= 1. - .20*min(1.,loose)*(1. - fine1.z);
        `)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor = roughness*(1. + .22*rip) - .06*fine1.z;')
        .replace('#include <normal_fragment_maps>',/* glsl */`
          if (part < 2.5) {
            // The folds in the plane of the cloth, on the screen's own axes.
            vec3 px3 = dFdx(-vViewPosition), py3 = dFdy(-vViewPosition); vec2 ux = dFdx(fuv), uy = dFdy(fuv);
            vec3 r1 = cross(py3,normal), r2 = cross(normal,px3); float det = dot(px3,r1);
            vec2 lean = ((fine1.xy - .5)*2.*.62 + (fine2.xy - .5)*2.*.26)*loose;
            vec3 grad = sign(det)*((lean.x*ux.x + lean.y*ux.y)*r1 + (lean.x*uy.x + lean.y*uy.y)*r2);
            float scale = max(length(ux) + length(uy),1e-6);
            normal = normalize(normal - grad/max(abs(det),1e-9)*length(px3)/scale*.9);
          }
        `)
        .replace('#include <lights_fragment_end>',/* glsl */`#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
          {
            // Thin cloth: the side away from the sun glows with what comes through both walls.
            vec3 sunWay = directionalLights[0].direction, sunTone = directionalLights[0].color;
            float away = max(0.,-dot(normalize(vNormal)*(gl_FrontFacing ? 1. : -1.),sunWay)), into = pow(max(0.,dot(-normalize(vViewPosition),sunWay)),3.);
            vec3 stained = pow(max(diffuseColor.rgb,vec3(.004)),vec3(1.22));
            reflectedLight.directDiffuse += stained*sunTone*(.17*away + .10*(1. - away) + .34*into*(.3 + away))*(1. - .55*vAir.y)*RECIPROCAL_PI*2.2*(1. - .35*vAir.x);
          }
          #endif`)
        .replace('void main() {','float skinStep(float p) { return p < .5 ? .0495 : p < 1.5 ? .0486 : .044; }\nvoid main() {')
    }
    material.customProgramCacheKey=()=>'vindkarlinn-2'
    const depth=this.depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+laying).replace('#include <begin_vertex>',placing+'vec3 transformed = where.xyz + clothAt*where.w;')
    }
    depth.customProgramCacheKey=()=>'vindkarlinn-shade-2'
    const g=pattern(fine);g.setAttribute('man',new T.InstancedBufferAttribute(Float32Array.from({length:men},(_,i)=>i),1))
    const mesh=this.mesh=new T.InstancedMesh(g,material,men),one=new T.Matrix4();mesh.name='Vindkarlinn · three men'
    for(let i=0;i<men;i++)mesh.setMatrixAt(i,one)
    material.addEventListener('dispose',()=>map.dispose())
    mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.customDepthMaterial=depth;this.root.add(mesh)
  }
  private put(row:number,at:number,x:number,y:number,z:number,w:number) {const k=4*(row*wide+at),d=this.data;d[k]=x;d[k+1]=y;d[k+2]=z;d[k+3]=w}
  /** Nobody there. */
  hide(row:number) {this.put(row,extra+E.Where,0,0,0,0)}
  /** Lays the cloth over a body. floor: the height of the ground under his hip, and how it slopes. off: metres that it is shown from where it is. */
  show(row:number,{body,face:f,drag}:Actor,floor:number,slopeX:number,slopeZ:number,off={x:0,y:0,z:0}) {
    const {data}=this,{at,front,press,size}=body,ox=at[0],oy=at[1],oz=at[2],root=this.root.position
    let k=4*row*wide
    for(let i=0;i<rings;i++) {
      const n=3*i,p=press[i]
      data[k++]=at[n]-ox;data[k++]=at[n+1]-oy;data[k++]=at[n+2]-oz;data[k++]=swell(body,i)
      data[k++]=front[n];data[k++]=front[n+1];data[k++]=front[n+2];data[k++]=Math.max(0,1-p*1.08)
    }
    const e=extra,put=(j:number,x:number,y:number,z:number,w:number)=>this.put(row,e+j,x,y,z,w)
    put(E.Where,ox*size-root.x+off.x,oy*size-root.y+off.y,oz*size-root.z+off.z,size)
    put(E.Drag,drag.x,drag.y,drag.z,0)
    put(E.Floor,floor/size-oy,f.wide,slopeX,slopeZ)
    put(E.Look,f.x,f.y,f.blink,f.brow);put(E.Mouth,f.open,f.smile,f.tongue,f.cheek)
    body.lumps.forEach((l,i)=>put(E.Lump0+i,l.x/size-ox,l.y/size-oy,l.z/size-oz,l.r/size))
  }
  /** Once a frame, after all three were shown. */
  flush(seconds:number) {
    this.uniforms.seconds.value=seconds%1000
    this.map.needsUpdate=true
  }
  dispose() {
    this.material.dispose();this.depth.dispose();this.mesh.geometry.dispose();this.mesh.dispose();this.map.dispose();this.fold.dispose()
  }
}
