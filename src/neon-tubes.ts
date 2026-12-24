import * as T from 'three'
import type { SkyLight } from './sky'

// Bent glass tubes and their light, in two draws for the whole valley: the
// glow in the air, then the glass on top of it. Every straight piece is one
// instanced quad that always faces the viewer: the fragment shader measures
// its distance to the tube and paints the round glass, the white-hot gas and
// the glow from that one number. There are no real lights and no extra pass.
// The quad of a piece stops where the next piece is nearer, so the glow does
// not knot at the bends, and glows are screened together, never past white.
export const channels=64
export const spinners=2
export interface Glass {
  /** The slot in the level uniform that lights it. */
  readonly channel:number
  readonly color:number
  /** Metres. Zero paints only the glow. */
  readonly radius?:number
  /** How far the glow reaches from the glass, in metres. */
  readonly halo?:number
  /** Strength of the glow, 1 for a sign. */
  readonly glow?:number
  /** Turns with one of the spinners, 1 or 2. */
  readonly spin?:number
  /** On the ground: the glow lies flat round the tube. */
  readonly flat?:boolean
  /** Only a far spark, so a small lit farm still reads across the valley. */
  readonly far?:boolean
  /** A beam: narrow at the lamp, as wide as the halo and gone at its end. */
  readonly beam?:number
}

// How strongly the gas reads against each sky. By day the tube still shows
// its colour, but the air does not glow.
export const neonPower:Readonly<Record<SkyLight,number>>={aurora:1,rain:.92,sunset:.86,day:.42}

export class NeonTubes {
  private readonly data:Record<'a'|'b'|'before'|'after'|'tint'|'tintB'|'look'|'shine',number[]>=
    {a:[],b:[],before:[],after:[],tint:[],tintB:[],look:[],shine:[]}
  readonly levels=new Float32Array(channels)
  // A film can supply its own sign. The shared batch still draws the rest.
  readonly covered={value:new T.Vector2(-1,-1)}
  readonly pivot=Array.from({length:spinners},()=>new T.Vector3())
  readonly axis=Array.from({length:spinners},()=>new T.Vector3(0,0,1))
  readonly angle=new Float32Array(spinners)
  /** Seen from high over the valley a lit farm is a star. 1 from the road. */
  readonly across={value:1}
  get count() { return this.data.a.length/3 }

  /** One bent tube through the points. A gas for each point runs from one
      colour and one switch to the next along the tube. */
  stroke(points:readonly T.Vector3[],gas:Glass|((point:number)=>Glass),closed=false) {
    const n=points.length,last=closed?n:n-1
    const {data}=this
    for(let i=0;i<last;i++) {
      const glass=typeof gas==='function'?gas(i):gas
      const next=typeof gas==='function'?gas((i+1)%n):gas
      const c=glass.color,e=next.color,radius=glass.radius??.05
      const a=points[i],b=points[(i+1)%n]
      const before=closed||i?points[(i+n-1)%n]:a
      const after=closed||i+2<n?points[(i+2)%n]:b
      data.a.push(a.x,a.y,a.z)
      data.b.push(b.x,b.y,b.z)
      data.before.push(before.x,before.y,before.z)
      data.after.push(after.x,after.y,after.z)
      data.tint.push((c>>16&255)/255,(c>>8&255)/255,(c&255)/255)
      data.tintB.push((e>>16&255)/255,(e>>8&255)/255,(e&255)/255)
      data.look.push(radius,glass.halo??1.1,glass.glow??1,glass.spin??0)
      data.shine.push(glass.channel,next.channel,glass.beam??0,glass.far?2:glass.flat?1:0)
    }
  }

  /** The glow first, then the glass. By day there is glass only. */
  meshes(light:SkyLight) {
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,1,2,2,3,0])
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    for(const [name,values] of Object.entries(this.data)) {
      const size=name==='look'||name==='shine'?4:3
      geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(values),size))
    }
    geometry.instanceCount=this.count
    const uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),level:{value:this.levels},covered:this.covered,pivot:{value:this.pivot},
        axis:{value:this.axis},angle:{value:this.angle},across:this.across,pixel:{value:1/540},night:{value:neonPower[light]},
        daylight:{value:light==='day'?1:light==='sunset'?.55:light==='rain'?.4:.2}}
    const shared={uniforms,vertexShader,transparent:true,depthWrite:false,toneMapped:false,fog:true,side:T.DoubleSide} as const
    const draw=(name:string,material:T.ShaderMaterial,order:number)=>{
      const mesh=new T.Mesh(geometry,material)
      mesh.name=name
      // The signs stand all over the valley, and a glow is wider than its tube.
      mesh.frustumCulled=false
      mesh.renderOrder=order
      return mesh
    }
    const glass=draw('Neon · glass',new T.ShaderMaterial({...shared,name:'Neon glass',fragmentShader:glassShader}),5)
    if(light==='day')return [glass]
    return [draw('Neon · glow',new T.ShaderMaterial({...shared,name:'Neon glow',fragmentShader:glowShader,defines:{GLOW:1},
      blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}),4),glass]
  }
}

