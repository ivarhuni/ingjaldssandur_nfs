import { makeJumpPose, stuntFrame } from './stunt-pose'
import { directCamera, flownHigh, landingLift, makeLens, makeRide, rideAt, type Lens, type Ride } from './set-piece-director'
import { PieceThumps } from './set-piece-cues'
import type { Prizes, stuntCourse } from './stunt-course'
import { activateGraphics, activeGraphics, drawingScale, graphics, holdGraphics } from './graphics'
import { AdaptiveResolution, menuRefresh } from './adaptive-resolution'
import { Multisample, setRegion, type Eye } from './multisample'
import { CameraMotion } from './camera-motion'
import { sceneToneMapping } from './hdr'
import { setGrade } from './grade'
import { filterSurfaces } from './texture-filter'
import { fieldHorizon } from './field-horizon'
import { takeFocus, type Focus } from './focus'
import { takeShade } from './close-shade'
import { FieldLights } from './field-lights'
import { FrameList, shareFrameLists } from './frame-list'
import { sunDepth } from './sun-depth'
import { CarCasters } from './car-casters'
import { drawLast, solidOrder } from './draw-order'
import { FieldBales } from './field-bales'
import { Meadow } from './meadow'
import type { RoadMemory } from './ground/memory'
import { standingGrass } from './meadow-size'
import { Wildlife } from './creatures/wildlife'
import { DrawGate, drawInSlices } from './draw-gate'
import { linkLate, withTheWorld } from './late-light'
import { warmScene } from './warm-scene'
import * as T from 'three'
import { applySeason } from './season'
import { terrainFor } from './terrain-height'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { cars, hasTallCab, isTractor, makeTune } from './cars'
import { gridVapour } from './grid-vapour'
import { GridDetail, blocksDriver, keptByLens, keptOfShare, shareOfPicture } from './grid-detail'
import { prepareItemAtlas } from './item-blasts'
import { finishBeforeDelete, KeptPrograms, logFailedLinksOnly } from './kept-programs'
import { flatFromFirstCorner } from './first-corner'
import type { NextRace } from './next-race'
import { RivalDraft } from './rival-draft'
import { stockRivals } from './rival-store'
import { shorten } from './paint-short'
import { StartDraft } from './start-draft'
import { dispose } from './scene-assets'
import { linkSteps, Valleys, type Valley, type ValleyPlan } from './valley'
import { homeFilm } from './show/camera-moves'
import type { Director } from './show/director'
import { ShowArt } from './show/show-art'
import { packRpm } from './show/pack-revs'
import { cabinFor } from './vehicle-finish'
import { runGpuJobs } from './gpu-jobs'
import { lampField } from './lamp-field'
import { coneShape } from './lamp-light'
import { auroraRace } from './aurora-race'
import { festoon } from './festoon'
import { raceGlows } from './race-glows'
import { dressForLamps } from './night-surfaces'
import { bonnetHalos } from './rival-glow'
import { aimHeadlights, headlightsOff, lampOwner, lampPower, lampsOver, MainBeam, setNight, shadeHeadlights } from './vehicle-light'
import { buildKey, buildOf, GarageAhead, link, order, ring } from './garage-ready'
import { makeVehicle, vehicleSteps } from './vehicle'
import { Cockpit, type CockpitFrame } from './cockpit'
import type { Song } from './cockpit/instruments'
import { quietReading } from './cockpit/signals'
import { deckFor } from './item-core'
import { dressSagaCar } from './saga-dress'
import { fitRoadContact } from './road-contact'
import { clearOpenEye, fitOpenContact, followOpenGround } from './open-contact'
import { roundTheStunt } from './open-track'
import type { CourseStory } from './course-story'
import type { RoughArt } from './rough-art'
import { RivalSigns } from './rival-signs'
import { HeathLens, HeathStand, spits } from './rough-stand'
import { applyReaction, pressCar } from './reaction-pose'
import { HitLens } from './item-hit-lens'
import { QuickReturn } from './rescue-race'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { isDescent } from './descent'
import { DescentCamera } from './descent-camera'
import { Attitude } from './attitude'
import { Chase } from './chase'
import { ChaseRig } from './chase-rig'
import { particleDetail } from './particle-detail'
import { FieldNitro } from './field-nitro'
import { CameraTrauma } from './camera-trauma'
import { ContactOnset, LandingOnset, impacts, type Impact } from './impact-events'
import { SpeedStreaks } from './speed-streaks'
import { WetAir } from './wet-air'
import { SnowAir } from './snow-air'
import { SnowPlume } from './snow-plume'
import { SnowPress } from './snow-press'
import { brekkaLane, descentDrives } from './descent-drives'
import { lightVolumes, volumes } from './volume-atlas'
import { groundUniforms, hangMaterials, materialsReady } from './material-library'
import { SplitStencil, SplitViews } from './split-views'
import { halves, seam, shifted, splitTune, type SplitChoice, type SplitFrame } from './split-layout'
import { fieldLens } from './story-impacts'
import { earAt, grazing } from './ear'
import { flockPlaces } from './flock-places'
import { plateFontReady, withPlate } from './plates'
import { makeGhostCar } from './ghost-car'
import type { LapGhost } from './lap-ghost'
import { Shadows } from './shadows'
import { makeWorkshop } from './workshop'
import { barnRoom, type BarnRoom } from './barn-room'
import { changeOf, GarageShow, homeAngle } from './garage-show'
import type { GarageCue } from './garage-sound'
import { GarageInspection, type InspectionPart } from './garage-inspection'
import { rainLight } from './rain-light'
import { makeRain } from './rain'
import { applyRainFinish } from './rain-paint'
import { Surroundings } from './surroundings'
import { coachOf } from './coachwork'
import { fitRoadDust, type RoadDust } from './road-dust'
import { makeSpray } from './spray'
import { aloft } from './aloft'
import { stepSea } from './sea-water'
import { TrainingArt } from './training-art'
import { FlightPrizeArt } from './flight-prize-art'
import { TrackPowers } from './track-powers'
import { makeSpindrift } from './spindrift'
import { windOverGround } from './ground-drift'
import { skyBank } from './aerial-fog'
import { dimForFog, hushLamps, ridgeFog } from './ridge-fog'
import { valleyFog } from './valley-fog'
import { anchorLandscape, rewindSun, updateWorld, worldSteps } from './world'
import { runwayFeathers } from './runway-feathers'
import { TrickSigns } from './trick-signs'
import { trickPlaces } from './race-tricks'
import { trickRise } from './trick-pose'
import { StarLiftArt } from './star-lift-art'
import { DriftKiteArt } from './drift-kite-art'
import { scenerySteps } from './scenery'
import * as street from './road'
import { RoadLights } from './road-reflections'
import { captureSky, valleyReflections } from './valley-reflections'
import { laySteps } from './meadow-lay'
import { linkAhead, linked, linkRace } from './link-ahead'
import { aheadLater, aheadNow, aheadSteps, begun as inSlices, notAhead } from './ahead'
import { advance, drain, type Steps } from './steps'
import { skinStack } from './cockpit/skins'
import { pictureSteps, uploadSteps } from './upload-ahead'
import { placeAhead } from './yard-skins'
import { applySkyLighting, skySteps, type SkyLight } from './sky'
import { clearPark, parkMachines } from './machine-shots'
import type { Car, Track, Tune, Vehicle, VehicleModel, TrackFrame } from './types'
import { localGridSize, type Race } from './race'
import type { SceneState } from './replay'
import type { Profile } from './profile'

const forward = new T.Vector3()
const standing = new T.Vector3()
// A seat's own chase distance and height (before the chase spring's offsets).
function chaseRig(car:Car,wide:boolean) {
  const tractor=hasTallCab(car), rover=car.id==='rover' || car.id==='toggi'
  return {follow:wide?10.3:tractor?8.65:6.55, height:wide?(tractor?4.95:rover?4.6:4.16):tractor?4:rover?3.55:2.68}
}
const up = new T.Vector3()
const rotation = new T.Matrix4()

/** One lens of a split field view: where it stands, what it looks at, its field of view. */
export type FieldLens = {eye:T.Vector3,target:T.Vector3,fov:number}
/** Which layout a two-lens field frame draws, and the dynamic divider's opening and angle (degrees). */
export type FieldFrame = {choice:SplitChoice,w:number,angle:number}

