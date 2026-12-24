import * as T from 'three'
import { drawLate, lateUniforms, laidSmoke, placeGLSL, smokeGLSL } from './late-light'
import { pane, room, table } from './bakery-room'
import type { RoomLight } from './bakery-light'

// The air of the room: the evening sun as it comes in through eight panes, the
// lamp's own cone, and the steam of warm bread that hangs in both. One
// soft layer over the picture. Nothing is marched: a beam is a prism and a cloud
// is a ball, and how much of a ball or a prism a line of sight runs through is a
// matter of two divisions.

export const puffs=16
type Mist='steam'
const tints:Record<Mist,readonly [number,number,number]>={steam:[.92,.93,.96]}

const vertexShader='void main(){gl_Position=vec4(position.xy,0.,1.);}'
const fragmentShader=/* glsl */`
  ${smokeGLSL}
  ${placeGLSL}
  uniform highp sampler3D fuzz;
  uniform mat4 lensTo; // from the lens into the room
  uniform vec4 puff[${puffs}];
  uniform vec4 tone[${puffs}];
  uniform vec3 beam, sunTint, lampTint, roomTint;
  uniform vec4 lamp;
  uniform float dusty, airTime, open_, sky;
  uniform vec3 boxLow, boxHigh;
  uniform vec4 lens_;
  uniform vec4 screen_;
  float fz(vec3 p) { return texture(fuzz,p*.03125).r; }
  float sz(vec3 p) { vec3 q=p-.5,i=floor(q),f=q-i; f=f*f*(3.-2.*f); return texture(fuzz,(i+f+.5)*.03125).r; }
  // The share of the sun that comes through the window to a place.
  float sunAt(vec3 p) {
    if(sky>.5||p.z<${(-room.z-.05).toFixed(3)}) return 1.;
    vec2 q=p.xy-beam.xy/beam.z*(p.z-(${(-room.z-.12).toFixed(3)}));
    vec2 e=min(q-vec2(${pane.x0.toFixed(3)},${pane.y0.toFixed(3)}),vec2(${pane.x1.toFixed(3)},${pane.y1.toFixed(3)})-q);
    float bar=abs(q.x-(${((pane.x0+pane.x1)/2).toFixed(3)}));
    return smoothstep(-.02,.05,min(e.x,e.y))*smoothstep(.0,.05,bar);
  }
  void main() {
    vec2 pixel=gl_FragCoord.xy;
    vec3 way; float wall;
    if(apart) { way=placed(pixel,1.); wall=texelFetch(distances,ivec2(pixel),0).r; }
    else { way=vec3(((pixel-screen_.xy)/screen_.zw*2.-1.)*lens_.xy+lens_.zw,-1.); wall=30.; }
    vec3 eye=(lensTo*vec4(0.,0.,0.,1.)).xyz, ray=mat3(lensTo)*way;
    // Only the air in the room.
    vec3 lo=boxLow,hi=boxHigh;
    vec3 a=(lo-eye)/ray,b=(hi-eye)/ray,n3=min(a,b),f3=max(a,b);
    float from=max(max(n3.x,n3.y),max(n3.z,.05)),to=min(min(f3.x,f3.y),min(f3.z,wall));
    float len=length(ray);
    vec3 sum=vec3(0.); float cover=0.;
    if(to>from&&open_>0.) {
      // The beam: along the ray the window's own coordinates change evenly.
      vec2 q0=eye.xy-beam.xy/beam.z*(eye.z-(${(-room.z-.12).toFixed(3)})),dq=ray.xy-beam.xy/beam.z*ray.z;
      float w=${((pane.x1-pane.x0)/2).toFixed(4)},shaft=0.;
      if(sky<.5) for(int i=0;i<2;i++) {
        vec2 c0=vec2(${pane.x0.toFixed(3)}+float(i)*w+.04,${(pane.y0+.03).toFixed(3)}),c1=vec2(${pane.x0.toFixed(3)}+float(i+1)*w-.04,${(pane.y1-.03).toFixed(3)});
        vec2 t0=(c0-q0)/dq,t1=(c1-q0)/dq,lo2=min(t0,t1),hi2=max(t0,t1);
        float s=max(max(lo2.x,lo2.y),from),e=min(min(hi2.x,hi2.y),to);
        if(e>s) {
          float mote=0.;
          for(int j=0;j<3;j++) {vec3 m=eye+ray*mix(s,e,(float(j)+.5)/3.);mote+=fz(m*3.1+vec3(airTime*.05,-airTime*.03,airTime*.04))*.7+fz(m*8.3-airTime*.05)*.3;}
          shaft+=(e-s)*len*(.45+.37*mote)*smoothstep(0.,.35,(e-s)*len);
        }
      }
      float fwd=dot(normalize(ray),beam); // towards the sun it is brightest
      sum+=sunTint*shaft*dusty*.20*(.22+.78*pow(clamp(fwd*.5+.5,0.,1.),5.));
      // Under the lamp.
      vec3 l=lamp.xyz-eye; float tl=clamp(dot(l,ray)/dot(ray,ray),from,to);
      float near=length(eye+ray*tl-lamp.xyz);
      sum+=lampTint*dusty*.05*exp(-near*near*3.2)*(1.-sky);
      for(int i=0;i<${puffs};i++) {
        vec4 c=puff[i];
        if(tone[i].a<=.002) continue;
        vec3 o=c.xyz-eye; float t=dot(o,ray)/dot(ray,ray);
        vec3 p=eye+ray*t; float d=length(p-c.xyz)/c.w;
        if(d>=1.) continue;
        float halfway=sqrt(1.-d*d)*c.w/len;
        float s=max(t-halfway,from),e=min(t+halfway,to);
        if(e<=s) continue;
        vec3 m=eye+ray*mix(s,e,.38),own=(m-c.xyz)/c.w;
        // Out on the meadow a cloud is as big as a cow, and its curls are as big as that.
        float swirl=sky>.5?sz(own*2.6+vec3(float(i)*3.7,-airTime*.6,float(i)*1.9))*.62+sz(own*6.3+vec3(airTime*.5,float(i)*2.3,0.))*.38
          :fz(m*13.+vec3(0.,-airTime*.5,float(i)*3.))*.6+fz(m*31.+vec3(airTime*.35,0.,float(i)))*.4;
        float body=(e-s)*len/c.w; // 0 to 2: how much of the ball lies on the line
        float thick=max(0.,(1.-d*d)*1.25+(swirl-.5)*1.9-.12)*min(1.,body*1.2);
        float k=1.-exp(-thick*tone[i].a*3.4);
        // Lit from the window and the lamp, darker towards its own inside.
        float sun=sunAt(m)*(.45+.55*clamp(dot(normalize(own+vec3(0.,.001,0.)),beam)*.6+.5+(swirl-.5),0.,1.));
        vec3 toLamp=lamp.xyz-m;
        vec3 lit=roomTint+vec3(.10,.10,.16)*sky+sunTint*sun*(1.15+.9*sky*pow(clamp(fwd*.5+.5,0.,1.),6.))+(1.-sky)*lampTint*(.35+.65*clamp(dot(own,normalize(toLamp))*.5+.5,0.,1.))/(dot(toLamp,toLamp)+.5);
        vec3 shown=tone[i].rgb*lit;
        sum=sum*(1.-k)+shown*k; cover=cover+k*(1.-cover);
      }
      sum*=open_; cover*=open_;
    }
    if(cover<=0.&&dot(sum,sum)<=0.) discard;
    float k=max(cover,.0001);
    // Light and cover are laid in the display's own curve, like every other smoke.
    vec3 body=sum/max(k,.06);
    LAY_SMOKE(body,max(k,.06*step(.0001,dot(sum,vec3(1.)))))
    gl_FragColor.a=cover;
  }
`

