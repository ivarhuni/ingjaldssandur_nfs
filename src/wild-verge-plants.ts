import * as T from 'three'
import { activeGraphics } from './graphics'
import { skyDirection, type SkyLight } from './sky'
import { drain, type Steps } from './steps'
import type { Track } from './types'

export function sequence(seed:number) {
  return ()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
}

// The broad tile is a bed of bent leaves. Reserve the narrow strip for
// one feathered ear, on two crossed planes at the tip of each taller stem.
// Premultiply before mip filtering, then unassociate in the surface shader.
function* meadowPrint():Steps<Uint8Array<ArrayBuffer>> {
  const w=512,h=192,pixels=new Uint8ClampedArray(w*h*4)
  const random=sequence(3627)
  function stroke(x:number,y:number,r:number,l:number,warmth:number,limit=444) {
    for(let u=Math.ceil(x-r-.5);u<x+r+.5;u++) {
      if(u<1 || u>=limit)continue
      const a=Math.min(1,r+.5-Math.abs(u-x)),k=(w*y+u)*4
      pixels[k]=pixels[k]*(1-a)+a*Math.min(255,l*warmth)
      pixels[k+1]=pixels[k+1]*(1-a)+a*Math.min(255,l)
      pixels[k+2]=pixels[k+2]*(1-a)+a*l*.83
      pixels[k+3]=pixels[k+3]*(1-a)+a*255
    }
  }
  for(let i=0;i<395;i++) {
    if(i%50===0) yield
    // Gaps between small rooted crowns break the dark, straight line
    // otherwise left by the buried edge at grazing camera angles.
    const root=.106+.131*(i%7)+.053*(random()-.5),fan=random()-.5
    const curl=.34*fan+.19*(root-.5)
    const rise=h*(.32+.64*random())*(1-1.76*(root-.5)**2-.58*fan*fan)
    const tone=.58+.41*random(),width=1.34+2.42*random()
    const warm=random()<.1 ? 1.38 : .7
    for(let y=0;y<rise;y++) {
      const t=y/rise,x=448*(root+t*(.026+curl*(.28+.72*t)))
      const r=width*(1-t*.89)
      const lit=tone*(53+123*t+50*t*t)
      stroke(x,y,r,lit,warm+.29*t)
      // The longitudinal fold catches the sky along one edge.
      stroke(x-.52*r,y,r*.38,lit*1.19,warm+.28*t)
    }
  }
  for(let y=0;y<h;y++) {
    const t=y/h,mid=479+5*t*t
    stroke(mid,y,3.1*(1-t)+.39,116+96*t,.96,w)
    for(const side of [-1,1]) {
      const age=(y+(side+1)*4)%15/15
      const reach=Math.sin(t*Math.PI)*(5+16*age)
      stroke(mid+side*reach,y,2.8*(1-age)+.33,171+63*age,1.1,w)
      stroke(mid+side*reach*.46,y,3.2*(1-age)+.39,146+69*age,1.04,w)
    }
  }
  return new Uint8Array(pixels.buffer)
}

let print:Uint8Array<ArrayBuffer>|undefined
export function* wildSteps():Steps<void> { print??=yield* meadowPrint() }
function undergrowth() {
  const map=new T.DataTexture(print??=drain(meadowPrint()),512,192)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}

type Point=[number,number,number]
const turn=Math.PI*2

