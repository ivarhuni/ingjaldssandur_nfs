import * as T from 'three'
import './hdr'

// Light in the places the submarine goes to. One patch, soak(material), gives
// any material that is lit by Three:
//   under water  light from above that fades and turns blue with depth, threads
//                of sunlight, three beams, six bulbs, the dark under the boat
//                and the water between the thing and the lens;
//   in air       Three's own light, plus the same beams and bulbs.
// All materials read the same numbers, so going under is one number, and no
// program links when the lens dives.

export const beamRoom=3, bulbRoom=6
const four=(n:number)=>Array.from({length:n},()=>new T.Vector4(0,-9999,0,1))
const three=(n:number)=>Array.from({length:n},()=>new T.Vector3())
export const subLight={
  /** 1 under water; seconds; how high the surface stands; how strong the threads of light are. */
  subSea:{value:new T.Vector4(0,0,0,1)},
  /** The light that comes down through the surface, and the water's own colour just under it. */
  subTop:{value:new T.Color(1,1,1)}, subDeep:{value:new T.Color(.02,.2,.3)},
  /** What a metre of water takes away on the way to the lens. */
  subGone:{value:new T.Vector3(.075,.040,.034)},
  /** How fast it gets dark with depth, how much light the undersides get, where the way down of the light leans to (x, z). */
  subDim:{value:new T.Vector4(.045,.16,.2,.1)},
  /** Our own boat: where, and how big, for the dark under it. */
  subBody:{value:new T.Vector4(0,-9999,0,1)},
  subBeamAt:{value:four(beamRoom)}, subBeamWay:{value:four(beamRoom)}, subBeamTone:{value:three(beamRoom)},
  subBulbAt:{value:four(bulbRoom)}, subBulbTone:{value:three(bulbRoom)},
  /** The corner of the place the lens is in, so that patterns do not count in thousands of metres. */
  subHome:{value:new T.Vector3()},
}
export type SubUniforms=typeof subLight

