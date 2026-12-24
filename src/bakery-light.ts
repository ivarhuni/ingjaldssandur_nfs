import * as T from 'three'
import { activeGraphics } from './graphics'

// The light of the bakehouse, and the one paint everything in it wears. The
// evening sun is the game's own and throws the window across the table with the
// game's own shadow map. The lamp over the table, the oven and the sky in the
// window are worked out here, for these materials alone, so that no hill
// outside pays for a lamp in a kitchen. Balls stand in for hands, dough and
// pots: each throws a soft shadow and keeps the light out of the corner under it.

export const lamps=4, balls=14
const v4=(n:number)=>Array.from({length:n},()=>new T.Vector4())
const v3=(n:number)=>Array.from({length:n},()=>new T.Vector3())

/** What a surface is made of. */
export const Stuff={paint:0,wood:1,plaster:2,tile:3,cloth:4,iron:5,copper:6,enamel:7,wool:8,brick:9,sack:10,glow:11,check:12,stone:13,rust:14,hair:15,plain:16} as const
export type StuffName=keyof typeof Stuff

function noiseBox() {
  const n=32,data=new Uint8Array(n*n*n*2)
  let seed=20261223
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed>>>24}
  const map=new T.Data3DTexture(data,n,n,n)
  map.format=T.RGFormat;map.type=T.UnsignedByteType
  map.minFilter=map.magFilter=T.LinearFilter
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping
  map.unpackAlignment=1
  map.needsUpdate=true
  return map
}

/** The room as a mirror sees it: dark beams above, the lamp, the window with the evening in it, the oven, the boards below. */
function roomPicture() {
  const w=256,h=128,data=new Float32Array(w*h*4),{exp,PI,atan2:_a,cos,sin}=Math as Math&{atan2:unknown}
  const put=(x:number,s:number)=>exp(-x*x/(s*s))
  for(let j=0;j<h;j++)for(let i=0;i<w;i++) {
    // Same turn as three's equirectangular maps.
    const u=(i+.5)/w,v=(j+.5)/h,phi=(u-.5)*2*PI,th=(v-.5)*PI
    const d=[cos(phi)*cos(th),sin(th),sin(phi)*cos(th)]
    const up=d[1]
    let r=.27,g=.225,b=.185
    if(up>0) {const k=Math.min(1,up*1.6);r+=(.13-r)*k;g+=(.095-g)*k;b+=(.070-b)*k}
    else {const k=Math.min(1,-up*1.8);r+=(.24-r)*k;g+=(.165-g)*k;b+=(.115-b)*k}
    // The lamp right above.
    const lamp=put(1-up,.035)*17+put(1-up,.22)*.8
    r+=lamp;g+=lamp*.72;b+=lamp*.40
    // The window: to the front and left (-z, -x), two rows of panes.
    const ax=d[0]/Math.max(1e-3,-d[2]),ay=up/Math.max(1e-3,-d[2])
    if(d[2]<0&&ax>-.98&&ax<-.18&&ay>-.02&&ay<.46) {
      const bar=Math.abs(ax+.58)<.018||Math.abs(ay-.22)<.014
      if(!bar) {const k=ay/.46;r+=6.4-2.6*k;g+=3.9-1.5*k;b+=2.5+.7*k}
    }
    // The oven's mouth, left.
    const fire=put(d[0]+1,.05)*put(up+.12,.16)*5
    r+=fire;g+=fire*.42;b+=fire*.10
    // Light from the open half of the door, right.
    const door=put(d[0]-1,.10)*(up>-.05&&up<.35?1:0)*.9
    r+=door*.9;g+=door*.8;b+=door*.95
    const k=4*(j*w+i)
    data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=1
  }
  const map=new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType)
  map.mapping=T.EquirectangularReflectionMapping
  map.minFilter=map.magFilter=T.LinearFilter
  map.wrapS=T.RepeatWrapping
  map.needsUpdate=true
  return map
}