// A tuft and a separate flowering spray share one shader. Ground cover
// uses positive U, blades -1, petals -2 and the pollen disc -3.
export function plants(flowers:boolean) {
  const positions:number[]=[],tones:number[]=[],uv:number[]=[],indices:number[]=[]
  const random=sequence(flowers?8381:4227)
  const color=new T.Color()
  function vertex([x,y,z]:Point,hex:number,level=1,u=-1,v=0) {
    color.setHex(hex).multiplyScalar(level)
    const index=positions.length/3
    positions.push(x,y,z)
    tones.push(color.r,color.g,color.b)
    uv.push(u,v)
    return index
  }
  const strip=(i:number)=>indices.push(i,i+1,i+2,i+2,i+1,i+3)
  if(!flowers) {
    // A low skirt under the blades, with broken sloping tops. Each is
    // fixed to the terrain, even as the camera passes close beside it.
    for(let i=0;i<3;i++) {
      const a=i*turn/3+.23*i
      const u=Math.cos(a),v=Math.sin(a),k=positions.length/3
      for(const y of [0,1])for(const sign of [-1,1]) {
        const r=sign*(y?.64:.567)
        vertex([r*u+.14*v,y?(.69+.22*random()):-.12,r*v-.14*u],0x86a95a,1,(sign+1)*.4375,y)
      }
      strip(k)
    }
  }
  // Uneven blade lengths, curling through a brighter central fold.
  for(let i=0;i<(flowers?4:10);i++){
    const a=2.4*i+random(),u=Math.cos(a),v=Math.sin(a)
    const r=.03+.21*random(),lean=.11+.185*random()
    const w=.007+.01*random(),h=(flowers?.24:.51)+.37*random()
    const c=i%5?0x7f9e48:0xbbb15b
    const blade=(x:number,y:number,z:number):Point=>[u*x-v*z,y,v*x+u*z]
    const k=vertex(blade(r,-.081,-w),0x263918)
    vertex(blade(r,-.081,w),0x374019)
    vertex(blade(r+.27*lean,h*.74,-w*.61),c,.63)
    vertex(blade(r+.27*lean,h*.74,w*.61),c,1.15)
    vertex(blade(r+lean,h,0),c,1.57)
    strip(k)
    indices.push(k+2,k+3,k+4)
  }
  for(let i=0;i<(flowers?5:2);i++){
    const a=i*2.44+.31,u=Math.cos(a),v=Math.sin(a)
    const r=.056+.15*random(),rise=.72+.29*random()
    const tip=.115+.134*random()
    const stalk=(along:number,up:number,w:number):Point=>[along*u-v*w,up,along*v+u*w]
    const k=vertex(stalk(r,-.07,-.005),0x26381c)
    vertex(stalk(r,-.07,.005),0x2f481d)
    vertex(stalk(r+tip,rise,-.0034),0xafb44a)
    vertex(stalk(r+tip,rise,.0034),0xc5c36a)
    strip(k)
    if(!flowers) {
      // Cross the ear along its own leaning axis. No billboard rotation
      // when the camera goes by, and no change in the triangle count.
      for(const cross of [false,true]) {
        const first=positions.length/3
        for(const t of [0,1])for(const side of [-1,1]) {
          const w=side*.029,tilt=.28
          const point=stalk(r+tip+t*.048+(cross?w:0),rise+t*.17-(cross?w*tilt:0),cross?0:w)
          vertex(point,0xe6c779,t?1.17:.83,side>0?1:.875,t)
        }
        strip(first)
      }
      continue
    }
    const [x,y,z]=stalk(r+tip,rise,0)
    // Five individual, gently cupped petals. Turn the face of each
    // flower differently so it keeps its volume past a low chase lens.
    const radius=.042+.03*random(),tilt=.35+.7*random()
    function petal(j:number,f:number,dy:number):Point {
      const b=a+j*turn/5,dx=radius*Math.cos(b)*f,dz=radius*Math.sin(b)*f
      return [x+dx,y+dy*radius+tilt*(dx*u+dz*v),z+dz]
    }
    const pollen=vertex(petal(0,0,.244),0xffd149,1,-3)
    for(let j=0;j<5;j++){
      const l=vertex(petal(j-.5,.37,.09),0xffb218,1,-3)
      vertex(petal(j+.5,.37,.09),0xe98f12,1,-3)
      const q=vertex(petal(j-.5,.235,.09),0xffe6bf,.52,-2)
      vertex(petal(j+.5,.235,.09),0xfff1d4,.64,-2)
      vertex(petal(j-.33,1,.23),0xfff8e5,.87,-2)
      vertex(petal(j+.33,1,.37),0xffffff,1.32,-2)
      indices.push(pollen,l,l+1)
      strip(q)
    }
  }
  const shape=new T.BufferGeometry()
  shape.setIndex(indices)
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  return shape
}

export const meadowLight={day:0xfff9eb,sunset:0xffc292,rain:0x96a8b3,aurora:0x687ba1} as const

