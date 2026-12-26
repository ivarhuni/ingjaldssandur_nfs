import * as T from 'three'
import { Make, type Shelf } from './missions/kassabill/kit'
import { LooseBoards, SawHeap } from './joiner-bits'
import type { JoinerSound } from './joiner-sound'
import type { Mate, Mind } from './joiner-men'
import type { Board, Timber } from './joiner-wood'

// A beam on two trestles and a long saw with a handle at each end. One pulls,
// the other pulls back. It cuts exactly where it is set down: the beam becomes
// two boards with a strip of wood between them that gets lower with every
// stroke, the free end begins to hang, and it drops. Below every cut lies a heap
// of sawdust that has grown with it.
//
//   const saw=new SawBench(timber,shelf,{x,z,floor,yaw,marks:[1.28,.8]},(board,hard)=>noise.board(..)); root.add(saw.root)
//   saw.pull(dt,hold)                             somebody holds on: 0 to 1
//   saw.update(dt,noise); if(saw.fallen) ...      the piece that has just come off; saw.cuts counts them
//   saw.man(0,aron,dt); saw.man(1,joi,dt)         one at each handle
// It goes from mark to mark by itself, metres from the beam's middle, the outermost first.

export interface SawPlace {x:number,z:number,floor:number,/** The beam runs along local x. */ yaw:number,beam?:readonly [number,number,number],marks:readonly number[],/** Where the trestles stand, metres from its middle. */ trestles?:readonly number[],kind?:'pine'|'larch'|'driftwood',seed?:number}
const v=new T.Vector3(), w=new T.Vector3(), q=new T.Quaternion(), up=new T.Vector3(0,1,0)
export const benchHigh=.38
const kerf=.012, reach=.34

