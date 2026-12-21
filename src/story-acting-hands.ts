import * as T from 'three'
import type { Curl } from './story-acting'

// A hand with a thumb and four fingers of its own, so it can point, pinch, lie
// flat, close round a wheel and lift two fingers off it. One mesh: the palm
// stands still and the fingers are drawn again when their curl changes, which
// costs no draw call and no new shader. Centimetres at afi's size, the wrist at
// the origin, fingers along -y and the palm towards +z. s is 1 for a left hand,
// whose thumb is on +x, and -1 for a right one.
const radial=9
type Finger={x:number,y:number,long:number,r:number,fan:number}
const fingers:readonly Finger[]=[
  {x:2.72,y:-7,long:6.5,r:1.07,fan:.07},{x:.92,y:-7.5,long:7.2,r:1.1,fan:.015},
  {x:-.9,y:-7.3,long:6.7,r:1.06,fan:-.035},{x:-2.6,y:-6.6,long:5.3,r:.93,fan:-.1},
]
// Rings along a finger: how far along it, and how thick it is there.
const rings:readonly (readonly [at:number,r:number])[]=[
  [-.16,.82],[0,1],[.2,.98],[.36,.97],[.45,1.03],[.54,.97],[.68,.94],[.76,.97],[.84,.93],[.93,.82],[.98,.52],[1,.02],
]
// The palm from the wrist to the knuckles: height, half width, half depth, middle in x and z.
const palm:readonly (readonly [y:number,w:number,d:number,x:number,z:number])[]=[
  [2.4,.02,.02,0,0],[2,2.1,1.75,0,0],[.4,2.45,1.8,0,0],[-1.2,2.75,1.75,.1,.05],[-3.2,3.6,1.75,.25,.1],[-5.2,3.95,1.65,.1,.1],[-6.8,3.85,1.4,0,.05],[-7.7,3.5,1.05,0,0],[-8.1,2.4,.5,0,0],[-8.15,.02,.02,0,0],
]
const palmRadial=16
const smooth=T.MathUtils.smoothstep
/** Where things are held, at afi's size, for the left hand. */
export const grips={
  wrist:[0,0,0],heel:[0,-1.8,1.75],palm:[.2,-4.6,1.8],knuckles:[0,-7.3,1.45],fist:[0,-6.9,3.1],pinch:[2.3,-9.9,3.5],chalk:[1.9,-11.6,7.1],tip:[2.72,-13.4,.35],
} as const

