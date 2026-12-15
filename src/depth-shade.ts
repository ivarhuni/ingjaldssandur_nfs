import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// Hardware depth varies linearly across an unbroken plane, even in
// perspective. Compare the horizons in opposite directions. A sloped
// road cancels like a flat wall, but the corner between them loses sky.
const shade = /* glsl */`
  uniform highp sampler2D relief;
  uniform vec3 lens;
  float sheltered(ivec2 p, ivec2 hi, ivec2 axis, float center, float z, float reach) {
    vec2 pair = vec2(
      texelFetch(relief,clamp(p+axis,ivec2(0),hi),0).r,
      texelFetch(relief,clamp(p-axis,ivec2(0),hi),0).r);
    vec2 rise = (center-pair)*(lens.x*z);
    float run = length(vec2(axis))/lens.z;
    vec2 horizon = rise*inversesqrt(rise*rise+run*run);
    // Reject unrelated silhouettes such as the valley through a spoiler.
    float dz = max(rise.x,rise.y);
    float range = z*dz/(1.+max(0.,dz));
    return max(0.,horizon.x+horizon.y-.072)*(1.-smoothstep(.25*reach,reach,range));
  }
  void main(){
    ivec2 hi=textureSize(relief,0)-1;
    ivec2 p=min(ivec2(gl_FragCoord.xy)*2,hi);
    float d=texelFetch(relief,p,0).r;
    float z=1./((1.-d)*lens.x+lens.y);
    if(z>=68. || d>=1.) {gl_FragColor=vec4(0.); return;}
    float scale=lens.z/z;
    // Separate wheel arches and window frames from the wider shelter
    // at the foot of a wall. Fixed directions introduce no temporal noise.
    int a=int(clamp(floor(.024*scale+.5),1.,5.));
    int b=int(clamp(floor(.054*scale+.5),2.,10.));
    int c=int(clamp(floor(.174*scale+.5),3.,24.));
    float inner=sheltered(p,hi,ivec2(a,0),d,z,.19)
               +sheltered(p,hi,ivec2(0,a),d,z,.19);
    float middle=sheltered(p,hi,ivec2(b,b),d,z,.48)
                +sheltered(p,hi,ivec2(-b,b),d,z,.48);
    float broad=sheltered(p,hi,ivec2(c,a),d,z,1.05)
               +sheltered(p,hi,ivec2(-a,c),d,z,1.05);
    float darkness=min(.28,(inner*.047+middle*.057+broad*.044))*(1.-smoothstep(24.,68.,z));
    // Store log2 metres as an integer byte and a fractional byte so the
    // upsample can compare relative distances without a float attachment.
    float range=clamp(log2(z)*.08333333+.42,0.,1.)*255.;
    // Keep a full-strength flag even for the faintest contact. A filtered
    // red channel alone could round a one-byte contribution down to zero.
    gl_FragColor=vec4(darkness*3.,floor(range)/255.,fract(range),float(darkness>0.));
  }
`

export const depthShade = /* glsl */`
  uniform highp sampler2D relief;
  uniform sampler2D shelter;
  uniform vec3 lens;
  vec2 tapShade(ivec2 p,float center,float spatial,ivec2 high) {
    vec3 s=texelFetch(shelter,clamp(p,ivec2(0),high),0).rgb;
    float separation=abs((s.g+s.b*(1./255.))-center);
    float weight=spatial*(1.-smoothstep(.001,.006,separation));
    return vec2(s.r,1.)*weight;
  }
  float contactLight(ivec2 p,ivec2 hi,float invZ) {
    // The bilinear footprint is the same four texels as the 9:3:3:1
    // reconstruction below. Account for the padded last row or column
    // on odd-sized screens. Skip the depth reads only if all four are empty.
    ivec2 top=hi/2;
    vec2 uv=(vec2(p)+.5)/(2.*vec2(top+1));
    if(textureLod(shelter,uv,0.).a==0.) return 1.;
    // Still views and subpixel motion reach this point without a depth.
    if(invZ<0.) invZ=(1.-texelFetch(relief,p,0).r)*lens.x+lens.y;
    if(invZ<=1./68.) return 1.;
    float range=.42-log2(invZ)*.08333333;
    ivec2 q=p/2, stepDir=(p&ivec2(1))*2-1;
    // A full-resolution pixel is 1/4 of a half texel away from its
    // nearest centre. Reject samples from other surfaces before blending.
    vec2 s=tapShade(q,range,9.,top)
          +tapShade(q+ivec2(stepDir.x,0),range,3.,top)
          +tapShade(q+ivec2(0,stepDir.y),range,3.,top)
          +tapShade(q+stepDir,range,1.,top);
    return 1.-s.x/(3.*max(s.y,1.));
  }
`

export class ContactShade {
  readonly output:T.WebGLRenderTarget
  private readonly quad:FullScreenQuad
  constructor(depth:T.DepthTexture, lens:T.Uniform<T.Vector3>) {
    const {width,height}=depth.image
    this.output=new T.WebGLRenderTarget(Math.ceil(width/2), Math.ceil(height/2), {
      depthBuffer:false, stencilBuffer:false, minFilter:T.LinearFilter, magFilter:T.LinearFilter,
    })
    this.output.texture.name='Near contact shading'
    this.quad=new FullScreenQuad(new T.ShaderMaterial({
      depthWrite:false,depthTest:false,toneMapped:false,blending:T.NoBlending,
      uniforms:{relief:{value:depth},lens},
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',
      fragmentShader:shade,
    }))
  }
  draw(renderer:T.WebGLRenderer) {
    renderer.setRenderTarget(this.output)
    this.quad.render(renderer)
  }
  dispose(){
    this.output.dispose()
    this.quad.material.dispose()
    this.quad.dispose()
  }
}