export class SawBench {
  readonly root=new T.Group()
  readonly blade=new T.Group()
  readonly heaps:readonly SawHeap[]
  readonly loose:LooseBoards
  beam:Board
  private web?:Board
  private rest?:Board
  /** Metres from the beam's middle to the blade, how deep it is in the wood, strokes a second, and where it is in its stroke. */
  at=0
  depth=0
  rate=0
  phase=0
  speed=0
  cuts=0
  /** The piece that came off in this frame. */
  fallen?:Board
  dust?:(x:number,y:number,z:number,vx:number,vy:number,vz:number,much:number)=>void
  private readonly turn=new T.Quaternion()
  private readonly high:number
  private up=0
  private sway=0
  private swayV=0
  constructor(private readonly timber:Timber,shelf:Shelf,readonly place:SawPlace,heard:(b:Board,hard:number)=>void) {
    const {x,z,floor,yaw,beam=[4.6,.27,.25],trestles=[-1.5,.28],kind='pine',seed=5}=place
    this.root.name='Saw bench'
    this.turn.setFromAxisAngle(up,yaw)
    this.right=this.half=beam[0]/2
    this.high=floor+benchHigh+beam[1]/2
    this.beam=timber.board({size:beam,kind,seed})
    this.beam.log.y*=.35
    this.beam.at.set(x,this.high,z);this.beam.turn.copy(this.turn);this.beam.moved()
    // Two trestles of boards, standing on splayed legs.
    for(const cx of trestles) {
      const set=(size:[number,number,number],at:[number,number,number],turn:[number,number,number])=>{const b=timber.board({size,kind:'larch'});b.at.set(...at).applyQuaternion(this.turn);b.at.x+=x;b.at.y+=floor;b.at.z+=z;b.turn.copy(this.turn).multiply(q.setFromEuler(new T.Euler(...turn,'YXZ')));b.moved()}
      set([1.0,.12,.12],[cx,benchHigh-.06,0],[0,Math.PI/2,0])
      for(const a of [-1,1])for(const b of [-1,1])set([benchHigh+.08,.09,.05],[cx+b*.11,benchHigh/2-.06,a*.38],[0,Math.PI/2,Math.PI/2+a*-.16])
    }
    // The saw: a long belly of steel, dull from use so that it is light under any sky, big teeth, two upright handles.
    const m=new Make(shelf), teeth=34, long=1.86
    m.sheet('coat',24,1,(u,t)=>[-.0022,(t-.5)*(.15+.05*Math.sin(Math.PI*u))+.02*Math.sin(Math.PI*u)*(t<.5?-1:0),(u-.5)*long],0xa9b3ba)
    m.sheet('coat',24,1,(u,t)=>[.0022,(.5-t)*(.15+.05*Math.sin(Math.PI*u))+.02*Math.sin(Math.PI*u)*(t>.5?-1:0),(u-.5)*long],0xa9b3ba)
    for(let i=0;i<teeth;i++){const u=(i+.5)/teeth, y=-(.075+.045*Math.sin(Math.PI*u));m.add('coat',new T.ConeGeometry(.024,.04,4),{at:[0,y-.012,(u-.5)*long],turn:[Math.PI,0,0],tint:0xd3dbe0})}
    for(const s of [-1,1]){m.bar('planks',.021,[0,-.08,s*(long/2+.02)],[0,.25,s*(long/2+.02)],0xd51c29,.017);m.ball('planks',[.026,.022,.026],[0,.26,s*(long/2+.02)],0xd51c29);m.box('metal',[.02,.09,.05],[0,.0,s*(long/2-.01)],0x8a949b)}
    m.done('Two-man saw',this.blade)
    this.root.add(this.blade)
    this.loose=new LooseBoards(()=>floor,heard)
    this.heaps=place.marks.map(at=>{const h=new SawHeap();this.world(at,0,.10,h.mesh.position).setY(floor);this.root.add(h.mesh);return h})
    this.at=place.marks[0]
  }
  /** A place on the beam: along it, up from its middle, across. */
  world(x:number,y:number,z:number,out=new T.Vector3()) {return out.set(x,y,z).applyQuaternion(this.turn).add(w.set(this.place.x,this.high,this.place.z))}
  get cutting() {return !!this.web}
  /** 1: all wood. 0: through. */
  get left() {return 1-this.depth}
  /** Where the beam ends now, from where its middle was. */
  private right=0
  private half=0
  /** The mark that is to be cut now. */
  get mark() {return this.place.marks[Math.min(this.cuts,this.place.marks.length-1)]}
  /** Every mark is cut through. */
  get done() {return this.cuts>=this.place.marks.length}
  /** Somebody keeps pulling, 0 to 1. It begins once the blade stands over its mark, and runs out within a third of a second. */
  pull(dt:number,hold:number) {
    const goal=this.done||!this.cutting&&Math.abs(this.at-this.mark)>.01?0:1.15*Math.min(1,hold)
    this.rate+=(goal-this.rate)*(1-Math.exp(-dt*(this.rate>goal?9:3.4)))
  }
  private begin() {
    const from=this.at+this.half, high=this.beam.size.y
    const rest=this.beam.saw(from,kerf)
    if(!rest)return
    this.rest=rest
    const web=this.timber.board({size:[kerf+.004,high,this.beam.size.z],seed:1});web.kind=rest.kind
    web.log.copy(this.beam.log).setX(this.beam.log.x+this.beam.size.x/2+kerf/2);web.turn.copy(this.turn)
    this.web=web
  }
  update(dt:number,sound?:JoinerSound) {
    this.fallen=undefined
    const high=this.beam.size.y, going=this.rate>.04
    let v0=0
    // Between two cuts the blade is lifted over to the next mark.
    const off=this.cutting?0:this.mark-this.at
    if(!this.cutting)this.at+=Math.sign(off)*Math.min(Math.abs(off),dt*.75)
    this.up+=((Math.abs(off)>.02||this.done?.14:0)-this.up)*(1-Math.exp(-dt*7))
    if(going) {
      this.phase+=this.rate*dt
      v0=Math.cos(this.phase*Math.PI*2)*reach*Math.PI*2*this.rate
      if(!this.cutting&&!this.done&&Math.abs(v0)>.2)this.begin()
      if(this.web)this.depth=Math.min(1,this.depth+Math.abs(v0)*dt*.21)
    }
    this.speed=v0
    // The blade follows the hands, flexes at the turn and rides in its own cut.
    const z=Math.sin(this.phase*Math.PI*2)*reach, top=high/2-this.depth*high+this.up
    this.swayV+=(-this.sway*420-this.swayV*7+(going?Math.sin(this.phase*Math.PI*4)*4:0))*dt;this.sway+=this.swayV*dt
    this.blade.position.copy(this.world(this.at,top+.115+(this.web?0:.02),z));this.blade.quaternion.copy(this.turn).multiply(q.setFromEuler(new T.Euler(z*.05*Math.sin(this.phase*6.283),this.sway*.1,this.sway*.25)))
    if(this.web&&this.rest) {
      const h=Math.max(.001,high*(1-this.depth)), hang=.085*this.depth**3
      this.web.size.y=h;this.web.log.y=this.beam.log.y-high/2+h/2;this.web.at.copy(this.world(this.at,-high/2+h/2,0));this.web.moved()
      // The free end hangs from the last wood.
      const long=this.rest.size.x, c=Math.cos(hang), s=Math.sin(hang)
      this.rest.at.copy(this.world(this.at+kerf/2+c*long/2+s*high/2,-high/2-s*long/2+c*high/2,0));this.rest.turn.copy(this.turn).multiply(q.setFromAxisAngle(v.set(0,0,1),-hang));this.rest.moved()
      this.spew(dt)
      if(this.depth>=.985)this.fall(sound)
    }
    this.loose.update(dt)
    sound?.saw(this.speed*(this.web?1:.4))
  }
  /** Sawdust falls out of both ends of the cut. */
  private spew(dt:number) {
    const much=Math.abs(this.speed)*dt
    if(much<=0)return
    this.heaps[this.cuts].grow(much*3.4)
    if(!this.dust)return
    const side=Math.sign(this.speed), half=this.beam.size.z/2
    this.world(this.at,this.beam.size.y/2-this.depth*this.beam.size.y,side*half,v);w.set(0,.1,side*(.3+Math.abs(this.speed)*.25)).applyQuaternion(this.turn);this.dust(v.x,v.y,v.z,w.x,w.y,w.z,much)
  }
  private fall(sound?:JoinerSound) {
    const piece=this.rest!
    this.web!.gone();this.web=undefined;this.rest=undefined
    this.right=this.at-kerf/2;this.depth=0;this.cuts++;this.rate=0
    sound?.board(piece.size.x,1)
    // It tumbles a little to one side, the next one to the other.
    const side=this.cuts%2?1:-1
    v.set(0,0,1).applyQuaternion(this.turn);w.set(.35,0,.62*side).applyQuaternion(this.turn)
    this.loose.drop(piece,w.x,0,w.z,-v.x*1.6,1.5*side,-v.z*1.6)
    this.fallen=piece
  }
  /** As it lies there when every mark has been cut in another visit. */
  finish() {
    const {marks,floor}=this.place, pieces:Board[]=[]
    for(const at of marks.slice(this.cuts)) {
      const piece=this.beam.saw(at+this.half,kerf)
      if(!piece)continue
      const side=this.cuts%2?-1:1
      this.world(at+kerf/2+piece.size.x/2+.1,0,.24*side,piece.at).setY(floor+piece.size.y/2);piece.turn.copy(this.turn).multiply(q.setFromAxisAngle(up,.42*side));pieces.push(piece)
      this.heaps[this.cuts].grow(16);this.cuts++;this.right=at-kerf/2;this.at=at
    }
    return pieces
  }
  /** Where the two of them stand and hold on. i 0 is on the +z side of the beam. mind: when nobody pulls. */
  man(i:0|1,mate:Mate,dt:number,mind:Mind='work') {
    const s=i?-1:1, z=Math.sin(this.phase*Math.PI*2)*s, child=mate.hero.who==='aron', by=child?-.04:.06, hold=this.blade.localToWorld(v.set(0,by,s*.95).clone()), low=this.blade.localToWorld(w.set(0,by+.11,s*.95).clone())
    this.world(this.at-.03,0,s*(child?1.30:1.42),mate.root.position);mate.root.position.y=this.place.floor
    mate.root.rotation.set(0,Math.atan2(-s*Math.sin(this.place.yaw),-s*Math.cos(this.place.yaw)),0)
    const work=Math.min(1,this.rate/1.15)
    mate.step(dt,{hands:mind==='cheer'?[undefined,undefined]:[{at:hold,along:up},{at:low,along:up}],look:this.blade.position,lean:(child?.24-.24*z:.42-.28*z),fore:-z*(child?.13:.08),crouch:child?.05:.80+.15*z*work,mind,effort:.6*work})
  }
  dispose() {for(const h of this.heaps)h.dispose()}
}
