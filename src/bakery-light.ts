import * as T from 'three'
import { activeGraphics } from './graphics'
import { pane } from './bakery-plan'

// The light of the kitchen, and the one paint everything in it wears. The
// evening sun is the game's own and throws the window across the table with the
// game's own shadow map. The lamp over the table, the fire and the sky in the
// window are worked out here, for these materials alone, so that no hill
// outside pays for a lamp in a kitchen. Balls stand in for hands, batter and
// pots: each throws a soft shadow and keeps the light out of the corner under it.

/** Balls from the first pot on are things that stand on something: Kitchen.pots. With a radius below nothing one shades only what it stands on. */
export const lamps=5, balls=15, firstPot=8
/** So far below the middle of its ball, in radii, a flat place is what the thing stands on and no longer the thing. */
export const belly=.36
/** The window of a room that is not the barn, and where in the wall it cuts the light off. */
const window_={x0:-2.2,x1:-.5,y0:.98,y1:2.12,z:-2.82} as const
const v4=(n:number)=>Array.from({length:n},()=>new T.Vector4())
const v3=(n:number)=>Array.from({length:n},()=>new T.Vector3())

/** What a surface is made of. */
export const Stuff={paint:0,wood:1,plaster:2,cloth:4,iron:5,copper:6,enamel:7,wool:8,sack:10,glow:11,check:12,stone:13,rust:14,hair:15,plain:16,hay:17,zinc:18} as const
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

/** The room as a mirror sees it: dark beams above, the lamp, the window with the evening in it, a fire, the boards below. open: a hatch without panes. */
function roomPicture(open:boolean) {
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
      const bar=!open&&(Math.abs(ax+.58)<.018||Math.abs(ay-.22)<.014)
      if(!bar) {const k=ay/.46;r+=6.4-2.6*k;g+=3.9-1.5*k;b+=2.5+.7*k}
    }
    // The fire of an oven, left.
    const fire=open?0:put(d[0]+1,.05)*put(up+.12,.16)*5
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