const vertexShader=/* glsl */`
  attribute vec3 a,b,before,after,tint,tintB;
  attribute vec4 look,shine;
  uniform float level[${channels}];
  uniform vec2 covered;
  uniform vec3 pivot[${spinners}],axis[${spinners}];
  uniform float angle[${spinners}];
  uniform float pixel,fogDensity,across;
  varying vec2 here;
  varying vec4 ends,joints;
  varying vec4 size;
  varying vec3 hue,hueB;
  varying vec4 gas;
  varying float levelB;

  vec3 turned(vec3 p) {
    int s=int(look.w+.5);
    if(s==0)return p;
    vec3 k=axis[s-1],v=p-pivot[s-1];
    float c=cos(angle[s-1]),d=sin(angle[s-1]);
    return pivot[s-1]+v*c+cross(k,v)*d+k*dot(k,v)*(1.-c);
  }
  const float close=.08;
  vec2 flat2(vec3 p) { return p.xy*projectionMatrix[1][1]/max(close,-p.z); }
  void main() {
    if(shine.x>=covered.x && shine.x<covered.y) {gl_Position=vec4(2.,0.,0.,1.);return;}
    vec3 A=(modelViewMatrix*vec4(turned(a),1.)).xyz,B=(modelViewMatrix*vec4(turned(b),1.)).xyz;
    vec3 P=(modelViewMatrix*vec4(turned(before),1.)).xyz,N=(modelViewMatrix*vec4(turned(after),1.)).xyz;
    gas=vec4(level[int(shine.x+.5)],look.z,shine.z,1.);
    levelB=level[int(shine.y+.5)];
    hue=tint;
    hueB=tintB;
    float distance3=length((A+B)*.5);
    #ifdef GLOW
      if(shine.w>.5 && shine.w<1.5) {
        // The same sums in metres on the ground instead of on the screen.
        vec2 p=vec2(0.),q=b.xz-a.xz,d=normalize(q);
        float R=look.y+look.x;
        ends=vec4(p,q);
        joints=vec4(before.xz-a.xz,after.xz-a.xz);
        size=vec4(look.xx,vec2(R));
        here=(position.x<0.?p-d*R:q+d*R)+vec2(-d.y,d.x)*R*position.y;
        float haze=fogDensity*.42*distance3;
        gas.w=exp(-haze*haze);
        vec4 at=modelViewMatrix*vec4(a.x+here.x,mix(a.y,b.y,position.x<0.?-R/max(R*.1,length(q)):1.+R/max(R*.1,length(q))),a.z+here.y,1.);
        at.xyz*=.994;
        gl_Position=projectionMatrix*at;
        return;
      }
    #endif
    bool skip=A.z>-close && B.z>-close;
    #ifndef GLOW
      skip=skip || look.x<=0.;
    #endif
    if(skip) {gl_Position=vec4(2.,2.,2.,1.);return;}
    // Cut a tube that passes the lens at the near plane.
    if(A.z>-close) {A=mix(A,B,(-close-A.z)/(B.z-A.z));P=A;}
    if(B.z>-close) {B=mix(B,A,(-close-B.z)/(A.z-B.z));N=B;}
    if(P.z>-close)P=A;
    if(N.z>-close)N=B;
    vec2 p=flat2(A),q=flat2(B);
    ends=vec4(p,q);
    joints=vec4(flat2(P),flat2(N));
    float scale=projectionMatrix[1][1],nearA=-A.z,nearB=-B.z;
    // A far tube is thinner than a pixel. Hold it at a pixel and a half and
    // keep a small glow, so a lit farm still reads across the valley.
    vec2 true2=look.x*scale/vec2(nearA,nearB);
    vec2 thin=look.x>0.?max(true2,vec2(pixel*.8)):vec2(0.);
    vec2 wide=vec2(gas.z>0.?.22:look.y,look.y)*scale/vec2(nearA,nearB);
    vec2 reach=max(wide,vec2(pixel*(gas.z>0.?0.:shine.w>1.5?26.*across:5.*sqrt(across))));
    size=vec4(thin,reach+thin);
    float haze=fogDensity*.42*distance3/across;
    // Neighbouring strokes share the same few pixels from afar.
    float crowd=clamp(min(wide.x,wide.y)/(pixel*4.5),0.,1.);
    gas.w=exp(-haze*haze)*(shine.w>1.5?smoothstep(70.,380.,distance3):mix(.2,1.,crowd))*(look.x>0.?mix(.45,1.,clamp(min(true2.x,true2.y)/(pixel*.8),0.,1.)):1.);
    #ifdef GLOW
      float R=max(size.z,size.w)+pixel*1.5;
    #else
      float R=max(size.x,size.y)+pixel*1.5;
    #endif
    vec2 d=q-p;
    float l=length(d);
    d=l>1e-6?d/l:vec2(1.,0.);
    here=(position.x<0.?p-d*R:q+d*R)+vec2(-d.y,d.x)*R*position.y;
    float depth=position.x<0.?A.z:B.z;
    // Lift the glow off the wall or roof that carries the tube.
    depth=min(-close,depth+min(.22+look.x,-.12*depth));
    float z=(projectionMatrix[2][2]*depth+projectionMatrix[3][2])/-depth;
    gl_Position=vec4(here*vec2(projectionMatrix[0][0]/scale,1.)-projectionMatrix[2].xy,z,1.);
  }`

