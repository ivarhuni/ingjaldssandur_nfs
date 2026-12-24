import * as T from 'three'
import { bandGlsl, toward, type WayPaint } from './way-ribbon'

// The goal, seen from anywhere in the valley: one still light that stands on it,
// its picture on a round plate at the height of the horizon, and on the ground
// round it a ring in the paint of the line. The ring fills while the job there is
// being done. Nothing else in it ever changes, and there are no figures.

type Ground=(x:number,z:number)=>number
const turns=96,half=.25

const columnVertex=/* glsl */`
  uniform float tall;
  varying vec2 vAt;
  void main() {
    vec4 foot = modelMatrix*vec4(0.,0.,0.,1.);
    vec3 to = cameraPosition - foot.xyz;
    float far = length(to.xz);
    vec3 side = normalize(vec3(to.z,0.,-to.x));
    vAt = position.xy;
    foot.xyz += side*position.x*(.6 + far*.006) + vec3(0.,position.y*(tall + far*.05),0.);
    gl_Position = projectionMatrix*viewMatrix*foot;
  }
`
const columnFragment=/* glsl */`
  uniform float on, power;
  uniform vec3 paint;
  varying vec2 vAt;
  void main() {
    float x = abs(vAt.x), y = vAt.y;
    float cover = on*.45*exp(-x*x*3.5)*(1. - smoothstep(.6,1.,x))*pow(1. - y,1.3);
    if (cover < .004) discard;
    gl_FragColor = vec4(paint*power,cover);
    #include <colorspace_fragment>
  }
`
const plateVertex=/* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 seen = modelViewMatrix*vec4(0.,0.,0.,1.);
    // 7 % of the height of the screen, however far away.
    float s = max(2.6,-seen.z*.14/projectionMatrix[1][1]);
    seen.xy += position.xy*s;
    gl_Position = projectionMatrix*seen;
    // When the lens looks down it stays below the panels along the top edge.
    vec4 top = projectionMatrix*vec4(seen.xy + vec2(0.,(.5 - position.y)*s),seen.z,1.);
    gl_Position.y -= max(0.,top.y - .12*top.w);
  }
`
const plateFragment=/* glsl */`
  uniform sampler2D face;
  uniform float on, bright;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(face,vUv);
    if (c.a*on < .01) discard;
    gl_FragColor = vec4(c.rgb/max(c.a,.001)*bright,c.a*on);
    #include <colorspace_fragment>
  }
`
const ringVertex=/* glsl */`
  attribute vec2 way; // round the ring 0 to 1, across the band -1 to 1
  varying vec2 vWay;
  void main() {
    vWay = way;
    vec4 seen = modelViewMatrix*vec4(position,1.);
    gl_Position = projectionMatrix*seen;
    float far = max(-seen.z,.1);
    // Out of the grass, but by the car never so far that it lies over its bumper.
    vec4 close = projectionMatrix*vec4(seen.xyz*((far - min(mix(.4,1.6,smoothstep(10.,18.,far)),far*.1))/far),1.);
    gl_Position.z = close.z/close.w*gl_Position.w;
  }
`
const ringFragment=/* glsl */`
  uniform float on, filled;
  varying vec2 vWay;
  ${bandGlsl}
  void main() {
    float done = step(vWay.x,filled)*step(.001,filled);
    vec4 c = band(mix(paint,vec3(1.,.879,.479),done),vWay.y,on);
    if (c.a < .004) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }
`

const over={transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false} as const

/** The picture of a goal, in white on a round plate of ink with a white rim. */
class Plate {
  private readonly paper=document.createElement('canvas')
  private readonly image=new Image()
  readonly face:T.CanvasTexture
  constructor() {
    this.paper.width=this.paper.height=256
    this.face=new T.CanvasTexture(this.paper)
    this.face.colorSpace=T.SRGBColorSpace
    this.face.premultiplyAlpha=true
    this.image.onload=()=>this.paint()
  }
  /** An SVG as this game draws them, made to stand alone so a canvas can take it. */
  show(svg:string) {
    this.image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
      svg.trim().replace(/^<svg/,()=>'<svg xmlns="http://www.w3.org/2000/svg" width="152" height="152" color="#ffffff"'))
  }
  private paint() {
    const g=this.paper.getContext('2d')
    if(!g)return
    g.clearRect(0,0,256,256)
    g.beginPath()
    g.arc(128,128,121,0,2*Math.PI)
    g.fillStyle='#0b1830d9'
    g.fill()
    g.lineWidth=10
    g.strokeStyle='#fff'
    g.stroke()
    g.filter='grayscale(1) brightness(1.8)'
    g.drawImage(this.image,52,52,152,152)
    g.filter='none'
    this.face.needsUpdate=true
  }
}

export interface BeaconWish {
  /** There is a goal, and it may be seen. */
  on:boolean
  /** The vehicle stands in the ring. */
  there:boolean
  /** Metres from the vehicle to the goal. */
  far:number
  /** How much of the job is done, where the goal has one. */
  filled?:number
  ring:boolean
  column:boolean
}

export class WayBeacon {
  readonly root=new T.Group()
  private readonly column:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly ring:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly plate:T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  private readonly place:T.BufferAttribute
  private drawn?:Plate
  private picture?:string
  private light=0
  private round=0
  private at?:{x:number,y?:number,z:number,radius:number,picture?:string}
  private next?:WayBeacon['at']
  private foot=0

