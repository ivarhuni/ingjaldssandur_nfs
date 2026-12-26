import * as T from 'three'
import type { ItemGate } from './race-items'
import { isRacingTrack, makeTrackFrame } from './tracks'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { roadStations } from './road-surface'
import { activeGraphics } from './graphics'
import { ranged } from './descent-scenery'
import { terrainFor } from './terrain-height'
import { yardMesh } from './yard-kit'
import { carrySkins, yardMaterial } from './yard-material'
import { buildPad, buildRutSign, padFlow, padHead, padPaint, padStep } from './yard-pads'

// The ruts of a race in one batch. It follows the road cuts at crests and the
// inside of bends. Only the transverse edges are interpolated between stations.
function ruts(track:Track, gates:readonly ItemGate[]) {
  const {segments}=roadStations(track), stride=track.length/segments
  const pos:number[]=[],marks:number[]=[],index:number[]=[]
  const a=makeTrackFrame(), b=makeTrackFrame()
  for(const gate of gates){
    if(gate.kind!=='mud') continue
    const from=gate.distance-gate.length*.5, to=from+gate.length
    const section=[-1,-.83,-.63,.63,.83,1]
    const add=(d:number)=>{
      const step=Math.floor(d/stride)
      const t=d/stride-step
      track.at(step*stride,a)
      track.at((step+1)*stride,b)
      for(const side of section) {
        const crest=Math.abs(side)===.83
        const x=gate.lateral+side*gate.width*.5+(crest?.088*Math.sin(d*2.3+side*5):0)
        const lip=(crest?.213+.083*Math.sin(d*1.63-side*2.4):0)*Math.min(1,(d-from)/1.18,(to-d)/1.18)
        pos.push(
          (a.position.x+x*a.right.x)*(1-t)+(b.position.x+x*b.right.x)*t,
          a.position.y*(1-t)+b.position.y*t+.027+lip,
          (a.position.z+x*a.right.z)*(1-t)+(b.position.z+x*b.right.z)*t)
        marks.push(side,(d-from)/gate.length)
      }
      if(d>from)for(let i=0;i<section.length-1;i++){
        const k=pos.length/3-section.length*2+i,l=k+section.length
        index.push(k,k+1,l,l,k+1,l+1)
      }
    }
    add(from)
    // Add a midpoint on the shoulders so the crest has a broken profile.
    const gap=stride/2
    for(let i=Math.floor(from/gap)+1;i*gap<to-.001;i++) add(i*gap)
    add(to)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('mark',new T.Float32BufferAttribute(marks,2))
  g.setIndex(index)
  return g
}

const vertexShader=/* glsl */`
  attribute vec2 mark;
  varying vec2 lane;
  varying float depth;
  void main() {
    vec4 camera=modelViewMatrix*vec4(position,1.);
    depth=-camera.z;
    lane=mark;
    gl_Position=projectionMatrix*camera;
  }`
const fragmentShader=/* glsl */`
  varying vec2 lane;
  varying float depth;
  uniform float sunlight;
  uniform float frost;
  float noise(vec2 p) {
    vec3 v=fract(p.xyx*vec3(.1041,.1031,.1011));
    v+=dot(v,v.yzx+19.17);
    return fract((v.x+v.z)*v.y);
  }
  float grain(vec2 p) {
    vec2 f=fract(p),i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(noise(i),noise(i+vec2(1,0)),f.x),
               mix(noise(i+vec2(0,1)),noise(i+vec2(1,1)),f.x),f.y);
  }
  float nearLine(float d,float width,float aa){
    return 1.-smoothstep(width-aa,width+aa,abs(d));
  }
  void main(){
    if(depth>240.) discard;
    float fade=1.-smoothstep(125.,240.,depth);
    float x=abs(lane.x), y=lane.y;
    // Dark wet furrows. The banks catch light while freshly turned
    // earth and the elongated glint in each rut stay close to black.
    vec2 p=lane*vec2(3.8,18.);
    float edge=grain(p);
    float bed=grain(p*vec2(3.,1.45));
    float rim=x+.11*edge;
    float wear=abs(x-.364+.061*(edge-.5));
    float rut=1.-smoothstep(.052,.181,wear);
    float cross=fract(y*17.+abs(wear)*3.);
    float tread=(1.-smoothstep(.1,.45,abs(cross-.5)))*rut;
    float breakUp=smoothstep(0.,.035,min(y,1.-y)-.065*(1.-edge));
    float lip=nearLine(x-.83,.069,.043);
    float reflection=nearLine(wear-.038,.015,.018)*smoothstep(.28,.88,bed);
    vec3 color=mix(vec3(.024,.009,.003),vec3(.113,.048,.019),bed)*sunlight;
    color=mix(color,vec3(.007,.003,.002),.67*rut+.29*tread);
    color*=1.-.74*nearLine(x-.636,.058,.06);
    color+=vec3(.24,.113,.041)*lip*(.32+.68*edge)*sunlight;
    color+=vec3(.092,.087,.068)*reflection*(1.+.9*frost);
    float alpha=breakUp*(1.-smoothstep(.967,1.051,rim));
    gl_FragColor=vec4(color,alpha*fade);
    #include <colorspace_fragment>
  }`

const same=(gates:readonly ItemGate[])=>gates.filter(g=>g.kind!=='crate').map(g=>[g.kind,g.distance,g.lateral,g.width,g.length].join()).join(';')

/** The boost lanes and the ruts of a race: what lies on the road itself. */
export class TrackLanes {
  readonly root=new T.Group()
  readonly mesh
  /** How far the light has run along the lanes, in arrows. */
  readonly run={value:0}
  private readonly steel
  // Two seats hold two lists of the same lanes and take turns every frame.
  private strips:{gates:readonly ItemGate[],count:number,geometry:T.BufferGeometry,key:string}[]=[]
  private readonly sets=new Map<string,T.Group>()
  /** What the mesh shows until the first lanes are laid. */
  private readonly bare=new T.BufferGeometry()
  constructor(private readonly track:Track,light:SkyLight,winter:boolean) {
    this.root.name='Boost lanes and ruts'
    this.mesh=new T.Mesh(this.bare,new T.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      uniforms:{sunlight:{value:light==='aurora'?.3:light==='rain'?.6:1},frost:{value:Number(winter)}},
      vertexShader,fragmentShader
    }))
    this.mesh.name='Peat ruts'
    this.mesh.visible=false
    this.mesh.renderOrder=-1
    this.steel=yardMaterial({light,winter,deck:{head:padHead,body:padPaint,key:'boost-lane',uniforms:{
      padRun:this.run,padSize:{value:new T.Vector3(0,30,padStep)},
    }}})
    this.steel.polygonOffset=true
    this.steel.polygonOffsetFactor=this.steel.polygonOffsetUnits=-1
    this.root.add(this.mesh)
    // The scene retires the mesh with the strip it shows. Retire the other.
    this.mesh.material.addEventListener('dispose',()=>{
      for(const {geometry} of this.strips.splice(0))geometry.dispose()
    })
  }

  // One construction for each lane, shared by both seats: only those near
  // enough are drawn, and only the nearest with every bolt.
  private plates(key:string,gates:readonly ItemGate[]) {
    let set=this.sets.get(key)
    if(!set){
      set=new T.Group()
      set.name='Boost lanes'
      const land=isRacingTrack(this.track)?terrainFor(this.track):undefined
      const detail=activeGraphics().model!=='low'
      const ground=(x:number,z:number)=>land!.height(x,z)
      for(const [i,gate] of gates.filter(g=>g.kind==='pad' || g.kind==='mud' && land).entries()){
        const yard=gate.kind==='pad'?buildPad(this.track,gate,land && ground,i+3,detail):buildRutSign(this.track,gate,ground,i+3,detail)
        const mesh=carrySkins(yardMesh(yard.geometry(),this.steel,60))
        mesh.name='Boost lane'
        mesh.receiveShadow=true
        set.add(ranged(mesh,430))
      }
      for(const old of [...this.sets.keys()].slice(0,-1)){
        const gone=this.sets.get(old)!
        gone.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})
        gone.removeFromParent()
        this.sets.delete(old)
      }
      this.sets.set(key,set)
      this.root.add(set)
    }
    for(const other of this.sets.values())other.visible=other===set
  }

  update(gates:readonly ItemGate[],time:number) {
    let strip=this.strips.find(s=>s.gates===gates && s.count===gates.length)
    if(!strip){
      strip={gates,count:gates.length,geometry:ruts(this.track,gates),key:same(gates)}
      // Make room: this seat's outdated strip, or else the one not in use.
      const old=this.strips.find(s=>s.gates===gates) ??
        (this.strips.length>1 ? this.strips.find(s=>s.geometry!==this.mesh.geometry) : undefined)
      old?.geometry.dispose()
      this.strips=[...this.strips.filter(s=>s!==old),strip]
    }
    if(this.mesh.geometry===this.bare)this.bare.dispose()
    this.mesh.geometry=strip.geometry
    this.mesh.visible=!!strip.geometry.index?.count
    this.plates(strip.key,gates)
    this.run.value=padFlow(time)
  }
}
