import * as T from 'three'
import { ContactShade, depthShade } from './depth-shade'
import type { GpuTimer } from './gpu-timer'
import { gradeShader, gradeUniforms } from './grade'
import { exposureUniforms, shutterShader, type Expose } from './shutter'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Scatter a little of the brightest light (sun on water, tail lights, snow)
// into the air around it. The world has already passed through the display
// transform. Approximate linear energy for the filter only, never re-encode
// the plate lettering, UI or other midtones.
const vertexShader='void main(){gl_Position=vec4(position,1.);}'
export function diffusionSize(width:number,height:number) {
  return [Math.max(1,Math.ceil(width/4)),Math.max(1,Math.ceil(height/4))] as const
}

export class OpticalGlow {
  private readonly contact?:ContactShade
  private target?:T.WebGLRenderTarget
  private readonly levels=new T.Uniform<T.Texture|null>(null)
  private readonly lens=new T.Uniform(new T.Vector3())
  private readonly exposure=exposureUniforms()
  private readonly sigma=new T.Uniform(0)
  private readonly gather:FullScreenQuad
  private readonly present:FullScreenQuad

  // The timer exists only in bench mode. It marks spans and changes no pass.
  constructor(colour:T.Uniform<T.Texture|null>,relief?:T.DepthTexture|null,private readonly timer?:GpuTimer) {
    if(relief) this.contact=new ContactShade(relief,this.lens)
    this.gather=new FullScreenQuad(new T.ShaderMaterial({
      depthWrite:false,depthTest:false,toneMapped:false,blending:T.NoBlending,
      uniforms:{colour},vertexShader,
      fragmentShader:/* glsl */`
        uniform sampler2D colour;
        void main(){
          ivec2 base=ivec2(gl_FragCoord.xy)*4;
          ivec2 limit=textureSize(colour,0)-1;
          vec4 sum=vec4(0.);
          for(int y=0;y<4;y++) for(int x=0;x<4;x++){
            vec3 c=texelFetch(colour,min(limit,base+ivec2(x,y)),0).rgb;
            // Threshold before the reduction to retain a subpixel sun glint.
            float luma=dot(c,vec3(.2126,.7152,.0722));
            // Keep the brightest coloured lights, but don't make every
            // white meadow or snow bank a uniform light source. Reuse alpha
            // for local exposure at several scales in the final resolve.
            float bright=smoothstep(.67,.96,luma);
            float emitter=smoothstep(.93,1.,max(c.r,max(c.b,c.g)));
            sum+=vec4(c*c*(bright+(1.-bright)*.34*emitter),luma);
          }
          gl_FragColor=sum*(1./16.);
        }
      `,
    }))
    this.present=new FullScreenQuad(new T.ShaderMaterial({
      depthWrite:false,depthTest:false,toneMapped:false,blending:T.NoBlending,
      defines:{SMOOTH_EXPOSURE:1,...(relief && {ROAD_DEPTH:1})},
      uniforms:{colour,levels:this.levels,sigma:this.sigma,lens:this.lens,...this.exposure,...gradeUniforms,
        relief:{value:relief},shelter:{value:this.contact?.output.texture}},vertexShader,
      fragmentShader:/* glsl */`
        uniform sampler2D colour;
        uniform sampler2D levels;
        uniform float sigma;
        ${relief ? depthShade : 'float contactLight(ivec2 p,ivec2 hi,float invZ){return 1.;}'}
        ${shutterShader}
        ${gradeShader}
        const vec3 L=vec3(.2126,.7152,.0722);
        vec3 displayPixel(ivec2 p,ivec2 hi) {
          return texelFetch(colour,clamp(p,ivec2(0),hi),0).rgb;
        }
        // MSAA only covers silhouette edges. Reject isolated speckles in
        // shaded surfaces as well. Opposing samples must agree, so an edge
        // with a different colour on either side is left intact. Preserve
        // the sharp, high-contrast marks of badges and plate lettering.
        vec3 resolveSurface(ivec2 p,ivec2 hi) {
          vec3 c=texelFetch(colour,p,0).rgb;
          vec3 a=displayPixel(p-ivec2(1,0),hi), b=displayPixel(p+ivec2(1,0),hi);
          vec3 u=displayPixel(p-ivec2(0,1),hi), v=displayPixel(p+ivec2(0,1),hi);
          vec2 edge=abs(vec2(dot(a-b,L),dot(u-v,L)));
          vec3 across=(a+b)*.5, along=(u+v)*.5;
          vec2 diff=vec2(dot(across-c,L),dot(along-c,L));
          float isolate=smoothstep(.00002,.0012,diff.x*diff.y);
          vec2 weight=(1.-smoothstep(vec2(.025),vec2(.105),edge))
                     *(1.-smoothstep(vec2(.10),vec2(.25),abs(diff)));
          return c+((across-c)*weight.x+(along-c)*weight.y)*(.065+.19*isolate);
        }
        void main(){
          ivec2 size=textureSize(colour,0);
          vec2 uv=gl_FragCoord.xy/vec2(size);
          vec3 scene=resolveSurface(ivec2(gl_FragCoord.xy),size-1);
          // Keep the plate, silhouette and skyline on the exact still path.
          // Integrate the moving road before adding contact and scattered light.
          vec2 trail;
          float sceneInvZ;
          if(shutterTrail(uv,trail,sceneInvZ)) scene=shutterLight(uv,trail,scene);
          vec4 fine=textureLod(levels,uv,sigma+.45);
          vec4 medium=textureLod(levels,uv,sigma+1.95);
          vec4 broad=textureLod(levels,uv,sigma+3.95);
          vec3 veil=fine.rgb*.43+medium.rgb*.35+broad.rgb*.22;
          // Bring out banks, folds and reflected light on the scale of a
          // wheel rather than sharpening individual gravel pixels.
          float local=clamp(medium.a-broad.a,-.14,.14);
          float y=dot(scene,L);
          float lift=.24*(y-.50)+.34*local;
          vec3 base=scene+scene*(1.-scene)*lift;
          float contact=contactLight(ivec2(gl_FragCoord.xy),size-1,sceneInvZ);
          base*=mix(contact,1.,smoothstep(.68,.98,y));
          // Scattered light depends on local contrast. A bright snowfield
          // or whitewashed facade is not itself a light source.
          veil*=1.-.85*smoothstep(.55,.85,broad.a);
          // The light's grade and its dither finish the frame.
          gl_FragColor=vec4(gradePixel(base+(1.-base)*(.15*veil)),1.);
        }
      `,
    }))
  }

