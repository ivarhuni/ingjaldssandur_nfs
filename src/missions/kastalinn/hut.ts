import * as T from 'three'
import { Timber, solid, solidWood, type Board, type Plank } from '../../joiner-wood'
import { Nails } from '../../joiner-bits'
import { libraryMaterial } from '../../material-library'
import { fastNormals } from '../../fast-normals'
import { dice, empty, Make, type Shelf } from '../kassabill/kit'
import { braceParts, deckParts, deep, door, poleFoot, poleOut, poleTop, railParts, ridge, roofParts, site, thick, wallParts, wide, high } from './boards'

// The hut on the old silo at Brekka: the silo, the floor with its rail, the
// crane that stands at its edge, four walls and the two halves of a roof. Every
// board has one place. The walls and the halves are solid pieces, the same ones
// that lie in the yard, go up on the rope, stand up and are painted.

export { boardsAt, deep, door, eaves, high, pane, poleFoot, poleOut, poleTop, ridge, site, wide } from './boards'
const upright=Math.PI/2, white=0xf4f1ea

export interface Wall {
  readonly mesh:T.Mesh
  /** Which way it looks: 0 east, 1 north, 2 west, 3 south, and the turn that brings its own frame there. */
  readonly side:number
  readonly yaw:number
  /** From the middle of the floor to its outside, and half its length. */
  readonly out:number
  readonly half:number
  /** How high it is in its middle, and at its ends. */
  readonly tall:number
}

// ---------- what lies on the floor board by board
interface Laid {readonly board:Board,readonly at:T.Vector3,readonly turn:T.Quaternion,readonly from:T.Vector3,readonly spun:T.Quaternion,readonly delay:number,home:boolean}
const v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), e=new T.Euler(), Y=new T.Vector3(0,1,0)
/** Boards that belong together. They lie where they belong, or go there one after the other from a pile. */
export class Boards {
  private readonly list:Laid[]=[]
  private age=0
  home=true
  constructor(private readonly timber:Timber,private readonly heard:(b:Board,at:T.Vector3)=>void,parts:readonly Plank[],private readonly at:T.Vector3,private readonly gap=0,private readonly long=.6) {
    parts.forEach((p,i)=>{
      const board=timber.board({size:[...p.size],kind:p.kind,tint:p.tint,coat:p.coat}), place=new T.Vector3(...p.at).add(at), turn=new T.Quaternion().setFromEuler(e.set(...((p.turn??[0,0,0]) as [number,number,number]),'YXZ'))
      board.at.copy(place);board.turn.copy(turn);board.show(false)
      this.list.push({board,at:place,turn,from:new T.Vector3(),spun:new T.Quaternion(),delay:(i+.8*Math.abs(Math.sin(i*7.9)))*gap,home:true})
    })
  }
  get many() {return this.list.length}
  /** All of them are where they belong. */
  lie() {for(const l of this.list){l.home=true;l.board.at.copy(l.at);l.board.turn.copy(l.turn);l.board.show(true).moved()}this.home=true}
  hide(from=0) {this.list.forEach((l,i)=>{if(i>=from)l.board.show(false)})}
  /** Off a pile that lies there, all along one way. */
  go(from:T.Vector3) {
    this.age=0;this.home=false
    for(const l of this.list){l.home=false;l.from.copy(from);l.from.y+=.1;l.spun.setFromEuler(e.set(upright,0,0,'YXZ'));l.board.show(false)}
  }
  /** Carried as one: the pile on the rope. */
  carry(at:T.Vector3,turn:T.Quaternion) {for(const l of this.list){l.board.at.copy(l.at).sub(this.at).applyQuaternion(turn).add(at);l.board.turn.copy(l.turn).premultiply(turn);l.board.moved()}}
  /** The share that has left the pile. */
  get gone() {return this.home?1:Math.min(1,this.age/Math.max(.01,(this.list.length-1)*this.gap))}
  update(dt:number) {
    if(this.home)return
    this.age+=dt
    let all=true
    for(const l of this.list) {
      if(l.home)continue
      const u=(this.age-l.delay)/this.long, b=l.board
      if(u<=0){all=false;continue}
      b.show(true)
      if(u>=1){l.home=true;b.at.copy(l.at);b.turn.copy(l.turn);b.moved();this.heard(b,l.at);continue}
      all=false
      const k=u*u*(3-2*u)
      b.at.lerpVectors(l.from,l.at,k);b.at.y+=Math.sin(Math.PI*u)*(.25+.10*l.from.distanceTo(l.at));b.turn.slerpQuaternions(l.spun,l.turn,k);b.moved()
    }
    if(all)this.home=true
  }
}