const common=/* glsl */`
  uniform highp sampler3D fuzz;
  uniform mat4 roomFrom;
  uniform mat4 roomTo;
  uniform vec4 lampAt[${lamps}];
  uniform vec3 lampTint[${lamps}];
  uniform vec4 ball[${balls}];
  uniform vec4 tableAt; // middle x, z and half its size
  uniform float tableTop;
  uniform float inside;
  uniform float flourAll;
  uniform sampler2D flourMap;
  uniform float roomTime;
  uniform vec3 beam; // towards the sun, in the room
  varying vec3 vWorld_;
  float fz(vec3 p) { return texture(fuzz,p*.03125).r; }
  float fz3(vec3 p) { return .55*fz(p)+.29*fz(p*2.03+7.1)+.16*fz(p*4.1+3.3); }
  // The sun comes in through the window and nowhere else, however far the shadow map reaches.
  float through(vec3 p) {
    vec2 q=p.xy-beam.xy/beam.z*(p.z+2.82);
    vec2 e=min(q-vec2(-2.2,.98),vec2(-.5,2.12)-q);
    return p.z<-2.72?1.:smoothstep(-.03,.03,min(e.x,e.y));
  }
  // How much of a round light of radius s a ball leaves to be seen.
  float past(vec3 p, vec3 to, float s) {
    float far=length(to); vec3 d=to/far;
    float open=1.;
    for(int i=0;i<${balls};i++) {
      vec4 b=ball[i];
      if(b.w<=0.) continue;
      vec3 c=b.xyz-p;
      float t=dot(c,d);
      if(t<=0.||t>=far) continue;
      float gap=length(c-d*t),soft=s*t/max(far-t,.05)+.006;
      // A thing is not shaded by its own ball.
      if(dot(c,c)<b.w*b.w*1.35) continue;
      open*=smoothstep(b.w-soft,b.w+soft,gap)*.92+.08;
    }
    // The table keeps the lamp off the floor.
    if(p.y<tableTop-.05&&to.y+p.y>tableTop) {
      vec3 q=p+d*((tableTop-p.y)/max(d.y,1e-3));
      vec2 e=abs(q.xz-tableAt.xy)-tableAt.zw;
      open*=smoothstep(-.10,.10,max(e.x,e.y));
    }
    return open;
  }
  float nook(vec3 p, vec3 n) {
    float open=1.;
    for(int i=0;i<${balls};i++) {
      vec4 b=ball[i];
      if(b.w<=0.) continue;
      vec3 c=b.xyz-p;
      float r2=dot(c,c),q=b.w*b.w/max(r2,1e-4);
      if(q>.74) continue;
      open*=1.-clamp(dot(n,c)/sqrt(r2),0.,1.)*q*.95;
    }
    // Corners of the room, and the floor under the table.
    float wall=min(min(p.x+3.3,3.3-p.x),p.z+2.7);
    open*=.55+.45*smoothstep(-.02,.42,wall);
    open*=.5+.5*smoothstep(0.,.35,p.y);
    if(p.y<tableTop-.04) {vec2 e=abs(p.xz-tableAt.xy)-tableAt.zw;open*=mix(.34,1.,smoothstep(-.25,.35,max(e.x,e.y)));}
    return open;
  }
`
const loop='getDirectionalLightInfo( directionalLight, directLight );'
/** three's own sum of lights, with the lamps of the room in it and without the sky where there is a roof. */
function lit(source:string,soft:string) {
  const begin=T.ShaderChunk.lights_fragment_begin
  if(begin.split(loop).length!==2)throw Error('Unexpected Three chunk: lights_fragment_begin')
  return source.replace('#include <lights_fragment_begin>',()=>`
    vec3 roomP=(roomFrom*vec4(vWorld_,1.)).xyz;
    vec3 roomN=normalize(mat3(roomFrom)*inverseTransformDirection(normal,viewMatrix));
    vec3 roomGive=vec3(0.);
    float roomOpen=mix(1.,nook(roomP,roomN),inside);
  `+begin.replace(loop,()=>loop+`
    #if UNROLLED_LOOP_INDEX > 0
      directLight.color *= 1.-inside;
    #else
      directLight.color *= mix(1.,through(roomP),inside);
    #endif`)+`
    irradiance*=1.-inside;
    if(inside>0.) for(int i=0;i<${lamps};i++) {
      vec3 to=lampAt[i].xyz-roomP;
      float r2=dot(to,to);
      if(dot(lampTint[i],vec3(1.))<=0.) continue;
      float open=i<2?past(roomP+roomN*.004,to,lampAt[i].w):1.;
      directLight.direction=normalize(mat3(viewMatrix)*(mat3(roomTo)*to));
      directLight.color=lampTint[i]*inside*open/(r2+.12);
      if(i==0) directLight.color*=mix(.22,1.,smoothstep(-.25,.12,to.y/sqrt(r2))); // the shade keeps it off the ceiling
      directLight.visible=true;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      ${soft}
    }
  `).replace('#include <lights_fragment_end>',()=>`#include <lights_fragment_end>
    reflectedLight.indirectDiffuse*=roomOpen;
    reflectedLight.indirectSpecular*=mix(1.,roomOpen,.8);
    reflectedLight.directDiffuse+=roomGive;`)
}

