import * as T from 'three'
import type { ItemGate } from './race-items'
import { isRacingTrack, makeTrackFrame } from './tracks'
import type { Track } from './types'
import type { SkyLight } from './sky'
import { roadStations } from './road-surface'
import { activeGraphics } from './graphics'

// The upright lights share the cadence and phase of the road shader.
export const bladeCount=(length:number)=>Math.max(3,Math.round(length/5))
export const padFlow=(seconds:number)=>seconds*1.18

// A single strip batch follows the road cuts at crests and the inside of
// bends. Only the transverse edges are interpolated between road stations.
function strips(track:Track, gates:readonly ItemGate[]) {
  const {segments}=roadStations(track), stride=track.length/segments
  const pos:number[]=[],marks:number[]=[],index:number[]=[]
  const a=makeTrackFrame(), b=makeTrackFrame()
  // Wide race pads have a pair of raised runners. The open space between
  // them follows the original road plane. Keep all three in the same batch.
  const pad=isRacingTrack(track)?[-1,-.94,-.86,-.74,-.69,.69,.74,.86,.94,1]:[-1,1]
  for(const gate of gates){
    if(gate.kind==='crate') continue
    const from=gate.distance-gate.length*.5, to=from+gate.length
    const section=gate.kind==='mud'?[-1,-.83,-.63,.63,.83,1]:pad
    // Repeat directional markings at roughly five-metre intervals. Longer
    // lanes gain arrowheads instead of stretching the original three.
    const arrows=bladeCount(gate.length)
    const add=(d:number)=>{
      const step=Math.floor(d/stride)
      const t=d/stride-step
      track.at(step*stride,a)
      track.at((step+1)*stride,b)
      for(const side of section) {
        const crest=Math.abs(side)===.83
        const x=gate.lateral+side*gate.width*.5+(crest?.088*Math.sin(d*2.3+side*5):0)
        const rail=Math.abs(side)
        const runner=gate.kind==='mud'?0:rail===.86?.149:rail===.74||rail===.94?.112:0
        const lip=(crest?.213+.083*Math.sin(d*1.63-side*2.4):runner)*Math.min(1,(d-from)/1.18,(to-d)/1.18)
        pos.push(
          (a.position.x+x*a.right.x)*(1-t)+(b.position.x+x*b.right.x)*t,
          a.position.y*(1-t)+b.position.y*t+.027+lip,
          (a.position.z+x*a.right.z)*(1-t)+(b.position.z+x*b.right.z)*t)
        marks.push(side,(d-from)/gate.length,gate.kind==='mud'?1:0,arrows)
      }
      if(d>from)for(let i=0;i<section.length-1;i++){
        const k=pos.length/3-section.length*2+i,l=k+section.length
        index.push(k,k+1,l,l,k+1,l+1)
      }
    }
    add(from)
    // Add a midpoint on the shoulders so the crest has a broken profile.
    const gap=gate.kind==='mud'?stride/2:stride
    for(let i=Math.floor(from/gap)+1;i*gap<to-.001;i++) add(i*gap)
    add(to)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('mark',new T.Float32BufferAttribute(marks,4))
  g.setIndex(index)
  return g
}

const vertexShader=/* glsl */`
  attribute vec4 mark;
  varying vec4 lane;
  varying float depth;
  #ifdef POLISHED
  uniform vec3 markerSun;
  varying float sheen;
  #endif
  void main() {
    #ifdef POLISHED
    // Broad sky reflection across the runners, sampled along the road cuts.
    vec3 ray=normalize((modelMatrix*vec4(position,1.)).xyz-cameraPosition);
    sheen=smoothstep(.84,1.,dot(ray*vec3(1.,-1.,1.),markerSun));
    #endif
    vec4 camera=modelViewMatrix*vec4(position,1.);
    depth=-camera.z;
    lane=mark;
    gl_Position=projectionMatrix*camera;
  }`
const fragmentShader=/* glsl */`
  varying vec4 lane;
  varying float depth;
  uniform float flow;
  uniform float sunlight;
  uniform float frost;
  #ifdef POLISHED
  uniform vec3 markerKey;
  varying float sheen;
  #endif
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
    vec3 color;
    float alpha;
    if(lane.z<.5) {
      // The two narrow runners are open metalwork. Keep the actual gravel,
      // wheel tracks, rain and snow visible in the spaces between the blades.
      float t=y*lane.w;
      float u=t+x*.57;
      float aa=clamp(fwidth(u)*.44,.002,.18);
      float ax=clamp(fwidth(lane.x)*.46,.0015,.061);
      float ay=clamp(fwidth(t)*.46,.001,.18);
      vec3 ink=vec3(.003,.011,.03);
      vec3 ice=vec3(.81,1.,.99);
      #ifdef POLISHED
      float closeup=1.-smoothstep(10.,36.,depth);
      vec3 metal=mix(vec3(.063,.128,.18),markerKey,.12+.84*sheen);
      #endif
      if(x<.683){
        // Slim directional inlays with an ice-white leading edge. Light
        // each one as its two shoulder lamps crest the same travelling wave.
        float sweep=.5+.5*cos(6.283185*((floor(u)+.5)/lane.w-flow));
        float power=sweep*sweep*sweep*sweep;
        float line=fract(u)-.64;
        float width=.074-.023*x+(.034+.013*frost)*smoothstep(11.,40.,depth);
        float cap=nearLine(x,.53,ax);
        float blade=nearLine(line,width,aa)*cap;
        float edge=nearLine(line,width+.029,aa)*nearLine(x,.572,ax);
        float lead=smoothstep(width-.045-aa,width-.017+aa,line);
        float ridge=nearLine(x,.014,ax);
        vec3 enamel=mix(vec3(.0,.24,.48),vec3(.0,.87,.93),.53+.47*power);
        enamel*=.84+.16*smoothstep(-.015,.015,lane.x);
        enamel=mix(enamel,ice,max(lead,.32*ridge)+.31*power*(1.-lead));
        color=mix(ink,enamel,blade);
        alpha=.79*edge+.17*blade;
        #ifdef POLISHED
        // A sunlit bevel, a narrow recessed heel and an inset cyan lens.
        // Let surface texture show through up close, retaining the far cue.
        float seat=nearLine(line,width+.015,aa)*nearLine(x,.55,ax);
        float heel=smoothstep(-width-aa,-width+.052+aa,line);
        vec3 glass=enamel*(.46+.54*heel);
        glass+=markerKey*sheen*(.15+.44*lead);
        glass=mix(glass,metal,smoothstep(.476-ax,.49+ax,x)*.79);
        vec3 frame=mix(ink,metal*(.24+.53*lead),seat);
        color=mix(color,mix(frame,glass,blade),closeup);
        alpha*=1.-closeup*(.19-.08*lead);
        #endif
      }else{
        // Light passes through a diamond mesh. At grazing angles filter
        // the weave down to its mean coverage instead of sparkling lines.
        float d=x-.814;
        float phase=.5+.5*cos(6.283185*(y-flow));
        float power=phase*phase;
        float side=d*10.;
        float row=t*6.;
        float detail=1.-smoothstep(.12,.46,ax*10.+ay*6.);
        float filterWidth=clamp(ax*10.+ay*6.,.007,.27);
        vec2 lattice=abs(fract(vec2(row+side,row-side))-.5);
        float wire=nearLine(min(lattice.x,lattice.y),.065,filterWidth);
        wire=mix(.244,wire,detail);
        vec3 bed=mix(vec3(.002,.075,.105),vec3(.002,.27,.36),power);
        vec3 strand=mix(vec3(.0,.45,.59),vec3(.16,1.,.93),power);
        color=mix(bed,strand,wire);
        alpha=.21+.58*wire;
        #ifdef POLISHED
        // Silver pins at the mesh crossings and inset transverse straps.
        float pin=nearLine(max(lattice.x,lattice.y),.094,filterWidth)*detail;
        color=mix(color,ice,pin);
        alpha+=.18*pin;
        float seam=fract(t*2.+.5)-.5;
        float strap=nearLine(seam,.034,ay*2.)*(1.-smoothstep(.026,.098,ay));
        float bead=nearLine(seam-.023,.009,ay*2.);
        color=mix(color,mix(vec3(.029,.089,.105),ice,bead),strap);
        alpha=mix(alpha,.85,strap);
        #endif
        // Both runners have a lit inner bead and a white outer edge with
        // a dark return. The outside lip ends at the true boost boundary.
        float edge=abs(x-.826);
        float rail=smoothstep(.076-ax,.076+ax,edge);
        float channel=nearLine(edge-.109,.022,ax);
        float beadLight=nearLine(edge-.118,.008,ax);
        vec3 lamp=mix(vec3(.0,.61,.73),ice,.18+.58*power);
        color=mix(color,ink,rail);
        color=mix(color,lamp,channel);
        color=mix(color,ice,beadLight);
        #ifdef POLISHED
        color+=metal*closeup*rail*(.074+.31*beadLight);
        #endif
        alpha=mix(alpha,.84+.16*channel,rail)*smoothstep(.683,.708,x);
      }
      // The sill locates the entire entrance without a painted rectangle.
      float sill=nearLine(t-.047,.042,ay);
      float leading=nearLine(t-.047,.018,ay);
      color=mix(color,mix(ink,ice,leading),sill);
      alpha=max(alpha,sill);
    } else {
      // Dark wet furrows. The banks catch light while freshly turned
      // earth and the elongated glint in each rut stay close to black.
      vec2 p=lane.xy*vec2(3.8,18.);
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
      color=mix(vec3(.024,.009,.003),vec3(.113,.048,.019),bed)*sunlight;
      color=mix(color,vec3(.007,.003,.002),.67*rut+.29*tread);
      color*=1.-.74*nearLine(x-.636,.058,.06);
      color+=vec3(.24,.113,.041)*lip*(.32+.68*edge);
      color+=vec3(.092,.087,.068)*reflection;
      float rail=nearLine(x-.822,.057,.016);
      float dash=nearLine(fract(y*7.+x*.84)-.5,.21,clamp(fwidth(y)*3.5,.015,.22));
      color*=1.-.77*nearLine(x-.822,.095,.024);
      color=mix(color,vec3(.97,.28,.017)*(.49+.51*dash),rail);
      alpha=max(.98*rail,breakUp*(1.-smoothstep(.967,1.051,rim)));
      float lipMark=1.-smoothstep(.026,.048+min(fwidth(y),.07),y);
      color=mix(color,vec3(1.,.22,.016),lipMark);
      alpha=max(alpha,lipMark);
    }
    gl_FragColor=vec4(color,alpha*fade);
    #include <colorspace_fragment>
  }`

export class TrackLanes {
  readonly mesh
  private readonly flow={value:0}
  // Two seats hold two lists of the same lanes and take turns every frame.
  private strips:{gates:readonly ItemGate[],count:number,geometry:T.BufferGeometry}[]=[]
  constructor(private readonly track:Track,light:SkyLight,winter:boolean) {
    this.mesh=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
      defines:activeGraphics().shader==='high'?{POLISHED:1}:{},
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      uniforms:{flow:this.flow,sunlight:{value:light==='aurora'?.63:light==='rain'?.8:1},frost:{value:Number(winter)}},
      vertexShader,fragmentShader
    }))
    this.mesh.name='Gravel boost strips and peat ruts'
    this.mesh.visible=false
    this.mesh.renderOrder=-1
    // The scene retires the mesh with the strip it shows. Retire the other.
    this.mesh.material.addEventListener('dispose',()=>{
      for(const {geometry} of this.strips.splice(0))geometry.dispose()
    })
  }

  update(gates:readonly ItemGate[],time:number) {
    let strip=this.strips.find(s=>s.gates===gates && s.count===gates.length)
    if(!strip){
      strip={gates,count:gates.length,geometry:strips(this.track,gates)}
      // Make room: this seat's outdated strip, or else the one not in use.
      const old=this.strips.find(s=>s.gates===gates) ??
        (this.strips.length>1 ? this.strips.find(s=>s.geometry!==this.mesh.geometry) : undefined)
      old?.geometry.dispose()
      this.strips=[...this.strips.filter(s=>s!==old),strip]
    }
    this.mesh.geometry=strip.geometry
    this.mesh.visible=!!strip.geometry.index?.count
    this.flow.value=padFlow(time)
  }
}
