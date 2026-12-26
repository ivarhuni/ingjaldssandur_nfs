import * as T from 'three'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import { repeatTile, terrainNoise } from './surface-noise'
import { home } from './sub-place'
import { clamp, dice, mix } from './sub-make'
import { beamRoom, soak, subGLSL, subLight } from './sub-light'
import { drain, type Steps } from './steps'

// The world under the surface: a floor of rippled sand, stones and pink
// coral weed, a forest of kelp that bows out of the way, light in shafts, motes
// that shine in the beams, and a roof of waves or of ice. All lengths in metres round home; the surface is y 0.

export interface Hole {readonly x:number, readonly z:number, readonly r:number}
export interface SeaPlan {
  readonly area:readonly [x0:number,x1:number,z0:number,z1:number]
  readonly cell?:number
  /** The floor, below 0. */
  bed(x:number,z:number):number
  /** What it is made of, 0 to 1: rock, coral weed, dark mud. The rest is sand. */
  soil?(x:number,z:number):readonly [rock:number,coral:number,mud:number]
  kelp?(x:number,z:number):number
  stones?(x:number,z:number):number
  readonly roof:'waves'|'ice'
  /** The way to the sun over the water, a metre long. */
  readonly sun?:readonly [x:number,y:number,z:number]
  /** The underside of the ice, below 0. */
  ice?(x:number,z:number):number
  readonly holes?:readonly Hole[]
  readonly seed?:number
}

const matrix=new T.Matrix4(), turn=new T.Quaternion(), place=new T.Vector3(), size=new T.Vector3(), euler=new T.Euler(0,0,0,'YXZ'), tint=new T.Color()
const output='#include <tonemapping_fragment>\n#include <colorspace_fragment>'
const over={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor} as const

/** Four periodic noises in one tile: soft, ridges, grain, specks. */
let tile:T.DataTexture|undefined
export const seaTile=()=>tile??=repeatTile(terrainNoise())

function floorSkin() {
  const material=new T.MeshStandardMaterial({name:'Sea floor',vertexColors:true,roughness:.9,metalness:0})
  return soak(material,{key:'floor-3',uniforms:{bedTile:{value:seaTile()}},head:/* glsl */`
    uniform sampler2D bedTile;
    float bedRipple(vec2 q, float warp, float calm) {
      // Sharp crests, wide troughs, and they fork as real ones do.
      float s = q.x*.86 + q.y*.5 + warp*1.7, t = s*13.5, a = abs(fract(t*.15915 + .25) - .5)*2.;
      return (1. - pow(a,.75))*calm;
    }`,code:/* glsl */`
    {
      vec3 soil = vColor.rgb; vec2 q = subP.xz; float far = length(subAt - cameraPosition);
      vec4 wide = texture2D(bedTile,q*.021), near = texture2D(bedTile,q*.19), fine = texture2D(bedTile,q*1.1);
      float rock = smoothstep(.30,.70,soil.r + (wide.r - .5)*.6 + (near.g - .5)*.35), coral = smoothstep(.35,.62,soil.g + (near.r - .5)*.8 + (wide.g - .5)*.5), mud = soil.b;
      float calm = (1. - rock)*(1. - .8*coral)*(1. - .6*mud)*(1. - smoothstep(14.,34.,far))*(.45 + .8*wide.r);
      float e = .02 + far*.0025, w = texture2D(bedTile,q*.047).r*2.4, w2 = texture2D(bedTile,(q + vec2(e,0.))*.047).r*2.4, w3 = texture2D(bedTile,(q + vec2(0.,e))*.047).r*2.4;
      float h = bedRipple(q,w,calm), hx = bedRipple(q + vec2(e,0.),w2,calm), hz = bedRipple(q + vec2(0.,e),w3,calm);
      float g = near.g*rock*1.6 + fine.b*.05, gx = texture2D(bedTile,(q + vec2(e,0.))*.19).g*rock*1.6, gz = texture2D(bedTile,(q + vec2(0.,e))*.19).g*rock*1.6;
      subN = normalize(subN - vec3((hx - h)*.045 + (gx - near.g*rock*1.6)*.09,0.,(hz - h)*.045 + (gz - near.g*rock*1.6)*.09)/e);
      vec3 sand = mix(vec3(.46,.385,.265),vec3(.72,.63,.46),wide.r*.6 + h*.35 + (fine.b - .5)*.22);
      sand = mix(sand,vec3(.20,.17,.13),(1. - h)*calm*.42);
      // Shell sand: white flecks, a broken shell here and there.
      sand += vec3(.42,.40,.36)*smoothstep(.93,.97,fine.b)*(1. - smoothstep(4.,12.,far));
      vec3 stone = mix(vec3(.075,.078,.085),vec3(.25,.235,.21),near.g*.8 + fine.r*.35);
      stone = mix(stone,vec3(.16,.20,.07),smoothstep(.45,.75,wide.b*.4 + near.r*.7)*subN.y*.7);
      vec3 pink = mix(vec3(.34,.06,.13),vec3(.86,.34,.42),smoothstep(.25,.85,fine.g*.6 + near.b*.35 + .1));
      vec3 c = mix(sand,vec3(.135,.12,.10),mud*.75);
      c = mix(c,stone,rock); c = mix(c,pink,coral*(1. - rock*.55));
      // The hollows between things are dark.
      c *= mix(1.,.55 + .6*near.r,max(rock,coral)*.8);
      subAlbedo = c; subRough = mix(.92,.62,rock);
    }`})
}

