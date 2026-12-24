import * as T from 'three'

// Being in the water, for everything that can be. From above, a fish or a
// stone under the surface is drawn where the surface is, bent to the eye
// and tinted by the water over it, so the river that is already there keeps its
// own light and depth. From below it stands in clear green water: the sun comes
// in steeper than outside, gathers in moving nets, loses its red first and
// fades into the distance. One place owns the level at a time.
export const wet={
  /** The frame of the place: its y is 0 on the surface. */
  wetPlace:{value:new T.Matrix4()},
  wetBack:{value:new T.Matrix4()},
  /** 1 while the lens is under. */
  wetUnder:{value:0},
  wetTime:{value:0},
  /** To the sun, in the frame of the place, bent by the surface. */
  wetSun:{value:new T.Vector3(.3,.78,.5).normalize()},
  wetLight:{value:new T.Color(1.9,1.72,1.3)},
  wetSky:{value:new T.Color(.42,.62,.62)},
  wetDeep:{value:new T.Color(.013,.058,.066)},
  wetFar:{value:new T.Color(.074,.214,.196)},
  wetHigh:{value:new T.Color(.46,.72,.60)},
  /** Per metre. */
  wetFog:{value:.098},
  wetFlow:{value:-.9},
  /** 0 to 1: how much the water hides of a fish that floats in it. */
  wetOver:{value:.4},
  /** White water and drops in the light of the day, above the surface. */
  wetFroth:{value:new T.Color(1.02,1.08,1.12)},
}
const own=new T.Vector3()
/** The water lies in this frame from now on, and the sun stands in this direction of the valley. */
export function wetFrame(sun:T.Vector3,place:T.Matrix4) {
  own.copy(sun).transformDirection(wet.wetBack.value.copy(place).invert())
  const flat=Math.hypot(own.x,own.z)||1, bent=Math.min(.68,flat/1.33/Math.hypot(flat,own.y))
  wet.wetSun.value.set(own.x/flat*bent,Math.sqrt(1-bent*bent),own.z/flat*bent)
  wet.wetPlace.value.copy(place)
}

