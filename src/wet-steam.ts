import * as T from 'three'
import type { Track, TrackFrame } from './types'
import { drawLate, laidSmoke, lateUniforms, smokeGLSL } from './late-light'
import { puffTiles, volumeGLSL, volumes, volumeSky } from './volume-atlas'

// The sun is back on a wet road: for twenty seconds it steams. Thin sheets of
// vapour lie on the gravel round the car, lean with the wind and are gone at
// knee height. Drawn with the smoke, at half size, and only while there are any.

export const steam={long:20,most:72} as const
/** How much the road steams so many seconds after the sun has come out. */
export const steaming=(t:number)=>t<=0||t>=steam.long?0:Math.min(1,t/4)*Math.min(1,(steam.long-t)/7)

const vertexShader=/* glsl */`
  uniform float seconds;
  uniform vec3 volumeSun;
  attribute vec4 birth, look; // where and when; half its size, how thick, how long it stays, its lot
  varying vec2 at;
  varying float away, big, which, thick;
  varying vec3 sunward, skyward;
  void main() {
    float age = seconds - birth.w, f = age/max(.001,look.z);
    if (age < 0. || f >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
    float radius = look.x*(.55 + .75*f);
    vec3 p = birth.xyz + vec3(-.46*age,.10 + .15*age,-.19*age);
    vec4 view = viewMatrix*vec4(p,1.);
    vec3 back = normalize(-view.xyz), above = mat3(viewMatrix)*vec3(0.,1.,0.), right = normalize(cross(above,back)), up = cross(back,right);
    // Wide and low: it lies on the road.
    view.xyz += right*position.x*radius*1.7 + up*(position.y*.42 + .20)*radius;
    float depth = -view.z;
    thick = look.y*smoothstep(0.,.35,f)*(1. - smoothstep(.45,1.,f))*smoothstep(3.,9.,depth);
    vec3 sun = mat3(viewMatrix)*volumeSun;
    sunward = vec3(dot(sun,right),dot(sun,up),dot(sun,back));
    skyward = vec3(0.,dot(above,up),dot(above,back));
    at = position.xy*.5 + .5; away = depth; big = radius; which = floor(look.w*16.);
    gl_Position = projectionMatrix*view;
  }
`
const fragmentShader=/* glsl */`
  ${volumeGLSL}
  ${smokeGLSL}
  uniform vec3 volumeKey, volumeDome;
  varying vec2 at;
  varying float away, big, which, thick;
  varying vec3 sunward, skyward;
  void main() {
    vec2 u = volumeTile(at,which,vec2(${puffTiles.cols.toFixed(1)},${puffTiles.rows.toFixed(1)}));
    vec4 n = texture2D(volumeNear,u), f = texture2D(volumeFar,u);
    float cover = n.a*thick;
    if (cover < .003) discard;
    cover *= room(away,big*.5);
    if (cover < .003) discard;
    vec3 light = vec3(.93,.95,.97)*(volumeKey*volumeLight(n,f,normalize(sunward)) + volumeDome*.75*volumeLight(n,f,normalize(skyward)))/n.a;
    LAY_SMOKE(light,cover)
  }
`

type Road=Pick<Track,'length'|'at'>
export class WetSteam {
  readonly mesh:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>
  private readonly seconds={value:0}
  private readonly birth=new T.InstancedBufferAttribute(new Float32Array(steam.most*4),4)
  private readonly look=new T.InstancedBufferAttribute(new Float32Array(steam.most*4),4)
  private next=0
  private owed=0
  private last=-Infinity
  private along=NaN
  private turn=0
  private frame?:TrackFrame
  constructor(root:T.Object3D,private readonly road:Road,private readonly ground:(x:number,z:number)=>number) {
    const geometry=new T.InstancedBufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
    geometry.setIndex([0,1,2,0,2,3])
    geometry.setAttribute('birth',this.birth)
    geometry.setAttribute('look',this.look)
    geometry.instanceCount=steam.most
    this.birth.array.fill(-1e4)
    const material=new T.ShaderMaterial({...laidSmoke,name:'Steam on the road',vertexShader,fragmentShader,uniforms:{...lateUniforms,...volumeSky,seconds:this.seconds,
      volumeNear:{value:volumes.puff.textures[0]},volumeFar:{value:volumes.puff.textures[1]}}})
    this.mesh=new T.Mesh(geometry,material)
    this.mesh.name='Steam on the road'
    this.mesh.frustumCulled=this.mesh.visible=false
    drawLate(this.mesh,'smoke','fog')
    root.add(this.mesh)
  }
  private lot() {const s=Math.sin(++this.turn*78.233)*43758.5453;return s-Math.floor(s)}
  /** The road's own metre nearest to the car: looked for all along it once, and from there on only near by. */
  private find(x:number,z:number) {
    const {road}=this,whole=!Number.isFinite(this.along),step=whole?12:3
    const from=whole?0:this.along-30,to=whole?road.length:this.along+30
    let best=Infinity
    for(let d=Math.max(0,from);d<=Math.min(road.length,to);d+=step) {
      const {position:p}=this.frame=road.at(d,this.frame),far=(p.x-x)**2+(p.z-z)**2
      if(far<best) {best=far;this.along=d}
    }
    return Math.sqrt(best)
  }
  /** much: 0 to 1, for a car at this place that looks this way. */
  update(dt:number,much:number,x:number,z:number) {
    const now=this.seconds.value+=Math.min(dt,.1)
    if(much<=0) {
      this.along=NaN
      this.owed=0
      this.mesh.visible=now<this.last
      return
    }
    if(dt>0&&this.find(x,z)<60)for(this.owed+=dt*steam.most/4.4;this.owed>=1;this.owed--) {
      const d=this.along+(this.lot()-.5)*110,i=this.next*4,stay=3.6+.8*this.lot()
      if(d<0||d>this.road.length)continue
      const {position:p,right}=this.frame=this.road.at(d,this.frame),aside=(this.lot()-.5)*5.2,px=p.x+right.x*aside,pz=p.z+right.z*aside
      this.birth.array.set([px,this.ground(px,pz),pz,now],i)
      this.look.array.set([1.5+1.3*this.lot(),.17*much,stay,this.lot()],i)
      this.next=(this.next+1)%steam.most
      this.birth.needsUpdate=this.look.needsUpdate=true
      this.last=now+4.4
    }
    this.mesh.visible=now<this.last
  }
}
