import * as T from 'three'
import { Coat, lift, newBrush, pad } from '../../coat'
import { noDirt } from '../../coat-look'
import { activeGraphics } from '../../graphics'
import type { Mate } from '../../joiner-men'
import { WetFront } from '../../paint-wet'
import { makeTool, type Tool } from '../../hands-tools'
import { empty, Make } from '../kassabill/kit'
import { boardsAt, paints, pane } from './boards'
import type { Wall } from './hut'
import { clamp, ease, mix, smooth, type Step, type Yard } from './yard'

// Mála: three pots, one colour for the whole hut. Aron Máni rolls a wall band by
// band from the left, up and down again, and Jói afi the top of it with a stick on
// his roller, one band behind. Each band is as wide as the roller and as long as
// the boards reach.

/** South, east, north, west: the last one lies in the sun. */
const order=[3,0,1,2] as const
/** The pots stand before the first wall, and by the rail once it is painted. */
const potX=[-2.0,-1.58,-1.16] as const, potZ=3.0
export const roller=.235
/** The sleeves they put on when they have got the knack, after the first wall: twice as wide, so half the bands. */
export const broad=2
/** Seconds of W for a whole wall with the narrow sleeve, from one band to the next, and how high Aron Máni reaches. */
const whole=12.6, across=.12
const split=(wall:Wall)=>wall.side%2?1.6:1.28
/** Where the two of them stand at the pots, from the middle of the one that is chosen: along the row, before it, and how they are turned. */
const spots=[{x:.04,z:-.57,yaw:-.38},{x:.70,z:-.42,yaw:-.5}] as const
type Stage='pick'|'dip'|'go'|'paint'|'rest'|'end'
const v=new T.Vector3(), w=new T.Vector3(), n=new T.Vector3(), q=new T.Quaternion(), m4=new T.Matrix4(), Y=new T.Vector3(0,1,0), X=new T.Vector3()

/** What one of them rolls without going to the side: its middle along the wall, and the stretches where there are boards. */
export interface Band {readonly x:number,readonly parts:readonly (readonly [from:number,to:number])[],done:boolean}
/** The bands of a wall from the left as one looks at it: i 0 the lower ones, 1 those under the eaves. */
export function bandsOf(wall:Wall,i:0|1,size=1):Band[] {
  const wide=roller*size, long=2*wall.half-wide, many=Math.ceil(long/(wide-.02))+1, at=split(wall), list:Band[]=[]
  for(let k=0;k<many;k++) {
    const x=-wall.half+wide/2+k*long/(many-1), parts:[number,number][]=[]
    for(const dx of size>1?[-.18,-.06,.06,.18]:[-.06,0,.06])for(const [from,to] of boardsAt(wall.side,x+dx)) {
      // What ends just above the line is his who began it.
      const low=to<=at+.1, high=from>at-.25, part:[number,number]|undefined=low?i?undefined:[from,to]:high?i?[from,to]:undefined:i?[at-.10,to]:[from,at]
      if(!part)continue
      const old=parts.find(p=>p[0]<=part[1]&&part[0]<=p[1])
      if(old){old[0]=Math.min(old[0],part[0]);old[1]=Math.max(old[1],part[1])} else parts.push(part)
    }
    if(parts.length)list.push({x,parts:parts.sort((a,b)=>a[0]-b[0]),done:false})
  }
  return list
}

