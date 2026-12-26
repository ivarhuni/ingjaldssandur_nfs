import * as T from 'three'
import { fastNormals } from './fast-normals'
import { gusts } from './meadow-gusts'
import { Fleck, roll, spread, ToyFlecks } from './toy-flecks'

// The wind of a rotor is matter (order 11). Under a machine that hangs low
// dry sand runs outwards in short grains and leaves a pale ring with the dark
// wet sand bare in its middle, the grass lies flat away from it, and what is lifted
// out of the sand lets it run off. No clouds, no trails, no light.
//
// What the ground is made of: how much sand (0 to 1) there is at a place.
export type WashGround={height(x:number,z:number):number,sand(x:number,z:number):number}
const smooth=T.MathUtils.smoothstep, tau=Math.PI*2

/** How hard a rotor at this height over the ground blows on it: 1 at four metres, nothing from thirty. */
export const washPower=(height:number,rotor:number)=>(1-smooth(height,4,30))*smooth(rotor,.4,.8)

/** Seconds the ring needs to be blown out, and to close again when the machine has gone. */
const opens=2.4, closes=8
/** Grains in one draw, and how many a second run at full wind. A grain is there for `life` seconds. */
export const mostGrains=1200
const life=.8, perSecond=1050, streaks=11
export const washReach=10.5

// One value-noise lattice for the ragged edges, the same every time.
const lattice=Array.from({length:289},(_,i)=>{const n=Math.sin(i*127.1+11.7)*43758.5453;return n-Math.floor(n)})
function noise(u:number,v:number) {
  const x=Math.floor(u),y=Math.floor(v),s=smooth(u-x,0,1),t=smooth(v-y,0,1)
  const at=(i:number,j:number)=>lattice[((j%17)+17)%17*17+((i%17)+17)%17]
  return T.MathUtils.lerp(T.MathUtils.lerp(at(x,y),at(x+1,y),s),T.MathUtils.lerp(at(x,y+1),at(x+1,y+1),s),t)
}