export const wetGLSL=/* glsl */`
  uniform mat4 wetPlace, wetBack;
  uniform float wetUnder, wetTime, wetFog, wetFlow, wetOver;
  uniform vec3 wetFroth, wetSun, wetLight, wetSky, wetDeep, wetFar, wetHigh;
  float wetHash(vec2 p) { vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float wetNoise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(wetHash(i),wetHash(i+vec2(1.,0.)),f.x),mix(wetHash(i+vec2(0.,1.)),wetHash(i+vec2(1.,1.)),f.x),f.y);
  }
  // Two sheets of bent light that slide over each other. The light gathers in
  // thin closed lines, and brighter where they cross.
  float wetNet(vec2 p) {
    float t=wetTime, v=0., k=1.;
    vec2 q=p*1.15;
    for(int i=0;i<3;i++) {
      q=mat2(.8,.6,-.6,.8)*q*1.32+vec2(1.7,9.2);
      vec2 w=q+.62*vec2(sin(q.y*1.6+t*1.35),cos(q.x*1.5-t*1.15));
      float r=.5*abs(sin(w.x)+sin(w.y*1.07+.6*sin(w.x*.5+t*.4)));
      v+=k*pow(1.-min(1.,r),7.);
      k*=.7;
    }
    return v;
  }
  // What one sees where the water goes on: dark below, green ahead, bright above, a glow where the sun is.
  vec3 wetMurk(vec3 ray) {
    vec3 c=mix(wetDeep,wetFar,smoothstep(-.75,.12,ray.y));
    c=mix(c,wetHigh,smoothstep(.02,.85,ray.y));
    float to=max(0.,dot(ray,wetSun));
    return c+wetLight*vec3(.44,.43,.31)*(.34*pow(to,5.)+.75*pow(to,30.));
  }
  vec3 wetFall(float deep) { return exp(-max(0.,deep)*vec3(.40,.085,.135)); }
  // p, n and eye in the frame of the place.
  vec3 wetLit(vec3 albedo,vec3 p,vec3 n,vec3 ray,float gloss,float silver) {
    float deep=-p.y;
    vec3 fall=wetFall(deep);
    float net=wetNet((p.xz-wetSun.xz/wetSun.y*p.y)*(1.-.0*deep));
    float sharp=mix(1.,.55,smoothstep(.4,3.4,deep));
    vec3 sun=wetLight*fall*(.34+sharp*1.9*net);
    float facing=max(0.,dot(n,wetSun)*.86+.14);
    vec3 sky=wetSky*fall*(.52+.48*n.y)+wetFar*.55*(.6-.4*n.y);
    vec3 c=albedo*(sun*facing+sky);
    vec3 mirror=reflect(ray,n);
    float edge=pow(1.-max(0.,-dot(ray,n)),4.);
    c+=silver*mix(.35,1.,edge)*wetMurk(mirror)*(1.+1.4*net*max(0.,mirror.y));
    c+=gloss*wetLight*fall*(.2+1.3*net)*pow(max(0.,dot(mirror,wetSun)),46.);
    return c;
  }
  // A lit colour, as the lens has it from under the surface or through it.
  vec4 wetSeen(vec4 dry,vec3 albedo,vec3 p,vec3 n,float gloss,float silver) {
    vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz, way=p-eye;
    float far=length(way);
    vec3 ray=way/max(.001,far);
    if(wetUnder>.5) {
      if(p.y>.02) return dry;
      vec3 c=wetLit(albedo,p,n,ray,gloss,silver);
      return vec4(mix(wetMurk(ray),c,exp(-pow(far*wetFog,1.35))),dry.a);
    }
    if(p.y>=0.) return dry;
    float deep=-p.y, down=max(.16,-ray.y);
    // The surface keeps the sky at flat angles and lets the eye in from above.
    float open=1.-pow(1.-down,3.2);
    vec2 on=p.xz-ray.xz/ray.y*p.y;
    float ripple=wetNoise(on*vec2(3.1,1.7)+vec2(0.,-wetFlow*1.7*wetTime))+.6*wetNoise(on*vec2(7.3,5.1)+vec2(wetTime*.7,-wetFlow*5.*wetTime));
    vec3 c=wetLit(albedo,p,n,ray,gloss*.4,silver*.4);
    vec3 through=exp(-deep*vec3(.62,.20,.24)/max(.5,down));
    c=mix(vec3(.012,.085,.09),c*1.05,through);
    float cover=exp(-deep*.40)*(.30+.70*open)*(.78+.34*ripple)*smoothstep(-.0,.05,deep+.02);
    return vec4(c,dry.a*clamp(cover*1.12,0.,.94));
  }
`
export const wetClipGLSL=/* glsl */`
  // Bends and flattens what is under water onto the surface for a lens above it.
  // rise: how far over the water it still counts as floating. What floats is half in and half out, and both halves have
  // to lie in one order with everything beside and under it: the back of a fish before the handle of the net behind him.
  vec4 wetClip(vec3 p,mat4 toClip,float rise) {
    vec4 clip=toClip*wetPlace*vec4(p,1.);
    vec3 eye=(wetBack*vec4(cameraPosition,1.)).xyz, seen=p;
    if(wetUnder>.5||p.y>=rise||eye.y<.12) return clip;
    if(p.y<0.) {
      seen.y*=.74;
      vec2 sway=vec2(sin(p.x*2.1+p.z*3.3+wetTime*2.6),cos(p.z*2.7-p.x*1.7+wetTime*2.1));
      seen.xz+=sway*.022*min(1.,-p.y);
    }
    vec4 low=toClip*wetPlace*vec4(seen,1.);
    vec3 hit=mix(eye,seen,(eye.y-.075)/(eye.y-seen.y));
    vec4 top=toClip*wetPlace*vec4(hit,1.);
    low.z=(top.z/top.w+.012*(low.z/low.w-top.z/top.w))*low.w;
    return low;
  }
  vec4 wetClip(vec3 p,mat4 toClip) { return wetClip(p,toClip,.075); }
`