/** One plant of kelp: a stalk, a hand and nine long fingers. y runs from 0 to about 1. */
function kelpShape(rich:boolean) {
  const at:number[]=[], normal:number[]=[], rgb:number[]=[], index:number[]=[], roll=dice(5)
  const vert=(x:number,y:number,z:number,nx:number,ny:number,nz:number,k:number,edge:number)=>{at.push(x,y,z);normal.push(nx,ny,nz);tint.setRGB(.17+.42*k,.090+.27*k,.012+.040*k).multiplyScalar(.72+.5*edge);rgb.push(tint.r,tint.g,tint.b)}
  const sides=5
  for(let j=0;j<=4;j++)for(let i=0;i<sides;i++) {const a=i/sides*Math.PI*2, r=.021-.004*j/4+(j?0:.02), y=j/4*.42;vert(Math.cos(a)*r+Math.sin(y*4)*.02,y,Math.sin(a)*r,Math.cos(a),.1,Math.sin(a),.12+.1*j/4,0)}
  for(let j=0;j<4;j++)for(let i=0;i<sides;i++) {const a=j*sides+i, b=j*sides+(i+1)%sides;index.push(a,a+sides,b,b,a+sides,b+sides)}
  const fingers=rich?15:8, steps=rich?8:5
  for(let f=0;f<fingers;f++) {
    const a=f*2.39996+roll()*.5, c=Math.cos(a), s=Math.sin(a), long=.34+.34*roll(), droop=.10+.62*roll()*roll(), wide=.75+.5*roll(), first=at.length/3
    for(let i=0;i<=steps;i++) {
      const u=i/steps, w=wide*(.008+.024*Math.sin(Math.PI*Math.min(1,.10+u*.92)))*(1+.22*Math.sin(u*23+f)), out=.015+(.12+.26*(f%3)/2)*u*(1-.15*u), y=.41+long*(u-droop*u*u)
      for(const k of [-1,1])vert(c*out-s*w*k,y+.012*Math.sin(u*19+k),s*out+c*w*k,c*.55-s*.2*k,.72,s*.55+c*.2*k,.30+.75*u,.5+.5*Math.sin(u*23+f+k))
      if(i) {const k=first+i*2;index.push(k-2,k-1,k,k,k-1,k+1)}
    }
  }
  const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('normal',new T.Float32BufferAttribute(normal,3)).setAttribute('color',new T.Float32BufferAttribute(rgb,3)).setIndex(index)
  return g
}
function kelpSkin() {
  const material=new T.MeshLambertMaterial({name:'Kelp under water',vertexColors:true,side:T.DoubleSide})
  return soak(material,{key:'kelp-3',vertexHead:'uniform vec4 subBody;\n',vertex:/* glsl */`
    vec3 transformed = position;
    {
      vec3 foot = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float tall = length(instanceMatrix[1].xyz);
      float u = position.y, a = subSea.y*.62 - foot.z*.05 + foot.x*.031, b = subSea.y*2.1 + foot.x*.7 + foot.z*.9 - u*5.;
      vec2 lean = vec2(.12*sin(a*.7 + 1.),.30*sin(a))*u*u + vec2(cos(b),sin(b*1.13))*.05*u;
      // It bows out of the way of the boat, and is pulled along behind it.
      vec2 away = foot.xz - subBody.xz; float d = length(away), high = smoothstep(2.6,.2,abs(foot.y + tall*u*.8 - subBody.y)/2.);
      float push = 1. - smoothstep(subBody.w*.6,subBody.w*2.6,d);
      lean += away/max(d,.2)*push*(.25 + .75*high)*u*1.05/max(1.,tall*.28);
      transformed.xz += (vec4(lean.x,0.,lean.y,0.)*instanceMatrix).xz*tall/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);
      transformed.y -= dot(lean,lean)*.42*u;
    }`,code:'subThin = 1.; subAlbedo *= 1.15;'})
}