// Dry sand swept into a pale ring of six to nine metres, wet sand bare inside it.
function swept(size=256) {
  const rgba=new Uint8Array(size*size*4),pale=[226,208,176],wet=[112,100,84]
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const x=(i/(size-1)-.5)*2*washReach,z=(j/(size-1)-.5)*2*washReach,r=Math.hypot(x,z),a=Math.atan2(z,x)
    const rough=noise(x*.9+40,z*.9+40)-.5,fine=noise(x*3.1+9,z*3.1+3)-.5
    // Fingers that run outwards from the middle, and none of them the same.
    const finger=noise(a*8/tau*3+30,r*.35+7)-.5,edge=r+1.5*rough+1.3*finger+.5*fine
    const ring=smooth(edge,5.1,6.6)*(1-smooth(edge,8,9.7)),bare=1-smooth(edge,3.6,6)
    const k=ring/Math.max(1e-3,ring+bare),shade=1+.16*fine+.12*finger
    const o=4*(j*size+i),alpha=Math.max(.82*ring*(.72+.56*(finger+.5)),.6*bare*(.8+.4*(fine+.5)))
    for(let c=0;c<3;c++)rgba[o+c]=Math.min(255,(wet[c]+(pale[c]-wet[c])*k)*shade)
    rgba[o+3]=255*Math.min(1,alpha)
  }
  const map=new T.DataTexture(rgba,size,size)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  return map
}
/** What lies on the ground: opaque where it is, laid over the terrain and lit like it. */
const laid=(more:T.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial({roughness:1,metalness:0,transparent:true,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,...more})
export function laidPlate(name:string,rings:number,around:number,material:T.Material) {
  const mesh=new T.Mesh(new T.RingGeometry(.0001,1,around,rings).rotateX(-Math.PI/2),material)
  mesh.name=name
  mesh.visible=mesh.frustumCulled=mesh.castShadow=false
  mesh.receiveShadow=true
  ;(mesh.geometry.getAttribute('position') as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
  return mesh
}

/** Once a picture: where the machine is, how high it hangs over the ground and how its rotor turns. */
export class RotorWash {
  readonly root=new T.Group()
  readonly grains:ToyFlecks
  private readonly seconds={value:0}
  private readonly ring
  private readonly material
  private shown=0
  private due=0
  private readonly at=new T.Vector3(Infinity,0,0)
  /** Grains thrown in the last picture, for the sound of them: 0 to 1. */
  running=0

  constructor(readonly ground:WashGround) {
    this.root.name='Flight · rotor wind'
    this.grains=new ToyFlecks(mostGrains,this.seconds)
    this.grains.mesh.name='Flight · running sand'
    this.material=laid({map:swept()})
    this.ring=laidPlate('Flight · swept sand',9,48,this.material)
    const uv=this.ring.geometry.getAttribute('uv') as T.BufferAttribute,p=this.ring.geometry.getAttribute('position')
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+.5*p.getX(i),.5+.5*p.getZ(i))
    this.root.add(this.grains.mesh,this.ring)
  }

  /** A grain of dry sand on its way. The numbers are metres and metres a second. */
  grain(x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,stay:number,floor=this.ground.height(x,z),bright=1) {
    const light=(.86+.28*roll())*bright
    this.grains.add(Fleck.Clod,x,y,z,vx,vy,vz,size,stay,floor,.60*light,.49*light,.345*light)
  }

  update(time:number,dt:number,x:number,z:number,height:number,rotor:number,speed:number) {
    this.seconds.value=time
    const {ground,ring,at}=this,power=washPower(height,rotor),sand=power>.02?ground.sand(x,z):0
    if(power>.02)gusts.downwash(x,z,washReach+4*power,power)
    // Low grains, in streaks that wander round the machine: where a gust comes down it takes a tongue of sand along.
    this.due=sand>.05?Math.min(60,this.due+perSecond*power*Math.min(dt,.05)):0
    let thrown=0
    for(;this.due>=1;this.due--) {
      const streak=Math.floor(roll()*streaks),turn=streak/streaks*tau+.55*Math.sin(time*.9+streak*2.3)+.4*Math.sin(time*2.1+streak*4.1)
      const a=turn+.13*spread(),from=2.2+5.4*roll()*Math.sqrt(roll()),gx=x+Math.cos(a)*from,gz=z+Math.sin(a)*from
      const run=(6.5+5*roll())*(.45+.55*power),floor=ground.height(gx,gz)
      if(ground.sand(gx,gz)<.35)continue
      this.grain(gx,floor+.05+.1*roll(),gz,Math.cos(a)*run,.7+1.5*roll(),Math.sin(a)*run,.024+.026*roll(),life*(.75+.25*roll()),floor)
      thrown++
    }
    this.running=dt>0?Math.min(1,thrown/(perSecond*dt)):this.running
    // The ring stays where it was blown out and closes there when the machine has gone.
    const near=Math.hypot(x-at.x,z-at.z)<3.5,blows=sand>.35&&height<12&&speed<5
    if(blows&&!near&&this.shown<=0) {
      at.set(x,0,z)
      const p=ring.geometry.getAttribute('position')
      for(let i=0;i<p.count;i++)p.setY(i,ground.height(x+p.getX(i)*washReach,z+p.getZ(i)*washReach)+.025)
      p.needsUpdate=true
      ring.position.copy(at)
      ring.scale.set(washReach,1,washReach)
      fastNormals(ring.geometry)
    }
    this.shown=T.MathUtils.clamp(this.shown+(blows&&Math.hypot(x-at.x,z-at.z)<3.5?dt/opens*power:-dt/closes),0,1)
    ring.visible=this.shown>0
    this.material.opacity=smooth(this.shown,0,1)
  }
  /** After everybody has thrown his sand. */
  flush() {this.grains.flush()}
}

/** The place a wheel lay in: a bank of sand close round it, then a round hollow with a low rim, wet at the bottom. */
export class SandHollow {
  readonly mesh
  private last=-1
  constructor(private readonly ground:WashGround,private readonly x:number,private readonly z:number) {
    // Over the swept sand, whichever of the two is nearer, and clear of the wide triangles of the beach.
    this.mesh=laidPlate('Flight · hollow in the sand',14,44,laid({vertexColors:true,polygonOffsetFactor:-6,polygonOffsetUnits:-12}))
    this.mesh.renderOrder=1
    this.mesh.position.set(x,0,z)
    this.mesh.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(this.mesh.geometry.getAttribute('position').count*4),4).setUsage(T.DynamicDrawUsage))
    this.shape(0)
  }
  /** 0: the wheel lies in it. 1: the walls have fallen in. */
  shape(k:number) {
    if(k===this.last)return
    this.last=k
    const {x,z,ground,mesh}=this,p=mesh.geometry.getAttribute('position') as T.BufferAttribute,c=mesh.geometry.getAttribute('color') as T.BufferAttribute
    const around=45,wide=2.15
    for(let i=0;i<p.count;i++) {
      const step=Math.floor(i/around)/14,a=i%around/44*tau,wobble=noise(Math.cos(a)*2+20,Math.sin(a)*2+20)-.5,r=step*wide*(1+.2*wobble)
      const px=Math.cos(a)*r,pz=-Math.sin(a)*r,fine=noise(px*3+30,pz*3+30)-.5
      // A steep bank at the tyre that slides into a wide low rim, and a bottom that opens as it does.
      const crest=T.MathUtils.lerp(.98,1.3,k),bank=Math.exp(-(((r-crest)/T.MathUtils.lerp(.26,.36,k))**2))
      const high=T.MathUtils.lerp(.2,.17,k)*bank*(1+.7*wobble+.5*fine)+(1-k)*.07*(1-smooth(r,.5,1))
      p.setXYZ(i,px,ground.height(x+px,z+pz)+.06+high,pz)
      const wet=(1-smooth(r,.55,1.15))*k,lit=(.92+.3*fine+.16*bank)*T.MathUtils.lerp(.76,1,wet)
      c.setXYZW(i,T.MathUtils.lerp(.60,.155,wet)*lit,T.MathUtils.lerp(.49,.127,wet)*lit,T.MathUtils.lerp(.345,.09,wet)*lit,1-smooth(r+.4*fine,1.5,1.95))
    }
    p.needsUpdate=c.needsUpdate=true
    fastNormals(mesh.geometry)
  }
}