/** One roller, whoever holds it, and the bands that are his. */
class Roller {
  readonly tool:Tool=makeTool('roller')
  readonly brush=newBrush()
  readonly tip=new T.Vector3()
  x=0
  y=.5
  bands:Band[]=[]
  private wall?:Wall
  private now=0
  /** 1 on the way up, and how far along the band he is. */
  private up=1
  private u=0
  /** Not yet on the band: the roller is lifted over to it. */
  private over=true
  private secs=1
  private late=0
  private turned=9
  private want=0
  private fresh=true
  /** He has come to his first band of this wall. */
  came=false
  /** It lies on the floor, in nobody's hands. */
  down=false
  private roll=0
  private readonly wet:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  /** Metres from the end of the handle to the sleeve, and from his right hand to it: his hands run along the stick. */
  readonly long:number
  private held=0
  /** 1, or twice as wide once the broad sleeve is on. */
  size=1
  private readonly sleeve:T.Object3D
  private readonly arm:T.Object3D
  constructor(yard:Yard,readonly who:Mate,readonly i:0|1) {
    const {root}=this.tool, stick=i?1.27:.34
    root.name='Roller of '+who.hero.who
    for(const o of [...root.children])o.position.z+=stick
    this.sleeve=root.children.find(o=>!(o instanceof T.Mesh))!
    // The arm that reaches round the end of the broad sleeve.
    const reach=new Make(yard.shelf);reach.pipe('metal',.007,[[.15,0,.28+stick],[.272,0,.29+stick],[.272,0,.36+stick],[.225,0,.38+stick]],0xc9d2d8,20)
    this.arm=empty('Arm of the broad sleeve',root,0,0,0);reach.done('Arm',this.arm);this.arm.visible=false
    const s=new Make(yard.shelf);s.bar('planks',.014,[0,0,-.10],[0,0,stick-.06],0xc9a06a,.014,10);s.done('Stick',root)
    this.long=this.held=.38+stick
    this.wet=new T.Mesh(new T.CylinderGeometry(.0450,.0450,.226,20).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:0xffffff,roughness:.16}))
    this.wet.name='Wet sleeve';this.wet.position.z=.38+stick;this.wet.visible=false;root.add(this.wet)
    yard.hut.top.add(root)
  }
  /** The other sleeve goes on. u: how far, 0 to 1. */
  dress(u:number) {
    const k=1+(broad-1)*u
    this.size=u>=1?broad:1;this.sleeve.scale.x=this.wet.scale.x=k;this.arm.visible=u>.5
  }
  dip(colour:number) {this.wet.material.color.set(colour);this.wet.visible=true}
  /** Before a wall: which bands are his, and how long each of them takes. */
  face(wall:Wall) {
    const {i,size}=this, mine=this.bands=bandsOf(wall,i,size), his=i?bandsOf(wall,0,size):mine, gaps=(b:readonly Band[])=>b.reduce((s,band,k)=>s+(k?Math.max(across,(band.x-b[k-1].x)/2.4):0),0)
    // Their hands go no faster with the broad sleeve: there are only half as many bands to roll.
    const secs=size>1?whole/size+.6:whole, first=(secs-gaps(his))/his.length
    this.wall=wall;this.late=i?first+across:0
    this.secs=i?(secs-this.late-gaps(mine))/mine.length:first
    this.now=0;this.up=1;this.u=0;this.over=true;this.want=0;this.turned=9;this.fresh=true;this.came=false
    this.x=mine[0].x;this.y=this.end(0)
  }
  get todo() {let k=0;for(const b of this.bands)if(!b.done)k++;return k}
  get band():Band|undefined {return this.bands[this.now]}
  /** Where a band begins (0) and ends (1) for somebody who goes the way he goes now. */
  private end(u:0|1) {const {parts}=this.bands[this.now], low=parts[0][0]+.05, high=parts[parts.length-1][1]-.05;return (this.up>0)===(u===1)?high:low}
  /** There are boards under the roller. */
  get wood() {return !!this.band?.parts.some(([a,b])=>this.y>a-.06&&this.y<b+.06)}
  /** It lies on a band and rolls. */
  get lies() {return !this.over&&this.wood}
  /** One frame of rolling. Returns how fast it runs on the wall. */
  work(dt:number,hold:number,steer:number) {
    const {band}=this
    if(!band||band.done)return 0
    // A or D while he rolls: the next band is so many further to that side.
    if(steer){this.turned+=dt;if(this.turned>.42){this.turned=0;this.want+=Math.sign(steer)}} else this.turned=9
    if(!hold)return 0
    if(this.late>0){this.late-=dt*hold;return 0}
    const y0=this.y
    if(this.over) {
      const to=this.end(0), dx=band.x-this.x, far=Math.abs(dx), go=dt*hold*Math.max(2.4,far>.3*this.size?2.4:(roller-.02)*this.size/across)
      this.x+=clamp(dx,-go,go);this.y+=clamp(to-this.y,-go*1.6,go*1.6)
      if(Math.abs(band.x-this.x)<1e-3&&Math.abs(to-this.y)<1e-3){this.over=false;this.u=0;this.fresh=true}
      return 0
    }
    this.u=Math.min(1,this.u+dt*hold/this.secs)
    // It sets off softly and turns softly.
    this.y=mix(this.end(0),this.end(1),.45*this.u+.55*smooth(this.u,0,1))
    this.roll+=(this.y-y0)/.045
    const speed=dt>0?Math.abs(this.y-y0)/dt:0
    if(this.u>=1) {
      band.done=true
      const aim=this.now+(this.want||1);this.want=0
      let best=Infinity, next=-1
      this.bands.forEach((b,k)=>{if(b.done)return;const cost=Math.abs(k-aim)-(k>this.now?.1:0);if(cost<best){best=cost;next=k}})
      if(next>=0){this.now=next;this.up=-this.up;this.over=true}
    }
    return speed
  }
  /** How far its middle is from the boards: it rolls over the white frames, and is lifted where there is nothing. */
  get off() {
    const {wall,x,y}=this
    if(!wall||this.over&&Math.abs((this.band?.x??x)-x)>.02)return .10
    if(!this.wood)return .17
    // White frames stand out before the boards round the door and the window.
    return wall.side===3&&(this.size>1?[-.2,-.1,0,.1,.2]:[-.1,0,.1]).some(dx=>frames.some(([l,r,b,t])=>x+dx>l&&x+dx<r&&y>b&&y<t))?.076:.045
  }
  /** Lays the paint where it is now, in the hut's frame: as wide as the sleeve, a little ragged at its two edges. */
  lay(yard:Yard,coat:Coat,wet:WetFront,dt:number,colour:T.Color) {
    const wall=this.wall!
    wet.roll(this.i,yard.hut.on(wall,this.x,this.y,0,v));n.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw))
    this.brush.round=8;this.brush.hard=.84
    pad(this.brush,v,n,Y,.125*this.size,.05,.10)
    if(this.fresh){lift(this.brush);this.fresh=false}
    coat.stroke(this.brush,dt,{paint:[colour.r,colour.g,colour.b,30],take:[40,0,0,0]},wall.side)
  }
  /** What is done lies there for good, also when nobody drew a picture meanwhile. */
  keep(yard:Yard,coat:Coat,colour:T.Color,more=1) {
    const wall=this.wall!, {bands,i}=this, low=i?split(wall)-.09:-.05, high=i?wall.tall+.1:split(wall)
    n.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw))
    for(let k=0;k<bands.length;k++) {
      if(!bands[k].done)continue
      const from=k;while(bands[k+1]?.done)k++
      const half=(bands[k].x-bands[from].x+roller*this.size)/2-.012, tall=(high-low)/2
      yard.hut.on(wall,(bands[k].x+bands[from].x)/2,(high+low)/2,0,v)
      patch.round=12;patch.hard=1-.02/Math.max(half,tall)
      coat.stroke(lift(pad(patch,v,n,Y,half,tall,.10)),1,{paint:[colour.r,colour.g,colour.b,more]},wall.side)
    }
  }
  /** Its sleeve to a place in the hut's frame, its handle along a way. along: how the sleeve lies. held: how far from the sleeve his right hand is. */
  point(to:T.Vector3,way:T.Vector3,along:T.Vector3,dt:number,rate=14,held=this.long) {
    const k=this.tip.lengthSq()?ease(rate,dt):1
    this.held+=(clamp(held,.45,this.long)-this.held)*k
    this.tip.lerp(to,k)
    X.copy(along).normalize();w.copy(way).normalize();const up=v.crossVectors(w,X).normalize();X.crossVectors(up,w)
    q.setFromRotationMatrix(m4.makeBasis(X,up,w));const {root}=this.tool
    root.quaternion.slerp(q,k);root.position.copy(this.tip).addScaledVector(w.set(0,0,1).applyQuaternion(root.quaternion),-this.long)
    this.tool.act(this.roll)
  }
  /** His two hands on it, in the world, the one at the end of the stick first or, when he stands to the left of it, the other way round. */
  hands(yard:Yard) {
    const {root}=this.tool, back=this.long-this.held
    this.right.set(0,0,back).applyQuaternion(root.quaternion).add(root.position);yard.hut.at(this.right.x,this.right.y,this.right.z,this.right)
    this.left.set(0,0,back+(this.i?.20:.11)).applyQuaternion(root.quaternion).add(root.position);yard.hut.at(this.left.x,this.left.y,this.left.z,this.left)
    return this.mirror?this.crossed:this.grips
  }
  /** He stands to the left of his band. */
  mirror=false
  private readonly right=new T.Vector3()
  private readonly left=new T.Vector3()
  private readonly grips=[{at:this.right},{at:this.left}] as const
  private readonly crossed=[this.grips[1],this.grips[0]] as const
}
const patch=newBrush()
/** The white frames of the southern wall, where they stand out: left, right, bottom, top. */
const frames=[[-1.32,-1.22,-1,1.84],[-.28,-.18,-1,1.84],[-1.32,-.18,1.73,1.84],[.20,.30,.82,1.60],[.95,1.05,.82,1.60],[.20,1.05,.84,.94],[.20,1.05,1.48,1.58]] as const

