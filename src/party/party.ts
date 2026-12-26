import * as T from 'three'
import { lensFov } from '../arena-seats'
import { makeView, type View } from '../cutscene-camera'
import { heroPose, makeHeroes, type Hero, type HeroPair } from '../cutscene-actors'
import { Company, type Act, type Blocking, type CastId } from '../cutscene-cast'
import type { FieldContext } from '../field'
import { activeGraphics } from '../graphics'
import { tr } from '../i18n'
import { GlassKey } from '../glass'
import { Shelf } from '../missions/kassabill/kit'
import { lumps } from './lumps'
import { clearGround } from '../meadow-clear'
import type { MissionCut, Stand } from '../mission-cut'
import type { MissionHost } from '../mission-host'
import { turnViews } from '../mission-cut'
import { houseGap } from '../mission-ground'
import type { KitHouse } from '../mission-kit'
import type { LensTheatre } from '../mission-lens'
import { MissionMedal } from '../mission-medal'
import { openScenery } from '../open-scenery'
import { ShowDust } from '../show/show-dust'
import { skyDirection } from '../sky'
import type { StorySpeaker } from '../story-book'
import { terrainFor } from '../terrain-height'
import type { VehicleModel } from '../types'
import { Carry, over } from './carry'
import { Clearing } from './clearing'
import { Blanket, Cloth } from './cloth'
import type { Flavour, Win } from './flavours'
import { guestIds, lumma, makeGuest, type Guest, type GuestAt } from './guests'
import { beside, Bits, Heap, heaps, wig, type Landing } from './heap'
import { Holders } from './holders'
import { above, fallen, Lens, swung, under, ways } from './lens'
import { edge, falls, lay, Photo, print } from './photo'
import { emerges, great, lies, Play, tick, times, type PartyEvent, type Who } from './play'
import { apart, middle, resting, stances, Tumbler, type Stance } from './poses'
import { PartySound } from './sound'
import { valleyWay } from './outlook'
import { WindMen } from './wind-men'
import { callers, countId, counts, type Caller } from './words'

// Tollering. The neighbours stretch a woollen blanket, the two of them leap out
// of their machine into it, and whoever holds the key throws them: over the
// heads, over the roofs, over the whole valley. src/party/play.ts has the rules,
// this puts them into the world: people, wool, the one who has no business
// there, the heap beside the blanket, the photograph, the lens.

/** Metres from the ground to the hem in their fists. */
const hem=1.12
/** Whoever comes along lands behind the two of them, nearer the house than they are: nobody has to look for himself behind a tractor. */
const behind=.80
/** So much worse the ground may be for a heap on the right of the blanket: there the photograph covers nobody. */
const photoSide=3
/** Where they stand with it when it is all over: metres along x, on their way to a heap on this side. */
const tooLate=(side:number)=>side>0?1.05:-.45
/** Seconds before the two are in their heap that the neighbours have caught somebody else. */
const early=.62
const seated=/^(Jói|Aron Máni|Driver|Road crew · Aron|Rider)/
/** The two of them, wherever a mission has made them. */
const thrown=/^(Jói|Aron Máni|Road crew · Aron)/
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const {lerp,smoothstep}=T.MathUtils
const copy=(from:View,to:View)=>{to.eye.copy(from.eye);to.aim.copy(from.aim);to.fov=from.fov;return to}
/** How the great throw goes up, and how they come down from it: 0 to 1. */
const rising=(u:number)=>1-(1-clamp(u))**2.7
const falling=(t:number,secs:number)=>{const s=clamp((t-.42*(1-Math.exp(-t/.42)))/(secs-.42)), left=1-s;return 1-(.70*left*left+.30*left)}
/** The cloth opens and takes hold: whoever hangs under it goes on up for a moment, and swings. Metres, by seconds of the fall. */
const opens=.45, caught=.72
const jerk=(t:number)=>t<=caught?0:.95*Math.exp(-(t-caught)*3)*Math.sin((t-caught)*9)
/** The quiet end: a cup in one hand, and the other one waves. */
const calm=(['aron','joi'] as const).flatMap((who,k)=>[
  {who,t:-9,dur:1e6,do:'cup',face:'smile'},{who,t:.8+k*.9,dur:1.5,do:'wave',face:'grin'},{who,t:3.6,do:'glance',face:'grin'},{who,t:5.4,do:'glance',face:'smile'},
] as const)
/** Seconds of it before the page stands there. */
const calmly=5.6

export class Party {
  readonly root=new T.Group()
  /** Everything of the party stands in here: x to its right, -z towards the lens, y from its own ground. */
  readonly stage=new T.Group()
  readonly medal:MissionMedal
  private readonly heroes:HeroPair
  private readonly cast:Company
  private readonly dust:ShowDust
  private readonly shelf=new Shelf()
  private readonly cloth=new Cloth()
  private readonly blanket:Blanket
  private heap?:Landing
  /** The heap this party has brought along itself: its own to throw away. */
  private readonly brought?:Heap
  /** Where a mission's own heap hung before, and how it stood. */
  private lent?:{parent:T.Object3D|null,position:T.Vector3,quaternion:T.Quaternion,scale:T.Vector3,visible:boolean}
  private readonly bits?:Bits
  private readonly wigs:T.Group[]=[]
  private readonly guests:Guest[]=[]
  private readonly guestAt:GuestAt={at:new T.Vector3(),yaw:Math.PI,pitch:0,roll:0,loose:0,t:0}
  private guestIs:'away'|'come'|'in'|'air'|'caught'='away'
  private guestT=0
  private guestV=0
  private readonly guestFrom=new T.Vector3()
  /** Lummur that find somebody's head. */
  private readonly toppings:T.Object3D[]=[]
  private readonly carry?:Carry
  private readonly winds?:WindMen
  /** Mud on the two of them: 0 none, 1 nothing but eyes and teeth is left. */
  private readonly mud={value:0}
  /** The light of the camera on the two of them, by night: 1 in the picture that is taken, and gone at once. */
  private readonly flash={value:0}
  /** How far everything is turned round up there, and how many times this mission was celebrated before. */
  private turn=0
  private readonly first:number=0
  private readonly photo:Photo
  private wantsPhoto=false
  /** The medal in the sky, and on his chest. */
  private readonly sun:T.Object3D
  private readonly worn:T.Object3D
  private readonly own:{dispose():void}[]=[]
  private holders?:Holders
  private readonly tumblers=[new Tumbler(0),new Tumbler(1)] as const
  play:Play
  private lens=new Lens(1)
  private readonly light:T.Vector3
  private win?:Win
  private machine?:T.Object3D
  private card?:()=>void
  private carded=false
  private stand?:Stand
  private side:1|-1=1
  /** On which side of the blanket the heap is. */
  private heapSide:1|-1=1
  time=0
  private rest=0
  private readonly from:[T.Vector3,T.Vector3]=[new T.Vector3(),new T.Vector3()]
  private readonly spots:[T.Vector3,T.Vector3]=[new T.Vector3(),new T.Vector3()]
  private readonly faces:[T.Vector3,T.Vector3]=[new T.Vector3(),new T.Vector3()]
  private readonly fists:[T.Vector3,T.Vector3]=[new T.Vector3(),new T.Vector3()]
  private readonly risen:[boolean,boolean]=[false,false]
  private readonly begun=makeView()
  private readonly now=makeView()
  private blend=0
  private readonly signs:GlassKey[]=[]
  private readonly word?:HTMLElement
  private wordLeft=0
  private paging=0
  /** Which keys are down, and which have been let go once since it began. */
  private readonly keys=new Map<string,boolean>()
  private readonly quiet:boolean
  private readonly watchers:{path:Blocking,id:CastId}[]=[]

