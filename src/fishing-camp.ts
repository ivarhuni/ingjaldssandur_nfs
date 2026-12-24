import * as T from 'three'
import { Flames } from './flames'
import { GlowLights } from './glow-lights'
import { activeGraphics } from './graphics'
import { stone } from './fishing-line'
import { dressGround, libraryMaterial } from './material-library'
import type { Place } from './fishing-river'

// Where the day ends: a small fire on the bank, a pan on it, and a log for two.
// Everything is in the metres of the place, but the flames, which are in those
// of the valley.

/** How the camp lies: the fire, the way from it to the lens, and the two on the log. */
export interface Camp { readonly fire:T.Vector3, readonly out:T.Vector3, readonly along:T.Vector3, readonly aron:T.Vector3, readonly joi:T.Vector3 }
/** The flattest dry ground near the stone, with the river behind whoever sits there. Measured from midstream: wherever the stone is laid, the fire stays. */
export function campAt(place:Pick<Place,'spot'|'ground'>):Camp {
  const b=place.spot.bank, g=(x:number,z:number)=>place.ground(x,z)
  let best=Infinity, at={x:b*10,z:0,a:0}
  for(let far=8.7;far<=16.1;far+=.6)for(let z=-7;z<=5;z+=.75)for(let i=-3;i<=3;i++) {
    const x=b*far, a=i*.3, ox=b*Math.cos(a), oz=Math.sin(a), h=g(x,z)
    if(h<.32)continue
    let rough=0
    // Round the fire, under the log, and where the lens stands.
    for(let k=0;k<8;k++)rough=Math.max(rough,Math.abs(g(x+.7*Math.cos(k*.785),z+.7*Math.sin(k*.785))-h))
    for(const k of [-.9,0,.9])rough=Math.max(rough,Math.abs(g(x-ox*1.15-oz*k,z-oz*1.15+ox*k)-h))
    const lens=g(x+ox*3.1,z+oz*3.1)-h, cost=rough*3+Math.max(0,lens-.7)*2+.03*far+.05*Math.abs(i)+Math.max(0,h-2.2)
    if(cost<best) {
      best=cost
      at={x,z,a}
    }
  }
  const {x,z,a}=at, out=new T.Vector3(b*Math.cos(a),0,Math.sin(a)), along=new T.Vector3(-out.z,0,out.x), fire=new T.Vector3(x,g(x,z),z)
  const seat=(k:number)=>{const p=fire.clone().addScaledVector(out,-1.12).addScaledVector(along,k);p.y=g(p.x,p.z);return p}
  return {fire,out,along,aron:seat(.42),joi:seat(-.40)}
}