export function wildMaterial(track:Track,time:T.Uniform<number>,light:SkyLight) {
  const material=new T.MeshBasicMaterial({
    map:undergrowth(),side:T.DoubleSide,alphaTest:.29,alphaToCoverage:activeGraphics().msaa>0,
    vertexColors:true,toneMapped:false,userData:{castShadow:false},
  })
  material.color.setHex(meadowLight[light])
  material.onBeforeCompile=shader=>{
    shader.uniforms.wind=time
    shader.uniforms.direction={value:skyDirection(track,light)}
    shader.uniforms.sunshine={value:light==='day'||light==='sunset'?1:0}
    shader.uniforms.gust={value:light==='rain'?1.21:1}
    shader.vertexShader=/* glsl */`
      uniform float wind,sunshine,gust;
      uniform vec3 direction;
      attribute vec4 root,axis,patchTint;
    `+shader.vertexShader.replace('#include <begin_vertex>',/* glsl */`
      vec3 view=cameraPosition-root.xyz;
      float range=length(view);
      float fade=1.-smoothstep(28.,49.,range);
      float bend=max(0.,position.y);
      float height=position.y*abs(root.w);
      #ifdef WINTER
        // Flowering heads disappear under the snow. A little of the
        // wind-combed lower growth still catches the low winter light.
        fade*=root.w<0.?0.:.62;
        height*=.46;
      #endif
      vec2 spread=mat2(axis.xy,vec2(-axis.y,axis.x))*position.xz;
      float ripple=dot(root.xz,vec2(.52,.22))+wind*3.45;
      float wave=.129+.09*gust*sin(ripple)+.04*sin(5.07*wind+dot(root.xz,vec2(1.77,.27))+position.x*2.);
      #ifdef WINTER
        wave*=.41;
      #endif
      vec2 sway=vec2(.92,.39)*max(height,0.)*bend*wave;
      vec2 offset=spread-sway;
      float y=height*(1.-.5*wave*wave*bend)+dot(spread,axis.zw);
      vec3 transformed=root.xyz+vec3(offset.x,y,offset.y)*fade;
      float through=max(0.,-dot(view,direction)/max(.1,range));
      float light=through*through*sunshine*min(1.,bend);
      if(uv.x < -1.5) {
        if(uv.x > -2.5) vColor.rgb*=patchTint.rgb;
        vColor.rgb*=1.09+.41*light;
      } else {
        if(root.w>0.) vColor.rgb*=patchTint.rgb;
        // Light the tips above the neighbours, with the wind exposing
        // successive flanks to the sun. Keep the hollow cool and dark.
        float flank=dot(spread,direction.xz)*sunshine;
        vColor.rgb*=patchTint.a*(.85+.08*sin(ripple+spread.y)+.38*flank+.29*light);
        vColor.rgb+=vec3(.14,.12,.029)*light;
      }
    `)
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',/* glsl */`
      if(vMapUv.x>=0.) {
        vec4 cover=texture2D(map,vMapUv);
        diffuseColor.rgb*=cover.rgb/max(.016,cover.a);
        // Break the straight foot of the outer leaves into the soil.
        vec2 edge=vec2(vMapUv.x*(2./.875)-1.,1.95*max(.52-vMapUv.y,0.));
        diffuseColor.a=cover.a;
        if(vMapUv.x<.875) diffuseColor.a*=1.-smoothstep(.59,1.,dot(edge,edge));
      }
    `).replace('#include <alphatest_fragment>', /* glsl */`
      #ifdef ALPHA_TO_COVERAGE
        if(diffuseColor.a<.065)discard;
        diffuseColor.a=smoothstep(.055,.89,diffuseColor.a);
      #else
        #include <alphatest_fragment>
      #endif
    `)
  }
  return material
}

// A diffuse shadow at the roots, under the arching upper leaves. Share
// the exact planting transforms with the grass and follow the local grade.
export function rootShade() {
  const material=new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
    polygonOffsetUnits:-1,toneMapped:false,color:0x192208,
  })
  material.onBeforeCompile=shader=>{
    shader.vertexShader=/* glsl */`
      attribute vec4 root,axis;
      varying vec2 groundUV;
      varying float strength;
    `+shader.vertexShader.replace('#include <begin_vertex>',/* glsl */`
      float range=distance(cameraPosition,root.xyz);
      float fade=1.-smoothstep(28.,49.,range);
      groundUV=position.xy*vec2(2.,-2.);
      vec2 spread=mat2(axis.xy,vec2(-axis.y,axis.x))*groundUV*.69*fade;
      strength=fade*(.22+.36*root.w);
      #ifdef WINTER
        strength*=.26;
      #endif
      vec3 transformed=root.xyz+vec3(spread.x,dot(spread,axis.zw)+.022,spread.y);
    `)
    shader.fragmentShader='varying vec2 groundUV; varying float strength;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',/* glsl */`
        diffuseColor.a*=strength*(1.-smoothstep(.035,.99,dot(groundUV,groundUV)));
        #include <opaque_fragment>
      `)
  }
  return material
}
