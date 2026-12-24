import * as T from 'three'
import { Make } from './bakery-make'
import { carve, egg, melt, rod } from './bakery-skin'
import type { RoomLight } from './bakery-light'
import { fist, hold, type Fist, type Hold } from './bakery-dough'

// Two mittens, knitted: Aron Máni's blue one and grandfather's red one. A hand
// is a spring that runs after the place it is sent to, so it overshoots, sags
// under what it carries and shakes when it strikes.

const bendPars=/* glsl */`
  attribute float thumb;
  uniform float curl,pinch,squash;
`
// Along the fingers (-z) the hand rolls up like a leaf, and the thumb folds in under the palm.
const bend=/* glsl */`
  vec3 bent=position; {
    float s=max(0.,-bent.z-.004),k=max(curl,.001)*1.95/.135,a=min(s,.150)*k,c=cos(a),q=sin(a);
    float past=max(0.,s-.150);
    vec3 fold=vec3(bent.x,-(1.-c)/k+bent.y*c-past*q,-.004-q/k-bent.y*q-past*c);
    vec3 turned=vec3(objectNormal.x,objectNormal.y*c-objectNormal.z*0.,-objectNormal.y*q+objectNormal.z);
    turned=vec3(objectNormal.x,objectNormal.y*c+objectNormal.z*q,-objectNormal.y*q+objectNormal.z*c);
    float w=step(.0001,s)*(1.-thumb);
    bent=mix(bent,fold,w); objectNormal=normalize(mix(objectNormal,turned,w));
    float t=pinch*1.05*thumb,tc=cos(t),ts=sin(t);
    vec3 root=vec3(sign(position.x)*.036,-.006,0.);
    vec3 r=bent-root; float g=sign(position.x);
    vec3 r2=vec3(r.x*tc+g*r.y*ts,r.y*tc-g*r.x*ts,r.z);
    bent=mix(bent,root+r2,thumb);
    vec3 n2=vec3(objectNormal.x*tc+g*objectNormal.y*ts,objectNormal.y*tc-g*objectNormal.x*ts,objectNormal.z);
    objectNormal=normalize(mix(objectNormal,n2,thumb));
    bent.y*=1.-squash*.35; bent.xz*=1.+squash*.14;
  }
`

function mittenShape(side:1|-1) {
  // Lies on the table: fingers along -z, palm down, the thumb towards the other hand.
  const shape=(x:number,y:number,z:number)=>{
    const hand=melt(egg(x,y,z,0,.004,-.004,.060,.036,.068),egg(x,y,z,0,.002,-.094,.054,.031,.076),.05)
    const thumb=rod(x,y,z,[side*.040,-.002,.012],[side*.092,-.010,-.046],.026,.022)
    return melt(melt(hand,thumb,.026),rod(x,y,z,[0,.002,.05],[0,.002,.085],.044,.041),.03)
  }
  const g=carve(shape,[-.13,-.06,-.19],[.13,.06,.09],activeCell),p=g.getAttribute('position'),n=p.count
  const place=new Float32Array(n*3),thumb=new Float32Array(n)
  for(let i=0;i<n;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),far=T.MathUtils.smoothstep(side*x,.046,.070)*T.MathUtils.smoothstep(z,-.105,-.07)
    thumb[i]=far
    place.set(far>.5?[Math.atan2(y+.006,z+.02)*.026+.2,side*x,0]:[Math.atan2(y*1.7,x)*.0471,-z,0],3*i)
  }
  g.setAttribute('place',new T.BufferAttribute(place,3));g.setAttribute('thumb',new T.BufferAttribute(thumb,1))
  return g
}
const activeCell=.0065

