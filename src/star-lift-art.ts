import * as T from 'three'
import { featureAnchor } from './course-cards'
import type { StarLift } from './star-lift'
import type { Track } from './types'

const tau=Math.PI*2, ink=0x112244, silver=0xe7ffff, ice=0x62dcff, gold=0xffbd27
const smooth=T.MathUtils.smoothstep
type Point=[number,number,number]

// Cut and fold each piece just once. The two faces of a crease have
// different colours even under the aurora, like the silver waterfall mobile.
class Paper {
  private readonly points:number[]=[]
  private readonly colours:number[]=[]
  private readonly colour=new T.Color()

  triangle(hex:number,a:Point,b:Point,c:Point) {
    this.colour.setHex(hex)
    this.points.push(...a,...b,...c)
    for(let i=0;i<3;i++) this.colours.push(this.colour.r,this.colour.g,this.colour.b)
  }

  diamond(hex:number,x:number,y:number,z:number,w:number,h:number) {
    this.triangle(hex,[x-w,y,z],[x,y+h,z],[x,y-h,z])
    this.triangle(hex,[x+w,y,z],[x,y+h,z],[x,y-h,z])
  }

  rotate(angle:number) {
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let i=0;i<this.points.length;i+=3) {
      const x=this.points[i],y=this.points[i+1]
      this.points[i]=x*c-y*s
      this.points[i+1]=x*s+y*c
    }
  }

  finish() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3))
    return g
  }
}

function point(i:number,r:number,z:number):Point {
  const a=i*tau/10
  r*=i%2?.49:1
  return [r*Math.sin(a),r*Math.cos(a),z]
}

// Three tapered streamers. The two outside folds lag behind the bright
// central crease. Build them along -X so the rider can unfurl them in place.
function streamers(p:Paper,length:number) {
  for(const side of [-1,1,0]) {
    const y=.35*side, end:Point=[-length*(side?.75:1),side*.66,-.1]
    p.triangle(ink,[-.14,y+.3,-.13],[-.14,y-.3,-.13],end)
    const tip:Point=[end[0]+.16,end[1],-.07]
    p.triangle(side?0xff6537:gold,[-.2,y+.22,-.06],[-.2,y-.22,-.06],tip)
    p.triangle(side?gold:0xfff7a4,[-.2,y+.1,-.04],[-.2,y-.1,-.04],[tip[0]+.17,tip[1],-.04])
  }
  p.diamond(gold,-length+.2,.42,-.06,.075,.16)
  p.diamond(silver,-length+.35,-.33,-.06,.08,.12)
}

function star(pendant=false,comet=false,filled=true) {
  const p=new Paper()
  if(comet) {
    streamers(p,2.07)
    p.rotate(.83)
  }
  if(pendant) {
    // A short brass hanger with a cut-glass bead above the fold.
    p.diamond(ink,0,1.1,-.08,.09,.49)
    p.diamond(gold,0,1.1,-.06,.048,.44)
    p.diamond(ink,0,1.49,-.04,.18,.22)
    p.diamond(silver,0,1.49,0,.11,.15)
  }
  for(let i=0;i<10;i++) {
    const outer=point(i,1,0),next=point(i+1,1,0)
    const a=point(i,.84,.075),b=point(i+1,.84,.075)
    const c=point(i,.64,.11),d=point(i+1,.64,.11)
    p.triangle(ink,outer,next,a)
    p.triangle(ink,a,next,b)
    const rim=comet?gold:ice
    p.triangle(rim,a,b,c)
    p.triangle(silver,c,b,d)
    if(filled) p.triangle(i%2?(comet?0xff8438:0x75b1e5):0xffffff,c,d,[0,0,.32])
    else {
      p.triangle(ink,c,d,point(i,.52,.13))
      p.triangle(ink,point(i,.52,.13),d,point(i+1,.52,.13))
    }
  }
  if(filled) {
    p.diamond(ink,0,0,.33,.21,.24)
    p.diamond(gold,0,0,.35,.17,.2)
    p.diamond(0xfffeed,-.022,.032,.36,.075,.12)
  }
  return p.finish()
}

function glints() {
  const p=new Paper()
  for(let i=0;i<12;i++) {
    const a=i*tau/12,x=Math.cos(a),y=Math.sin(a)
    const v=(r:number,w:number):Point=>[r*x-w*y,r*y+w*x,0]
    p.triangle(i%2?gold:ice,v(.87,0),v(1,.075),v(1,-.075))
    p.triangle(silver,v(i%2?1.17:1.31,0),v(1,.075),v(1,-.075))
  }
  return p.finish()
}

function station(track:Track,at:number,side:number,height:number) {
  const {position,right}=track.at(at)
  position.addScaledVector(right,side)
  position.y+=height
  return position
}

// The rider waits ahead of the second ford and flies home to the
// pendants past the delivery line.
const pickup=featureAnchor('alfadalur.lift','star.pickup')
const deliver=featureAnchor('alfadalur.lift','star.deliver')