const shared=/* glsl */`
  uniform float pixel,night,daylight;
  varying vec2 here;
  varying vec4 ends,joints;
  varying vec4 size;
  varying vec3 hue,hueB;
  varying vec4 gas;
  varying float levelB;
  vec2 along(vec2 p,vec2 a,vec2 b) {
    vec2 d=b-a;
    float t=clamp(dot(p-a,d)/max(1e-12,dot(d,d)),0.,1.);
    return vec2(distance(p,a+d*t),t);
  }
  // Distance to this piece and the place along it. A pixel belongs to the
  // nearest of three neighbours, and a tie to the one that comes first.
  vec2 nearest() {
    vec2 own=along(here,ends.xy,ends.zw);
    float tie=1e-5;
    if(distance(joints.xy,ends.xy)>tie && along(here,joints.xy,ends.xy).x<=own.x+tie)discard;
    if(distance(joints.zw,ends.zw)>tie && along(here,ends.zw,joints.zw).x<own.x-tie)discard;
    return own;
  }`

const glowShader=shared+/* glsl */`
  void main() {
    vec2 own=nearest();
    float r=mix(size.x,size.y,own.y),reach=mix(size.z,size.w,own.y);
    float q=clamp(1.-max(0.,own.x-r*.5)/max(1e-6,reach),0.,1.);
    float q2=q*q,air;
    if(gas.z>0.) {
      float e=1.-own.y;
      air=gas.z*q2*(.35+.65*q)*e*e*step(1e-5,own.y);
    } else air=r>0.?.60*pow(q,8.)+.20*q2*q2+.055*q2:.30*q2*q+.12*q2;
    air*=gas.y*mix(gas.x,levelB,own.y)*night*gas.w*smoothstep(.45,.86,night);
    gl_FragColor=vec4(mix(mix(hue,hueB,own.y),vec3(1.),.16*pow(q,14.))*min(1.1,air),1.);
  }`

const glassShader=shared+/* glsl */`
  void main() {
    vec2 own=nearest();
    // Unlit it is a thin clear pipe; by day hardly more than its edges and a line of sky.
    float r=mix(size.x,size.y,own.y)*mix(1.,.74,daylight),x=own.x/max(1e-6,r),soft=min(1.,pixel/max(1e-6,r));
    float cover=1.-smoothstep(1.-soft*.5,1.+soft,x),lit=mix(gas.x,levelB,own.y);
    vec3 gasHue=mix(hue,hueB,own.y);
    float round2=sqrt(max(0.,1.-min(1.,x*x)));
    // Cold glass: a grey tube with one window of sky along it.
    vec3 cold=mix(vec3(.10,.125,.16),vec3(.47,.53,.58),daylight)*(.55+.6*round2);
    cold=mix(cold,cold*.72+gasHue*.2,.5*(1.-daylight));
    float window=smoothstep(.34,.0,abs(x-.38));
    cold+=mix(.12,.34,daylight)*window;
    float seen=mix(.92,.10+.42*(1.-round2)+.50*window,daylight);
    // Hot gas: white in the middle, pure colour against the glass.
    float core=smoothstep(.98,.12,x);
    vec3 hot=mix(gasHue*1.02,vec3(1.),.86*core*core*min(1.15,lit));
    hot=mix(hot,gasHue*.96+.12*core,smoothstep(.8,.3,night));
    float on=clamp(lit,0.,1.);
    gl_FragColor=vec4(mix(cold,hot,on),mix(seen,1.,on)*cover*mix(1.,gas.w,step(gas.w,.44)*.5));
  }`
