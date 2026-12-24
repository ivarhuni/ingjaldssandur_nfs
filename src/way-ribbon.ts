import * as T from 'three'
import type { SkyLight } from './sky'
import type { Way } from './way-map'

// The way itself: one yellow line, painted on the ground, from a little ahead of
// the car to the goal. It is a strip of rows, one every two metres of the way,
// and only the rows that come into it are laid down, so a frame costs almost
// nothing. The shader draws it a little nearer to the lens than it lies: the
// grass it lies in cannot hide it, a hill, a house and the car still do. Nothing
// in it moves by itself: when the car stands, the line stands.

const rows=72
type Ground=(x:number,z:number)=>number
/** A curve through the air or over the sea, in the metres of the world. */
export interface Curve { at(row:number,out:{x:number,y:number,z:number}):void, readonly step:number }

/** Goes to a value in even steps: every fade here has a known length. */
export const toward=(value:number,to:number,step:number)=>value<to?Math.min(to,value+step):Math.max(to,value-step)

/** The one paint of the line, the ring and the light, for each light of the valley. */
export function wayPaint(light:SkyLight='day',winter=false) {
  const night=light==='aurora'
  return {
    paint:{value:new T.Color(winter?'#ffb000':light==='sunset'?'#ffe08a':'#ffd23a')},
    power:{value:night?.5:winter?1:light==='sunset'?.7:.9},
    cover:{value:winter?.9:.8},
  }
}
export type WayPaint=ReturnType<typeof wayPaint>

/** Road paint: solid in the middle, soft at the edges, and a dark lip that holds it on gravel and snow. */
export const bandGlsl=/* glsl */`
  uniform vec3 paint;
  uniform float power, cover;
  vec4 band(vec3 colour, float across, float on) {
    float a = abs(across);
    float body = cover*(1. - smoothstep(.70,1.,a)), lip = .45*smoothstep(.74,.84,a)*(1. - smoothstep(.93,1.,a));
    float all = lip + body*(1. - lip);
    return vec4((vec3(.0033,.0091,.0296)*lip + colour*power*body*(1. - lip))/max(all,.001),all*on);
  }
`

const vertexShader=/* glsl */`
  attribute vec3 side;
  attribute vec2 lane; // across, -1 to 1, and metres along the way
  uniform float from, wide, lift, pull;
  varying vec2 vLane;
  varying float vAhead;
  void main() {
    float ahead = lane.y - from;
    vLane = lane;
    vAhead = ahead;
    // As wide to the eye far away as near by, up to a point.
    float w = wide*min(1.78,1. + .013*max(0.,ahead - 12.));
    vec3 p = position + side*lane.x*w;
    p.y += lift;
    vec4 seen = viewMatrix*vec4(p,1.);
    gl_Position = projectionMatrix*seen;
    float far = max(-seen.z,.1), near = max(far - pull*smoothstep(2.,16.,ahead),min(far,.6));
    vec4 close = projectionMatrix*vec4(seen.xyz*(near/far),1.);
    gl_Position.z = close.z/close.w*gl_Position.w;
  }
`
const fragmentShader=/* glsl */`
  uniform float on, end, near;
  varying vec2 vLane;
  varying float vAhead;
  ${bandGlsl}
  void main() {
    // It begins well ahead of the car, fades out far ahead, and stops short of the goal.
    float shown = on*smoothstep(near,near + 10.,vAhead)*(1. - smoothstep(80.,130.,vAhead))*smoothstep(3.,4.5,end - vLane.y);
    vec4 c = band(paint,vLane.x,shown);
    if (c.a < .004) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`

/** Half its width, metres over the ground, how much nearer it is drawn, and where ahead of the nose it begins. */
export const wayShapes={
  land:{wide:.45,lift:.08,pull:3.6,near:6},
  sea:{wide:.7,lift:.25,pull:2.4,near:8},
  air:{wide:1.7,lift:0,pull:0,near:16},
}