  draw(r:T.WebGLRenderer,w:number,h:number,camera?:T.PerspectiveCamera,expose?:Expose) {
    if(camera) this.lens.value.set(1/camera.near-1/camera.far,1/camera.far,h*camera.projectionMatrix.elements[5]*.5)
    if(!this.target) {
      const [width,height]=diffusionSize(w,h)
      const target=this.target=new T.WebGLRenderTarget(width,height,{
        depthBuffer:false,stencilBuffer:false,minFilter:T.LinearMipmapLinearFilter,
        magFilter:T.LinearFilter,generateMipmaps:true,
      })
      target.texture.name='Sun and lens diffusion'
      this.sigma.value=Math.max(0,Math.log2(h/1152))
      this.levels.value=target.texture
    }
    const timer=this.timer
    try {
      if(this.contact) {
        timer?.begin('contact')
        this.contact.draw(r)
        timer?.end()
      }
      r.setRenderTarget(this.target)
      timer?.begin('gather')
      this.gather.render(r)
    } finally {
      timer?.end()
      r.setRenderTarget(null)
    }
    // A zero ground plane disables the trail without relinking a shader.
    // Photo mode, retry and Motion off never inherit a moving camera.
    this.exposure.horizon.value.setScalar(0)
    expose?.(this.exposure)
    timer?.begin('present')
    try {
      this.present.render(r)
    } finally {
      timer?.end()
    }
  }

  dispose(){
    this.contact?.dispose()
    this.target?.dispose()
    this.target=undefined
    this.levels.value=null
    this.gather.material.dispose()
    this.present.material.dispose()
    this.gather.dispose()
    this.present.dispose()
  }
}