export const logTop=.29
/** Where the bottom of the pan lies over the fire. */
export const panHigh=.33
const tongues=9, warm=new T.Color(0xff8a34)
export class CampFire {
  /** Hang it on the place. */
  readonly root=new T.Group()
  /** And this on the valley. */
  readonly light=new T.Group()
  /** River shingle, bare where they walk about. */
  readonly earth:T.Mesh
  private readonly flames?:Flames
  private readonly glow?:GlowLights
  private readonly plain?:T.InstancedMesh
  private readonly at=new T.Vector3()
  /** Away from the lens, in the valley's own angles. */
  private readonly back:number
  private clock=0
  private first=true
  constructor(place:Pick<Place,'world'|'ground'>,{fire,out,along,aron,joi}:Camp) {
    const {root}=this, rock=new T.MeshStandardMaterial({color:0x5d605c,roughness:.95}), char=new T.MeshStandardMaterial({color:0x2a211b,roughness:1}), iron=new T.MeshStandardMaterial({color:0x1b1d20,metalness:.55,roughness:.5,side:T.DoubleSide}), wood=libraryMaterial('driftwood')
    root.name='The fire on the bank'
    const add=(g:T.BufferGeometry,m:T.Material)=>{const mesh=new T.Mesh(g,m);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);return mesh}
    for(let i=0;i<9;i++) {
      const a=i/9*Math.PI*2+.2*Math.sin(i*5), r=.40+.03*Math.sin(i*3), s=.16+.04*Math.sin(i*7), x=fire.x+r*Math.cos(a), z=fire.z+r*Math.sin(a)
      add(stone(40+i,.8,2).scale(s,s,s).rotateY(i*2.1).translate(x,place.ground(x,z)+s*.22,z),rock)
    }
    for(let i=0;i<7;i++) {
      const a=i/7*Math.PI*2+.4, tilt=1.05
      add(new T.CylinderGeometry(.018,.026,.52,7).rotateZ(tilt).rotateY(a).translate(fire.x-.10*Math.cos(a),fire.y+.12,fire.z+.10*Math.sin(a)),i%2?char:wood)
    }
    // The pan stands on three small cairns, one at each side and one behind: none of them before the fire.
    const face=Math.atan2(out.z,out.x)
    for(let i=0;i<9;i++) {
      const a=face+[1.75,Math.PI,-1.75][i%3], up=Math.floor(i/3), w=.21-.025*up
      add(stone(60+i,.62,2).scale(w,.20,w*.86).rotateY(i*2.3).translate(fire.x+.25*Math.cos(a),fire.y+.055+.105*up,fire.z+.25*Math.sin(a)),rock)
    }
    add(new T.LatheGeometry([[.0001,.0],[.245,0],[.262,.012],[.292,.062],[.300,.064],[.300,.057],[.268,.006],[.250,-.010],[.0001,-.010]].map(([r,y])=>new T.Vector2(r,y)),40).translate(fire.x,fire.y+panHigh,fire.z),iron)
    const grip=add(new T.CapsuleGeometry(.014,.34,5,10).rotateZ(Math.PI/2).translate(.46,.075,0),iron)
    grip.position.set(fire.x,fire.y+panHigh,fire.z)
    grip.rotation.y=-Math.atan2(along.z*.8+out.z*.6,along.x*.8+out.x*.6)
    // The log: a tree the sea once brought and the river left here.
    const from=joi.clone().addScaledVector(along,-.5), to=aron.clone().addScaledVector(along,.5), way=to.clone().sub(from), long=way.length()
    const trunk=new T.CylinderGeometry(.155,.175,long,18,8), p=trunk.attributes.position, uv=trunk.attributes.uv
    for(let i=0;i<p.count;i++) {
      const a=Math.atan2(p.getZ(i),p.getX(i)), k=1+.05*Math.sin(a*3+p.getY(i)*2.1)+.03*Math.sin(a*5-p.getY(i)*3.7)
      p.setX(i,p.getX(i)*k)
      p.setZ(i,p.getZ(i)*k)
      uv.setXY(i,uv.getY(i)*long,uv.getX(i)*1.05)
    }
    const log=add(trunk,wood)
    log.name='Log'
    log.position.copy(from).add(to).multiplyScalar(.5).y+=logTop-.165
    log.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),way.normalize())
    this.earth=shingle(place,fire,out)
    root.add(this.earth)
    this.at.copy(fire)
    place.world(this.at)
    const behind=place.world(fire.clone().sub(out)).sub(this.at)
    this.back=Math.atan2(behind.z,behind.x)
    const high=typeof document!=='undefined'&&activeGraphics().shader==='high'
    if(high) {
      this.flames=new Flames(tongues,'Fire under the pan','flames')
      this.glow=new GlowLights()
      this.light.add(this.flames.mesh,this.flames.hides(.7),this.glow.mesh)
    } else {
      // Where nobody has the time to walk through gas: cones of light that lick.
      this.plain=new T.InstancedMesh(new T.ConeGeometry(1,1,7,3,true).translate(0,.5,0),new T.MeshBasicMaterial({name:'Plain fire',color:0xff7a22,transparent:true,opacity:.55,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}),tongues)
      this.plain.frustumCulled=false
      this.light.add(this.plain)
    }
    this.light.name='Its light'
  }
  update(dt:number,lit:boolean) {
    const {flames,glow,plain,at:{x,y,z}}=this, clock=this.clock+=dt
    flames?.begin()
    glow?.begin()
    if(flames)flames.seconds.value=clock*.13
    if(lit) {
      for(let i=0;i<tongues;i++) {
        // A row of small ones among the wood, from cairn to cairn. Their points end under the pan, so that one sees them lick at it.
        const u=2*i/(tongues-1)-1, w=wave(clock,i), long=(.24-.08*Math.abs(u))*(1+.26*w), wide=.024+.006*(i%3), side=.16*u, near=i%2?.06:-.05, c=Math.cos(this.back), n=Math.sin(this.back)
        from.set(x-n*side-c*near,y+.05,z+c*side-n*near)
        way.set(n*.22*u+.14*wave(clock*.6,i+3),1,-c*.22*u+.14*wave(clock*.5,i+7)).normalize()
        flames?.burn(from,way,long,wide,i%2?0xffa238:0xff8420,.58+.12*w,{lot:i*13,ragged:2.6,white:.10})
        plain?.setMatrixAt(i,m.compose(from,q.setFromUnitVectors(up,way),s.set(wide*1.1,long*.8,wide*1.1)))
      }
      glow?.add(x,y+.35,z,3.2,warm,.62*(1+.08*wave(clock,11)))
    }
    if(plain) {
      plain.visible=lit
      plain.instanceMatrix.needsUpdate=true
    }
    flames?.end(this.first)
    glow?.end(this.first)
    this.first=false
  }
  dispose() {
    this.glow?.begin()
    this.glow?.end()
  }
}
/** A patch of shingle from the log to the lens, thin at its edge. */
function shingle(place:Pick<Place,'ground'>,fire:T.Vector3,out:T.Vector3) {
  const rings=12, round=44, p:number[]=[], n:number[]=[], k:number[]=[], index:number[]=[], cx=fire.x+out.x*.55, cz=fire.z+out.z*.55
  for(let i=0;i<=rings;i++)for(let j=0;j<=round;j++) {
    const a=j/round*Math.PI*2, r=(2.55+.28*Math.sin(a*3+1)+.17*Math.sin(a*7))*i/rings, x=cx+r*Math.cos(a), z=cz+r*Math.sin(a), h=place.ground(x,z)
    p.push(x,h+.035,z)
    const v=new T.Vector3(place.ground(x-.3,z)-place.ground(x+.3,z),.6,place.ground(x,z-.3)-place.ground(x,z+.3)).normalize()
    n.push(v.x,v.y,v.z)
    // Black where it has burned.
    const soot=.30+.70*Math.min(1,Math.hypot(x-fire.x,z-fire.z)/.62)
    k.push(soot,soot,soot,i>=rings-2?(rings-i)*.35:1)
    if(i&&j) {
      const q=i*(round+1)+j, o=q-round-1
      index.push(o-1,q,q-1,o-1,o,q)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  g.setAttribute('color',new T.Float32BufferAttribute(k,4))
  g.setIndex(index)
  const mesh=new T.Mesh(g,dressGround(new T.MeshStandardMaterial({name:'Shingle by the fire',color:0xb9b4a6,vertexColors:true,transparent:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),'shingle'))
  mesh.name='Shingle by the fire'
  mesh.receiveShadow=true
  mesh.renderOrder=-1
  return mesh
}
const wave=(t:number,n:number)=>Math.sin(t*(5.1+.7*n)+n*2.4)*.5+Math.sin(t*(9.7+1.3*n)+n*5.1)*.5
const from=new T.Vector3(), way=new T.Vector3(), up=new T.Vector3(0,1,0), s=new T.Vector3(), q=new T.Quaternion(), m=new T.Matrix4()
