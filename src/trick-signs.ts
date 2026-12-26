import * as T from 'three'
import { activeGraphics } from './graphics'
import { roundTheStunt } from './open-track'
import { trickBeat, trickPlaces, trickSide, type TrickMark, type TrickPlace } from './race-tricks'
import type { SceneState } from './replay'
import { posePieceAt } from './set-piece-director'
import { makePiecePose } from './set-piece'
import type { SkyLight } from './sky'
import { terrainFor } from './terrain-height'
import { toyCar } from './toy-car'
import { trickPose, type TrickFrame } from './trick-pose'
import { makeTrackFrame } from './tracks'
import type { Track, TrackFrame } from './types'
import { bar, standing, Yard, yardMesh, type P3 } from './yard-kit'
import { bulb, flood, lights, mast } from './yard-parts'
import { carrySkins, yardMaterial } from './yard-material'
import { trickHalf } from './trick-deck'

// How it is done, without a word. Before each great place two gantries hold up
// a toy of the very car that is coming, as big as a van, and it does the move
// over and over in the beat of the road: one, two, three, now. Three bars across
// the road light up on the way to the arch where it is done. The button to press
// is on the glass, and nowhere else.

const beatSeconds = .52, moveSeconds = 1.25, restSeconds = .55, round = 3*beatSeconds+moveSeconds+restSeconds
const amber = new T.Color(0xffb21a), hot = new T.Color(0xffffff), go = new T.Color(0x46ff8a), dim = new T.Color(0x3a2c10)

interface Sign { readonly toy:T.Mesh, readonly home:T.Matrix4 }
interface Beat { readonly station:number, /** Painted on the road, right under the lens. */ readonly flat:boolean, readonly mesh:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial> }
interface Stand {
  readonly place:TrickPlace, readonly root:T.Group, readonly signs:Sign[], readonly beats:Beat[]
  readonly flash:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  /** One, two, three, now, on both gantries. */
  readonly count?:T.InstancedMesh
  readonly spots:readonly T.Vector3[]
}
export interface SignSeat { readonly root:T.Object3D, readonly tall:boolean }

export const gantries = [84,34] as const

export class TrickSigns {
  readonly root = new T.Group()
  private readonly stands:Stand[] = []
  private readonly pose:TrickFrame = {lift:0,yaw:0,roll:0,pitch:0}
  private readonly turned = new T.Matrix4()
  private readonly angles = new T.Euler()
  private readonly about = new T.Vector3()
  private readonly one = new T.Vector3(1,1,1)
  private readonly spin = new T.Quaternion()
  private readonly at = makeTrackFrame()
  private readonly shade = new T.Color()
  private readonly mark:{style:TrickPlace['style'],grade:TrickMark['grade'],side:TrickMark['side'],flair:TrickMark['flair'],from:number,to:number} = {style:'helix',grade:2,side:1,flair:0,from:0,to:1}
  private clock = 0
  private until = Infinity
  private lap = 0
  private rank = Infinity