/** The sun stands in the west, so the ridge shades the eastern half and one roof looks like two kinds of wood.
    Both halves take the light nearly as a floor of boards does, and no shadow lies on them. s: 1 east, -1 west.
    The valley lets every solid thing receive shadows once it is built (shadows.ts), so that is said again before each draw. */
function lit(half:T.Mesh,s:number) {
  const n=half.geometry.getAttribute('normal') as T.BufferAttribute
  for(let i=0;i<n.count;i++) {
    v.fromBufferAttribute(n,i)
    if(v.y>.6&&v.x*s>.2){v.x*=.06;v.normalize();n.setXYZ(i,v.x,v.y,v.z)}
    // The edge of a board that lies under the next one is seen from the gable only, and there it is dark.
    else if(v.y>.2&&v.x*s<-.3)n.setXYZ(i,0,-1,0)
  }
  half.receiveShadow=false;half.onBeforeRender=()=>{half.receiveShadow=false}
  return half
}
export class Hut {
  readonly root=new T.Group()
  /** The middle of the floor: everything of the hut hangs here. */
  readonly top=new T.Group()
  readonly timber=new Timber(260)
  readonly nails=new Nails(40)
  /** East, north, west, south: the order in which they stand up. */
  readonly walls:readonly Wall[]
  readonly roof:readonly [east:T.Group,west:T.Group]
  readonly crane:Crane
  readonly deck:Boards
  readonly braces:Boards
  readonly rail:Boards
  /** Two boards before the door, to sit on. */
  readonly step:Boards
  /** The ground at the foot of the silo, and the floor on top. */
  readonly y:number
  readonly floor:number
  landed?:(b:Board,at:T.Vector3)=>void
  private readonly paper=solidWood(.3)
  private readonly wood=solidWood()
  constructor(ground:(x:number,z:number)=>number,shelf:Shelf) {
    this.root.name='Hut on the silo'
    this.y=ground(site.x,site.z);this.floor=this.y+site.high+.22
    this.top.name='Hut';this.top.position.set(site.x,this.floor,site.z)
    this.walls=[0,1,2,3].map(side=>{
      const gable=side%2===1, mesh=solid(wallParts(side),this.paper,'Wall '+['east','north','west','south'][side],side+3), out=gable?deep:wide, yaw=upright*(side+1)
      // From its own frame into the hut's.
      mesh.geometry.applyMatrix4(new T.Matrix4().makeRotationY(yaw).multiply(new T.Matrix4().makeTranslation(0,0,out)))
      this.top.add(mesh)
      return {mesh,side,yaw,out,half:gable?wide:deep-thick,tall:gable?ridge-.05:high}
    })
    this.roof=[1,-1].map(s=>{
      const g=empty(s>0?'Roof, east':'Roof, west',this.top);g.add(lit(solid(roofParts(s as 1|-1),this.wood,'Roof boards',s+9),s));return g
    }) as [T.Group,T.Group]
    // The pole stands on the gable to the south and comes with the second half.
    const pole=new Make(shelf);pole.bar('paint',.027,[0,poleFoot,poleOut],[0,poleTop,poleOut],white,.019,14);pole.ball('paint',[.036,.036,.036],[0,poleTop+.025,poleOut],0xc9a24a);pole.done('Flagpole',this.roof[1])
    this.crane=new Crane(shelf,this.root,this.floor)
    const heard=(b:Board,at:T.Vector3)=>this.landed?.(b,at), at=this.top.position
    this.braces=new Boards(this.timber,heard,braceParts(),at,.03,.7)
    this.deck=new Boards(this.timber,heard,deckParts(),at,.085,.7)
    this.rail=new Boards(this.timber,heard,railParts(),at,.045,.7)
    this.step=new Boards(this.timber,heard,[0,1].map(i=>({size:[1.04,.11,.24] as const,at:[(door[0]+door[1])/2,.055+.111*i,deep+.165] as const,kind:'larch' as const})),at)
    this.root.add(this.timber.mesh,this.nails.mesh,this.top,silo(this.y,shelf))
  }
  /** The place of the paint: one coat over the four walls needs a finish of its own, and these meshes. */
  get faces() {return this.walls.map(w=>w.mesh)}
  /** A place of the hut in the world: x east, y up from the floor, z south. */
  at(x:number,y:number,z:number,out=new T.Vector3()) {return out.set(site.x+x,this.floor+y,site.z+z)}
  /** A place of a wall, in the hut's frame: along it, up, and out from its boards. */
  on(wall:Wall,x:number,y:number,out:number,to=new T.Vector3()) {const s=Math.sin(wall.yaw), c=Math.cos(wall.yaw), z=wall.out+out;return to.set(x*c+z*s,y,z*c-x*s)}
  /** Turned round its foot: 0 it stands, 1 it lies on the floor with its inside up. */
  stand(wall:Wall,down:number) {
    this.foot(wall,v);wall.mesh.visible=true
    wall.mesh.quaternion.setFromAxisAngle(this.along(wall,w),down*upright)
    wall.mesh.position.copy(v).sub(w.copy(v).applyQuaternion(wall.mesh.quaternion))
    // The frames of the door and the window stand out: it lies on them.
    if(wall.side===3)wall.mesh.position.y+=.0325*Math.sin(down*upright)
  }
  private foot(wall:Wall,to:T.Vector3) {return this.on(wall,0,0,0,to)}
  private along(wall:Wall,to:T.Vector3) {return to.set(Math.cos(wall.yaw),0,-Math.sin(wall.yaw))}
  /** Flat, its inside up, with its middle over a place in the hut's frame, turned about the upright by so much from where it lies when it has fallen outwards. */
  flat(wall:Wall,x:number,y:number,z:number,turn:number) {
    q.setFromAxisAngle(this.along(wall,w),upright).premultiply(q2.setFromAxisAngle(Y,turn))
    this.on(wall,0,wall.tall/2,0,v).applyQuaternion(q);wall.mesh.visible=true
    wall.mesh.quaternion.copy(q);wall.mesh.position.set(x,y,z).sub(v)
  }
  /** Nothing of the floor, or all of it. */
  floored(on:boolean) {for(const b of [this.braces,this.deck,this.rail])if(on)b.lie();else b.hide()}
  /** Nothing has been built yet: the silo as it stood for forty years. */
  bare() {this.floored(false);this.step.hide();for(const o of [...this.faces,...this.roof])o.visible=false}
  /** The walls stand, and the roof is on: as they are in the end. */
  whole() {this.floored(true);this.step.lie();for(const wall of this.walls){this.stand(wall,0);wall.mesh.visible=true}for(const r of this.roof){r.position.set(0,0,0);r.quaternion.identity();r.visible=true}}
  update(dt:number) {for(const b of [this.braces,this.deck,this.rail])b.update(dt);this.timber.flush()}
  dispose() {this.timber.dispose();this.nails.dispose();for(const m of [...this.faces,...this.roof.flatMap(r=>r.children.filter((o):o is T.Mesh=>o instanceof T.Mesh))])m.geometry.dispose();this.paper.dispose();this.wood.dispose()}
}
const q2=new T.Quaternion()