interface Puff {x:number,y:number,z:number,vx:number,vy:number,vz:number,r:number,grow:number,thick:number,life:number,age:number,rise:number,mist:Mist}

export class RoomAir {
  readonly mesh:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly list:(Puff|undefined)[]=Array.from({length:puffs},()=>undefined)
  private next=0
  /** Flour that hangs in the whole room, 0 to 1. The beams live on it. */
  haze=.16
  constructor(private readonly light:RoomLight) {
    const v=()=>Array.from({length:puffs},()=>new T.Vector4())
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
    const m=new T.ShaderMaterial({vertexShader,fragmentShader,...laidSmoke,depthTest:false,
      uniforms:{...lateUniforms,fuzz:light.uniforms.fuzz,lensTo:{value:new T.Matrix4()},puff:{value:v()},tone:{value:v()},beam:light.uniforms.beam,
        sunTint:{value:new T.Color(1.25,.76,.42)},lampTint:{value:new T.Color(.62,.46,.30)},roomTint:{value:new T.Color(.40,.37,.34)},lamp:{value:new T.Vector4()},
        dusty:{value:.1},sky:{value:0},boxLow:{value:new T.Vector3(-room.x,0,-room.z)},boxHigh:{value:new T.Vector3(room.x,room.high,room.z+.3)},airTime:{value:0},open_:{value:1},lens_:{value:new T.Vector4()},screen_:{value:new T.Vector4()}}})
    m.name='Bakehouse · air'
    this.mesh=new T.Mesh(g,m)
    this.mesh.name='Bakehouse · air'
    this.mesh.frustumCulled=false
    drawLate(this.mesh,'smoke','item smoke')
    const size=new T.Vector4()
    this.mesh.onBeforeRender=(r,_s,camera)=>{
      m.uniforms.lensTo.value.multiplyMatrices(light.from,camera.matrixWorld)
      const e=camera.projectionMatrix.elements
      m.uniforms.lens_.value.set(1/e[0],1/e[5],e[8]/e[0],e[9]/e[5])
      r.getCurrentViewport(size);m.uniforms.screen_.value.copy(size)
      m.uniformsNeedUpdate=true
    }
  }
  /** The air of the room, or that of a piece of the meadow round (x, y, z). */
  over(at?:readonly [number,number,number],wide=9) {
    const u=this.mesh.material.uniforms
    u.sky.value=at?1:0
    if(at){u.boxLow.value.set(at[0]-wide,at[1]-1,at[2]-wide);u.boxHigh.value.set(at[0]+wide,at[1]+wide*1.3,at[2]+wide)}
    else {u.boxLow.value.set(-room.x,0,-room.z);u.boxHigh.value.set(room.x,room.high,room.z+.3)}
    this.list.fill(undefined);this.floor=at?at[1]:0
  }
  private floor=0
  puff(mist:Mist,x:number,y:number,z:number,r:number,thick=1,{vx=0,vy=0,vz=0,grow=.35,life=2.6,rise=0}:Partial<Puff>={}) {
    // The oldest makes room.
    let at=this.list.findIndex(p=>!p)
    if(at<0) {at=0;let most=-1;this.list.forEach((p,i)=>{const k=p!.age/p!.life;if(k>most){most=k;at=i}})}
    this.list[at]={mist,x,y,z,vx,vy,vz,r,grow,thick,life,age:0,rise}
    this.next=at
  }
  update(dt:number,time:number) {
    const u=this.mesh.material.uniforms,spots=u.puff.value as T.Vector4[],tones=u.tone.value as T.Vector4[]
    this.list.forEach((p,i)=>{
      if(!p){tones[i].w=0;return}
      p.age+=dt
      if(p.age>=p.life){this.list[i]=undefined;tones[i].w=0;return}
      const k=p.age/p.life,slow=Math.exp(-2.6*dt)
      p.vx*=slow;p.vy=p.vy*slow+p.rise*dt;p.vz*=slow
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt
      p.r+=p.grow*dt*(1-k)*(1-k)
      spots[i].set(p.x,Math.max(this.floor+p.r*.3,p.y),p.z,p.r)
      const [r,g,b]=tints[p.mist]
      tones[i].set(r,g,b,p.thick*Math.min(1,p.age*9)*(1-k)*(1-k*.4))
    })
    u.airTime.value=time%600
    u.dusty.value=this.haze
    ;(u.lamp.value as T.Vector4).copy(this.light.lampAt[0])
  }
}

