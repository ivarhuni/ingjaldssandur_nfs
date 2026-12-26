import * as T from 'three'
import { hasTallCab, isTractor, makeTune } from './cars'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { withLanPlate } from './lan'
import { tracks } from './tracks'
import { Shadows } from './shadows'
import type { FieldContext, FieldMode } from './field'
import type { Car, Drive, VehicleModel } from './types'
import { arenaFloor, arenaSkids } from './arena-floor'
import { arenaAwardLabel, arenaEdgeTip, arenaPowerTip, townSummary } from './arena-guidance'
import { ArenaDriver, ArenaRound, arenaDuration, arenaLayout, arenaRadius, reentry, trickCooldown, wrapHeading,
  type ArenaLayout } from './arena-sim'
import { TownSet } from './arena-town'
import { fleckTint } from './arena-fleck'
import { makeSoapbox, soapboxPortrait, type Soapbox } from './soapbox'
import { isIcelandic, tr } from './i18n'
import { arenaName } from './arena-name'
import { ArenaJuice, arenaFx, townFx, type TownFx } from './arena-fx'
import { ArenaMotors, ArenaAudio, ArenaEventDigest, type ArenaListener, type ArenaSound } from './arena-audio'
import { ArenaItems } from './arena-items'
import { ArenaItemSounds, itemMix } from './arena-item-sounds'
import type { ItemCue } from './item-sounds'
import type { ImpactKind } from './impact-kit'
import { ArenaItemsView } from './arena-items-view'
import { ArenaSeatInput, SharedLens, arenaHumans, arenaPartner, lensCap, pairSplit, seatColours, seatMark, seatMarkScale, seatRanking, sofaSlots, type ArenaSeats, type ArenaView } from './arena-seats'
import { ArenaGroup, deckLamps, type DeckLamps } from './arena-group'
import type { SeatsMany } from './seats-many'
import type { SplitChoice } from './split-layout'
import { dialOf, speedo, type Speedo } from './speedo'
import './hud-item.css'
import './arena-items.css'
import './arena.css'
import './arena-group.css'
import { lampField } from './lamp-field'

export const arenaTrack=tracks.find(t=>t.id==='airport')!
const english=new Intl.NumberFormat('en')
// Some Chromium builds silently fall back to English for is-IS.
function points(value:number) {
  const text=english.format(value)
  return isIcelandic()?text.replace(/[,.]/g,c=>c===','?'.':','):text
}

function rivalTag(name:string, stripe:string) {
  const c=document.createElement('canvas')
  c.width=320
  c.height=96
  const g=c.getContext('2d')!
  g.transform(1,0,-.16,1,12,0)
  g.fillStyle='#061322f5'
  g.fillRect(0,0,296,71)
  g.fillStyle=stripe
  g.fillRect(0,0,14,71)
  g.beginPath()
  g.moveTo(128,71)
  g.lineTo(150,96)
  g.lineTo(172,71)
  g.fill()
  g.fillStyle='#fff'
  g.font='700 54px "Barlow Condensed", sans-serif'
  g.textAlign='center'
  g.fillText(name.toUpperCase(),153,54,257)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const tag=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
  tag.name='Arena rival'
  return tag
}

// A person's seat marker on a pair round: the seat number in dark ink on the
// seat's colour, like the HUD badge, with a point down to the car. It keeps
// one size on screen (seatMark) and draws over the town, so each person can
// find their own car at every zoom, near or far, in front or behind.
function seatMarker(seat:number) {
  const c=document.createElement('canvas')
  c.width=192
  c.height=224
  const g=c.getContext('2d')!
  const ink='#06121f', colour=seatColours[seat]
  g.lineJoin='round'
  g.lineWidth=10
  g.beginPath()
  g.moveTo(38,8); g.lineTo(184,8); g.lineTo(154,166); g.lineTo(118,166)
  g.lineTo(96,216); g.lineTo(74,166); g.lineTo(8,166)
  g.closePath()
  g.fillStyle=colour
  g.strokeStyle=ink
  g.fill()
  g.stroke()
  g.fillStyle=ink
  g.font='800 italic 184px "Barlow Condensed", sans-serif'
  g.textAlign='center'
  g.textBaseline='alphabetic'
  g.fillText(String(seat+1),98,152)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mark=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,depthTest:false,
    sizeAttenuation:false,toneMapped:false}))
  mark.center.set(.5,0)
  mark.renderOrder=20
  mark.name='Arena seat '+(seat+1)
  return mark
}

