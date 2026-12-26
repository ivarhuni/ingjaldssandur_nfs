import * as T from 'three'

// Paint that has just been rolled on. It shines, it is a little darker, it lies
// thicker in the grooves between the boards, and it mirrors the sky; five seconds
// later it is dry and dull. The wet front follows the roller by itself, because
// every stroke knows when it was laid. No picture of its own: sixteen strokes as
// thirty-two numbers of four, and one program for all the walls.
//
//   const wet=new WetFront(.113); wet.dress(material)   // after the Coat, before the first picture
//   wet.roll(0,place)                                   // every frame a roller lies on the wall
//   wet.update(dt)                                      // once a frame

/** How many strokes are remembered, and the seconds after which one begins to dry and is dry. */
export const strokes=16, dries=4, dry=5
/** Seconds without a roller on it, after which a stroke is a new one. */
const rest=.2
const f=(x:number)=>x.toFixed(4)

const near=/* glsl */`
  uniform vec4 wetA[${strokes}], wetB[${strokes}];
  uniform float wetNow, wetHalf;
  varying vec3 wetAt;
  // How wet it is here. Strokes that lie side by side are one sheet: the paint itself says where it ends.
  float wetHere() {
    float best=0.;
    for(int i=0;i<${strokes};i++) {
      vec3 way=wetB[i].xyz-wetA[i].xyz, from=wetAt-wetA[i].xyz;
      float s=clamp(dot(from,way)/max(dot(way,way),1e-6),0.,1.), far=length(from-way*s)/wetHalf, age=wetNow-mix(wetA[i].w,wetB[i].w,s);
      best=max(best,(1.-smoothstep(1.02,1.22,far))*(1.-smoothstep(${f(dries)},${f(dry)},age)));
    }
    return best;
  }`
const wet=/* glsl */`
  float wetOn=0.;
  if(coatV.z<8.5) {
    wetOn=wetHere()*smoothstep(.25,.65,textureLod(coatPaint,coatV.xy,0.).a);
    if(wetOn>.002) {
      // Along the edges of a board it lies thicker, and is deeper in colour.
      vec3 side=vSize*.5-abs(vRest);
      diffuseColor.rgb*=1.-wetOn*(.08+.15*(1.-smoothstep(.003,.014,side.y)));
      roughnessFactor=mix(roughnessFactor,.08,wetOn);
      // It fills the grain, and the sky lies in it in soft streaks as long as an arm, with no edge to any of them.
      vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz, along=normalize(cross(up,normalize(vNormal)));
      float ropes=wNoise(wetAt*vec3(30.,1.6,30.))-.5, skin=wNoise(wetAt*vec3(110.,30.,110.))-.5, streak=smoothstep(.30,.95,wNoise(wetAt*vec3(7.5,.8,7.5)+3.7));
      normal=normalize(mix(normal,normalize(vNormal),.85*wetOn)+wetOn*(up*(.22*streak+.035*ropes+.015*skin)+along*(.05*ropes+.015*skin)));
    }
  }`

export class WetFront {
  readonly uniforms
  private next=0
  private now=10
  /** For each roller: its stroke, when it was last on the wall, and which way it goes. */
  private readonly on=new Map<number,{k:number,t:number,up:number}>()
  /** half: metres from the middle of a stroke to its edge. */
  constructor(half:number) {
    const row=()=>({value:Array.from({length:strokes},()=>new T.Vector4(0,-99,0,-99))})
    this.uniforms={wetA:row(),wetB:row(),wetNow:{value:this.now},wetHalf:{value:half}}
  }
  update(dt:number) {this.uniforms.wetNow.value=this.now+=dt}
  /** A roller lies here now, in the space the wall is drawn in. */
  roll(who:number,{x,y,z}:T.Vector3) {
    const {wetA:{value:a},wetB:{value:b}}=this.uniforms, one=this.on.get(who), {now}=this
    if(one&&now-one.t<rest) {
      const end=b[one.k], way=Math.sign(y-end.y), aside=Math.hypot(x-a[one.k].x,z-a[one.k].z)
      if(aside<.02&&(!way||!one.up||way===one.up)){one.up||=way;one.t=now;end.set(x,y,z,now);return}
    }
    const k=this.next;this.next=(k+1)%strokes
    a[k].set(x,y,z,now);b[k].set(x,y,z,now);this.on.set(who,{k,t:now,up:0})
  }
  /** Everything is dry. */
  clear() {for(const {value} of [this.uniforms.wetA,this.uniforms.wetB])for(const s of value)s.set(0,-99,0,-99);this.on.clear()}
  /** How wet the wall is at a place, 0 to 1: what the shader works out, for whoever wants to know it here. */
  at(p:T.Vector3) {
    const {wetA:{value:a},wetB:{value:b},wetNow:{value:now},wetHalf:{value:half}}=this.uniforms, {smoothstep,clamp,lerp}=T.MathUtils
    let most=0
    for(let i=0;i<strokes;i++) {
      way.subVectors(end.set(b[i].x,b[i].y,b[i].z),start.set(a[i].x,a[i].y,a[i].z));from.subVectors(p,start)
      const s=clamp(from.dot(way)/Math.max(way.lengthSq(),1e-6),0,1), far=from.addScaledVector(way,-s).length()/half, age=now-lerp(a[i].w,b[i].w,s)
      most=Math.max(most,(1-smoothstep(far,1.02,1.22))*(1-smoothstep(age,dries,dry)))
    }
    return most
  }
  /** Joiner wood that wears a Coat with paint: its program learns to be wet. */
  dress(material:T.Material) {
    const before=material.onBeforeCompile, key=material.customProgramCacheKey, door='#include <lights_physical_fragment>', maps='#include <lights_fragment_maps>'
    material.onBeforeCompile=(shader,renderer)=>{
      before.call(material,shader,renderer)
      Object.assign(shader.uniforms,this.uniforms)
      if(![door,maps].every(s=>shader.fragmentShader.includes(s))||!shader.fragmentShader.includes('coatPaint'))throw Error('Wet paint needs a painted coat on a finish that is lit')
      shader.vertexShader='varying vec3 wetAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n wetAt=position;')
      shader.fragmentShader=shader.fragmentShader.replace('void main() {',()=>near+'\nvoid main() {').replace(door,()=>wet+'\n'+door)
        .replace(maps,()=>maps+'\n#if defined(RE_IndirectSpecular)\n  // What it mirrors is the light of the sky, not its blue: blue over red would be purple.\n  radiance=mix(radiance,vec3(dot(radiance,vec3(.2126,.7152,.0722))),.8*wetOn)*(1.+1.5*wetOn);\n#endif')
    }
    material.customProgramCacheKey=()=>key.call(material)+'+wet'
    material.needsUpdate=true
  }
}
const way=new T.Vector3(), from=new T.Vector3(), start=new T.Vector3(), end=new T.Vector3()