/** Small solid things that fly and fall: grains of flour, crumbs, the shells of the eggs. */
interface Kind {tone:number,size:number,bounce:number,drag:number,stays:number,flour:number,long?:number,glow?:number,rise?:number}
export const crumbs={
  flour:{tone:0xf3ecdc,size:.0055,bounce:0,drag:3.4,stays:.02,flour:10},
  crumb:{tone:0xb9742c,size:.0060,bounce:.30,drag:.35,stays:9,flour:0},
  shell:{tone:0xf1ddc4,size:.0090,bounce:.38,drag:.6,stays:12,flour:0},
} as const satisfies Record<string,Kind>
export type CrumbName=keyof typeof crumbs
const room_=760

export class Crumbs {
  readonly mesh:T.InstancedMesh
  private readonly at=new Float32Array(room_*3)
  private readonly speed=new Float32Array(room_*3)
  private readonly life=new Float32Array(room_)
  private readonly size=new Float32Array(room_)
  private readonly turn=new Float32Array(room_*2)
  private readonly kind:(Kind|undefined)[]=new Array(room_)
  private next=0
  private live=0
  private seed=.4177
  /** Flour that has just come down: x, z and how much. */
  onFlour?:(x:number,z:number,much:number)=>void
  /** Height of what is under a place. */
  ground:(x:number,z:number,y:number)=>number=(x,z,y)=>Math.abs(x-table.x)<table.half&&Math.abs(z-table.z)<table.deep&&y>table.top-.05?table.top:0
  constructor(light:RoomLight) {
    const g=new T.IcosahedronGeometry(1,1),n=g.getAttribute('position').count
    const stuff=new Float32Array(n*4)
    for(let i=0;i<n;i++)stuff.set([4,.8,0,.4],4*i)
    g.setAttribute('stuff',new T.BufferAttribute(stuff,4));g.setAttribute('place',g.getAttribute('position'))
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).fill(1),3))
    this.mesh=new T.InstancedMesh(g,light.paint(),room_)
    this.mesh.name='Bakehouse · crumbs'
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.setColorAt(0,new T.Color(1,1,1))
    const none=new T.Matrix4().makeScale(0,0,0)
    for(let i=0;i<room_;i++){this.mesh.setMatrixAt(i,none);this.mesh.setColorAt(i,white)}
  }
  private lot() { return this.seed=(this.seed*9301+.49297)%1 }
  throw(name:CrumbName,n:number,x:number,y:number,z:number,speed:number,{up=.5,wide=1,vx=0,vy=0,vz=0,spread=.01,big=1}:{up?:number,wide?:number,vx?:number,vy?:number,vz?:number,spread?:number,big?:number}={}) {
    const k:Kind=crumbs[name]
    for(let e=0;e<n;e++) {
      const i=this.next;this.next=(this.next+1)%room_
      const a=this.lot()*6.283,s=speed*(.35+.75*this.lot()),q=wide*Math.sqrt(this.lot())
      this.at.set([x+(this.lot()-.5)*spread*2,y+(this.lot()-.5)*spread*2,z+(this.lot()-.5)*spread*2],3*i)
      this.speed.set([vx+Math.cos(a)*q*s,vy+up*s*(.5+.8*this.lot()),vz+Math.sin(a)*q*s],3*i)
      this.life[i]=30;this.size[i]=k.size*(.55+.9*this.lot())*big;this.kind[i]=k
      this.turn[2*i]=this.lot()*6.28;this.turn[2*i+1]=(this.lot()-.5)*26
      this.mesh.setColorAt(i,colour.setHex(k.tone).multiplyScalar((.82+.3*this.lot())*(k.glow??1)))
      this.live=Math.max(this.live,1)
    }
    if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true
  }
  update(dt:number) {
    if(!this.live)return
    this.live=0
    const {at,speed,life}=this
    for(let i=0;i<room_;i++) {
      const k=this.kind[i]
      if(!k)continue
      life[i]-=dt
      const a=3*i
      if(life[i]<=0) {this.kind[i]=undefined;this.mesh.setMatrixAt(i,nothing);continue}
      this.live++
      const lying=life[i]<k.stays&&life[i]<28
      if(!lying||speed[a+1]!==0) {
        const s=Math.exp(-k.drag*dt)
        speed[a]*=s;speed[a+1]=speed[a+1]*s-(9.8-(k.rise??0)*8)*dt;speed[a+2]*=s
        at[a]+=speed[a]*dt;at[a+1]+=speed[a+1]*dt;at[a+2]+=speed[a+2]*dt
        const low=this.ground(at[a],at[a+2],at[a+1]-speed[a+1]*dt)+this.size[i]*.6
        if(at[a+1]<low) {
          at[a+1]=low
          if(k.flour)this.onFlour?.(at[a],at[a+2],k.flour*this.size[i]/k.size)
          if(-speed[a+1]*k.bounce>.25){speed[a+1]*=-k.bounce;speed[a]*=.6;speed[a+2]*=.6}
          else {speed[a]=speed[a+1]=speed[a+2]=0;this.turn[2*i+1]=0;life[i]=Math.min(life[i],k.stays)}
        }
      }
      this.turn[2*i]+=this.turn[2*i+1]*dt
      const b=this.size[i]*Math.min(1,life[i]*4)
      matrix.makeRotationFromEuler(euler.set(this.turn[2*i],this.turn[2*i]*.7,0)).scale(vec.set(b*(k.long??1),b,b))
      matrix.setPosition(at[a],at[a+1],at[a+2])
      this.mesh.setMatrixAt(i,matrix)
    }
    this.mesh.instanceMatrix.needsUpdate=true
  }
}
const white=new T.Color(1,1,1),colour=new T.Color(),matrix=new T.Matrix4(),nothing=new T.Matrix4().makeScale(0,0,0),vec=new T.Vector3(),euler=new T.Euler()