  constructor(private readonly ctx:FieldContext,private readonly house:KitHouse,private readonly flavour:Flavour,private readonly theatre:LensTheatre,
              private readonly cuts:MissionCut,layer?:HTMLElement,private readonly host?:MissionHost) {
    this.light=skyDirection(ctx.track,ctx.light)
    this.quiet=!!flavour.cocoa
    this.heroes=makeHeroes(flavour.suit)
    if(flavour.heap==='mud'||flavour.heap==='dung')muddy(this.heroes,this.mud,flavour.heap==='dung')
    // By night the photograph is taken as everybody takes it: with a flash.
    if(ctx.light==='aurora')flashed(this.heroes,this.flash)
    this.cast=new Company(flavour.crew,(x,z)=>this.ground(x,z))
    this.dust=new ShowDust(heaps[flavour.heap].dust,activeGraphics().shader==='high')
    this.blanket=new Blanket(this.cloth,flavour)
    this.root.name='Celebration'
    this.stage.name='Tollering'
    this.stage.add(this.heroes.root,this.cast.root,this.blanket.mesh)
    this.root.add(this.stage,this.dust.mesh)
    ctx.root.add(this.root)
    this.medal=new MissionMedal({enamel:flavour.enamel,ribbon:flavour.ribbon,picture:house.picture})
    this.medal.root.visible=false
    this.sun=this.medal.twin(true)
    this.worn=this.medal.twin()
    this.photo=new Photo()
    theatre.shelf.add(this.photo.root)
    if(this.quiet)theatre.shelf.add(this.medal.root)
    else {
      const {shelf,stage}=this, keep=<X extends {dispose():void}>(x:X)=>{this.own.push(x);return x}
      this.photo.corner.add(this.medal.root)
      this.heap=this.brought=new Heap(flavour.heap,shelf)
      this.bits=new Bits(flavour.heap)
      this.carry=new Carry(flavour.carry,shelf,flavour)
      stage.add(this.brought.root,this.bits.mesh,this.carry.root,this.sun)
      for(const who of ['aron','joi'] as const) {
        const w=wig(flavour.heap,who,shelf,keep)
        this.heroes[who].rig.getObjectByName('Head')!.add(w)
        this.wigs.push(w)
      }
      const chest=this.heroes.aron.rig.getObjectByName('Body')!, neck=this.heroes.aron.rig.getObjectByName('Head')!.position.y
      this.worn.position.set(0,neck-17,13.5)
      this.worn.scale.setScalar(7.2)
      chest.add(this.worn)
      // Two of its kind come along, for the next throw and the one after it.
      // Every mission begins somewhere else in all that can happen.
      const own=nameOf(house.id), met=turnOf(house.id), first=this.first=met+own
      if(flavour.heap==='windman'||flavour.guests.includes('windman')) {
        const {shader}=activeGraphics()
        this.winds=new WindMen(shader==='high'?.7:shader==='low'?.38:.5)
        stage.add(this.winds.cloth.root)
      }
      this.seed=1+first*7
      // Whoever has met both of its own kind meets the others: the catfish over the farm, the snowman in June.
      const mine=flavour.guests, others=guestIds.filter(g=>g!=='windman'&&!mine.includes(g)), rest=[...others.map((_,i)=>others[(own+i)%others.length]),...mine]
      for(let i=0;i<2;i++) {
        const n=met+i, id=n<2?mine[(own+n)%mine.length]:rest[(n-2)%rest.length], guest=id==='windman'?this.winds!.guest:makeGuest(id,shelf,stage,()=>this.now.eye)
        ;(guest.id==='ewe'?this.root:stage).add(guest.root)
        this.guests.push(guest)
        if(guest.id==='lummur'&&!this.toppings.length)for(let k=0;k<5;k++) {const l=lumma(shelf,k);l.scale.setScalar(1.25);stage.add(l);this.toppings.push(l)}
      }
      ctx.prepareCue?.('kid-vidar-giggle')
      ctx.prepareCue?.('kid-disa-laugh')
    }
    // What the medal mirrors belongs to its programs: it is there before the valley is linked, and so the one in the sky is as well.
    house.over?.(r=>theatre.polish(r))
    this.play=new Play(!!house.pair,1)
    if(layer&&!this.quiet) {
      for(let i=0;i<(house.pair?2:1);i++)this.signs.push(new GlassKey(layer))
      const word=this.word=document.createElement('p')
      word.className='party-word'
      word.hidden=true
      word.setAttribute('role','status')
      layer.append(word)
    }
  }
  get on() {return !!this.win}
  get done() {return this.carded}
  /** Seconds a machine of a mission may still move by itself. */
  get beat() {return this.win?Math.min(12,this.time/.47+.001):0}
  private get sound() {return this.ctx.soundKit?.('party',(c,out)=>new PartySound(c,out))}

  /** The picture is drawn: the photograph is this one. */
  shot(r:T.WebGLRenderer) {
    if(!this.wantsPhoto)return
    const {x,y,part}=this.framed()
    if(!this.photo.take(r,x,y,part))return
    this.wantsPhoto=false
    if(this.photo.small)this.house.photo?.(this.photo.small)
  }

  /** The screen as it is now. The theatre hears of another size only when it draws, and until the paper falls there is nothing in it to draw. */
  private get aspect() {return this.ctx.lens?.().aspect??this.theatre.camera.aspect}