export class PaintStep implements Step {
  readonly coat:Coat
  /** What was rolled on in the last five seconds shines. */
  readonly wet=new WetFront(roller/2-.004)
  /** Which pot: red, blue, yellow. */
  colour=0
  chosen?:(colour:number)=>void
  private stage:Stage='pick'
  private at=0
  private now=0
  private moved=0
  private picked=false
  private beat=0
  readonly rollers:readonly [Roller,Roller]
  private readonly pots=new T.Group()
  private readonly tint=new T.Color()
  private readonly wide=newBrush()
  private readonly to=new T.Vector3()
  private readonly way=new T.Vector3()
  private readonly side=new T.Vector3()
  private readonly shine=new T.MeshStandardMaterial({vertexColors:true,roughness:.07})
  /** Paint that hangs between the pot and the roller, one metre long and one thick. */
  private readonly thread=new T.Mesh(new T.LatheGeometry([[1,0],[.55,.06],[.30,.25],[.22,.5],[.30,.75],[.55,.94],[1,1]].map(([x,y])=>new T.Vector2(x,y)),10),new T.MeshStandardMaterial({color:0xffffff,roughness:.10}))
  /** Walls that are done and have to be laid whole once more: 1 when it is asked for, 2 when it was laid after the last picture. */
  private readonly owed=[0,0,0,0]
  /** A picture has shown the hut, and with it the coat has taken in all that was laid. */
  private shown=false
  constructor(private readonly y:Yard) {
    const {hut}=y, {walls}=hut
    for(const mesh of hut.faces)mesh.onBeforeRender=()=>{this.shown=true}
    this.coat=new Coat(hut.faces.map(mesh=>({mesh})),{dirt:[noDirt],paint:true,film:false,root:hut.top,points:60,silt:0x9a8a70,size:activeGraphics().shader==='high'?2048:1024,
      // Only the outside of the boards: the frames, the bars of the window, the posts and the battens keep their own.
      part:(x,y,z,nx,_ny,nz,mesh)=>{const {yaw,out}=walls[mesh], s=Math.sin(yaw), c=Math.cos(yaw), far=x*s+z*c-out;return nx*s+nz*c>.5&&far>-.0045&&far<.001&&!(mesh===3&&x>pane[0]&&x<pane[1]&&y>pane[2]&&y<pane[3])?mesh:-1}})
    // Farm paint dries dull.
    this.coat.uniforms.coatPaintHow.value.set(.62,.0015)
    this.wet.dress(hut.faces[0].material as T.Material)
    this.rollers=[new Roller(y,y.aron,0),new Roller(y,y.joi,1)]
    this.pots.name='Three pots';hut.top.add(this.pots)
    this.thread.name='Thread of paint';this.thread.visible=false;hut.top.add(this.thread)
    this.shine.name='Wet paint in a pot'
    paints.forEach((tint,i)=>{
      const pot=empty('Pot',this.pots,potX[i],0,potZ), m=new Make(y.shelf)
      m.turned('metal',[[0,0],[.135,0],[.15,.02],[.165,.27],[.175,.28],[.17,.29],[.155,.28],[.152,.24]],{tint:0xaeb8be},28);m.pipe('metal',.006,[[-.17,.26,0],[-.13,.20,.10],[0,.17,.15],[.13,.20,.10],[.17,.26,0]],0x7d898f,18)
      m.turned('paint',[[.1545,.13],[.1605,.20]],{tint},26)
      m.done('Pot of paint',pot)
      const g=new T.CircleGeometry(.155,30).rotateX(-Math.PI/2).translate(0,.237,0), c=new T.Color(tint), own=new Float32Array(g.attributes.position.count*3)
      for(let k=0;k<own.length;k+=3)own.set([c.r,c.g,c.b],k)
      g.setAttribute('color',new T.BufferAttribute(own,3))
      const face=new T.Mesh(g,this.shine);face.name='Paint';face.receiveShadow=true;pot.add(face)
    })
    this.show(false)
  }
  private show(on:boolean) {this.pots.visible=on;for(const r of this.rollers)r.tool.root.visible=on}
  /** Out of sight behind the hut somebody has put them there: three pots, and two rollers beside them. */
  ready() {
    this.pots.position.set(0,0,0);this.pots.rotation.y=0;this.show(true)
    for(const r of this.rollers){r.tip.set(0,0,0);this.rest(r,1)}
  }
  /** It lies on the floor before the pots. */
  private rest(r:Roller,dt:number) {const i=r.i;r.down=true;r.point(this.to.set(-2.14-.10*i,.05,3.34+.12*i),this.way.set(-1,0,0),this.side.set(0,0,1),dt,20)}
  private go(s:Stage) {this.stage=s;this.at=0}
  private get wall() {return this.y.hut.walls[order[Math.min(3,this.now)]]}
  enter(jumped:boolean) {
    const {y}=this
    this.now=0;this.picked=this.plopped=this.broadened=false;for(const r of this.rollers)r.dress(0);this.wet.uniforms.wetHalf.value=roller/2-.004;this.moved=0;this.soak=9;this.owed.fill(0);this.wet.clear();this.ready();this.go('pick')
    if(jumped){for(const i of [0,1] as const){const p=y.hut.at(potX[this.colour]+spots[i].x,0,potZ+spots[i].z,v);(i?y.joi:y.aron).place(p.x,p.y,p.z,spots[i].yaw)}}
    y.ask('litur','steer')
  }
  update(dt:number) {
    const {y,rollers,coat}=this, {hut}=y, hold=y.hold
    this.at+=dt
    for(const r of rollers)r.down=false
    let run=0
    if(this.stage==='pick'||this.stage==='dip') {
      const steer=y.me.steer||(y.you?.steer??0)
      if(this.stage==='pick') {
        this.moved=Math.max(0,this.moved-dt)
        if(!steer)this.moved=0
        else if(!this.moved){this.moved=.55;const to=clamp(this.colour+Math.sign(steer),0,2);if(to!==this.colour){this.colour=to;this.picked=true}}
        if(this.at>2.2)y.ask('mala')
        if(hold&&(this.at>2.3||this.picked&&!steer)){this.go('dip');this.tint.set(paints[this.colour]);this.chosen?.(this.colour);y.rest()}
      }
      // Down into the paint and up again.
      const down=this.stage==='dip'?Math.sin(Math.PI*clamp(this.at/.8,0,1)):0, pot=potX[this.colour]
      this.toPot(0,dt);this.toPot(1,dt)
      // The end of the stick goes past his shoulder, never before his face.
      this.to.set(pot-.02,mix(.40,.275,down),potZ-.02);this.way.set(.224,-.757,.70)
      if(this.near(0))rollers[0].point(this.to,this.way,this.side.set(-1,0,0),dt,9,.62);else this.rest(rollers[0],dt)
      this.hangs(pot)
      // The stick leads from his hands to the pot.
      this.his(0,dt)
      if(this.stage==='dip') {
        if(this.at>.35&&!this.plopped){this.plopped=true;rollers[0].dip(paints[this.colour]);y.noise?.plop()}
        if(this.at>.8){this.soak=0;this.thread.visible=false;this.next(0)}
      }
      this.act(0,dt,0);this.act(1,dt,0)
    } else if(this.stage==='go'||this.stage==='paint'||this.stage==='rest') {
      const {wall}=this
      let there=true
      n.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw));const out=this.out.copy(n), along=this.across;this.side.set(Math.cos(wall.yaw),0,-Math.sin(wall.yaw))
      this.soak+=dt
      for(const i of [0,1] as const) {
        // Grandfather dips when the pot is free: he is one band behind anyhow.
        if(i&&this.soak<1.3) {
          const down=smooth(this.soak,.25,.62)-smooth(this.soak,.62,1.0)
          this.toPot(1,dt);this.his(down,dt);if(down>.8)rollers[1].dip(paints[this.colour]);this.act(1,dt,0)
          continue
        }
        const r=rollers[i], works=this.stage==='paint'&&r.todo>0, steer=(i?y.you?.steer:y.me.steer)??0, power=works&&r.came?y.half(i):0
        let lies=false
        if(works){const speed=r.work(dt,power,steer);lies=power>0&&r.lies;if(lies&&speed){r.lay(y,coat,this.wet,dt,this.tint);run=Math.max(run,Math.min(1,speed/1.4))}}
        // He stands beside his band, turned to it, so that both hands reach the stick. Grandfather goes where he hides
        // nothing of the one who plays: to the right of his band, and to the left of it while he is still over the door.
        const left=!!i&&wall.side===3&&r.x<.2, hand=left?-1:1, parts=r.band?.parts, top=i&&parts?smooth(parts[parts.length-1][1],2,2.9):0, first=rollers[0].x
        const beside=i?left?-.44:clamp(first+mix(.54,.30,smooth(first,-1.2,1.2))-r.x,.50,.95):.21
        r.mirror=left
        const p=hut.on(wall,r.x+beside,0,i?1.12-.14*top:.60,v), near=this.stand(i,p.x,p.z,wall.yaw+Math.PI+hand*(i?.64:.33),dt)
        there&&=near;r.came||=near||this.at>9
        const off=works?r.off:.17
        // The stick always leads past the same place before his chest, and over the head of the one who stands between.
        const over=left?0:.17*(1-smooth(r.y,1.25,1.7))
        const rise=r.y-(i?1.13+.09*smooth(r.y,1.6,2.8)+over:.69+.08*smooth(r.y,.2,1.5)), flat=(i?.89:.52)-off, aside=i?left?-.12:beside-.38:.04, held=Math.hypot(rise,flat,aside)
        hut.on(wall,r.x,r.y,off,this.to);this.way.copy(out).multiplyScalar(-flat).addScaledVector(this.side,-aside);this.way.y=rise
        // From the pots grandfather has only a step to the wall, and before each next wall they first take the rollers off the last one.
        const far=!near&&(this.stage==='go'&&this.at<9||works&&!r.came), bears=far&&(this.now>0||!i)||this.stage==='rest'&&this.at>.8&&this.now<3
        if(bears) {
          // On the way it is carried upright before him, clear of his head.
          const m=i?y.joi:y.aron, a=m.root.rotation.y, s=Math.sin(a), c=Math.cos(a), fore=i?.42:.34, beyond=(i?.20:.16)*hand, tilt=i?.12:.25, o=m.root.position
          this.way.set(s*tilt,1,c*tilt);this.to.set(o.x-hut.top.position.x+s*fore-c*beyond,i?2.12:1.32,o.z-hut.top.position.z+c*fore+s*beyond)
          r.point(this.to,this.way,along.set(c,0,-s),dt,16,i?1.05:.55)
        } else r.point(this.to,this.way,along.copy(this.side),dt,lies?30:far?9:16,held)
        this.act(i,dt,power)
      }
      if((this.beat=(this.beat+1)%3)===0&&this.stage!=='go')for(const r of rollers)r.keep(y,coat,this.tint)
      if(this.stage==='go'&&(there&&this.at>(this.now?1.9:0)||this.at>5)){this.go('paint');y.ask('mala');if(this.now===1){this.wet.clear();this.wet.uniforms.wetHalf.value=roller*rollers[0].size/2-.004}if(this.now===2)this.tidy()}
      else if(this.stage==='paint'&&!rollers[0].todo&&!rollers[1].todo){this.go('rest');y.noise?.done()}
      else if(this.stage==='rest') {
        // What the rollers left at the very edge fills in.
        if(this.at<.7)this.fill(wall,4*dt)
        // The first wall is done. Now they know how, and put the broad sleeves on.
        if(!this.now&&this.at>.75) {
          if(!this.broadened){this.broadened=true;y.noise?.plop()}
          for(const r of rollers)r.dress(smooth(this.at,.75+.12*r.i,1.05+.12*r.i))        }
        if(this.at>=(this.now?1:1.5)){this.owed[wall.side]=1;if(this.now<3)this.next(this.now+1);else{this.owed.fill(1);this.go('end');y.rest()}}
      }
    } else for(const i of [0,1] as const) {
      // Put down on the floor before the last wall.
      const {wall}=this, along=this.side.set(Math.cos(wall.yaw),0,-Math.sin(wall.yaw))
      this.out.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw));hut.on(wall,i?-.75:.10,.05,i?.62:.40,this.to)
      rollers[i].point(this.to,this.way.copy(along).multiplyScalar(-1),this.across.copy(this.out),dt,7)
      const m=i?y.joi:y.aron;m.step(dt,{hands:[undefined,undefined],look:hut.at(0,1.6,0,this.look)})
    }
    y.noise?.roll(run)
    this.lens(dt)
    return this.stage==='end'&&this.at>1.6
  }
  /** As the roller comes up out of the pot a thread of paint stretches after it, gets thin and breaks. */
  private hangs(pot:number) {
    const {thread,at}=this, tip=this.rollers[0].tip, long=tip.y-.045-.237, thin=1-smooth(at,.44,.80)
    thread.visible=this.stage==='dip'&&at>.42&&at<.79&&long>.004
    if(!thread.visible)return
    thread.material.color.copy(this.tint);thread.position.set(tip.x,.237,tip.z);thread.scale.set(.004+.022*thin*thin,long,.004+.022*thin*thin)
  }
  private readonly out=new T.Vector3()
  private readonly across=new T.Vector3()
  /** Seconds since Aron Máni's roller left the pot. */
  private soak=9
  private plopped=false
  private broadened=false
  /** Grandfather's roller over the pot, or in it: the stick leads low before his chest and out past his shoulder, before nobody's face. */
  private his(down:number,dt:number) {
    const {rollers}=this, pot=potX[this.colour]
    rollers[1].mirror=true
    if(!this.near(1)){this.rest(rollers[1],dt);return}
    this.to.set(pot+.02,mix(.64,.28,down),potZ-.03)
    rollers[1].point(this.to,this.way.set(-mix(.707,.5,down),-mix(.707,.866,down),0),this.side.set(0,0,-1),dt,8,mix(.84,.95,down))
  }
  /** The whole wall takes so much more of the colour. */
  private fill(wall:Wall,much:number) {
    this.y.hut.on(wall,0,wall.tall/2,0,v);n.set(Math.sin(wall.yaw),0,Math.cos(wall.yaw));this.wide.round=8;this.wide.hard=.9
    this.coat.stroke(lift(pad(this.wide,v,n,Y,2.4,2.4,.3)),1,{paint:[this.tint.r,this.tint.g,this.tint.b,much],take:[much*2,0,0,0]},wall.side)
  }
  private next(k:number) {this.now=k;for(const r of this.rollers)r.face(this.wall);this.go('go')}
  /** While everybody is behind the hut: the pots stand at the rail, and two boards lie before the door. */
  private tidy() {this.y.hut.step.lie();this.pots.position.set(5.0,0,-.55);this.pots.rotation.y=-.62}
  /** Before the first wall grandfather keeps between the hut and the pots. */
  private stand(i:0|1,x:number,z:number,yaw:number,dt:number) {const p=this.y.hut.at(x,0,z,w);return this.y.walk(i?this.y.joi:this.y.aron,p.x,p.z,yaw,dt,undefined,2.6,i&&!this.now?2.7:undefined)}
  /** To his place at the pot that is chosen. */
  private toPot(i:0|1,dt:number) {return this.stand(i,potX[this.colour]+spots[i].x,potZ+spots[i].z,spots[i].yaw,dt)}
  /** He is near enough to have his stick in his hands. */
  private near(i:0|1) {const p=(i?this.y.joi:this.y.aron).root.position, o=this.y.hut.top.position;return Math.hypot(p.x-o.x-potX[this.colour]-spots[i].x,p.z-o.z-potZ-spots[i].z)<.5}
  private act(i:0|1,dt:number,power:number) {
    const {y}=this, r=this.rollers[i], m=i?y.joi:y.aron, [right,left]=r.hands(y), look=y.hut.at(r.tip.x,r.tip.y,r.tip.z,this.look)
    // The roller waits in the pot until he is there. The stick takes two hands.
    const p=m.root.position, from=(g:typeof right)=>Math.hypot(g.at.x-p.x,g.at.z-p.z), near=!r.down&&(i?Math.max(from(right),from(left))<1.02:from(right)<.62), paints=!!i&&this.stage==='paint'
    // He bends down to the pot.
    const dips=i&&!r.down?clamp(.6-r.tip.y,0,.32):0
    m.step(dt,{hands:near?[right,left]:[undefined,undefined],look,lean:paints?.17:.06+.45*dips,crouch:i?dips*1.6:clamp((.55-r.tip.y)*.8,0,.35),effort:.25*power})
  }
  private readonly look=new T.Vector3()
  /** One view for each wall: five metres before it, twenty degrees to the side that is painted first. */
  private lens(dt:number) {
    // The choice of colour is seen from over the rail: three open pots, their faces above them, and under them bare floor for the sign.
    if(this.stage==='pick'||this.stage==='dip'){this.y.orbit(195,5.4,1.55,-1.39,.52,2.43,55,dt,1.1);return}
    // While they put the rollers down it goes on to the gable with the pole.
    if(this.stage==='end'){this.y.orbit(200,9.6,3.6,0,2.35,.5,42,dt,1.25);return}
    const wall=this.wall, side=90-90*wall.side, s=Math.sin(wall.yaw), c=Math.cos(wall.yaw), aim=wall.out, off=view.aside, east=!wall.side, far=wall.out+(east?view.near:view.far)
    // Before the eastern wall it stands inside the mast of the crane.
    this.y.orbit(side+Math.atan2(off,far)*180/Math.PI,Math.hypot(off,far),view.up,s*aim+c*view.ahead,view.look,c*aim-s*view.ahead,view.fov+(east?4:0),dt,1.3)
  }
  /** Every frame, from the first picture to the last: the coat goes along with the walls. */
  tick(dt:number) {
    // A coat keeps only the last strokes while no picture is drawn. So a wall that is done is laid whole until a picture has shown it.
    for(const k of order)if(this.owed[k]) {
      if(this.owed[k]>1&&this.shown)this.owed[k]=0
      else {this.fill(this.y.hut.walls[k],9);this.owed[k]=2}
    }
    this.shown=false
    this.coat.update(dt);this.wet.update(dt)
  }
  whole() {
    this.tint.set(paints[this.colour])
    this.owed.fill(1)
    for(const wall of this.y.hut.walls)this.fill(wall,9)
    this.tidy();this.pots.visible=true;for(const r of this.rollers)r.tool.root.visible=false
  }
  dispose() {this.coat.dispose();this.shine.dispose();this.thread.geometry.dispose();this.thread.material.dispose();this.pots.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})}
}
/** Where the lens stands before a wall: metres before its boards, to the side, over the floor, and what it looks at. */
const view={far:4.7,near:4.2,aside:1.71,up:1.65,ahead:.12,look:1.28,fov:50} as const