/** A mast at the eastern edge of the floor with an arm that swings: over the yard to fetch, over the floor to set down. */
export class Crane {
  static readonly mast=site.deck+.12
  static readonly reach=site.deck-.05
  static readonly arm=5.4
  readonly root=new T.Group()
  private readonly jib:T.Group
  private readonly wheels:T.Group[]=[]
  /** 0 over the yard, 1 over the middle of the floor. */
  swing=0
  constructor(shelf:Shelf,into:T.Object3D,floor:number) {
    this.root.name='Crane';this.root.position.set(site.x+Crane.mast,floor,site.z);into.add(this.root)
    const {arm,reach}=Crane, back=site.radius-Crane.mast, iron=0x39434a, m=new Make(shelf)
    m.bar('metal',.075,[0,-2.6,0],[0,arm+.65,0],iron,.06,16).bar('metal',.045,[back,-2.5,0],[0,-2.5,0],iron).bar('metal',.045,[back,-.42,0],[0,-.42,0],iron)
    m.ring('metal',.085,.02,[0,-.42,0],iron,[upright,0,0],18).ring('metal',.085,.02,[0,-2.5,0],iron,[upright,0,0],18)
    m.done('Mast',this.root)
    // The arm lies along its own +z.
    this.jib=empty('Arm of the crane',this.root)
    const a=new Make(shelf);a.bar('metal',.06,[0,arm+.16,-.35],[0,arm+.16,reach+.12],iron,.045,14).bar('metal',.018,[0,arm+.60,0],[0,arm+.20,reach-.25],iron).ring('metal',.10,.022,[0,arm+.16,0],iron,[upright,0,0],18)
    a.done('Arm',this.jib)
    for(const z of [.30,reach]) {
      const wheel=empty('Wheel',this.jib,0,arm,z), s=new Make(shelf);s.ring('metal',.125,.026,[0,0,0],0xc9a24a,[0,upright,0],28);for(let i=0;i<5;i++){const k=i/5*Math.PI*2;s.bar('metal',.014,[0,0,0],[0,Math.cos(k)*.12,Math.sin(k)*.12],0xc9a24a)}s.bar('metal',.03,[-.05,0,0],[.05,0,0],iron)
      s.done('Wheel of the rope',wheel);this.wheels.push(wheel)
    }
  }
  /** Turns the arm, and the wheels by so many metres of rope. */
  set(swing:number,rope:number) {this.swing=swing;this.jib.rotation.y=-swing*upright;for(const w of this.wheels)w.rotation.x=rope/.125;this.root.updateMatrixWorld(true)}
  /** Where the rope leaves the arm: at the mast, and at its end. */
  wheel(i:0|1,out=new T.Vector3()) {return this.jib.localToWorld(out.set(0,Crane.arm+(i?0:.12),i?Crane.reach+.125:.30))}
}