function stoneForm(seed:number) {
  const g=new T.IcosahedronGeometry(1,3), p=g.getAttribute('position'), roll=dice(seed), waves=Array.from({length:7},()=>({x:roll()*2-1,y:roll()*2-1,z:roll()*2-1,p:roll()*6}))
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i)
    let k=1
    for(const w of waves)k+=.075*Math.sin((x*w.x+y*w.y+z*w.z)*3.4+w.p)
    // Broken faces, as basalt has them.
    for(const w of waves.slice(0,4)) {const l=Math.hypot(w.x,w.y,w.z), d=(x*w.x+y*w.y+z*w.z)/l*k;if(d>.80)k-=(d-.80)*.8}
    p.setXYZ(i,x*k,y*k*.78,z*k)
  }
  g.deleteAttribute('uv');g.deleteAttribute('normal')
  return fastNormals(mergeSame(g))
}
/** Corners that lie on each other become one, so the light runs smoothly over the form. */
export function mergeSame(g:T.BufferGeometry) {
  const p=g.getAttribute('position'), seen=new Map<string,number>(), at:number[]=[], index:number[]=[]
  const n=g.index?g.index.count:p.count
  for(let k=0;k<n;k++) {
    const i=g.index?g.index.getX(k):k, key=p.getX(i).toFixed(4)+','+p.getY(i).toFixed(4)+','+p.getZ(i).toFixed(4)
    let j=seen.get(key)
    if(j===undefined) {j=at.length/3;seen.set(key,j);at.push(p.getX(i),p.getY(i),p.getZ(i))}
    index.push(j)
  }
  return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setIndex(index)
}
export function stoneSkinWet() {
  const material=new T.MeshStandardMaterial({name:'Sea stone',roughness:.7})
  return soak(material,{key:'stone-2',uniforms:{bedTile:{value:seaTile()}},head:'uniform sampler2D bedTile;',code:/* glsl */`
    {
      vec3 w = pow(abs(subN),vec3(3.)); w /= w.x + w.y + w.z;
      vec4 a = texture2D(bedTile,subP.zy*.33)*w.x + texture2D(bedTile,subP.xz*.33)*w.y + texture2D(bedTile,subP.xy*.33)*w.z, b = texture2D(bedTile,subP.xz*1.3 + subP.y);
      subAlbedo = mix(vec3(.07,.072,.08),vec3(.30,.28,.25),a.g*.75 + b.r*.35)*(.6 + subAlbedo);
      // Weed on top, pink crust on the sides, white barnacles.
      subAlbedo = mix(subAlbedo,vec3(.15,.19,.055),smoothstep(.35,.8,subN.y + (a.r - .5)*1.4)*.75);
      subAlbedo = mix(subAlbedo,vec3(.62,.20,.29),smoothstep(.62,.74,a.b*.5 + a.r*.6)*(1. - max(0.,subN.y))*.8);
      subAlbedo = mix(subAlbedo,vec3(.80,.77,.70),smoothstep(.90,.95,b.b)*.8);
    }`})
}