// A ring in the seat's colour on the deck under a person's car, so the car
// reads even when its marker sits over a busy corner.
function seatRing(seat:number) {
  const ring=new T.Mesh(new T.RingGeometry(2.25,2.75,48).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:seatColours[seat],transparent:true,opacity:.9,depthWrite:false,toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
  ring.name='Arena seat ring '+(seat+1)
  ring.renderOrder=2
  return ring
}

function flakes(root:T.Group,town:boolean) {
  const count=108
  const batch=new T.InstancedMesh(new T.BoxGeometry(.045,.035,.35),
    new T.MeshBasicMaterial({toneMapped:false}),count)
  batch.name='Impact flecks'
  batch.frustumCulled=false
  batch.count=0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(batch)
  const pool=Array.from({length:count},()=>({x:0,z:0,y:0,floor:0,vx:0,vz:0,vy:0,age:1}))
  const mesh=new T.Object3D(), tint=new T.Color()
  let next=0
  // y: the height the bump happened at, so flecks burst off the mound or the loft.
  function emit(x:number,z:number,y=0) {
    for(let i=0;i<18;i++) {
      const p=pool[next]
      next=(next+1)%count
      p.x=x; p.z=z; p.y=.64+y; p.floor=y; p.age=0
      const a=2.4*i+next, v=2+i*.44
      p.vx=Math.sin(a)*v; p.vz=Math.cos(a)*v; p.vy=2+(i%6)*.62
    }
  }
  function draw(dt:number) {
    batch.count=0
    for(const p of pool) {
      if(p.age>.53 || p.y<p.floor) continue
      p.age+=dt
      p.vy-=23*dt
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt
      mesh.position.set(p.x,p.y,p.z)
      mesh.rotation.set(-Math.atan2(p.vy,Math.hypot(p.vx,p.vz)),Math.atan2(p.vx,p.vz),0,'YXZ')
      mesh.scale.setScalar(Math.max(0,1-p.age*1.88))
      mesh.updateMatrix()
      batch.setMatrixAt(batch.count,mesh.matrix)
      batch.setColorAt(batch.count,fleckTint(p.age,town,tint))
      batch.count++
    }
    if(batch.count) {
      batch.instanceMatrix.needsUpdate=true
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true
    }
  }
  return {emit,draw}
}

// What the frame loop drives on any arena body: a garage vehicle in the
// ring, a soapbox toy in the crate town (D2).
type ArenaBody = Pick<VehicleModel,'root'|'axles'|'update'|'resetMotion'>
type Entry = {car:ArenaBody,model?:VehicleModel,toy?:Soapbox,tag?:T.Sprite,name:string,height:number,
  x:number,z:number,yaw:number,impact:number,off:boolean,depth:number,across:number,lift:number,
  seat:number,ring?:T.Mesh}

// With two people on one screen each of their cars carries its seat's
// marker and ring, so each can find their own. Names float only over the
// cars of a LAN room.
function entry(ctx:FieldContext, arena:T.Group, d:ArenaDriver, mine:boolean, car:ArenaBody, height:number, pair:boolean):Entry {
  Shadows.prepare(car.root)
  arena.add(car.root)
  const seat=pair && mine ? d.slot : -1
  const name=ctx.lan?.players[d.slot]?.name ?? d.car.model
  const tag=seat>=0 ? seatMarker(seat) : ctx.lan && !mine ? rivalTag(name,ctx.lan.players[d.slot] ? seatColours[0] : '#ff592b') : undefined
  const ring=seat>=0 ? seatRing(seat) : undefined
  if(tag) arena.add(tag)
  if(ring) arena.add(ring)
  return {car,tag,name,height,x:d.x,z:d.z,yaw:d.yaw,impact:0,off:false,depth:0,across:0,lift:0,seat,ring}
}

function vehicleEntry(ctx:FieldContext, arena:T.Group, d:ArenaDriver, mine:boolean, pair:boolean) {
  const build=()=>makeVehicle(d.car,mine?ctx.tune(d.car):makeTune(d.car))
  const car=ctx.lan?withLanPlate(ctx.lan,d.slot,d.car.id,build):build()
  if(mine)dressSagaCar(d.car,car)
  ctx.prepareVehicle?.(car)
  const height=hasTallCab(d.car)?3.27:d.car.id==='rover'?2.93:2.32
  return {...entry(ctx,arena,d,mine,car,height,pair),model:car}
}

// D1: the player's own driver rides the flag; a rival's flag never repeats it.
function toyEntry(ctx:FieldContext, arena:T.Group, d:ArenaDriver, mine:boolean, pair:boolean) {
  const own=ctx.portrait
  // Two people: the profile's driver rides seat one; seat two takes its car's own.
  const toy=makeSoapbox(d.car,{portrait:mine && (!pair || d.slot===0) ? own ?? soapboxPortrait(d.car.id) : soapboxPortrait(d.car.id,own)})
  const car:ArenaBody={root:toy.root,axles:{front:-toy.axle,rear:toy.axle,radius:.36},
    update:(dt,speed,_steer,_brake,_boost,motion)=>toy.update(dt,speed,motion)}
  return {...entry(ctx,arena,d,mine,car,toy.theme.cab?3.35:2.75,pair),toy}
}

// The ring's three powers as one picture each: foam, a bale and a tedder.
const powerArt=`<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true">
          <g><circle cx="12" cy="20" r="9"/><circle cx="22" cy="8" r="5"/><circle cx="26" cy="21" r="3"/><path d="M7 20q0-5 5-5"/></g>
          <g><path d="M4 12L15 5Q27 1 29 15L28 20L16 28M12 8Q22 5 24 22"/><ellipse cx="11" cy="20" rx="8" ry="9"/><path d="M9 18q4-4 6 2t-7 4"/></g>
          <g><circle cx="16" cy="16" r="5"/><path d="M16 11V3H9m7 18v8h7m-2-13h8V9m-18 7H3v7"/></g>
        </svg>`

function ringRadar(game:ArenaRound, lan:FieldContext['lan'], pair:boolean) {
  return `<circle r="33" fill="#051422e8" stroke="#fd5f39" stroke-width="1.25"/>
    <circle r="28" fill="none" stroke="#ff744c" stroke-width=".8" stroke-dasharray="2 3"/>
    <circle r="8.3" fill="none" stroke="#91b9c4" stroke-width=".6"/>
    ${game.field.map(d=>`<circle class="mark" r="2.32" fill="${markColour(d.slot,pair,!!lan?.players[d.slot])}" stroke="#141d29" stroke-width=".45" />`).join('')}`
}

function townRadar(game:ArenaRound, scale:number, pair:boolean) {
  const town=game.town!, corner=town.plan.apothem/Math.cos(Math.PI/8)*scale
  const points=Array.from({length:8},(_,i)=>{
    const a=(i+.5)*Math.PI/4
    return (Math.cos(a)*corner).toFixed(2)+','+(Math.sin(a)*corner).toFixed(2)
  }).join(' ')
  return `<polygon points="${points}" fill="#051422e8" stroke="#fd5f39" stroke-width="1.6"/>
    <circle r="${(10*scale).toFixed(2)}" fill="#ffc61a33" stroke="#ffc61a" stroke-width=".7"/>
    ${game.field.map(d=>`<circle class="mark" r="2.32" fill="${markColour(d.slot,pair,false)}" stroke="#141d29" stroke-width=".45" />`).join('')}`
}

// A radar dot: the other person's seat colour, a LAN driver's blue or a bot's orange.
// The seat marker's foot stands this far over the car's roof.
const markLift=.2

const markColour=(slot:number,pair:boolean,lan:boolean)=>pair && slot<2 ? seatColours[slot] : lan ? '#a3c2ff' : '#ff7044'

function label(element:Element,value:string) {
  if(element.textContent!==value) element.textContent=value
}

const coast:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

/** A lens for one seat's half of a split view. */
export type ArenaLens = {eye:T.Vector3, target:T.Vector3, fov:number}
/** The split view's layout this frame: dynamic's divider opening (0 one picture) and angle in degrees. */
export type ArenaFrame = {choice:SplitChoice, w:number, angle:number}
// K13: two people on one screen. Each seat's hints name its own keys or pad;
// a split view draws through the stage's two-lens field pass.
export type ArenaOptions = {
  pickups?:boolean
  seats?:ArenaSeats
  view?:ArenaView
  /** The split view's layout (the profile's split screen, t3/split-layout); side by side by default. */
  layout?:SplitChoice
  /** The second person's car; a bot's car for seat two by default. */
  partner?:Car['id']
  seatHint?(seat:0|1, action:'item'|'boost'|'brake'|'shiftUp'|'shiftDown'|'itemBack'):string
  drawPair?(top:ArenaLens, bottom:ArenaLens, dt:number, driver?:VehicleModel, frame?:ArenaFrame):void
  /** Up to four people, who sit down in the ring itself before the round begins. */
  sofa?:SeatsMany
}

// Everything one seat's HUD reads and writes. One player has one; two
// people each have their own, laid out side by side or one per half.
type SeatHud = {
  seat:number
  panel:HTMLElement
  fields:Record<string,HTMLElement>
  markers:SVGCircleElement[]
  arrow:SVGPathElement
  stick:SVGCircleElement
  selected:number
  nearEdge:boolean
  dial?:Speedo
  // Key names follow the active device and bindings.
  keys:{boost:string,use:string,swap:string,brake:string,item:string}
}
const nobody:readonly SeatHud[]=[]

export class Arena implements FieldMode {
  readonly game: ArenaRound
  /** The town's props, debris and restock art; undefined in the ring. */
  readonly set: TownSet | undefined
  /** People driving on this screen: one, or two in a local pair. */
  readonly seats:ArenaSeats
  readonly view:ArenaView
  /** How a split view cuts the screen; dynamic is one capped shared lens that splits when the pair is far apart. */
  layout:SplitChoice
  /** The car this screen listens from: a LAN driver's own, or the first seat's. */
  private local:number
  private readonly root:T.Group
  private readonly eye=new T.Vector3()
  private readonly target=new T.Vector3()
  private readonly drivers: Entry[]
  private engines:ArenaMotors
  private readonly impact:ReturnType<typeof flakes>
  private readonly powers:ReturnType<typeof arenaFx>|undefined
  private readonly scale:number
  private lastHit=0
  private townCursor=1
  // Kassaveisla juice: shared-bus sounds, comic words and pops, camera kick.
  private readonly audio:ArenaAudio|undefined
  private readonly juice=new ArenaJuice()
  // K9: shared items in the local town; never in the ring or a LAN room.
  private readonly items:ArenaItems|undefined
  private readonly itemView:ArenaItemsView|undefined
  private readonly itemSounds:ArenaItemSounds[]=[]
  private readonly itemAt={pan:0,distance:0}
  private itemCursor=0
  private readonly words:TownFx|undefined
  private readonly kick=new T.Vector3()
  private readonly heldEye=new T.Vector3()
  private readonly heldTarget=new T.Vector3()
  // Car poses as last drawn, so a hit-stop freezes the whole frame.
  private readonly heldPoses:{position:T.Vector3,quaternion:T.Quaternion}[]=[]
  private readonly digest=new ArenaEventDigest()
  private readonly listener:ArenaListener={x:0,z:0,azimuth:0}
  private wordQuiet=-Infinity
  private lastSound=0
  private readonly skids:ReturnType<typeof arenaSkids>
  private readonly controls:(Drive|undefined)[]=[]
  private huds:SeatHud[]
  // Two seats: their drives' router, the shared lens, and the second
  // seat's chase lens in a split view.
  private seatInput:ArenaSeatInput|undefined
  private lens:SharedLens|undefined
  private readonly drawPair:ArenaOptions['drawPair']
  private readonly seatHint:ArenaOptions['seatHint']
  private readonly lenses:[ArenaLens,ArenaLens]
  private readonly heldLens={eye:new T.Vector3(),target:new T.Vector3()}
  private readonly frame:ArenaFrame
  // Side by side and dynamic: the seam between the pictures, in seat colours.
  private divider:HTMLElement|undefined
  private dividerShown={angle:NaN,open:NaN}
  private partnerAzimuth=0
  private previous:unknown
  private transmitted=-1
  private elapsed=0
  private ended=false
  private azimuth:number
  // Key names are looked up four times a second on the frame clock, so
  // they also refresh while the round waits.
  private keyAge=Infinity
  // Four on one sofa: the way in, and the whole round for three or four.
  private readonly group:ArenaGroup|undefined
  /** The cars that have lamps; a soapbox car has none. */
  private readonly beams:DeckLamps=[]
  private readonly floor=new T.Vector3()
  private cleared=false
  /** The glass of a round for two waits, laid out and unseen, until its lens stands. */
  private veiled=false
  constructor(private ctx:FieldContext, layout:ArenaLayout='ring', options:ArenaOptions={}) {
    const lan=ctx.lan
    // A LAN room keeps one person per screen.
    this.seats=!lan && options.seats===2 ? 2 : 1
    this.view=this.seats===2 && options.view==='split' ? 'split' : 'shared'
    this.layout=options.layout ?? 'side'
    this.frame={choice:this.layout,w:1,angle:0}
    const pair=this.seats===2
    const roster=lan?.players.map(p=>p.car) ?? (pair ? [ctx.car.id,options.partner ?? arenaPartner(ctx.car.id)] : [ctx.car.id])
    this.game=new ArenaRound(roster,arenaLayout(layout,!!lan))
    const town=this.game.town
    this.local=lan?.slot ?? 0
    const humans=lan ? [this.local] : arenaHumans(this.seats)
    this.engines=new ArenaMotors(this.game.field,this.local,ctx.winter)
    this.root=arenaFloor(ctx,this.game.field.length,this.game.layout)
    if(town) {
      this.set=new TownSet(town.breakables,{motion:ctx.motion!==false,plan:town.plan})
      this.root.add(this.set.root)
    }
    const {sofa}=options
    this.drivers=this.game.field.map(d=>(town?toyEntry:vehicleEntry)(ctx,this.root,d,humans.includes(d.slot),pair && !sofa))
    for(const p of this.drivers) this.heldPoses.push({position:p.car.root.position.clone(),quaternion:p.car.root.quaternion.clone()})
    this.impact=flakes(this.root,!!town)
    this.skids=arenaSkids(this.root)
    this.powers=town ? undefined : arenaFx(this.root,this.game)
    if(town) {
      this.words=townFx(this.root)
      // The puffs stay; no word stands in the world.
      for(const word of this.root.children.filter(o=>o.name==='Comic word')) word.removeFromParent()
      this.audio=new ArenaAudio(ctx.impact,ctx.townSound)
    }
    this.azimuth=this.drivers[this.local].yaw
    this.scale=town ? 30/town.plan.apothem : 31/arenaRadius
    this.huds=humans.map(seat=>this.seatHud(seat,pair))
    for(const hud of this.huds) ctx.hud.append(hud.panel)
    this.lenses=[{eye:this.eye,target:this.target,fov:55},{eye:new T.Vector3(),target:new T.Vector3(),fov:55}]
    if(pair) {
      this.seatInput=new ArenaSeatInput(2,!town)
      this.partnerAzimuth=this.drivers[1].yaw
      if(this.view==='shared') this.lens=new SharedLens(this.azimuth)
      else this.splitLayout()
      this.drawPair=options.drawPair
      this.seatHint=options.seatHint
    }
    if(town && !lan) {
      // On the sofa anybody may still sit down; `begin` takes away what nobody needs.
      const hands=sofa ? sofaSlots : humans
      this.items=new ArenaItems(this.game,{humans:hands,pickups:options.pickups!==false})
      this.itemView=new ArenaItemsView(this.items,this.game,hands,this.huds.map(h=>h.panel),ctx.winter)
      this.root.add(this.itemView.root)
      for(const seat of hands) this.itemSounds.push(new ArenaItemSounds(this.items,this.game,seat,{chime:hz=>ctx.chime?.(hz),
        impact:(kind,intensity,x,z)=>this.itemImpact(kind,intensity,x,z),
        cue:(cue,x,z)=>this.itemCue(cue,x,z)}))
    }
    if(sofa && this.lens) {
      this.group=new ArenaGroup(ctx,this.game,this.root,this.drivers,sofa,{marker:seatMarker,ring:seatRing,points})
      this.veiled=true
      for(const hud of this.huds) hud.panel.style.visibility='hidden'
    }
  }

  // Everybody has sat down. Three or four play under the group's lens and glass; two under the round's own.
  private begin({kind,lead,slots}:ArenaGroup) {
    // Anybody may have taken any car, and the first seat may be empty.
    this.local=kind==='many' ? sofaSlots[lead] : 0
    this.engines=new ArenaMotors(this.game.field,this.local,this.ctx.winter)
    this.azimuth=this.drivers[0].yaw=this.game.field[0].yaw
    if(this.lens) this.lens.azimuth=this.azimuth
    this.seatItems(slots)
    if(kind==='two') return
    for(const hud of this.huds) {hud.dial?.dispose();hud.panel.remove()}
    this.huds=[]
    this.lens=undefined
  }
  // The lens of a round for two stands: its glass comes on, and the count with it.
  private unveil() {
    this.veiled=false
    for(const {panel} of this.huds) {
      panel.style.visibility=''
      panel.animate?.([{opacity:0},{opacity:1}],{duration:260,easing:'ease-out'})
    }
  }

  // The town's prizes were laid out for a full sofa: an empty seat is a car
  // like the others, with no mark on the ground and no sound of its own.
  private seatItems(slots:readonly number[]) {
    const {items,itemView,itemSounds}=this
    if(!items || !itemView) return
    for(const [slot,car] of items['cars'].entries()) car.assisted=!(car.bot=!slots.includes(slot))
    itemView.root.children.filter(o=>o.name==='Arena item reticle')
      .forEach((mark,i)=>{if(!slots.includes(sofaSlots[i])) mark.removeFromParent()})
    const seats=itemView['seats']
    seats.splice(0,seats.length,...seats.filter(s=>slots.includes(s.seat)))
    itemSounds.splice(0,itemSounds.length,...itemSounds.filter(s=>slots.includes(s.seat)))
  }
  // The round is over and the cars roll to their row: nothing flies on.
  private clearItems() {
    const deck=this.items?.deck
    if(!deck) return
    deck.shots.length=0
    for(const s of deck.states) {s.held=null;s.rolling=s.warning=s.firing=s.windup=s.shield=s.turbo=0}
  }

  // One seat's glass: its number and its count, the clock, the dial, and in the
  // ring the power it holds as a picture. No words. A LAN room, where everybody
  // looks at a screen of their own, keeps its names, places and tips.
  private seatHud(seat:number, pair:boolean):SeatHud {
    const town=this.game.town, lan=this.ctx.lan
    const panel=document.createElement('div')
    panel.className=(town ? 'arena-hud town' : 'arena-hud')+(lan ? '' : ' quiet')+(pair ? ' pair '+this.panels+' seat-'+(seat+1) : '')
    if(pair) panel.style.setProperty('--seat',seatColours[seat])
    const radar=`
      <div class="arena-map">
        <svg viewBox="-37 -37 74 74" aria-label="${tr('Arena radar','Ratsjá á keppnisvellinum')}">
          ${town ? townRadar(this.game,this.scale,pair) : ringRadar(this.game,lan,pair)}
          <circle class="stick" r="3.6" fill="#07111b" stroke="#07111b" stroke-width="1"/>
          <path d="M0-4L3.5 3.4L0 2.2L-3.5 3.4Z" fill="${pair ? seatColours[seat] : '#71f7ff'}" stroke="#fff" stroke-width=".5"/>
        </svg>
      </div>`
    const power=(words:string)=>`
      <div class="arena-power" data-ring="power">
        ${powerArt}
        <span>${words}</span>
      </div>`
    const load='<span class="arena-reload"><i data-ring="load"></i></span>'
    panel.innerHTML=lan ? `
      <div class="arena-standing"><span>${tr('Place','Sæti')} <strong data-ring="place"></strong></span><span>${tr('Points','Stig')} <strong data-ring="score"></strong></span></div>
      <div class="arena-clock" data-ring="clock"></div>
      <div class="arena-top"><span data-ring="rival"></span><strong data-ring="leader"></strong></div>
      <div class="arena-call" data-ring="cue" role="status"></div>
      <div class="arena-combo" data-ring="combo"></div>`+radar+power(`<strong data-ring="tool"></strong>${load}
        <b data-ring="use"></b> <span data-ring="state"></span> <b data-ring="swap"></b> ${tr('Switch','Skipta')}`)+`
      <div class="arena-charge"><span class="arena-pace"><strong data-ring="speed"></strong> km/h</span>
        <div><span data-ring="tank"></span></div>
        <b data-ring="key"></b> ${tr('Boost','Nitró')}</div>
      <div class="arena-tip" data-ring="tip"></div>` : `
      <div class="arena-tile"${pair ? ' data-seat="'+(seat+1)+'"' : ''}>${pair ? '<b aria-label="'+tr('Player','Leikmaður')+' '+(seat+1)+'">'+(seat+1)+'</b>' : ''}<strong data-ring="score">0</strong></div>
      <div class="arena-clock" data-ring="clock"></div>
      <div class="arena-call" data-ring="cue" role="status"></div>`+radar+(town ? '' : power(load+'<b data-ring="use"></b>'))
    const fields:Record<string,HTMLElement>={}
    for(const el of panel.querySelectorAll<HTMLElement>('[data-ring]')) fields[el.dataset.ring!]=el
    const dial=typeof HTMLCanvasElement==='undefined'?undefined:speedo(this.ctx,town?'kart':seat?'runabout':dialOf(this.ctx.car),{host:panel})
    return {seat,panel,fields,dial,markers:Array.from(panel.querySelectorAll<SVGCircleElement>('.arena-map circle.mark')),
      stick:panel.querySelector('.arena-map circle.stick')!,arrow:panel.querySelector('.arena-map path')!,
      selected:-1,nearEdge:false,
      keys:{boost:'Shift',use:'E',swap:'Q',brake:'S',item:'V'}}
  }

  private simulate(dt:number,drive:Drive,second?:Drive) {
    const lan=this.ctx.lan
    if(lan && !lan.ready()) { this.elapsed=0; return false }
    if(lan && !lan.host) {
      this.elapsed+=dt
      lan.send(drive)
      if(lan.snapshot!==this.previous) {
        this.previous=lan.snapshot
        if(this.game.receive(lan.snapshot)) this.elapsed=0
      }
      return true
    }
    this.controls[0]=drive
    if(this.group?.waiting) return true
    if(this.seatInput) {
      const live=this.game.time>=0 && !this.game.done
      if(this.group?.wide) {this.game.advance(dt,this.group.drives(live,this.items));return true}
      this.game.advance(dt,this.seatInput.route([drive,second],live,this.items))
      return true
    }
    if(lan) for(let i=1;i<lan.players.length;i++) {
      this.controls[i]=lan.connected(i) ? lan.input(i) ?? coast : undefined
    }
    this.game.advance(dt,this.controls)
    if(lan && (this.game.done || this.game.tick-this.transmitted>=5)) {
      lan.publish(this.game.snapshot())
      this.transmitted=this.game.tick
    }
    return true
  }

  private keyNames(dt:number) {
    this.keyAge+=dt
    if(this.keyAge<.25) return
    this.keyAge=0
    for(const {seat,keys} of this.huds) {
      const pair=this.seatHint, hint=this.ctx.hint
      if(pair && seat<2) {
        // A seat's ring power is its own Use item; Aim behind with it switches.
        const s=seat as 0|1
        keys.boost=pair(s,'boost')
        keys.use=pair(s,'item')
        keys.swap=pair(s,'itemBack')+'+'+keys.use
        keys.brake=pair(s,'brake')
        keys.item=keys.use
        continue
      }
      keys.boost=hint?.('boost') ?? 'Shift'
      keys.use=hint?.('shiftUp') ?? 'E'
      keys.swap=hint?.('shiftDown') ?? 'Q'
      keys.brake=hint?.('brake') ?? 'S'
      keys.item=hint?.('item') ?? 'V'
    }
  }

  /** A layout chosen from the pause menu: the split view draws it from the next frame. */
  setLayout(choice:SplitChoice) {
    if(!this.seatInput || this.view!=='split' || choice===this.layout) return
    this.layout=choice
    this.splitLayout()
    for(const hud of this.huds) {
      hud.panel.classList.remove('shared','side','split')
      hud.panel.classList.add(this.panels)
    }
  }

  // Dynamic is one lens capped at lensCap that splits when the pair is far
  // apart (design 5.8); side by side and top and bottom give each seat its
  // own chase lens. Side by side and dynamic draw the seam in seat colours.
  private splitLayout() {
    const dynamic=this.layout==='dynamic'
    Object.assign(this.frame,{choice:this.layout,w:1,angle:0})
    if(dynamic && !this.lens) {
      this.lens=new SharedLens(this.azimuth)
      this.lens.cap=lensCap
    } else if(!dynamic && this.lens) {
      this.lens=undefined
      this.azimuth=this.drivers[0].yaw
      this.partnerAzimuth=this.drivers[1].yaw
    }
    this.dividerShown={angle:NaN,open:NaN}
    if(this.layout==='stack') {
      this.divider?.remove()
      this.divider=undefined
      return
    }
    if(!this.divider) {
      const divider=this.divider=document.createElement('div')
      divider.className='arena-divider'
      divider.setAttribute('aria-hidden','true')
      divider.style.setProperty('--seat-1',seatColours[0])
      divider.style.setProperty('--seat-2',seatColours[1])
      divider.innerHTML='<i></i>'
      // Under the seat panels: the clock and the count stay readable over the seam.
      this.ctx.hud.prepend(divider)
    }
    this.divider.dataset.layout=this.layout
  }

  // How the pair's panels sit: one screen's halves (also dynamic, whose
  // panels are not tied to a region), side by side's columns, or the halves of
  // top and bottom.
  private get panels() {
    return this.view==='shared' || this.layout==='dynamic' ? 'shared' : this.layout==='side' ? 'side' : 'split'
  }

  // The heading a seat's radar turns with: its own chase lens, or the shared one.
  private facing(seat:number) {
    if(this.group?.wide) return this.group.lens.azimuth
    return this.lens ? this.lens.azimuth : seat===1 && this.seatInput ? this.partnerAzimuth : this.azimuth
  }

  private readonly pace={speed:0,steer:0,impact:0,nitro:false,boost:0,air:false,recovered:false}
  private readout(hud:SeatHud,ready:boolean,stalled:boolean) {
    const {field,time}=this.game
    const me=field[hud.seat], h=hud.fields, keys=hud.keys
    const left=Math.ceil(arenaDuration-time), lan=!!this.ctx.lan
    label(h.score,points(me.score))
    label(h.clock,time<0?'1:30':Math.floor(left/60)+':'+String(left%60).padStart(2,'0'))
    if(lan) {
      h.clock.classList.toggle('urgent',time>arenaDuration-10)
      label(h.speed,String(Math.round(Math.hypot(me.vx,me.vz)*3.6)))
      label(h.key,keys.boost)
      h.tank.style.transform='scaleX('+me.charge.toFixed(3)+')'
    }
    const scale=this.scale
    for(const d of field) {
      const mark=hud.markers[d.slot], p=this.drivers[d.slot]
      mark.style.display=d.outUntil||d===me?'none':''
      if(d.slot===hud.seat) {
        hud.arrow.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+') rotate('+p.yaw*180/Math.PI+')')
        hud.stick.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+')')
      } else mark.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+')')
    }
    // Radar rotates with the lens so a dot on the left always means steer left.
    hud.arrow.ownerSVGElement!.style.transform='rotate('+(-this.facing(hud.seat))+'rad)'
    // On one shared screen the count shows once, in the first seat's panel.
    const count=time<0 && !(this.lens && hud.seat===1) ? String(Math.ceil(-time)) : ''
    const cue=!lan ? count : !ready?tr('Waiting for drivers','Beðið eftir ökumönnum'):
      stalled?tr('Waiting for host','Beðið eftir gestgjafa'):
      count || (time<0?'':time<.66?tr('Go','Af stað'):me.outUntil?tr('Ring out','Út fyrir hringinn'):'')
    label(h.cue,cue)
    if(!h.power) return
    if(hud.selected!==me.trick) {
      hud.selected=me.trick
      h.power.dataset.kind=String(me.trick)
    }
    const wait=Math.max(0,me.readyAt-Math.max(time,0))
    label(h.use,keys.use)
    h.load.style.transform='scaleX('+Math.max(0,1-wait/trickCooldown).toFixed(3)+')'
    h.power.classList.toggle('charging',wait>0)
    if(lan) this.lanReadout(hud,me,time,wait,cue,ready,stalled)
  }

  // A LAN room's words: the place, the leader, the power by name, and tips.
  private lanReadout(hud:SeatHud,me:ArenaDriver,time:number,wait:number,cue:string,ready:boolean,stalled:boolean) {
    const {field}=this.game, h=hud.fields, keys=hud.keys, rank=this.game.place(hud.seat)
    label(h.place,rank+' / '+field.length)
    h.cue.classList.toggle('long',cue.length>7)
    let leader=field[0]
    for(const d of field) if(d.score>leader.score) leader=d
    label(h.rival,rank===1?tr('Ring outs','Ýtt út'):tr('Leader · ','Í forystu · ')+this.drivers[leader.slot].name)
    label(h.leader,rank===1 ? String(me.shoves) : points(leader.score))
    label(h.tool,[tr('Foam blaster','Froðubyssa'),tr('Hay bale','Heyrúlla'),tr('Hay tedder','Heyþyrla')][me.trick])
    label(h.swap,keys.swap)
    label(h.state,wait>0 ? Math.ceil(wait)+' s' : tr('Use','Nota'))
    const edge=ready && !stalled && time>=0 ? arenaEdgeTip(me,keys.brake,hud.nearEdge) : ''
    const danger=!!edge
    if(danger!==hud.nearEdge) {
      hud.nearEdge=danger
      hud.panel.classList.toggle('edge',danger)
    }
    const bonus=me.chain && me.chainUntil-time>3.05 ? arenaAwardLabel(me.award/me.chain)+' +'+points(me.award)+'  ' : ''
    label(h.combo,!me.outUntil && !cue ? bonus+(me.chain>=2 ? '×'+me.chain+tr(' chain',' í röð'):'') : '')
    if(me.chain) h.combo.style.setProperty('--remaining',Math.min(1,Math.max(0,(me.chainUntil-time)/4.5)).toFixed(3))
    const tip = !ready || stalled?'':time<0?tr('Bump rivals out · Most points wins','Ýttu bílum út · Flest stig vinna'):
      me.outUntil?tr('Returning to the ring','Aftur inn í hringinn'):
      edge?edge:
      me.charge===0?tr('Release boost to recharge','Slepptu nitróinu til að hlaða'):
      me.chain===1?tr('Chain hits within 4.5 s','Hittu aftur innan 4,5 s'):arenaPowerTip(me.trick)
    label(h.tip,tip)
  }

  private cue(kind:ArenaDriver['trick']|'out',x:number,z:number) {
    if(!this.ctx.trick) return
    const me=this.game.field[this.local], dx=x-me.x, dz=z-me.z
    const distance=Math.hypot(dx,dz)
    if(distance>52) return
    const facing=this.facing(this.local), across=dx*Math.cos(facing)+dz*Math.sin(facing)
    this.ctx.trick(kind,1/(1+distance*.11),across/(distance+5))
  }

  // One town event: its shared-bus impact (capped and placed by ArenaAudio),
  // a comic word where it happened and, for a big one nearby, a camera kick.
  // Words follow what was heard, so the caps also keep the screen readable.
  private heard(event:ArenaSound,x:number,z:number,size:number,motion:boolean,word=true,own=false,y=0) {
    const audio=this.audio
    if(!audio) return
    const me=this.game.field[this.local], time=this.game.time, listener=this.listener
    listener.x=me.x
    listener.z=me.z
    listener.azimuth=this.facing(this.local)
    if(!audio.hear(event,x,z,size,time,listener,own)) return
    const cue=audio.cue, near=cue.position.distance
    if(event==='topple' || event==='blast') {
      const reach=event==='blast' ? 30 : 20
      // The frame freezes only for the player's own large boom or a blast.
      if(near<reach) this.juice.kick(cue.intensity*(1-near/reach)+(event==='blast'?.3:0),motion,
        cue.large && (own || event==='blast'))
    }
    if(!word || near>40) return
    // A run of crates shows one word at a time; big moments always show.
    if(event==='break') {
      if(time<this.wordQuiet || near>25) return
      this.wordQuiet=time+.35
    }
    this.words?.pop(event,x,z,cue.intensity,own,y)
  }

  // Item booms that broke no crate (the digest already sounds the rest)
  // and big hits as bumps where they landed; the player's own prize is
  // ArenaItemSounds'.
  private itemEvents(audible:boolean,motion:boolean) {
    const items=this.items
    if(!items) return
    const field=this.game.field, local=this.local, events=items.events
    for(let i=0;i<events.length;i++) {
      const e=events[i]
      if(e.id<=this.itemCursor) continue
      this.itemCursor=e.id
      if(!audible) continue
      // What the weapon adds to the town's boom, and a rival's launch.
      if(e.type==='blast') this.itemCue({phase:'hit',kind:e.kind,own:e.owner===local},e.x,e.z)
      else if(e.type==='shot' && !this.itemSounds.some(s=>s.seat===e.owner)) this.itemCue({phase:'fire',kind:e.kind,trim:-3},e.x,e.z)
      if(e.type==='blast' && !e.broken) this.heard('blast',e.x,e.z,Math.max(1,e.radius/3),motion,true,e.owner===local,
        this.game.town?.world.ground(e.x,e.z).height)
      else if(e.type==='carHit' && e.strength>=.4) {
        const d=field[e.victim]
        this.heard('bump',d.x,d.z,e.strength,motion,false,e.victim===local || e.owner===local)
      }
    }
    for(const sounds of this.itemSounds) sounds.update(audible)
  }

  // One of the circuits' item cues, placed the same way.
  private itemCue(cue:ItemCue,x:number,z:number) {
    const at=this.placeItem(x,z)
    cue.pan=at.pan
    cue.distance=at.distance
    return this.ctx.itemCue?.(cue) ?? false
  }

  // One item sound on the shared impact bus, panned across the lens as the
  // town's own; it never ducks the music.
  private itemImpact(kind:ImpactKind,intensity:number,x:number,z:number) {
    this.ctx.impact?.(kind,intensity,this.placeItem(x,z),itemMix)
  }

  private placeItem(x:number,z:number) {
    const me=this.game.field[this.local], dx=x-me.x, dz=z-me.z, at=this.itemAt
    at.distance=Math.hypot(dx,dz)
    const facing=this.facing(this.local)
    at.pan=Math.max(-1,Math.min(1,(dx*Math.cos(facing)+dz*Math.sin(facing))/(at.distance+5)))
    return at
  }

  /**
   * Hold every seat's buttons until they are released: call on pause, so a
   * press on the pause menu never fires in play once it resumes.
   */
  hold() { this.seatInput?.hold();this.group?.hold() }

  // second: the second person's drive when two share this screen.
  update(dt:number,drive:Drive,second?:Drive) {
    if(this.ended) return
    const ctx=this.ctx, group=this.group
    if(group?.before(dt)) this.begin(group)
    if(this.veiled && group && !group.waiting) this.unveil()
    // The cars roll to their row: only the two notes are heard.
    const ending=!!group?.ending
    if(ending && !this.cleared) {
      this.cleared=true
      this.clearItems()
    }
    const ready=this.seatInput ? this.simulate(dt,drive,second) : this.simulate(dt,this.items?.drive(this.local,drive) ?? drive)
    this.items?.step(dt)
    const {time,field}=this.game, motion=ctx.motion!==false
    const guest=ctx.lan && !ctx.lan.host
    const stalled=!!guest && this.elapsed>=1
    const lag=guest ? Math.min(.06,this.elapsed) : 0
    const lerp=guest ? -Math.expm1(-30*dt) : 1
    // Hit-stop freezes the whole drawn frame (cars, camera, effects), never
    // the round: the simulation above has already advanced.
    // With three or four in one picture it neither shakes nor stands still for one of them.
    const holding=this.juice.update(dt,motion && !group?.wide,this.kick)
    const shown=holding ? 0 : dt
    for(const d of field) {
      const p=this.drivers[d.slot]
      const out=!!d.outUntil
      const reset=p.off!==out || Math.hypot(d.x-p.x,d.z-p.z)>6
      const amount=reset ? 1 : lerp
      if(reset && !out) {
        p.car.resetMotion?.()
        if(d.slot===this.local) this.azimuth=d.yaw
        else if(d.slot===1 && this.seatInput) this.partnerAzimuth=d.yaw
      }
      p.x+=(d.x+d.vx*lag-p.x)*amount
      p.z+=(d.z+d.vz*lag-p.z)*amount
      p.yaw=wrapHeading(p.yaw+wrapHeading(d.yaw-p.yaw)*amount)
      const exit=out && motion ? Math.max(0,reentry-d.outUntil+time) : 0
      const distance=Math.min(exit,.5)
      const model=p.car.root
      model.visible=!out || (motion && exit<.48)
      model.position.set(p.x+d.vx*distance*.55, .006+d.y+distance*(2-8*distance), p.z+d.vz*distance*.55)
      model.rotation.set((out?distance*.3:0)+d.pitch,-p.yaw,distance*1.43+d.roll,'YXZ')
      if(model.visible) p.car.update(dt,d.speed,d.steer,d.brake,d.boosting,motion)
      const slip=Math.abs(d.vx*Math.cos(p.yaw)+d.vz*Math.sin(p.yaw))
      // Marks print on the deck only: none under a car in the air or on a raised surface.
      const strength=reset || out || !motion || d.y>.05 ? 0 : Math.min(.56,Math.max(0,
        (slip-1.2)*.082,d.impact*.62,d.brake && Math.abs(d.speed)>4?.36:0,d.boosting?.29:0))
      this.skids(time,d.slot,p.x,p.z,p.yaw,p.car.axles.rear,isTractor(d.car),strength)
      if(d.impact>p.impact+.16 && !out && (motion || this.audio)) {
        let nearest: ArenaDriver|undefined, limit=5.6
        for(const b of field) if(b!==d && !b.outUntil) {
          const gap=Math.hypot(b.x-d.x,b.z-d.z)
          if(gap<limit) { nearest=b; limit=gap }
        }
        if(nearest && nearest.slot>d.slot) {
          const mx=(nearest.x+p.x)/2, mz=(nearest.z+p.z)/2
          const my=(nearest.y+d.y)/2
          if(motion) this.impact.emit(mx,mz,my)
          // The player's own bump is already heard through the motor's crash;
          // a rival pair plays the same kind from where it happened.
          const mine=d.slot===this.local || nearest.slot===this.local
          if(this.audio && ready && !stalled && time>=0) {
            if(mine) this.words?.pop('bump',mx,mz,d.impact,false,my)
            else this.heard('bump',mx,mz,d.impact,motion,false)
          }
        }
        // A8: the toy rocks away from the side it was hit on.
        if(motion && p.toy && nearest) p.toy.hit(Math.min(1,d.impact),
          (nearest.x-d.x)*Math.cos(d.yaw)+(nearest.z-d.z)*Math.sin(d.yaw)<0?-1:1)
      }
      if(out && !p.off && ready && !stalled) this.cue('out',p.x,p.z)
      p.off=out
      p.impact=d.impact
      p.lift=d.y
    }
    if(this.itemView) for(const d of field) this.itemView.pose(d.slot,this.drivers[d.slot].car.root,motion)
    for(let i=0;i<this.drivers.length;i++) {
      const pose=this.heldPoses[i], root=this.drivers[i].car.root
      if(holding) { root.position.copy(pose.position); root.quaternion.copy(pose.quaternion) }
      else { pose.position.copy(root.position); pose.quaternion.copy(root.quaternion) }
    }
    this.powers?.(dt,motion)
    const set=this.set, town=this.game.town
    if(set && town) {
      const audible=ready && !stalled && time>=0 && !ending
      for(const hit of town.hits) if(hit.id>this.lastHit) {
        this.lastHit=hit.id
        set.hit(hit.solid)
        // Solid words teach "it bounces": only for the player's own hits.
        if(audible) this.heard(/^wall-/.test(hit.solid)?'tyre':'solid',field[hit.slot].x,field[hit.slot].z,
          hit.speed,motion,hit.slot===this.local,hit.slot===this.local,field[hit.slot].y)
        if(motion) this.drivers[hit.slot].toy?.hit(Math.min(1,hit.speed/14),field[hit.slot].steer<0?1:-1)
      }
      const {events,units,sites}=town.breakables
      // One instant is one sound per kind: crates broken together, each
      // toppled stack sized by its units, and a blast at its crates' centre.
      const digest=this.digest, local=this.local
      digest.reset()
      if(audible && events.head>this.townCursor) for(const e of events.since(this.townCursor)) {
        if(e.kind==='tower') digest.tower(e.site,e.driver===local)
        else if(e.kind==='break') digest.break(e.cause,e.site,units[e.unit].x,units[e.unit].z,e.driver===local,units[e.unit].y)
      }
      this.townCursor=events.head
      const {blast,crates}=digest
      // Biggest first, so a stack's word wins over its own crates' word.
      if(blast.n) this.heard('blast',blast.x/blast.n,blast.z/blast.n,blast.n,motion,true,blast.own,blast.y/blast.n)
      for(let i=0;i<digest.stackCount;i++) {
        const site=sites[digest.stackSite[i]]
        this.heard('topple',site.x,site.z,digest.stackUnits[i],motion,true,digest.stackOwn[i]===1,site.base ?? 0)
      }
      if(crates.n) this.heard('break',crates.x/crates.n,crates.z/crates.n,crates.n,motion,true,crates.own,crates.y/crates.n)
      const me=field[this.local]
      set.props.highlight(me.x,me.z,me.yaw)
      set.update(shown)
    }
    const rider=field[this.local]
    this.words?.rider(rider.x,rider.y,rider.z,rider.air)
    this.words?.update(shown,motion)
    this.itemView?.update(shown,motion,this.huds.map(h=>h.keys.item))
    this.itemEvents(ready && !stalled && time>=0 && !ending,motion)
    for(const burst of this.game.bursts) if(burst.id>this.lastSound) {
      this.lastSound=burst.id
      if(ready && !stalled && time-burst.at<.25) this.cue(burst.kind,burst.x,burst.z)
    }
    this.impact.draw(shown)
    const me=field[this.local], player=this.drivers[this.local]
    const pace=Math.abs(me.speed)
    const [first,other]=this.lenses
    group?.dim()
    if(group?.wide) group.frame(dt,innerWidth/Math.max(1,innerHeight),this.eye,this.target)
    else if(this.lens) {
      // One screen, two cars: the shared lens frames both, from above.
      const q=this.drivers[1], aspect=innerWidth/Math.max(1,innerHeight)
      this.lens.frame({x:player.x,y:me.y,z:player.z,yaw:player.yaw,top:player.height+markLift},
        {x:q.x,y:field[1].y,z:q.z,yaw:q.yaw,top:q.height+markLift},dt,motion,aspect,55,this.eye,this.target)
      first.fov=55
      if(this.view==='split') this.part(player,q,other)
    } else {
      this.azimuth=this.chase(0,this.azimuth,dt,motion,first)
      if(this.seatInput && this.view==='split') this.partnerAzimuth=this.chase(1,this.partnerAzimuth,dt,motion,other)
    }
    group?.settle(this.eye,this.target)
    // The deck under each car's lamps, for every lens alike.
    lampField.seats(deckLamps(this.beams,this.drivers,group),this.root.localToWorld(this.floor.set(0,0,0)))
    const facing=this.facing(this.local), fx=Math.sin(facing), fz=-Math.cos(facing)
    this.words?.view(this.eye.x,this.eye.y,this.eye.z,fx,fz)
    for(const p of this.drivers) if(p.tag && !holding) {
      const x=p.x-this.eye.x, z=p.z-this.eye.z
      p.depth=x*fx+z*fz
      p.across=(-x*fz+z*fx)/Math.max(1,p.depth)
    }
    // A pair's seat markers always show while the car is on the deck, at one
    // size on screen, in both views; the rivals' tags keep their rule. The
    // rings ride under the cars.
    const markScale=seatMarkScale(first.fov,(this.panels==='side' ? innerWidth/2 : innerWidth)/Math.max(1,innerHeight))
    for(const p of this.drivers) if(p.ring && !holding) {
      p.ring.visible=!p.off
      p.ring.position.set(p.x,p.lift+.05,p.z)
    }
    for(const p of this.drivers) if(p.tag && !holding) {
      if(p.seat>=0) {
        p.tag.visible=!p.off
        p.tag.position.set(p.x,p.height+markLift+p.lift,p.z)
        p.tag.scale.set(markScale*seatMark.aspect,markScale,1)
        continue
      }
      p.tag.visible=!p.off && p.depth>9
      // In a pack, prefer the nearer car's label over two overlapping names.
      for(const q of this.drivers) if(q.tag && !q.off && q.depth>9 && q.depth<p.depth &&
        Math.abs(p.across-q.across)<.155 &&
        Math.abs((p.height+p.lift-this.eye.y)/p.depth-(q.height+q.lift-this.eye.y)/q.depth)<.046) {
        p.tag.visible=false
        break
      }
      if(p.tag.visible) {
        p.tag.position.set(p.x,p.height+p.lift,p.z)
        const size=Math.max(2,Math.min(5.5,p.depth*.15))
        p.tag.scale.set(size,size*.3,1)
      }
    }
    const split=this.seatInput && this.view==='split'
    for(const [lens,held] of split ? [[first,this.heldEye],[other,this.heldLens.eye]] as const : [[first,this.heldEye]] as const) {
      const heldTarget=lens===first ? this.heldTarget : this.heldLens.target
      lens.eye.add(this.root.position)
      lens.target.add(this.root.position)
      lens.eye.add(this.kick)
      lens.target.addScaledVector(this.kick,.5)
      if(holding) {
        lens.eye.copy(held)
        lens.target.copy(heldTarget)
      } else {
        held.copy(lens.eye)
        heldTarget.copy(lens.target)
      }
    }
    if(!group?.waiting) this.keyNames(dt)
    for(const hud of group?.waiting ? nobody : this.huds) {
      this.readout(hud,ready,stalled)
      const driver=this.game.field[hud.seat],{pace}=this
      pace.speed=driver.speed
      pace.steer=driver.steer
      pace.impact=driver.impact
      pace.nitro=driver.boosting
      pace.boost=driver.charge
      pace.air=driver.air
      pace.recovered=!!driver.outUntil
      hud.dial?.update(dt,pace)
    }
    if(ready && !stalled && !(group?.waiting && group.lead<0)) {
      ctx.grid?.(Math.max(0,-time))
      const hands=group?.wide ? group.hands ?? coast : drive
      ctx.motor?.(dt,pace,hands.throttle,hands.handbrake,me.impact,me.boosting,undefined,undefined,
        this.engines.frame(this.root.position,this.facing(this.local)))
    }
    if(split) this.seam()
    if(split && this.drawPair) this.drawPair(first,other,dt,player.model,this.frame)
    else ctx.draw(this.eye,this.target,first.fov,dt,player.model,me.speed)
    if(this.game.done && (!group?.wide || group.over)) {
      this.ended=true
      // A pair: one row per seat, the better placed first with the trophy;
      // the joined line stays the screen reader's summary.
      const rows=group?.wide ? group.rows(slot=>this.result(slot)) : this.seatInput ? seatRanking(this.seatInput.controls.map((_,seat)=>({seat,place:this.game.place(seat)})))
        .map(({seat,trophy})=>({seat,colour:seatColours[seat],trophy,...this.result(seat)})) : undefined
      ctx.end(rows ? rows.map(r=>[r.seat+1,r.finish,r.did,r.points].filter(Boolean).join(' · ')).join('  ·  ') :
        this.summary(this.local),this.seatInput ? undefined : me.score,rows)
    }
  }

  // Dynamic: past the reach each car gets the shared lens moved to its own
  // centre, and the divider stands across the pair on screen (design 5.8).
  private part(a:{x:number,z:number}, b:{x:number,z:number}, other:ArenaLens) {
    const lens=this.lens!, cut=pairSplit(a,b,lens.azimuth,lens.reach)
    const [p,q]=cut.centres, mx=(a.x+b.x)/2, mz=(a.z+b.z)/2
    other.eye.copy(this.eye)
    other.target.copy(this.target)
    other.fov=55
    this.eye.x+=p.x-mx; this.eye.z+=p.z-mz
    this.target.x+=p.x-mx; this.target.z+=p.z-mz
    other.eye.x+=q.x-mx; other.eye.z+=q.z-mz
    other.target.x+=q.x-mx; other.target.z+=q.z-mz
    this.frame.w=cut.w
    this.frame.angle=cut.angle
  }

  // The seam follows the frame's angle and opens with w; written only when it moves.
  private seam() {
    const divider=this.divider
    if(!divider) return
    const {angle,w}=this.frame, shown=this.dividerShown
    if(!(Math.abs(angle-shown.angle)<.25)) {
      shown.angle=angle
      divider.style.setProperty('--split-angle',(-angle).toFixed(1)+'deg')
    }
    if(!(Math.abs(w-shown.open)<.01) || (w===0)!==(shown.open===0)) {
      // A bead runs the seam each time it opens again (arena.css).
      if((w===0)!==(shown.open===0)) divider.toggleAttribute('data-merged',w===0)
      shown.open=w
      divider.style.setProperty('--split-open',w.toFixed(3))
    }
  }

  // One seat's chase lens: it swings after the car and rises with it; in
  // the loop the town aims it. Returns the lens's new heading.
  private chase(seat:number,azimuth:number,dt:number,motion:boolean,lens:ArenaLens) {
    const me=this.game.field[seat], player=this.drivers[seat], time=this.game.time
    const turn=wrapHeading(player.yaw-azimuth)
    azimuth=wrapHeading(azimuth+turn*(motion?-Math.expm1(-10.2*dt):1))
    const fx=Math.sin(azimuth), fz=-Math.cos(azimuth)
    const pace=Math.abs(me.speed)
    const hit=motion ? me.impact*.13*Math.sin(time*57) : 0
    const tall=hasTallCab(me.car) || me.car.id==='rover', boom=tall?9.65:8.65
    const range=boom+(motion?pace*.04:0)
    lens.eye.set(player.x-fx*range, (tall?6.35:5.25)+hit+me.y*.75, player.z-fz*range)
    lens.target.set(player.x+fx*4,.62+me.y,player.z+fz*4)
    this.game.town?.world.aimLoop(me,time,lens.eye,lens.target)
    lens.fov=55+(motion && me.boosting?2:0)
    return azimuth
  }

  // A seat's place and what it did, for the result line.
  private summary(seat:number) {
    const {finish,did,points}=this.result(seat)
    return finish+' · '+did+(this.seatInput ? ' · '+points : '')
  }

  private result(seat:number) {
    const field=this.game.field, me=field[seat]
    const rank=this.game.place(seat)
    const tied=field.filter(d=>d.score===me.score).length>1
    const finish=rank===1?(tied?tr('Joint first','Jafnir í fyrsta sæti'):tr(arenaName()+' winner','Sigur í '+arenaName())):
      tr((tied?'Tied for place ':'Place ')+rank+' of '+field.length,
        (tied?'Jafnt í ':'')+rank+'. sæti af '+field.length)
    const singular=me.shoves%10===1 && me.shoves%100!==11
    const shoves=this.game.town ? townSummary(me.units) :
      me.shoves+tr(me.shoves===1?' ring out':' ring outs',singular?' bíl ýtt út':' bílum ýtt út')
    return {finish,did:shoves,points:points(me.score)+tr(' pts',' stig')}
  }

  // The stage frees the shared scene on stop. A town round also frees its
  // own set and toys here, so leaving through any path holds nothing back.
  dispose() {
    lampField.seats([],this.floor)
    lampField.everybody=false
    for(const hud of this.huds) {hud.dial?.dispose();hud.panel.remove()}
    this.divider?.remove()
    this.group?.dispose()
    this.set?.dispose()
    this.words?.dispose()
    this.itemView?.dispose()
    for(const p of this.drivers) p.toy?.dispose()
  }
}