/** Sand that runs: noise without any note in it, and only while it runs (FieldContext.soundKit). */
export class SandSound {
  private readonly noise
  private readonly level
  constructor(private readonly c:BaseAudioContext,out:AudioNode) {
    const n=c.sampleRate*3,buffer=c.createBuffer(1,n,c.sampleRate),d=buffer.getChannelData(0)
    let seed=41
    for(let i=0;i<n;i++) {seed=seed*16807%2147483647;d[i]=(seed/2147483647*2-1)*(.7+.3*Math.sin(i/n*tau*5)*Math.sin(i/n*tau*2))}
    this.noise=c.createBufferSource()
    this.noise.buffer=buffer
    this.noise.loop=true
    const high=c.createBiquadFilter(),low=c.createBiquadFilter()
    high.type='highpass'
    high.frequency.value=1700
    high.Q.value=.4
    low.type='lowpass'
    low.frequency.value=6200
    low.Q.value=.4
    this.level=c.createGain()
    this.level.gain.value=0
    this.noise.connect(high).connect(low).connect(this.level).connect(out)
    this.noise.start()
  }
  /** 0 silent, 1 as much sand as ever runs. */
  run(much:number) {this.level.gain.setTargetAtTime(.05*much,this.c.currentTime,much?.25:.4)}
  dispose() {
    try {this.noise.stop()} catch {/* It never started. */}
    this.level.disconnect()
  }
}
