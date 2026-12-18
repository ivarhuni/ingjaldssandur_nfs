import * as T from 'three'
import { ItemBlasts } from './item-blasts'
import { ItemPalette, blastSizes, exposedSeat, itemName, type ItemKind } from './item-core'
import { build, createItemBatch, enamel, type ItemModel, type ModelKind } from './item-models'
import { powerIcon, showReel, type Slot } from './hud-item-art'
import { revealTime } from './item-reveal'
import { poseAt } from './reaction-pose'
import { deltaE, tapeYellow, type PropDeclaration } from './arena-signal'
import { airDropLead, deckTime } from './deck-items'
import type { ArenaItems, ArenaItemEvent, ArenaReaction } from './arena-items'
import type { ArenaRound } from './arena-sim'
import { tr } from './i18n'

// What Karmageddon draws for the shared items: prize cogs on pads or under
// a parachute, the projectiles, guard bubbles, the floor reticle, the
// shared blast kit in its arena palette, the hit poses, and the HUD slot
// with the shared reel. Nothing here is taped or within the tape's yellow
// (rule A5): cogs are cyan, the item art uses its arena palette, and any
// near-tape colour in a HUD icon is redrawn in coral.

// Arena colours, all off the tape (decision §2.9).
export const arenaItemColours = {
  cog:'#50DFFF', cogEdge:'#FFFFFF', pad:'#50DFFF', beam:'#50DFFF', chute:'#FFFFFF', chuteStripe:'#FF4FB0',
  shadow:'#0A142C', drop:'#FFFFFF', dropCore:'#FF4FB0', guard:'#50DFFF', aim:'#50DFFF', locked:'#FF4FB0',
  warning:'#FF4FB0', tracer:'#FF4FB0', muzzle:'#FFFFFF', turbo:'#FF4FB0', turboCore:'#50DFFF', iconSwap:'#FF7A3C',
} as const
// A HUD icon colour this close to the tape (CIE76 ΔE) is redrawn in coral:
// rule A5's zone is 20; icons keep a wider berth, as they sit on the HUD
// beside the taped crates the player is hunting.
export const iconZone = 30
// A HUD icon redrawn for the arena, so the reveal never shows a colour
// near the reserved yellow.
export function arenaIcon(svg:string) {
  return svg.replace(/#[0-9a-fA-F]{6}\b/g,c=>deltaE(c,tapeYellow)<iconZone ? arenaItemColours.iconSwap : c)
}
// Arena HUD icons for the deck's weapons, drawn in the arena palette. The
// circuit art for Vörn and Túrbó is reused through arenaIcon.
const svg=(art:string)=>`<svg viewBox="0 0 100 100" aria-hidden="true">${art}</svg>`
const ink='#0a142c'
const deckArt:Readonly<Partial<Record<ItemKind,string>>> = {
  bazooka: svg(`<g stroke="${ink}" stroke-width="5" stroke-linejoin="round">
    <path d="M10 62 70 30l10 18-60 32z" fill="#1262d5"/><path d="M62 34l10 18 8-4-10-18z" fill="#fff"/>
    <path d="M24 70l8 16h12l-8-20z" fill="#364c70"/>
    <path d="M70 18q14-6 22 2-2 10-16 12z" fill="#ff3726"/><path d="M58 22l10-6 6 12-10 4z" fill="#ff7a3c"/></g>
    <g fill="#50dfff"><circle cx="16" cy="40" r="5"/><circle cx="26" cy="30" r="4"/><circle cx="36" cy="22" r="3"/></g>`),
  homing: svg(`<g stroke="${ink}" stroke-width="5" stroke-linejoin="round">
    <path d="M14 76q4-24 30-38l28-14q10-4 14 4t-6 14L52 56q-22 14-38 20z" fill="#ff3726"/>
    <circle cx="74" cy="32" r="11" fill="#fff"/><circle cx="76" cy="31" r="5" fill="${ink}"/>
    <path d="M20 62l-10-6 4 16 14 2z" fill="#b58cff"/></g>
    <path d="M30 88q22 4 40-12" fill="none" stroke="#ff4fb0" stroke-width="5" stroke-dasharray="6 6"/>`),
  gatling: svg(`<g stroke="${ink}" stroke-width="5" stroke-linejoin="round">
    <rect x="12" y="38" width="40" height="30" rx="6" fill="#364c70"/>
    <path d="M50 40h26v8H50zM50 52h26v8H50z" fill="#1262d5"/><path d="M22 68l-6 18h18l4-18z" fill="#364c70"/></g>
    <g stroke="${ink}" stroke-width="3.5"><circle cx="86" cy="30" r="7" fill="#ff4fb0"/><circle cx="90" cy="54" r="6" fill="#50dfff"/>
    <circle cx="82" cy="76" r="6" fill="#b58cff"/></g>`),
  mine: svg(`<g stroke="${ink}" stroke-width="5" stroke-linejoin="round">
    <path d="M50 14v10M50 76v10M14 50h10M76 50h10M25 25l7 7M68 68l7 7M75 25l-7 7M32 68l-7 7" stroke-linecap="round"/>
    <circle cx="50" cy="50" r="26" fill="#ff3726"/><circle cx="50" cy="50" r="10" fill="#fff"/></g>
    <circle cx="41" cy="40" r="5" fill="#fff" opacity=".7"/>`),
  shockwave: svg(`<g fill="none" stroke-width="7"><circle cx="50" cy="50" r="40" stroke="#b58cff"/>
    <circle cx="50" cy="50" r="27" stroke="#ff4fb0"/></g>
    <circle cx="50" cy="50" r="14" fill="#50dfff" stroke="${ink}" stroke-width="5"/>`),
}
const icon = (kind:ItemKind) => arenaIcon(deckArt[kind] ?? powerIcon(kind as Slot))
// The slot with no prize while something homes on the player.
const warnIcon = svg(`<circle cx="50" cy="50" r="40" fill="#ff4fb0" stroke="${ink}" stroke-width="6"/>
  <path d="M50 22v34" stroke="#fff" stroke-width="13" stroke-linecap="round"/><circle cx="50" cy="75" r="7.5" fill="#fff"/>`)
// The shared reel's markup and classes, with the arena's icons.
const arenaReel = (strip:readonly ItemKind[]) => `<span class="hud-reel" style="--reel:0">${strip.map(icon).join('')}</span>`

/** Every colour the arena's HUD icons draw, for the clearance test. */
export function iconClearance() {
  const out=new Set<string>()
  for(const kind of arenaKinds) for(const c of icon(kind).match(/#[0-9a-fA-F]{6}\b/g) ?? []) out.add(c)
  for(const c of warnIcon.match(/#[0-9a-fA-F]{6}\b/g) ?? []) out.add(c)
  return [...out]
}
const arenaKinds = ['bazooka','homing','gatling','mine','shockwave','shield','turbo'] as const
// Projectile pool sizes: three bazooka racks, homing rockets, the ten mines
// a deck holds, and the balls a burst shows at once.
const pools:Readonly<Record<'rocket'|'seeker'|'mineDrop'|'ball',number>> = {rocket:9, seeker:4, mineDrop:10, ball:12}
const poolKinds = ['rocket','seeker','mineDrop','ball'] as const
const rocketScale = 1.8
const ballSpeed = 70
// Gatling balls on screen per burst, and their spacing along the stream.
const ballsShown = 4
const ballGap = 8.5
/**
 * Metres from the muzzle of gatling ball k at a time, cycling along the
 * stream and never past stop, the first solid on its line.
 */
export function ballAlong(time:number, k:number, stop:number) {
  const length=Math.max(.5,stop-2)
  return Math.min(stop,2+((time*ballSpeed+k*ballGap)%length))
}
// The height an air drop starts its fall from: low enough that the chase
// camera sees all of it.
const dropHeight = 6.5
// Seconds the warning stays shown after its last lit frame, so a warning
// that DeckItems lights frame by frame does not flicker.
const warningHold = .3

// The parachute canopy in sixteen gores, white and pink in turn.
function canopy() {
  const geometry=new T.SphereGeometry(1.6,16,6,0,Math.PI*2,0,Math.PI/2).toNonIndexed()
  const position=geometry.getAttribute('position'), colours=new Float32Array(position.count*3)
  const white=new T.Color(arenaItemColours.chute), stripe=new T.Color(arenaItemColours.chuteStripe)
  for(let i=0;i<position.count;i+=3) {
    let x=0, z=0
    for(let k=0;k<3;k++) { x+=position.getX(i+k); z+=position.getZ(i+k) }
    const gore=Math.floor((Math.atan2(z,x)+Math.PI)/(Math.PI*2)*16)%2
    const colour=gore ? stripe : white
    for(let k=0;k<3;k++) colour.toArray(colours,(i+k)*3)
  }
  geometry.setAttribute('color',new T.BufferAttribute(colours,3))
  return geometry
}
// The car's centre of rotation for a hit pose, above the deck.
const poseCentre = .62

function gear(teeth=10, outer=.92, inner=.72, hole=.28) {
  const shape=new T.Shape()
  for(let i=0;i<teeth*4;i++) {
    const a=i/(teeth*4)*Math.PI*2, r=(i%4===1 || i%4===2) ? outer : inner
    if(i===0) shape.moveTo(Math.cos(a)*r,Math.sin(a)*r)
    else shape.lineTo(Math.cos(a)*r,Math.sin(a)*r)
  }
  shape.closePath()
  const gap=new T.Path()
  gap.absarc(0,0,hole,0,Math.PI*2,true)
  shape.holes.push(gap)
  const geometry=new T.ExtrudeGeometry(shape,{depth:.26,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:1,curveSegments:10})
  geometry.translate(0,0,-.13)
  return geometry
}

function instanced(name:string, geometry:T.BufferGeometry, material:T.Material, count:number) {
  const mesh=new T.InstancedMesh(geometry,material,Math.max(1,count))
  mesh.name=name
  mesh.frustumCulled=false
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}

/**
 * A hit pose on a car's model, after its deck pose is set: lift and turn
 * about the car's centre, ending exactly where it began (A8). A visible
 * driver is never rolled past a tilt (exposedSeat).
 */
export function applyArenaPose(root:T.Object3D, mark:ArenaReaction|null|undefined, elapsed:number, seed:number,
  motion:boolean, carId:string) {
  if(!mark) return false
  const frame=poseAt(mark,elapsed,seed,motion,false,exposedSeat(carId))
  if(!frame.lift && !frame.yaw && !frame.roll && !frame.pitch) return false
  root.translateY(frame.lift+poseCentre)
  if(frame.yaw) root.rotateY(frame.yaw)
  if(frame.roll) root.rotateZ(frame.roll)
  if(frame.pitch) root.rotateX(frame.pitch)
  root.translateY(-poseCentre)
  return true
}

/** Every colour the item art puts in the town, for the A5 lint. */
export function arenaItemDeclarations(models:readonly ItemModel[] = modelSet()):PropDeclaration[] {
  const art:number[]=[]
  const seen=new Set<number>()
  for(const model of models) for(const part of model.parts) {
    const colour=part.geometry.getAttribute('color')
    if(colour) for(let i=0;i<colour.count;i++) {
      const c=new T.Color(colour.getX(i),colour.getY(i),colour.getZ(i)).getHex(T.SRGBColorSpace)
      if(!seen.has(c)) { seen.add(c); art.push(c) }
    }
    const material=part.material as T.MeshBasicMaterial
    if(material.color && !material.vertexColors) art.push(material.color.getHex(T.SRGBColorSpace))
  }
  const icons=new Set<string>()
  for(const c of iconClearance()) icons.add(c)
  const palette=ItemPalette.arena, c=arenaItemColours
  return [
    {id:'item prize cogs',class:'prize',colours:[c.cog,c.cogEdge,c.pad,c.beam,c.chute,c.chuteStripe,c.shadow,c.drop,c.dropCore]},
    {id:'item projectiles and mounts',class:'prize',colours:art},
    {id:'item guard and reticle',class:'prize',colours:[c.guard,c.aim,c.locked,c.warning]},
    {id:'item streams and boosts',class:'prize',colours:[c.tracer,c.muzzle,c.turbo,c.turboCore]},
    {id:'item blasts',class:'prize',colours:[...palette.fire,...palette.sparks,...palette.confetti,...palette.additive]},
    {id:'item reveal icons',class:'prize',colours:[...icons]},
  ]
}
function modelSet(winter=false):ItemModel[] {
  const list:ItemModel[]=[]
  const make=(kind:ModelKind, n:number)=>{ for(let i=0;i<n;i++) list.push(build(kind,'arena')) }
  make('rocket',pools.rocket)
  make('seeker',pools.seeker)
  make('mineDrop',pools.mineDrop)
  make(winter ? 'snowball' : 'paintball',pools.ball)
  return list
}

// What one person's seat shows: the floor reticle, and the HUD slot when
// the round has pickups.
type SeatView = {seat:number, reticle:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>, slot:HTMLElement, window:HTMLElement,
  name:HTMLElement, key:HTMLElement, charges:HTMLElement, stamped:boolean, stampUntil:number, warnUntil:number, reelDraw:number}
function seatView(seat:number, ring:T.RingGeometry, material:T.MeshBasicMaterial, panel:HTMLElement|undefined):SeatView {
  const reticle=new T.Mesh(ring,material)
  reticle.name='Arena item reticle'
  reticle.visible=false
  const slot=document.createElement('div')
  slot.className='arena-item'
  slot.hidden=true
  slot.innerHTML='<span class="arena-item-window"></span><span class="arena-item-label"><strong></strong>'+
    '<span><b></b> '+tr('Use','Nota')+' <i></i></span></span>'
  panel?.append(slot)
  return {seat,reticle,slot,window:slot.querySelector('.arena-item-window')!,name:slot.querySelector('strong')!,
    key:slot.querySelector('b')!,charges:slot.querySelector('i')!,stamped:false,stampUntil:-Infinity,warnUntil:-Infinity,reelDraw:-1}
}

export class ArenaItemsView {
  readonly root=new T.Group()
  readonly blasts=new ItemBlasts()
  private readonly models:ItemModel[]
  private readonly pool:Record<'rocket'|'seeker'|'mineDrop'|'ball',ItemModel[]>
  private readonly batch:ReturnType<typeof createItemBatch>
  private readonly cogs:T.InstancedMesh
  private readonly pads:T.InstancedMesh
  private readonly beams:T.InstancedMesh
  private readonly chutes:T.InstancedMesh
  private readonly shadows:T.InstancedMesh
  private readonly drops:T.InstancedMesh
  private readonly dropCores:T.InstancedMesh
  private readonly guards:T.InstancedMesh
  private readonly warnings:T.InstancedMesh
  private readonly tracers:T.InstancedMesh
  private readonly muzzles:T.InstancedMesh
  private readonly flames:T.InstancedMesh
  private readonly flameCores:T.InstancedMesh
  // One floor reticle and one HUD slot per seat a person drives.
  private readonly seats:SeatView[]
  private readonly pickupMeshes:T.InstancedMesh[]
  private readonly frameMeshes:T.InstancedMesh[]
  private readonly matrix=new T.Matrix4()
  private readonly turn=new T.Quaternion()
  private readonly place=new T.Vector3()
  private readonly size=new T.Vector3()
  private readonly up=new T.Vector3(0,1,0)
  private readonly used={rocket:0,seeker:0,mineDrop:0,ball:0}
  private drawn=0

  // local and panel: one seat and its HUD, or each local seat and its own HUD.
  constructor(private readonly items:ArenaItems, private readonly round:ArenaRound, local:number|readonly number[],
    panel:HTMLElement|readonly HTMLElement[], winter:boolean) {
    const locals=typeof local==='number' ? [local] : local, panels=(Array.isArray(panel) ? panel : [panel]) as readonly HTMLElement[]
    this.root.name='Arena items'
    this.models=modelSet(winter)
    let at=0
    const take=(n:number)=>this.models.slice(at,at+=n)
    this.pool={rocket:take(pools.rocket),seeker:take(pools.seeker),mineDrop:take(pools.mineDrop),ball:take(pools.ball)}
    for(const model of this.models) model.root.visible=false
    this.batch=createItemBatch(this.models)
    this.batch.root.name='Arena item projectiles'
    const sites=Math.max(1,items.deck.pickups.length), seats=round.field.length
    const cyan=new T.Color(arenaItemColours.cog)
    // One flat material per look: every one shares the pads' program.
    const flat=(color:string, opacity:number, additive=false)=>new T.MeshBasicMaterial({color,transparent:true,opacity,
      depthWrite:false,toneMapped:false,...(additive ? {blending:T.AdditiveBlending,side:T.DoubleSide} : {})})
    this.cogs=instanced('Arena prize cogs',gear(),new T.MeshStandardMaterial({color:cyan,emissive:cyan,emissiveIntensity:.45,
      roughness:.35,metalness:.1}),sites)
    this.pads=instanced('Arena prize pads',new T.RingGeometry(1.25,1.75,40).rotateX(-Math.PI/2),flat(arenaItemColours.pad,.85),sites)
    this.beams=instanced('Arena prize beams',new T.CylinderGeometry(.55,.55,6,16,1,true).translate(0,3,0),
      flat(arenaItemColours.beam,.22,true),sites)
    this.chutes=instanced('Arena prize parachutes',canopy(),
      new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,side:T.DoubleSide,roughness:.8}),sites)
    this.shadows=instanced('Arena drop shadows',new T.CircleGeometry(1.2,24).rotateX(-Math.PI/2),flat(arenaItemColours.shadow,.45),sites)
    // Where an air drop lands: a white ring that reads on the dark aurora
    // deck around a pink one that reads on the pale day deck.
    this.drops=instanced('Arena drop marks',new T.RingGeometry(1.55,2,40).rotateX(-Math.PI/2),flat(arenaItemColours.drop,.95),sites)
    this.dropCores=instanced('Arena drop mark cores',new T.RingGeometry(.75,1.15,32).rotateX(-Math.PI/2),
      flat(arenaItemColours.dropCore,.95),sites)
    this.guards=instanced('Arena guard bubbles',new T.SphereGeometry(2.3,24,14),flat(arenaItemColours.guard,.22,true),seats)
    // Something homes on the player: a pulsing ring round their car.
    this.warnings=instanced('Arena item warning rings',new T.RingGeometry(2.7,3.25,40).rotateX(-Math.PI/2),
      flat(arenaItemColours.warning,.9),locals.length)
    // A gatling's stream: a tracer from the muzzle to where it stops, and
    // a flash at the muzzle.
    this.tracers=instanced('Arena gatling tracers',new T.BoxGeometry(.16,.16,1).translate(0,0,.5),
      flat(arenaItemColours.tracer,.8,true),seats)
    this.muzzles=instanced('Arena gatling flashes',new T.IcosahedronGeometry(.55,1),flat(arenaItemColours.muzzle,.9,true),seats)
    // Túrbó: a flame cone out of the back, pink round a cyan core.
    const cone=(radius:number, length:number)=>new T.ConeGeometry(radius,length,14,1,true).rotateX(-Math.PI/2)
      .translate(0,0,-length/2)
    this.flames=instanced('Arena turbo flames',cone(.75,3.4),flat(arenaItemColours.turbo,.75,true),seats)
    this.flameCores=instanced('Arena turbo flame cores',cone(.38,2.2),flat(arenaItemColours.turboCore,.9,true),seats)
    const ring=new T.RingGeometry(1.05,1.45,32).rotateX(-Math.PI/2)
    this.seats=locals.map((seat,i)=>seatView(seat,ring,flat(arenaItemColours.aim,.9),items.pickups ? panels[i] : undefined))
    this.pads.renderOrder=this.shadows.renderOrder=this.drops.renderOrder=this.dropCores.renderOrder=this.warnings.renderOrder=2
    this.pickupMeshes=[this.cogs,this.pads,this.beams,this.chutes,this.shadows,this.drops,this.dropCores]
    this.frameMeshes=[this.guards,this.warnings,this.tracers,this.muzzles,this.flames,this.flameCores]
    this.root.add(this.batch.root,...this.pickupMeshes,...this.frameMeshes,...this.seats.map(s=>s.reticle),this.blasts.root)
  }

  /** A hit pose on a car's model, after its deck pose is set. */
  pose(slot:number, root:T.Object3D, motion:boolean) {
    const mark=this.items.reactions[slot]
    if(mark) applyArenaPose(root,mark,this.round.time-mark.at,slot,motion,this.round.field[slot].car.id)
  }

  /** Whether the player's warning ring is showing. */
  get warned() { return this.warnings.count>0 }

  // keyName: the Use binding, one per seat in the order of local.
  update(dt:number, motion:boolean, keyName:string|readonly string[]) {
    const time=Math.max(0,this.round.time), events=this.items.events
    for(let i=0;i<events.length;i++) {
      const e=events[i]
      if(e.type!=='blast' || e.id<=this.drawn) continue
      this.drawn=e.id
      const size=blastSizes[e.kind]?.size ?? 'M'
      this.blasts.blast(e.id,size,e.kind,e.x,.6+this.deck(e.x,e.z),e.z,Math.max(1.5,e.radius),'arena',false,Math.max(0,this.round.time-e.at))
      // The town's own comic word (K10) names every boom, in its caps.
      this.blasts.hideWord(e.id,0)
    }
    this.blasts.update(time,undefined,motion)
    for(const seat of this.seats) if((this.items.deck.states[seat.seat]?.warning ?? 0)>0) seat.warnUntil=this.round.time+warningHold
    for(let i=0;i<this.frameMeshes.length;i++) this.frameMeshes[i].count=0
    this.drawPickups(time,motion)
    this.drawShots(time,motion)
    this.drawSeats(time,motion)
    for(let i=0;i<this.frameMeshes.length;i++) this.frameMeshes[i].instanceMatrix.needsUpdate=true
    for(let i=0;i<this.seats.length;i++) {
      this.drawReticle(this.seats[i])
      this.hud(this.seats[i],motion,typeof keyName==='string' ? keyName : keyName[i] ?? '')
    }
    void dt
  }

  // The town's raised surfaces (mound, ramps, loft) under a point; the
  // ring is flat.
  private deck(x:number, z:number) { return this.round.town?.world.ground(x,z).height ?? 0 }

  private set(mesh:T.InstancedMesh, x:number, y:number, z:number, scale:number, spin=0) {
    this.place.set(x,y,z)
    this.turn.setFromAxisAngle(this.up,spin)
    this.size.setScalar(scale)
    mesh.setMatrixAt(mesh.count++,this.matrix.compose(this.place,this.turn,this.size))
  }

  // A mesh stretched along a heading: its local +z runs length metres.
  private stretch(mesh:T.InstancedMesh, x:number, y:number, z:number, width:number, length:number, spin:number) {
    this.place.set(x,y,z)
    this.turn.setFromAxisAngle(this.up,spin)
    this.size.set(width,width,length)
    mesh.setMatrixAt(mesh.count++,this.matrix.compose(this.place,this.turn,this.size))
  }

  private drawPickups(time:number, motion:boolean) {
    const meshes=this.pickupMeshes
    for(let i=0;i<meshes.length;i++) meshes[i].count=0
    const {cogs,pads,beams,chutes,shadows,drops,dropCores}=this
    const pickups=this.items.deck.pickups
    for(let i=0;i<pickups.length;i++) {
      const p=pickups[i]
      if(p.state==='cooling') continue
      const bob=motion ? Math.sin(time*2.4+p.id)*.18 : 0
      const spin=motion ? time*1.6+p.id : 0
      if(p.state==='ready') {
        this.set(cogs,p.x,1.5+bob,p.z,1.15,spin)
        this.set(pads,p.x,.03,p.z,1)
        this.set(beams,p.x,0,p.z,1)
        continue
      }
      // Falling: the cog under its striped canopy comes down over its last
      // 2 s onto a mark that tightens as it nears the deck.
      const left=Math.min(1,p.eta/airDropLead), height=1.5+left*(dropHeight-1.5)
      const pulse=motion ? 1+Math.sin(time*9)*.06 : 1
      this.set(cogs,p.x,height,p.z,1.15,spin)
      this.set(chutes,p.x,height+1.6,p.z,1,motion ? time*.8 : 0)
      this.set(shadows,p.x,.035,p.z,.6+(1-left)*.6)
      this.set(drops,p.x,.045,p.z,(.75+left*.5)*pulse)
      this.set(dropCores,p.x,.05,p.z,1)
    }
    for(let i=0;i<meshes.length;i++) meshes[i].instanceMatrix.needsUpdate=true
  }

  private show(kind:keyof ArenaItemsView['used'], x:number, y:number, z:number, dx:number, dz:number, scale:number,
    time:number) {
    const model=this.pool[kind][this.used[kind]++]
    if(!model) return
    model.root.visible=true
    model.root.position.set(x,y,z)
    model.root.rotation.set(0,Math.atan2(-dx,-dz),0)
    model.root.scale.setScalar(scale)
    model.animate(time,0)
  }

  private drawShots(time:number, motion:boolean) {
    const used=this.used
    used.rocket=used.seeker=used.mineDrop=used.ball=0
    const shots=this.items.deck.shots
    for(let i=0;i<shots.length;i++) {
      const shot=shots[i]
      const deck=this.deck(shot.x,shot.z)
      if(shot.kind==='bazooka') this.show('rocket',shot.x,.85+deck,shot.z,shot.dx,shot.dz,rocketScale,time)
      else if(shot.kind==='homing') this.show('seeker',shot.x,.95+deck,shot.z,shot.dx,shot.dz,rocketScale,time)
      else if(shot.kind==='mine') this.show('mineDrop',shot.x,.2+shot.y+deck,shot.z,shot.dx,shot.dz,1.6,time)
      else if(shot.phase==='stream') this.drawStream(shot.owner,shot.dx,shot.dz,time,motion)
    }
    for(let k=0;k<poolKinds.length;k++) {
      const kind=poolKinds[k], pool=this.pool[kind]
      for(let i=used[kind];i<pool.length;i++) pool[i].root.visible=false
    }
    this.batch.sync()
  }

  // Balls cycling along the muzzle line from the burst's own clock, a
  // tracer and a muzzle flash, all stopped at the first solid on the line.
  private drawStream(owner:number, dx:number, dz:number, time:number, motion:boolean) {
    const car=this.round.field[owner]
    if(!car) return
    const reach=deckTime.gatlingReach*(dx*Math.sin(car.yaw)-dz*Math.cos(car.yaw)<0 ? deckTime.gatlingBack : 1)
    const stop=this.items.reach(car.x+dx*1.2,car.z+dz*1.2,dx,dz,reach)+1.2
    for(let k=0;k<ballsShown;k++) {
      const along=ballAlong(motion ? time : k*.11,k,stop)
      this.show('ball',car.x+dx*along,.9+car.y,car.z+dz*along,dx,dz,1.6,time)
    }
    const spin=Math.atan2(dx,dz), flicker=motion ? .75+.25*Math.sin(time*80) : 1
    this.stretch(this.tracers,car.x+dx*1.6,.9+car.y,car.z+dz*1.6,flicker,Math.max(.1,stop-1.6),spin)
    this.set(this.muzzles,car.x+dx*1.7,.9+car.y,car.z+dz*1.7,flicker)
  }

  // Per car: the guard bubble, Túrbó's flames and, round the player, the
  // warning ring.
  private drawSeats(time:number, motion:boolean) {
    const states=this.items.deck.states, field=this.round.field
    for(let seat=0;seat<states.length;seat++) {
      const state=states[seat], d=field[seat]
      if(!d || d.outUntil) continue
      if(state.shield>0) this.set(this.guards,d.x,1+d.y,d.z,1+(motion ? Math.sin(time*6+seat)*.03 : 0))
      if(state.turbo>0) {
        const back=-2.1, x=d.x+Math.sin(d.yaw)*back, z=d.z-Math.cos(d.yaw)*back
        const flicker=motion ? .85+.15*Math.sin(time*47+seat) : 1, spin=Math.atan2(Math.sin(d.yaw),-Math.cos(d.yaw))
        this.set(this.flames,x,.75+d.y,z,flicker,spin)
        this.set(this.flameCores,x,.75+d.y,z,flicker,spin)
      }
    }
    for(const seat of this.seats) {
      const me=field[seat.seat]
      if(me && this.round.time<seat.warnUntil) this.set(this.warnings,me.x,.06+me.y,me.z,motion ? 1+.08*Math.sin(time*14) : 1)
    }
  }

  private drawReticle(seat:SeatView) {
    const aim=this.items.reticle(seat.seat), reticle=seat.reticle
    reticle.visible=!!aim
    if(!aim) return
    reticle.position.set(aim.x,.05+this.deck(aim.x,aim.z),aim.z)
    reticle.material.color.set(aim.locked>=0 ? arenaItemColours.locked : arenaItemColours.aim)
  }

  // The HUD slot: the shared reel while the reveal rolls, then the stamped
  // prize, its name and the bound key. With no prize it still shows the
  // warning while something homes on the player. It sits by the standing
  // and never covers the road ahead or takes the controls.
  private hud(seat:SeatView, motion:boolean, keyName:string) {
    if(!this.items.pickups) return
    const state=this.items.deck.states[seat.seat], slot=seat.slot, time=this.round.time
    const held=state?.held ?? null, warned=time<seat.warnUntil
    slot.hidden=!held && !warned
    slot.classList.toggle('is-warned',warned)
    if(!held) {
      seat.stamped=false
      seat.reelDraw=-1
      if(warned && slot.dataset.item!=='warning') {
        slot.dataset.item='warning'
        seat.window.innerHTML=warnIcon
        seat.name.textContent=''
      } else if(!warned && slot.dataset.item!=='none') slot.dataset.item='none'
      return
    }
    if(state.rolling>0) {
      if(seat.reelDraw!==state.draw) {
        seat.reelDraw=state.draw
        seat.window.innerHTML=arenaReel(this.items.deck.reel(seat.seat) ?? [held])
        if(seat.name.textContent!=='') seat.name.textContent=''
        seat.stamped=false
      }
      if(slot.dataset.item!=='rolling') slot.dataset.item='rolling'
      showReel(seat.window.firstElementChild as HTMLElement,revealTime-state.rolling,motion)
    } else if(!seat.stamped || slot.dataset.item!==held) {
      seat.stamped=true
      seat.reelDraw=-1
      slot.dataset.item=held
      seat.window.innerHTML=icon(held)
      seat.name.textContent=itemName(held)
      seat.stampUntil=time+.9
    }
    slot.classList.toggle('is-stamped',motion && time<seat.stampUntil)
    slot.classList.toggle('is-firing',state.firing>0 || state.windup>0)
    if(seat.key.textContent!==keyName) seat.key.textContent=keyName
    const count=held==='bazooka' && state.rolling<=0 ? '×'+state.charges : ''
    if(seat.charges.textContent!==count) seat.charges.textContent=count
  }

  // Leaving frees everything this view made, blast kit textures included:
  // the stage frees only what is still in the field when it stops.
  dispose() {
    for(const seat of this.seats) seat.slot.remove()
    this.batch.dispose()
    for(const model of this.models) model.dispose()
    const resources=new Set<{dispose:()=>void}>()
    const texture=(value:unknown)=>{ if(value instanceof T.Texture) resources.add(value) }
    this.root.traverse(node=>{
      if(node instanceof T.InstancedMesh) resources.add(node)
      if(!(node instanceof T.Mesh)) return
      resources.add(node.geometry)
      for(const material of [node.material].flat() as T.Material[]) {
        if(material===enamel) continue
        resources.add(material)
        Object.values(material).forEach(texture)
        if(material instanceof T.ShaderMaterial) Object.values(material.uniforms).forEach(u=>texture(u.value))
      }
    })
    for(const resource of resources) resource.dispose()
    this.root.removeFromParent()
    this.root.clear()
  }
}