/** Flour on the table: it falls, it is wiped away, and a mitten leaves its print. */
export class FlourMap {
  private dirty=false
  constructor(private readonly light:RoomLight) {}
  private each(x:number,z:number,r:number,change:(was:number,near:number,i:number,j:number)=>number) {
    const {flour,across,deep}=this.light,w=2*table.half,d=2*table.deep
    const cx=((x-table.x)/w+.5)*across,cz=((z-table.z)/d+.5)*deep,rx=r/w*across,rz=r/d*deep
    const i0=Math.max(0,Math.floor(cx-rx)),i1=Math.min(across-1,Math.ceil(cx+rx)),j0=Math.max(0,Math.floor(cz-rz)),j1=Math.min(deep-1,Math.ceil(cz+rz))
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++) {
      const q=((i-cx)/rx)**2+((j-cz)/rz)**2
      if(q>=1)continue
      const at=j*across+i
      flour[at]=Math.max(0,Math.min(255,change(flour[at],1-q,i,j)))
      this.dirty=true
    }
  }
  fall(x:number,z:number,much:number,r=.035) { this.each(x,z,r,(was,near,i,j)=>was+much*near*(.5+((i*73^j*151)&255)/255)) }
  wipe(x:number,z:number,r:number,much:number) { this.each(x,z,r,(was,near)=>was*(1-Math.min(1,much*near*1.6))) }
  /** The print of a hand with its thumb, or of a paw or a hoof. */
  print(x:number,z:number,side:1|-1,turn=0) {
    const c=Math.cos(turn),s=Math.sin(turn)
    this.each(x,z,.13,(was,_n,i,j)=>{
      const {across,deep}=this.light,px=((i+.5)/across-.5)*2*table.half+table.x-x,pz=((j+.5)/deep-.5)*2*table.deep+table.z-z
      const u=px*c-pz*s,v=px*s+pz*c
      const palm=Math.hypot(u/.050,(v+.035)/.088),ax=side*.040,az=.012,bx=side*.088,bz=-.044,t=Math.max(0,Math.min(1,((u-ax)*(bx-ax)+(v-az)*(bz-az))/((bx-ax)**2+(bz-az)**2)))
      const thumb=Math.hypot(u-ax-t*(bx-ax),v-az-t*(bz-az))/.021,e=Math.min(palm,thumb)
      return e<1?was*.12:e<1.18?Math.min(255,was+26):was
    })
  }
  flush() { if(this.dirty){this.light.flourMap.needsUpdate=true;this.dirty=false} }
}