export class Stage {
  // Hold the first set of shader references for each of the four stops.
  // Buffers, maps, shadow targets and meshes still retire on every cut.
  private tourPrograms = new Set<T.Material>()
  // Three polls material properties until compileAsync settles. If the
  // driver backs out meanwhile, retire the materials after the last poll.
  private linking?:Set<T.Material>
  private visited = new Set<Track>()
  private tourTrack?: Track
  private visiting?: Steps<void>
  // The stencil buffer cuts the dynamic split's diagonal regions (split-views.ts).
  private canvas = new T.WebGLRenderer({antialias:false, powerPreference:'high-performance', stencil:true})
  // Optional for the tests that assemble a Stage without its initialisers.
  private readonly programs?:KeptPrograms = new KeptPrograms(this.canvas)
  private readonly obstructing:T.Group[]=[]
  private readonly multisample = new Multisample(this.canvas)
  private readonly textureLimit = Math.max(1,this.canvas.capabilities.getMaxAnisotropy())
  private readonly renderLimit = Math.min(this.canvas.capabilities.maxTextureSize,
    this.canvas.getContext().getParameter(this.canvas.getContext().MAX_RENDERBUFFER_SIZE))
  private aa: 0 | 2 | 4 | 8 = 0
  private filtering = 1
  readonly view = new T.PerspectiveCamera(60,1,.11,6500)
  private readonly workshop = new T.Scene()
  // A race drives in the scene of its valley.
  private scene = this.workshop
  private readonly valleys?:Valleys = new Valleys(this.canvas,this.view,()=>this.environment.texture,valley=>{ if(this.sending?.valley===valley) this.callOff() })
  private valley?:Valley
  private readonly rivals = new RivalDraft()
  private readonly draft = new StartDraft()
  // The still landscape as one flat table, shared by each view and the sun.
  private frameList?:FrameList
  private environment:T.WebGLRenderTarget
  private garage?:VehicleModel
  private garageKey = ''
  // The workshop at Brekka, while the garage is open and its file is here.
  private barn?:BarnRoom
  private roomShow?:GarageShow
  /** What the workshop lets the player hear. */
  heard?:(cue:GarageCue,value?:number)=>void
  private garageBuild?:{id:string,tune:Tune}
  // Whoever is still being linked (garage-ready.ts), the room itself on the way in, and those that may come next.
  private garageNext?:{car:Car,tune:Tune,key:string,model:VehicleModel,ready?:()=>boolean}
  private roomReady?:()=>boolean
  private garageAhead?:GarageAhead
  private inspection=new GarageInspection()
  private zoom = 1
  private aimZ = 0
  private aimY = 0
  private angle = -.75
  private dragging = false
  private touchX = 0
  private spinDelay = 0
  private vehicles: (VehicleModel & {dust?:RoadDust, pool?:T.Object3D})[] = []
  private grid?:GridDetail
  /** Whoever holds the lens instead of the race camera (src/show). */
  director?:Director
  /** Lights, dust and fireworks of the arrival, the start and the finish. */
  show?:ShowArt
  private roadLights?: RoadLights
  private tourSky?: T.WebGLCubeRenderTarget
  private reflected?: ReturnType<typeof valleyReflections>
  // What the lacquer in each driver's picture mirrors, and whose it is.
  private surroundings?:[Surroundings?,Surroundings?]
  private mirrored?:[T.Object3D?,T.Object3D?]
  private revealing = false
  private sky?:Valley['sky']
  private shadows?:Shadows
  private world?:T.Group
  private rain?:ReturnType<typeof makeRain>
  private rainTime = 0
  private fieldView?:FieldLights
  private fieldSky?:SkyLight
  private fieldWinter=false
  private pendingField?:T.Group
  private vapour?:ReturnType<typeof gridVapour>
  private spray?:ReturnType<typeof makeSpray>
  private stunts?:ReturnType<typeof stuntCourse>
  private heathArt?:RoughArt
  private story?:CourseStory
  private fieldBales?:FieldBales
  private signs?:RivalSigns
  private jump = makeJumpPose()
  // Created on first draw, as the trauma below is.
  private ride?:Ride
  private lens?:Lens
  private cameraLane = makeTrackFrame()
  private trainingArt?:TrainingArt
  private powers?:TrackPowers
  private flight?:FlightPrizeArt
  private feathers?:ReturnType<typeof runwayFeathers>
  private trickSigns?:TrickSigns
  private starLift?:StarLiftArt
  private driftKite?:DriftKiteArt
  // The way back to the road in the middle of a race.
  private quick?:QuickReturn
  private readonly quickSeen=[0,0]
  private readonly strayed=new T.Vector3()
  private liveRace?:Race
  private spindrift?:ReturnType<typeof makeSpindrift>
  private drift?:ReturnType<typeof windOverGround>
  private lying?:ReturnType<typeof valleyFog>
  private road?:ReturnType<typeof street.makeRoad>
  private readonly beams = [
    new T.SpotLight(0xe1f4ff,1,52,.47,.82,1.42),
    new T.SpotLight(0xe1f4ff,1,52,.47,.82,1.42),
  ] as const
  private readonly mainBeams = [new MainBeam(),new MainBeam()] as const
  private ghost?:ReturnType<typeof makeGhostCar>
  // The cabins of the cars that people drive here, one per seat.
  private cockpits:(Cockpit|undefined)[]=[]
  private meadow?:Meadow
  private dug?:unknown
  private pressed?:SnowPress
  private plume?:SnowPlume
  /** The other racers' lamps as they were, after a race in fog. */
  private unhush?:()=>void
  /** The animals of this valley. */
  life?:Wildlife
  private cabinNight=0
  private cabinCold=false
  private cabinAhead?:TrackFrame
  private cabinFrame?:CockpitFrame & {dots:{distance:number,lateral:number,self:boolean,gone:boolean,paint?:string}[]}
  /** The song on the radio, for the screen in the dash. */
  playing?:()=>Song|undefined
  reference?:LapGhost
  // Rivals consume a single scratch frame in turn. The driver and
  // lookahead remain live through the camera and headlight updates.
  private driving = makeTrackFrame()
  // The shared split camera's own scratch: both seats at once, before either
  // pass. Created on first use: camera tests assemble a Stage without initialisers.
  private splitLanes?:ReturnType<typeof makeTrackFrame>[]
  private splitHere?:T.Vector3[]
  private pairCentre?:T.Vector3
  private rival = makeTrackFrame()
  private ahead = makeTrackFrame()
  private here = new T.Vector3()
  private aim = new T.Vector3()
  private descentCamera = new DescentCamera()
  private replaySide = 0
  private chase = new Chase()
  // How each car stands on the road, and the crane of each lens. Created on first draw, as the trauma below is.
  private attitudes?:Attitude[]
  private rigs?:[ChaseRig,ChaseRig]
  /** The fire of a bottle in the valley and in the story (field-nitro.ts). */
  private fieldNitro?:FieldNitro
  private farther?:TrackFrame
  private shot?:{fov:number,roll:number}
  // Created on first draw: camera tests assemble a Stage without its initialisers.
  private trauma?:CameraTrauma
  // Per-seat contact and landing detectors, and the bus subscription that
  // turns every impact event into the response of the lens that sees it.
  private feel?:{contact:ContactOnset, landing:LandingOnset, thumps:PieceThumps}[]
  private hearing?:()=>void
  private streaks?:SpeedStreaks|WetAir|SnowAir
  private split?:SplitViews
  private showStencil=false
  // Where a lens's own car is in the picture, and what an open shutter in the
  // photo mode sees move. Created on first draw, as the trauma above is.
  private lensMotion?:CameraMotion
  private eyes?:Eye[]
  private fieldEyes?:T.PerspectiveCamera[]
  /** What the lens leaves soft, in the garage and in photographs. A film asks for its own (focus.ts), a race never does. */
  focus?:Focus
  private ratio = 1
  private desiredRatio = 1
  private resizeCount = 0
  get viewportRevision() {return this.resizeCount}
  // The last live race, split or field frame. A resize clears the drawing
  // buffer, and a paused game draws nothing else, so it can paint this again.
  private still:'none'|'race'|'split'|'field'|'field-pair' = 'none'
  private stillFirst?:SceneState
  private stillSecond?:SceneState
  private stillEye?:T.Vector3
  private stillTarget?:T.Vector3
  private stillFov = 0
  private stillSpeed = 0
  private stillPair?:[FieldLens,FieldLens]
  private stillFieldFrame?:FieldFrame
  private fieldStencil?:SplitStencil
  private paintedRevision = -1
  get stale() {return this.still!=='none' && this.paintedRevision!==this.resizeCount}
  /** Pixels at the left that a menu lies over: two people have their pictures beside it. */
  private inset=0
  setInset(left:number) {
    if(left===this.inset) return
    this.inset=left
    if(this.still==='split' || this.still==='field-pair') this.paintedRevision=-1
  }
  /** How the resting picture of two people is cut, for the names a menu writes on it. spots: where their cars stand in a picture they share, in percent. */
  get paired():SplitFrame&{spots?:{x:number,y:number}[]}|undefined {
    const {split,still}=this, sides:SplitFrame['anchors']=[{x:25,y:50},{x:75,y:50}]
    if(still==='field-pair') {
      const frame=this.stillFieldFrame, w=frame?.choice==='dynamic' ? frame.w : 1
      return {choice:frame?.choice ?? 'stack',state:w ? 'split' : 'merged',w,angle:frame?.angle ?? 0,anchors:sides}
    }
    if(still!=='split' || !split) return
    if(!split.live || !split.frameState) return {choice:split.choice==='stack' ? 'stack' : 'side',state:'split',w:1,angle:0,anchors:sides}
    if(!split.merged) return split.frameState
    const left=100*split.left/this.canvas.domElement.width
    return {...split.frameState,spots:[0,1].map(i=>{
      const at=up.copy(this.vehicles[i].root.position).project(split.camera)
      return {x:left+(at.x+1)/2*(100-left),y:(1-at.y)*50}
    })}
  }
  /** The first driver's car in the race that stands still, and one picture of it through a lens of the menu's own (src/shore/sea-lens.ts). */
  get subject() {
    const {liveRace,vehicles:[car],still}=this
    return liveRace && car && (still==='race' || still==='split') ? {root:car.root,long:liveRace.player.halfLength,wide:liveRace.player.halfWidth} : undefined
  }
  get eye() { return this.view }
  get standing() { return this.liveRace }
  look({eye,target,fov}:{eye:T.Vector3,target:T.Vector3,fov:number}) {
    const {view}=this, {aspect}=view
    view.aspect=window.innerWidth/Math.max(1,window.innerHeight)
    this.drawPhoto(eye,target,fov)
    view.aspect=aspect
    this.paintedRevision=this.resizeCount
  }
  /** again: somebody else has drawn over it. dt: the lens is on its way to another place; the race itself stands still. */
  repaint(again=false,dt=0) {
    if(!this.stale && !(again && this.still!=='none')) return
    if(this.still==='split') this.drawSplit(this.stillFirst!,this.stillSecond!,dt)
    else if(this.still==='race') this.drawRace(this.stillFirst!,dt)
    else if(this.still==='field-pair') this.drawFieldPair(...this.stillPair!,0,undefined,this.stillFieldFrame)
    else {
      this.landscapeView(this.stillEye!,this.stillTarget!,this.stillFov,0,this.stillSpeed)
      this.paintedRevision=this.resizeCount
    }
  }
  private adaptive?:AdaptiveResolution
  private mode:'off'|'garage'|'race'|'tour'|'field' = 'off'
  constructor(private host:HTMLElement, private p:Profile) {
    const r = this.canvas
    logFailedLinksOnly(r.getContext())
    finishBeforeDelete(r.getContext())
    flatFromFirstCorner(r)
    r.toneMapping = sceneToneMapping
    shareFrameLists(r, sunDepth)
    r.setOpaqueSort(solidOrder(r.properties))
    r.domElement.setAttribute('aria-hidden','true')
    host.appendChild(r.domElement)
    const pmrem = new T.PMREMGenerator(r)
    const room = new RoomEnvironment()
    this.environment = pmrem.fromScene(room,.03)
    room.dispose()
    pmrem.dispose()
    this.scene.environment = this.environment.texture
    window.addEventListener('resize', this.resize)
    this.watchDensity()
    this.applyGraphics()
    const bench=(globalThis as {sandurBench?:Record<string,unknown>}).sandurBench
    if(bench) {
      const probe=this.benchSplit={calls:0,passes:0}
      bench.split=()=>{
        const split=this.split, frame=split?.frameState
        // A field pair (Karmageddon) reports its passes; its layout is on the arena's divider.
        return split ? {choice:split.choice,live:split.live,state:frame?.state ?? 'split',w:frame?.w ?? 1,angle:frame?.angle ?? 0,...probe} : {...probe}
      }
    }
    r.domElement.addEventListener('pointerdown',e=>{
      if(this.mode!=='garage') return
      e.preventDefault() // Rotate without taking focus from the selected part.
      this.inspection.select('')
      this.dragging=true
      this.touchX=e.clientX
      r.domElement.setPointerCapture(e.pointerId)
    })
    r.domElement.addEventListener('pointermove',e=>{
      if(!this.dragging) return
      this.angle += (e.clientX-this.touchX)*.011
      this.roomShow?.push(0)
      this.spinDelay = 5
      this.touchX = e.clientX
    })
    r.domElement.addEventListener('lostpointercapture',()=>this.dragging=false)
  }
  graphicsLimits() {
    return { msaa:this.multisample.maxSamples, samples:this.multisample.supported, filter:this.textureLimit }
  }
  applyGraphics() {
    const options = graphics(this.p)
    stockRivals.keepFor(options)
    this.aa = options.msaa
    this.multisample.expect(this.aa)
    this.filtering = Math.min(options.filter,this.textureLimit)
    this.adaptive = new AdaptiveResolution(this.p)
    if (this.mode !== 'off') filterSurfaces(this.scene,this.filtering)
    // Its maps are no longer filtered as the next race would ask for.
    if (this.valley && this.valley.plan.filter!==this.filtering) this.valley.key=''
    this.resize()
  }
  // Moving between monitors can change DPR without resizing the window.
  private watchDensity() {
    matchMedia('(resolution: '+devicePixelRatio+'dppx)').addEventListener('change',()=>{
      menuRefresh.reset()
      this.watchDensity()
      this.resize()
    },{once:true})
  }
  resize = () => {
    const {innerWidth:w,innerHeight:h} = window
    if (w<=0 || h<=0) return
    this.resizeCount++
    this.adaptive?.restart()
    this.desiredRatio=drawingScale(this.p,w,h,devicePixelRatio,this.renderLimit)
    this.ratio=this.desiredRatio*(this.adaptive?.scale ?? 1)
    if(this.canvas.getPixelRatio()!==this.ratio) this.canvas.setPixelRatio(this.ratio)
    const size=this.canvas.getSize(new T.Vector2())
    if(size.x!==w || size.y!==h) this.canvas.setSize(w,h)
    this.view.aspect = w/h
    this.shadows?.configure()
    this.view.updateProjectionMatrix()
    if(this.mode==='garage') this.drawGarage(0)
  }
  stop(nextStop=false) {
    this.focus=undefined
    if(skyBank.value) {dimForFog(this.scene,false);this.sky?.bank()}
    // Before the cars go back on their shelf.
    this.unhush?.()
    this.unhush=undefined
    if(!nextStop) {
      for(const material of this.tourPrograms) material.dispose()
      this.tourPrograms.clear()
      this.visited.clear()
    }
    this.still='none'
    this.stillFirst=this.stillSecond=undefined
    const {visiting}=this
    this.visiting=undefined
    visiting?.return()
    if(this.mode==='off') return
    // Nobody's lamps burn in a menu, and no car is held for them.
    headlightsOff()
    lampField.clear()
    const {valley} = this
    const guests = this.guests()
    const held = this.mode==='race' || this.mode==='field' ? this.programs?.hold(guests) : undefined
    valley?.shadows.release(guests,!!this.linking)
    this.mode = 'off'
    this.roomShow?.close()
    this.barn?.leave()
    if(this.garageNext) dispose(this.garageNext.model.root)
    this.garageAhead?.close()
    this.barn = this.roomShow = this.garageBuild = this.garageNext = this.roomReady = this.garageAhead = undefined
    this.frameList?.detach()
    this.frameList=undefined
    // The mirrors' picture and the panels a cabin has cut open hang on no mesh here.
    for(const room of this.cockpits ?? []) room?.dispose(this.linking ?? held as Set<T.Material>|undefined)
    this.fieldStencil?.dispose()
    if(this.split) {
      this.split.dispose()
      this.split=undefined
      const size=this.canvas.getSize(new T.Vector2())
      this.view.aspect=size.x/Math.max(1,size.y)
      this.view.updateProjectionMatrix()
    }
    this.ghost=this.reference=undefined
    this.fieldNitro=undefined
    // A valley that waits for the next race keeps its own.
    if(!valley) this.shadows?.dispose()
    this.shadows=undefined
    this.canvas.shadowMap.enabled=false
    this.host.hidden = true
    if(!this.linking) {
      // Each car's own rack goes with the car.
      this.powers?.bindCars([])
      this.starLift?.dispose()
      this.driftKite?.dispose()
    }
    this.starLift=undefined
    this.driftKite=undefined
    if(this.linking) this.grid?.abandon()
    else for(const left of this.grid?.release() ?? []) this.scene.add(left)
    if(nextStop && this.tourTrack && !this.visited.has(this.tourTrack)) {
      this.visited.add(this.tourTrack)
      dispose(this.scene,this.tourPrograms)
    } else if(valley) {
      // The valley waits for the next race. What the race brought goes.
      dispose(valley.leave(this.beams),this.linking,held,valley.assets)
      if(this.linking) this.valleys!.abandon(valley,this.linking)
      else this.valleys!.keep(valley)
      this.valley=undefined
      this.scene=this.workshop
    } else dispose(this.scene,this.linking,held)
    this.linking=undefined
    this.tourTrack=undefined
    this.scene.clear()
    this.scene.matrixAutoUpdate = true
    this.scene.fog = null
    this.scene.environment=this.environment.texture
    this.view.near=.11
    this.garage = undefined
    this.inspection.lamp.removeFromParent()
    this.world = this.road = this.sky = this.spray = this.streaks = undefined
    this.stunts = undefined
    this.heathArt = this.signs = this.story = undefined
    this.fieldBales = undefined
    this.flight = undefined
    this.feathers = undefined
    this.trickSigns = undefined
    this.quick = undefined
    this.trainingArt = this.powers = this.liveRace = undefined
    this.show?.reset()
    this.show = this.director = undefined
    this.vehicles = []
    this.cockpits = []
    this.meadow?.dispose()
    this.meadow = undefined
    this.pressed?.dispose()
    this.plume?.dispose()
    this.pressed = this.plume = undefined
    this.life?.dispose()
    this.life = undefined
    this.grid = undefined
    clearPark()
    this.fieldView = this.fieldSky = undefined
    this.pendingField = undefined
    if(!valley) this.reflected?.dispose()
    this.reflected = undefined
    this.tourSky?.dispose()
    this.tourSky = undefined
    this.roadLights = undefined
    this.spindrift = this.drift = this.lying = this.rain = this.vapour = undefined
    this.lensMotion = undefined
    this.multisample.dispose()
    for(const around of this.surroundings ?? []) around?.close()
    this.mirrored = undefined
    this.canvas.renderLists.dispose()
    this.dragging = false
  }
  private workshopLights() {
    const key = new T.DirectionalLight(0xfff1de,2.05)
    key.position.set(-40,49,-67)
    const edge = new T.DirectionalLight(0x82ccff,3.25)
    edge.position.set(32,18,59)
    this.scene.environmentIntensity = .87
    this.scene.add(key,edge,new T.HemisphereLight(0xcae7ff,0x536886,1.65))
  }
  /** arriving: somebody has just come in, and the lamps are still going on. */
  showroom(car:Car,tune:Tune,arriving=false) {
    if(this.mode!=='garage') {
      this.stop()
      activateGraphics(this.p)
      void this.hang()
      this.applyGraphics()
      this.mode = 'garage'
      this.programs?.settle()
      this.host.hidden = false
      this.view.clearViewOffset()
      setGrade()
      this.inspection = new GarageInspection()
      this.barn = barnRoom()
      if(this.barn) {
        this.barn.enter(this.scene,this.p.light==='sunset' ? 'sunset' : 'aurora')
        this.roomShow = new GarageShow(this.barn,this.inspection,(cue,value)=>this.heard?.(cue,value))
        // Dark and hidden until the room can be drawn without a stop: then the lamps go on.
        if(arriving) {
          this.roomReady = link(this.canvas,this.scene,this.view,this.scene)
          this.host.hidden = true
        }
      } else {
        this.workshopLights()
        this.scene.background = new T.Color(0x0b1827)
        this.scene.fog = new T.FogExp2(0x0f2538,.016)
        this.scene.add(makeWorkshop(this.inspection.lamp))
      }
      this.angle = homeAngle
      this.spinDelay = 1
      this.zoom = 1
      this.aimZ = this.aimY = 0
    }
    // Changing panels or bottle calibration doesn't replace any meshes.
    const key = buildKey(car,tune)
    if(this.garageNext) {
      if(key===this.garageNext.key) return
      // Somebody flips on: this one never comes in.
      dispose(this.garageNext.model.root)
      this.garageNext = undefined
    }
    if(this.garage && key===this.garageKey) return
    if(this.garage && !this.roomShow) dispose(this.garage.root)
    const model = makeVehicle(car,tune), data = model.root.userData
    dressSagaCar(car,model)
    data.tractor = isTractor(car)
    data.tallCab = hasTallCab(car)
    data.bike = car.id === 'motorbike'
    data.lowDeck = !tune.wing || tune.spoiler==='lip'
    this.garageNext = {car,tune:{...tune},key,model}
    // Whoever takes a picture of the garage gets it at once. A player never waits for the driver.
    if(!arriving || !this.roomShow) this.rollIn()
    else if(!this.ready()) return
    this.drawGarage(0)
  }
  /** The next vehicle comes in once everything it needs has linked. False while it has to wait. */
  private ready() {
    const next = this.garageNext
    if(!next) return true
    if(this.roomReady && !this.roomReady()) return false
    if(!next.ready) next.ready = this.linkCar(next.model.root)
    if(!next.ready()) return false
    this.rollIn()
    return true
  }
  /** Its paint gets the light of the room first: that is part of the program. */
  private linkCar(root:T.Object3D) {
    if(Surroundings.live && this.barn) {
      const around=(this.surroundings ??= [])[0] ??= new Surroundings(this.canvas)
      around.stand(this.scene,root,this.barn.room)
    }
    return link(this.canvas,root,this.view,this.scene)
  }
  private rollIn() {
    const {car,tune,key,model} = this.garageNext!, {garageBuild:was} = this
    this.garageNext = undefined
    this.garage = model
    this.garageKey = key
    if(this.roomShow) {
      if(this.roomReady) {
        this.roomReady = undefined
        this.host.hidden = false
        if(this.p.motion) this.roomShow.strike()
        this.garageAhead = new GarageAhead(this.canvas,order(ring(cars,cars.indexOf(car)),buildOf,buildOf(car)),
          other=>vehicleSteps(other,this.p.tunes?.[other.id] ?? makeTune(other)),root=>this.linkCar(root))
      }
      this.roomShow.angle = this.angle
      this.roomShow.put(model,was?.id===car.id ? changeOf(was.tune,tune) : 'car',!!was && this.p.motion)
      this.angle = this.roomShow.angle
      this.garageBuild = {id:car.id,tune}
    } else this.scene.add(model.root)
    filterSurfaces(this.scene,this.filtering)
  }
  inspectPart(part:InspectionPart, burst=0) {
    if(this.roomShow) return this.roomShow.select(part,burst)
    this.inspection.select(part,burst)
    if(part) this.spinDelay = 2
  }
  // High warms the moving divider even for a fixed layout. Keep its packed
  // depth/stencil target through the reveal, the warm-up and both seats.
  // Changing that attachment rebuilds the MSAA world and the whole HDR chain.
  private get useSplitStencil() {
    if(this.showStencil || this.split?.choice==='dynamic') return true
    return !!this.split?.stencil && activeGraphics().shader==='high'
  }
  // The film director also places the active stage camera directly.
  // Give those takes the same resolve and colour path as a playable race.
  renderView(dt=0,prime=false) {
    if(!prime) this.lookAround(0,this.view)
    this.barn?.prepare(this.canvas,this.scene,this.view,dt)
    this.grid?.glow?.update(this.view)
    this.meadow?.prepare(this.canvas,this.view)
    this.pressed?.prepare(this.canvas,this.view.position,this.view.quaternion)
    this.lightRoad(this.view,0)
    aloft.air?.step(this.canvas,this.view)
    stepSea(this.canvas,this.view,this.world)
    runGpuJobs(this.canvas)
    const motion=this.lensMotion ??= new CameraMotion()
    const pan=prime ? undefined : this.director?.pan
    this.multisample.draw(this.scene,this.view,this.aa,()=>prime ? motion.still(0,this.view,this.vehicles)
      : pan ? motion.expose(0,this.view,pan,this.vehicles)
      : motion.measure(0,this.view,this.vehicles),this.useSplitStencil || !!this.dug && this.dug===this.valley,takeFocus() ?? this.focus)
  }
  // Everybody else's lamps, seen from above, for the picture that comes next.
  private lightRoad(lens:T.Camera,seat:0|1) {
    if((this.valley || this.fieldView) && this.beams[0].parent && this.beams[0].map) lampField.prepare(this.canvas,lens,this.vehicles,
      this.fieldView ? lampOwner : this.vehicles[seat],this.beams[0].intensity*(this.director?.glare ?? 1))
  }
  // Real lacquer mirrors what stands round its car (lacquer.ts). The one
  // nearest the lens has the say, until another is clearly nearer.
  private lookAround(seat:0|1,lens:T.Camera) {
    // A warm-up shows everything at once that a race has yet to hide.
    if(this.revealing || !Surroundings.live) return
    const indoors=this.mode==='garage', held=this.mirrored ??= []
    // Whoever sits inside sees the valley pass over his own dash.
    const seated=!indoors && this.cockpits?.[seat]?.visible
    let own=indoors ? this.garage?.root : seated ? this.vehicles[seat].root : undefined, least=seated ? 0 : Infinity
    if(!indoors && !seated) for(const {root} of this.fieldView?.nearby ?? this.vehicles) {
      if(!root.visible || !root.userData.lacquer) continue
      const away=root.position.distanceToSquared(lens.position)*(root===held[seat] ? .4 : 1)
      if(away<least) [own,least]=[root,away]
    }
    held[seat]=own
    if(!own || !(seated || own.userData.lacquer || this.barn)) return
    const around=(this.surroundings ??= [])[seat] ??= new Surroundings(this.canvas), car=own
    if(indoors) {
      if(this.barn?.stale) around.again()
      if(this.barn) this.barn.stale = false
      return around.stand(this.scene,car,this.barn?.room)
    }
    const at=car.getWorldPosition(standing)
    // Two halves share what a frame may spend on shapes that are still to be made.
    const paint=()=>around.follow(this.scene,at,[car],least<3600,this.split ? .2 : .4)
    // Rivals wear their one-piece bodies in the paint.
    const draw=()=>this.grid ? this.grid.reflect(paint) : paint()
    if(this.meadow) this.meadow.without(draw)
    else draw()
  }
  drawGarage(dt:number,orbit=0) {
    this.ready()
    if(!this.garage) return
    const w=window.innerWidth, h=window.innerHeight
    const small = h>=w
    if(this.roomShow) {
      this.roomShow.angle = this.angle
      this.roomShow.frame(dt,this.view,orbit,this.dragging,small,this.p.motion)
      this.angle = this.roomShow.angle
      this.view.setViewOffset(w,h,small?-w*.05:-w*.045,small?h*.05:h*.058,w,h)
      this.focus = this.roomShow.focus
      return this.renderView(dt)
    }
    this.spinDelay -= dt
    if(Math.abs(orbit)>.14) {
      this.inspection.select('')
      this.angle += dt*orbit*1.85
      this.spinDelay = 5
    }
    const view = this.inspection.update(this.garage,dt,this.p.motion)
    const mix = this.p.motion ? -Math.expm1(-8.6 * dt) : 1
    if(view && !this.dragging) {
      const gap = view.angle - this.angle
      this.angle += Math.atan2(Math.sin(gap),Math.cos(gap)) * mix
    } else if(this.p.motion && this.spinDelay<=0 && !this.dragging) this.angle -= dt*.115
    this.zoom += ((view?.zoom ?? 1)-this.zoom)*mix
    this.aimY += ((view?.y ?? 0)-this.aimY)*mix
    this.aimZ += ((view?.z ?? 0)-this.aimZ)*mix
    const tractor = this.garage.root.userData.tallCab
    const distance = this.zoom * (this.garage.root.userData.bike ? .59 : 1) * (small
      ? Math.max(tractor?13.2:10.7,9 / this.view.aspect)
      : Math.max(tractor?8.65:7.55, (tractor?14.75:13.9) / this.view.aspect))
    this.view.fov = 38
    // Keep high cab and wing previews below the festoon cables.
    const eyeY=Math.min(2.79,(tractor?1.34:.8)+distance*.155+this.aimY)
    this.view.position.set(Math.sin(this.angle)*distance,eyeY,this.aimZ-Math.cos(this.angle)*distance)
    this.view.lookAt(0,(tractor?1.2:.77)+this.aimY,this.aimZ)
    this.view.setViewOffset(w,h,small?0:-w*.045,small?h*(view?.25:.205):h*.04,w,h)
    // The car is sharp from end to end, and the workshop behind it is not.
    this.focus={at:distance,deep:tractor?3.1:2.55,lens:.3}
    this.renderView()
  }
  /** What a race has put in its valley. Everything, when the scene is not one. */
  private guests() { return this.valley?.guests() ?? this.scene }
  /** Links what they lay over the world, and hands over the rest. */
  private linkGuests() {
    const guests = this.guests()
    linkLate(this.canvas,this.view,guests)
    return withTheWorld(guests)
  }
  private enterValley(plan:ValleyPlan) {
    this.stop()
    this.callOff()
    activateGraphics(this.p)
    void this.hang()
    this.applyGraphics()
    lampField.everybody=false
    const valley = this.valley = this.valleys!.open(plan), {light} = plan
    this.mode = 'race'
    this.host.hidden = false
    this.view.clearViewOffset()
    this.scene = valley.scene
    for(const beam of this.beams) beam.intensity = lampPower[light]
    this.beams[0].map = light==='day' ? null : lampField.texture
    for(const beam of this.mainBeams) beam.reset()
    valley.enter(this.beams)
    lampsOver(!!plan.winter)
    this.lightSmoke(light)
    this.sky = valley.sky
    this.roadLights = valley.lights
    this.reflected = valley.reflected
    this.shadows = valley.shadows
    this.road = valley.road
    this.world = valley.world
    this.stunts = valley.stunts
    this.heathArt = valley.heath
    this.story = valley.story
    this.fieldBales = valley.bales
    grazing(flockPlaces(valley.farm))
    this.frameList=new FrameList(this.scene,[valley.world,valley.farm])
    if (this.scene.fog instanceof T.FogExp2) this.scene.fog.density=valley.sky.density
    if(valley.reflected.outdoor) this.view.near=.32
    this.view.updateProjectionMatrix()
    const bare=valley.heath?.real?.water.bare   // no grass in the mud
    this.sow(plan,[valley.road,valley.world,valley.farm,...(valley.stunts ? [valley.stunts.root] : []),...(bare ? [bare] : [])])
  }
  // Fire and dust are lit by the sun and sky of the valley they are in.
  private lightSmoke(light:SkyLight) {
    // The sea takes its sun from the same place on every setting.
    lightVolumes(this.scene,light==='aurora')
    if(activeGraphics().shader==='high') volumes.bake(this.canvas)
  }
  // Standing grass round the lens, on High and outside the winter.
  private sow({track,light,winter}:Pick<ValleyPlan,'track'|'light'|'winter'>, still:readonly T.Object3D[]) {
    this.meadow=winter || !standingGrass() ? undefined : new Meadow({track,light,world:this.world!,still,scene:this.scene})
    if(this.meadow) { this.meadow.tracks=this.heathArt?.tracks; this.scene.add(this.meadow.root) }
    // Snow keeps what has driven over it, in free roam and in a mission. A race does not read it.
    if(winter && this.mode==='field' && activeGraphics().shader!=='low') {
      this.pressed=new SnowPress(terrainFor(track))
      // The farm drives along 624 are ploughed (descent-drives.ts).
      if(terrainFor(track).runway.continuation) this.pressed.plough([...descentDrives,brekkaLane].map(({points,halfWidth})=>({points:points as [number,number][],half:halfWidth})))
      this.plume=new SnowPlume(activeGraphics().shader==='high',light!=='day',light==='aurora')
      this.scene.add(this.plume.mesh)
    }
    this.life=new Wildlife({track,light,winter,still,farm:still.find(o=>o.name==='Ingjaldssandur · farmsteads') ?? new T.Group(),mode:this.mode==='race' || this.mode==='tour' ? this.mode : 'field'})
    this.scene.add(this.life.root)
    if(this.life.places.length) grazing(this.life.places)
  }
  private landscape(track:Track, light:SkyLight, mode:'race'|'field', rivals=false, winter=this.p.winter, prizes?:Prizes, without?:string) {
    if(mode==='race') return this.enterValley(this.planValley(track,light,rivals,prizes,winter))
    this.stop()
    this.makeRoom()
    drain(this.landscapeSteps(track,light,mode,rivals,winter,without))
  }
  /** An adventure, a film or free roam begins: the valley and the cars that wait for a race leave memory and card. The next menu makes them again in its idle time. */
  private makeRoom() {
    this.callOff()
    // The new scene draws with many of the same programs: none is linked twice.
    this.programs?.holdMore()
    this.valleys?.clear()
    stockRivals.clear()
  }
  private *landscapeSteps(track:Track, light:SkyLight, mode:'tour'|'field', rivals=false, winter=this.p.winter, without?:string):Steps<void> {
    activateGraphics(this.p)
    void this.hang()
    this.applyGraphics()
    this.mode = mode
    if(mode==='tour') this.programs?.settle()
    this.host.hidden = false
    this.view.clearViewOffset()
    this.scene.background = null
    applySkyLighting(this.scene,track,light,winter)
    this.lightSmoke(light)
    const sky = this.sky = yield* skySteps(track,light,winter)
    sky.lend(this.scene.fog = new T.FogExp2(sky.fog,sky.density))
    setGrade(light,winter)
    // The sea and the bodywork use the same sky exposure. Only the
    // coastal tour stop needs a probe of its own.
    if (mode==='field') this.reflected=valleyReflections(this.canvas,sky.root,track,rivals?light:undefined,
      this.scene.environmentIntensity,fieldHorizon(track))
    else if (track.id==='saebol') this.tourSky = yield* captureSky(this.canvas,sky.root)
    // The outdoor sky was already convolved for vehicle paint. Let the
    // valley's standard materials share that light instead of the workshop.
    if(this.reflected?.outdoor) {
      this.scene.environment=this.reflected.outdoor
      this.view.updateProjectionMatrix()
    }
    // After dark every machine of a field has the lamps of a race: they are part of every program here.
    // The map of all other lamps is for whoever asked for it, and for many cars at once.
    headlightsOff()
    if(mode==='field' && light!=='day') {
      lampsOver(!!winter)
      for(const beam of this.beams) beam.intensity=lampPower[light]
      this.beams[0].map=lampField.wanted || rivals ? lampField.map(lampField.everybody) : null
      for(const beam of this.beams) this.scene.add(beam,beam.target)
      if(lampField.wanted) setNight(light)
    }
    lampField.wanted=false
    // Set up the final light counts and shadow mode before linking.
    this.shadows=new Shadows(this.canvas,this.scene,this.p,light,track,sky.clouds)
    yield
    const road = this.road = yield* street.roadSteps(track,light,undefined,undefined,winter)
    // Start only the shared surface programs. While the driver links them,
    // the CPU can still place grass, stones, buildings and the starting grid.
    const {canvas,view,scene} = this, shadows = this.shadows
    const warm = this.visited.has(track) ? undefined : function*(surfaces:T.Group):Steps<void> {
      applySeason(surfaces,light,winter,mode==='field')
      applySeason(road.pavement,light,winter)
      if(mode==='field') for(const part of [surfaces,road.pavement]) dressForLamps(part,light,true)
      shadows.prepare(surfaces)
      shadows.prepare(road.pavement)
      for(const part of [surfaces,road.pavement,sky.root]) {
        yield
        linkAhead(canvas,part,view,scene)
      }
      canvas.getContext().flush()
    }
    // Its programs are linked before it is whole. Left in between, nobody else knows of it.
    let begun:T.Group|undefined
    try {
      this.world = yield* worldSteps(track,light,this.reflected?.sky ?? this.tourSky?.texture,warm && (surfaces=>warm(begun=surfaces)),winter)
      begun=undefined
    } finally { if(begun) dispose(begun) }
    yield
    const farm=yield* scenerySteps(track,light,winter,without)
    this.scene.add(sky.root,this.world,road,farm)
    yield
    grazing(flockPlaces(farm))
    anchorLandscape(this.scene,this.world,farm)
    this.frameList=new FrameList(this.scene,[this.world,farm])
    for(const ground of this.world.getObjectsByProperty('name','ÍslandsDEM | valley floor and basalt plateaus'))
      if(ground instanceof T.Mesh) drawLast(ground.material)
    applySeason(this.scene,light,winter,mode==='field')
    // Signs, stones and tufts keep the light they are painted with, and answer the lamps.
    if(mode==='field') dressForLamps(this.scene,light,true)
    filterSurfaces(this.scene,this.filtering)
    // The bales of all the farms, in one draw. They bring their own winter.
    this.fieldBales=FieldBales.of(farm.userData.rolls ?? [],light,!!winter,terrainFor(track).height)
    if(this.fieldBales) this.scene.add(this.fieldBales.root)
    if(!winter && standingGrass()) yield* aheadSteps('grass',laySteps(),'the lie of the grass')
    yield
    this.sow({track,light,winter},[road,this.world,farm])
  }
  private planValley(track:Track, light:SkyLight, rivals:boolean, prizes?:Prizes, winter=this.p.winter):ValleyPlan {
    return {track,light,winter,rivals,prizes,filter:Math.min(graphics(this.p).filter,this.textureLimit),profile:this.p}
  }
  /** Idle work in the workshop: the vehicles that may roll in next stand in front of the race in the driver's queue. True when they are ready, or nobody is there. */
  prepareGarage(budgetMs:number) {
    return this.mode!=='garage' || !this.roomShow || !!this.garage && !this.garageNext && !this.roomShow.rolling && (this.garageAhead?.step(budgetMs) ?? true)
  }
  /** The gravel, the grass and the rock keep their plain colours until they are unpacked. */
  private hang() { return aheadLater('materials',()=>hangMaterials(this.canvas)) }
  // What could not be made ahead, for which race. Its start makes that itself.
  private failed?:{race:string, parts:Set<string>}
  /** Idle work on the race a menu would start next. True once its valley, its rivals and the item art wait, or can only be made by the start. Never throws: nobody has asked for any of it yet. */
  prepareRace({track,light,cars,competitive,mine,second,crew,winter=this.p.winter}:NextRace, budgetMs:number) {
    const race=JSON.stringify([track.id,light,competitive,cars.map(car=>car.id),second,winter,graphics(this.p)])
    if(this.failed?.race!==race) this.failed={race,parts:new Set()}
    const {parts}=this.failed
    const ready=(what:string, slice:()=>boolean)=>{
      if(parts.has(what)) return true
      try { return slice() } catch(error) {
        parts.add(what)
        notAhead(what,error)
        return true
      }
    }
    const prizes=isRacingTrack(track) ? competitive ? 'all' : 'none' : undefined
    const plan=this.planValley(track,light,cars.length>1,prizes,winter)
    if(!ready('the valley',()=>this.valleys!.prepare(plan,budgetMs))) return false
    const held=holdGraphics()
    activateGraphics(this.p)
    try {
      if(!parts.has('materials')) void this.hang().then(went=>{ if(!went) parts.add('materials') })
      if(!(ready('rivals',()=>cars.length!==localGridSize || this.rivals.prepare(cars,mine,second,budgetMs,crew)) &&
        ready('picture of the blasts',()=>prepareItemAtlas(budgetMs)) &&
        ready('what every race shares',()=>this.draft.prepare({track,competitive},!!winter,budgetMs)))) return false
      if(activeGraphics().shader!=='high') return true
      if(!ready('surfaces',()=>placeAhead(this.canvas,budgetMs)) || !ready('what the card needs',()=>this.sent(plan,budgetMs))) return false
      // A start does not wait for these: until they are there the paint does without.
      shorten(budgetMs)
      return true
    } finally { held() }
  }
  private sending?:{valley:Valley, steps?:Steps<void>}
  private callOff() {
    this.sending?.steps?.return()
    this.sending=undefined
  }
  /** Puts what the first picture of the race takes from memory on the card, a slice at a time. */
  private sent(plan:ValleyPlan, budgetMs:number) {
    const valley=this.valleys!.waiting(plan)
    // One that a race has drawn has it all.
    if(!valley || valley.warm) return true
    if(this.sending?.valley!==valley) {
      this.callOff()
      this.sending={valley,steps:inSlices('card',this.send([valley.scene,...stockRivals.waiting]))}
    }
    const {sending}=this
    if(sending.steps && advance(sending.steps,budgetMs).done) sending.steps=undefined
    return !sending.steps
  }
  private *send(roots:readonly T.Object3D[]):Steps<void> {
    yield* uploadSteps(this.canvas,roots)
    yield* pictureSteps(this.canvas,roots)
    this.canvas.initTexture(skinStack())
  }
  /** The player pressed Start before the menu was done. Keep the loading
   * screen ticking and let input through while the remaining draft runs.
   * Unlike requestAnimationFrame, yielding a task also works in a hidden tab. */
  async loadGrid(next:NextRace, current:()=>boolean) {
    const {scheduler} = globalThis as {scheduler?:{yield():Promise<void>}}
    if(!scheduler?.yield) return
    const dropped=stockRivals.counts.dropped
    try {
      while(current() && !this.prepareRace(next,12)) {
        // A missing font or a grid larger than the store must never block a
        // start. Let startRace finish the rest directly in either case.
        if(!plateFontReady() || stockRivals.counts.dropped!==dropped) return
        await scheduler.yield()
      }
    } catch(error) { notAhead('the start',error) }
  }
  /** The land of the tour a slice at a time, behind the veil of the tour. Whatever stops the stage meanwhile drops it. */
  visitSteps(track:Track, light:SkyLight) {
    this.stop(this.mode==='tour')
    return this.visiting=this.arrival(track,light)
  }
  private *arrival(track:Track, light:SkyLight):Steps<void> {
    let there=false
    try {
      yield* this.landscapeSteps(track,light,'tour')
      yield
      this.tourTrack=track
      this.shadows!.prepare(this.scene)
      there=true
    } finally {
      // Left half way: what stands in no scene yet goes here, and stop() takes the rest.
      if(!there) for(const root of [this.sky?.root,this.road,this.world]) if(root && !root.parent) dispose(root)
    }
    // The card links beside the menu. Whoever draws first would wait for all of it.
    yield* linkSteps(this.canvas,this.view,this.scene,this.scene.children.slice())
    const linked=link(this.canvas,this.scene,this.view,this.scene)
    while(!linked()) yield
  }
  /** The gravel, the grass and the rock are on the card: for whoever opens with a picture of them. After the first time in a visit it takes no time. */
  async dressed() {
    activateGraphics(this.p)
    void this.hang()
    // The first who reads them has them unpacked.
    void groundUniforms.groundColour
    await materialsReady()
  }
  /** without: a building of the farms that the mission brings itself. Whoever names the season says that too. */
  field(track:Track, light:SkyLight, rivals?:boolean):T.Group
  field(track:Track, light:SkyLight, rivals:boolean, winter:boolean, without:string|undefined):T.Group
  field(track:Track, light:SkyLight, rivals=false, winter=this.p.winter, without?:string) {
    this.landscape(track,light,'field',rivals,winter,undefined,without)
    this.fieldView=new FieldLights()
    this.fieldSky=light
    this.fieldWinter=!!winter
    this.rainTime=0
    if(light==='rain') this.startRain()
    this.shadows!.prepare(this.scene)
    // Link the landscape while the activity builds its vehicles and tools.
    linkAhead(this.canvas,this.scene,this.view)
    this.canvas.getContext().flush()
    const root = this.pendingField = new T.Group()
    this.scene.add(root)
    this.fieldNitro = undefined
    if(activeGraphics().shader==='high') {
      this.fieldNitro = new FieldNitro(light,!!winter,particleDetail().density,this.vehicles)
      this.scene.add(this.fieldNitro.root)
    }
    street.setStartLights(this.road!,0)
    return root
  }
  private get turning() { return this.sky?.root?.userData.sky as {turnTo(shower:number,seconds?:number):void, beginWith(shower:number):void, readonly shower:number, readonly sunshine:number, readonly flash:{readonly value:T.Vector4}}|undefined }
  /** Lets the shower pass (0) or come (1) while people drive. Only the light 'rain' on High has weather that turns. */
  turnWeather(shower:number,seconds?:number) { this.turning?.turnTo(shower,seconds) }
  /** The weather a race begins with. Call it behind the loading screen. */
  beginWeather(shower:number) { this.turning?.beginWith(shower) }
  /** How hard it rains now, 0 to 1: 1 outside a turning shower. */
  get shower() { return this.turning?.shower ?? 1 }
  /** Lightning far away, for the thunder that comes after it. Nothing where the sky has none of its own. */
  get flash() { return this.rain ? this.turning?.flash?.value : undefined }
  private startRain() {
    this.rain=makeRain()
    this.scene.add(this.rain.root,rainLight(this.rain.beams))
  }
  private finishVehicle(car:Vehicle,light:SkyLight) {
    this.reflected?.apply(car.root)
    if(this.rain) applyRainFinish(car.root)
    filterSurfaces(car.root,this.filtering)
    dressForLamps(car.root,light)
    if(!bonnetHalos(light)) for(const halo of car.root.getObjectsByProperty('name','Headlight glow')) halo.visible=false
    const pool=car.root.getObjectByName('Tyre shadows and sill light')
    if(pool instanceof T.Mesh) {
      // By night the strips below the sills are lamps like any other (lamp-field.ts), and their paint on the road steps back.
      pool.material.color.multiplyScalar(lampField.map(lampField.everybody) ? {day:.32,sunset:.34,rain:.34,aurora:.1}[light] : light==='day' ? .32 : light==='sunset' ? .67 : 1)
      car.lamps.sill=(pool.userData.stands as {sill?:number}|undefined)?.sill
    }
  }
  /** The last picture once more on the canvas, for a change of scene that must not jump (src/mission-kit.ts). */
  again() { return this.still!=='none' && this.multisample.again() }
  /** Something before the lens, over the finished picture. */
  over(draw:(r:T.WebGLRenderer,view:T.PerspectiveCamera,scene:T.Scene)=>void) { draw(this.canvas,this.view,this.scene) }
  /** No grass on ground that a mission has trodden bare. */
  bare(earth:T.Mesh) { this.meadow?.bare(earth) }
  /** Fog in the low ground for a mission in the early morning, as a race has it. Behind the loading screen. */
  mist(track:Track,light:SkyLight,winter:boolean) {
    if(!this.fieldView || this.lying) return
    this.lying=valleyFog(track,light,winter,this.sky?.root?.userData.sky)
    if(this.lying) this.scene.add(this.lying.root)
  }
  prepareVehicle(car:VehicleModel) {
    if(!this.fieldView || !this.fieldSky || this.vehicles.includes(car)) return
    this.finishVehicle(car,this.fieldSky)
    this.footing(car,this.fieldSky)
    this.vehicles.push(car)
  }
  /** In summer a machine of a mission is seen from behind for minutes: the sky lights the side that looks at the lens, and what lies below it is a shadow on grass, not a black slab. */
  private footing(car:VehicleModel,light:SkyLight) {
    if(this.fieldWinter || light!=='day' && light!=='sunset') return
    this.reflected?.fill(car.root,light==='sunset' ? 2.6 : 1.5)
    const pool=car.root.getObjectByName('Tyre shadows and sill light')
    if(pool instanceof T.Mesh) pool.material.opacity=.62
  }
  // Ground that is dug up (earth-site.ts): no grass over the instances of this
  // mesh, and a stencil in the picture, which the old surface is cut out with.
  dugUp(node:T.InstancedMesh) {
    this.dug=this.valley
    this.meadow?.clear(node)
  }
  /** No bales of the farms within r of a place where a mission works. What it gives back puts them there again. */
  clearBales(x:number,z:number,r:number):()=>void {
    const back:(()=>void)[]=[]
    if(this.fieldBales)back.push(this.fieldBales.clear(x,z,r))
    // Below High every farm has a plain mesh of its own (farm-bales.ts), and the twelve with lamps in them are one at every step.
    const none=new T.Matrix4().makeScale(0,0,0), at=new T.Vector3()
    this.scene.traverse(o=>{
      const all=o as T.InstancedMesh
      if(!all.isInstancedMesh || all.name!=='Farms · bales' && all.name!=='Heyljósin · bales')return
      all.updateWorldMatrix(true,false)
      for(let i=0;i<all.count;i++) {
        const m=new T.Matrix4()
        all.getMatrixAt(i,m)
        if(at.setFromMatrixPosition(m).applyMatrix4(all.matrixWorld),Math.hypot(at.x-x,at.z-z)>=r)continue
        all.setMatrixAt(i,none)
        back.push(()=>{all.setMatrixAt(i,m);all.instanceMatrix.needsUpdate=true})
      }
      all.instanceMatrix.needsUpdate=true
    })
    return ()=>{for(const put of back)put()}
  }
  /** Things a mission has put on the meadow: no grass grows through them. */
  stand(things:readonly T.Object3D[]) {this.meadow?.stand(things)}
  /** What a mission drives over it. Bales in its way burst or roll. */
  press(...foot:Parameters<Meadow['trodden']['press']>) {this.meadow?.trodden.press(...foot)}
  tread(things:Parameters<Meadow['part']>[0],dt:number) {this.meadow?.part(things,dt);this.pressed?.part(things,dt,this.plume,this.view.position);this.fieldBales?.update(dt,things as readonly {root:T.Group}[],this.view.position)}
  // An aircraft gets the valley's reflections and filtering without joining
  // the car list; the returned function keeps its reflection field nearby.
  prepareCraft(root:T.Group) {
    if(!this.fieldView || !this.fieldSky) return
    this.reflected?.apply(root)
    if(this.rain) applyRainFinish(root)
    filterSurfaces(root,this.filtering)
    return (x:number,z:number)=>this.reflected?.updateField(x,z)
  }
  /** Grass gives way below and beside every machine of a field too, or they would stand in it up to the doors. Snow keeps their tracks. */
  private partGrass(dt:number) {
    if(!this.meadow && !this.pressed) return
    for(const {root} of this.vehicles) if(root.parent) root.updateMatrixWorld()
    this.meadow?.part(this.vehicles,dt)
    this.pressed?.part(this.vehicles,dt,this.plume,this.view.position)
    this.plume?.update(dt)
  }
  drawField(eye:T.Vector3,target:T.Vector3,fov:number,dt:number,driver?:VehicleModel,speed=0) {
    this.adaptToLoad(dt)
    if(this.pendingField) this.linkField(this.pendingField)
    const fleet=this.fieldView!
    if(driver) {
      fleet.follow(driver,this.vehicles)
      this.reflected?.updateField(fleet.world.x,fleet.world.z)
      this.reflected?.updatePack(fleet.nearby,fleet.origin)
    }
    this.rainTime+=dt
    street.updateRoad(this.road!,dt,this.p.motion)
    updateWorld(this.world!,dt)
    this.lying?.update(dt)
    this.life?.update(dt,this.vehicles,[eye])
    this.partGrass(dt)
    this.fieldBales?.update(dt,this.vehicles,eye)
    this.fieldNitro?.step(dt)
    this.fieldNitro?.draw(eye)
    this.landscapeView(eye,target,fov,dt,speed,true)
    this.still='field'
    this.stillEye??=new T.Vector3()
    this.stillTarget??=new T.Vector3()
    this.stillEye.copy(eye)
    this.stillTarget.copy(target)
    this.stillFov=fov
    this.stillSpeed=speed
    this.paintedRevision=this.resizeCount
  }
  // Two people on one field in a split view (Karmageddon K13): the same
  // scene through two lenses, in the rectangles of the profile's layout
  // (t3/split-layout). As in a split race, both halves share one drawing and
  // are finished together; only the first pass advances the shared clocks.
  // Dynamic draws two full-screen lenses cut by the shared stencil path, or
  // one pass while the pair still fits one lens (frame.w 0).
  drawFieldPair(top:FieldLens,bottom:FieldLens,dt:number,driver?:VehicleModel,frame?:FieldFrame) {
    this.adaptToLoad(dt)
    if(this.pendingField) this.linkField(this.pendingField)
    if(driver) {
      const fleet=this.fieldView!
      fleet.follow(driver,this.vehicles)
      this.reflected?.updateField(fleet.world.x,fleet.world.z)
      this.reflected?.updatePack(fleet.nearby,fleet.origin)
    }
    this.rainTime+=dt
    street.updateRoad(this.road!,dt,this.p.motion)
    updateWorld(this.world!,dt)
    this.life?.update(dt,this.vehicles,[top.eye,bottom.eye])
    this.partGrass(dt)
    this.fieldBales?.update(dt,this.vehicles,top.eye,bottom.eye)
    this.fieldNitro?.step(dt)
    const canvas=this.canvas, view=this.view, aspect=view.aspect
    const viewport=canvas.getViewport(new T.Vector4()), scissor=canvas.getScissor(new T.Vector4())
    const testing=canvas.getScissorTest(), autoClear=canvas.autoClear
    const {width:broad,height}=canvas.domElement, left=Math.round((this.inset??0)*canvas.getPixelRatio()), width=broad-left
    const choice=frame?.choice ?? 'stack', live=choice==='dynamic', cut=live && frame!.w>0
    const shots=this.fieldEyes ??= [new T.PerspectiveCamera(),new T.PerspectiveCamera()], eyes:Eye[]=[]
    let whole=false
    const stencil=this.fieldStencil ??= new SplitStencil()
    const bench=this.benchSplit
    if(bench) {
      canvas.info.autoReset=false
      canvas.info.reset()
    }
    this.lookAround(0,view)
    this.multisample.open(this.aa,live,this.scene)
    try {
      if(cut) stencil.mask(canvas,frame!.angle,left)
      for(const seat of live && !cut ? [0] as const : [0,1] as const) {
        const lens=seat ? bottom : top
        const [from,y,cols,rows]=live ? [0,0,width,height] : halves(choice,width,height,seat), x=left+from
        view.aspect=cols/Math.max(1,rows)
        setRegion(canvas,x,y,cols,rows)
        if(cut) stencil.lock(canvas,seat)
        const elapsed=seat ? 0 : dt
        view.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(lens.fov/2))*Math.max(1,1.23/view.aspect)))
        view.position.copy(lens.eye)
        view.lookAt(lens.target)
        fieldLens.frame(view,elapsed,this.p.motion)
        if(!seat) earAt(view)
        view.updateProjectionMatrix()
        this.shadows!.follow(lens.target,Math.min(112,Math.max(26,lens.eye.distanceTo(lens.target)*.7)))
        this.sky!.update(elapsed,view,this.p.motion)
        this.rain?.update(view,this.fieldView?.nearby??this.vehicles,this.rainTime,0,this.p.motion,
          this.p.quality==='performance',this.fieldView?.origin)
        this.grid?.glow?.update(view)
        this.meadow?.prepare(canvas,view,seat,rows)
        this.pressed?.prepare(canvas,view.position,view.quaternion)
        stepSea(canvas,view,this.world,seat)
        this.fieldNitro?.draw(lens.eye,seat)
        // The deck has one map for both pictures of it.
        if(!seat || !lampField.everybody) this.lightRoad(view,seat)
        canvas.render(this.scene,view)
        eyes.push({camera:shots[seat].copy(view,false),x,y,w:cols,h:rows,seat})
      }
      whole=true
    } finally {
      stencil.unlock(canvas)
      canvas.autoClear=autoClear
      this.multisample.close(whole ? eyes : [],shifted(seam(choice,width,height,cut ? frame!.angle : 0),left))
      canvas.setViewport(viewport)
      canvas.setScissor(scissor)
      canvas.setScissorTest(testing)
      view.aspect=aspect
      view.updateProjectionMatrix()
      if(bench) {
        bench.calls=canvas.info.render.calls
        bench.passes=live && !cut ? 1 : 2
        canvas.info.autoReset=true
      }
    }
    this.still='field-pair'
    this.stillPair=[top,bottom]
    this.stillFieldFrame=frame
    this.paintedRevision=this.resizeCount
  }
  /** Karmageddon's layout for a split view: dynamic needs the stencil buffer, else it draws side by side. */
  fieldLayout(choice:SplitChoice):SplitChoice {
    return choice==='dynamic' && !this.canvas.getContextAttributes()?.stencil ? 'side' : choice
  }
  fieldLights(countdown:number) { street.setStartLights(this.road!,countdown) }
  // Gameplay constructors draw their first pose immediately. Film cameras
  // can instead prepare the field before drawing. In either order, queue the
  // whole batch before Three requests uniforms for the first visible mesh.
  private linkField(root:T.Group) {
    filterSurfaces(root,this.filtering)
    this.shadows!.prepare(root)
    linkAhead(this.canvas,root,this.view,this.scene)
    this.canvas.getContext().flush()
    this.pendingField=undefined
  }
  // Link what the activity added, then draw the whole scene once through the
  // same resolve passes as a frame, clipped, with warmScene revealing hidden,
  // culled and empty nodes: every program a field can use (props, debris,
  // deliveries, implements, the resolve itself) compiles here.
  prepareField(root:T.Group) {
    fieldLens.reset()
    if(this.pendingField) this.linkField(this.pendingField)
    if(this.fieldNitro) {
      this.fieldNitro.step(0)
      this.fieldNitro.draw(this.view.position,0,true)
    }
    const box=this.canvas.getScissor(new T.Vector4())
    const testing=this.canvas.getScissorTest()
    try {
      this.canvas.setScissorTest(true)
      this.canvas.setScissor(0,0,1,1)
      const draw=()=>this.renderView()
      this.revealing=true
      // As in the race line-up: the warm-up only saves stalls, so a node
      // that cannot be drawn revealed never holds the field back.
      if(!aheadNow('warm-up',()=>warmScene(this.scene,draw),'first draw of the field')) draw()
    } finally {
      this.revealing=false
      this.canvas.setScissor(box)
      this.canvas.setScissorTest(testing)
    }
    this.programs?.release(this.scene)
    this.canvas.getContext().flush()
  }
  drawTour(eye:T.Vector3,target:T.Vector3,fov:number,dt:number) {
    street.updateRoad(this.road!,dt,this.p.motion)
    updateWorld(this.world!,dt)
    this.life?.update(dt,this.vehicles,[eye])
    this.fieldBales?.update(dt,this.vehicles,eye)
    this.landscapeView(eye,target,fov,dt)
  }
  start(race:Race,tune:Tune,reference?:LapGhost,light=this.p.light,parallel=false,winter=this.p.winter,fog?:number) {
    return this.startRace(race,tune,reference,light,parallel,undefined,winter,fog)
  }
  startSplit(first:Race,second:Race,tune:Tune,secondTune:Tune,secondPlate:string,light:SkyLight,parallel=false,winter=this.p.winter) {
    return this.startRace(first,tune,undefined,light,parallel,{second,secondTune,secondPlate},winter)
  }
  private startRace(race:Race,tune:Tune,reference:LapGhost|undefined,light:SkyLight,parallel:boolean,
                    pair?:{second:Race,secondTune:Tune,secondPlate:string},winter=this.p.winter,fog?:number) {
    const {track} = race, prizes = isRacingTrack(track) ? race.items.competitive ? 'all' : 'none' : undefined
    this.landscape(track,light,'race',race.racers.length>1,winter,prizes)
    if(fog && this.scene.fog instanceof T.FogExp2) {
      this.scene.fog.density=2/fog
      dimForFog(this.scene,true);this.sky?.bank()
      this.lightSmoke(light)
    }
    if(pair) {
      this.split=new SplitViews(pair.second,this.p.split ?? 'side')
      this.split.camera.near=this.view.near
      this.split.stencil=!!this.canvas.getContext().getContextAttributes?.()?.stencil
      this.split.fixed=isDescent(race.track)
    }
    this.reference=reference
    if(light==='rain') {
      this.startRain()
    } else if(isDescent(race.track) || winter) {
      const winterGusts=winter && graphics(this.p).particles==='high'
      this.spindrift=makeSpindrift(race.track,light,winterGusts,activeGraphics().shader!=='high')
      this.scene.add(this.spindrift.root)
    }
    this.drift = windOverGround(race.track,light,winter)
    if(this.drift) this.scene.add(this.drift.root)
    this.lying = fog ? undefined : valleyFog(race.track,light,winter,this.sky?.root?.userData.sky)
    if(this.lying) this.scene.add(this.lying.root)
    this.spray = makeSpray(race.track,light,this.p.motion,this.road!.pavement.stationHeights,winter)
    // What stands beside the road and gives way (gives-way.ts), whole again.
    this.spray.gives?.take(this.road!)
    this.vapour = gridVapour(light)
    this.scene.add(this.spray.root,this.vapour.root)
    // High shows speed with the world itself: dust, stones and grass that a car
    // tears along, rain and snow that come towards the lens. The other tiers draw
    // lines in the air.
    this.streaks = activeGraphics().shader!=='high' ? new SpeedStreaks()
      : this.rain ? new WetAir(this.rain) : winter ? new SnowAir(light) : undefined
    if(this.streaks) this.scene.add(this.streaks.mesh)
    if(isRacingTrack(race.track)) {
      if (race.items.competitive) {
        this.flight = new FlightPrizeArt(race.track,light)
        this.scene.add(this.flight.root)
        if(this.split) {
          this.split.flight=new FlightPrizeArt(race.track,light)
          this.scene.add(this.split.flight.root)
        }
        if(race.starLift)this.starLift=new StarLiftArt(this.scene,race.track)
        if(race.driftKite)this.driftKite=new DriftKiteArt(this.scene,race.track)
        if(race.formation) {
          this.feathers=runwayFeathers(race.track,light)
          this.scene.add(this.feathers.mesh)
        }
      }
    }
    if(race.track.id==='training') {
      this.trainingArt=new TrainingArt(race.track,light)
      this.scene.add(this.trainingArt.root)
    }
    if(race.items?.enabled) {
      this.powers=new TrackPowers(race.track,light,winter)
      this.scene.add(this.powers.root)
    }
    if(isRacingTrack(race.track)) {
      this.show=new ShowArt(race.track,light,winter)
      this.scene.add(this.show.root)
      const strings=festoon(race.track,light)
      if(strings){
        this.scene.add(strings.mesh)
        lampField.hang(strings.glows)
      }
    }
    if(!isDescent(race.track)) {
      this.quick=new QuickReturn(2)
    }
    // Link what the race adds to the valley while the CPU builds the cars.
    this.shadows!.prepare(this.guests())
    linkAhead(this.canvas,this.linkGuests(),this.view,this.scene,'programs of the race')
    this.canvas.getContext().flush()
    if(pair || race.racers.length===localGridSize) this.grid=new GridDetail(race,pair?.secondPlate)
    for(const [i,driver] of race.racers.entries()) {
      // Both players keep the full garage model even when sharing a car ID.
      const car = i===1 && pair
        ? withPlate(driver.car.id,this.grid!.plates[i],()=>makeVehicle(driver.car,pair.secondTune),'classic')
        : i && this.grid ? this.grid.rival(driver.car,i)
        : makeVehicle(driver.car, driver===race.player?tune:makeTune(driver.car))
      if(driver===race.player || (pair && i===1))dressSagaCar(driver.car,car)
      const cabin = cabinFor.get(car.lamps.frame)
      if(cabin) cabin.driver = i===0 ? race.driverId : i===1 && pair ? pair.second.driverId : undefined
      this.finishVehicle(car,light)
      const dust = fitRoadDust(car,race.track,!!this.rain,winter,light,{boot:coachOf(driver.car.id)?.measure.plates?.[1],own:driver===race.player || (!!pair && i===1)})
      this.shadows!.prepare(car.root)
      if((driver===race.player || (pair && i===1)) && race.racers.length>1) {
        linkAhead(this.canvas,car.root,this.view,this.scene)
        this.canvas.getContext().flush()
      }
      const pool=car.root.getObjectByName('Tyre shadows and sill light')
      this.vehicles.push(Object.assign(car,{dust,pool}))
      this.scene.add(car.root)
    }
    if(this.grid?.glow) this.scene.add(this.grid.glow.under(light))
    if(fog) {
      const rider=race.racers.findIndex(({car})=>car.id==='motorbike')
      this.lying=ridgeFog(this.vehicles[0],this.vehicles[rider],this.sky?.root?.userData.sky?.material.uniforms.horizon,lampPower[light])
      if(this.lying) this.scene.add(this.lying.root)
      this.unhush=hushLamps(this.vehicles.filter((_,i)=>i && i!==rider))
    }
    if(isRacingTrack(race.track) && trickPlaces(race.track).length) {
      this.trickSigns=new TrickSigns(race.track,light,winter,this.vehicles.slice(0,pair ? 2 : 1).map(({root},i)=>({root,tall:hasTallCab(race.racers[i].car)})))
      this.reflected?.apply(this.trickSigns.root)
      this.scene.add(this.trickSigns.root)
    }
    if(race.minds) this.scene.add((this.signs=new RivalSigns()).root)
    this.powers?.bindCars(this.vehicles.map(({root,lamps},i)=>({root,id:race.racers[i].car.id,paint:lamps.paint,body:lamps.frame,halfWidth:race.racers[i].halfWidth,halfLength:race.racers[i].halfLength})))
    if(!pair && (race.turn || isDescent(race.track))) {
      this.ghost=makeGhostCar(race.player.car,tune,race.track,this.vehicles[0])
      this.scene.add(this.ghost.root)
    }
    // Last, so that nothing copies a car whose parts no longer cast alone.
    if(this.canvas.shadowMap?.enabled) this.frameList?.cast(new CarCasters(this.vehicles.map(car=>car.root)))
    this.cabinNight=light==='aurora' ? 1 : light==='sunset' ? .35 : 0
    this.cabinCold=!!winter
    parkMachines({renderer:this.canvas,scene:this.scene,roots:this.vehicles.map(car=>car.root),cars:race.racers.map(({car})=>car.id),
      light,winter,
      // From the seat a car stands without its roof and glass: take its picture from outside.
      near:()=>{this.grid?.follow(this.vehicles,undefined,true); for(const room of this.cockpits) room?.show(false)},
      dash:seat=>{const room=this.cameraChoice===3 ? this.cockpits[seat] : undefined; return !room ? '' : room.charted ? 'map' : 'dials'}})
    this.cockpits=[0,1].map(seat=>!seat || pair ? Cockpit.for(race.racers[seat].car,this.vehicles[seat],!pair,seat ? pair!.second.driverId : race.driverId) : undefined)
    for(const cabin of this.cockpits) if(cabin) {
      cabin.prepare(this.canvas,deckFor(race.track.id))
      this.shadows!.prepare(cabin.root)
    }
    return this.lineUp(race,true,parallel)
  }
  restart(race:Race) {
    // The course, lighting, cars and tuning cannot change through Retry.
    // Rewind the effects without discarding the compiled scene.
    for (const car of this.vehicles) car.resetMotion?.()
    this.vapour?.reset()
    this.spindrift?.reset()
    this.drift?.reset()
    this.lying?.reset()
    this.stunts?.reset()
    this.trickSigns?.reset()
    this.heathArt?.reset()
    this.story?.reset()
    this.fieldBales?.reset()
    this.signs?.reset()
    this.flight?.reset()
    this.split?.flight?.reset()
    this.spray!.reset()
    this.meadow?.reset()
    this.pressed?.reset()
    this.plume?.reset()
    this.show?.reset()
    this.streaks?.reset()
    this.life?.reset()
    this.quick?.reset()
    // Start the setting sun and its water glints from the same elevation.
    this.sky!.rewindSun()
    rewindSun(this.world!)
    this.resize()
    this.lineUp(race)
  }
  private boxes?:Pick<Race['player'],'distance'|'lateral'>[]
  private lineUp(race:Race,first:unknown=false,parallel=false) {
    // The render clock interpolates the moving chassis. Keep the live
    // inventory separate so the last frame of a replay can't restore it.
    this.liveRace=race
    // Its boxes are where the cars stood, also when another light is lit in the middle of a race.
    if(race.countdown>0) this.boxes=race.racers.map(({distance,lateral})=>({distance,lateral}))
    this.road!.pavement.markGrid(this.boxes ?? race.racers)
    this.replaySide=0
    this.chase.reset()
    this.split?.chase.reset()
    for(const a of this.attitudes ?? []) a.reset()
    for(const rig of this.rigs ?? []) rig.reset()
    this.split?.reset()
    for(const cabin of this.cockpits ?? []) cabin?.reset()
    // Film and geometry tools need a synchronous first frame. The game links
    // in parallel and then warms slice by slice, which lets the page live
    // during both: only the scene build before them still blocks it.
    if(first && parallel && this.canvas.extensions.has('KHR_parallel_shader_compile'))
      return this.linkGrid(race)
    if(first) linkAhead(this.canvas,this.linkGuests(),this.view,this.scene,'programs of the race')
    this.primeGrid(race,!!first)
  }
  private async linkGrid(race:Race) {
    const retired=this.linking=new Set<T.Material>()
    // The programs of the valley are ahead of these in the queue.
    const world=()=>aheadLater('grid programs',()=>this.canvas.compileAsync(this.linkGuests(),this.view,this.scene),'programs of the race')
    await aheadLater('grid programs',async()=>{
      if(!this.valley || activeGraphics().shader!=='high') await world()
      else {
        // Shadows, the maps of the grass and the passes of the picture draw with programs
        // of their own. The first draw waited for one after the other.
        const answer=linkRace(this.canvas,this.guests(),this.view,this.scene,world)
        this.meadow?.link(this.canvas)
        aheadNow('programs',()=>this.multisample.link(this.aa,this.useSplitStencil || !!this.dug && this.dug===this.valley),'passes of the picture')
        this.canvas.getContext().flush()
        const ready=linked(this.canvas)
        await answer
        while(this.linking===retired && !ready()) await new Promise(go=>setTimeout(go,8))
      }
    },'programs of the picture')
    if(this.linking===retired) {
      this.raceGrass(race)
      // If the slices stop, all of it is drawn in one below.
      await aheadLater('warm-up',()=>{
        const gate=new DrawGate(this.canvas.getContext() as WebGL2RenderingContext)
        return drawInSlices(gate,()=>this.drawClipped(race,true,gate),()=>this.linking===retired)
      },'first draw of the race in slices')
    }
    if(this.linking!==retired) {
      for(const material of retired) material.dispose()
      return
    }
    this.linking=undefined
    this.primeGrid(race,true)
  }
  private raceGrass(race:Race) {
    if(this.meadow && isRacingTrack(race.track)) this.meadow.race(this.vehicles)
  }
  // GL drivers may wait until the first draw before compiling a Metal
  // pipeline. Every car, item, effect, weather layer and set-piece is in
  // the scene by now. Draw all of it once behind the loading screen, so
  // nothing new links or compiles after the countdown starts. A retry
  // keeps the same scene, already drawn, so it primes one plain frame.
  private drawClipped(race:Race,first:boolean,gate?:DrawGate) {
    const box=this.canvas.getScissor(new T.Vector4())
    const testing=this.canvas.getScissorTest()
    try {
      this.canvas.setScissorTest(true)
      this.canvas.setScissor(0,0,1,1)
      this.multisample.glance=gate ? ()=>gate.whole() : ()=>true
      const draw=()=>this.drawRace(race,0,undefined,true)
      const all=()=>warmScene(this.scene,()=>{
          draw()
          // One side warms what the paint mirrors, for both seats.
          if(Surroundings.live && this.vehicles.some(car=>car.root.userData.lacquer)) {
            const around=(this.surroundings ??= [])[0] ??= new Surroundings(this.canvas)
            around.prime(this.scene,this.view.position)
          }
        },gate)
      if(!first) draw()
      // Whoever draws in slices sees to his own failures.
      else if(gate) all()
      // The warm-up only saves stalls. A node that cannot be drawn
      // revealed must never hold the race back: prime as a retry does.
      else if(!aheadNow('warm-up',all,'first draw of the race')) draw()
    } finally {
      this.multisample.glance=undefined
      this.canvas.setScissor(box)
      this.canvas.setScissorTest(testing)
    }
  }
  private primeGrid(race:Race,first:boolean) {
    if(first) this.raceGrass(race)
    this.drawClipped(race,first)
    if(this.split) {
      // Every split race draws one forced two-pass frame through the stencil
      // here, whatever its layout, so the mask's program links behind the
      // loading screen and a layout changed mid-race compiles nothing.
      // Retry keeps the linked fan and can go straight to the chosen layout.
      if(first && this.split.stencil) this.drawSplit(race,this.split.second,0,true)
      this.split.reset()
      this.drawSplit(race,this.split.second,0)
    }
    else this.drawRace(race,0)
    if(first) {
      this.programs?.release(this.scene)
      this.valleys?.drop()
      if(this.valley) this.valley.warm=true
    }
  }
  drawPhoto(eye:T.Vector3,target:T.Vector3,fov:number) {
    this.view.clearViewOffset()
    this.streaks?.hide()
    for(const room of this.cockpits ?? []) room?.show(false)
    this.vehicles[0].root.visible = true
    // Keep a rival from filling the frame when the lens passes through
    // the starting pack. The other drivers stay in their real positions.
    const sight = new T.Line3(eye,target)
    const obscured:T.Group[] = []
    for(const {root} of this.vehicles.slice(1)) {
      if(!root.visible) continue
      const center=root.position.clone()
      center.y+=.92
      if(sight.closestPointToPoint(center,true,new T.Vector3()).distanceTo(center)<2.85) {
        root.visible=false
        obscured.push(root)
      }
    }
    const nearby=this.grid?.follow(this.vehicles,eye) ?? this.vehicles
    this.roadLights?.update(nearby)
    this.reflected?.updatePack(nearby)
    this.landscapeView(eye,target,fov,0)
    for(const root of obscured) root.visible=true
  }
  private landscapeView(eye:T.Vector3,target:T.Vector3,fov:number,dt:number,speed=0,field=false) {
    this.view.fov = T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(fov/2))*Math.max(1,1.23/this.view.aspect)))
    this.view.position.copy(eye)
    this.view.lookAt(target)
    // The field lens moves the aimed view last (src/story-impacts.ts).
    if(field) fieldLens.frame(this.view,dt,this.p.motion)
    earAt(this.view)
    this.view.updateProjectionMatrix()
    const close=takeShade()
    this.shadows!.follow(target,close ?? Math.min(112,Math.max(26,eye.distanceTo(target)*.7)),close && .002+close*.0006)
    this.sky!.update(dt,this.view,this.p.motion)
    if(dt>0) this.reflected?.follow()
    // A stationary lens sees the drops at the paused instant, without the
    // forward streak from the moving chase camera.
    this.rain?.update(this.view,this.fieldView?.nearby??this.grid?.nearby??this.vehicles,this.rainTime,speed,
      this.p.motion,this.p.quality==='performance',this.fieldView?.origin,this.shower)
    this.renderView()
  }
  /** Onto the disk: through the desktop game into the pictures of whoever plays, or as a download. True when it is there. */
  async savePhoto(name:string,picture=this.canvas.domElement) {
    const blob=await new Promise<Blob|null>(done=>picture.toBlob(done,'image/jpeg',.95))
    if(!blob) return false
    if(window.sandur?.picture) return window.sandur.picture(name,new Uint8Array(await blob.arrayBuffer())).catch(()=>false)
    const link = document.createElement('a')
    link.download = name
    link.href = URL.createObjectURL(blob)
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    return true
  }
  // The split check's probe (scripts/check-split-layouts.mjs), in bench mode only.
  private benchSplit?:{calls:number,passes:number}
  /** The split view this frame drew, for the HUD's divider and anchors. */
  get splitFrame() { return this.split?.frameState }
  get moving() { return this.p.motion }
  /** The chosen camera: two players have one of their own. */
  private get cameraChoice() { return this.split ? this.p.pairCamera : this.p.camera }
  /** A split layout chosen from the pause menu. The paused still repaints in it. */
  setSplitLayout(choice:SplitChoice) {
    // The arena of two cuts its own frame: what stands still there is only drawn anew.
    if(this.still==='field-pair') this.paintedRevision=-1
    if(!this.split || this.split.choice===choice) return
    this.split.setChoice(choice)
    this.paintedRevision=-1
  }
  drawSplit(first:SceneState,second:SceneState,dt:number,warm=false) {
    const split=this.split!
    // A merged frame is cheap; let the scale settle for the split ones.
    if(!warm && !split.merged) this.adaptToLoad(dt)
    // A finisher keeps their own arrival clock. The shared grid still
    // ages out completed opponents while the other driver finishes.
    split.time=Math.max(first.time,second.time)
    split.left=warm || !this.inset ? 0 : Math.round(this.inset*this.canvas.getPixelRatio())
    // Together and apart draws as side by side where a lens cannot be
    // shared: no stencil buffer, a descent's own camera, the bumper view or a seat.
    split.live=warm || (split.choice==='dynamic' && split.stencil && !split.fixed && !(this.cameraChoice>=2))
    if(split.live) this.planSplit(first,second,dt,warm)
    // Dynamic drawn as side by side tells the HUD so: a still, upright seam.
    else if(split.choice==='dynamic') split.frameState={choice:'dynamic',state:'split',w:1,angle:0,anchors:[{x:25,y:50},{x:75,y:50}]}
    const merged=!warm && split.merged
    // Bench mode counts every draw call of the frame (three resets per render by default).
    const bench=this.benchSplit
    if(bench) {
      this.canvas.info.autoReset=false
      this.canvas.info.reset()
    }
    split.begin(this.canvas)
    // Both pictures go into one drawing, which is resolved and finished once.
    const motion=this.lensMotion ??= new CameraMotion(), eyes=this.eyes ??= []
    eyes.length=0
    let whole=false
    if(!warm) {
      if(!merged) this.lookAround(0,this.view)
      this.lookAround(1,split.camera)
    }
    this.multisample.open(this.aa,warm || this.useSplitStencil,this.scene)
    try {
      if(merged) {
        // One picture: seat one's pass runs all of its set-up without a
        // render, and seat two's pass draws both cars through the shared lens.
        split.frame(this.canvas,this.view,0)
        this.drawDriver(first,dt,0,undefined,false,'quiet')
        split.frame(this.canvas,split.camera,1)
        this.drawDriver(second,dt,1,undefined,false,'pair')
      } else {
        if(split.live) split.mask(this.canvas)
        split.frame(this.canvas,this.view,0)
        this.drawDriver(first,dt,0)
        split.frame(this.canvas,split.camera,1)
        this.drawDriver(second,dt,1)
      }
      // Behind the loading screen the blur runs too, over a picture at rest.
      if(warm) eyes.forEach((eye,i)=>{ eye.moving=motion.still(i as 0|1,eye.camera,this.vehicles) })
      whole=true
    } finally {
      split.unlock(this.canvas)
      this.multisample.close(whole ? eyes : [],split.seam(this.canvas))
      split.release()
      split.end(this.canvas)
      if(bench) {
        bench.calls=this.canvas.info.render.calls
        bench.passes=merged ? 1 : 2
        this.canvas.info.autoReset=true
      }
    }
    if(warm) return
    this.still='split'
    this.stillFirst=first
    this.stillSecond=second
    this.paintedRevision=this.resizeCount
  }
  // The planner's inputs and the shared camera, once a frame before either pass.
  private planSplit(first:SceneState,second:SceneState,dt:number,warm:boolean) {
    const split=this.split!, track=first.track, stunts=this.stunts ? track : undefined
    const sample=({player}:SceneState)=>({distance:player.distance,lateral:player.lateral,speed:player.speed,
      finished:player.finished!==null,
      side:rideAt(stunts,player.distance,split.ride).side || rideAt(stunts,player.distance+splitTune.lookahead*player.speed,split.ride).side})
    split.plan(sample(first),sample(second),track.length,dt,this.canvas,warm)
    const {width,height}=this.canvas.domElement, aspect=(width-split.left)/Math.max(1,height)
    const fov=59+Math.max(0,1.27-aspect)*19
    const lanes=this.splitLanes ??= [makeTrackFrame(),makeTrackFrame()]
    const spots=this.splitHere ??= [new T.Vector3(),new T.Vector3()]
    let field=false
    const seats=[first,second].map(({player},i)=>{
      const frame=track.at(player.distance,lanes[i])
      const rig=chaseRig(player.car,this.cameraChoice===1)
      const position=spots[i].copy(frame.position).addScaledVector(frame.right,player.lateral)
      if(track.openSides && !rideAt(stunts,player.distance,split.ride).spec &&
        followOpenGround(track,player,position,frame.forward)) field=true
      return {position,
        distance:player.distance,forward:frame.forward,right:frame.right,follow:rig.follow,height:rig.height,lift:split.lifts[i]}
    })
    split.rig.update(seats[0],seats[1],track.length,2*Math.atan(Math.tan(fov*Math.PI/360)*aspect),dt)
    split.shared.eye.set(split.rig.eye.x,split.rig.eye.y,split.rig.eye.z)
    split.shared.target.set(split.rig.target.x,split.rig.target.y,split.rig.target.z)
    if(field && split.w<1) {
      // The shared rig already follows the rear car's grade. Add half the
      // rise across the slope so the framing stays centred between cars.
      const rear=seats[split.rig.rear], front=seats[1-split.rig.rear]
      const delta=up.subVectors(front.position,rear.position)
      const rise=T.MathUtils.clamp((delta.y-delta.dot(rear.forward)*rear.forward.y)*.5,-2,2)
      split.shared.eye.y+=rise
      split.shared.target.y+=rise
      clearOpenEye(track,split.shared.eye)
    }
    split.shared.fov=fov
    split.rearDistance=(split.rig.rear ? second : first).player.distance
  }
  drawRace(race:SceneState,dt:number,replay?:number,prime=false) {
    const note=this.drawDriver(race,dt,0,replay,prime)
    if(replay===undefined && !prime) {
      this.still='race'
      this.stillFirst=race
      this.paintedRevision=this.resizeCount
    }
    return note
  }
  /** One whole picture through the director's lens, also while two people share the screen. */
  drawShow(race:SceneState,dt:number) {
    const {split,showStencil}=this, {aspect}=this.view
    // The countdown film borrows the whole screen. Only hide the two lenses,
    // keeping their drawing right through the cut back to the drivers.
    this.showStencil=this.useSplitStencil && activeGraphics().shader==='high'
    this.split=undefined
    try {
      this.view.aspect=window.innerWidth/Math.max(1,window.innerHeight)
      this.drawDriver(race,dt,0)
    } finally {
      this.split=split
      this.showStencil=showStencil
      this.view.aspect=aspect
      this.view.updateProjectionMatrix()
    }
  }
  /** The picture that has just been drawn, on a canvas that keeps it. Later in the frame it is gone. */
  keep(picture=document.createElement('canvas')) {
    const source=this.canvas.domElement
    if(picture.width!==source.width || picture.height!==source.height) {
      picture.width=source.width
      picture.height=source.height
    }
    picture.getContext('2d')!.drawImage(source,0,0)
    return picture
  }
  /** This moment once more on a canvas of its own, that many pixels wide if the machine can. */
  develop(race:SceneState,wide:number) {
    const gl=this.canvas.getContext(), most=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,this.canvas.capabilities.maxTextureSize)
    const long=Math.max(window.innerWidth,window.innerHeight), ratio=Math.max(this.ratio,Math.min(wide,most)/long)
    try {
      if(ratio!==this.ratio) this.canvas.setPixelRatio(ratio)
      this.drawShow(race,0)
      return this.keep()
    } finally {
      if(ratio!==this.ratio) this.canvas.setPixelRatio(this.ratio)
      this.drawShow(race,0)
    }
  }
  // mode: 'own' draws this seat's picture; in a merged dynamic frame 'quiet'
  // runs seat one's set-up without a render and 'pair' draws the one picture.
  // Machines and lenses out in the heath beside the road.
  private heathStands?:HeathStand[]
  private heathLenses?:HeathLens[]
  private hitLenses?:HitLens[]
  private drawDriver(race:SceneState,dt:number,seat:0|1,replay?:number,prime=false,mode:'own'|'quiet'|'pair'='own') {
    const {player,track} = race
    const split=this.split
    if(!split && replay===undefined) this.adaptToLoad(dt)
    const pair=mode==='pair'
    const director=seat || split || prime || replay!==undefined ? undefined : this.director
    // A merged picture is framed round the rear car: sample the scenery there.
    const sceneDistance=director ? director.station : pair ? split!.rearDistance : player.distance
    // 1 split, 0 merged; the blend towards the shared camera runs below 1.
    const blend=split?.live ? split.w : 1
    // Whoever is home before the other one sees his own film in his own half.
    const home=!!split && !prime && replay===undefined && mode==='own' && blend===1 && player.finished!==null && this.p.motion
    const cam = seat ? split!.camera : this.view
    // The second lens resamples position-dependent scenery at the same
    // instant. Only the first pass advances shared animation clocks.
    const elapsed=seat ? 0 : dt
    const time=split?.time ?? race.time
    const tractor = hasTallCab(player.car)
    this.reflected?.update(sceneDistance)
    if(!seat) lampField.clear()
    const driver = track.at(player.distance,this.driving)
    // The piece under the driver directs the lens; a ring takes the side view.
    const ride = rideAt(this.stunts && !roundTheStunt(track,player) ? track : undefined,player.distance,this.ride ??= makeRide())
    const loop = ride.side
    // The horizon stays level: a ring is seen from its side, and the driver
    // takes the seat again below it. A car without a cabin of its own keeps the
    // low view instead.
    const cabin = !home && replay===undefined && !director && this.cameraChoice===3 && mode==='own' && !loop && !(split?.live && blend<1) ? this.cockpits?.[seat] : undefined
    // The other driver of a split screen stays in his seat while this one's picture is drawn.
    this.cockpits?.forEach((room,i)=>room?.show(!!cabin && i===seat,i!==seat))
    const bumper = !home && replay===undefined && !director && !cabin && this.cameraChoice>=2 && !ride.chase
    const inside = bumper || !!cabin
    let lift=seat ? split!.lift : 0, pitch=seat ? split!.pitch : 0
    const live=seat ? split!.second : replay===undefined ? this.liveRace : undefined
    // World transforms always use the authoritative P1 order. The local
    // P2 frame swaps the first two racers for camera and item presentation.
    if(!seat)for(let i=0;i<this.vehicles.length;i++) {
      const car = this.vehicles[i]
      const r = race.racers[i]
      car.root.visible = i===0 ? !bumper : (split && i===1) || r.finished===null || time-r.finished<=3 || !!director?.everyone
      // Photo mode can reveal the player immediately from bumper view.
      // Keep the hidden chassis in step with its tyres and reflected lights.
      if(i && !car.root.visible) continue
      // Both drivers of a shared grid have a log of their own.
      car.dust?.follow(r,split && i===1 ? 0 : i,time-race.countdown)
      const frame = i ? track.at(r.distance,this.rival) : track.at(r.distance,this.cameraLane)
      const elevated = !!this.stunts && !roundTheStunt(track,r) && stuntFrame(track,r.distance,r.lateral,r.speed,frame,this.jump)
      // Metres in the air: over a stunt, or over a bump of the heath.
      const hop = elevated ? this.jump.lift : r.air ?? 0
      if (!i) {
        lift=hop
        if(elevated) pitch=this.jump.pitch
      }
      if(split && !i) split.lifts[0]=hop
      if(split && i===1) {
        split.lift=split.lifts[1]=hop
        split.pitch=elevated ? this.jump.pitch : 0
      }
      car.root.position.copy(frame.position).addScaledVector(frame.right,r.lateral)
      up.crossVectors(frame.right,frame.forward).normalize()
      car.root.position.addScaledVector(up,.013)
      forward.copy(frame.forward).negate()
      car.root.quaternion.setFromRotationMatrix(rotation.makeBasis(frame.right,up,forward))
      const stand=(this.attitudes ??= [])[i] ??= new Attitude(), springy=this.p.motion && replay===undefined
      if(springy) {
        // Never swing a tail into a rail or a neighbour.
        let room=Math.max((r.limit ?? 9)-Math.abs(r.lateral)+.4,3.5*(r.heath ?? 0))
        for(const o of race.racers) if(o!==r && Math.abs(o.distance-r.distance)<5.5) room=Math.min(room,Math.abs(o.lateral-r.lateral)-2)
        stand.update(dt,r,track,frame,room,hop,elevated ? this.jump.airborne : hop>.04,car.axles?.rearTyre?.x ?? .77,-(car.axles?.front ?? -1.3),car.axles?.rear ?? 1.33)
      } else stand.reset()
      r.attitude=stand.yaw
      car.root.rotateY(-r.yaw-stand.yaw)
      // Keep reactions on the hillside. A stunt still owns its entire pose.
      const field=track.openSides && !elevated && (!i || (i===1 && split))
      const out=!elevated && ((this.heathStands ??= [])[i] ??= new HeathStand()).pose(dt,car,track,frame,r,springy ? stand.load : undefined,inside && i===seat || !this.p.motion)
      let twist=field && !out ? fitOpenContact(car,track,frame,r) : 0
      const reacting=applyReaction(car.root,r.reaction,r.react,r,track,i,this.p.motion,elevated)
      if(!field && !out && !reacting && !elevated) twist=fitRoadContact(car.root,track,frame,r)
      if (car.pool) car.pool.visible=elevated ? !this.jump.airborne : hop<.5
      pressCar(car.root,r.reaction,r.react,this.p.motion,1-(this.stunts && this.p.motion && !springy?.046*this.jump.compression:0),r.small)
      if(springy) for(let k=0;k<4;k++) stand.load.wheels[k]+=k===1 || k===2 ? -twist : twist
      if(live && this.p.motion) {
        const hop=i===0 ? live.hop : i===1 && split ? split.second.hop : i===live.proDrifterSlot ? live.proDrift?.hop
          : i===2 ? live.cupDrift?.hop : 0
        if(hop)car.root.position.y+=hop*.16
      }
      // Put back on the road: the picture takes the car there.
      const quick=i<2 && live && !prime && !director && this.p.motion ? this.quick : undefined
      if(quick) {
        const count=(i ? split?.second : live)?.rescued ?? 0
        if(count>this.quickSeen[i]) quick.start(i)
        this.quickSeen[i]=count
        const high=quick.carry(i,car.root,dt)
        if(high && !i) lift+=high
        else if(high && split) { split.lift+=high; split.lifts[1]=split.lift }
        if(high>.5 && car.pool) car.pool.visible=false
      }
      const gridRpm = race.countdown > 0 && this.p.motion
        ? director?.rpm?.(i) ?? (i===0 ? race.rpm : i===1 && split ? split.second.rpm : packRpm(race.countdown,race.time,i))
        : undefined
      car.update(dt,r.speed,r.steer,r.brake,prime||r.boost||this.p.motion&&spits(live?.rough?.seats[i]?.leap ?? 0,race.time),this.p.motion,twist,gridRpm,springy ? stand.load : undefined)
    }
    director?.pose?.(this.vehicles,dt)
    this.ghost?.update(replay===undefined?this.reference:undefined,race.time,dt,player.distance,player.lateral)
    if(!seat) {
      for(const {root} of this.vehicles) root.updateMatrixWorld()
      this.signs?.update(dt,this.director ? undefined : live,this.vehicles,this.p.motion)
      this.meadow?.part(this.vehicles,dt)
      this.fieldBales?.update(dt,this.vehicles,this.view.position,split?.camera.position)
      this.life?.update(dt,this.vehicles,split ? [this.view.position,split.camera.position,split.shared.eye] : [this.view.position],live?.rough?.balls)
    }
    if(!seat) {
      const memory:RoadMemory|undefined = this.road?.pavement?.material?.userData?.memory
      if(prime) memory?.reset()
      memory?.mark(this.canvas,race.racers,dt)
      if(prime) this.heathArt?.tracks.reset()
      this.heathArt?.tracks.mark(race.racers,this.vehicles)
    }
    if(split) {
      const finished=race.racers[1].finished
      this.vehicles[seat].root.visible=!bumper
      this.vehicles[1-seat].root.visible=finished===null || time-finished<=3
    }
    const nearby=this.grid?.follow(this.vehicles,pair ? split!.shared.eye : undefined,prime,seat) ?? this.vehicles
    this.roadLights?.update(nearby)
    this.reflected?.updatePack(nearby)
    street.setStartLights(this.road!,race.countdown)
    street.updateRoad(this.road!,elapsed,this.p.motion,sceneDistance)
    if(this.feathers) {
      this.feathers.mesh.visible=!!live?.formation
      this.feathers.update(sceneDistance,this.p.motion ? live?.formation : undefined)
    }
    updateWorld(this.world!,elapsed,this.p.motion,sceneDistance,live)
    if(prime) this.grid?.lineUp(this.vehicles)
    if(!seat) {
      const launch=this.grid?.vapour(race)
      this.vapour!.update(dt,launch??race,this.grid?.outlets??this.vehicles,this.p.motion)
      const emitters=split ? split.emitters(nearby,this.vehicles[1]) : nearby
      // A film cut to another place leaves the dust where it was.
      if(director?.moved) this.spray!.reset()
      // The interpolated view carries no surface; the live races name it.
      this.spray!.update(dt,race,this.p.motion,this.vehicles,emitters,live?.impactKind,
        live ? split?.second.impactKind : undefined,split?.second.drifting)
    }
    if(split) this.spray!.follow(player,driver,nearby)
    // Racers this lens hides carry nothing drawn either (the P2 pass swaps
    // the first two racers against the vehicles).
    let hidden=0
    for(let i=0;i<race.racers.length&&i<31;i++) if(!this.vehicles[seat&&i<2?1-i:i]?.root.visible) hidden|=1<<i
    if(!seat) this.heathArt?.update(live?.rough,race.time,elapsed,race,this.vehicles,split ? 2 : 1)
    if(!seat) this.story?.update(elapsed,race,this.vehicles,split ? 2 : 1)
    this.stunts?.update(elapsed,race,this.p.motion,inside,this.ghost?.distance,this.ghost?.lateral,hidden)
    if(!seat) this.trickSigns?.update(elapsed,race,split?.second,this.p.motion)
    this.spindrift?.update(sceneDistance,elapsed,this.p.motion,player.speed)
    this.drift?.update(elapsed)
    this.lying?.update(elapsed)
    if(live) this.trainingArt?.update(live,this.p.motion)
    if(this.powers) {
      if(live && !director?.bare){
        this.powers.update(live,race,this.p.motion,prime,inside)
        if(!seat && this.valley && this.beams[0].parent)raceGlows(live,this.vehicles)
      }
      else this.powers.root.visible=false
    }
    const {forward:f,right,position} = driver
    const here = this.here.copy(position).addScaledVector(right,player.lateral)
    // Half way to a car that is still on its way back.
    if(this.quick && !director && !prime && replay===undefined) here.addScaledVector(this.quick.astray(seat,this.strayed),.55)
    // Follow the car's height through the vault, without pitching the chase
    // lens into the sky. On the ring the horizon stays fixed to the valley.
    if (loop) here.copy(this.vehicles[seat].root.position)
    else if(ride.spec) here.y+=lift
    const heath=(this.heathLenses ??= [new HeathLens(),new HeathLens()])[seat]
    const field=track.openSides && !ride.spec && (heath.follow(dt,track,player,here,f) || followOpenGround(track,player,here,f))
    if(!loop && !ride.spec) here.y+=lift
    const look = track.at(player.distance+14,this.ahead)
    // The ghost overlaps the player at the start, so the normal proximity
    // fade hides it. Warm its buffers in the scissored frame before the retry.
    if(prime && this.ghost && this.reference) {
      this.ghost.root.position.copy(look.position)
      this.ghost.root.quaternion.copy(this.vehicles[0].root.quaternion)
      this.ghost.root.visible=true
    }
    aimHeadlights(this.beams,this.vehicles[seat],this.mainBeams?.[seat].update(dt,track,player,race.racers),nearby,this.mainBeams?.[seat].road,
      coneShape.long*(1+T.MathUtils.smoothstep(player.speed,8,30)),1)
    const motion = this.p.motion?1:0
    const wide = this.cameraChoice===1
    const chase=seat ? split!.chase : this.chase
    chase.update(race,driver,look,dt,!!motion,tractor,wide,inside)
    const rig = chaseRig(player.car,wide)
    const follow = rig.follow
    const intro = inside ? 0 : motion*T.MathUtils.smootherstep(race.introCountdown ?? race.countdown,.4,3)
    // Keep the lens half a metre behind the nose at contact. The normal
    // car mount would put it inside the vehicle ahead of the motorcycle.
    const circuitBumper = bumper && !isDescent(track)
    const reach = circuitBumper ? Math.min(1.73,player.halfLength-.5) : 1.73
    const rider = circuitBumper && player.car.id==='motorbike'
    const back = bumper ? -reach : follow-intro*.75+chase.back
    // The arcade bumper view sits just above the helmet crown. At close
    // contact the wagon stays in the lower frame with the road above it.
    const height = bumper ? (rider ? 1.70 : 1.2) : rig.height+chase.height
    cam.fov = (bumper?68:59) + chase.zoom + Math.max(0,1.27-cam.aspect)*19
    if(cabin) {
      cabin.update(dt,this.cabinNote(race,live,driver,!!motion,this.attitudes?.[seat]))
      cabin.place(cam,!!motion)
      cam.fov+=chase.zoom*.6
    } else if(isDescent(track)) {
      this.descentCamera.follow(cam,track,player,driver,look,here,back,height,0,intro,chase.side)
    } else {
      cam.position.copy(here).addScaledVector(f,-back).addScaledVector(right,bumper?0:chase.side-.52*player.yaw)
      cam.position.addScaledVector(right,-1.36*intro)
      cam.position.y += height-.53*intro
      const target = this.aim.copy(here).addScaledVector(f,bumper?29:12-6*intro)
      target.y += (bumper?.27:wide?-.85:tractor?.45:-.06)
      // Look into the turn while keeping the car fixed low in frame.
      const bend = (look.position.x - position.x)*right.x + (look.position.z - position.z)*right.z
      target.addScaledVector(right,T.MathUtils.clamp(bend*.42,-2.2,2.2)+player.yaw*(bumper?5:2))
      // The set-piece director places eye and target; trauma moves the lens after.
      // Refilled in place: no allocation per frame or per seat.
      const lens=this.lens ??= {...makeLens(),tilts:true}
      const craned=!inside && !loop && replay===undefined && motion>0
      if(craned) {
        const rig=(this.rigs ??= [new ChaseRig(),new ChaseRig()])[seat]
        const spot=standing.copy(here).setY(here.y-lift)
        const farther=track.at(player.distance+ChaseRig.reach(player.speed),this.farther ??= makeTrackFrame())
        rig.place(dt,{r:player,track,here:driver,far:farther,attitude:this.attitudes![seat],boost:player.boost||!!race.itemBoost,perfect:(live?.perfect ?? 0)>0,lift,
          impact:race.impact,impactSide:live?.impactSide ?? 0,aspect:cam.aspect,wide,running:race.countdown<=0,
          carry:live?.items?.player?.held ? 1 : 0,heath:heath.share,ramp:!!ride.spec,high:flownHigh(ride)},spot,cam.position,target,this.shot ??= {fov:59,roll:0})
        cam.position.addScaledVector(f,.75*intro).addScaledVector(right,-1.36*intro)
        cam.position.y-=.3*intro
        cam.fov=this.shot.fov
      }
      lens.here=here; lens.eye=cam.position; lens.target=target; lens.forward=f; lens.right=right
      lens.lift=craned ? 0 : lift; lens.pitch=pitch; lens.raise=0; lens.bumper=bumper; lens.rider=rider; lens.reach=reach
      lens.split=!!split; lens.motion=!!motion; lens.lateral=player.lateral; lens.rise=trickRise(player.trick,player.distance)
      cam.fov+=directCamera(track,player.distance,ride,lens)
      if(replay===undefined && motion) cam.fov+=(this.hitLenses ??= [new HitLens(),new HitLens()])[seat].place(prime ? 9 : dt,prime ? undefined : player.reaction,player.react ?? 0,
        this.vehicles[seat].root,here.y,cam.position,target,f,right,inside,player.small)
      if(field) clearOpenEye(track,cam.position)
      cam.up.copy(lens.above)
      cam.lookAt(target)
      cam.up.set(0,1,0)
      // Together and apart: ease towards the shared camera before the roll,
      // and roll only as much as the view is this seat's own.
      if(blend<1 && replay===undefined) split!.blend(cam,target)
    }
    if(!cabin) cam.rotateZ((!inside && !loop && replay===undefined && motion>0 && !isDescent(track) ? this.shot?.roll ?? 0 : chase.bank)*blend)
    if(replay!==undefined && !loop) {
      // Track from the inside of the straight to avoid intersecting the fence.
      const amount = T.MathUtils.smootherstep(replay,0,1)
      this.replaySide ||= player.lateral>0?-1:1
      const side = this.replaySide*(3.25+1.25*amount)
      const lead = (tractor?7.7:7.1)-2.3*amount
      const elevation = (tractor?1.45:1.1)+.95*(1-amount)
      if(isDescent(track)) {
        this.descentCamera.replay(cam.position,track,player,side,lead,elevation)
      } else {
        cam.position.copy(here).addScaledVector(f,lead).addScaledVector(right,side)
        cam.position.y += elevation
        if(field) clearOpenEye(track,cam.position)
      }
      up.crossVectors(right,f).normalize()
      cam.lookAt(here.addScaledVector(up,tractor?1.12:.77))
      cam.fov = Math.max(42,Math.min(100,70/cam.aspect))
      cam.setViewOffset(innerWidth,innerHeight,-innerWidth*.18,0,innerWidth,innerHeight)
    } else if(cam.view?.enabled) cam.clearViewOffset()
    // Trauma moves the aimed lens last, so no rig above needs to know it.
    // A prime draw starts every line-up, including Retry, from rest.
    const own=this.trauma ??= new CameraTrauma(1)
    const feels=this.feel ??= [0,1].map(()=>({contact:new ContactOnset(),landing:new LandingOnset(),thumps:new PieceThumps()}))
    this.hearing ??= impacts.subscribe(e=>this.hear(e))
    const seatTrauma=seat ? split!.trauma : own
    const feel=feels[seat]
    if(prime) {
      own.reset()
      split?.trauma.reset()
      for(const f of feels) {
        f.contact.reset()
        f.landing.reset()
        f.thumps.reset()
      }
    }
    if(!prime && replay===undefined && dt>0) {
      // RaceFoley and StuntSound already play these with the same rule.
      const at=this.vehicles[seat].root.position
      const contact=feel.contact.step(race.impact,dt)
      if(contact) impacts.emit({kind:'crash',intensity:contact,cause:live?.impactKind ?? 'car',seat,audio:false,
        x:at.x,y:at.y,z:at.z})
      // A surface piece's lift is no airtime: it thumps on its cues instead.
      // The heath says itself when a car comes down, and how much of a leap ends there.
      const wild=heath.landing(live?.rough?.seats[seat])
      const landing=Math.max(wild,feel.landing.step(loop ? 0 : landingLift(ride.spec,lift),dt),
        this.stunts ? feel.thumps.step(track,player.distance,player.speed,dt,race.time) : 0)
      if(landing) { cabin?.jolt(landing); this.rigs?.[seat].land(landing) }
      if(landing) impacts.emit({kind:'landing',intensity:landing,cause:'landing',seat,audio:!!wild,
        punch:wild ? 3*live!.rough!.seats[seat].burst : 0,x:at.x,y:at.y,z:at.z})
    }
    const shaking=!!motion && !prime && replay===undefined && !director
    seatTrauma.rumble=lift>.05 ? 0 : T.MathUtils.smoothstep(player.speed,12,45)*(track.id==='airport' ? .25 : 1)
    seatTrauma.update(dt,shaking)
    // A merged picture shakes with the harder-hit seat, gently: neither is thrown about by the other's hit.
    const trauma=pair && own.trauma>seatTrauma.trauma ? own : seatTrauma
    cam.fov+=trauma.fov
    // Rings and glides keep a level horizon. The bumper lens sits close to the nose.
    trauma.apply(cam,ride.level ? 0 : 1,(cabin ? .32 : loop ? .5 : bumper ? .4 : 1)*(split?.live ? splitTune.shake+(1-splitTune.shake)*blend : 1))
    if(this.roadLights) this.roadLights.glare.value=1
    if(home) {
      const eye=cam.position, target=this.aim, side=player.lateral>0 ? -1 : 1
      cam.fov=homeFilm(player,side,time-player.finished!,cam.aspect,eye,target)
      for(const p of [eye,target]) {
        const {x,y,z}=p
        p.copy(here).addScaledVector(right,x).addScaledVector(f,-z)
        p.y+=y
      }
      eye.y=Math.max(eye.y,terrainFor(track).height(eye.x,eye.z)+.35)
      cam.lookAt(target)
    }
    if(director) {
      director.aim(cam,dt)
      const {glare=1}=director
      shadeHeadlights(glare)
      if(this.roadLights) this.roadLights.glare.value=glare
      // The cars nearest this lens are the ones drawn in full.
      const close=this.grid?.follow(this.vehicles,cam.position) ?? this.vehicles
      this.roadLights?.update(close)
      this.reflected?.updatePack(close)
    }
    cam.updateProjectionMatrix()
    if(!seat && mode!=='pair') this.show?.update(elapsed,cam,race,this.vehicles,this.canvas.domElement.height,this.p.motion)
    // Streaks follow speed and the settled boost, never in a replay or a
    // shader warm-up. Each lens advances its own phase at its driver's level.
    let streak=replay===undefined && !prime && !cabin && !director && !home ? Math.max(chase.boost,T.MathUtils.smoothstep(player.speed,40,60)) : 0
    if(split) split.streaks[seat]=streak
    // One picture shows the streaks once, a little softer than the faster seat's.
    if(pair) streak=splitTune.streaks*Math.max(split!.streaks[0],streak)
    if(this.streaks instanceof WetAir) this.streaks.behindGlass=!!cabin
    this.streaks?.update(cam,streak,dt,!!motion,prime,seat,split?.clipFrame(seat))
    if(!seat) {
      const {x,y,z,w}=cam.quaternion
      impacts.listen(cam.position.x,cam.position.y,cam.position.z,1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w))
      earAt(cam)
    }
    this.starLift?.update(cam,player.distance,prime ? undefined : live?.starLift,this.p.motion)
    this.driftKite?.update(cam,player.distance,prime ? undefined : live?.driftKite,this.p.motion)
    // Place the collected pins once the chase lens has settled for this
    // frame. Never consume pins in a shader warm-up or a replay.
    let flightNote=0
    const flight=seat ? split!.flight : this.flight
    const otherFlight=seat ? this.flight : split?.flight
    if(otherFlight && !pair)otherFlight.root.visible=false
    if(flight) {
      if(!live || prime) flight.root.visible=false
      else if(flight.update(race,this.p.motion,inside) && dt>0) flightNote=flight.chain.count
    }
    const shadowWindow=Shadows.raceWindow(activeGraphics().shader)
    // A merged picture centres the window on the pair, so both cars keep their shadows.
    const centre=pair ? (this.pairCentre ??= new T.Vector3()).copy(this.vehicles[0].root.position).add(this.vehicles[1].root.position).multiplyScalar(.5) : here
    if(director) this.shadows!.follow(director.focus,Math.max(26,director.reach),shadowWindow.normalBias)
    else this.shadows!.follow(centre.addScaledVector(f,shadowWindow.ahead),shadowWindow.radius,shadowWindow.normalBias)
    if(!seat && dt>0 && replay===undefined && !prime) auroraRace([this.liveRace,split?.second],split ? split.lifts : [lift],dt)
    this.sky!.update(elapsed,cam,this.p.motion)
    if(!seat) this.reflected?.follow()
    if(this.rain) {
      this.rainTime=time-race.countdown
      this.rain.update(cam,nearby,this.rainTime,player.speed,this.p.motion,this.p.quality==='performance')
    }
    if(!prime && !inside && !director && replay===undefined && mode!=='quiet') {
      const focus=this.vehicles[seat].root.position, partner=pair ? this.vehicles[1-seat].root.position : undefined
      for(let i=0;i<this.vehicles.length;i++){
        // Never hide a player's car while the two views share or blend.
        if(i===seat || ((pair || blend<1) && i<2))continue
        const {root}=this.vehicles[i]
        if(!root.visible)continue
        const racer=race.racers[seat && i===0 ? 1 : i], model=racer.car
        const tall=hasTallCab(model)||model.id==='rover'
        const stands=blocksDriver(cam.position,focus,root.position,tall) || (partner && blocksDriver(cam.position,partner,root.position,tall))
        // A car beside the lens dissolves before its wheel fills a corner of the picture, and the road shows through one that covers more than a sixth of it.
        // The other person's car is no such car: he stays whole.
        const beside=stands ? 0 : keptByLens(cam.position,root,racer.halfWidth,racer.halfLength,tall)
        const kept=beside>0 && this.grid?.thins(this.vehicles[i]) ? Math.min(beside,keptOfShare(shareOfPicture(cam,root,racer.halfWidth,racer.halfLength,tall),Math.abs(player.speed))) : beside
        if(!(kept<1))continue
        const thin=kept>0 && this.grid?.fade(this.vehicles[i],kept)
        for(const part of [thin ? undefined : root,kept<.7 ? this.powers?.carriedBy?.(root) : undefined]) if(part) {
          part.visible=false
          this.obstructing.push(part)
        }
      }
    }
    // The owner's word, 24 December 2026: no smear. Driving, replays and the end
    // of a race are sharp in every frame. Only the photo mode opens its shutter.
    try {
      cabin?.shine(this.canvas,this.scene)
      if(mode==='quiet') {
        // Seat one's set-up ran; the merged picture is seat two's to draw.
        // The blast kit sorts seat one's next split frame from this lens.
        cam.updateMatrixWorld()
        this.powers?.blasts.lens(0,cam)
      } else if(split && !prime) {
        // drawSplit finishes both pictures together, once the second is drawn.
        this.grid?.glow?.update(cam)
        split.aim(cam,seat)
        const [x,y,w,h]=split.boxes[seat]
        this.meadow?.prepare(this.canvas,cam,seat,h)
        this.lightRoad(cam,seat)
        this.spray?.air?.step(this.canvas,cam,seat)
        stepSea(this.canvas,cam,this.world,seat)
        this.surroundings?.[seat]?.show()
        this.canvas.render(this.scene,cam)
        this.eyes!.push({camera:cam,x,y,w,h,seat,moving:this.lensMotion!.measure(seat,cam,this.vehicles)})
      } else {
        if(!prime && cabin) {
          const mirror=()=>cabin.reflect(this.canvas,this.scene,this.vehicles[seat].root)
          if(this.meadow) this.meadow.without(mirror)
          else mirror()
        }
        this.renderView(dt,prime)
      }
    } finally {
      // Restore photo mode, replays and the starting grid even on GPU loss.
      for(const root of this.obstructing)root.visible=true
      this.obstructing.length=0
      this.grid?.whole()
      cabin?.rise()
    }
    return flightNote
  }

  // What the cabin shows and feels this frame. Refilled in place.
  private cabinNote(race:SceneState,live:Race|undefined,driver:TrackFrame,motion:boolean,stand?:Attitude) {
    const {player,track}=race
    const ahead=track.at(player.distance+T.MathUtils.clamp(player.speed*1.05,9,52),this.cabinAhead ??= makeTrackFrame())
    const note=this.cabinFrame ??= {player,track,bend:0,motion,slide:0,slip:0,wet:0,time:0,dots:[],
      reading:quietReading()}
    note.player=player
    note.track=track
    note.motion=motion
    note.bend=Math.asin(T.MathUtils.clamp(driver.forward.z*ahead.forward.x-driver.forward.x*ahead.forward.z,-1,1))*-1
    note.load=stand?.load
    note.slide=stand?.slide ?? 0
    note.slip=player.yaw+(stand?.yaw ?? 0)
    note.song=this.playing?.()
    note.wet=this.rain ? this.shower : 0
    note.time=race.time
    const r=note.reading
    r.speed=player.speed
    r.gear=race.countdown>0 ? 0 : live?.gear ?? 1
    r.rpm=live?.rpm ?? player.rpm ?? 900
    r.nitro=live?.nitro ?? 1
    r.boost=player.boost
    r.brake=player.brake
    r.time=race.time
    r.night=this.cabinNight
    r.place=1
    r.field=race.racers.length
    r.drift=live?.driftCharge ?? 0
    r.tier=live?.miniTurbo ? live.miniTurboTier : live?.driftTier ?? 0
    r.push=live?.miniTurbo ? Math.min(1,live.miniTurbo/1.2) : 0
    r.sliding=r.drift>0
    r.lap=live?.lap ?? 1
    r.laps=track.laps
    r.bend=note.bend
    r.wet=!!this.rain
    r.cold=this.cabinCold
    const own=live?.items.player
    r.danger=!!own && own.warning>0
    r.safe=!!own && own.shield>0
    r.pockets.rolling=own?.rolling ?? 0
    r.pockets.kinds.length=0
    if(own) for(const pocket of own.rack) r.pockets.kinds.push(pocket.kind)
    race.racers.forEach((racer,i)=>{
      const dot=note.dots[i] ??= {distance:0,lateral:0,self:false,gone:false}
      dot.paint=racer.car.paint
      dot.distance=racer.distance
      dot.lateral=racer.lateral
      dot.self=racer===player
      dot.gone=racer.finished!==null && racer!==player
      if(racer!==player && racer.distance>player.distance) r.place++
    })
    note.dots.length=race.racers.length
    return note
  }

  private hear(e:Readonly<Impact>) {
    // A seat's own contacts are painted at the contact patch by the spray.
    if(e.seat<0) this.spray?.burst(e)
    this.trauma?.hear(e,0,this.view.position)
    this.split?.trauma.hear(e,1,this.split.camera.position)
  }

  // Before a frame is drawn, never after: a new size empties the canvas, and
  // the player would see one frame of nothing (Low and Medium).
  private adaptToLoad(dt:number) {
    if(!this.adaptive?.sample(dt,menuRefresh.hz)) return
    this.ratio = this.desiredRatio*this.adaptive.scale
    this.canvas.setPixelRatio(this.ratio)
  }
}
