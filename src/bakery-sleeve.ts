import * as T from 'three'

// A knitted sleeve: what is seen of an arm between the cuff of a mitten and the
// lower edge of the picture. It comes out of the cuff at the wrist, bends there
// towards its owner, grows broader towards the elbow and wrinkles as wool does;
// the elbow and the rest are below the edge.

/** Points round it; the first one comes twice, where the knitting closes. */
export const around=18
/** Stitches round it, and how wide the wool of the bakehouse draws one. */
const wales=30,wale=.0074
/** Rings by their share of the way. Two at one place are an edge between two colours. */
const rings=[0,.02,.04,.065,.09,.12,.15,.18,.22,.22,.28,.28,.36,.36,.42,.42,.47,.52,.57,.62,.67,.72,.77,.82,.87,.91,.955,1] as const
const bands=[[9,10],[13,14]] as const
const rows=rings.length

const {PI,abs,cos,exp,max,min,sin}=Math
const smooth=(a:number,b:number,x:number)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const V=()=>new T.Vector3()
const line=V(),p1=V(),p2=V(),spot=V(),last=V(),along=V(),side=V(),over=V(),way=V(),inner=V(),u=V(),v=V(),n=V()

/** Its paint has to know wool; tones are the wool and the two bands. */
export function sleeveOf(paint:T.Material,name:string,wool:number,band:number) {
  const w=around+1,count=rows*w,tone=new Float32Array(3*count),stuff=new Float32Array(4*count),index:number[]=[],c=new T.Color()
  for(let i=0;i<rows;i++)for(let j=0;j<w;j++) {
    const k=i*w+j
    c.setHex(bands.some(([a,b])=>i===a||i===b)?band:wool);tone.set([c.r,c.g,c.b],3*k)
    stuff.set([8,1,0,.3],4*k)
    if(i<rows-1&&j<around&&rings[i]!==rings[i+1])index.push(k,k+1,k+w,k+1,k+w+1,k+w)
  }
  const g=new T.BufferGeometry(),moving=(size:number)=>new T.BufferAttribute(new Float32Array(size*count),size).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',moving(3));g.setAttribute('normal',moving(3).copyArray(new Float32Array(3*count).fill(.577)));g.setAttribute('place',moving(3))
  g.setAttribute('color',new T.BufferAttribute(tone,3));g.setAttribute('stuff',new T.BufferAttribute(stuff,4));g.setIndex(index)
  const mesh=new T.Mesh(g,paint);mesh.name=name;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true
  return mesh
}
export interface SleeveView {eye:T.Vector3,ahead:T.Vector3,wide:T.Vector3,half:number}
/** Its radius at the elbow in metres, the most it may be as a share of half the picture, and how high whatever it may lie on stands at a place. */
export interface SleeveCut {thick:number,slim:number,floor:(x:number,z:number)=>number}
/** Lays it from the cuff, which looks along out, to the point where it leaves the picture. */
export function laySleeve({geometry:g}:T.Mesh,cuff:T.Vector3,out:T.Vector3,leave:T.Vector3,{eye,ahead,wide,half}:SleeveView,{thick,slim,floor}:SleeveCut) {
  line.subVectors(leave,cuff)
  const far=line.length()
  line.multiplyScalar(1/far)
  // First where the cuff points, then home.
  p1.copy(cuff).addScaledVector(out,min(.10,.34*far));p2.lerpVectors(p1,leave,.52)
  inner.subVectors(line,out);const bent=min(1,inner.length()/.8);inner.normalize()
  const p=g.getAttribute('position') as T.BufferAttribute,nm=g.getAttribute('normal') as T.BufferAttribute,place=g.getAttribute('place') as T.BufferAttribute,w=around+1
  side.copy(wide)
  let s=0
  for(let i=0;i<rows;i++) {
    const t=rings[i],q=1-t
    spot.set(0,0,0).addScaledVector(cuff,q*q*q).addScaledVector(p1,3*q*q*t).addScaledVector(p2,3*q*t*t).addScaledVector(leave,t*t*t)
    along.set(0,0,0).addScaledVector(cuff,-q*q).addScaledVector(p1,q*q-2*q*t).addScaledVector(p2,2*q*t-t*t).addScaledVector(leave,t*t).normalize()
    if(i)s+=spot.distanceTo(last)
    last.copy(spot)
    side.addScaledVector(along,-side.dot(along)).normalize();over.crossVectors(along,side)
    // An arm lies on the table, never in it.
    const broadAt=()=>min(thick,max(.006,slim*half*way.subVectors(spot,eye).dot(ahead)))
    spot.y=max(spot.y,floor(spot.x,spot.z)+1.05*broadAt())
    const broad=broadAt(),plain=.82+.18*smooth(.05,.24,s)
    // Wrinkles on the inner side of the wrist, and loose ones where the elbow is near.
    const wrist=exp(-(((s-.075)/.045)**2))*bent,loose=smooth(.45,.95,t)
    for(let j=0;j<w;j++) {
      const angle=(j%around)/around*PI*2,x=cos(angle),y=sin(angle)
      way.set(0,0,0).addScaledVector(side,x).addScaledVector(over,y)
      const inside=way.dot(inner),crease=abs(sin(PI*s/.032+.55*sin(angle*2+1))),fold=abs(sin(PI*s/.062+.9*sin(angle+.7)+.5*sin(angle*2+2)))
      const r=broad*(plain+.018*sin(s*58+1.7*sin(angle+s*8))+.24*wrist*(crease-.72)*(.25+.75*smooth(-.35,.7,inside))+.17*loose*(fold-.74))
      const k=i*w+j
      p.setXYZ(k,spot.x+way.x*r,spot.y+way.y*r,spot.z+way.z*r);place.setXYZ(k,j/around*wales*wale,s,0)
    }
  }
  // The way out of the wool, from the points round about.
  for(let i=0;i<rows;i++) {
    let up=i>0?i-1:0,down=i<rows-1?i+1:i
    while(up>0&&rings[up]===rings[i])up--
    while(down<rows-1&&rings[down]===rings[i])down++
    for(let j=0;j<w;j++) {
      const k=i*w
      u.fromBufferAttribute(p,k+(j%around+1)%around).sub(v.fromBufferAttribute(p,k+(j+around-1)%around))
      v.fromBufferAttribute(p,down*w+j).sub(n.fromBufferAttribute(p,up*w+j))
      n.crossVectors(u,v).normalize();nm.setXYZ(k+j,n.x,n.y,n.z)
    }
  }
  p.needsUpdate=nm.needsUpdate=place.needsUpdate=true
}
