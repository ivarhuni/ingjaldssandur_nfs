import * as T from 'three'
import type { Frame } from './farm-kit'

export const gold=0xffbd39, cream=0xffe49c, berry=0xff1741, ice=0x5fefff, leaf=0x29ff94
export const night=0x112336
export type Point=[number,number,number]
export type Palette=readonly number[]

// One draw per circuit. Bulbs keep a small luminous core at distance. Their
// individual halos are depth tested against the roofs, car and mountains.
export class Lights {
  private readonly centers:number[]=[]
  private readonly colors:number[]=[]
  private readonly lamps:number[]=[]
  readonly time=new T.Uniform(0)
  readonly power=new T.Uniform(1)

  bulb(point:T.Vector3,hex:number,size=.43,delay=0) {
    const {x,y,z}=point
    this.centers.push(x,y,z)
    const color=new T.Color(hex)
    this.colors.push(color.r,color.g,color.b)
    this.lamps.push(size,delay,this.lamps.length*2.39)
  }

  // Hang the wire from both ends. Sequence each scallop in installation
  // order so that the first switch-on travels around the house.
  strand(p:Frame,a:Point,b:Point,palette:Palette,sag=0,spacing=.36,size=.48,start=0,span=0) {
    const length=p.point(...a).distanceTo(p.point(...b))
    const n=Math.ceil(length/spacing)
    const at=(t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-sag*4*t*(1-t),a[2]+(b[2]-a[2])*t]
    const segments=sag?8:1
    for(let i=0;i<segments;i++)p.beam(night,at(i/segments),at((i+1)/segments),.026)
    for(let i=0;i<n;i++) {
      const t=(i+.5)/n
      this.bulb(p.point(...at(t)),palette[i%palette.length],size,start+t*span)
    }
  }

  mesh() {
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,1,2,2,3,0])
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    geometry.setAttribute('center',new T.InstancedBufferAttribute(new Float32Array(this.centers),3))
    geometry.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(this.colors),3))
    geometry.setAttribute('lamp',new T.InstancedBufferAttribute(new Float32Array(this.lamps),3))
    geometry.instanceCount=this.lamps.length/3
    const material=new T.ShaderMaterial({
      uniforms:{clock:this.time,power:this.power},
      vertexShader:`
        attribute vec3 center,tint,lamp;
        uniform float clock,power;
        varying vec3 hue;
        varying vec2 corner;
        varying float level;
        void main(){
          vec4 p=modelViewMatrix*vec4(center,1.);
          float depth=max(0.,-p.z);
          float wave=sin(clock*1.9+lamp.z);
          float warm=smoothstep(lamp.y,lamp.y+.18,power);
          // One that is about to brush the lens goes dark instead of filling the picture.
          float brush=smoothstep(.8,5.5,depth);
          level=(1.-smoothstep(125.,300.,depth))*warm*(.91+.09*wave)*brush;
          float radius=lamp.x*(.93+.07*wave)+min(.46,depth*.004);
          p.xy+=position.xy*radius;
          p.z+=min(.074,lamp.x*.105);
          gl_Position=projectionMatrix*p;
          hue=tint;
          corner=position.xy;
        }`,
      fragmentShader:`
        varying vec3 hue;
        varying vec2 corner;
        varying float level;
        void main(){
          float r=length(corner);
          float core=1.-smoothstep(.095,.165,r);
          float ray=max(0.,1.-min(abs(corner.x),abs(corner.y))*24.);
          float halo=pow(max(0.,1.-r),3.);
          float alpha=(core*.81+halo*(.39+ray*.42))*level;
          gl_FragColor=vec4(mix(hue,vec3(1.),.21*core*core),alpha);
          #include <colorspace_fragment>
        }`,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
    })
    const mesh=new T.Mesh(geometry,material)
    mesh.name='Jólaljós · bulbs'
    mesh.frustumCulled=false
    mesh.renderOrder=3
    return mesh
  }
}

// Fold each point of the star into two differently lit facets, then
// repeat behind the raised centre so it reads from the return journey.
export function starShape() {
  const vertices:number[]=[],rgb:number[]=[]
  const pt=(i:number,scale:number):Point=>{
    const a=i*Math.PI/5,r=(i%2?.465:1)*scale
    return [Math.sin(a)*r,Math.cos(a)*r,0]
  }
  function face(a:Point,b:Point,c:Point,k:number) {
    vertices.push(...a,...b,...c)
    rgb.push(k,k,k,k,k,k,k,k,k)
  }
  for(let i=0;i<10;i++) {
    const a=pt(i,1),b=pt(i+1,1),inner=pt(i,.86),next=pt(i+1,.86)
    face(a,b,inner,.29)
    face(inner,b,next,.29)
    for(const s of [-1,1])face(inner,next,[0,0,s*.32],(s>0)===(i%2===0)?.78:1.77)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  return geometry
}

export function star(hex:number) {
  const object=new T.Mesh(starShape(),new T.MeshBasicMaterial({
    color:hex,vertexColors:true,side:T.DoubleSide,toneMapped:false,
  }))
  object.name='Jólaljós · star'
  return object
}