export const subGLSL=/* glsl */`
  #define SUB_LIGHT
  uniform vec4 subSea, subDim, subBody;
  uniform vec3 subTop, subDeep, subGone, subHome;
  uniform vec4 subBeamAt[${beamRoom}], subBeamWay[${beamRoom}];
  uniform vec3 subBeamTone[${beamRoom}];
  uniform vec4 subBulbAt[${bulbRoom}];
  uniform vec3 subBulbTone[${bulbRoom}];
  // Threads of light, as the waves above gather it: two nets that slide over each other.
  float subThreads(vec2 p, float t) {
    vec2 q = p + vec2(sin(p.y*.71 + t*.9),cos(p.x*.63 - t*.7))*.8;
    float a = sin(q.x*1.31 + 1.6*sin(q.y*.83 + t*.8)) + sin(q.y*1.57 + 1.7*sin(q.x*.91 - t));
    q = q.yx*1.63 + vec2(t*.23,-t*.31);
    float b = sin(q.x*1.17 + 1.8*sin(q.y*.77 - t*1.1)) + sin(q.y*1.43 + 1.5*sin(q.x*1.03 + t*.9));
    a = max(0.,1. - abs(a)*.70); b = max(0.,1. - abs(b)*.70);
    a *= a*a; b *= b*b;
    return .55*a*a + .40*b*b + 1.5*a*b;
  }
  // Open water in a direction, from so many metres down.
  vec3 subWater(vec3 way, float depth) {
    float at = max(0.,depth - way.y*20.), up = way.y*.5 + .5;
    vec3 dim = exp(-at*subDim.x*vec3(1.9,1.05,.80));
    return subDeep*dim*(.45 + .9*up*up) + subTop*exp(-max(0.,depth - 4.)*subDim.x*1.3)*pow(max(0.,up),14.)*.16;
  }
  vec3 subVeil(vec3 colour, vec3 at, vec3 eye) {
    vec3 ray = at - eye;
    float far = length(ray);
    vec3 left = exp(-far*subGone);
    return colour*left + subWater(ray/max(far,1e-3),max(0.,subSea.z - eye.y))*(1. - left);
  }
  // Beams and bulbs. Returns what comes back to the lens.
  vec3 subLamps(vec3 albedo, vec3 p, vec3 n, vec3 v, float rough, float metal, float thin) {
    vec3 sum = vec3(0.), shine = mix(vec3(.05),albedo,metal), body = albedo*(1. - metal);
    float power = 2./max(.02,rough*rough*rough*rough) - 2.; power = clamp(power,2.,900.);
    vec3 gone = subGone*subSea.x;
    for (int i = 0; i < ${beamRoom}; i++) {
      if (subBeamTone[i].r + subBeamTone[i].b <= 0.) continue;
      vec3 to = subBeamAt[i].xyz - p; float d2 = dot(to,to), reach = subBeamAt[i].w;
      if (d2 > reach*reach) continue;
      float d = sqrt(d2); vec3 l = to/d;
      float c = dot(-l,subBeamWay[i].xyz), edge = subBeamWay[i].w;
      float cone = smoothstep(edge,mix(edge,1.,.45),c); cone = cone*(.55 + .45*smoothstep(mix(edge,1.,.6),1.,c)) + .05*smoothstep(edge - .5,edge,c);
      float fall = 1. - d2/(reach*reach); fall *= fall/(1. + .030*d2);
      vec3 light = subBeamTone[i]*cone*fall*exp(-d*gone*.8);
      float face = dot(n,l), lit = max(0.,face*(1. - thin*.4) + thin*.4);
      vec3 h = normalize(l + v);
      sum += light*(body*lit + shine*pow(max(0.,dot(n,h)),power)*(power + 8.)*.04*step(0.,face));
    }
    for (int i = 0; i < ${bulbRoom}; i++) {
      vec3 to = subBulbAt[i].xyz - p; float d2 = dot(to,to), reach = subBulbAt[i].w;
      if (d2 > reach*reach) continue;
      float d = sqrt(d2) + 1e-4; vec3 l = to/d;
      float fall = 1. - d2/(reach*reach); fall *= fall/(1. + 1.1*d2);
      vec3 light = subBulbTone[i]*fall*exp(-d*gone*.5);
      float lit = max(0.,dot(n,l)*.72 + .28);
      vec3 h = normalize(l + v);
      sum += light*(body*lit + shine*pow(max(0.,dot(n,h)),power)*(power + 8.)*.03);
    }
    return sum;
  }
  vec3 subShade(vec3 albedo, vec3 own, vec3 p, vec3 n, vec3 v, float rough, float metal, float thin, vec3 eye) {
    float depth = max(0.,subSea.z - p.y);
    vec3 top = subTop*exp(-depth*subDim.x*vec3(1.9,1.05,.80));
    // The dark under the boat, softer the further down.
    vec3 b = p - subBody.xyz; float below = max(0.,-b.y), wide = subBody.w*(1. + below*.10);
    float shade = 1. - .78*(1. - smoothstep(wide*.35,wide*1.25,length(b.xz - subDim.zw*below)))*step(b.y,0.)/(1. + below*.09);
    float up = n.y*.5 + .5;
    vec3 light = top*mix(subDim.y,.62,up*up)*mix(1.,shade,.75);
    float net = subThreads((p.xz - subHome.xz + subDim.zw*depth)*1.05,subSea.y*.9)*subSea.w*exp(-depth*.055);
    light += top*max(0.,n.y*.82 + .18)*(.30 + 1.45*net)*shade;
    light += top*thin*(.18 + .5*net)*shade;
    vec3 body = albedo*(1. - metal), f0 = mix(vec3(.045),albedo,metal);
    vec3 r = reflect(-v,n); float graze = pow(1. - max(0.,dot(n,v)),5.);
    vec3 seen = subWater(normalize(mix(r,n,rough*.6)),depth)*(1. + 1.4*metal) + top*pow(max(0.,r.y),mix(24.,3.,rough))*(1. - rough*.7)*(.35 + net);
    seen = mix(seen,vec3(dot(seen,vec3(.25,.50,.25)))*1.25,.72*metal); // brass stays brass
    vec3 c = body*light + seen*(f0 + (1. - f0)*graze*(1. - rough)*.8)*mix(1.,shade,.5);
    c += subLamps(albedo,p,n,v,rough,metal,thin) + own;
    return subVeil(c,p,eye);
  }
`