function iceSkin(holes:{value:T.Vector4[]},gaps:{value:number}) {
  const material=new T.MeshStandardMaterial({name:'Ice from below',roughness:.18,vertexColors:true,side:T.DoubleSide})
  return soak(material,{key:'ice-4',uniforms:{bedTile:{value:seaTile()},holes,gaps},head:'uniform sampler2D bedTile; uniform vec4 holes[4]; uniform float gaps;',code:/* glsl */`
    {
      vec2 q = subP.xz; vec4 a = texture2D(bedTile,q*.017), b = texture2D(bedTile,q*.083 + a.rg*.12), c = texture2D(bedTile,q*.61);
      float thin = vColor.r, rim = 0.;
      for (int i = 0; i < 4; i++) { if (float(i) >= gaps) break; vec2 o = q + subHome.xz - holes[i].xz; float ang = atan(o.y,o.x), gap = length(o) - holes[i].w*(1. + .07*sin(ang*5. + holes[i].x) + .035*sin(ang*11.)); if (gap < 0.) discard; rim = max(rim,exp(-gap*1.5)); }
      thin = max(thin,rim*1.15);
      float crack = smoothstep(.86,.97,1. - abs(b.g*2. - .95)) + .8*smoothstep(.955,.995,1. - abs(a.g*2. - .88));
      // Northern lights wander over the ice up there and come through it.
      float t = subSea.y*.11, wave = sin(q.x*.045 + a.r*7. + t*2.) * sin(q.y*.027 - t*1.3 + a.g*5.);
      vec3 sky = mix(vec3(.030,.20,.20),vec3(.06,.62,.36),smoothstep(-.2,.9,wave)); sky = mix(sky,vec3(.22,.14,.46),smoothstep(.55,1.,sin(q.x*.03 - t + a.b*6.))*.5);
      float snow = smoothstep(.40,.66,a.r + (b.r - .5)*.5);
      float through = (.20 + 1.15*thin*thin)*mix(1.25,.30,snow);
      subOwn = sky*through*(.75 + .5*b.r) + vec3(.35,.95,.90)*crack*.26*(.3 + thin);
      // Air caught in it: white discs, one over the other.
      float pearl = smoothstep(.80,.90,c.r*.55 + c.a*.55)*(1. - smoothstep(8.,30.,length(subAt - cameraPosition)));
      subOwn += vec3(.25,.5,.5)*pearl*.35 + vec3(.45,.85,.85)*rim*.55;
      subAlbedo = mix(vec3(.24,.46,.50),vec3(.80,.92,.95),pearl*.8 + crack*.5); subThin = .55; subRough = .16 + .3*c.r;
      subN = normalize(subN + vec3(c.r - .5,0.,c.g - .5)*.35 + vec3(b.r - .5,0.,b.g - .5)*.5);
    }`})
}

const domeVertex='varying vec3 way; void main() { way = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position*600.,1.); gl_Position = p; gl_Position.z = p.w*.99999; }'
const domeFragment=/* glsl */`
  ${subGLSL}
  uniform vec4 rays; // the way to the light, how strong its shafts are
  varying vec3 way;
  void main() {
    vec3 d = normalize(way); float depth = max(0.,subSea.z - cameraPosition.y);
    vec3 c = subWater(d,depth);
    // Shafts fan out from where the light stands.
    vec3 l = normalize(rays.xyz), a = normalize(cross(l,vec3(.3,.1,1.))), b = cross(l,a);
    float up = dot(d,l), ang = atan(dot(d,b),dot(d,a)), t = subSea.y;
    float s = sin(ang*9. + t*.21)*.5 + sin(ang*17. - t*.33 + 2.)*.32 + sin(ang*31. + t*.27)*.22 + sin(ang*5. - t*.12)*.4;
    s = smoothstep(.05,1.2,s)*smoothstep(-.35,.75,up)*(1. - smoothstep(.93,1.,up)*.6);
    c += subTop*exp(-depth*subDim.x*1.6)*s*rays.w*.085;
    gl_FragColor = vec4(c,1.);
    ${output}
  }`

const wavesVertex='varying vec3 at; void main() { vec4 w = modelMatrix*vec4(position,1.); at = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }'
const wavesFragment=/* glsl */`
  ${subGLSL}
  uniform vec4 rays, rings[3]; // a ring on the water: where, seconds old, how high
  uniform vec3 above, zenith;
  uniform sampler2D bedTile;
  varying vec3 at;
  vec2 slope(vec2 p, float t) {
    vec2 g = vec2(0.);
    g += vec2(.9,.4)*cos(dot(p,vec2(.9,.4))*.55 + t*1.1)*.16; g += vec2(-.5,.85)*cos(dot(p,vec2(-.5,.85))*.95 + t*1.5)*.15;
    // Water has round edges: smaller waves ride on bent fronts, and only a breath of grain is left.
    vec2 q = p + vec2(sin(p.y*.83 + t*.6),cos(p.x*.71 - t*.5))*.9;
    g += vec2(.2,-1.)*cos(dot(q,vec2(.2,-1.))*1.9 + t*2.1)*.13; g += vec2(-1.,-.3)*cos(dot(q,vec2(-1.,-.3))*3.1 + t*2.9)*.10;
    q += vec2(sin(q.y*1.9 - t*.9),cos(q.x*1.7 + t*1.1))*.35;
    g += vec2(.6,.8)*cos(dot(q,vec2(.6,.8))*4.7 + t*3.3)*.075; g += vec2(.75,-.66)*cos(dot(q,vec2(.75,-.66))*6.3 - t*3.8)*.055;
    g += (texture2D(bedTile,p*.05 + t*.008).rg - .47)*.20 + (texture2D(bedTile,p*.21 - t*.017).gr - .47)*.07;
    for (int i = 0; i < 3; i++) { vec2 o = p - rings[i].xy; float r = length(o), out_ = r - rings[i].z*1.25; g += o/max(r,.05)*sin(out_*5.2)*exp(-out_*out_*mix(1.6,.25,min(1.,rings[i].z*.2)))*rings[i].w/(1. + r*.35); }
    return g;
  }
  void main() {
    vec3 ray = at - cameraPosition; float far = length(ray); vec3 d = ray/far;
    vec2 g = slope(at.xz - subHome.xz,subSea.y)*(1. - .7*smoothstep(20.,90.,far));
    vec3 n = normalize(vec3(g.x,1.,g.y));  // towards the air
    float c = dot(d,n), k = 1. - 1.777*(1. - c*c);
    vec3 back = subWater(reflect(d,n),max(0.,subSea.z - cameraPosition.y)*.5 + 2.)*1.15;
    vec3 seen = back;
    if (k > 0. && c > 0.) {
      vec3 out_ = normalize(1.333*d + (sqrt(k) - 1.333*c)*n);
      float f = .02 + .98*pow(1. - sqrt(k),5.);
      vec3 sky = mix(above,zenith,pow(max(0.,out_.y),.6)); float sun = max(0.,dot(out_,normalize(rays.xyz)));
      sky += vec3(1.,.93,.78)*(pow(sun,420.)*26. + pow(sun,40.)*1.5 + pow(sun,7.)*.35)*rays.w;
      seen = mix(sky,back,clamp(f,0.,1.));
    }
    gl_FragColor = vec4(subVeil(seen,at,cameraPosition),1.);
    ${output}
  }`

