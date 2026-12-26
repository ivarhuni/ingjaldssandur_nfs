import * as T from 'three'
import { fastNormals } from '../fast-normals'
import { Make, type Shelf } from '../missions/kassabill/kit'
import { woolPaint, wide, type Pattern } from './cloth'

// What they come down under: two umbrellas that turn inside out just when they
// are needed, one enormous woolly hat, or nothing at all.

export type CarryId='umbrellas'|'hat'|'nothing'
const {smoothstep,lerp}=T.MathUtils

/** Metres from their fists to the top of it: the lens leaves room for that much. */
export const over:Readonly<Record<CarryId,number>>={umbrellas:1.15,hat:2.9,nothing:0}

export class Carry {
  readonly root=new T.Group()
  private readonly brollies:{root:T.Group,cloth:T.Group}[]=[]
  private readonly hat?:T.Group
  private readonly ropes?:T.LineSegments<T.BufferGeometry,T.LineBasicMaterial>
  private readonly own:{dispose():void}[]=[]
  constructor(readonly id:CarryId,shelf:Shelf,pattern:Pattern) {
    this.root.name='What carries them'
    if(id==='umbrellas')for(const k of [0,1]) {
      const m=new Make(shelf), root=new T.Group(), cloth=new T.Group(), n=8, size=k?1.02:.80, paint=k?0x23406e:0xd8322c, high=.92
      root.name='Umbrella '+k
      for(let i=0;i<n;i++) {
        m.sheet('cloth',5,9,(u,v)=>{const a=(i+u)/n*Math.PI*2, r=v*size, belly=1-.060*Math.sin(u*Math.PI)*v;return [Math.sin(a)*r*belly,-.44*size*v**2.1+.035*Math.sin(u*Math.PI)*v,Math.cos(a)*r*belly]},i%2?paint:0xfff3d9)
        const a=i/n*Math.PI*2, rib=(v:number)=>[Math.sin(a)*v*size,-.44*size*v**2.1-.012,Math.cos(a)*v*size] as const
        m.pipe('metal',.006,[rib(.02),rib(.35),rib(.7),rib(1)],0xc9d2d8,12);m.ball('metal',[.018,.018,.018],rib(1),0xd8b45a)
      }
      m.done('Umbrella cloth',cloth)
      cloth.position.y=high
      m.bar('metal',.013,[0,-.02,0],[0,high+.14,0],0xc9d2d8);m.ball('metal',[.022,.030,.022],[0,high+.15,0],0xd8b45a)
      m.pipe('planks',.021,[[0,.10,0],[0,-.10,0],[.015,-.17,0],[.06,-.20,0],[.105,-.17,0],[.11,-.12,0]],0x8a4f2c,22)
      m.done('Umbrella stick',root)
      root.add(cloth)
      this.root.add(root)
      this.brollies.push({root,cloth})
    } else if(id==='hat') {
      const hat=this.hat=new T.Group(), round=72, up=26, R=1.75, g=new T.BufferGeometry(), at:number[]=[], place:number[]=[], index:number[]=[]
      for(let j=0;j<=up;j++)for(let i=0;i<=round;i++) {
        const v=j/up, a=i/round*Math.PI*2, b=v*Math.PI/2, rib=1+.012*Math.sin(a*26)*(1-v), r=R*Math.cos(b)**.80*rib+.02
        at.push(Math.sin(a)*r,1.55*Math.sin(b)**1.05,Math.cos(a)*r)
        // Three of the blanket's sides go round it, so its emblems do too, and the yoke ends at the bobble.
        place.push(i/round*wide*3%wide||0,v*wide*.5,0)
        if(j<up&&i<round) {const k=j*(round+1)+i;index.push(k,k+1,k+round+1,k+1,k+round+2,k+round+1)}
      }
      // A stretch of pattern must not run back to its beginning inside one face.
      for(let j=0;j<=up;j++)for(let i=0;i<=round;i++)place[3*(j*(round+1)+i)]=i/round*wide*3
      g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('place',new T.Float32BufferAttribute(place,3));g.setIndex(index);fastNormals(g)
      const paint=woolPaint(pattern)
      paint.side=T.DoubleSide
      const wool=new T.Mesh(g,paint)
      wool.name='Woolly hat, enormous'
      wool.castShadow=true
      const m=new Make(shelf), c=pattern.yarns[1]
      for(let i=0;i<150;i++) {const y=1-2*(i+.5)/150, a=i*2.39996, r=Math.sqrt(1-y*y);m.ball('cloth',[.10,.10,.10],[Math.cos(a)*r*.30,1.86+y*.30,Math.sin(a)*r*.30],i%3?c:pattern.yarns[0])}
      m.ball('cloth',[.30,.30,.30],[0,1.86,0],c)
      m.ring('cloth',R*1.005,.055,[0,.02,0],c,[Math.PI/2,0,0],64)
      hat.add(wool)
      m.done('Bobble',hat)
      this.own.push(g,paint)
      const ropes=new T.BufferGeometry()
      ropes.setAttribute('position',new T.BufferAttribute(new Float32Array(8*2*3),3).setUsage(T.DynamicDrawUsage))
      const line=new T.LineBasicMaterial({color:0xf3ead8})
      this.ropes=new T.LineSegments(ropes,line)
      this.ropes.frustumCulled=false
      this.own.push(ropes,line)
      this.root.add(hat,this.ropes)
    }
  }
  /** hands: where their fists are. open: how far it has opened. burst: it turns inside out. t: seconds. */
  frame(hands:readonly [T.Vector3,T.Vector3],open:number,burst:number,t:number) {
    this.root.visible=open>.01&&this.id!=='nothing'
    if(!this.root.visible)return
    this.brollies.forEach(({root,cloth},k)=>{
      const flip=smoothstep(burst,.0+.12*k,.45+.12*k), shake=flip*(1-smoothstep(burst,.6,1))
      root.position.copy(hands[k])
      root.rotation.set(.10*Math.sin(t*2.1+k*2)+shake*.3*Math.sin(t*38),k*1.3+t*.2,(k?-1:1)*(.12+.07*Math.sin(t*1.6+k)))
      const wide=lerp(.12,1,smoothstep(open,k*.12,.7+k*.12))
      cloth.scale.set(wide*(1-.12*flip),(1-2*flip)*lerp(2.0,1,wide)||.02,wide*(1-.12*flip))
    })
    if(this.hat&&this.ropes) {
      const grown=smoothstep(open,0,.9), at=this.ropes.geometry.attributes.position as T.BufferAttribute, middle=p.addVectors(hands[0],hands[1]).multiplyScalar(.5)
      this.hat.position.set(middle.x,middle.y+.95+.35*grown+.05*Math.sin(t*2.6),middle.z)
      this.hat.rotation.set(.05*Math.sin(t*1.9),.5*Math.sin(t*.5),.06*Math.sin(t*1.5+1))
      this.hat.scale.set(.82*lerp(.18,1,grown)*(1+.03*Math.sin(t*5)),lerp(.8,.82,grown)*(1-.03*Math.sin(t*5)),.82*lerp(.18,1,grown)*(1+.03*Math.sin(t*5)))
      this.hat.updateMatrix()
      for(let i=0;i<8;i++) {
        const a=(i+.5)/8*Math.PI*2, h=hands[Math.sin(a)*(hands[0].x-hands[1].x)>0?0:1]
        q.set(Math.sin(a)*1.72,.02,Math.cos(a)*1.72).applyMatrix4(this.hat.matrix)
        at.setXYZ(2*i,h.x,h.y,h.z);at.setXYZ(2*i+1,q.x,q.y,q.z)
      }
      at.needsUpdate=true
    }
  }
  dispose() {for(const x of this.own)x.dispose();this.root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})}
}
const p=new T.Vector3(), q=new T.Vector3()