export class Mitten {
  readonly root=new T.Group()
  readonly at=new T.Vector3()
  readonly speed=new T.Vector3()
  readonly goal=new T.Vector3()
  /** Tilt of the hand: fingers up, round the upright, and rolled over. */
  readonly turn=new T.Vector3()
  readonly turnGoal=new T.Vector3()
  curl=.25;curlGoal=.25
  squash=0
  /** How hard it is pulled to its goal. */
  pull=1
  /** Mittens for small work: 1 is their own size. */
  size=1
  private sized=1
  readonly fist:Fist=fist(.058)
  readonly hold:Hold=hold()
  /** Where the fingers are, seen from the palm: there it holds what it holds. */
  readonly tip={x:0,y:-.035,z:-.05}
  private readonly uniforms={curl:{value:.2},pinch:{value:.2},squash:{value:0}}
  private readonly sleeve:T.Mesh
  /** From the cuff home to its owner, who stands where the lens is. It hangs in the room, not in the hand. */
  readonly arm:T.Mesh
  constructor(light:RoomLight,readonly side:1|-1,tone:number,jacket:number) {
    const paint=light.paint({bend,bendPars,uniforms:this.uniforms,key:'-mitten'})
    const m=new Make(),g=mittenShape(side)
    m.add(g,[0,0,0],{tone,stuff:'wool',seed:.9})
    const mesh=m.mesh(paint,side>0?'Mitten · blue':'Mitten · red')
    mesh.geometry.setAttribute('thumb',g.getAttribute('thumb'))
    mesh.frustumCulled=false
    // The depth of the shadow follows the bending as well.
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,this.uniforms)
      shader.vertexShader=bendPars+shader.vertexShader.replace('#include <begin_vertex>','vec3 objectNormal=vec3(0.,1.,0.);\n'+bend+'\nvec3 transformed=bent;')
    }
    depth.customProgramCacheKey=()=>'mitten-depth'
    mesh.customDepthMaterial=depth
    this.root.add(mesh)
    // The cuff, ribbed and turned up, and a sleeve that goes home to its owner.
    const c=new Make()
    const cuff=carve((x,y,z)=>{const a=Math.atan2(y,x),r=Math.hypot(x,y*1.08)-.050-.0032*Math.cos(a*26)-.004*Math.sin((z-.07)*52);return Math.max(Math.abs(r)-.008,Math.abs(z-.098)-.030)-.004},[-.08,-.08,.05],[.08,.08,.145],.0068)
    const cp=cuff.getAttribute('position'),pl=new Float32Array(cp.count*3)
    for(let i=0;i<cp.count;i++)pl.set([Math.atan2(cp.getY(i),cp.getX(i))*.0471,cp.getZ(i),0],3*i)
    cuff.setAttribute('place',new T.BufferAttribute(pl,3))
    c.add(cuff,[0,0,0],{tone:0xe9e2d2,stuff:'wool',seed:.1})
    const plain=light.paint({key:''})
    this.suns.push(paint.userData.inside,plain.userData.inside)
    this.root.add(c.mesh(plain,'Mitten · cuff'))
    // A stub of a sleeve, closed like a glove puppet's: the rest of the arm is left to the eye.
    const l=new Make()
    l.turned([0,0,0],[[0,-.004],[.030,.0],[.046,.004],[.047,.016],[.036,.026],[0,.029]],{tone:jacket,stuff:'cloth'},30)
    this.sleeve=l.mesh(plain,'Mitten · sleeve')
    this.sleeve.rotation.x=Math.PI/2;this.sleeve.position.z=.108
    this.root.add(this.sleeve)
    this.arm=armOf(plain,side)
    this.root.scale.setScalar(1.28)
    this.root.rotation.order='YXZ'
  }
  private readonly suns:T.IUniform<number>[]=[]
  /** 1 under the roof, 0 under the sky. */
  indoors(k:number) { for(const s of this.suns)s.value=k }
  /** Go there. */
  to(x:number,y:number,z:number,curl=this.curlGoal) { this.goal.set(x,y,z);this.curlGoal=curl;return this }
  aim(up:number,round:number,roll:number) { this.turnGoal.set(up,round,roll);return this }
  /** The sleeve, thin and straight, from the cuff to a shoulder at the lens's own lower corner. Further than an arm goes there is none. */
  reach(eye:T.Vector3,aim:T.Vector3,fov:number) {
    const {arm,root}=this
    ahead.copy(aim).sub(eye).normalize();wide.crossVectors(ahead,topmost).normalize();tall.crossVectors(wide,ahead)
    // The blue one stands to the left.
    p3.copy(eye).addScaledVector(wide,-.38*this.side).addScaledVector(tall,-.50).addScaledVector(ahead,.35)
    out.set(0,0,1).applyQuaternion(root.quaternion);p0.copy(root.position).addScaledVector(out,.118*1.28*this.sized)
    const far=p0.distanceTo(p3)
    arm.visible=root.visible&&far<1.75&&far>.12
    if(!arm.visible)return
    // Out of the cuff the way the hand points, and then down to the corner: the elbow hangs lower than both.
    p1.copy(p0).addScaledVector(out,Math.min(.10,far*.2)).addScaledVector(tall,-.10*far);p2.copy(p3).lerp(p0,.45).addScaledVector(tall,-.16*far)
    // Never broader than a twentieth of the picture, however near the lens it comes.
    const slim=.0889*Math.tan(fov*Math.PI/360),thin=this.side>0?.034:.042
    const g=arm.geometry,p=g.getAttribute('position') as T.BufferAttribute,n=g.getAttribute('normal') as T.BufferAttribute
    side.copy(wide)
    for(let i=0;i<=armLong;i++) {
      const t=i/armLong,u=1-t
      spot.set(0,0,0).addScaledVector(p0,u*u*u).addScaledVector(p1,3*u*u*t).addScaledVector(p2,3*u*t*t).addScaledVector(p3,t*t*t)
      along.set(0,0,0).addScaledVector(p0,-3*u*u).addScaledVector(p1,3*u*u-6*u*t).addScaledVector(p2,6*u*t-3*t*t).addScaledVector(p3,3*t*t).normalize()
      side.addScaledVector(along,-side.dot(along)).normalize();over.crossVectors(along,side)
      const s=t*far,deep=(spot.x-eye.x)*ahead.x+(spot.y-eye.y)*ahead.y+(spot.z-eye.z)*ahead.z,broad=Math.min(thin+(.050-thin)*t,Math.max(.028,slim*deep))
      for(let j=0;j<=armRound;j++) {
        const a=j/armRound*Math.PI*2,c=Math.cos(a),d=Math.sin(a)
        const r=broad*(1+.04*Math.sin(s*46+1.3*Math.sin(a+s*9))+.02*Math.sin(a*3+s*21))
        const k=i*(armRound+1)+j
        nm.set(0,0,0).addScaledVector(side,c).addScaledVector(over,d).addScaledVector(along,-.22*Math.cos(s*46+1.3*Math.sin(a+s*9))).normalize()
        p.setXYZ(k,spot.x+(side.x*c+over.x*d)*r,spot.y+(side.y*c+over.y*d)*r,spot.z+(side.z*c+over.z*d)*r);n.setXYZ(k,nm.x,nm.y,nm.z)
      }
    }
    p.needsUpdate=n.needsUpdate=true
  }
  jump(x:number,y:number,z:number) { this.at.set(x,y,z);this.goal.copy(this.at);this.speed.set(0,0,0) }
  update(dt:number) {
    const {at,speed,goal,turn,turnGoal}=this,k=230*this.pull,c=2*Math.sqrt(k)*.62
    for(let left=dt;left>1e-5;) {
      const h=Math.min(left,1/120);left-=h
      speed.x+=((goal.x-at.x)*k-speed.x*c)*h;speed.y+=((goal.y-at.y)*k-speed.y*c)*h;speed.z+=((goal.z-at.z)*k-speed.z*c)*h
      at.addScaledVector(speed,h)
    }
    const e=1-Math.exp(-14*dt)
    turn.lerp(turnGoal,e);this.curl+=(this.curlGoal-this.curl)*(1-Math.exp(-20*dt));this.squash*=Math.exp(-9*dt)
    this.uniforms.curl.value=this.curl;this.uniforms.pinch.value=this.curl;this.uniforms.squash.value=this.squash
    const {root}=this
    root.position.copy(at)
    this.sized+=(this.size-this.sized)*(1-Math.exp(-6*dt));root.scale.setScalar(1.28*this.sized)
    // It leans into the way it flies.
    root.rotation.set(turn.x+T.MathUtils.clamp(speed.y*.10,-.5,.5),turn.y-T.MathUtils.clamp(speed.x*.08,-.35,.35),turn.z-T.MathUtils.clamp(speed.x*.12,-.5,.5))
    const f=this.fist
    f.x=at.x;f.y=at.y;f.z=at.z-.045;f.vx=speed.x;f.vy=speed.y;f.vz=speed.z;f.ax=0;f.ay=0;f.az=.045
  }
}

