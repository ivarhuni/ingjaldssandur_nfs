import * as T from 'three'
import { dice } from './kit'

// All the straw of a haystack at once. Every blade is thrown, brakes in the
// air, floats down swinging and stays lying where it fell. The way is a sum of
// the time alone, so thousands cost one draw and no work.

const brake=2.6, fall=5.2, terminal=fall/brake
/** Metres over the start after t seconds. */
export const height=(up:number,t:number)=>(up+terminal)*(1-Math.exp(-brake*t))/brake-terminal*t
/** Seconds until a blade thrown up from `over` metres above the ground lies on it. */
export function landing(over:number,up:number) {
  let a=0, b=(over+(up+terminal)/brake)/terminal+.01
  for(let i=0;i<22;i++){const m=(a+b)/2;if(height(up,m)+over>0)a=m;else b=m}
  return b
}

export class Straw {
  readonly mesh:T.Mesh
  private readonly age={value:-1}
  private readonly from:T.InstancedBufferAttribute
  private readonly toss:T.InstancedBufferAttribute
  private readonly rest:T.InstancedBufferAttribute
  constructor(private readonly many:number) {
    // Two flat leaves across each other: a blade from every side.
    const g=new T.InstancedBufferGeometry(), p:number[]=[], n:number[]=[]
    for(const [y,z] of [[1,0],[0,1]]) {
      for(const [x,k] of [[-.5,-1],[.5,-1],[.5,1],[-.5,-1],[.5,1],[-.5,1]]){p.push(x,k*y,k*z);n.push(0,z,y)}
    }
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
    const slot=(size:number)=>new T.InstancedBufferAttribute(new Float32Array(many*size),size)
    g.setAttribute('strawFrom',this.from=slot(4));g.setAttribute('strawToss',this.toss=slot(4));g.setAttribute('strawRest',this.rest=slot(4))
    g.instanceCount=many
    const m=new T.MeshStandardMaterial({roughness:.75,side:T.DoubleSide,color:0xffffff}), {age}=this
    m.name='Kassabill straw'
    m.onBeforeCompile=shader=>{
      shader.uniforms.strawAge=age
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
uniform float strawAge; attribute vec4 strawFrom, strawToss, strawRest; varying float vStraw;`)
        .replace('#include <beginnormal_vertex>',`float strawNow=strawAge-floor(strawRest.w)*.1, strawT=clamp(strawNow,0.,strawRest.x), strawK=(1.-exp(-${brake.toFixed(2)}*strawT))/${brake.toFixed(2)}, strawLie=smoothstep(strawRest.x-.22,strawRest.x,strawNow);
vec3 strawAt=strawFrom.xyz+vec3(strawToss.x*strawK,(strawToss.y+${terminal.toFixed(2)})*strawK-${terminal.toFixed(2)}*strawT,strawToss.z*strawK);
strawAt.xz+=(1.-strawLie)*.16*strawK*vec2(sin(strawT*2.6+strawFrom.w),cos(strawT*2.1+strawFrom.w*1.7));
float strawYaw=strawFrom.w+strawT*strawToss.w*.4, strawTilt=(1.-strawLie)*(strawFrom.w*3.+strawT*strawToss.w)+strawLie*.12*sin(strawFrom.w*5.);
// Fine beside the lens, never thinner than a picture point far away, and none in the eye.
float strawFar=distance(cameraPosition,(modelMatrix*vec4(strawAt,1.)).xyz), strawWide=clamp(strawFar*.11,.3,1.25)*step(.7,strawFar);
vec3 strawA=vec3(cos(strawTilt)*cos(strawYaw),sin(strawTilt),cos(strawTilt)*sin(strawYaw)), strawB=vec3(-sin(strawYaw),0.,cos(strawYaw)), strawC=cross(strawB,strawA);
vStraw=fract(strawRest.w);
vec3 objectNormal=normalize(strawB*normal.y+strawC*normal.z+vec3(0.,.9,0.));`)
        .replace('#include <begin_vertex>','vec3 transformed=strawAt+strawA*position.x*strawRest.y*step(.7,strawFar)+(strawB*position.y+strawC*position.z)*strawRest.z*strawWide*step(0.,strawNow);')
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vStraw;')
        .replace('#include <color_fragment>','diffuseColor.rgb*=mix(vec3(.60,.40,.12),vec3(1.,.80,.38),vStraw);')
    }
    this.mesh=new T.Mesh(g,m)
    this.mesh.name='Kassabill straw';this.mesh.frustumCulled=false;this.mesh.receiveShadow=true;this.mesh.visible=false
  }
  /** Out of a heap `wide` and `tall`, the way (wx,wz) with `hard` metres a second. floor: how high the ground is. */
  burst(x:number,y:number,z:number,wide:number,tall:number,wx:number,wz:number,hard:number,floor:(x:number,z:number)=>number) {
    const roll=dice(4711), {from,toss,rest}=this
    for(let i=0;i<this.many;i++) {
      const a=roll()*Math.PI*2, u=roll(), r=wide*Math.sqrt(roll())*(1-u*.8), c=Math.cos(a), s=Math.sin(a), px=x+c*r, py=y+.1+u*tall, pz=z+s*r
      const out=1.5+hard*(.25+roll()*.9), up=2+hard*(.3+1.25*roll()**1.5), vx=c*out+wx*hard*.7*roll(), vz=s*out+wz*hard*.7*roll()
      // Where it comes down it lies, however the ground runs there.
      let t=landing(py-y,up)
      const k=(1-Math.exp(-brake*t))/brake;t=landing(Math.max(.02,py-floor(px+vx*k,pz+vz*k)-.02),up)
      from.setXYZW(i,px,py,pz,a);toss.setXYZW(i,vx,up,vz,(roll()-.5)*22);rest.setXYZW(i,t,.2+.34*roll(),.007+.007*roll(),.99*roll())
    }
    this.go()
  }
  private go() {
    for(const b of [this.from,this.toss,this.rest])b.needsUpdate=true
    this.age.value=0;this.mesh.visible=true
  }
  still() {this.mesh.visible=false;this.age.value=-1}
  update(dt:number) {if(this.mesh.visible)this.age.value+=dt}
  dispose() {this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose()}
}