// The surfaces. at is the thing's own place in metres, so a pattern rides along.
const surfaces=/* glsl */`
  varying vec3 vAt,vOwn;
  varying vec4 vStuff;
  vec3 kindTone=vec3(1.); float kindRough=.7, kindMetal=0., kindRise=0., kindGlow=0.;
  float boards(vec3 q, float seed, out float ring) {
    // Along the grain is x. A trunk's rings, cut by the face.
    vec3 s=vec3(seed*3.7,seed*11.3,seed*5.1);
    float bend=fz(vec3(q.x*2.2,q.yz*6.)+s*9.)*.9+fz(vec3(q.x*.7,q.yz*2.)+s*5.)*1.6;
    float r=length(vec2(q.y+.05+.12*fract(seed*7.3),q.z*.8+.09*fract(seed*3.1)-.03))*62.+bend*2.6;
    ring=.5+.5*sin(r*2.4); ring=ring*ring;
    float fibre=fz(vec3(q.x*14.,q.yz*640.)+s*31.);
    return ring*.62+fibre*.38;
  }
  void surface(vec3 at, vec3 n, inout vec3 tone) {
    int kind=int(vStuff.x+.5);
    float seed=vStuff.w;
    kindRough=vStuff.y; kindMetal=vStuff.z;
    if(kind==1) {
      // The grain runs along the axis written in front of the point.
      float axis=floor(seed); float s=fract(seed);
      vec3 q=axis<.5?at.xyz:axis<1.5?at.yzx:at.zxy;
      float ring,g=boards(q,s,ring);
      float knot=fz(vec3(q.x*3.,q.yz*9.)+s*77.);
      float dark=smoothstep(.70,.86,knot);
      tone*=mix(1.16,.62,g)*(.86+.28*fz(vec3(s*91.,1.,2.)))*mix(1.,.45,dark);
      tone=mix(tone,tone*vec3(1.06,.93,.80),ring);
      kindRough=clamp(kindRough+.16*(g-.4)+.10*fz(at*40.),.2,1.);
      kindRise=-.0007*g-.0010*dark;
    } else if(kind==0) {
      float b=fz3(at*vec3(22.,22.,22.)),chip=fz3(at*7.+seed*13.);
      tone*=.93+.12*b;
      float bare=smoothstep(.72,.76,chip+.10*fz(at*90.));
      tone=mix(tone,vec3(.30,.20,.12),bare*.8);
      kindRough=mix(kindRough+.12*(b-.5),.9,bare);
      kindRise=.0005*b-.0006*bare;
    } else if(kind==2) {
      float b=fz3(at*9.),f=fz3(at*52.);
      tone*=.90+.13*b+.05*f; kindRough=.93; kindRise=.0022*b+.0010*f;
      tone*=mix(vec3(1.),vec3(.80,.70,.58),smoothstep(.62,.85,fz3(at*1.7+4.)));
    } else if(kind==3) {
      vec2 p=abs(n.x)>.5?at.zy:abs(n.y)>.5?at.xz:at.xy; p/=.125;
      vec2 c=floor(p),f=fract(p)-.5; float e=max(abs(f.x),abs(f.y));
      float grout=smoothstep(.462,.478,e),one=fz(vec3(c*3.7,1.)*8.);
      float a=atan(f.y,f.x),r=length(f);
      float flower=1.-smoothstep(.0,.03,abs(r-.14-.07*cos(a*4.))-.022);
      float dot_=1.-smoothstep(.0,.02,r-.05), corner=1.-smoothstep(.0,.03,abs(length(abs(f)-.5)-.20)-.018);
      float ink=clamp(flower+dot_+corner,0.,1.)*step(.36,one);
      tone=mix(tone*(.93+.12*one),vec3(.035,.12,.34),ink*.86);
      tone=mix(tone,vec3(.42,.38,.33)*(.7+.5*fz(at*60.)),grout);
      kindRough=mix(.13,.9,grout); kindRise=-.0022*grout+.0009*fz(vec3(p*3.,2.));
    } else if(kind==4) {
      float near_=1.-smoothstep(.0006,.0016,length(fwidth(at))),w=near_*sin(at.x*2400.)*sin(at.y*2400.+at.z*2400.);
      tone*=.94+.06*w+.08*(fz3(at*30.)-.5); kindRough=.96; kindRise=.0004*w;
    } else if(kind==12) {
      // Red and white checks, woven.
      vec2 p=vec2(at.x,at.y+at.z)/.052;
      vec2 s=step(.5,fract(p)); float k=(s.x+s.y)*.5;
      float w=.5+.5*sin(p.x*110.)*sin(p.y*110.);
      tone=mix(vec3(.86,.82,.74),tone,k)*(.90+.14*w); kindRough=.95; kindRise=.0004*w;
    } else if(kind==5) {
      float b=fz3(at*85.),c=fz3(at*6.);
      tone*=.75+.5*b; tone=mix(tone,vec3(.22,.10,.05),smoothstep(.62,.80,c)*.45);
      kindRough=clamp(kindRough+.30*(b-.5)+.2*smoothstep(.6,.8,c),.18,1.); kindRise=.0010*b;
    } else if(kind==6) {
      vec3 q=at*46.; vec3 c=floor(q)+.5; float b=1.-min(1.,length(q-c)*1.5),age=fz3(at*8.);
      tone*=mix(1.05,.55,smoothstep(.5,.85,age)); kindMetal=1.; kindRough=.20+.34*smoothstep(.45,.8,age); kindRise=.0007*b;
    } else if(kind==7) {
      float speck=smoothstep(.80,.86,fz(at*170.+seed*7.)),chip=smoothstep(.79,.81,fz3(at*13.+seed*19.));
      tone=mix(tone,vec3(.05,.09,.18),speck*.5); tone=mix(tone,vec3(.035,.03,.03),chip);
      kindRough=mix(.12+.05*fz(at*24.),.8,chip); kindRise=.0004*fz(at*24.)-.0008*chip;
    } else if(kind==9) {
      vec2 p=(abs(n.x)>.55?vec2(at.z,at.y):abs(n.y)>.55?at.xz:vec2(at.x,at.y))/vec2(.215,.075);
      p.x+=.5*mod(floor(p.y),2.); vec2 c=floor(p),f=fract(p);
      float e=min(min(f.x,1.-f.x)*2.8,min(f.y,1.-f.y)),joint=1.-smoothstep(.05,.11,e),one=fz(vec3(c*5.3,3.)*7.);
      tone=mix(tone*(.62+.72*one),vec3(.46,.40,.34),joint)*(.80+.34*fz3(at*44.));
      kindRough=.94; kindRise=-.005*joint+.0016*fz3(at*70.);
      // Soot above the mouth.
      tone*=mix(1.,.16,smoothstep(.42,.0,length(vec2((at.z+1.05)*.85,max(0.,at.y-1.36)))-.10)*step(1.,at.y));
    } else if(kind==10) {
      float w=(1.-smoothstep(.0012,.0032,length(fwidth(at))))*sin(at.x*900.+4.*fz(at*30.))*sin(at.y*900.+4.*fz(at*30.+3.));
      tone*=.78+.30*w*.5+.36*fz3(at*20.); kindRough=1.; kindRise=.0014*w;
    } else if(kind==11) {
      kindGlow=vStuff.y*(.88+.12*fz(vec3(roomTime*9.,at.xy*3.))); kindRough=.9;
    } else if(kind==13) {
      float b=fz3(at*14.),f=fz3(at*120.);
      tone*=.62+.5*b+.22*f; kindRough=.92; kindRise=.003*b+.0012*f;
    } else if(kind==14) {
      float b=fz3(at*24.); tone=mix(tone,vec3(.19,.075,.03)*(.6+.8*fz3(at*80.)),smoothstep(.36,.62,b));
      kindRough=mix(kindRough,.95,smoothstep(.36,.62,b)); kindMetal*=1.-smoothstep(.36,.62,b); kindRise=.0010*b;
    } else if(kind==8) {
      // Stocking stitch: at.x goes round, at.y up, in metres of wool.
      vec2 p=at.xy/vec2(.0074,.0062); vec2 c=floor(p),f=fract(p);
      float v=abs(f.x-.5),lean=f.y+v*1.25-.35;
      float yarn=1.-smoothstep(.10,.44,abs(fract(lean)-.5));
      float leg=smoothstep(.0,.10,v)*(1.-smoothstep(.40,.5,v));
      float h=yarn*leg;
      if(seed>.5) {
        // Two rows of white roses round the hand, and three white rounds by the cuff.
        float k=mod(c.y+4.,17.),m=abs(mod(c.x,10.)-5.)+abs(k-8.);
        bool white=c.y>-6.&&c.y<30.&&(m<1.5||(m>3.5&&m<5.5&&mod(c.x+c.y,2.)<1.)||k<.5);
        if(white) tone=vec3(.80,.76,.68);
      }
      float fine_=1.-smoothstep(.0022,.0050,length(fwidth(at.xy)));
      h=mix(.42,h,fine_); tone*=.44+.66*h+.16*fz(at*700.); kindRough=1.; kindRise=.0017*h*fine_;
    } else if(kind==15) {
      float b=fz3(at*vec3(180.,40.,180.)); tone*=.72+.5*b; kindRough=.9; kindRise=.002*b;
    }
  }
  vec3 raised(vec3 view, vec3 n, float h) {
    vec3 sx=dFdx(view),sy=dFdy(view),a=cross(sy,n),b=cross(n,sx);
    float det=dot(sx,a);
    vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b);
    return normalize(abs(det)*n-clamp(g,-abs(det)*1.4,abs(det)*1.4));
  }
  // Flour lies on what looks up, more in the middle of the night than on the table's own map.
  float floured(vec3 p, vec3 n) {
    float up=smoothstep(.25,.9,n.y),grain=fz3(p*34.)*.6+fz3(p*150.)*.4;
    vec2 uv=(p.xz-tableAt.xy)/(tableAt.zw*2.)+.5;
    float f=flourAll*1.15;
    if(abs(p.y-tableTop)<.012&&n.y>.5&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.) f=max(f*.35,texture2D(flourMap,uv).r*1.5);
    return up*smoothstep(0.,.55,f*(.55+.9*grain)-.13);
  }
`

