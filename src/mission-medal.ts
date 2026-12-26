import * as T from 'three'
import { lots } from './mission-wipes'

// The prize: a heavy coin of gold with coloured enamel poured round the
// mission's own picture, on a ribbon of the valley's weave, hanging
// on the shelf of the lens theatre.

export interface MedalLook {
  /** Enamel behind the picture, and the ribbon's two colours. */
  readonly enamel:number
  readonly ribbon:readonly [number,number]
  readonly metal?:'gold'|'silver'|'bronze'
  /** What stands inside an SVG of 72 by 72. */
  readonly picture?:string
}
const metals={gold:0xffb62e,silver:0xdfe6ee,bronze:0xd07a3c} as const
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
/** Falls, and knocks a few times where it lands. */
const knock=(t:number)=>t<=0?1:t<.34?1-(t/.34)**2:Math.abs(Math.sin((t-.34)*15))*Math.exp(-(t-.34)*7.5)*.22

function coin() {
  // Half a section of the coin, from the middle of its face to the middle of its back.
  const p:[number,number][]=[[0,.055],[.70,.055],[.73,.085],[.79,.115],[.86,.12],[.93,.115],[.985,.085],[1,.04],[1,-.04],[.985,-.085],[.93,-.115],[.80,-.12],[.74,-.09],[.70,-.06],[0,-.06]]
  return new T.LatheGeometry(p.map(([x,y])=>new T.Vector2(x,y)).reverse(),128).rotateX(Math.PI/2)
}
const drawings=new Map<string,HTMLImageElement>()
/** The drawing on a medal, read behind the loading screen: whoever makes the medal afterwards has it whole at once. */
export async function medalDrawing(picture?:string) {
  if(!picture||drawings.has(picture))return
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" viewBox="0 0 72 72" stroke="#0b243c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+picture+'</svg>')
  try {await image.decode();drawings.set(picture,image)}
  catch(error) {console.warn('The medal goes without its drawing',error)}
}
function face(look:MedalLook) {
  const n=1024, colour=document.createElement('canvas'), height=document.createElement('canvas')
  colour.width=colour.height=height.width=height.height=n
  const g=colour.getContext('2d')!, h=height.getContext('2d')!, tint=new T.Color(look.enamel), css=(k:number,lift=0)=>'#'+tint.clone().multiplyScalar(k).lerp(new T.Color(1,1,1),lift).getHexString()
  const base=g.createRadialGradient(n*.42,n*.34,n*.05,n/2,n/2,n*.52)
  base.addColorStop(0,css(1.25,.22))
  base.addColorStop(.55,css(1))
  base.addColorStop(1,css(.42))
  g.fillStyle=base
  g.fillRect(0,0,n,n)
  h.fillStyle='#808080'
  h.fillRect(0,0,n,n)
  // Rays cut into the metal under the enamel.
  for(let i=0;i<48;i++) {
    const a=i/48*Math.PI*2
    for(const [c,style] of [[g,i%2?'rgba(255,255,255,.10)':'rgba(0,0,0,.10)'],[h,i%2?'#8c8c8c':'#747474']] as const) {
      c.fillStyle=style
      c.beginPath();c.moveTo(n/2,n/2);c.arc(n/2,n/2,n*.52,a,a+Math.PI/48);c.closePath();c.fill()
    }
  }
  const lot=lots(9)
  for(let i=0;i<500;i++) {g.fillStyle='rgba(255,255,255,'+(.05+.12*lot())+')';g.beginPath();g.arc(lot()*n,lot()*n,.6+1.4*lot(),0,7);g.fill()}
  const image=look.picture&&drawings.get(look.picture)
  if(image) {
    const at=n*.17, size=n*.66
    g.save()
    g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=16;g.shadowOffsetY=10
    g.drawImage(image,at,at,size,size)
    g.restore()
    // Whatever is drawn stands up out of the enamel.
    const own=document.createElement('canvas')
    own.width=own.height=n
    const o=own.getContext('2d')!
    o.drawImage(image,at,at,size,size)
    o.globalCompositeOperation='source-in'
    o.fillStyle='#e8e8e8'
    o.fillRect(0,0,n,n)
    h.filter='blur(3px)'
    h.drawImage(own,0,0)
    h.filter='none'
  }
  return [colour,height] as const
}
function weave(look:MedalLook) {
  const c=document.createElement('canvas')
  c.width=128
  c.height=512
  const g=c.getContext('2d')!, [a,b]=look.ribbon.map(v=>'#'+new T.Color(v).getHexString())
  g.fillStyle=a
  g.fillRect(0,0,128,512)
  g.fillStyle=b
  for(const x of [10,104])g.fillRect(x,0,14,512)
  // The pattern of a lopapeysa's yoke, in stitches.
  g.fillStyle='#fff6e0'
  for(let y=0;y<512;y+=64)for(const [x,dy] of [[60,0],[52,8],[68,8],[44,16],[60,16],[76,16],[52,24],[68,24],[60,32],[36,44],[84,44],[60,52]])g.fillRect(x,y+dy,8,7)
  g.fillStyle='rgba(0,0,0,.10)'
  for(let y=0;y<512;y+=4)g.fillRect(0,y,128,1.4)
  return c
}