  /** What of the screen goes on the paper: both faces, large, and the valley behind them. Its middle, from the bottom left, and how much of the height. */
  private framed() {
    const {now,faces,stage,aspect}=this, seen=faces.map(f=>{
      // Upright the stage opens the lens, so that as much is seen from side to side as on a small square one.
      eyes.fov=lensFov(now.fov,aspect);eyes.aspect=aspect
      eyes.position.copy(now.eye);eyes.lookAt(now.aim)
      eyes.updateMatrixWorld();eyes.updateProjectionMatrix()
      const p=stage.localToWorld(f.clone()).project(eyes)
      return {x:.5+p.x/2,y:.5+p.y/2}
    }), [a,b]=seen, wide=Math.abs(a.x-b.x)*aspect+.34, high=Math.abs(a.y-b.y)+.36
    // The shoulders are in it as well, so their faces are a little over the middle.
    const part=clamp(Math.max(.58,wide*print.h/print.w,high),.58,1)
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2-.07*part,part}
  }

  /** Behind the loading screen, once everything has been drawn: the people wait out of sight. */
  sleep(_send:FieldContext['draw']) {
    this.heroes.root.visible=this.blanket.mesh.visible=this.sun.visible=this.worn.visible=false
    if(this.winds)this.winds.cloth.root.visible=false
    this.cast.only([])
    this.medal.root.visible=false
    this.photo.hide()
    if(this.heap)this.heap.root.visible=false
    if(this.bits)this.bits.mesh.visible=false
    if(this.carry)this.carry.root.visible=false
    for(const o of [...this.guests.map(g=>g.root),...this.toppings,...this.wigs])o.visible=false
  }

  start(win:Win,driver:VehicleModel|undefined,card:()=>void) {
    this.win=win
    this.card=card
    this.machine=win.machine??driver?.root
    // They have climbed out: nobody sits in it any more.
    this.machine?.traverse(o=>{if(o.visible&&seated.test(o.name)) {o.visible=false;this.empty.push(o)}})
    this.place(win.at,driver)
    if(win.heap&&this.brought) {
      // The mission's own heap lies where it lay, and is turned with the party while they are up there.
      const {root}=win.heap
      this.lent={parent:root.parent,position:root.position.clone(),quaternion:root.quaternion.clone(),scale:root.scale.clone(),visible:root.visible}
      this.brought.root.visible=false
      this.heap=win.heap
    }
    // So many boots: the grass lies down, and nothing tall stands before the lens.
    const {x,z,yaw}=this.stand!
    this.grass??=clearGround({x:x+Math.sin(yaw)*2,z:z-Math.cos(yaw)*2,long:13,wide:11,yaw:-yaw,left:.55,edge:4})
    if(this.quiet)this.gather()
    else this.begin(false)
    // Whoever holds the blanket, and the two who fly, stand nowhere else in the valley at the same time.
    const here=new Set(this.holders?.list.map(h=>this.cast.figure(h.id).name))
    const seek=(o:T.Object3D)=>{
      if(o===this.root||!o.visible)return
      if(here.has(o.name)||thrown.test(o.name))o.traverse(p=>{this.twins.push([p,p.layers.mask]);p.layers.mask=0})
      else o.children.forEach(seek)
    }
    if(here.size)seek(this.ctx.root)
    this.told=!!this.host&&(this.host.silence<7||this.host.busy)
  }
  private readonly empty:T.Object3D[]=[]
  private grass?:()=>void
  /** Which play this is: another one every time, and the same one again for a script. */
  seed=1
  private round=0

  /** Once more, out of the heap and into the wool. As often as he likes. */
  again() {
    if(!this.carded||this.quiet)return false
    this.seed+=5
    this.round++
    this.begin(true)
    return true
  }
  /** The whole show from its beginning. */
  private begin(again:boolean) {
    const {flavour,win,cloth,heroes}=this
    this.settle()
    this.play=new Play(!!this.house.pair,this.seed)
    this.play.holds=flavour.carry!=='nothing'
    this.play.pending=()=>this.wantsPhoto
    this.play.sees=()=>Math.abs(above(this.lens.way,this.play,this.lens.night))<.45&&this.framed().part<.88
    // Nothing of the last time is left: no paper before the lens, no mud, nothing that lies about.
    this.theatre.shelf.visible=false
    this.mud.value=0
    this.bits!.reset()
    this.shed.fill(false)
    this.bob.fill(0)
    this.bobbing.fill(0)
    this.flip=this.wantsPhoto=this.dark=false
    this.inside=0
    const heap=this.lens.heap.clone()
    const open=flavour.ways??ways.map((_,i)=>i)
    this.lens=new Lens(this.side,open[(this.first+this.round)%open.length],this.ctx.light==='aurora'||this.ctx.winter)
    this.lens.over=over[flavour.carry]
    this.lens.back=this.winds?3.4:0
    this.lens.broad=flavour.heap==='dung'
    this.lens.aside=flavour.aside??0
    this.turn=valleyWay(this.ctx,this.stand!,this.light,this.root,this.play.high)
    if(again)this.lens.heap.copy(heap)
    else {
      const x=this.heapSide*4.6
      this.lens.heap.set(x,this.ground(x,0),0)
      if(win?.heap) {
        const {root}=win.heap
        this.stage.attach(root)
        root.visible=true
      } else this.heap!.root.visible=false
    }
    this.lens.flat=!!this.heap!.look.flat
    this.heap!.root.position.copy(this.lens.heap)
    this.heap!.lay((x,z)=>this.ground(this.lens.heap.x+x,z)-this.lens.heap.y)
    if(this.winds) {this.winds.cloth.root.visible=true;this.winds.hide()}
    this.time=this.rest=this.paging=0
    this.blend=again?1:0
    this.carded=false
    this.risen.fill(false)
    this.keys.clear()
    this.photo.hide()
    this.medal.hide()
    this.worn.visible=false
    this.sun.visible=false
    this.raked=false
    this.hits.fill(false)
    this.flipped=this.noted=-9
    for(const w of this.wigs)w.visible=false
    for(const o of this.toppings)o.visible=false
    // First whoever the mission names, then the others of its kind.
    const crew=[...(win?.who??[]).filter(id=>this.cast.ids.includes(id)),...flavour.crew].filter((id,i,all)=>all.indexOf(id)===i).slice(0,5)
    cloth.grips.length=0
    this.cast.only(crew)
    this.holders=new Holders(this.cast,crew,cloth,-this.heapSide as 1|-1)
    this.holders.settle()
    const mid=new T.Vector3()
    for(const h of this.holders.list)mid.add(h.now[0]).add(h.now[1])
    mid.divideScalar(this.holders.list.length*2)
    cloth.floor=0
    cloth.lay(.6,mid.y,mid.x,mid.z)
    heroes.root.visible=this.blanket.mesh.visible=this.bits!.mesh.visible=true
    this.guestIs='away'
    for(const g of this.guests)g.root.visible=false
    // Where the two of them come from: out of their machine, out of the heap, or from beside the blanket.
    for(const k of [0,1] as const) {
      const out=win?.from?.[k?'joi':'aron'], at=this.from[k], near=()=>at.set(this.heapSide*(3.3+k*.7),0,-1.6-k*.2)
      if(again)at.set(heap.x-this.heapSide*(2.0-k*.35),0,-1.15-k*.45)
      else if(out)this.stage.worldToLocal(at.set(out.x,out.y,out.z))
      else if(this.machine&&!flavour.dissolve) {this.machine.getWorldPosition(at);this.stage.worldToLocal(at);at.x+=(k?1:-1)*.9;at.y+=.5}
      else near()
      if(Math.hypot(at.x,at.z)<2.9)near()
      at.y=Math.max(at.y,this.ground(at.x,at.z))
      this.tumblers[k].become(stances.ready)
    }
    if(!again&&!win?.crowd)this.house.sound?.cheer?.()
    this.simulate(0)
    this.draw()
  }
  /** There it lies. Where the mission had one of its own, that one has been raked together again, with its flag on it. */
  private pile() {
    const {heap,win}=this, own=win?.pile
    heap!.root.visible=true
    if(this.piled)return
    this.piled=true
    if(this.flavour.heap==='mud') {
      // Under so much mud no grass stands.
      const h=this.stage.localToWorld(spare.copy(this.lens.heap)), before=this.grass, mine=clearGround({x:h.x,z:h.z,long:3.5,wide:3.5,left:.05,edge:.9})
      this.grass=()=>{before?.();mine()}
    }
    if(!own)return
    const flag=own.gone()
    if(flag)heap!.root.add(flag)
  }
  private piled=false
  /** The heap has been raked together for this throw, and which of them has fallen into it. */
  private raked=false
  private readonly hits:[boolean,boolean]=[false,false]
  private rake() {
    if(this.raked)return
    this.raked=true
    this.heap!.reset()
    this.pile()
  }
  private hit(k:0|1) {
    if(this.hits[k])return
    this.hits[k]=true
    this.heap!.hit(k)
  }
  private bade=false
  private readonly twins:[T.Object3D,number][]=[]
  /** Somebody of the mission had the last word as they began. */
  private told=false
  /** The party stands where there is room for it. */
  private settle() {
    const {stage,ctx}=this, {x,z,yaw}=this.stand!
    stage.position.set(x,ctx.ground(x,z),z)
    stage.rotation.set(0,-yaw,0)
    stage.updateMatrixWorld(true)
  }
  /** A quiet evening: nobody is thrown. They stand there with their cups and three others beside them. */
  private gather() {
    this.settle()
    const {cast,heroes,side}=this, crew=[...(this.win?.who??[]).filter(id=>cast.ids.includes(id)),...this.flavour.crew].filter((id,i,all)=>all.indexOf(id)===i).slice(0,3)
    cast.only(crew)
    heroes.root.visible=true
    crew.forEach((id,i)=>{
      const x=[2.0,-1.6,-2.8][i]*side, z=[.6,.2,.6][i]
      this.watchers.push({id,path:cast.path(id,{x,z,yaw:Math.PI-x*.10},[])})
    })
    this.house.sound?.cheer?.()
  }

  /** Height of the valley in the party's own frame. */
  private ground(x:number,z:number) {
    // Its own frame as it stands on the ground, whichever way they are turned up there.
    const {stage}=this, yaw=-(this.stand?.yaw??0), c=Math.cos(yaw), s=Math.sin(yaw)
    return this.ctx.ground(stage.position.x+x*c+z*s,stage.position.z-x*s+z*c)-stage.position.y
  }

  /** Room for the blanket and the heap beside it: before the machine if it can be, on ground that is level, dry and free. */
  private place(at:Stand|undefined,driver?:VehicleModel) {
    const {ground,track}=this.ctx, m=this.machine, p=new T.Vector3()
    let yaw=0, front=0
    if(m) {
      m.updateWorldMatrix(true,false)
      p.setFromMatrixPosition(m.matrixWorld)
      const f=new T.Vector3(0,0,-1).transformDirection(m.matrixWorld)
      yaw=Math.atan2(f.x,-f.z)
      front=driver&&m===driver.root?-driver.axles.front+3.6:5.2
    } else if(at) {p.set(at.x,0,at.z);yaw=at.yaw}
    else {
      const {eye,aim}=this.cuts.asked, d=Math.min(9,Math.hypot(eye.x-aim.x,eye.z-aim.z))
      yaw=Math.atan2(eye.x-aim.x,-(eye.z-aim.z))
      p.set(eye.x-Math.sin(yaw)*d*.75,0,eye.z+Math.cos(yaw)*d*.75)
    }
    const land=terrainFor(track), things=openScenery(track), wall=houseGap(track), lent=this.win?.heap, yard=new Clearing(this.ctx,lent?.at??at??p,lent?[this.root,lent.root]:[this.root],m)
    /** What stands in the way at a spot of the party that looks along yaw: right and ahead of its middle. */
    const trouble=(x:number,z:number,yaw:number,spots:readonly (readonly [ahead:number,right:number])[])=>{
      const s=Math.sin(yaw), c=Math.cos(yaw), h=ground(x,z)
      let cost=0
      for(const [r,k] of spots) {
        const px=x+s*r+c*k, pz=z-c*r+s*k, g=ground(px,pz)
        cost+=Math.abs(g-h)*.9+(land.wet(px,pz,g)||g<1.1?40:0)+(things?.occupied(px,pz,1.2)?14:0)+(wall(px,pz)<1.4?40:0)+yard.at(px,pz,g,r<2.9)
      }
      return cost
    }
    const heapAt=(side:number)=>[[0,4.6*side],[1.5,4.9*side],[-1.4,4.9*side],[0,6*side],[6.2,2.6*side]] as const
    const room=[[0,0],[3,0],[4.8,1.2],[4.8,-1.2],[4.6,2.8],[4.6,-2.8],[6.2,1.2],[6.2,-1.2],[7.4,2.4],[7.4,0],[7.4,-2.4],[0,2.6],[0,-2.6],[-2,0],[1.8,1.8],[1.8,-1.8],[-1.7,1.7],[-1.7,-1.7]] as const
    // The lens stands before them and before the heap, and goes round them in the air: no fixed thing comes between, and none hangs into the picture from the side.
    const seen=(x:number,z:number,yaw:number,side:number)=>{
      const s=Math.sin(yaw), c=Math.cos(yaw)
      let cost=0
      for(const [r,k] of [[4.4,.9*side],[6.7,2.5*side],[4.9,4.9*side],[4.2,6.6*side],[3.6,2.6*side]] as const) {
        const px=x+s*r+c*k, pz=z-c*r+s*k
        cost=Math.max(cost,yard.lens(px,pz,ground(px,pz))+(wall(px,pz)<2.4?14:0))
      }
      return cost
    }
    const whole=(x:number,z:number,y:number)=>trouble(x,z,y,room)+yard.air(x,z,ground(x,z))+Math.min(trouble(x,z,y,heapAt(1))+seen(x,z,y,1),trouble(x,z,y,heapAt(-1))+seen(x,z,y,-1))
    if(lent) {
      // The heap lies where it lies: the blanket is held beside it, on the side that has more room.
      let least=Infinity
      for(const side of [1,-1] as const)for(let i=0;i<16;i++) {
        const y=(at?.yaw??yaw)+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8, x=lent.at.x-Math.cos(y)*4.6*side, z=lent.at.z-Math.sin(y)*4.6*side
        const cost=trouble(x,z,y,room)+yard.air(x,z,ground(x,z))+seen(x,z,y,side)+Math.ceil(i/2)*.25+(side<0?photoSide:0)
        if(cost<least) {least=cost;this.stand={x,z,yaw:y};this.heapSide=side}
      }
      this.side=this.light.x*Math.cos(this.stand!.yaw)+this.light.z*Math.sin(this.stand!.yaw)>=0?1:-1
      return
    }
    /** The last wave runs nine metres up the sand: nobody stands in it with a blanket, unless the mission has asked for that very place. */
    const tide=(x:number,z:number)=>{
      for(let i=0;i<16;i++)if(ground(x+9*Math.sin(i*Math.PI/8),z-9*Math.cos(i*Math.PI/8))<1.1)return 9
      return 0
    }
    // Where the mission asks for it, unless something stands there.
    const asked=at?whole(at.x,at.z,at.yaw):Infinity
    if(at&&asked<14)this.stand=at
    else {
      let least=asked-3
      if(at)this.stand=at
      for(const far of [front,front+4,11,17,25,35,48])for(let i=0;i<16;i++) {
        const y=yaw+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8, s=Math.sin(y), c=Math.cos(y), x=p.x+s*far, z=p.z-c*far
        let cost=Math.ceil(i/2)*.10+(far-front)*.16
        if(cost>=least)continue
        cost+=tide(x,z)
        if(cost>=least)continue
        cost+=whole(x,z,y)
        if(cost<least) {least=cost;this.stand={x,z,yaw:y}}
      }
    }
    // The lens goes to the side of the sun, so that faces are lit.
    const {x,z,yaw:way}=this.stand!, {light}=this
    this.side=light.x*Math.cos(way)+light.z*Math.sin(way)>=0?1:-1
    // The heap lies where there is more room for it. Where it is much the same they have the blanket on their other side than the photograph: whoever holds it is seen whole on the page, and stands under no paper.
    const right=trouble(x,z,way,heapAt(1))+seen(x,z,way,1), left=trouble(x,z,way,heapAt(-1))+seen(x,z,way,-1)
    this.heapSide=right-left<photoSide?1:-1
  }

  // ---------- keys ----------
  /** Who has the first seat here, when it is not whoever was chosen first (MissionKit.wasd). */
  lead?:'aron'|'joi'
  private read(press:Readonly<Record<string,boolean>>) {
    const {keys,play}=this
    for(const [name,isDown] of Object.entries(press)) {
      // A key that is still held from the drive throws nobody until it has been let go once.
      const was=keys.get(name)??true
      keys.set(name,isDown)
      if(isDown&&!was)play.press(name==='joi'?1:0)
    }
  }
  private show(dt:number) {
    const {signs,play,house,ctx,word}=this
    signs.forEach((sign,k)=>{
      const who=k as Who, on=!!this.win&&(house.pair?play.waits(who):play.waits(0)&&play.waits(1))
      if(!on&&!sign.showing)return
      // Every picture: somebody may change his seat, or take another device in his hands, while it stands there.
      const driver=(this.lead??ctx.driverHero?.()??'aron')===(k?'joi':'aron'), seat=house.pair?driver?'driver':'helper':undefined
      // They lie there for a breath only, so the hand comes with the key.
      sign.show(on?ctx.hint?.('throttle',seat)||undefined:undefined,{press:'tap',hand:true},seat)
      // Under his own man: Aron Máni is on the right of the picture.
      if(seat)sign.root.style.left=k?'43%':'61%'
      else sign.root.style.removeProperty('left')
    })
    if(word&&this.wordLeft>0&&(this.wordLeft-=dt)<=0)word.hidden=true
  }
  /** One big word, as it is said. */
  private call(n:0|1|2) {
    const {word,holders}=this, {is,en}=counts[n]
    if(word) {
      word.textContent=tr(en,is)
      word.dataset.count=String(n+1)
      word.hidden=false
      word.style.animation='none'
      void word.offsetWidth
      word.style.animation=''
      this.wordLeft=n===2?1.5:1.1
    }
    if(!holders)return
    const here=callers.filter((id):id is Caller=>holders.list.some(h=>h.id===id)), who=here[(n+this.seed)%here.length]
    if(who)this.ctx.say?.(countId(who,n),false,-.3)
    // All of them call it.
    for(const h of holders.list)holders.acts.set(h.id,[{do:'talk',t:holders.time,dur:n===2?.75:.5}])
  }

  // ---------- time ----------
  frame(dt:number,press:Readonly<Record<string,boolean>>) {
    if(!this.win)return
    this.time+=dt
    if(this.quiet) {
      if(this.time>=calmly&&!this.carded)this.finish()
    } else {
      this.read(press)
      this.simulate(dt)
      this.show(dt)
      this.bits?.update(dt,(x,z)=>this.ground(x,z))
      if(this.play.done&&!this.carded) {
        this.finish()
        // The last word comes with the page, and stands where the page has room for it (mission-kit.css).
        // What the mission itself has to say is said however short it was. The neighbours' own word is for whoever has flown.
        if(!this.bade&&(this.time>20||this.host?.parting.length)) {this.bade=true;this.lastWord()}
      }
    }
    this.dust.update(dt)
    if(!this.quiet&&(this.play.phase==='up'&&this.play.at>=2.1||this.carded)&&!this.photo.root.visible&&this.photo.has)this.drop()
    this.prize(dt)
  }
  private finish() {
    this.carded=true
    if(this.quiet) {this.theatre.shelf.visible=true;this.medal.drop()}
    else {
      // Whoever has skipped it all gets a picture too: this one.
      // It falls when it is there, and not a moment before.
      if(!this.photo.has)this.wantsPhoto=true
      this.sound?.hush()
    }
    this.card?.()
  }
  private drop() {
    this.theatre.shelf.visible=true
    this.photo.drop()
    this.sound?.paper()
  }
  /** What hangs before the lens: the photograph with the medal on its corner. On a quiet evening the medal alone. */
  private prize(dt:number) {
    const {medal,photo,aspect}=this, wide=lay.half*aspect, size=clamp(aspect/1.6,.6,1.05)
    if(this.quiet) {
      medal.root.position.set(-wide*.60,.39,0)
      medal.root.scale.setScalar(size*.57)
    } else {
      this.paging+=((this.carded||photo.root.visible?1:0)-this.paging)*(1-Math.exp(-dt*3.2))
      const p=this.paging, lain=photo.lies
      photo.frame(dt,wide*lay.x,lay.y,size*lay.size)
      if(photo.lies&&!lain) {medal.drop();medal.root.scale.setScalar(.20);medal.root.rotation.z=-.16}
    }
    medal.update(dt)
    // Its three notes.
    for(const i of medal.landed)if(i)this.house.sound?.note?.([587.33,739.99,880][i-1])
  }
  private simulate(dt:number) {
    const {play,holders}=this
    if(!holders)return
    this.stage.rotation.y=-this.stand!.yaw+this.turn*swung(play)
    this.stage.updateWorldMatrix(true,false)
    this.rest+=dt
    const n=Math.min(14,Math.floor(this.rest/tick+1e-6))
    this.rest=n===14?0:this.rest-n*tick
    for(let i=0;i<n;i++)this.stride()
    // They are drawn where they are now, not where they were a picture ago.
    this.stage.rotation.y=-this.stand!.yaw+this.turn*swung(play)
    this.stage.updateWorldMatrix(true,false)
    this.heap?.update(dt,this.time)
    this.wash()
    this.air()
    if(this.winds) {
      const {heap}=this.lens
      this.winds.eye.copy(inside.eye)
      if(play.phase==='fall'||play.phase==='still')for(const k of [0,1] as const)if(play.men[k].state==='heap')this.winds.lump(k,heap.x+(k?beside:-beside),heap.y+.16,.05,k?.46:.36)
      this.winds.frame(dt,(x,z)=>this.ground(x,z),this.time)
    }
  }
  /** One step of all of it: the throw, those who fly, those who hold, and then the wool between their fists. */
  private stride() {
    const {play,cloth,holders,tumblers}=this
    if(!holders)return
    play.step()
    for(const e of play.events.splice(0))this.hear(e)
    for(const k of [0,1] as const) {
      const man=play.men[k], {stance,stiff}=this.stance(man.state,k)
      tumblers[k].tip=this.tip(k)
      tumblers[k].step(tick,man,stance,stiff,play.phase==='still'||play.phase==='up'&&man.t<.5?'closed':undefined,play.busy(man))
    }
    this.visit(tick)
    for(const k of [0,1]) {this.bobbing[k]+=(-150*this.bob[k]-7*this.bobbing[k])*tick;this.bob[k]+=this.bobbing[k]*tick}
    this.inside+=((this.flip?1:0)-this.inside)*tick*20
    const lies=under(play)
    holders.gather+=((lies>=0?1:0)-holders.gather)*(1-Math.exp(-tick*(lies>=0?7:16)))
    this.muscles(tick)
    holders.strain()
    this.weigh()
    holders.frame(tick)
    cloth.step()
    this.lens.plan(play)
  }
  /** They come up out of the mud, and it falls off their faces in lumps: a cap of it stays on their heads, and a good deal on their jackets. */
  private wash() {
    const {play,mud,shed,faces,bits}=this
    if(this.flavour.heap!=='mud'||play.phase!=='up'&&play.phase!=='page')return
    const t=play.phase==='page'?9:play.at
    mud.value=1-.45*smoothstep(t,.75,1.95)
    for(const k of [0,1] as const)if(!shed[k]&&t>emerges(k)+.55) {
      shed[k]=true
      bits!.burst(faces[k].x,faces[k].y,faces[k].z-.1,12,.36)
      this.sound?.plop(0,k?-.2:.2)
    }
  }
  private readonly shed:[boolean,boolean]=[false,false]
  /** Who is looked at from below looks down, and from above up, with all of him. */
  private tip(k:Who) {
    const {play,lens}=this, man=play.men[k]
    if(under(play)>=0) {const v=man.t/man.secs;return v>.12&&v<.60?1.18:0}
    if(play.phase==='great'&&man.state!=='heave')return -above(lens.way,play,lens.night)*(man.trick?.25:.72)
    return 0
  }
  /** What he does when no trick has him. */
  private stance(state:string,k:Who):{stance:Stance,stiff:number} {
    const man=this.play.men[k], flat=!!this.heap?.look.flat, {t}=man
    if(state==='down')return {stance:t>great.down+k*.16-.60&&flat?stances.flop:resting({...man,t:t-k*.16},k),stiff:t>great.down-.62?15:k?11:14}
    if(state==='heap')return {stance:flat?stances.flop:stances.dive,stiff:20}
    if(state==='up') {
      const own=t-k*.35
      if(own<emerges(0))return {stance:flat?stances.flop:stances.dive,stiff:18}
      if(!this.risen[k]) {
        // Nobody saw how he turned round in there.
        this.risen[k]=true
        this.tumblers[k].become(stances.crouch)
        this.wigs[k].visible=true
        this.pop(k)
      }
      if(own<.62)return {stance:stances.crouch,stiff:22}
      if(own<2.3)return {stance:stances.tada,stiff:k?13:19}
      // Then they get themselves clean, look at each other, and have a good time.
      const c=(own+k*2.6)%8.4
      return {stance:c<2.2?stances.beside:c<4.4?stances.brush:c<6.6?stances.stand:stances.beside,stiff:9}
    }
    return {stance:resting(man,k),stiff:state==='in'?24:k?13:20}
  }
  /** He comes out of it with some of it on his head. */
  private pop(k:Who) {
    const {heap,bits,dust}=this, {x,z}=this.lens.heap, side=k?beside:-beside, top=heap!.top
    bits!.burst(x+side,top,z,26,.62)
    const p=this.stage.localToWorld(want.set(x+side,top,z))
    for(let i=0;i<5;i++)dust.puff({x:p.x,y:p.y,z:p.z,vx:(dust.lot()-.5)*2,vy:.8*dust.lot(),vz:(dust.lot()-.5)*2,size:.4,life:.8,cover:heaps[this.flavour.heap].breath*.8,rise:.1})
    this.sound?.plop(0,k?-.2:.2)
  }
  /** What the weight in the wool does to those who hold it. */
  private muscles(dt:number) {
    const {play,holders}=this
    if(!holders)return
    let load=0, fling=0
    for(const m of play.men) {
      if(m.state==='in'||m.state==='heave')load+=.5*clamp(-m.y/lies,0,2.4)
      if(m.state==='heave') {const u=Math.max(0,m.t/times.heave);fling=u<.55?-Math.sin(u/.55*Math.PI/2):lerp(-1,1,((u-.55)/.45)**1.5)}
      else if(m.state==='air'&&m.t<.9)fling=Math.max(fling,Math.exp(-m.t*4.2))
    }
    // While they lie there and wait everybody goes down in the knees a little already.
    if(play.men.some(m=>m.called&&m.state==='in'))fling=Math.min(fling,-.35)
    if(this.guestIs==='in')load+=.28
    if(this.guestIs==='caught')load+=.62*clamp(-(this.guestAt.at.y-hem)/.42,0,2.2)
    holders.load=load
    holders.fling+=(fling-holders.fling)*(1-Math.exp(-dt*30))
    holders.taut=smoothstep(play.time,.75,1.0)
    const [a,b]=this.spots, late=play.phase==='still'||play.phase==='up'||play.phase==='page'
    want.addVectors(a,b).multiplyScalar(.5)
    // For a moment they are proud of whom they have caught. Then somebody hears the heap.
    if(under(play)>=0)want.set(0,2.0,0)
    if(play.phase==='fall'&&this.guestIs==='caught'||play.phase==='still'&&play.at<.55)want.copy(this.guestAt.at)
    else if(late&&play.phase!=='still') {const c=(this.time*.23)%1;if(c<.22)want.copy(this.guestAt.at)}
    holders.gaze.lerp(want,1-Math.exp(-dt*(late?5:9)))
  }
  /** Who lies in the wool now. */
  private weigh() {
    const {cloth:{weights},play,guestAt,guestIs}=this
    weights.length=0
    if(guestIs==='in'||guestIs==='caught') {
      const {r}=this.guest!, {at}=guestAt
      weights.push({x:at.x,y:at.y+r*.9,z:at.z,r})
    }
    // The lens lies there as well for a while, and is no lighter than anybody.
    if(under(play)>=0)weights.push({x:0,y:Math.max(.50,1.42-.92*smoothstep(under(play),0,.42)),z:-.18,r:.46})
    for(const k of [0,1] as const) {
      const m=play.men[k], at=this.centre(k,this.spots[k])
      if(m.state!=='in'&&m.state!=='heave'&&!(m.state==='air'&&m.y<1.5))continue
      // Upright he stands on it with both boots, and it cannot come up past them.
      const up=axis.set(0,1,0).applyQuaternion(this.tumblers[k].head(this.heading(k)))
      if(up.y>.6) {
        const long=middle[k?'joi':'aron']-.17
        weights.push({x:at.x-up.x*long,y:at.y-up.y*long,z:at.z-up.z*long,r:.27})
      }
      if(m.state==='air')continue
      const r=k?.31:.25
      weights.push({x:at.x,y:at.y-.03,z:at.z,r},{x:at.x,y:at.y+.05,z:at.z+(k?.34:.24),r:r*.78},{x:at.x,y:at.y+.02,z:at.z-(k?.30:.20),r:r*.8})
    }
  }
  /** Where the wind has them on the way down, metres along x, and at last over the heap. */
  private drift(t:number) {
    const last=great.down, over=smoothstep(t,last-1.20,last-.10)
    return lerp(-Math.sign(this.lens.heap.x)*1.35*Math.sin(Math.max(0,t-1.7)*3.2)*smoothstep(t,1.5,2.3),this.lens.heap.x,over)
  }
  /** The middle of one of them, in the party's frame. */
  private centre(k:Who,out:T.Vector3) {
    const m=this.play.men[k], from=this.from[k], x=apart[k], {heap}=this
    if(m.state==='away')return out.set(from.x,from.y+(k?.80:.50)-.14*smoothstep(this.play.time,.7,1.1),from.z)
    if(m.state==='leap') {
      const u=clamp(m.t/(times.land-times.leap)), y0=from.y+(k?.80:.50), high=Math.max(y0,hem)+1.35
      // One arc over whatever stands between them and the wool.
      const v=2*(high-y0)+2*Math.sqrt((high-y0)*(high-hem)), g=v*v/(4*(high-y0))
      return out.set(lerp(from.x,x,u),y0+v*u-g*u*u,lerp(from.z,0,u))
    }
    if(m.state==='down'||m.state==='heap'||m.state==='up') {
      const h=this.lens.heap, flat=!!heap?.look.flat, long=middle[k?'joi':'aron'], own=m.state==='down'?Math.max(0,m.t-k*.16):great.down
      // Up there they fall side by side; afi is a moment later only at the end.
      const u=m.state==='down'?lerp(falling(m.t,great.down),falling(own,great.down),smoothstep(m.t,great.down-1.4,great.down-.4)):1
      // Head first with the boots up, or flat on his face.
      const wet=heap===this.brought&&this.flavour.heap==='mud', top=heap?heap.top:1, lie=wet?.15:flat?.26:top+(k?.46:.36)-long
      const goal=h.x+(k?beside+(flat?.10:0):-beside-(flat?.14:0))
      let y=lerp(hem+m.top,h.y+lie,u)+(m.state==='down'&&this.play.holds?jerk(m.t-k*.05)+this.bob[k]*(1-smoothstep(m.t,great.down-1.6,great.down-.8)):0), z=lerp(0,h.z,smoothstep(own,2.4,great.down))+.10*Math.sin(own*2.6+k*2)*(1-smoothstep(own,3.4,4.4))
      if(m.state!=='down') {
        y=h.y+lie
        z=h.z
        const t=m.state==='up'?m.t-k*.35:-1, stand=h.y+(k?Math.max(long,top-.02):flat?long+.10:top*.92+.12)
        if(t>=0)y=t<.42?y-(flat?0:.85)*smoothstep(t,0,.40):lerp(h.y+.35,stand,spring(t-.42))
        if(this.winds)z-=.55*smoothstep(t,.3,1.6)
        if(t>=.42)y+=.012*Math.sin(this.time*2.2+k)
      }
      return out.set(lerp(x+this.drift(m.state==='down'?lerp(m.t,own,smoothstep(m.t,great.down-1.4,great.down-.4)):own),goal,smoothstep(own,great.down-1.0,great.down)),y,z)
    }
    return out.set(x+(m.state==='hang'?.05*Math.sin(m.t*1.3+k*2):0),hem+m.y,0)
  }

  // ---------- somebody else ----------
  private get guest():Guest|undefined {return this.guests[this.round%Math.max(1,this.guests.length)]}
  /** One step of whoever has no business in the blanket. */
  private visit(dt:number) {
    const {guest,guestAt:g,play}=this, {at}=g
    if(!guest||this.guestIs==='away')return
    this.guestT+=dt
    g.t+=dt
    const t=this.guestT, men=play.men, s=this.heapSide
    if(this.guestIs==='come') {
      // In a high bow over the shoulder of whoever stands there.
      const u=clamp(t/1.05)
      at.lerpVectors(this.guestFrom,want.set(0,hem-.20,behind),u)
      at.y+=2.7*4*u*(1-u)
      g.loose=1
      g.yaw=Math.PI*(1+.5*(1-u))
      g.pitch=.5*(u-.5)
      if(u>=1) {this.guestIs='in';this.guestT=0;this.guestV=-3.2;this.sound?.whump(.5)}
    } else if(this.guestIs==='in'||this.guestIs==='caught') {
      const caught=this.guestIs==='caught', floor=hem-(caught?.42:.36)
      this.guestV+=(-(at.y-floor)*70-5.2*this.guestV)*dt
      at.y+=this.guestV*dt
      const x=caught?this.holders!.shift.x:0, z=caught?0:behind
      at.x+=(x-at.x)*Math.min(1,dt*14)
      at.z+=(z-at.z)*Math.min(1,dt*8)
      g.loose=smoothstep(at.y-floor,.12,.4)
      const home=Math.PI+(caught?-s*.35:0)
      g.yaw+=Math.atan2(Math.sin(home-g.yaw),Math.cos(home-g.yaw))*Math.min(1,dt*5)
      g.pitch*=1-Math.min(1,dt*7)
      g.roll*=1-Math.min(1,dt*7)
      if(!caught&&men[0].state==='air'&&men[0].thrown===3) {this.guestIs='air';this.guestT=0}
    } else {
      // Up with them, a moment beside them, and down again a little before.
      const mark=play.phase==='fall'?fallen(men):-1, top=this.high-.55, land=great.down-early
      const slot=want.set(-s*1.34,0,.70)
      if(mark<0) {
        const u=clamp((t-.05)/great.up), up=rising(u)
        at.set(slot.x*smoothstep(u,.04,.45),lerp(hem,hem+top,up)+.12*Math.sin(t*1.7+1)*smoothstep(u,.9,1),lerp(behind,slot.z,smoothstep(u,.0,.5)))
      } else {
        const u=falling(mark,land), x=this.holders?.shift.x??0
        at.set(lerp(slot.x+.6*Math.sin(mark*1.4),x,smoothstep(mark,2.4,land)),lerp(hem+top,hem,u),lerp(slot.z,0,smoothstep(mark,2,land)))
        if(mark>=land) {this.guestIs='caught';this.guestT=0;this.guestV=-6.4;this.sound?.whump(.9)}
      }
      g.loose=1
      // It turns slowly, and does not mind.
      g.yaw=Math.PI+.55*Math.sin(t*.7)*smoothstep(t,.5,2)
      g.pitch=.22*Math.sin(t*.9+.6)
      g.roll=.16*Math.sin(t*.63)
    }
  }
  /** Lummur come down where nobody has asked for them: on heads. */
  private serve() {
    const {toppings,holders,play}=this
    if(!toppings.length||this.guest?.id!=='lummur'||!holders)return
    const t=play.phase==='up'||play.phase==='page'?play.time-this.laidAt:-1
    toppings.forEach((l,i)=>{
      const h=holders.list[i], own=t-.55-i*.17
      l.visible=!!h&&own>-.7
      if(!h||!l.visible)return
      const head=this.cast.figure(h.id).joint('head'), {root}=this.cast.figure(h.id), c=Math.cos(root.rotation.y), s=Math.sin(root.rotation.y), p=head.position
      up3.set(0,.235,-.01).applyQuaternion(head.quaternion).add(p)
      l.position.set(root.position.x+up3.x*c+up3.z*s,root.position.y+up3.y+(own<0?9*own*own+2.2*-own:0),root.position.z-up3.x*s+up3.z*c)
      l.rotation.set(own<0?own*7:.12*Math.sin(i*2),i,own<0?own*4:.10*Math.cos(i*3))
      if(own>=0&&!(this.served&1<<i)) {this.served|=1<<i;this.sound?.plop(0,(i-2)*.2)}
    })
  }
  private served=0
  private laidAt=0
  /** What the air does: over their heads, in their ears. */
  private air() {
    const {play}=this, [a,b]=play.men, fall=play.phase==='fall'?fallen(play.men):-1
    // For one second nothing is heard at all.
    if(play.phase==='still')return
    const v=Math.max(Math.abs(a.vy),fall>=0?26*(1-smoothstep(fall,3.8,great.down)):0)
    if(play.phase!=='page')this.sound?.air(clamp(v/38),fall>=0&&this.flavour.carry!=='nothing'?smoothstep(fall,.2,.8)*(1-smoothstep(fall,2.1,2.5)):a.state==='in'||a.state==='heave'?0:.05)
  }
  /** What they come down under, in the fists as they are in this picture. */
  private canopy() {
    const {play,carry,fists}=this, fall=play.phase==='fall'?fallen(play.men):-1
    if(!carry)return
    for(const k of [0,1] as const)this.stage.worldToLocal(this.heroes[k?'joi':'aron'].hand(0).getWorldPosition(fists[k]))
    // It opens as they begin to fall. An umbrella has had enough a second before the ground, and the hat flies on by itself.
    const last=clamp((fall-2.15)/.45), burst=Math.max(last,this.inside), gone=smoothstep(fall,great.down-1.5,great.down-.9)
    if(fall>=0&&last>0&&!this.burst) {this.burst=true;if(this.flavour.carry==='umbrellas') {this.sound?.pop();this.sound?.pop(.12)}}
    if(fall<0)this.burst=false
    if(fall>=0&&gone>0) {
      for(const k of [0,1])fists[k].set(this.gone[k].x+(k?1:-1)*0-this.heapSide*gone*2.4,this.gone[k].y+gone*3.4,this.gone[k].z+gone*1.6)
    } else for(const k of [0,1])this.gone[k].copy(fists[k])
    carry.frame(fists,fall<0?0:smoothstep(fall,opens,caught+.12)*(1-smoothstep(fall,great.down-1.0,great.down-.6)),burst,this.time)
  }
  private burst=false
  /** A press on the way down turns the umbrellas inside out, and the next one back again; and both of them bob under what they hold: metres, and metres a second. */
  private flip=false
  private inside=0
  private readonly bob:[number,number]=[0,0]
  private readonly bobbing:[number,number]=[0,0]
  /** When it was turned last, and which note was struck last, and when. */
  private flipped=-9
  private noted=-9
  private noteWas=-1
  private notes=0
  private readonly gone:[T.Vector3,T.Vector3]=[new T.Vector3(),new T.Vector3()]

  // ---------- what happens ----------
  private hear(e:PartyEvent) {
    const {dust,house,heap,bits,holders,ctx,play}=this, sound=this.sound
    switch(e.kind) {
      case 'taut':sound?.fling(.45);break
      case 'leap':house.sound?.cue?.('jacket',.8);break
      case 'land':
        sound?.whump(e.power)
        if(e.n===0&&e.who===0)ctx.sceneCue?.('kid-vidar-giggle',{gain:.55})
        break
      case 'count':this.call(e.n);break
      case 'throw':
        if(e.who===0||this.house.pair)sound?.fling(.7+.3*e.power)
        if((e.who===0||this.house.pair)&&!this.barred(e.n))sound?.bar(e.n)
        if(e.n===1&&this.guestIs==='away')this.invite()
        if(e.n===2&&e.who===0)this.cloud(this.high*.35)
        if(e.n===2&&e.who===0) {
          // Nobody looks down there now: the heap is brought, or raked together again.
          this.rake()
          bits!.reset()
          this.winds?.lay(this.lens.heap.x,.75,(x,z)=>this.ground(x,z))
          this.sun.visible=true
          this.shone=false
        }
        break
      case 'trick':
        // Every trick is a note, and the next one is the next step of the scale.
        if(e.who===0||this.house.pair) {
          // Two who begin in the same moment are one note.
          const n=(e.times-1)%8
          if(n!==this.noteWas||play.time-this.noted>.05)sound?.note(n)
          this.noteWas=n
          this.noted=play.time
        }
        if(e.trick==='sault'||e.trick==='spin'||e.trick==='star')sound?.fling(.22)
        break
      case 'poke': {
        const k=e.who, first=!k||!!this.house.pair, {x,y,z}=this.lens.heap, held=play.busy(play.men[k])
        this.tumblers[k].jolt(e.how)
        if(e.how==='yank') {
          if(held)this.bobbing[k]-=3.8
          if(!first)break
          if(held&&this.flavour.carry==='umbrellas') {
            // Both pull in the same moment: over they go, and not back again.
            if(play.time-this.flipped>.12) {this.flipped=play.time;this.flip=!this.flip;sound?.pop()}
          } else sound?.note(this.notes++%8)
        } else if(e.how==='kick') {
          bits!.burst(x+(k?beside:-beside),y+heap!.top*.9,z,7,.42)
          if(play.phase!=='still'&&first)sound?.plop(0,k?-.2:.2)
        } else {
          const {x,y,z}=this.faces[k]
          bits!.burst(x,y+.22,z,8,.42)
          if(first)sound?.plop(0,k?-.2:.2)
        }
        break
      }
      case 'photo':
        this.wantsPhoto=true
        house.sound?.cue?.('shutter',1)
        break
      case 'medal':
        this.burst=false
        // Nothing was drawn all that while: a picture of them falling is none. The page has a better one.
        this.wantsPhoto=false
        this.cloud(-this.high*.31)
        house.sound?.cue?.('jacket',.7)
        // They have gone past, and the neighbours run: this way, that way, and at last too late.
        holders?.chase(t=>{
          const s=Math.sign(this.lens.heap.x), last=great.down
          return clamp(this.drift(Math.min(t-.34,last-1.22)),-1.45,1.45)*(1-smoothstep(t,last-.62,last-.05))+tooLate(s)*smoothstep(t,last-.50,last+.45)
        })
        break
      case 'flump': {
        const k=e.who, {x,y,z}=this.lens.heap, side=k?beside:-beside
        this.hit(k)
        bits!.burst(x+side,y+heap!.look.high*.8,z,k?80:56,k?1.05:.85)
        sound?.flump(this.flavour.heap,k?1:.7)
        if(k&&(this.flavour.heap==='mud'||this.flavour.heap==='dung'))this.mud.value=1
        const p=this.stage.localToWorld(want.set(x+side,y+.25,z))
        for(let i=0;i<16;i++) {const a=i/16*6.283, v=1.6+1.5*dust.lot();dust.puff({x:p.x+Math.cos(a)*1.1,y:p.y+.1,z:p.z+Math.sin(a)*1.1,vx:Math.cos(a)*v,vy:.3+.7*dust.lot(),vz:Math.sin(a)*v,size:.6+.4*dust.lot(),life:1.25,cover:heaps[this.flavour.heap].breath,rise:.14})}
        break
      }
      case 'still':
        sound?.hush()
        this.worn.visible=true
        this.sun.visible=this.dark=false
        this.served=0
        break
      case 'rise':
        sound?.after(this.flavour.heap)
        this.laidAt=this.play.time
        if(holders) {
          // Before the photograph comes they carry him off, out from under it.
          const was=holders.shift.x, away=this.aside(was)
          if(away!==was)holders.chase(t=>lerp(was,away,smoothstep(t,1.1,3.0)))
        }
        this.winds?.blow(2.6)
        for(const h of holders?.list??[])holders!.acts.set(h.id,[])
        this.speak('miss')
        break
      case 'laugh':
        if(holders)for(const [i,h] of holders.list.entries())holders.acts.set(h.id,[{do:'laugh',t:holders.time+i*.07,dur:1.7}] satisfies Act[])
        ctx.sceneCue?.('kid-disa-laugh',{gain:.8,distance:4})
        ctx.sceneCue?.('kid-vidar-giggle',{gain:.7})
        break
      case 'five':sound?.pop();break
      case 'page':break
      case 'top':case 'miss':case 'guest':break
    }
  }
  private lastWord() {
    const parting=this.host?.parting??[]
    if(parting.length)for(const id of parting)this.host!.say(id)
    else if(!this.told)this.speak('end')
  }
  /** One of those with the blanket says it. The last word only where the mission has said none of its own, and only once. */
  private speak(what:'miss'|'end') {
    const here=callers.filter((id):id is Caller=>!!this.holders?.list.some(h=>h.id===id)), who=here[(this.seed+(what==='end'?1:0))%here.length], own=this.flavour.miss.slice(11) as Caller
    if(!who||!this.host)return
    const by=what==='miss'&&here.includes(own)?own:who
    this.host.say('party-'+what+'-'+by)
    this.holders!.acts.set(by,[{do:'talk',t:this.holders!.time,dur:1.3}])
  }
  /** Where the blanket goes for the page: nobody stands with his head behind the photograph and his boots under it. Metres along x, from where it is now. */
  private aside(now:number) {
    const {holders,lens,stage,aspect}=this
    if(!holders||this.heapSide>0)return now
    const {eye,aim,fov}=lens.rest(this.heapSide,1,9)
    eyes.fov=lensFov(fov,aspect);eyes.aspect=aspect
    stage.localToWorld(eyes.position.set(...eye))
    eyes.lookAt(stage.localToWorld(spare.set(...aim)))
    eyes.updateMatrixWorld();eyes.updateProjectionMatrix()
    // How much of them is seen below the paper, from one step to the next away from the heap.
    const below=(x:number)=>holders.list.reduce((n,h)=>{
      const p=stage.localToWorld(spare.set(h.x+x,this.ground(h.x+x,h.z),h.z)).project(eyes), wide=.42/(aspect*Math.tan(eyes.fov*Math.PI/360)*Math.max(.5,Math.hypot(h.x+x-eye[0],h.z-eye[2])))
      if(p.x<-1-wide)return n
      const low=[-1,0,1].map(k=>edge(p.x+k*wide,aspect)).filter(e=>e!==undefined)
      return n+(low.length?Math.max(0,Math.max(...low)-p.y):0)
    },0)
    let best=now, least=below(now)
    for(let far=.15;far<4&&least>.02;far+=.15) {const much=below(now+far);if(much<least-.01) {least=much;best=now+far}}
    return best
  }
  private said=-1
  /** Whether the bar of this throw was played already: on a see-saw it belongs to the first of them. */
  private barred(n:number) {const was=this.said===n+this.round*3;this.said=n+this.round*3;return was}
  private invite() {
    if(!this.guest)return
    met(this.house.id)
    this.guestFrom.set(-this.heapSide*5.6,0,2.6)
    this.guestAt.at.copy(this.guestFrom)
    this.guestAt.roll=0
    this.guestT=-.75
    this.guestIs='come'
    this.guest.root.visible=true
  }
  /** A small cloud in their way: up metres over the ground, or so far below them. */
  private cloud(up:number) {
    const {dust,stage}=this, mid=stage.position, y=mid.y+(up>0?up:hem+this.high+up)
    for(let i=0;i<30;i++) {
      const a=i*2.39996, r=Math.sqrt((i+.5)/30)*9, life=up>0?6.4:5.4
      dust.puff({x:mid.x+Math.cos(a)*r+(up>0?1.5:4),y:y+(dust.lot()-.5)*4-r*.12,z:mid.z+Math.sin(a)*r*.8+(up>0?.6:1.8),vx:(dust.lot()-.5)*.5,vy:0,vz:(dust.lot()-.5)*.5,size:3.4+2.4*dust.lot()-r*.12,life,cover:.42,smoke:1,rise:0})
    }
  }

  // ---------- picture ----------
  private draw() {
    const {tumblers,heroes,spots,faces,worn,sun,play}=this
    for(const k of [0,1] as const) {
      const id=k?'joi':'aron', hero:Hero=heroes[id], tumbler=tumblers[k], placed=tumbler.place(this.centre(k,spots[k]),this.heading(k),this.time)
      hero.apply(placed.pose)
      tumbler.seat(hero.rig,placed)
      const spot=this.contacts[k]??=hero.rig.getObjectByName('Contact')!
      spot.visible=false
      hero.rig.visible=true
      faces[k].set(0,k?.72:.52,.10).applyQuaternion(tumbler.quaternion).add(tumbler.at)
    }
    this.canopy()
    this.blanket.draw()
    this.serve()
    worn.visible=play.phase==='fall'&&!sun.visible||worn.visible
  }
  /** The medal hangs up there like a second sun, in a free corner of the picture, until they take it along. */
  private shine(dt:number) {
    const {sun,play,tumblers,worn}=this
    if(sun.visible) {
      const fall=play.phase==='fall'?play.men[0].t:-1, u=smoothstep(fall,0,.55)
      want.set(0,middle.aron*.35,.24).applyQuaternion(tumblers[0].quaternion).add(tumblers[0].at)
      const {eye,aim,fov}=inside, tall=Math.tan(fov*Math.PI/360)*far
      ahead.subVectors(aim,eye).normalize()
      aside.set(-ahead.z,0,ahead.x).normalize()
      up3.crossVectors(aside,ahead)
      spare.copy(eye).addScaledVector(ahead,far).addScaledVector(up3,tall*(.60+(play.phase==='great'&&play.men[0].state==='air'?1.3*(1-smoothstep(play.men[0].t,1.1,2.1)):0))).addScaledVector(aside,-this.heapSide*tall*.52*clamp(this.aspect,.6,1.7))
      if(!this.shone) {this.shone=true;this.sunAt.copy(spare)}
      // At this speed it goes up with them: only sideways and against the lens it is slow.
      this.sunAt.y=spare.y
      this.sunAt.lerp(spare,1-Math.exp(-dt*4))
      sun.position.copy(this.sunAt).lerp(want,u)
      sun.scale.setScalar(lerp(.52,.10,u))
      sun.rotation.y=Math.PI+.35*Math.sin(this.time*.9)*(1-u)
      sun.visible=fall<.55
      worn.visible=!sun.visible
    }
  }
  private shone=false
  private readonly sunAt=new T.Vector3()
  private get high() {const [a]=this.play.men;return a.thrown===3?a.top:this.play.high}
  private readonly contacts:T.Object3D[]=[]
  /** They face the lens, and on the way into the blanket the way they leap. */
  private heading(k:Who) {
    const m=this.play.men[k], away=Math.atan2(apart[k]-this.from[k].x,-this.from[k].z)
    if(m.state==='away')return away
    if(m.state==='leap')return away+Math.atan2(Math.sin(Math.PI-away),Math.cos(Math.PI-away))*smoothstep(m.t/(times.land-times.leap),.35,1)
    if(this.heap?.look.flat) {
      // On his face he lies with his head away from the lens.
      const down=m.state==='down'?smoothstep(m.t,great.down-1.0,great.down-.2):m.state==='heap'||m.state==='up'&&!this.risen[k]?1:0
      if(down)return Math.PI*(1-down)
    }
    return Math.PI+(k?-.16:.16)
  }
  private stay(dt:number) {
    const {heroes,side,cast,watchers,time}=this
    for(const k of [0,1] as const) {
      const id=k?'joi':'aron', hero:Hero=heroes[id], x=(k?.88:-.52)*side
      hero.rig.position.set(x,this.ground(x,0),0)
      hero.rig.rotation.set(0,Math.PI-x*.1,0)
      hero.rig.visible=true
      hero.apply(heroPose(id,calm,time))
    }
    watchers.forEach(({id,path},i)=>cast.play(id,time,[{do:'toast',t:.4+i*.5},{do:'smile',t:-9},{do:'wave',t:1.2+i*.8,dur:1.3,arm:'L'}],{blocking:path}))
    const u=smoothstep(time,0,9)
    // The medal hangs on the left of the picture, so they stand on the right of it.
    const shift=1.45*clamp(this.aspect/1.6,.4,1.2)*smoothstep(time,2.5,calmly)
    inside.eye.set(side*lerp(2.6,1.9,u)+shift*.53,lerp(1.35,1.25,u),lerp(-6.9,-6.2,u)+shift*.15*side)
    inside.aim.set(shift*.963,1.28,.6+shift*.269*side)
    inside.fov=44
    void dt
  }

  /** Where the lens is. asked: what the mission would show. */
  view(asked:View,dt:number):View {
    const {now,begun,lens,faces,stage}=this
    if(!this.blend&&!now.eye.lengthSq()) {copy(asked,now);copy(asked,begun)}
    if(this.quiet)this.stay(dt)
    else {
      // It was away for the one picture that the photograph is made of.
      if(this.dark) {this.dark=false;this.sun.visible=true}
      this.draw()
      lens.heads.addVectors(faces[0],faces[1]).multiplyScalar(.5)
      const [one,two]=this.play.men, alone=this.play.phase==='throws'&&(one.state==='air')!==(two.state==='air')?one.state==='air'?0:1:undefined
      if(alone!==undefined)lens.heads.copy(faces[alone])
      // Up there it is the faces, and what turns over is followed by its middle.
      const men=this.play.men, turning=men.reduce((n,m)=>Math.max(n,m.trick?.kind==='sault'||m.trick?.kind==='knees'?1:0),0)
      lens.apart=alone===undefined?Math.abs(this.spots[0].y+.1-this.spots[1].y):0
      // Once the picture is taken it goes back until whoever flies along is in it as well.
      if(this.play.photographed&&men.every(m=>m.state==='hang')&&!this.wantsPhoto&&this.guestIs==='air')lens.apart=Math.max(lens.apart,1.75*smoothstep(men[0].t,2,2.6)*(1-smoothstep(men[0].t,4,4.6)))
      if(turning)lens.heads.y=lerp(lens.heads.y,(alone===undefined?(this.spots[0].y+this.spots[1].y)/2:this.spots[alone].y)+.35,.7)
      lens.page=this.paging
      lens.tight=1.6/clamp(this.aspect,1.23,1.6)-1
      lens.heads.y-=this.play.phase==='fall'&&this.play.holds?(jerk(fallen(this.play.men))+(this.bob[0]+this.bob[1])/2)*.8:0
      lens.frame(dt,this.play,inside)
      this.shine(dt)
      this.flash.value=this.wantsPhoto?1:this.flash.value*Math.exp(-dt*22)
      if(this.wantsPhoto&&this.sun.visible) {this.dark=true;this.sun.visible=false}
      this.guest?.frame(dt,this.guestAt)
    }
    stage.localToWorld(wanted.eye.copy(inside.eye))
    stage.localToWorld(wanted.aim.copy(inside.aim))
    wanted.fov=inside.fov
    this.blend=this.flavour.dissolve||this.win?.dissolve?1:Math.min(1,this.blend+dt/1.0)
    if(this.blend<1)turnViews(begun,wanted,this.blend**2*(3-2*this.blend),now)
    else copy(wanted,now)
    now.eye.y=Math.max(now.eye.y,this.ctx.ground(now.eye.x,now.eye.z)+.35)
    return now
  }

  /** The medal in the sky is not on the photograph: it would hang before somebody's face, and the paper gets one of its own. */
  private dark=false

  /** Where whoever looks on looks: at the two of them, in the world. */
  watch(out:T.Vector3) {return this.stage.localToWorld(out.addVectors(this.spots[0],this.spots[1]).multiplyScalar(.5))}

  /** They can be thrown once more, and have been already. */
  get throws() {return !this.quiet}
  get thrownAgain() {return this.round>0}
  /** Two seconds of it are for everybody. */
  get skippable() {return !!this.win&&!this.carded&&this.time>2}
  /** Past everything, to the page. */
  skip() {
    if(!this.win||this.carded)return
    if(this.quiet) {this.time=Math.max(this.time,calmly);return}
    this.play.finish()
    const {holders,sun,worn,guestAt}=this
    // Whoever has fallen into it already does not fall into it again.
    this.rake()
    this.hit(0);this.hit(1)
    this.stage.rotation.y=-this.stand!.yaw
    const away=this.aside(tooLate(this.heapSide))
    holders?.chase(()=>away)
    if(this.flavour.heap==='mud'||this.flavour.heap==='dung')this.mud.value=1
    this.shed.fill(true)
    // Both stand in it with their wigs on, somebody else lies in the blanket, and the lens is there already: this is the picture that is taken.
    for(const k of [0,1] as const) {
      this.risen[k]=true
      this.wigs[k].visible=true
      this.tumblers[k].become(stances.tada)
    }
    this.dark=false
    if(this.guest&&this.guestIs==='away')met(this.house.id)
    this.guestIs='caught'
    this.guestV=0
    if(this.guest) {
      this.guest.root.visible=true
      guestAt.at.set(away,hem-.42,0)
      guestAt.yaw=Math.PI-this.heapSide*.35
      guestAt.pitch=guestAt.roll=guestAt.loose=0
    }
    this.lens.snap()
    this.paging=this.blend=1
    if(this.winds) {this.winds.lay(this.lens.heap.x,.75,(x,z)=>this.ground(x,z));this.winds.blow(1.2)}
    this.stage.rotation.y=-this.stand!.yaw
    sun.visible=false
    worn.visible=true
    this.laidAt=-99
    if(this.carry)this.carry.root.visible=false
  }

  dispose() {
    for(const o of this.empty)o.visible=true
    for(const [o,mask] of this.twins)o.layers.mask=mask
    this.grass?.()
    for(const sign of this.signs)sign.dispose()
    this.word?.remove()
    this.medal.dispose()
    this.photo.dispose()
    this.blanket.dispose()
    this.brought?.dispose()
    if(this.lent&&this.win?.heap) {
      const {root}=this.win.heap, {parent,position,quaternion,scale,visible}=this.lent
      root.removeFromParent()
      parent?.add(root)
      root.position.copy(position)
      root.quaternion.copy(quaternion)
      root.scale.copy(scale)
      root.visible=visible
    }
    this.bits?.dispose()
    this.carry?.dispose()
    this.winds?.dispose()
    for(const g of this.guests) {g.dispose?.();g.root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})}
    for(const o of [...this.toppings,...this.wigs])o.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()})
    for(const x of this.own)x.dispose()
    this.shelf.dispose()
  }
}
const eyes=new T.PerspectiveCamera(50,1.6,.1,100)
const wanted=makeView(), inside=makeView(), want=new T.Vector3(), axis=new T.Vector3(), up3=new T.Vector3(), ahead=new T.Vector3(), aside=new T.Vector3(), spare=new T.Vector3()
/** Metres from the lens to the medal in the sky. */
const far=3.7
/** Up quickly, a little too far, and there. */
const spring=(t:number)=>t<=0?0:1-Math.exp(-t*7.5)*Math.cos(t*11)