export interface Soak {
  /** Runs before the light: change subAlbedo, subOwn (light of its own), subN, subRough, subMetal, subThin (lets light through). subP is where, in the place's own metres. */
  readonly code?:string
  /** Declarations for it. */
  readonly head?:string
  /** In place of begin_vertex: must leave transformed. */
  readonly vertex?:string
  readonly vertexHead?:string
  readonly uniforms?:Readonly<Record<string,T.IUniform>>
  /** Names the variant. Needed with any of the above. */
  readonly key?:string
}
const soaked=new WeakSet<T.Material>()
/** Gives a material that Three lights the light of the submarine's places. Once a material. */
export function soak<M extends T.Material>(material:M,{code='',head='',vertex,vertexHead='',uniforms={},key=''}:Soak={}):M {
  if(soaked.has(material))return material
  soaked.add(material)
  const before=material.onBeforeCompile, keyed=material.customProgramCacheKey!==T.Material.prototype.customProgramCacheKey
  const name=material.customProgramCacheKey.bind(material), old=name()
  material.onBeforeCompile=function(shader,renderer) {
    before.call(material,shader,renderer)
    Object.assign(shader.uniforms,subLight,uniforms)
    if(vertex)shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',()=>vertex)
    if(vertexHead||vertex)shader.vertexShader=shader.vertexShader.replace('#include <common>',()=>'#include <common>\nuniform vec4 subSea;\n'+vertexHead)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',()=>'#include <common>\n'+subGLSL+head)
      .replace('#include <opaque_fragment>',()=>/* glsl */`
      {
        vec3 subAt = cameraPosition - (vec4(vViewPosition,0.)*viewMatrix).xyz, subV = normalize(cameraPosition - subAt), subP = subAt - subHome;
        vec3 subN = normalize((vec4(normal,0.)*viewMatrix).xyz), subAlbedo = diffuseColor.rgb, subOwn = totalEmissiveRadiance;
        float subThin = 0.;
        #ifdef STANDARD
          float subRough = roughnessFactor, subMetal = metalnessFactor;
        #else
          float subRough = .82, subMetal = 0.;
        #endif
        ${code}
        if (subSea.x > .5) {
          outgoingLight = subShade(subAlbedo,subOwn,subAt,subN,subV,subRough,subMetal,subThin,cameraPosition);
          reflectedLight.indirectDiffuse = outgoingLight*.62; reflectedLight.indirectSpecular = vec3(0.);
        } else outgoingLight += subLamps(subAlbedo,subAt,subN,subV,subRough,subMetal,subThin) + (subOwn - totalEmissiveRadiance);
      }
      #include <opaque_fragment>`)
  }
  material.customProgramCacheKey=()=>(keyed?name():old)+'|sub-3'+key
  material.needsUpdate=true
  return material
}
/** Every material below a root. */
export function soakAll(root:T.Object3D) {
  root.traverse(o=>{
    const m=(o as T.Mesh).material
    if(!m)return
    for(const one of Array.isArray(m)?m:[m])if(one instanceof T.MeshStandardMaterial||one instanceof T.MeshLambertMaterial||one instanceof T.MeshPhongMaterial)soak(one)
  })
}

// ---------- lamps, one frame at a time ----------
const tint=new T.Color()
let beams=0, bulbs=0
/** A new frame: every lamp has to be named again. */
export function lampsOut() {
  beams=bulbs=0
  for(const v of subLight.subBeamTone.value)v.set(0,0,0)
  for(const v of subLight.subBulbAt.value)v.set(0,-9999,0,.01)
}
/** wide: the half angle in radians. power 6 is a good headlamp. */
export function beam(at:T.Vector3,way:T.Vector3,wide:number,reach:number,colour:T.ColorRepresentation,power:number) {
  if(beams>=beamRoom||power<=0)return
  const i=beams++
  tint.set(colour)
  subLight.subBeamAt.value[i].set(at.x,at.y,at.z,reach)
  subLight.subBeamWay.value[i].set(way.x,way.y,way.z,Math.cos(wide))
  subLight.subBeamTone.value[i].set(tint.r*power,tint.g*power,tint.b*power)
}
export function bulb(x:number,y:number,z:number,reach:number,colour:T.ColorRepresentation,power:number) {
  if(bulbs>=bulbRoom||power<=0)return
  const i=bulbs++
  tint.set(colour)
  subLight.subBulbAt.value[i].set(x,y,z,reach)
  subLight.subBulbTone.value[i].set(tint.r*power,tint.g*power,tint.b*power)
}

// ---------- waters ----------
export interface Water {
  readonly top:readonly [number,number,number], readonly deep:readonly [number,number,number], readonly gone:readonly [number,number,number]
  /** Dark with depth, light on undersides, the lean of the light. */
  readonly dim:readonly [number,number,number,number]
  readonly net:number
}
export const waters={
  /** A clear June day in the bay. */
  day:{top:[2.35,2.30,1.95],deep:[.030,.235,.300],gone:[.082,.036,.030],dim:[.034,.20,-.28,.16],net:1},
  /** Christmas night under the ice: moon and northern lights through half a metre of it. */
  ice:{top:[.66,.86,.82],deep:[.008,.060,.118],gone:[.052,.028,.024],dim:[.025,.28,.10,.05],net:.55},
} as const satisfies Record<string,Water>
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
/** The water of a place, or something between two of them. */
export function pourWater(a:Water,b:Water=a,k=0) {
  const {subTop,subDeep,subGone,subDim,subSea}=subLight, m=(i:number,x:readonly number[],y:readonly number[])=>mix(x[i],y[i],k)
  subTop.value.setRGB(m(0,a.top,b.top),m(1,a.top,b.top),m(2,a.top,b.top))
  subDeep.value.setRGB(m(0,a.deep,b.deep),m(1,a.deep,b.deep),m(2,a.deep,b.deep))
  subGone.value.set(m(0,a.gone,b.gone),m(1,a.gone,b.gone),m(2,a.gone,b.gone))
  subDim.value.set(m(0,a.dim,b.dim),m(1,a.dim,b.dim),m(2,a.dim,b.dim),m(3,a.dim,b.dim))
  subSea.value.w=mix(a.net,b.net,k)
}