export function actingHand(material:T.Material,tint:number,s:number) {
  const count=palm.length*palmRadial+(fingers.length+1)*rings.length*radial
  const position=new T.BufferAttribute(new Float32Array(count*3),3), normal=new T.BufferAttribute(new Float32Array(count*3),3)
  const colour=new T.BufferAttribute(new Float32Array(count*3),3), index:number[]=[]
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const base=new T.Color(tint), shade=new T.Color(tint).lerp(new T.Color(0xc87a5c),.42), nail=new T.Color(tint).lerp(new T.Color(0xffe3d6),.62), c=new T.Color()
  const tube=(start:number,rows:number,around:number)=>{
    for(let j=0;j+1<rows;j++)for(let i=0;i<around;i++) {
      const a=start+j*around+i, b=start+j*around+(i+1)%around, q=[a,b,a+around,b,b+around,a+around]
      index.push(...s>0?q:q.reverse())
    }
  }
  let at=0
  for(const [y,w,d,x,z] of palm)for(let i=0;i<palmRadial;i++,at++) {
    const a=2*Math.PI*i/palmRadial, cos=Math.cos(a), sin=Math.sin(a), k=(Math.abs(cos)**2.6+Math.abs(sin)**2.6)**(-1/2.6)
    position.setXYZ(at,s*(x+w*k*cos),y,z+d*k*sin)
    const end=y>2.2?1:y<-8.12?-1:0
    const n=new T.Vector3(s*cos/Math.max(.4,w),end,sin/Math.max(.4,d)).normalize()
    normal.setXYZ(at,n.x,n.y,n.z)
    // The hollow of the palm and the creases between the knuckles.
    c.copy(base).lerp(shade,.5*Math.max(0,sin)*smooth(-y,2,5)*(1-smooth(-y,6.5,8))+.35*smooth(-y,6.4,8)*Math.abs(Math.sin(x+w*k*cos*1.72)))
    colour.setXYZ(at,c.r,c.g,c.b)
  }
  tube(0,palm.length,palmRadial)
  const starts=[0,1,2,3,4].map(i=>palm.length*palmRadial+i*rings.length*radial)
  for(const start of starts) {
    tube(start,rings.length,radial)
    for(const [j,[along]] of rings.entries())for(let i=0;i<radial;i++) {
      // Folds over the joints, and a nail on the back of the tip.
      const back=-Math.sin(2*Math.PI*i/radial), joint=Math.exp(-(((along-.45)/.05)**2))+Math.exp(-(((along-.76)/.04)**2))
      c.copy(base).lerp(shade,.3*joint+.3*smooth(-along,-.14,.1))
      if(back>.55 && along>.83 && along<.99)c.copy(nail)
      colour.setXYZ(start+j*radial+i,c.r,c.g,c.b)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('color',colour)
  // Skin, for the actors' shader (src/story-figure.ts).
  geometry.setAttribute('surf',new T.BufferAttribute(new Float32Array(count).fill(1),1))
  geometry.setIndex(index)
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Acting hand'

  const p=new T.Vector3(), q=new T.Vector3(), way=new T.Vector3(), up=new T.Vector3(), out=new T.Vector3(), hinge=new T.Vector3()
  /** A finger as a string of rings. bend(along) is how far it has turned there. */
  function draw(start:number,from:T.Vector3,straight:T.Vector3,palmward:T.Vector3,long:number,r:number,bend:(along:number)=>number) {
    hinge.crossVectors(straight,palmward).normalize()
    p.copy(from).addScaledVector(straight,rings[0][0]*long)
    for(const [j,[along,thick]] of rings.entries()) {
      if(j) {
        const before=rings[j-1][0], steps=3
        for(let k=0;k<steps;k++) {
          const a=bend(before+(along-before)*(k+.5)/steps)
          p.addScaledVector(straight,Math.cos(a)*long*(along-before)/steps).addScaledVector(palmward,Math.sin(a)*long*(along-before)/steps)
        }
      }
      const a=bend(along)
      way.copy(straight).multiplyScalar(Math.cos(a)).addScaledVector(palmward,Math.sin(a))
      up.copy(palmward).multiplyScalar(Math.cos(a)).addScaledVector(straight,-Math.sin(a))
      const tip=smooth(along,.88,1)
      for(let i=0;i<radial;i++) {
        const b=2*Math.PI*i/radial, side=Math.cos(b), front=Math.sin(b)
        out.copy(hinge).multiplyScalar(-side).addScaledVector(up,front*.92)
        q.copy(p).addScaledVector(out,r*thick)
        const at=start+j*radial+i
        position.setXYZ(at,s*q.x,q.y,q.z)
        out.multiplyScalar(Math.sqrt(1-tip*tip)).addScaledVector(way,tip).normalize()
        normal.setXYZ(at,s*out.x,out.y,out.z)
      }
    }
  }
  const from=new T.Vector3(), straight=new T.Vector3(), palmward=new T.Vector3()
  let drawn:Curl|undefined
  function curl(pose:Curl) {
    const next=pose.map(v=>Math.round(v*500)/500) as unknown as Curl
    if(drawn?.every((v,i)=>v===next[i]))return
    drawn=next
    for(const [i,{x,y,long,r,fan}] of fingers.entries()) {
      const bent=next[i+1], spread=fan*(1-.8*Math.max(0,bent))
      from.set(x,y,.1)
      straight.set(Math.sin(spread),-Math.cos(spread),0)
      palmward.set(0,0,1)
      const knuckle=1.5*bent, middle=1.78*bent, last=.95*bent
      draw(starts[i],from,straight,palmward,long,r,a=>knuckle*smooth(a,-.06,.1)+middle*smooth(a,.36,.54)+last*smooth(a,.69,.83))
    }
    // The thumb lies beside the hand and closes across the folded fingers.
    const shut=next[0]
    from.set(2.7-.5*shut,-2.4-.5*shut,.7+.5*shut)
    straight.set(.72-.62*shut,-.68-.16*shut,.2+.5*shut).normalize()
    palmward.set(-.75+.1*shut,-.25+.1*shut,.62-.2*shut)
    palmward.addScaledVector(straight,-palmward.dot(straight)).normalize()
    draw(starts[4],from,straight,palmward,6.3,1.24,a=>.75*shut*smooth(a,.3,.58)+.62*shut*smooth(a,.66,.86))
    position.needsUpdate=normal.needsUpdate=true
  }
  curl([.35,.3,.38,.45,.5])
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius+=4
  return {mesh,curl}
}
