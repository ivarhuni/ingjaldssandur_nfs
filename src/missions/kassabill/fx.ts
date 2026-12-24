import * as T from 'three'
import type { FieldContext } from '../../field'
import { AirField } from '../../air-field'
import { Grain } from '../../grains'
import { activeGraphics } from '../../graphics'
import type { Cover } from './course'

// What the wheels throw up. On High it is real air with the sun in it, and real
// grains; on Medium and Low a few hundred soft puffs do the same work.

const clouds:Record<Cover,[tint:number,amount:number,height:number]>={snow:[0xe9f1f8,.17,.5],scree:[0xb3a996,.15,.7],gravel:[0xc4ae8c,.2,.8],turf:[0xa79a72,.035,.3],mud:[0x6b5540,.015,.2],hay:[0xd9bf78,.12,.6],planks:[0xcdb48c,.03,.3],stubble:[0xcdb87c,.12,.55]}
const bits:Record<Cover,[kind:number,tint:number,share:number,size:number]>={snow:[Grain.Snow,0xf2f7fb,1.2,.035],scree:[Grain.Pebble,0x7a756c,1.5,.022],gravel:[Grain.Pebble,0x9b8a70,1.4,.017],turf:[Grain.Clod,0x5a4a30,.5,.022],mud:[Grain.Clod,0x4a382a,1.7,.03],hay:[Grain.Straw,0xe0c26a,2.4,.05],planks:[Grain.Splinter,0xcdb08a,.12,.02],stubble:[Grain.Straw,0xd6bf6c,1.1,.045]}

