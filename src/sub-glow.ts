import * as T from 'three'
import { subLight } from './sub-light'

/** Soft light round small lamps: one point each, any colour, under water and above it. */
export class Halos {
  readonly points:T.Points
  private readonly at:T.BufferAttribute
  private readonly tone:T.BufferAttribute
  private readonly size={value:900}
  constructor(readonly room:number) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',this.at=new T.BufferAttribute(new Float32Array(room*3),3).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    g.setAttribute('tone',this.tone=new T.BufferAttribute(new Float32Array(room*4),4).setUsage(T.DynamicDrawUsage) as T.BufferAttribute)
    this.points=new T.Points(g,new T.ShaderMaterial({name:'Halos',transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,uniforms:{...subLight,size:this.size},
      vertexShader:/* glsl */`attribute vec4 tone; uniform float size; uniform vec4 subSea; uniform vec3 subGone; varying vec3 c;
        void main() {
          vec4 w = modelMatrix*vec4(position,1.), v = viewMatrix*w; float d = max(.2,-v.z); v.xyz += normalize(-v.xyz)*min(.4,d*.2);
          gl_Position = projectionMatrix*v; gl_PointSize = tone.w > 0. ? clamp(size*tone.w/d,2.,size*.5) : 0.;
          c = tone.rgb*exp(-d*subGone*.6*subSea.x)*smoothstep(.3,1.2,d);
        }`,
      fragmentShader:/* glsl */`varying vec3 c;
        void main() {
          vec2 q = gl_PointCoord*2. - 1.; float r = dot(q,q); if (r > 1.) discard;
          float a = (1. - r)*(1. - r); a = a*a*.55 + .45*exp(-r*22.)*(1. - r);
          gl_FragColor = vec4(c*a,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.a = 0.;
        }`}))
    this.points.name='Halos';this.points.frustumCulled=false;this.points.renderOrder=5
  }
  /** size: metres across. */
  set(i:number,x:number,y:number,z:number,size:number,r:number,g:number,b:number) {this.at.setXYZ(i,x,y,z);this.tone.setXYZW(i,r,g,b,size)}
  off(i:number) {this.tone.setW(i,0)}
  done() {
    this.at.needsUpdate=this.tone.needsUpdate=true
    if(typeof innerHeight==='number')this.size.value=innerHeight*Math.min(2,globalThis.devicePixelRatio||1)*.95
  }
}