const shaftVertex=/* glsl */`
  uniform vec4 rays, reach; // side of the net, how long, how wide, how far
  uniform vec4 subSea; uniform vec3 subHome;
  uniform vec4 holes[4]; uniform float gaps;
  varying vec2 at; varying float much;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  void main() {
    float id = float(gl_InstanceID); vec3 l = normalize(rays.xyz), top; float wide, seed;
    if (gaps > .5) {
      // Only where the ice is open: a sheaf in every hole.
      vec4 h = holes[int(mod(id,gaps))]; float a = id*2.399, r = sqrt(fract(id*.618))*h.w; seed = hash(vec2(id,3.));
      top = vec3(h.x + cos(a)*r,subHome.y + h.y,h.z + sin(a)*r); wide = h.w*(.22 + .3*seed);
    } else {
      float side = reach.x; vec2 cell = vec2(mod(id,7.),floor(id/7.)) - 3., grid = floor((cameraPosition.xz)/side) + cell; vec2 h = vec2(hash(grid),hash(grid + 7.3)); seed = h.x;
      top = vec3((grid.x + h.x)*side,subHome.y,(grid.y + h.y)*side); wide = reach.z*(.35 + 1.3*h.y*h.y);
    }
    vec3 axis = -l, eye = normalize(cameraPosition - top - axis*reach.y*.4), right = normalize(cross(axis,eye));
    vec3 p = top + axis*position.y*reach.y + right*position.x*wide*(1. + .8*position.y);
    vec4 view = viewMatrix*vec4(p,1.); at = position.xy;
    much = (.45 + .55*sin(subSea.y*(.35 + seed*.5) + seed*30.)*sin(subSea.y*.29 + seed*51.))*(1. - smoothstep(reach.w*.6,reach.w,length(cameraPosition.xz - top.xz)))*smoothstep(1.,5.,-view.z);
    gl_Position = projectionMatrix*view;
  }`
const shaftFragment=/* glsl */`
  uniform vec3 subTop; uniform vec4 rays; uniform float soft; varying vec2 at; varying float much;
  void main() {
    float x = max(0.,1. - at.x*at.x), a = max(0.,much)*x*x*pow(max(0.,1. - at.y),1.6)*smoothstep(0.,soft,at.y);
    gl_FragColor = vec4(subTop*a*rays.w*.080,1.);
    ${output}
    gl_FragColor.a = 0.;
  }`