/** Forty years old: poured concrete with the marks of its shutters, iron hoops that weep rust, a ladder and a hatch at the foot. */
function silo(y:number,shelf:Shelf) {
  const g=new T.Group(), {radius:r,high:h}=site
  g.name='Old silo'
  g.position.set(site.x,y,site.z)
  const rings:T.Vector2[]=[]
  for(let i=0;i<=60;i++){const at=i/60*(h+1.2)-1.2, joint=Math.abs(((at+1.2)%1.25)-.02)<.14?-.018:0;rings.push(new T.Vector2(r+joint+(at<.3?.12:0),at))}
  rings.push(new T.Vector2(r-.22,h),new T.Vector2(r-.22,h-1.4))
  const wall=fastNormals(new T.LatheGeometry(rings,72)), p=wall.getAttribute('position') as T.BufferAttribute, uv=wall.getAttribute('uv') as T.BufferAttribute
  for(let i=0;i<p.count;i++)uv.setXY(i,uv.getX(i)*Math.round(2*Math.PI*r),p.getY(i))
  const colours=new Float32Array(p.count*3), roll=dice(9)
  for(let i=0;i<p.count;i++){const low=Math.max(0,1-(p.getY(i)+.2)/2.2), k=.93+.07*roll();colours[3*i]=k*(1-.34*low);colours[3*i+1]=k*(1-.24*low);colours[3*i+2]=k*(1-.36*low)}
  wall.setAttribute('color',new T.BufferAttribute(colours,3))
  // As light as the one that stands in the valley (kept-hut.ts).
  const concrete=libraryMaterial('concrete',{vertexColors:true,color:0xf3ecdf});concrete.name='Silo concrete';concrete.color.multiplyScalar(1.5)
  const m=new T.Mesh(wall,concrete);m.name='Silo wall';m.castShadow=m.receiveShadow=true;g.add(m)
  const make=new Make(shelf)
  for(const at of [1.3,3.7,6.1,8.5,10.9,13.2]){make.ring('metal',r+.03,.032,[0,at,0],0x8a5a3c,[upright,0,0],64);for(let k=0;k<4;k++){const a=k*upright+.4;make.box('metal',[.10,.10,.16],[Math.sin(a)*(r+.07),at,Math.cos(a)*(r+.07)],0x6f7a80,[0,a,0],.015)}}
  // The ladder on the west side, and the hatch the silage came out of.
  for(const s of [-1,1])make.bar('metal',.028,[-(r+.24),.2,s*.24],[-(r+.24),h-.2,s*.24],0x9aa6ad)
  for(let k=0;k<43;k++)make.bar('metal',.016,[-(r+.24),.5+k*.33,-.24],[-(r+.24),.5+k*.33,.24],0x9aa6ad)
  for(const k of [2,6,10,14])make.bar('metal',.02,[-r+.02,k,.24],[-(r+.24),k,.24],0x9aa6ad).bar('metal',.02,[-r+.02,k,-.24],[-(r+.24),k,-.24],0x9aa6ad)
  const a=Math.PI*.80, x=Math.sin(a), z=-Math.cos(a)
  // Five painted boards behind two irons.
  for(let k=-2;k<=2;k++){const o=k*.222;make.box('paint',[.206,1.35,.08],[x*(r+.06)+Math.cos(a)*o,1.05,z*(r+.06)+Math.sin(a)*o],k%2?0x5d8a75:0x648f7b,[0,Math.PI-a,0],.012)}
  for(const at of [.65,1.45])make.box('metal',[1.16,.10,.04],[x*(r+.13),at,z*(r+.13)],0x39434a,[0,Math.PI-a,0],.008)
  make.done('Ironwork',g)
  return g
}