export class WayRibbon {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly centre=new Float32Array(rows*2*3)
  private readonly side=new Float32Array(rows*2*3)
  private readonly lane=new Float32Array(rows*2*2)
  private readonly parts:T.BufferAttribute[]
  private first=-1e9
  /** The way it lies on now. */
  way?:Way
  constructor(private readonly ground:Ground,paint:WayPaint,shape:keyof typeof wayShapes='land') {
    const g=new T.BufferGeometry(),index:number[]=[]
    for(let i=0;i<rows;i++) {
      this.lane[4*i]=-1
      this.lane[4*i+2]=1
      if(i)index.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)
    }
    this.parts=[new T.BufferAttribute(this.centre,3),new T.BufferAttribute(this.side,3),new T.BufferAttribute(this.lane,2)]
    for(const part of this.parts)part.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',this.parts[0])
    g.setAttribute('side',this.parts[1])
    g.setAttribute('lane',this.parts[2])
    g.setIndex(index)
    const {wide,lift,pull,near}=wayShapes[shape]
    this.mesh=new T.Mesh(g,new T.ShaderMaterial({name:'The way',vertexShader,fragmentShader,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{...paint,wide:{value:wide},lift:{value:lift},pull:{value:pull},near:{value:near},from:{value:0},on:{value:0},end:{value:0}}}))
    this.mesh.name='The way · line'
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=9001
    this.mesh.visible=false
  }
  /** A new way over the ground, or none. */
  lay(way:Way|undefined) {
    this.way=way
    this.first=-1e9
    this.uniforms.end.value=way?way.length:0
  }
  /** It ends before the way does: at a goal beside it. */
  stop(metres:number) {this.uniforms.end.value=metres}
  private get uniforms() {return this.mesh.material.uniforms}

  private row(i:number,k:number) {
    const way=this.way!,j=Math.max(0,Math.min(way.count-1,k))
    const a=Math.max(0,j-1),b=Math.min(way.count-1,j+1)
    let dx=way.x[b]-way.x[a],dz=way.z[b]-way.z[a]
    const long=Math.hypot(dx,dz)||1
    dx/=long
    dz/=long
    const x=way.x[j],z=way.z[j],l=this.ground(x+dz,z-dx),r=this.ground(x-dz,z+dx),y=Math.max(this.ground(x,z),(l+r)/2)
    this.put(i,x,y,z,-dz,(r-l)/2,dx,k*way.step)
  }
  private put(i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,s:number) {
    const {centre,side,lane}=this
    for(let q=0;q<2;q++) {
      const o=(2*i+q)*3
      centre[o]=x; centre[o+1]=y; centre[o+2]=z
      side[o]=sx; side[o+1]=sy; side[o+2]=sz
      lane[(2*i+q)*2+1]=s
    }
  }

  /** s: how far the nose of the car has come along the way. on: 0 to 1. */
  update(s:number,on:number) {
    const {uniforms:u,way}=this
    this.mesh.visible=on>0 && !!way
    if(!this.mesh.visible || !way)return
    u.from.value=s
    u.on.value=on
    const first=Math.floor(s/way.step)+2,by=first-this.first
    if(!by)return
    this.first=first
    if(by>0 && by<rows/2) {
      // The rows that stay move up. Only the new ones ask the ground.
      this.centre.copyWithin(0,by*6)
      this.side.copyWithin(0,by*6)
      const {lane}=this
      for(let i=0;i<rows-by;i++)lane[4*i+1]=lane[4*i+3]=lane[4*(i+by)+1]
      for(let i=rows-by;i<rows;i++)this.row(i,first+i)
    } else for(let i=0;i<rows;i++)this.row(i,first+i)
    for(const part of this.parts)part.needsUpdate=true
  }
  /** Through the air or over the sea: the whole curve anew every frame, a point for each row.
      nose: how far behind its beginning the nose is. */
  fly(curve:Curve,on:number,length:number,nose:number) {
    const {uniforms:u}=this
    this.mesh.visible=on>0
    if(!this.mesh.visible)return
    u.from.value=-nose
    u.on.value=on
    u.end.value=length
    const p={x:0,y:0,z:0},q={x:0,y:0,z:0}
    curve.at(0,p)
    for(let i=0;i<rows;i++) {
      curve.at(i+1,q)
      const dx=q.x-p.x,dz=q.z-p.z,long=Math.hypot(dx,dz)||1
      this.put(i,p.x,p.y,p.z,-dz/long,0,dx/long,i*curve.step)
      p.x=q.x; p.y=q.y; p.z=q.z
    }
    for(const part of this.parts)part.needsUpdate=true
  }
}