const armLong=15,armRound=18
const ahead=new T.Vector3(),wide=new T.Vector3(),tall=new T.Vector3(),topmost=new T.Vector3(0,1,0),out=new T.Vector3(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),p3=new T.Vector3()
const side=new T.Vector3(),over=new T.Vector3(),along=new T.Vector3(),spot=new T.Vector3(),nm=new T.Vector3()
/** Aron Máni's blue sleeve with its yellow zigzag, grandfather's red one with the white band. */
function armOf(paint:T.Material,blue:1|-1) {
  const n=(armLong+1)*(armRound+1),place=new Float32Array(3*n),tone=new Float32Array(3*n),stuff=new Float32Array(4*n),index:number[]=[],c=new T.Color()
  for(let i=0;i<=armLong;i++)for(let j=0;j<=armRound;j++) {
    const k=i*(armRound+1)+j,a=j/armRound
    place.set([a*.38,i*.055,0],3*k)
    const band=blue>0?i===2+(j%2)||i===3&&j%2===0:i===4||i===5
    c.setHex(band?(blue>0?0xffc21a:0xf1ece0):blue>0?0x2358a8:0xb51d22);tone.set([c.r,c.g,c.b],3*k)
    stuff.set([4,.92,0,.3],4*k)
    if(i<armLong&&j<armRound)index.push(k,k+1,k+armRound+1,k+1,k+armRound+2,k+armRound+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(3*n).fill(.577),3).setUsage(T.DynamicDrawUsage))
  g.setAttribute('place',new T.BufferAttribute(place,3));g.setAttribute('color',new T.BufferAttribute(tone,3));g.setAttribute('stuff',new T.BufferAttribute(stuff,4));g.setIndex(index)
  const mesh=new T.Mesh(g,paint);mesh.name=blue>0?'Sleeve · blue':'Sleeve · red';mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true
  return mesh
}