// A single rider transfers between two physical sightlines. The short
// flight is interpolated in perspective, so a change of chase lens never
// carries it out of frame or sends it through the bonnet.
export class StarLiftArt {
  readonly root=new T.Group()
  private readonly paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false,fog:false})
  private readonly visitor=this.mesh('Silver visitor',star())
  private readonly tail:T.Mesh
  private readonly sparks=this.mesh('Delivery glints',glints())
  private readonly start:T.Vector3
  private readonly length:number
  private readonly homes:{at:T.Vector3,outline:T.Mesh,filled:T.Mesh}[]
  private readonly local=new T.Vector3()
  private readonly inverse=new T.Quaternion()

  constructor(parent:T.Group|T.Scene,track:Track) {
    this.root.name='Álfadalur · star lift'
    this.root.visible=false
    parent.add(this.root)
    this.length=track.length
    this.start=station(track,pickup+50,2,13)
    const p=new Paper()
    streamers(p,2.85)
    this.tail=this.mesh('Comet streamers',p.finish())
    this.homes=[false,true].map(comet=>{
      const name=comet?'Comet pendant':'Star pendant'
      return {at:station(track,deliver+66,comet?34:26,17),
        outline:this.mesh(name+' outline',star(true,comet,false)),
        filled:this.mesh(name,star(true,comet,true))}
    })
  }

  private mesh(name:string,g:T.BufferGeometry) {
    const m=new T.Mesh(g,this.paint)
    m.name=name
    this.root.add(m)
    return m
  }

  update(camera:T.Camera,distance:number,lift:StarLift|undefined,motion:boolean) {
    const at=distance%this.length
    this.root.visible=!!lift && at>=pickup-120 && at<deliver+66
    if(!this.root.visible || !lift) return
    const {carrying,mask,delivered,fill,pending}=lift
    const fly=motion?smooth(at,deliver,deliver+11):1
    const arrival=motion && delivered && at>=deliver+11 ? smooth(at,deliver+11,deliver+24):0
    this.sparks.visible=false
    for(let i=0;i<2;i++) {
      const home=this.homes[i],bit=i+1
      const chosen=delivered===bit
      const won=!!(mask&bit) && (!chosen || fly===1)
      // Let the bend carry the pendants clear of the item rack first.
      const size=2.78*smooth(at,pickup+95,pickup+105)
      home.outline.visible=!won && size>0
      home.filled.visible=won && size>0
      if(!size) continue
      const shape=won?home.filled:home.outline
      shape.position.copy(home.at)
      shape.quaternion.copy(camera.quaternion)
      const pop=chosen?Math.sin(Math.PI*arrival):0
      shape.scale.setScalar(size*(1+.17*pop))
      if(pop>0 && arrival<1) {
        this.sparks.visible=true
        this.sparks.position.copy(home.at)
        this.sparks.quaternion.copy(camera.quaternion)
        this.sparks.scale.setScalar(size*(1+arrival))
      }
    }

    const outbound=!!delivered && fly<1
    this.visitor.visible=at<pickup || carrying || outbound
    this.tail.visible=false
    if(!this.visitor.visible) return
    const inSeat=motion?smooth(at,pickup,pickup+17):Number(carrying)
    const blend=outbound?fly:1-inSeat
    const anchor=outbound?this.homes[delivered-1].at:this.start
    const lens=camera.projectionMatrix.elements
    const wave=motion?Math.sin((at-pickup)*.145):0
    // A horizontal split halves the height but keeps the width. Bring
    // the rider in from the white verge rail, and keep its folds large
    // enough to read. The distant pickup and delivery stay in world space.
    const wide=smooth(lens[5]/lens[0],2.1,3.5)
    let x=.24-.05*wide,y=-.14-.145*wide+.012*wave,depth=2.8
    let radius=(.089+.036*wide)*(1+(pending?.12:0)+.08*fill)
    if(blend>0) {
      this.inverse.copy(camera.quaternion).invert()
      const local=this.local.copy(anchor).sub(camera.position).applyQuaternion(this.inverse)
      const z=Math.max(1,-local.z)
      x+=(local.x*lens[0]/z-x)*blend
      y+=(local.y*lens[5]/z-y)*blend
      const arc=4*blend*(1-blend)
      x+=arc*(outbound?.055:.078)
      y+=arc*(outbound?.03:.105)
      radius+=(2.78*lens[5]/z-radius)*blend
      depth=1/((1-blend)/depth+blend/z)
    }
    const star=this.visitor
    star.position.set(x*depth/lens[0],y*depth/lens[5],-depth).applyQuaternion(camera.quaternion).add(camera.position)
    star.quaternion.copy(camera.quaternion)
    star.rotateY(.17*wave)
    star.rotateZ(motion?.095*wave+.32*blend*(1-blend)-(pending?.22:0):0)
    star.scale.setScalar(radius*depth/lens[5]*smooth(at,pickup-120,pickup-90))
    // Fold an unfinished tail away before the silver star reaches home.
    const trail=outbound && delivered===1 ? 1-smooth(fly,0,.4) : 1
    if(fill>0 && trail>0) {
      this.tail.visible=true
      this.tail.position.copy(star.position)
      this.tail.quaternion.copy(camera.quaternion)
      this.tail.rotateZ(.56+.27*blend+.06*wave)
      this.tail.scale.copy(star.scale).multiplyScalar(trail)
      this.tail.scale.x*=fill*(1-.27*blend)
    }
  }

  dispose() {
    this.root.removeFromParent()
    for(const piece of this.root.children)(piece as T.Mesh).geometry.dispose()
    this.paint.dispose()
  }
}