/** Mud from cap to boots. Only eyes and teeth stay as they are. */
export function muddy(heroes:HeroPair,mud:{value:number},dung:boolean) {
  let paint:T.MeshLambertMaterial|undefined
  heroes.root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!o.geometry.attributes.surf)return
    paint??=o.material as T.MeshLambertMaterial
    let part:T.Object3D|null=o
    while(part&&part.name!=='Mouth'&&part.name!=='Eye')part=part.parent
    const {surf}=o.geometry.attributes as Record<string,T.BufferAttribute>
    // How far the muck stands open: over 1 is face. Cut in the shader, for the corners of the mesh are too far apart.
    const open=dung?new Float32Array(surf.count):undefined
    if(open)o.geometry.setAttribute('faceOpen',new T.BufferAttribute(open,1))
    // Whatever has ten more than its own number is clean, and twenty more is a face: it comes up out of the mud as they do.
    if(part) {for(let i=0;i<surf.count;i++)surf.setX(i,surf.getX(i)+10);return}
    if(o.name!=='Head · surface')return
    // They had goggles on, and they laugh: teeth are the one thing on a head that is white.
    const eyes=o.parent!.children.filter(e=>e.name==='Eye'), at=o.geometry.attributes.position, dye=o.geometry.attributes.color, {x:ex,y:ey}=eyes[0].position
    for(let i=0;i<surf.count;i++) {
      const x=at.getX(i)+o.position.x, y=at.getY(i)+o.position.y, z=at.getZ(i)+o.position.z
      // Out of the good heap come two faces that laugh: only cap and coat are brown.
      const goggles=Math.max(0,Math.abs(x)-Math.abs(ex))**2/30+(y-ey-.4)**2/21
      if(open)open[i]=Math.max(-2,2-Math.max(Math.min((x/8.6)**2+((y-ey+3.2)/8.4)**2,goggles),1+(2-z)*.25))
      if(z>2&&(!dung&&goggles<1||y<ey&&dye&&Math.min(dye.getX(i),dye.getY(i),dye.getZ(i))>.5))surf.setX(i,surf.getX(i)+10)
      else if(z>1&&y<ey+4.5)surf.setX(i,surf.getX(i)+20)
    }
  })
  if(!paint)return
  const before=paint.onBeforeCompile
  paint.onBeforeCompile=(shader,renderer)=>{
    before.call(paint,shader,renderer)
    shader.uniforms.mud=mud
    shader.vertexShader=(dung?'attribute float faceOpen;varying float vOpen;\n':'')+'varying float vClean;varying float vFace;varying vec3 vClod;\n'+shader.vertexShader.replace('vSurf = surf;',(dung?'vOpen=faceOpen;':'')+'vFace=step(19.5,surf);vClean=step(9.5,surf)-vFace;vSurf=surf-10.*vClean-20.*vFace;vClod=position;')
    shader.fragmentShader=(dung?'varying float vOpen;\n':'')+'uniform float mud;\nvarying float vClean;varying float vFace;varying vec3 vClod;\nfloat muddy=0.,clod=0.;\n'+lumps+shader.fragmentShader
      // Here and there the jacket looks out, so that it is still them, and the hair has it all. mud goes from 1 to .55 as it falls off: then only some lumps are left on the face.
      .replace('#include <color_fragment>',`#include <color_fragment>
clod=lumps(vClod*.16)*.68+lumps(vClod*.55)*.32;
{float cloth=1.-min(1.,vSurf),off=clamp((1.-mud)/.45,0.,1.);muddy=smoothstep(0.,.4,mud)*(1.-smoothstep(.35,.65,vClean))${dung?'':'*mix(1.,smoothstep(.36+.05*off,.40+.05*off,clod),cloth)'};
float lump=mix(-.1,.53,off);muddy*=mix(1.,smoothstep(lump,lump+.05,clod),smoothstep(.2,.8,vFace));${dung?'muddy*=1.-smoothstep(.97,1.03,vOpen);':''}
float was=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.150,.086,.045)*(.62+.35*sqrt(was))*(.62+.85*smoothstep(.34,.80,clod)),muddy);}`)
      // Wet in drops, not all over: a wet man, and no statue.
      .replace('#include <opaque_fragment>','outgoingLight+=muddy*(smoothstep(.56,.72,clod)*.22*sunGlint*vec3(1.,.95,.86)-sunGlint*.10-pow(1.-facing,3.)*vec3(.17,.20,.26));\n#include <opaque_fragment>')
  }
  paint.customProgramCacheKey=()=>dung?'party-dung':'party-mud'
}