/** barn: the kitchen in the barn. It goes on behind the lens, and things stand on its table. Any other room has neither, and does not pay for them. */
const common=(barn:boolean)=>{const {x0,x1,y0,y1,z}=barn?pane:window_;return /* glsl */`
  uniform highp sampler3D fuzz;
  uniform mat4 roomFrom;
  uniform mat4 roomTo;
  uniform vec4 lampAt[${lamps}];
  uniform vec3 lampTint[${lamps}];
  uniform vec4 ball[${barn?balls:firstPot}];
  uniform vec4 tableAt; // middle x, z and half its size
  uniform float tableTop;
  uniform float inside;
  uniform float flourAll;
  uniform sampler2D flourMap;
  uniform float roomTime;
${barn?'  uniform float leftWall; // how far it is to the wall on the left\n':''}  uniform vec3 beam; // towards the sun, in the room
  varying vec3 vWorld_;
  float fz(vec3 p) { return texture(fuzz,p*.03125).r; }
  float fz3(vec3 p) { return .55*fz(p)+.29*fz(p*2.03+7.1)+.16*fz(p*4.1+3.3); }
  // The sun comes in through the window and nowhere else, however far the shadow map reaches.
  float through(vec3 p) {
    vec2 q=p.xy-beam.xy/beam.z*(p.z-(${z.toFixed(3)}));
    vec2 e=min(q-vec2(${x0.toFixed(3)},${y0.toFixed(3)}),vec2(${x1.toFixed(3)},${y1.toFixed(3)})-q);
    return p.z<-2.72?1.:smoothstep(-.03,.03,min(e.x,e.y));
  }
  // The table under a pot is not the pot, however near it is: it is flat, and lower than the belly.
  bool below(int i, vec4 b, vec3 p, vec3 n) { return ${barn?`i>=${firstPot}&&n.y>.9&&p.y<b.y-${belly.toFixed(3)}*abs(b.w)`:'false'}; }
  // How much of a round light of radius s a ball leaves to be seen. The way there begins just off the surface.
  float past(vec3 p, vec3 n, vec3 to, float s) {
    float far=length(to); vec3 d=to/far,o=p+n*.004;
    float open=1.;
    for(int i=0;i<${barn?balls:firstPot};i++) {
      vec4 b=ball[i];
      if(b.w==0.) continue;
      bool stands=below(i,b,p,n);
      if(b.w<0.&&!stands) continue;
      b.w=abs(b.w);
      vec3 c=b.xyz-o;
      float t=dot(c,d);
      if(t<=0.||t>=far) continue;
      float gap=length(c-d*t),soft=s*t/max(far-t,.05)+.006;
      // A thing is not shaded by its own ball.
      if(!stands&&dot(c,c)<b.w*b.w*1.35) continue;
      open*=mix(1.,smoothstep(b.w-soft,b.w+soft,gap)*.92+.08,stands?smoothstep(0.,.06,t):1.);
    }
    // The table keeps the lamp off the floor.
    if(o.y<tableTop-.05&&to.y+o.y>tableTop) {
      vec3 q=o+d*((tableTop-o.y)/max(d.y,1e-3));
      vec2 e=abs(q.xz-tableAt.xy)-tableAt.zw;
      open*=smoothstep(-.10,.10,max(e.x,e.y));
    }
    return open;
  }
  float nook(vec3 p, vec3 n) {
    float open=1.;
    for(int i=0;i<${barn?balls:firstPot};i++) {
      vec4 b=ball[i];
      if(b.w==0.) continue;
      bool stands=below(i,b,p,n);
      if(b.w<0.&&!stands) continue;
      b.w=abs(b.w);
      vec3 c=b.xyz-p;
      float r2=dot(c,c),q=b.w*b.w/max(r2,1e-4);
      if(q>.74&&!stands) continue;
      open*=1.-clamp(dot(n,c)/sqrt(r2),0.,1.)*min(q,1.)*.95;
    }
    // Corners of the room, and the floor under the table.
    float wall=min(min(p.x+${barn?'leftWall':'3.3'},3.3-p.x),p.z+2.7);
    open*=.55+.45*smoothstep(-.02,.42,wall);
    open*=.5+.5*smoothstep(0.,.35,p.y);
${barn?`    // It is darker the farther in it is.
    open*=1.-.62*smoothstep(0.,6.5,length(max(vec2(-3.3-p.x,p.z-2.7),0.)));
`:''}    if(p.y<tableTop-.04) {vec2 e=abs(p.xz-tableAt.xy)-tableAt.zw;open*=mix(.34,1.,smoothstep(-.25,.35,max(e.x,e.y)));}
    return open;
  }
`}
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
      float open=i<2||i==4?past(roomP,roomN,to,lampAt[i].w):1.;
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
    } else if(kind==17) {
      // Straws pressed flat: long ones, most of them along the bale, in two layers.
      vec3 a=abs(n); vec2 p=a.y>.55?at.xz:a.x>.55?at.zy:at.xy;
      // Where a pixel is as wide as a straw, wisps of them take over.
      float far_=length(fwidth(at)),near_=1.-smoothstep(.002,.009,far_),wide_=1.-smoothstep(.009,.022,far_);
      vec2 q=mat2(.94,.34,-.34,.94)*p,r=mat2(.86,-.51,.51,.86)*p;
      float s=max(max(fz(vec3(p.x*7.,p.y*190.,seed*40.)),fz(vec3(q.x*9.,q.y*160.,seed*70.+3.))),fz(vec3(r.x*8.,r.y*175.,seed*50.+9.)));
      float w=max(fz(vec3(q.x*4.,q.y*50.,seed*30.+5.)),fz(vec3(r.x*4.5,r.y*42.,seed*60.+7.)));
      s=mix(mix(.62,smoothstep(.36,.90,w),wide_),smoothstep(.38,.95,s),near_);
      float b=fz3(at*4.+seed*20.);
      tone*=(.42+.86*s)*(.84+.36*b); tone=mix(tone,tone*vec3(.95,.97,.74),smoothstep(.55,.80,fz3(at*2.3+seed*9.)));
      kindRough=.96; kindRise=.0045*s*max(near_,.7*wide_);
    } else if(kind==18) {
      // Zinc in flakes, and rust that has begun where two sheets meet.
      float b=fz3(at*34.),c=fz3(at*vec3(4.2,1.1,4.2)+2.),rust=smoothstep(.60,.80,c);
      tone*=.82+.40*b; tone=mix(tone,vec3(.27,.13,.065)*(.7+.6*b),rust*.7);
      kindMetal*=1.-rust; kindRough=mix(kindRough+.22*(b-.5),.92,rust); kindRise=.0004*b;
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
  readonly ball:T.Vector4[]
  private readonly text:string
  private readonly key:string
  readonly from=new T.Matrix4()
  readonly to=new T.Matrix4()
  /** What a mirror in the room sees. */
  readonly picture:T.DataTexture
  /** Flour on the table: 0 to 255 a grain of the map, front edge last. */
  readonly flour:Uint8Array
  readonly flourMap:T.DataTexture
  readonly across:number
  readonly deep:number
  constructor(/** Middle x, z and half the size of the table. */ readonly table:T.Vector4,readonly top:number,/** Metres to the wall on the left, and whether the window is a hatch without panes. */ {left=3.3,open=false}:{left?:number,open?:boolean}={}) {
    // The hatch is the barn's.
    this.ball=v4(open?balls:firstPot);this.text=common(open);this.key=open?'+barn':''
    const high=activeGraphics().shader==='high'
    this.across=high?1024:512;this.deep=this.across*7/16
    this.flour=new Uint8Array(this.across*this.deep)
    this.flourMap=new T.DataTexture(this.flour,this.across,this.deep,T.RedFormat)
    this.flourMap.minFilter=this.flourMap.magFilter=T.LinearFilter
    this.flourMap.unpackAlignment=1
    this.flourMap.needsUpdate=true
    this.picture=maps.room=roomPicture(open)
    maps.fuzz=noiseBox()
    this.uniforms={fuzz:{value:maps.fuzz},roomFrom:{value:this.from},roomTo:{value:this.to},lampAt:{value:this.lampAt},lampTint:{value:this.lampTint},
      ball:{value:this.ball},tableAt:{value:table},tableTop:{value:top},beam:{value:new T.Vector3(-.70,.16,-.69)},flourAll:{value:0},flourMap:{value:this.flourMap},roomTime:{value:0},...open?{leftWall:{value:left}}:{}}
  }
  /** The house stands here. */
  stand(house:T.Object3D) { house.updateWorldMatrix(true,false);this.to.copy(house.matrixWorld);this.from.copy(this.to).invert() }

  /** Everything in the room but the batter and the lummur. bend is a hook for things that change shape. */
  paint({side=T.FrontSide,bend='',bendPars='',uniforms={},key='',inside=1,transparent=false}:
      {side?:T.Side,bend?:string,bendPars?:string,uniforms?:Record<string,T.IUniform>,key?:string,inside?:number,transparent?:boolean}={}) {
    const m=new T.MeshStandardMaterial({vertexColors:true,side,envMap:inside?this.picture:null,envMapIntensity:1,transparent})
    m.name='Kitchen'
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
      shader.fragmentShader=this.text+surfaces+lit(shader.fragmentShader,'')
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
    m.customProgramCacheKey=()=>'lummur'+this.key+key+(bend?'-bent':'')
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
      shader.fragmentShader=this.text+'varying vec3 vOwn; uniform float white; vec3 personGive;\n'+lit(shader.fragmentShader,`{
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
    m.customProgramCacheKey=()=>'lummur-person'+this.key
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
      shader.fragmentShader=this.text+'uniform float roomSky;\n'+lit(shader.fragmentShader,'').replace('irradiance*=1.-inside;',()=>`irradiance*=1.-inside;
    irradiance+=inside*roomSky*3.1416*(mix(vec3(.24,.17,.12),vec3(.19,.16,.14),.5+.5*roomN.y)+vec3(.62,.44,.34)*pow(max(0.,dot(roomN,vec3(-.42,.20,-.88))),1.5));`)
    }
    m.customProgramCacheKey=()=>key+'+room'+this.key
    m.needsUpdate=true
    return inside
  }

  /** Batter: pale, soft, lets the light into it; and the lumma it turns into. bitten: it may show its crumb. */
  dough({bitten=false}={}) {
    const m=new T.MeshStandardMaterial({envMap:this.picture,envMapIntensity:1})
    m.name='Dough'
    const own={...this.uniforms,inside:{value:1},crumb:{value:bitten?1:0}}
    /** 1 in the room, 0 under the sky. */
    m.userData.inside=own.inside
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,own)
      shader.vertexShader='attribute vec3 home; attribute vec4 state; varying vec3 vWorld_,vAt,vLocal; varying vec4 vState;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvAt=home; vState=state; vLocal=position;')
        .replace('#include <project_vertex>','#include <project_vertex>\nvWorld_=(modelMatrix*vec4(transformed,1.)).xyz;')
      shader.fragmentShader=this.text+`
        varying vec3 vAt,vLocal; varying vec4 vState;
        uniform float crumb;
        // The same fuzz, round between its knots.
        float sz(vec3 p) { vec3 q=p-.5,i=floor(q),f=q-i; f=f*f*(3.-2.*f); return texture(fuzz,(i+f+.5)*.03125).r; }
        float sz3(vec3 p) { return .55*sz(p)+.29*sz(p*2.03+7.1)+.16*sz(p*4.1+3.3); }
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
          vec3 q=vAt;
          float flour=clamp(vState.x,0.,1.),brown=clamp(vState.y,0.,1.),wet=clamp(vState.z,0.,1.);
          float soft=sz3(q*60.),fine=fz3(q*260.),spot=sz3(q*22.+9.);
          // Raw, then gold, then chestnut.
          vec3 raw=mix(vec3(.80,.64,.43),vec3(.86,.73,.53),soft);
          raw*=1.-.10*smoothstep(.62,.80,fz(q*420.)); // bran
          float bake=clamp(brown*(.82+.36*spot)+.10*brown*(fine-.5),0.,1.6);
          vec3 crust=mix(raw,vec3(.80,.46,.16),smoothstep(.06,.42,bake));
          crust=mix(crust,vec3(.42,.17,.045),smoothstep(.40,.86,bake));
          diffuseColor.rgb=mix(crust,crust*vec3(.90,.84,.74),wet*.6);
          // Where somebody has bitten: pale, with the holes the bubbles have left.
          float bitten=smoothstep(-.35,-.95,vState.y)*crumb,holes=smoothstep(.56,.74,sz3(q*105.+2.))+.6*smoothstep(.60,.72,sz3(q*230.));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.80,.60)*(1.-.42*min(1.,holes)),bitten*.85);
          float dust=smoothstep(.10,.62,flour*(.45+.95*sz3(q*95.))-.05*fine);
          // Grains with gold between them: no glaze in the lamplight, and no white glare in the evening sun.
          float grain=smoothstep(.36,.60,.6*sz3(q*150.)+.4*fine);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.90,.87,.80)*mix(.60+.16*fine,.88+.12*fine,inside),dust*mix(.62+.30*grain,.56+.40*grain,inside));
          doughRough=mix(mix(.52,.20,wet),.50,smoothstep(.1,.5,bake));
          doughRough=mix(doughRough,1.,dust);
          // Jam runs in tongues, and shines.
          float tongues=.40+1.20*sz3(vec3(vLocal.x*46.,vLocal.y*15.,vLocal.z*46.)),jam=smoothstep(.34,.46,vState.w*tongues);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.36,.008,.022),vec3(.55,.03,.03),spot)*(1.-.5*smoothstep(.70,.80,fz(q*120.))),jam*(1.-dust*.6));
          doughRough=mix(doughRough,.13,jam*(1.-dust*.7));
          float blister=smoothstep(.55,.85,sz3(q*75.+3.))*bake;
          float rise=.0035*jam-.0040*bitten*holes+.0012*soft+.0005*fine+.0014*blister;
          doughGive=diffuseColor.rgb*vec3(1.,.62,.36)*(1.-dust*.5)*(1.-.7*smoothstep(.2,.7,bake));
          float doughRise=rise;`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=doughRough;')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=raised(-vViewPosition,normal,doughRise);')
        .replace('#include <opaque_fragment>',()=>`
          // The thin edge glows against the evening.
          float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6);
          outgoingLight+=doughGive*rim*mix(vec3(.10,.10,.12),vec3(.62,.36,.18),inside)*roomOpen;
          #include <opaque_fragment>`)
    }
    m.customProgramCacheKey=()=>'lummur-dough'+this.key
    return m
  }
  dispose() { this.flourMap.dispose();this.picture.dispose();maps.fuzz?.dispose() }
}