  constructor(private readonly track:Track, light:SkyLight, winter:boolean, seats:readonly SignSeat[]) {
    this.root.name = 'How the trick is done'
    const places = trickPlaces(track), land = places.length ? terrainFor(track) : undefined
    if(!places.length) return
    const enamel = new T.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:.18,envMapIntensity:1.1})
    enamel.name = 'Tin toy'
    const toys = seats.map(({root})=>toyCar(root)), built = yardMaterial({light,winter}), ground = land!, half = trickHalf(track), fine = activeGraphics().model!=='low'
    const lamp = () => { const m = new T.MeshBasicMaterial({color:dim,fog:true}); m.name = 'Beat lamp'; return m }
    for(const place of places) {
      const root = new T.Group(), yard = new Yard(Math.round(place.sweet),fine), signs:Sign[] = []
      root.name = place.id+' · signs'
      const count = seats.length>1 ? undefined : new T.InstancedMesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({fog:true}),4*gantries.length)
      if(count) { count.name = 'One, two, three, now'; count.frustumCulled = false; root.add(count) }
      for(const [g,back] of gantries.entries()) {
        const station = place.spec.start-back, frame = track.at(station,makeTrackFrame())
        this.gantry(yard,frame,half,(x,z)=>ground.height(x,z),seats.length)
        if(count) for(let k=0;k<4;k++) {
          const size = k===3 ? 1.12 : .66, high = k===3 ? 11.35 : 6.95+1.48*k
          count.setMatrixAt(4*g+k,basis(frame).setPosition(new T.Vector3().copy(frame.position).addScaledVector(flat(frame),7).addScaledVector(frame.forward,-.40).setY(frame.position.y+high)).scale(this.one.setScalar(size)))
          count.setColorAt(4*g+k,dim)
        }
        toys.forEach((geometry,i)=>{
          const x = seats.length>1 ? (i ? 5.2 : -5.2) : 0, toy = new T.Mesh(geometry,enamel)
          const home = basis(frame).setPosition(new T.Vector3().copy(frame.position).addScaledVector(flat(frame),x).setY(frame.position.y+(seats[i].tall ? 7.7 : 8.5)))
          toy.name = 'The very car'
          toy.matrixAutoUpdate = toy.castShadow = false
          toy.matrix.copy(home)
          root.add(toy)
          signs.push({toy,home})
        })
      }
      const geometry = yard.geometry(), mesh = carrySkins(yardMesh(geometry,built,60))
      mesh.name = 'Gantries'
      root.add(mesh)

      // The three bars: three blocks, two, and one right across.
      const beats = place.bars.map((station,k):Beat=>{
        // Over the river there is no road to paint: the beat hangs in the air as a hoop to fly through.
        const flat = place.style!=='cod' || station<=place.spec.start+.235*place.spec.span
        const strip = new T.Mesh(flat ? this.strip(station,half,3-k,1.5) : this.hoop(station,half),lamp())
        strip.name = 'Bar '+(k+1)
        root.add(strip)
        return {station,flat,mesh:strip}
      })
      const deck = this.deck(place.sweet,0), arch = new T.Mesh(new T.TorusGeometry(half+(place.style==='helix' ? 2.6 : 1.5),place.style==='cod' ? .30 : .24,8,56,Math.PI),lamp())
      arch.matrixAutoUpdate = false
      arch.matrix.copy(deck)
      arch.name = 'The flash'
      root.add(arch)
      this.root.add(root)
      const spots = [place.call,place.spec.start,place.sweet,place.out].map(d=>track.at(d).position.clone())
      this.stands.push({place,root,signs,beats,flash:arch,count,spots})
    }
    // The toys too, 38,000 triangles each: a lens that looks elsewhere draws none of them.
    this.root.traverse(node=>{ if(node instanceof T.Mesh) node.frustumCulled = true })
  }

  /** The road's own frame at a station, on the piece, as a matrix: x right, y up, z backwards. */
  private deck(station:number, lane:number, frame:TrackFrame = this.at) {
    this.track.at(station,frame)
    posePieceAt(this.track,station,lane,40,frame,makePiecePose())
    return basis(frame,true).setPosition(frame.position)
  }

  /** A bar of blocks across the road, laid on whatever the road does there. */
  private strip(station:number, half:number, blocks:number, long:number) {
    const position:number[] = [], index:number[] = [], v = new T.Vector3(), wide = 2*half-1.6, gap = 1.5
    const one = (wide-gap*(blocks-1))/blocks, under = .05
    const m = [-long/2,0,long/2].map(s=>this.deck(station+s,0))
    for(let b=0;b<blocks;b++) {
      const l = -wide/2+b*(one+gap)
      for(let s=0;s<2;s++) {
        const first = position.length/3
        for(const [x,k] of [[l,s],[l+one,s],[l+one,s+1],[l,s+1]] as const) { v.set(x,under,0).applyMatrix4(m[k]); position.push(v.x,v.y,v.z) }
        index.push(first,first+1,first+2,first,first+2,first+3,first,first+2,first+1,first,first+3,first+2)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(position,3))
    g.setIndex(index)
    g.computeBoundingSphere()
    return g
  }

  /** Round the way through the air, open below. */
  private hoop(station:number, half:number) {
    const g = new T.TorusGeometry(half+1.1,.36,8,56,Math.PI*1.44)
    g.rotateZ(-Math.PI*.22)
    g.translate(0,1.2,0)
    g.applyMatrix4(this.deck(station,0))
    g.computeBoundingSphere()
    return g
  }

  private gantry(y:Yard, frame:TrackFrame, half:number, ground:(x:number,z:number)=>number, seats:number) {
    y.space = standing(frame.position,frame.right)
    const v = new T.Vector3(), foot = (x:number) => { y.space.point(x,0,0,v); return ground(v.x,v.z)-frame.position.y }
    const span = half+2.6, low = 13.2, vermilion = 0xe5452a, ink = 0x1a2331
    for(const side of [-1,1]) {
      const x = side*span, f = foot(x)
      y.skin('concrete')
      y.box([x,f-.05,0],[1.5,.9,1.9],'b')
      mast(y,x,0,f+.35,low+1.6,{w:.8,taper:1,first:vermilion,second:ink})
      flood(y,[x-side*.5,5.6,-.4],1,lights.white,2.4)
      bulb(y,[x,low+1.9,0],.18,lights.red,4)
    }
    for(const h of [low,low+1.2]) for(const s of [-.4,.4]) {
      y.skin('oxide',{paint:vermilion,wear:.06})
      y.member([-span,h,s],[span,h,s],bar(.15,.15),{caps:false})
    }
    const n = 14, at = (i:number) => -span+2*span*i/n
    y.skin('oxide',{paint:0xaeb7ba,wear:.08})
    for(let i=0;i<n;i++) for(const s of [-.4,.4]) y.tube([at(i),i%2 ? low+1.2 : low,s],[at(i+1),i%2 ? low : low+1.2,s],.045,y.detail ? 5 : 3)
    // A hoop of lamps round every toy, and the spit it turns on.
    const middles = seats>1 ? [-5.2,5.2] : [0]
    for(const m of middles) {
      const c = 9.0, r = seats>1 ? 3.7 : 4.0, P = (t:number,q:number):P3 => [m+q*Math.cos(t),c+q*Math.sin(t),.2]
      y.skin('oxide',{paint:0xf2b01a,wear:.05})
      y.pipe(Array.from({length:33},(_,k)=>P(2*Math.PI*k/32,r)),.13,y.detail ? 7 : 4)
      for(let k=0;k<28;k++) bulb(y,P(2*Math.PI*(k+.5)/28,r+.02),.11,k%2 ? lights.bulb : 0xffeebe,4.2,.02+.96*(k/28))
      y.skin('zinc',{tone:.6})
      for(const t of [1.15,Math.PI-1.15]) y.tube(P(t,r),[m+r*Math.cos(t),low,0],.05,5)
      y.tube([m,c+r,.2],[m,low,0],.07,6)
    }
    if(seats===1) {
      // One, two, three, now: four lamps on the other side.
      y.skin('oxide',{paint:ink,wear:.06})
      y.box([7.0,9.4,-.2],[3.6,6.6,.3])
      for(const o of [-1.2,1.2]) y.tube([7+o,12.7,-.2],[7+o,low,0],.05,5)
    }
  }

  update(dt:number, scene:SceneState, second:SceneState|undefined, motion:boolean) {
    if(!this.stands.length) return
    this.clock = (this.clock+dt)%(round*100)
    for(let s=0;s<this.stands.length;s++) {
      const stand = this.stands[s]
      stand.root.visible = this.close(stand,scene) || !!second && this.close(stand,second)
      if(!stand.root.visible) continue
      const {place} = stand
      // Whoever is on the way there and nearest to the flash conducts.
      this.until = this.rank = Infinity
      this.lap = 0
      this.conduct(place,scene)
      if(second) this.conduct(place,second)
      const {until,lap,mark} = this
      const t = motion ? this.clock%round : 3*beatSeconds+.45, move = (t-3*beatSeconds)/moveSeconds, side = trickSide(place,lap)
      mark.style = place.style
      mark.side = side
      trickPose(mark,move,this.pose)
      const press = t>3*beatSeconds-.05 && t<3*beatSeconds+.32 ? 1 : 0, tick = t<3*beatSeconds ? Math.max(0,1-(t%beatSeconds)/.18) : 0
      for(const {toy,home} of stand.signs) {
        this.angles.set(this.pose.pitch,this.pose.yaw,this.pose.roll,'YXZ')
        this.spin.setFromEuler(this.angles)
        // It turns about its own middle.
        toy.matrix.copy(home)
        this.turned.compose(this.about.set(0,.72*1.45+.22*this.pose.lift,0),this.spin,this.one.setScalar(1.45))
        toy.matrix.multiply(this.turned).multiply(this.turned.makeTranslation(0,-.72,0))
        toy.matrixWorldNeedsUpdate = true
      }
      if(stand.count) {
        for(let i=0;i<8;i++) {
          const k = i%4, on = k===3 ? press : t>=k*beatSeconds && t<3*beatSeconds+.32, fresh = k<3 ? Math.max(0,1-(t-k*beatSeconds)/.2) : 1
          stand.count.setColorAt(i,this.shade.copy(on ? k===3 ? go : amber : dim).multiplyScalar(on ? 2+1.6*Math.min(1,fresh) : .8))
        }
        stand.count.instanceColor!.needsUpdate = true
      }
      // Nobody on the way there: the stand rests.
      const beatAt = Number.isFinite(until) ? until/trickBeat : 99
      for(let k=0;k<3;k++) {
        // Lit from just before the wheels are there, until the flash is past.
        const lit = until<(3-k)*trickBeat+5 && until>-4, fresh = lit ? Math.max(0,1-Math.abs(beatAt-(3-k))) : 0
        stand.beats[k].mesh.material.color.copy(dim).lerp(amber,lit ? 1 : .75+.25*tick).lerp(hot,(stand.beats[k].flat ? 0 : .6)*fresh).multiplyScalar(lit ? stand.beats[k].flat ? 1.1+.35*fresh : 1.7+2.4*fresh : 1.05+.35*tick)
      }
      const now = until<11 && until>-14, wait = Math.max(0,1-Math.abs((((beatAt%1)+1)%1)-.0)*3)*(beatAt<3.4 && beatAt>0 ? 1 : 0)
      stand.flash.material.color.copy(amber).lerp(now ? go : hot,now ? 1 : wait*.5).multiplyScalar(now ? 4.5 : 1.15+1.4*wait)
    }
  }

  private close(stand:Stand, state:SceneState) {
    const {x,z} = this.track.at(state.player.distance,this.at).position
    for(let i=0;i<stand.spots.length;i++) if((stand.spots[i].x-x)**2+(stand.spots[i].z-z)**2<420*420) return true
    return false
  }
  private conduct(place:TrickPlace, state:SceneState) {
    // Whoever drives round it through the heath does no trick, and lights nothing for the one behind him.
    if(roundTheStunt(this.track,state.player)) return
    const {length} = this.track, n = Math.floor(state.player.distance/length), d = place.sweet-(state.player.distance-n*length)
    // The next one to come leads; whoever has just gone by only as long as nobody follows.
    const rank = d>-6 ? d : 1000-d
    if(d>-30 && rank<this.rank) { this.rank = rank; this.until = d; this.lap = n }
  }
  reset() {
    this.clock = 0
  }
}

const flat = (frame:TrackFrame) => new T.Vector3(frame.right.x,0,frame.right.z).normalize()
function basis({right,forward}:TrackFrame, tilted = false) {
  if(tilted) {
    const up = new T.Vector3().crossVectors(right,forward).normalize()
    return new T.Matrix4().makeBasis(right.clone(),up,forward.clone().negate())
  }
  const r = new T.Vector3(right.x,0,right.z).normalize(), up = new T.Vector3(0,1,0)
  return new T.Matrix4().makeBasis(r,up,new T.Vector3(-r.z,0,r.x))
}
