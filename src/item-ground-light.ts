import * as T from 'three'

// Light thrown on the road. A warning is not a sign that hangs in the air: it
// lies on the gravel, breaks on the stones, and closes round the car it means.
// One pool draws every ring of its kind in one call.

const vertex=/* glsl */`
  attribute vec2 dial;
  varying vec2 p, way;
  varying vec3 tint, stones;
  void main(){
    p=position.xz;
    way=dial;
    tint=instanceColor;
    vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
    stones=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`
const fragment=/* glsl */`
  varying vec2 p, way;
  varying vec3 tint, stones;
  float lot(vec2 c){return fract(sin(dot(c,vec2(127.1,311.7)))*43758.5453);}
  float grain(vec2 c){
    vec2 i=floor(c), f=fract(c);
    f=f*f*(3.-2.*f);
    return mix(mix(lot(i),lot(i+vec2(1.,0.)),f.x),mix(lot(i+vec2(0.,1.)),lot(i+vec2(1.,1.)),f.x),f.y);
  }
  void main(){
    float r=length(p), soft=fwidth(r)+.006, turn=atan(p.x,-p.y)/6.2831853;
    // Three arcs that run round, and three teeth between them that point at the car.
    float arc=abs(fract(turn*3.+way.x)-.5)*2.;
    float line=1.-smoothstep(.030,.030+soft,abs(r-.90));
    line*=smoothstep(.16,.16+soft*2.,arc);
    float tooth=(1.-smoothstep(0.,soft*2.,arc*r*.55-max(0.,(r-.66)*.42)))*step(.66,r)*(1.-smoothstep(.86,.86+soft,r));
    float spill=exp(-abs(r-.90)*9.)*.20*(1.-smoothstep(.96,1.,r));
    // A save: one whole ring that runs out from the car, light spilling back towards it.
    if(way.x<0.){
      line=1.-smoothstep(.035,.035+soft,abs(r-.90));
      tooth=0.;
      spill=.42*smoothstep(.25,.90,r)*(1.-smoothstep(.90,.96,r));
    }
    float light=max(max(line,tooth),spill);
    // The stones catch it unevenly.
    light*=.62+.62*grain(stones.xz*31.)*(.55+.9*grain(stones.xz*9.7));
    gl_FragColor=vec4(tint*(1.+line*.5),clamp(light*way.y,0.,1.));
    if(gl_FragColor.a<.004)discard;
    #include <colorspace_fragment>
  }`

export class GroundLight {
  readonly mesh:T.InstancedMesh<T.PlaneGeometry,T.ShaderMaterial>
  private readonly dial:T.InstancedBufferAttribute
  private readonly tint=new T.Color()
  constructor(name:string, readonly capacity:number) {
    const flat=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2)
    this.dial=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2)
    this.dial.setUsage(T.DynamicDrawUsage)
    flat.setAttribute('dial',this.dial)
    this.mesh=new T.InstancedMesh(flat,new T.ShaderMaterial({name,vertexShader:vertex,fragmentShader:fragment,
      transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),capacity)
    this.mesh.name=name
    this.mesh.frustumCulled=false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.setColorAt(0,this.tint)
    this.mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    this.reset()
  }
  reset() {
    this.mesh.count=0
    this.mesh.visible=false
  }
  /** One ring: its place, half as wide and long as it is scaled, how far it has turned (below zero: a whole
   * ring without teeth) and how strong it is. */
  add(at:T.Matrix4, color:number, turned:number, strength:number, power=1) {
    const {mesh,dial}=this, i=mesh.count
    if(i>=this.capacity || !(strength>0))return
    mesh.setMatrixAt(i,at)
    mesh.setColorAt(i,this.tint.setHex(color).multiplyScalar(power))
    dial.setXY(i,turned<0 ? -1 : turned%1,strength)
    mesh.count=i+1
    mesh.visible=true
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=dial.needsUpdate=true
  }
}

/** A blow that was held off runs out over the gravel as one ring: half its width in metres and its strength, at this age. */
export function saved(age:number, last=.55) {
  const u=Math.min(1,Math.max(0,age/last))
  return {wide:1.5+2.9*Math.sqrt(u), strength:(1-u)**1.4}
}

/** How a homing rocket's ring stands round the car it follows: wide while the rocket is far, shut as it arrives. */
export function closing(gap:number) {
  const far=Math.min(1,Math.max(0,gap/95))
  return {wide:1+1.35*Math.pow(far,.8), pace:3.4-2.7*far}
}