const moteVertex=/* glsl */`
  attribute vec3 lot;
  uniform vec4 subSea; uniform vec3 subHome, subTop, subGone; uniform float size;
  uniform vec4 subBeamAt[${beamRoom}], subBeamWay[${beamRoom}]; uniform vec3 subBeamTone[${beamRoom}];
  varying vec3 tone;
  void main() {
    vec3 box = vec3(30.,16.,30.), p = lot*box + vec3(.5*sin(subSea.y*.31 + lot.y*40.),-.10*subSea.y,.45*cos(subSea.y*.27 + lot.x*50.));
    p = cameraPosition + mod(p - cameraPosition + box*.5,box) - box*.5;
    vec4 view = viewMatrix*vec4(p,1.); float d = -view.z, depth = max(0.,subSea.z - p.y);
    vec3 light = subTop*exp(-depth*.045)*.16;
    for (int i = 0; i < ${beamRoom}; i++) {
      vec3 to = p - subBeamAt[i].xyz; float l = length(to) + 1e-3, c = dot(to/l,subBeamWay[i].xyz), r = 1. - min(1.,l/subBeamAt[i].w);
      light += subBeamTone[i]*smoothstep(subBeamWay[i].w,mix(subBeamWay[i].w,1.,.5),c)*r*r*.35/(1. + l*.10);
    }
    tone = light*smoothstep(.4,1.6,d)*(1. - smoothstep(10.,15.,d))*(.3 + .7*lot.z)*step(p.y,subSea.z - .1);
    gl_Position = projectionMatrix*view;
    gl_PointSize = clamp(size*(.010 + .026*lot.z*lot.z*lot.z)/max(.3,d),1.,size*.02);
  }`
const moteFragment=/* glsl */`
  varying vec3 tone;
  void main() {
    float r = length(gl_PointCoord*2. - 1.), a = 1. - smoothstep(.15,1.,r);
    if (a < .01) discard;
    gl_FragColor = vec4(tone*a,1.);
    ${output}
    gl_FragColor.a = 0.;
  }`