/** What every shader of my own does at the end. */
export const wetEnd='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'

export interface Wetting {
  /** A stone that stands out of the water, dark and shining where the river licks it. For a lens above there are two halves of it:
   *  what is dry, and the foot, which one sees through the water and loses within a metre. The foot hides nothing: whatever floats lies in front of it. */
  stone?:'top'|'foot'
  /** How it shines under water: a highlight, and how much of the water it mirrors. GLSL, may read diffuseColor. */
  gloss?:string
  silver?:string
  /** The water lies over what is in it, seen from the bank: darker and thinner the deeper, and a bright line where it ends.
   *  GLSL, 0 to 1: how much. */
  veil?:string
  /** Joins the key of the program. */
  key:string
}
/** Any material of the valley, able to go under. The mesh may be instanced. Call it last. */
export function wetted<M extends T.MeshStandardMaterial|T.MeshBasicMaterial|T.MeshLambertMaterial>(material:M,{gloss='.35',silver='0.',stone,veil,key}:Wetting):M {
  const before=material.onBeforeCompile
  material.transparent=true
  if(stone==='foot')material.depthWrite=false
  material.onBeforeCompile=function(shader,renderer) {
    before.call(this,shader,renderer)
    Object.assign(shader.uniforms,wet)
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWet;\n'+wetGLSL+wetClipGLSL)
      .replace('#include <project_vertex>',`
        vec4 mvPosition=vec4(transformed,1.);
        #ifdef USE_BATCHING
          mvPosition=batchingMatrix*mvPosition;
        #endif
        #ifdef USE_INSTANCING
          mvPosition=instanceMatrix*mvPosition;
        #endif
        vWet=(wetBack*modelMatrix*mvPosition).xyz;
        mvPosition=modelViewMatrix*mvPosition;
        gl_Position=wetClip(vWet,projectionMatrix*viewMatrix,${stone?'0.':'.075'});`)
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWet;\n'+wetGLSL)
      .replace('#include <opaque_fragment>',`#include <opaque_fragment>
        {
          #ifdef FLAT_NORMAL_FREE
            vec3 wetN=vec3(0.,1.,0.);
          #else
            vec3 wetN=normalize((wetBack*vec4((vec4(WET_NORMAL,0.)*viewMatrix).xyz,0.)).xyz);
          #endif
          ${stone==='top'?'if(wetUnder<.5&&vWet.y<0.) discard;':stone?'if(wetUnder>.5||vWet.y>=0.) discard;':''}
          ${stone?'gl_FragColor.rgb*=mix(.42,1.,smoothstep(.03,.17,vWet.y+.07*wetNoise(vWet.xz*7.+vWet.y*5.)-.02*sin(wetTime*1.9+vWet.x*3.)));':''}
          if(wetUnder>.5&&vWet.y>.015) discard;
          gl_FragColor=wetSeen(gl_FragColor,diffuseColor.rgb,vWet,wetN,${gloss},${silver});
          ${veil?`if(wetUnder<.5) {
            float in_=smoothstep(0.,.11,-vWet.y), wet_=step(vWet.y,0.);
            float over=${veil}, lap=1.-smoothstep(.003,.010,abs(vWet.y+.012*(wetNoise(vWet.xz*13.+vec2(0.,wetTime*1.3))-.5)));
            gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*vec3(.36,.62,.64)+vec3(0.,.018,.022),wet_*over*(.45+.55*in_));
            gl_FragColor.a*=1.-wet_*over*(.12+.50*in_);
            gl_FragColor.rgb=mix(gl_FragColor.rgb,wetFroth*.85,lap*over*.55);
          }`:''}
          ${stone==='foot'?'gl_FragColor.a*=exp(vWet.y*1.6)*smoothstep(-.62,-.03,vWet.y);':''}
        }`)
      .replace(/WET_NORMAL/g,material instanceof T.MeshBasicMaterial?'vec3(0.,0.,1.)':'normal')
  }
  const own=material.customProgramCacheKey
  material.customProgramCacheKey=function() { return own.call(this)+'|wet '+key }
  return material
}