/** A camera flashes at them from where the lens is: bright where they look at it, dark at the edge, and nothing on the valley behind them. */
function flashed(heroes:HeroPair,flash:{value:number}) {
  const paints=new Set<T.MeshLambertMaterial>()
  heroes.root.traverse(o=>{if(o instanceof T.Mesh&&o.geometry.attributes.surf)paints.add(o.material as T.MeshLambertMaterial)})
  for(const paint of paints) {
    const before=paint.onBeforeCompile, key=paint.customProgramCacheKey
    paint.onBeforeCompile=(shader,renderer)=>{
      before.call(paint,shader,renderer)
      shader.uniforms.flash=flash
      shader.fragmentShader='uniform float flash;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>','outgoingLight+=flash*diffuseColor.rgb*vec3(1.,.97,.92)*(.10+.90*facing*facing);\n#include <opaque_fragment>')
    }
    // Mud and flash together are a third program.
    const own='party-flash '+key.call(paint)
    paint.customProgramCacheKey=()=>own
  }
}

const turns='party-turn'
/** How many have got into the blanket of this mission, so that it is somebody else than last time. A storage that is full or shut changes nothing. */
/** The same for whoever has no storage: as long as this sitting lasts. */
const sitting=new Map<string,number>()
const most=999
const nameOf=(id:string)=>{let n=7;for(const c of id)n=(n*31+c.charCodeAt(0))%9973;return n%60}
const kept=():Record<string,unknown>=>{
  try {
    const all:unknown=JSON.parse(localStorage.getItem(turns)??'{}')
    return all&&typeof all==='object'&&!Array.isArray(all)?all as Record<string,unknown>:{}
  } catch {return {}}
}
export function turnOf(id:string) {
  const n=kept()[id], here=sitting.get(id)??0
  // Whatever stands there that is not a count of ours is no count at all.
  return Math.max(here,typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=most?n:0)
}
/** Somebody has got into the blanket and was seen: the next one is another one. */
function met(id:string) {
  const n=(turnOf(id)+1)%(most+1)
  sitting.set(id,n)
  try {localStorage.setItem(turns,JSON.stringify({...kept(),[id]:n}))} catch { /* This sitting still knows. */ }
}
export { falls }
export type { CastId, StorySpeaker }