export class SubSea {
  readonly root=new T.Group()
  readonly rays=new T.Vector4(-.28,1,.16,1)
  /** The same way as it goes on in the water: flatter light comes down steeper. */
  private bent=this.rays
  /** Rings on the water: x, z, seconds old, how high. */
  readonly rings=Array.from({length:3},()=>new T.Vector4(0,0,0,0))
  readonly clock=subLight.subSea.value
  private readonly size={value:900}
  private readonly gaps={value:0}
  private readonly holes={value:Array.from({length:4},()=>new T.Vector4())}
  roof?:T.Mesh
  /** Built at once, or a piece at a time by whoever asks for that. */
  static *build(plan:SeaPlan):Steps<SubSea> {const sea=new SubSea(plan);yield* sea.made();return sea}
  static now(plan:SeaPlan) {return drain(SubSea.build(plan))}
  private constructor(readonly plan:SeaPlan) {}
  private *made():Steps<void> {
    const {plan}=this;this.root.name='Sea floor and all'
    const rich=activeGraphics().model==='high', low=activeGraphics().shader==='low', roll=dice(plan.seed??11), {root}=this, [x0,x1,z0,z1]=plan.area
    yield* this.floor(plan.cell??1.6)
    // The forest.
    if(plan.kelp) {
      const spots:number[][]=[], tries=(x1-x0)*(z1-z0)*(rich?.62:.28)
      for(let i=0;i<tries&&spots.length<(rich?2600:900);i++) {
        const x=mix(x0,x1,roll()), z=mix(z0,z1,roll()), k=plan.kelp(x,z)
        if(roll()>k)continue
        const y=plan.bed(x,z), tall=Math.min(-y*.72,(2.2+3.6*roll())*(.55+.6*k))
        if(tall>.8)spots.push([x,y-.1,z,tall,roll()*6.3,1.5+tall*.42])
      }
      yield
      this.herd('Kelp',kelpShape(rich),kelpSkin(),spots)
      yield
    }
    if(plan.stones) {
      const some:number[][][]=[[],[],[]]
      for(let i=0;i<(x1-x0)*(z1-z0)*.24;i++) {
        const x=mix(x0,x1,roll()), z=mix(z0,z1,roll()), k=plan.stones(x,z)
        if(roll()>k)continue
        const r=.10+1.5*roll()**4*(.4+k)
        some[i%3].push([x,plan.bed(x,z)+r*.18,z,r*(.8+.5*roll()),roll()*6.3,r*(.9+.7*roll())])
      }
      const skin=stoneSkinWet()
      for(const [k,list] of some.entries()) {yield;this.herd('Stones '+k,stoneForm(31+k*7),skin,list)}
      yield
    }
    if(plan.sun)this.rays.set(...plan.sun,1)
    if(plan.roof==='ice')this.rays.w=.38
    else {const {x,y,z}=this.rays, long=Math.hypot(x,y,z)*1.333;this.bent=new T.Vector4(x/long,Math.sqrt(1-(x*x+z*z)/long**2),z/long,1)}
    this.dome();yield
    this.roof=plan.roof==='ice'?this.ice():this.waves()
    yield
    // Shafts of light.
    const quad=new T.InstancedBufferGeometry()
    quad.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3)).setIndex([0,1,2,1,3,2])
    quad.instanceCount=low?21:49
    const holes=plan.holes??[]
    if(plan.roof==='ice') {this.gaps.value=Math.min(4,holes.length);holes.slice(0,4).forEach((h,i)=>this.holes.value[i].set(h.x+home.x,-.6,h.z+home.z,h.r));if(!holes.length)quad.instanceCount=0}
    this.loose('Shafts',new T.Mesh(quad,new T.ShaderMaterial({name:'Shafts under water',vertexShader:shaftVertex,fragmentShader:shaftFragment,side:T.DoubleSide,...over,
      uniforms:{...subLight,rays:{value:this.bent},reach:{value:new T.Vector4(8.5,plan.roof==='ice'?26:24,1.5,30)},holes:this.holes,gaps:this.gaps,soft:{value:plan.roof==='ice'?.05:.30}}})))
    // Motes.
    const n=low?500:rich?2200:1200, motes=new T.BufferGeometry()
    motes.setAttribute('lot',new T.Float32BufferAttribute(Float32Array.from({length:n*3},roll),3)).setAttribute('position',new T.Float32BufferAttribute(new Float32Array(n*3),3))
    this.loose('Motes',new T.Points(motes,new T.ShaderMaterial({name:'Motes under water',vertexShader:moteVertex,fragmentShader:moteFragment,uniforms:{...subLight,size:this.size},...over})))
    root.traverse(o=>{o.updateMatrix()})
  }
  private loose<O extends T.Object3D>(name:string,o:O):O {o.name=name+' (sea)';o.frustumCulled=false;o.castShadow=false;o.renderOrder=4;this.root.add(o);return o}

  /** Many of the same, in squares of thirty metres, so that only what the lens can see is drawn. */
  private herd(name:string,shape:T.BufferGeometry,skin:T.Material,spots:readonly number[][],edge=34) {
    const cells=new Map<string,number[][]>()
    for(const s of spots) {const k=Math.floor(s[0]/edge)+' '+Math.floor(s[2]/edge), c=cells.get(k);if(c)c.push(s);else cells.set(k,[s])}
    for(const list of cells.values()) {
      const mesh=new T.InstancedMesh(shape,skin,list.length)
      list.forEach(([x,y,z,tall,yaw,wide],i)=>{mesh.setMatrixAt(i,matrix.compose(place.set(x,y,z),turn.setFromEuler(euler.set(0,yaw,0)),size.set(wide,tall,wide)));if(name!=='Kelp')mesh.setColorAt(i,tint.setScalar(.35+.5*((i*37)%10)/10))})
      mesh.name=name;mesh.computeBoundingSphere();mesh.boundingSphere!.radius+=3
      mesh.castShadow=false;mesh.receiveShadow=false
      this.root.add(mesh)
    }
  }
  private *floor(cell:number):Steps<void> {
    const {plan}=this, [x0,x1,z0,z1]=plan.area, skin=floorSkin(), blocks=32
    const nx=Math.ceil((x1-x0)/cell/blocks), nz=Math.ceil((z1-z0)/cell/blocks)
    for(let bz=0;bz<nz;bz++)for(let bx=0;bx<nx;bx++) {
      const at=new Float32Array((blocks+1)**2*3), normal=new Float32Array((blocks+1)**2*3), rgb=new Float32Array((blocks+1)**2*3), index:number[]=[]
      let k=0
      for(let j=0;j<=blocks;j++)for(let i=0;i<=blocks;i++,k+=3) {
        const x=x0+(bx*blocks+i)*cell, z=z0+(bz*blocks+j)*cell, e=cell*.5, y=plan.bed(x,z)
        at[k]=x;at[k+1]=y;at[k+2]=z
        const nX=plan.bed(x-e,z)-plan.bed(x+e,z), nZ=plan.bed(x,z-e)-plan.bed(x,z+e), l=Math.hypot(nX,2*e,nZ)
        normal[k]=nX/l;normal[k+1]=2*e/l;normal[k+2]=nZ/l
        const [r,g,b]=plan.soil?.(x,z)??[0,0,0], steep=clamp((1-2*e/l)*2.6)
        rgb[k]=Math.max(r,steep);rgb[k+1]=g*(1-steep);rgb[k+2]=b
        if(i<blocks&&j<blocks) {const a=k/3, w=blocks+1;index.push(a,a+w,a+1,a+1,a+w,a+w+1)}
      }
      const g=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(at,3)).setAttribute('normal',new T.BufferAttribute(normal,3)).setAttribute('color',new T.BufferAttribute(rgb,3)).setIndex(index)
      const mesh=new T.Mesh(g,skin)
      mesh.name='Floor'
      this.root.add(mesh)
      yield
    }
  }
  private dome() {
    const g=new T.IcosahedronGeometry(1,3)
    const mesh=this.loose('Far water',new T.Mesh(g,new T.ShaderMaterial({name:'Far water',vertexShader:domeVertex,fragmentShader:domeFragment,uniforms:{...subLight,rays:{value:this.bent}},side:T.BackSide})))
    mesh.renderOrder=-5
  }
  private waves() {
    const [x0,x1,z0,z1]=this.plan.area, wide=Math.max(x1-x0,z1-z0)+500
    const mesh=this.loose('Surface from below',new T.Mesh(new T.PlaneGeometry(wide,wide).rotateX(Math.PI/2).translate((x0+x1)/2,0,(z0+z1)/2),new T.ShaderMaterial({name:'Surface from below',vertexShader:wavesVertex,fragmentShader:wavesFragment,side:T.DoubleSide,
      uniforms:{...subLight,rays:{value:this.rays},rings:{value:this.rings},above:{value:new T.Color(.62,.86,1.0)},zenith:{value:new T.Color(.16,.40,.82)},bedTile:{value:seaTile()}}})))
    mesh.renderOrder=-4
    return mesh
  }
  private ice() {
    const {plan}=this, [x0,x1,z0,z1]=plan.area, cell=1.7, nx=Math.ceil((x1-x0)/cell), nz=Math.ceil((z1-z0)/cell), at:number[]=[], rgb:number[]=[], index:number[]=[]
    const holes=plan.holes??[], open=(x:number,z:number)=>{let d=9;for(const h of holes)d=Math.min(d,Math.hypot(x-h.x,z-h.z)-h.r);return d}
    for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++) {
      let x=x0+i*cell, z=z0+j*cell
      const o=open(x,z), y=i&&j&&i<nx&&j<nz?plan.ice?.(x,z)??-.6:-.75
      // The rim of a hole is thick and round.
      at.push(x,y-.5*Math.exp(-((Math.max(o,.2)-.8)**2)*1.2),z)
      rgb.push(clamp(1.15+y*.42),0,0)
    }
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++) {
      if(open(x0+(i+.5)*cell,z0+(j+.5)*cell)<-2.4)continue
      const a=j*(nx+1)+i;index.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1)
    }
    // On to the horizon, four wide sheets.
    const far=300, y=-.75, sheet=(ax:number,bx:number,az:number,bz:number)=>{const f=at.length/3;at.push(ax,y,az,bx,y,az,ax,y,bz,bx,y,bz);for(let i=0;i<4;i++)rgb.push(.8,0,0);index.push(f,f+1,f+2,f+1,f+3,f+2)}, x2=x0+nx*cell, z2=z0+nz*cell
    sheet(x0-far,x0,z0-far,z2+far);sheet(x2,x2+far,z0-far,z2+far);sheet(x0,x2,z0-far,z0);sheet(x0,x2,z2,z2+far)
    const g=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(at,3)).setAttribute('color',new T.Float32BufferAttribute(rgb,3)).setIndex(index)
    fastNormals(g)
    const mesh=new T.Mesh(g,iceSkin(this.holes,this.gaps))
    mesh.name='Ice from below'
    this.root.add(mesh)
    if(holes.length) {
      // What shines down through a hole: the moon and the lights.
      const disc=new T.InstancedMesh(new T.CircleGeometry(1,40).rotateX(Math.PI/2),new T.ShaderMaterial({name:'Open water in the ice',vertexShader:'varying vec3 at; void main() { vec4 w = modelMatrix*instanceMatrix*vec4(position,1.); at = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader:/* glsl */`${subGLSL} varying vec3 at; void main() { float a = subThreads((at.xz - subHome.xz)*1.6,subSea.y*1.6); vec3 c = vec3(.05,.22,.26) + vec3(.35,.62,.60)*a*.8; gl_FragColor = vec4(subVeil(c*1.2,at,cameraPosition),1.);
${output}
 }`,uniforms:{...subLight},side:T.DoubleSide}),holes.length)
      holes.forEach((h,i)=>disc.setMatrixAt(i,matrix.compose(place.set(h.x,.05,h.z),turn.identity(),size.set(h.r*1.35,1,h.r*1.35))))
      disc.name='Holes';disc.frustumCulled=false
      this.root.add(disc)
    }
    return mesh
  }
  update(dt:number) {
    this.clock.y+=dt
    if(typeof innerHeight==='number')this.size.value=innerHeight*Math.min(2,globalThis.devicePixelRatio||1)*.95
  }
}