const maps={fuzz:undefined as T.Data3DTexture|undefined,room:undefined as T.DataTexture|undefined}
export class RoomLight {
  readonly uniforms:Record<string,T.IUniform>
  readonly lampAt=v4(lamps)
  readonly lampTint=v3(lamps)
  readonly ball=v4(balls)
  readonly from=new T.Matrix4()
  readonly to=new T.Matrix4()
  /** What a mirror in the room sees. */
  readonly picture:T.DataTexture
  /** Flour on the table: 0 to 255 a grain of the map, front edge last. */
  readonly flour:Uint8Array
  readonly flourMap:T.DataTexture
  readonly across:number
  readonly deep:number
  constructor(/** Middle x, z and half the size of the table. */ readonly table:T.Vector4,readonly top:number) {
    const high=activeGraphics().shader==='high'
    this.across=high?1024:512;this.deep=this.across*7/16
    this.flour=new Uint8Array(this.across*this.deep)
    this.flourMap=new T.DataTexture(this.flour,this.across,this.deep,T.RedFormat)
    this.flourMap.minFilter=this.flourMap.magFilter=T.LinearFilter
    this.flourMap.unpackAlignment=1
    this.flourMap.needsUpdate=true
    this.picture=maps.room=roomPicture()
    maps.fuzz=noiseBox()
    this.uniforms={fuzz:{value:maps.fuzz},roomFrom:{value:this.from},roomTo:{value:this.to},lampAt:{value:this.lampAt},lampTint:{value:this.lampTint},
      ball:{value:this.ball},tableAt:{value:table},tableTop:{value:top},beam:{value:new T.Vector3(-.70,.16,-.69)},flourAll:{value:0},flourMap:{value:this.flourMap},roomTime:{value:0}}
  }
  /** The house stands here. */
  stand(house:T.Object3D) { house.updateWorldMatrix(true,false);this.to.copy(house.matrixWorld);this.from.copy(this.to).invert() }