export class Fx {
  readonly root=new T.Group()
  readonly air?:AirField
  private seconds=0
  private readonly soft:T.Points
  private readonly list:{x:number,y:number,z:number,vx:number,vy:number,vz:number,age:number,stay:number,size:number}[]=[]
  private next=0
  private lot=0
  private readonly tone=new T.Color()
  private seed=9
  constructor(ctx:FieldContext) {
    this.root.name='Kassabill dust'
    if(activeGraphics().shader==='high') {
      this.air=new AirField(ctx.track,'dust',0xc3b08e)
      this.root.add(this.air.root)
    }
    const n=this.air?260:420, g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3).fill(-1e4),3));g.setAttribute('tint',new T.BufferAttribute(new Float32Array(n*4),4));g.setAttribute('size',new T.BufferAttribute(new Float32Array(n),1))
    const material=new T.ShaderMaterial({name:'Kassabill puffs',transparent:true,depthWrite:false,uniforms:{tall:{value:600}},
      vertexShader:'attribute vec4 tint; attribute float size; uniform float tall; varying vec4 vTint; void main(){vTint=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(320.,size*tall*projectionMatrix[1][1]*.5/max(.3,-p.z));}',
      fragmentShader:'varying vec4 vTint; void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.||vTint.a<.004)discard;float a=vTint.a*(1.-r)*(1.-r*.4);gl_FragColor=vec4(vTint.rgb*(1.-.18*q.y),a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'})
    this.soft=new T.Points(g,material)
    this.soft.name='Kassabill puffs';this.soft.frustumCulled=false
    for(let i=0;i<n;i++)this.list.push({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:9,stay:1,size:1})
    this.root.add(this.soft)
  }
  random() {this.seed=this.seed*16807%2147483647;return this.seed/2147483647}
  begin(dt:number) {
    this.seconds+=dt
    this.air?.begin(this.seconds)
  }
  get now() {return this.seconds}

  /** Two wheels that throw what they run on. slip is how hard they slide. */
  wheel(floor:Cover,x:number,y:number,z:number,vx:number,vz:number,slip:number,dt:number,player:boolean) {
    const speed=Math.hypot(vx,vz)
    if(speed<2.5)return
    const [tint,amount,height]=clouds[floor], fast=Math.min(1,speed/26), {air}=this
    if(floor==='snow'&&this.random()<dt*speed*(player?1.5:.8))this.puff(x,y+.12,z,vx*.35+this.random()-.5,.7+1.6*fast*this.random(),vz*.35+this.random()-.5,.3+.45*fast,.8,0xf4f9ff,.42+.3*slip)
    if(air) {
      if(floor!=='snow')air.puff(x,z,.42+.25*slip,vx*.34+(this.random()-.5)*2,vz*.34+(this.random()-.5)*2,.7+1.5*fast+slip*1.4,.75,amount*(.3+.9*fast+1.4*slip)*(player?1:.8),height*(.5+.5*fast+slip*.5))
      const [kind,colour,share,size]=bits[floor], n=share*(speed*.55+slip*24)*dt*(player?1:.5)
      for(let k=n+this.random()-.5;k>.5;k--)this.grain(kind,x+(this.random()-.5)*.24,y+.05,z+(this.random()-.5)*.24,vx*(.28+.4*this.random())+(this.random()-.5)*(2+3*slip),1.2+this.random()*(2.2+2.6*slip),vz*(.28+.4*this.random())+(this.random()-.5)*(2+3*slip),size*(.6+.9*this.random()),colour)
    } else if(this.random()<amount*5*(fast+slip)*(player?1:.5))this.puff(x,y+.15,z,vx*.25,.5+fast,vz*.25,.35+.5*fast,.9,tint,.32)
  }
  grain(kind:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,colour:number,stay=4) {
    this.air?.grains.add(kind as 0,x,y,z,this.seconds,vx,vy,vz,size,stay,this.tone.set(colour),this.lot=(this.lot+.137)%1)
  }
  /** A cloud and bits all round, for a landing or a burst. */
  burst(floor:Cover,x:number,y:number,z:number,hard:number,vx=0,vz=0,many=40) {
    const [tint,,height]=clouds[floor], [kind,colour,,size]=bits[floor]
    const n=Math.round(6+hard*1.4)
    for(let i=0;i<n;i++) {
      const a=i/n*Math.PI*2, c=Math.cos(a), s=Math.sin(a), k=1.5+hard*.45
      if(floor==='snow')this.puff(x+c*.5,y+.15,z+s*.5,c*k*.7+vx*.3,.8+hard*.09*this.random(),s*k*.7+vz*.3,.5+hard*.05,.9,0xf4f9ff,.6)
      else this.air?.puff(x+c*.7,z+s*.7,.55,c*k+vx*.3,s*k+vz*.3,1+hard*.18,.8,.12+hard*.012,height*(.6+hard*.05))
      if(!this.air&&floor!=='snow')this.puff(x+c*.6,y+.2,z+s*.6,c*k*.7+vx*.2,.6+hard*.06,s*k*.7+vz*.2,.55+hard*.05,1,tint,.36)
    }
    for(let i=0;i<many;i++) {const a=this.random()*6.283, k=(.4+this.random())*(1+hard*.4);this.grain(kind,x+Math.cos(a)*.5,y+.1,z+Math.sin(a)*.5,Math.cos(a)*k+vx*.4,1.5+this.random()*(2+hard*.45),Math.sin(a)*k+vz*.4,size*(.7+1.2*this.random()),colour,5)}
  }
  /** One soft ball of anything: foam, steam, a breath of paint. */
  puff(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,stay:number,tint:number,dense=.6) {
    const i=this.next;this.next=(i+1)%this.list.length
    Object.assign(this.list[i],{x,y,z,vx,vy,vz,age:0,stay,size})
    this.tone.set(tint)
    ;(this.soft.geometry.getAttribute('tint') as T.BufferAttribute).setXYZW(i,this.tone.r,this.tone.g,this.tone.b,dense)
  }
  end(dt:number,tall:number) {
    const g=this.soft.geometry, p=g.getAttribute('position') as T.BufferAttribute, s=g.getAttribute('size') as T.BufferAttribute, c=g.getAttribute('tint') as T.BufferAttribute
    this.list.forEach((b,i)=>{
      b.age+=dt
      if(b.age>b.stay) {if(s.getX(i)>0){s.setX(i,0);p.setXYZ(i,0,-1e4,0)};return}
      const k=Math.exp(-dt*2.2)
      b.vx*=k;b.vz*=k;b.vy=b.vy*k
      b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt
      p.setXYZ(i,b.x,b.y,b.z);s.setX(i,b.size*(.6+1.3*b.age/b.stay));c.setW(i,c.getW(i)*Math.exp(-dt*2/b.stay))
    })
    p.needsUpdate=s.needsUpdate=c.needsUpdate=true
    ;(this.soft.material as T.ShaderMaterial).uniforms.tall.value=tall
    this.air?.grains.flush()
  }
  dispose() {
    this.soft.geometry.dispose();(this.soft.material as T.Material).dispose()
    this.air?.root.traverse(o=>(o as T.Mesh).geometry?.dispose())
  }
}