  /** air: the ring stands upright, and the light is tall. */
  constructor(private readonly ground:Ground,paint:WayPaint,private readonly air=false) {
    this.root.name='The way · goal'
    const plane=new T.BufferGeometry()
    plane.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 1,0,0, -1,1,0, 1,1,0],3))
    plane.setIndex([0,1,2,1,3,2])
    this.column=new T.Mesh(plane,new T.ShaderMaterial({name:'Light over the goal',vertexShader:columnVertex,fragmentShader:columnFragment,...over,
      uniforms:{...paint,tall:{value:air?120:40},on:{value:0}}}))
    this.plate=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({name:'Picture of the goal',vertexShader:plateVertex,fragmentShader:plateFragment,...over,
      uniforms:{face:{value:null},on:{value:0},bright:{value:Math.min(.9,paint.power.value+.2)}}}))
    const count=(turns+1)*2,way=new Float32Array(count*2),index:number[]=[]
    for(let i=0;i<=turns;i++) {
      way.set([i/turns,-1,i/turns,1],4*i)
      if(i)index.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i)
    }
    const round=new T.BufferGeometry()
    round.setAttribute('position',this.place=new T.BufferAttribute(new Float32Array(count*3),3))
    round.setAttribute('way',new T.BufferAttribute(way,2))
    round.setIndex(index)
    this.ring=new T.Mesh(round,new T.ShaderMaterial({name:'Ring of the goal',vertexShader:ringVertex,fragmentShader:ringFragment,...over,
      uniforms:{...paint,on:{value:0},filled:{value:0}}}))
    for(const [mesh,order] of [[this.ring,9001.1],[this.column,9001.2],[this.plate,9001.3]] as const) {
      mesh.frustumCulled=false
      mesh.renderOrder=order
      mesh.visible=false
      this.root.add(mesh)
    }
  }

  /** Where the goal is, and its picture. y only for one that is not on the ground.
      A new goal waits until the light of the last one has gone out. */
  show(x:number,z:number,radius:number,y?:number,picture?:string) {
    const {at}=this
    if(at&&x===at.x&&z===at.z&&radius===at.radius&&y===at.y&&picture===at.picture) {this.next=undefined;return}
    this.next={x,y,z,radius,picture}
    if(at&&Math.hypot(x-at.x,z-at.z)<9&&picture===at.picture)this.settle()
  }
  private settle() {
    const {x,y,z,radius,picture}=this.at=this.next!,at=this.place.array as Float32Array,{air,ground}=this
    this.next=undefined
    this.foot=ground(x,z)
    for(let i=0;i<=turns;i++) {
      const a=i/turns*2*Math.PI,sin=Math.sin(a),cos=Math.cos(a)
      for(let q=0;q<2;q++) {
        const r=radius+(q?half:-half),o=6*i+3*q
        at[o]=sin*r
        at[o+1]=air?cos*r:(y??ground(x+sin*r,z-cos*r))+.08-this.foot
        at[o+2]=air?0:-cos*r
      }
    }
    this.place.needsUpdate=true
    this.ring.position.set(x,air?y??this.foot:this.foot,z)
    this.column.position.set(x,this.foot,z)
    if(picture&&picture!==this.picture) {
      this.drawn??=new Plate()
      this.drawn.show(picture)
      this.plate.material.uniforms.face.value=this.drawn.face
    }
    this.picture=picture
  }

  /** Dark at once. */
  hide() {
    this.light=this.round=0
    this.root.visible=false
  }
  update(dt:number,{on,there,far,filled,ring,column}:BeaconWish,eye:T.Vector3) {
    const out=!!this.next,{smoothstep}=T.MathUtils
    const fade=(value:number,lit:boolean)=>toward(value,lit?1:0,dt/(lit||out||!there?.4:.6))
    this.light=fade(this.light,on&&!out&&!there)
    this.round=fade(this.round,on&&!out&&(!there||filled!==undefined))
    if(this.next&&!this.light&&!this.round)this.settle()
    const {at,ring:r,column:c,plate:p}=this
    this.root.visible=!!at&&(this.light>0||this.round>0)
    if(!at||!this.root.visible)return
    const away=Math.hypot(eye.x-at.x,eye.z-at.z)
    r.visible=ring&&at.radius>0&&this.round>0&&away<240
    r.material.uniforms.on.value=this.round*(1-smoothstep(away,170,240))
    r.material.uniforms.filled.value=filled??0
    if(this.air)r.rotation.y=Math.atan2(eye.x-at.x,eye.z-at.z)
    // Close to, the light gives way to the place itself.
    c.visible=column&&this.light>0
    c.material.uniforms.on.value=this.light*(1/3+2/3*smoothstep(far,24,40))
    const near=smoothstep(far,28,40)
    p.visible=column&&!!at.picture&&this.light*near>0
    p.material.uniforms.on.value=this.light*near
    p.position.set(at.x,T.MathUtils.clamp(eye.y+away*.02,(at.y??this.foot)+5,Math.max(at.y??0,this.foot)+34+away*.04),at.z)
  }
  dispose() {this.drawn?.face.dispose();this.root.removeFromParent()}
}