export class MissionMedal {
  readonly root=new T.Group()
  private readonly turn=new T.Group()
  private readonly halo:T.Mesh
  private readonly sparks:T.Mesh
  private readonly clock={value:0}
  /** The light behind it, which comes to rest with the medal. */
  private readonly slow={value:0}
  private readonly burst=new T.Vector4(0,0,0,-9)
  private readonly kept:{dispose():void}[]=[]
  /** Seconds since it was let fall. */
  private age=-1
  private lit=0
  /** Set in the frame in which it lands, and with each of its three notes: 0, then 1 to 3. */
  landed:number[]=[]

  constructor(readonly look:MedalLook) {
    const own=<X extends {dispose():void}>(x:X)=>{this.kept.push(x);return x}
    const metal=own(new T.MeshStandardMaterial({color:metals[look.metal??'gold'],metalness:1,roughness:.2,envMapIntensity:1.15,transparent:true}))
    const [colour,height]=face(look), map=own(new T.CanvasTexture(colour)), bump=own(new T.CanvasTexture(height))
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=8
    const enamel=own(new T.MeshPhysicalMaterial({map,bumpMap:bump,bumpScale:7,roughness:.42,metalness:.12,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:.55,transparent:true}))
    const {turn,root}=this
    turn.add(new T.Mesh(own(coin()),metal))
    const plate=new T.Mesh(own(new T.CircleGeometry(.715,96)),enamel)
    plate.position.z=.062
    const back=plate.clone()
    back.position.z=-.066
    back.rotation.y=Math.PI
    turn.add(plate,back)
    // Beads and a rope round the rim catch the light one after the other.
    const beads=new T.InstancedMesh(own(new T.SphereGeometry(.026,12,8)),metal,120), at=new T.Object3D()
    for(let i=0;i<120;i++) {
      const a=(i%60)/60*Math.PI*2, front=i<60?1:-1
      at.position.set(Math.cos(a)*.86,Math.sin(a)*.86,front*.12)
      at.updateMatrix()
      beads.setMatrixAt(i,at.matrix)
    }
    turn.add(beads)
    const eye=new T.Mesh(own(new T.TorusGeometry(.13,.035,14,40)),metal)
    eye.position.y=1.10
    turn.add(eye)
    const cloth=own(new T.CanvasTexture(weave(look)))
    cloth.colorSpace=T.SRGBColorSpace
    const ribbon=own(new T.MeshStandardMaterial({map:cloth,roughness:.85,side:T.DoubleSide,envMapIntensity:.35,transparent:true}))
    for(const s of [-1,1]) {
      const strip=new T.PlaneGeometry(.34,1.5,6,16), p=strip.attributes.position
      for(let i=0;i<p.count;i++) {
        const y=p.getY(i)+.75, x=p.getX(i)
        p.setXYZ(i,x+s*y*.36,y+1.12,-.05*s+.05*Math.sin(x*9+y*3))
      }
      strip.computeBoundingSphere()
      own(strip)
      const mesh=new T.Mesh(strip,ribbon)
      mesh.position.z=s*.012
      root.add(mesh)
    }
    root.add(turn)
    // Light behind it, in slow blades.
    this.halo=new T.Mesh(own(new T.PlaneGeometry(9,9)),own(new T.ShaderMaterial({name:'Medal: light behind',transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      uniforms:{clock:this.slow,power:{value:0},tint:{value:new T.Color(look.enamel).lerp(new T.Color(1,.82,.4),.65)}},
      vertexShader:'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:/* glsl */`uniform float clock, power; uniform vec3 tint; varying vec2 at;
        void main() {
          float r = length(at), a = atan(at.y,at.x);
          float blade = pow(.5 + .5*sin(a*9. + clock*.45),3.)*.7 + pow(.5 + .5*sin(a*14. - clock*.3 + 1.),4.)*.5;
          float l = (exp(-r*r*.42)*.55 + blade*exp(-r*.95)*.8)*smoothstep(4.4,2.2,r)*power;
          gl_FragColor = vec4(tint*l,l*.35);
        }`})))
    this.halo.position.z=-1.2
    this.halo.renderOrder=-1
    root.add(this.halo)
    this.sparks=this.glints(own)
    root.add(this.sparks)
  }
  private glints(own:<X extends {dispose():void}>(x:X)=>X) {
    const n=90, quad=new T.PlaneGeometry(1,1), g=own(new T.InstancedBufferGeometry()), lot=lots(77), a=new Float32Array(n*4)
    g.setIndex(quad.index)
    g.setAttribute('position',quad.getAttribute('position'))
    for(let i=0;i<a.length;i++)a[i]=lot()
    g.setAttribute('lot',new T.InstancedBufferAttribute(a,4))
    g.instanceCount=n
    const mesh=new T.Mesh(g,own(new T.ShaderMaterial({name:'Medal: glints',transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      uniforms:{clock:this.clock,burst:{value:this.burst}},vertexShader:/* glsl */`
        uniform float clock; uniform vec4 burst; attribute vec4 lot; varying vec2 at; varying vec3 c;
        void main() {
          float t = clock - burst.w, life = .45 + .75*lot.w;
          at = position.xy*2.; c = vec3(0.);
          if (t < 0. || t > life) { gl_Position = vec4(2.,2.,2.,1.); return; }
          float a = lot.x*6.2832, f = t/life; vec3 d = vec3(cos(a),sin(a),.8*(lot.y - .5));
          vec3 p = burst.xyz + d*(.15 + (1.1 + 2.6*lot.z)*(1. - exp(-3.6*t))/3.6*2.4) - vec3(0.,1.7*t*t,0.);
          float size = (.05 + .10*lot.y)*(1. - f);
          vec4 v = modelViewMatrix*vec4(p,1.); v.xy += position.xy*size*2.;
          c = mix(vec3(3.2,2.7,1.7),vec3(2.4,1.1,.25),f)*(1. - f);
          gl_Position = projectionMatrix*v;
        }`,fragmentShader:/* glsl */`varying vec2 at; varying vec3 c;
        void main() { float r = length(at), s = max(0.,1. - r); vec2 q = abs(at); float x = exp(-min(q.x,q.y)*26.)*s; gl_FragColor = vec4(c*(s*s*s + x*.9),0.); }`})))
    mesh.frustumCulled=false
    return mesh
  }

  /** The same medal out in the valley: it shares everything with this one. shine: with the light behind it, as it hangs in the sky. */
  twin(shine=false) {
    const root=new T.Group()
    root.name='Medal'
    for(const part of this.root.children) {
      if(part===this.sparks||part===this.halo)continue
      root.add(part.clone())
    }
    if(shine) {
      const own=(this.halo.material as T.ShaderMaterial).clone()
      own.uniforms.power.value=.55
      this.kept.push(own)
      const light=new T.Mesh(this.halo.geometry,own)
      light.position.z=-.4
      light.renderOrder=3
      root.add(light)
    }
    return root
  }
  /** It lies where it belongs at once, without its fall. */
  drop() {
    this.age=0
    this.root.visible=true
  }
  /** Away with it, and it says nothing more until it is let fall again. */
  hide() {
    this.age=-1
    this.landed.length=0
    this.root.visible=false
  }
  update(dt:number,way:1|-1=1) {
    this.landed.length=0
    this.clock.value+=dt
    if(this.age<0)return
    const before=this.age, t=this.age+=dt, passed=(at:number)=>before<at&&t>=at
    const {turn,root}=this, rest=clamp((2.5-t)/1.4), sway=rest*rest*(3-2*rest)
    this.slow.value+=dt*sway
    turn.position.y=knock(t)*4.2
    // It comes in spinning, lets the light run over it in a slow sway, and hangs still before the way on is there.
    const spin=t<.34?-Math.PI*2.5*(1-t/.34):Math.exp(-(t-.34)*2.1)*Math.sin((t-.34)*9)*1.1
    turn.rotation.y=way*(spin+(.42*Math.sin(t*.9)*sway+.16*(1-sway))*clamp((t-1.4)/1.2))
    turn.rotation.x=.10*Math.sin(t*.7+1)*clamp((t-1.2))*sway+Math.exp(-Math.max(0,t-.34)*6)*.28*Math.sin(Math.max(0,t-.34)*24)
    turn.rotation.z=.05*Math.sin(t*1.1)*sway
    root.children.forEach(o=>{if(o!==turn&&o instanceof T.Mesh&&o.geometry instanceof T.PlaneGeometry&&o!==this.halo)o.position.y=turn.position.y*.8})
    if(passed(.34)) {this.landed.push(0);this.burst.set(0,-.1,.3,this.clock.value)}
    for(let i=0;i<3;i++)if(passed(1.05+i*.52))this.landed.push(i+1)
    this.lit=clamp((t-.3)/.4)
    ;(this.halo.material as T.ShaderMaterial).uniforms.power.value=this.lit*.8
  }
  dispose() {for(const thing of this.kept)thing.dispose();this.root.removeFromParent()}
}