  /** Everything in the room but the dough. bend is a hook for things that change shape. */
  paint({side=T.FrontSide,bend='',bendPars='',uniforms={},key='',inside=1,transparent=false}:
      {side?:T.Side,bend?:string,bendPars?:string,uniforms?:Record<string,T.IUniform>,key?:string,inside?:number,transparent?:boolean}={}) {
    const m=new T.MeshStandardMaterial({vertexColors:true,side,envMap:inside?this.picture:null,envMapIntensity:1,transparent})
    m.name='Bakehouse'
    const own={...this.uniforms,inside:{value:inside},...uniforms}
    /** 1 in the room, 0 under the sky. */
    m.userData.inside=own.inside
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,own)
      shader.vertexShader=`attribute vec4 stuff; attribute vec3 place; varying vec3 vWorld_,vAt,vOwn; varying vec4 vStuff;\n${bendPars}\n`+shader.vertexShader
        .replace('#include <begin_vertex>',()=>`#include <begin_vertex>
          vStuff=stuff; vAt=place; vOwn=normal;`)
        .replace('#include <beginnormal_vertex>',()=>`#include <beginnormal_vertex>\n${bend}`)
        .replace('#include <project_vertex>',()=>`#include <project_vertex>
          vec4 at_=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            at_=instanceMatrix*at_;
          #endif
          vWorld_=(modelMatrix*at_).xyz;`)
      if(bend)shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',()=>'vec3 transformed=bent;')
        .replace('vec3 transformed=bent;',()=>'vec3 transformed=bent; vStuff=stuff; vAt=place; vOwn=normal;')
      shader.fragmentShader=common+surfaces+lit(shader.fragmentShader,'')
        .replace('#include <color_fragment>',()=>`#include <color_fragment>
          surface(vAt,normalize(vOwn),diffuseColor.rgb);`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=kindRough;')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor=kindMetal;')
        .replace('#include <normal_fragment_maps>',()=>`#include <normal_fragment_maps>
          normal=raised(-vViewPosition,normal,kindRise);
          {
            vec3 p=(roomFrom*vec4(vWorld_,1.)).xyz;
            vec3 n=normalize(mat3(roomFrom)*inverseTransformDirection(normal,viewMatrix));
            float f=inside*floured(p,n);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.82,.74),f);
            roughnessFactor=mix(roughnessFactor,1.,f); metalnessFactor*=1.-f;
          }`)
        .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*kindGlow;')
    }
    m.customProgramCacheKey=()=>'bakehouse'+key+(bend?'-bent':'')
    return m
  }

  /** Somebody of the story's cast: flat tints over smooth skin, in this room's light. white is flour on whoever it is. */
  person(white:T.IUniform<number>) {
    const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,envMap:this.picture,envMapIntensity:1.15,roughness:.78})
    m.name='Baker'
    const own={...this.uniforms,inside:{value:1},white}
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,own)
      shader.vertexShader='varying vec3 vWorld_,vOwn;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvWorld_=(modelMatrix*vec4(transformed,1.)).xyz;vOwn=position;')
      shader.fragmentShader=common+'varying vec3 vOwn; uniform float white; vec3 personGive;\n'+lit(shader.fragmentShader,`{
          float wrap=clamp((dot(geometryNormal,directLight.direction)+.4)/1.4,0.,1.)-clamp(dot(geometryNormal,directLight.direction),0.,1.);
          roomGive+=directLight.color*personGive*wrap*.31831;
        }`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          {
            vec3 n=normalize(mat3(roomFrom)*inverseTransformDirection(normalize(vNormal),viewMatrix));
            float grain=fz3(vOwn*26.)*.62+fz3(vOwn*120.)*.38;
            float f=smoothstep(.0,.35,white*1.35-.72+.42*grain+.22*n.y+.20*n.z*step(1.2,vOwn.y));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.84,.77),f*.93);
            personGive=diffuseColor.rgb*vec3(1.,.72,.60);
          }`)
    }
    m.customProgramCacheKey=()=>'bakehouse-person'
    return m
  }

  /** Somebody else's material in this room's light: an animal, a hero, wool. It keeps its own look. sky: what the room gives from everywhere, for a material that has no mirror. The uniform it answers with is 1 in the room and 0 under the sky. */
  indoors(m:T.Material,sky=m instanceof T.MeshStandardMaterial?0:1):T.IUniform<number> {
    const inside={value:1},before=m.onBeforeCompile,key=m.customProgramCacheKey(),own={...this.uniforms,inside,roomSky:{value:sky}}
    m.onBeforeCompile=(shader,renderer)=>{
      before.call(m,shader,renderer)
      Object.assign(shader.uniforms,own)
      shader.vertexShader='varying vec3 vWorld_;\n'+shader.vertexShader.replace('#include <project_vertex>',()=>`#include <project_vertex>
          vec4 at_=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            at_=instanceMatrix*at_;
          #endif
          vWorld_=(modelMatrix*at_).xyz;`)
      shader.fragmentShader=common+'uniform float roomSky;\n'+lit(shader.fragmentShader,'').replace('irradiance*=1.-inside;',()=>`irradiance*=1.-inside;
    irradiance+=inside*roomSky*3.1416*(mix(vec3(.24,.17,.12),vec3(.19,.16,.14),.5+.5*roomN.y)+vec3(.62,.44,.34)*pow(max(0.,dot(roomN,vec3(-.42,.20,-.88))),1.5));`)
    }
    m.customProgramCacheKey=()=>key+'+room'
    m.needsUpdate=true
    return inside
  }

  /** The dough: pale, soft, lets the light into it; and the crust it turns into. */
  dough({inside=1,uniforms={},key=''}:{inside?:number,uniforms?:Record<string,T.IUniform>,key?:string}={}) {
    const m=new T.MeshStandardMaterial({envMap:inside?this.picture:null,envMapIntensity:1})
    m.name='Dough'
    const own={...this.uniforms,inside:{value:inside},scale:{value:1},crumb:{value:0},relief:{value:1},print:{value:0},printAt:{value:new T.Vector3()},...uniforms}
    m.userData.dough=own
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,own)
      shader.vertexShader='attribute vec3 home; attribute vec4 state; varying vec3 vWorld_,vAt,vLocal; varying vec4 vState; varying float vUp;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=home; vState=state; vLocal=position; vUp=normal.y;')
        .replace('#include <project_vertex>','#include <project_vertex>\nvWorld_=(modelMatrix*vec4(transformed,1.)).xyz;')
      shader.fragmentShader=common+`
        varying vec3 vAt,vLocal; varying vec4 vState; varying float vUp;
        uniform float scale,crumb,relief,print; uniform vec3 printAt;
        // The same fuzz, round between its knots: on a bread as long as a car one sees every one of them.
        float sz(vec3 p) { vec3 q=p-.5,i=floor(q),f=q-i; f=f*f*(3.-2.*f); return texture(fuzz,(i+f+.5)*.03125).r; }
        float sz3(vec3 p) { return .55*sz(p)+.29*sz(p*2.03+7.1)+.16*sz(p*4.1+3.3); }
        // Cocoa through a stencil: windows and wheels for the car, a black face for the sheep, cuts like those in leaf bread for the heart.
        float ink(float d) { return 1.-smoothstep(-.0028,.0028,d); }
        float cocoa(vec3 p) {
          if(print<.5) return 0.;
          p+=.0050*(vec3(sz(p*90.),sz(p*90.+5.3),sz(p*90.+9.7))-.5);
          float a=0.;
          if(print<1.5) {
            float r=length(vec2(abs(p.x)-.094,p.y-.036));
            a=ink(abs(r-.0235)-.0085)*step(.042,abs(p.z));
            vec2 g=abs(vec2(p.x-.020,p.y-.115))-vec2(.064,.0135);
            a=max(a,ink(max(max(g.x,g.y),.0050-abs(p.x-.020)))*step(.026,abs(p.z)));
            a=max(a,ink(max(abs(p.y-.113)-.0145,abs(p.z)-.033))*step(.058,abs(p.x-.020)));
            a=max(a,ink(max(abs(p.y-.060)-.0045,abs(p.z)-.026))*step(.118,-p.x));
          } else if(print<2.5) {
            a=max(ink(length((p-vec3(-.122,.146,0.))/vec3(1.,.95,1.))-.037),ink(p.y-.040));
            a=max(a,ink(length(vec3(p.x+.088,p.y-.158,abs(p.z)-.050))-.022));
          } else if(print<3.5) {
            float r=length(p.xz);
            // A dark ribbon round the crown, and the rose on it stays pale.
            a=ink(abs(p.y-.086)-.0135)*step(r,.112);
            vec2 g=p.xy-vec2(-.030,.086);
            a*=1.-ink(length(g)-.027-.007*cos(5.*atan(g.y,g.x)))*step(0.,p.z);
          } else if(print<4.5) {
            float r=length(p.xy-vec2(.070,.064)),q=length(p.xy-vec2(-.092,.036));
            a=ink(abs(r-.044)-.0125)*step(.040,abs(p.z));
            a=max(a,ink(abs(q-.0235)-.0080)*step(.036,abs(p.z)));
            vec2 g=abs(vec2(p.x-.062,p.y-.174))-vec2(.030,.0165),h=abs(vec2(p.z,p.y-.174))-vec2(.026,.0165);
            a=max(a,ink(max(g.x,g.y))*step(.024,abs(p.z)));a=max(a,ink(max(h.x,h.y))*step(.030,abs(p.x-.062)));
            a=max(a,ink(max(abs(fract(p.y/.019)-.5)*.019-.0050,max(abs(p.y-.098)-.026,abs(p.z)-.024)))*step(.112,-p.x));
          } else {
            float v=p.z+abs(p.x)*.85;
            a=ink(abs(fract(v/.036)-.5)*.036-.0062)*ink(abs(abs(p.x)-.036)-.026)*step(.030,p.y)*ink(abs(p.z+.004)-.066);
          }
          return a;
        }
        vec3 raised(vec3 view, vec3 n, float h) {
          vec3 sx=dFdx(view),sy=dFdy(view),a=cross(sy,n),b=cross(n,sx);
          float det=dot(sx,a);
          vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b);
          return normalize(abs(det)*n-clamp(g,-abs(det)*1.5,abs(det)*1.5));
        }
        vec3 doughGive=vec3(0.); float doughRough=.6;
      `+lit(shader.fragmentShader,`{
          // Light that goes in on one side and comes out warm on the other.
          float wrap=clamp((dot(geometryNormal,directLight.direction)+.55)/1.55,0.,1.)-clamp(dot(geometryNormal,directLight.direction),0.,1.);
          roomGive+=directLight.color*doughGive*wrap*.31831;
        }`)
        .replace('#include <color_fragment>',()=>`#include <color_fragment>
          vec3 q=vAt/scale;
          float flour=clamp(vState.x,0.,1.),brown=clamp(vState.y+crumb*(.62+.52*clamp(vUp*.5+.5,0.,1.)+.46*(sz3(vAt/scale*9.)-.5)),0.,1.5),wet=clamp(vState.z,0.,1.);
          float soft=sz3(q*60.),fine=fz3(q*260.),spot=sz3(q*22.+9.);
          // Raw dough, then gold, then chestnut, then coal.
          vec3 raw=mix(vec3(.80,.64,.43),vec3(.86,.73,.53),soft);
          raw*=1.-.10*smoothstep(.62,.80,fz(q*420.)); // bran
          float bake=clamp(brown*(.82+.36*spot)+.10*brown*(fine-.5),0.,1.6);
          vec3 crust=mix(raw,vec3(.80,.46,.16),smoothstep(.06,.42,bake));
          crust=mix(crust,vec3(.42,.17,.045),smoothstep(.40,.86,bake));
          crust=mix(crust,vec3(.022,.016,.014),smoothstep(.96,1.30,bake));
          diffuseColor.rgb=mix(crust,crust*vec3(.90,.84,.74),wet*.6);
          float dark=cocoa(vAt-printAt)*step(-.30,vState.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.26,.115,.045),vec3(.060,.026,.014),smoothstep(.1,.7,bake)),dark*(.80+.20*fine));
          // Where somebody has bitten: white, with the holes the yeast has blown.
          float bitten=smoothstep(-.35,-.95,vState.y)*step(.05,crumb),holes=smoothstep(.56,.74,sz3(q*105.+2.))+.6*smoothstep(.60,.72,sz3(q*230.));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.80,.60)*(1.-.42*min(1.,holes)),bitten*.85);
          float dust=smoothstep(.10,.62,flour*(.45+.95*sz3(q*95.))-.05*fine);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.87,.80),dust*.92);
          doughRough=mix(mix(.52,.20,wet),mix(.50,.95,smoothstep(.9,1.2,bake)),smoothstep(.1,.5,bake));
          doughRough=mix(doughRough,1.,dust);
          // Butter and jam run in tongues, and shine.
          float tongues=.40+1.20*sz3(vec3(vLocal.x*46.,vLocal.y*15.,vLocal.z*46.)),jam=smoothstep(.34,.46,max(vState.w,0.)*tongues),fat=smoothstep(.34,.52,max(-vState.w,0.)*tongues);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(crust,vec3(.93,.62,.13),.72),fat*(1.-dust*.6));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.36,.008,.022),vec3(.55,.03,.03),spot)*(1.-.5*smoothstep(.70,.80,fz(q*120.))),jam*(1.-dust*.6));
          doughRough=mix(doughRough,.13,max(jam,fat)*(1.-dust*.7));
          float blister=smoothstep(.55,.85,sz3(q*75.+3.))*bake;
          // The crust tears while the bread still grows below it.
          float seam=sz(q*vec3(17.,9.,17.)+1.6*sz(q*31.)),crack=(1.-smoothstep(.0,.035,abs(seam-.60)))*smoothstep(.40,.62,sz(q*7.+4.));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.60,.30),crack*smoothstep(.25,.6,bake)*(1.-smoothstep(.9,1.2,bake))*.55*(1.-dust)*(1.-max(jam,fat)));
          float rise=.0035*max(jam,fat)-.0040*bitten*holes+.0012*soft+.0005*fine+.0022*blister-.0030*bake*crack;
          doughGive=diffuseColor.rgb*vec3(1.,.62,.36)*(1.-dust*.5)*(1.-.7*smoothstep(.2,.7,bake));
          float doughRise=rise;`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=doughRough;')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=raised(-vViewPosition,normal,doughRise*relief*mix(1.,scale,step(1.5,scale)));')
        .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>')
        .replace('#include <opaque_fragment>',()=>`
          // The thin edge glows against the evening.
          float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);
          outgoingLight+=doughGive*rim*mix(vec3(.10,.10,.12),vec3(.62,.36,.18),inside)*roomOpen;
          #include <opaque_fragment>`)
    }
    m.customProgramCacheKey=()=>'bakehouse-dough'+key
    return m
  }
  dispose() { this.flourMap.dispose();this.picture.dispose();maps.fuzz?.dispose() }
}