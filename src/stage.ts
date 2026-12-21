import { makeJumpPose, stuntFrame } from './stunt-pose'
import { directCamera, landingLift, makeLens, makeRide, rideAt, type Lens, type Ride } from './set-piece-director'
import { PieceThumps } from './set-piece-cues'
import type { Prizes, stuntCourse } from './stunt-course'
import { activateGraphics, activeGraphics, drawingScale, graphics, holdGraphics } from './graphics'
import { AdaptiveResolution, menuRefresh } from './adaptive-resolution'
import { Multisample } from './multisample'
import { setGrade } from './grade'
import { filterSurfaces } from './texture-filter'
import { fieldHorizon } from './field-horizon'
import { FieldLights } from './field-lights'
import { FrameList, shareFrameLists } from './frame-list'
import { CarCasters } from './car-casters'
import { drawLast, solidOrder } from './draw-order'
import { warmScene } from './warm-scene'
import * as T from 'three'
import { applySeason } from './season'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { hasTallCab, isTractor, makeTune } from './cars'
import { gridVapour } from './grid-vapour'
import { GridDetail, blocksDriver } from './grid-detail'
import { prepareItemAtlas } from './item-blasts'
import { KeptPrograms, logFailedLinksOnly } from './kept-programs'
import type { NextRace } from './next-race'
import { RivalDraft } from './rival-draft'
import { stockRivals } from './rival-store'
import { dispose } from './scene-assets'
import { Valleys, type Valley, type ValleyPlan } from './valley'
import { cabinFor } from './vehicle-finish'
import { aimHeadlights } from './vehicle-light'
import { makeVehicle } from './vehicle'
import { dressSagaCar } from './saga-dress'
import { fitRoadContact } from './road-contact'
import { clearOpenEye, fitOpenContact, followOpenGround } from './open-contact'
import { applyReaction } from './reaction-pose'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { isDescent } from './descent'
import { DescentCamera } from './descent-camera'
import { Chase } from './chase'
import { CameraTrauma } from './camera-trauma'
import { ContactOnset, LandingOnset, impacts, type Impact } from './impact-events'
import { SpeedStreaks } from './speed-streaks'
import { SplitStencil, SplitViews } from './split-views'
import { halves, splitTune, type SplitChoice } from './split-layout'
import { fieldLens } from './story-impacts'
import { earAt, grazing } from './ear'
import { flockPlaces } from './flock-places'
import { plateFontReady, withPlate } from './plates'
import { Shutter, type Expose } from './shutter'
import { makeGhostCar } from './ghost-car'
import type { LapGhost } from './lap-ghost'
import { Shadows } from './shadows'
import { makeWorkshop } from './workshop'
import { GarageInspection, type InspectionPart } from './garage-inspection'
import { rainLight } from './rain-light'
import { makeRain } from './rain'
import { applyRainFinish } from './rain-paint'
import { onGravel } from './road-kind'
import { fitRoadDust, dustLoad } from './road-dust'
import { makeSpray } from './spray'
import { TrainingArt } from './training-art'
import { FlightPrizeArt } from './flight-prize-art'
import { TrackPowers } from './track-powers'
import { makeSpindrift } from './spindrift'
import { anchorLandscape, makeWorld, rewindSun, updateWorld } from './world'
import { runwayFeathers } from './runway-feathers'
import { StarLiftArt } from './star-lift-art'
import { DriftKiteArt } from './drift-kite-art'
import { TernRaceArt } from './tern-race-art'
import { makeScenery } from './scenery'
import * as street from './road'
import { runwayBlend } from './road-surface'
import { RoadLights } from './road-reflections'
import { captureSky, valleyReflections } from './valley-reflections'
import { makeSky, applySkyLighting, type SkyLight } from './sky'
import type { Car, Track, Tune, Vehicle, VehicleModel } from './types'
import { localGridSize, type Race } from './race'
import type { SceneState } from './replay'
import type { Profile } from './profile'

const forward = new T.Vector3()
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
  private readonly valleys?:Valleys = new Valleys(this.canvas,this.view,()=>this.environment.texture)
  private valley?:Valley
  private readonly rivals = new RivalDraft()
  // The still landscape as one flat table, shared by each view and the sun.
  private frameList?:FrameList
  private environment:T.WebGLRenderTarget
  private garage?:VehicleModel
  private garageKey = ''
  private inspection=new GarageInspection()
  private zoom = 1
  private aimZ = 0
  private aimY = 0
  private angle = -.75
  private dragging = false
  private touchX = 0
  private spinDelay = 0
  private vehicles: (VehicleModel & {dust?:ReturnType<typeof fitRoadDust>, pool?:T.Object3D})[] = []
  private grid?:GridDetail
  private roadLights?: RoadLights
  private tourSky?: T.WebGLCubeRenderTarget
  private reflected?: ReturnType<typeof valleyReflections>
  private sky?:ReturnType<typeof makeSky>
  private shadows?:Shadows
  private world?:T.Group
  private rain?:ReturnType<typeof makeRain>
  private rainTime = 0
  private fieldView?:FieldLights
  private fieldSky?:SkyLight
  private pendingField?:T.Group
  private vapour?:ReturnType<typeof gridVapour>
  private spray?:ReturnType<typeof makeSpray>
  private stunts?:ReturnType<typeof stuntCourse>
  private jump = makeJumpPose()
  // Created on first draw, as the trauma below is.
  private ride?:Ride
  private lens?:Lens
  private cameraLane = makeTrackFrame()
  private trainingArt?:TrainingArt
  private powers?:TrackPowers
  private flight?:FlightPrizeArt
  private feathers?:ReturnType<typeof runwayFeathers>
  private starLift?:StarLiftArt
  private driftKite?:DriftKiteArt
  private tern?:TernRaceArt
  private liveRace?:Race
  private spindrift?:ReturnType<typeof makeSpindrift>
  private road?:ReturnType<typeof street.makeRoad>
  private readonly beams = [
    new T.SpotLight(0xe1f4ff,1,52,.47,.82,1.42),
    new T.SpotLight(0xe1f4ff,1,52,.47,.82,1.42),
  ] as const
  private ghost?:ReturnType<typeof makeGhostCar>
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
  // Created on first draw: camera tests assemble a Stage without its initialisers.
  private trauma?:CameraTrauma
  // Per-seat contact and landing detectors, and the bus subscription that
  // turns every impact event into the response of the lens that sees it.
  private feel?:{contact:ContactOnset, landing:LandingOnset, thumps:PieceThumps}[]
  private hearing?:()=>void
  private streaks?:SpeedStreaks
  private split?:SplitViews
  private shutter?:Shutter
  private get shutterLimited() { return this.adaptive?.shutterLimited ?? false }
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
  repaint() {
    if(!this.stale) return
    if(this.still==='split') this.drawSplit(this.stillFirst!,this.stillSecond!,0)
    else if(this.still==='race') this.drawRace(this.stillFirst!,0)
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
    r.toneMapping = T.NeutralToneMapping
    shareFrameLists(r)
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
    if(!nextStop) {
      for(const material of this.tourPrograms) material.dispose()
      this.tourPrograms.clear()
      this.visited.clear()
    }
    this.still='none'
    this.stillFirst=this.stillSecond=undefined
    if(this.mode==='off') return
    const {valley} = this
    const guests = this.guests()
    const held = this.mode==='race' || this.mode==='field' ? this.programs?.hold(guests) : undefined
    valley?.shadows.release(guests)
    this.mode = 'off'
    this.frameList?.detach()
    this.frameList=undefined
    if(this.split) {
      this.split=undefined
      const size=this.canvas.getSize(new T.Vector2())
      this.view.aspect=size.x/Math.max(1,size.y)
      this.view.updateProjectionMatrix()
    }
    this.ghost=this.reference=undefined
    this.shadows=undefined
    this.canvas.shadowMap.enabled=false
    this.host.hidden = true
    if(!this.linking) {
      this.starLift?.dispose()
      this.driftKite?.dispose()
      this.tern?.dispose()
    }
    this.starLift=undefined
    this.driftKite=undefined
    this.tern=undefined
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
    this.flight = undefined
    this.feathers = undefined
    this.trainingArt = this.powers = this.liveRace = undefined
    this.vehicles = []
    this.grid = undefined
    this.fieldView = this.fieldSky = undefined
    this.pendingField = undefined
    if(!valley) this.reflected?.dispose()
    this.reflected = undefined
    this.tourSky?.dispose()
    this.tourSky = undefined
    this.roadLights = undefined
    this.spindrift = this.rain = this.vapour = undefined
    this.shutter?.dispose()
    this.shutter=undefined
    this.multisample.dispose()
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
  showroom(car:Car,tune:Tune) {
    if(this.mode!=='garage') {
      this.stop()
      activateGraphics(this.p)
      this.applyGraphics()
      this.mode = 'garage'
      this.host.hidden = false
      this.workshopLights()
      this.view.clearViewOffset()
      this.scene.background = new T.Color(0x0b1827)
      this.scene.fog = new T.FogExp2(0x0f2538,.016)
      setGrade()
      this.inspection = new GarageInspection()
      this.scene.add(makeWorkshop(this.inspection.lamp))
      this.angle = -.78
      this.spinDelay = 1
      this.zoom = 1
      this.aimZ = this.aimY = 0
    }
    // Changing panels or bottle calibration doesn't replace any meshes.
    const key = [car.id,tune.kit,tune.paint,tune.accent,tune.wing,tune.neon,
      tune.spoiler,tune.rim,tune.finish,tune.tyres,tune.cab].join('/')
    if(this.garage && key===this.garageKey) return
    this.garageKey = key
    if(this.garage) dispose(this.garage.root)
    this.garage = makeVehicle(car,tune)
    dressSagaCar(car,this.garage)
    this.garage.root.userData.tractor = isTractor(car)
    this.garage.root.userData.tallCab = hasTallCab(car)
    this.garage.root.userData.bike = car.id === 'motorbike'
    this.garage.root.userData.lowDeck = !tune.wing || tune.spoiler==='lip'
    this.scene.add(this.garage.root)
    filterSurfaces(this.scene,this.filtering)
    this.drawGarage(0)
  }
  inspectPart(part:InspectionPart, burst=0) {
    this.inspection.select(part,burst)
    if(part) this.spinDelay = 2
  }
  // The film director also places the active stage camera directly.
  // Give those takes the same resolve and colour path as a playable race.
  renderView(expose?:Expose) {
    this.grid?.glow?.update(this.view)
    this.multisample.draw(this.scene,this.view,this.aa,expose)
  }
  drawGarage(dt:number,orbit=0) {
    if(!this.garage) return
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
    const w=window.innerWidth, h=window.innerHeight
    const small = h>=w
    const distance = this.zoom * (this.garage.root.userData.bike ? .59 : 1) * (small
      ? Math.max(tractor?13.2:10.7,9 / this.view.aspect)
      : Math.max(tractor?8.65:7.55, (tractor?14.75:13.9) / this.view.aspect))
    this.view.fov = 38
    // Keep high cab and wing previews below the festoon cables.
    const eyeY=Math.min(2.79,(tractor?1.34:.8)+distance*.155+this.aimY)
    this.view.position.set(Math.sin(this.angle)*distance,eyeY,this.aimZ-Math.cos(this.angle)*distance)
    this.view.lookAt(0,(tractor?1.2:.77)+this.aimY,this.aimZ)
    this.view.setViewOffset(w,h,small?0:-w*.045,small?h*(view?.25:.205):h*.04,w,h)
    this.renderView()
  }
  /** What a race has put in its valley. Everything, when the scene is not one. */
  private guests() { return this.valley?.guests() ?? this.scene }
  private enterValley(plan:ValleyPlan) {
    this.stop()
    activateGraphics(this.p)
    this.applyGraphics()
    const valley = this.valley = this.valleys!.open(plan), {light} = plan
    this.mode = 'race'
    this.host.hidden = false
    this.view.clearViewOffset()
    this.scene = valley.scene
    for(const beam of this.beams) beam.intensity = light==='day' ? 4 : light==='sunset' ? 17 : light==='rain' ? 23 : 28
    valley.enter(this.beams)
    this.sky = valley.sky
    this.roadLights = valley.lights
    this.reflected = valley.reflected
    this.shadows = valley.shadows
    this.road = valley.road
    this.world = valley.world
    this.stunts = valley.stunts
    grazing(flockPlaces(valley.farm))
    this.frameList=new FrameList(this.scene,[valley.world,valley.farm])
    if (this.scene.fog instanceof T.FogExp2) this.scene.fog.density=valley.sky.density
    if(valley.reflected.outdoor) this.view.near=.32
    this.view.updateProjectionMatrix()
  }
  private landscape(track:Track, light:SkyLight, mode:'race'|'tour'|'field', rivals=false, winter=this.p.winter, prizes?:Prizes) {
    if(mode==='race') return this.enterValley(this.planValley(track,light,rivals,prizes,winter))
    this.stop(this.mode==='tour' && mode==='tour')
    activateGraphics(this.p)
    this.applyGraphics()
    this.mode = mode
    this.host.hidden = false
    this.view.clearViewOffset()
    this.scene.background = null
    applySkyLighting(this.scene,track,light,winter)
    const sky = this.sky = makeSky(track,light,winter)
    this.scene.fog = new T.FogExp2(sky.fog,sky.density)
    setGrade(light,winter)
    // The sea and the bodywork use the same sky exposure. Only the
    // coastal tour stop needs a probe of its own.
    if (mode==='field') this.reflected=valleyReflections(this.canvas,sky.root,track,rivals?light:undefined,
      this.scene.environmentIntensity,fieldHorizon(track))
    else if (track.id==='saebol') this.tourSky = captureSky(this.canvas,sky.root)
    // The outdoor sky was already convolved for vehicle paint. Let the
    // valley's standard materials share that light instead of the workshop.
    if(this.reflected?.outdoor) {
      this.scene.environment=this.reflected.outdoor
      this.view.updateProjectionMatrix()
    }
    // Set up the final light counts and shadow mode before linking.
    this.shadows=new Shadows(this.canvas,this.scene,this.p,light,track,sky.clouds)
    const road = this.road = street.makeRoad(track,light)
    // Start only the shared surface programs. While the driver links them,
    // the CPU can still place grass, stones, buildings and the starting grid.
    const warm = this.visited.has(track) ? undefined : (surfaces:T.Group) => {
      applySeason(surfaces,light,winter)
      applySeason(road.pavement,light,winter)
      this.shadows!.prepare(surfaces)
      this.shadows!.prepare(road.pavement)
      this.canvas.compile(surfaces,this.view,this.scene)
      this.canvas.compile(road.pavement,this.view,this.scene)
      this.canvas.compile(sky.root,this.view,this.scene)
      this.canvas.getContext().flush()
    }
    this.world = makeWorld(track,light,this.reflected?.sky ?? this.tourSky?.texture,warm,winter)
    const farm=makeScenery(track,light)
    this.scene.add(sky.root,this.world,road,farm)
    grazing(flockPlaces(farm))
    anchorLandscape(this.scene,this.world,farm)
    this.frameList=new FrameList(this.scene,[this.world,farm])
    for(const ground of this.world.getObjectsByProperty('name','ÍslandsDEM | valley floor and basalt plateaus'))
      if(ground instanceof T.Mesh) drawLast(ground.material)
    applySeason(this.scene,light,winter)
    filterSurfaces(this.scene,this.filtering)
  }
  private planValley(track:Track, light:SkyLight, rivals:boolean, prizes?:Prizes, winter=this.p.winter):ValleyPlan {
    return {track,light,winter,rivals,prizes,filter:Math.min(graphics(this.p).filter,this.textureLimit),profile:this.p}
  }
  /** Idle work on the race a menu would start next. True once its valley, its rivals and the item art wait. */
  prepareRace({track,light,cars,competitive,mine,second}:NextRace, budgetMs:number) {
    const prizes=isRacingTrack(track) ? competitive ? 'all' : 'none' : undefined
    if(!this.valleys!.prepare(this.planValley(track,light,cars.length>1,prizes),budgetMs)) return false
    const held=holdGraphics()
    activateGraphics(this.p)
    try {
      return (cars.length!==localGridSize || this.rivals.prepare(cars,mine,second,budgetMs)) && prepareItemAtlas(budgetMs)
    } finally { held() }
  }
  /** The player pressed Start before the menu was done. Keep the loading
   * screen ticking and let input through while the remaining draft runs.
   * Unlike requestAnimationFrame, yielding a task also works in a hidden tab. */
  async loadGrid(next:NextRace, current:()=>boolean) {
    const {scheduler} = globalThis as {scheduler?:{yield():Promise<void>}}
    if(!scheduler?.yield) return
    const dropped=stockRivals.counts.dropped
    while(current() && !this.prepareRace(next,12)) {
      // A missing font or a grid larger than the store must never block a
      // start. Let startRace finish the rest directly in either case.
      if(!plateFontReady() || stockRivals.counts.dropped!==dropped) return
      await scheduler.yield()
    }
  }
  visit(track:Track, light:SkyLight) {
    this.landscape(track,light,'tour')
    this.tourTrack=track
    this.shadows!.prepare(this.scene)
  }
  field(track:Track, light:SkyLight, rivals=false, winter=this.p.winter) {
    this.landscape(track,light,'field',rivals,winter)
    this.fieldView=new FieldLights()
    this.fieldSky=light
    this.rainTime=0
    if(light==='rain') this.startRain()
    this.shadows!.prepare(this.scene)
    // Link the landscape while the activity builds its vehicles and tools.
    this.canvas.compile(this.scene,this.view)
    this.canvas.getContext().flush()
    const root = this.pendingField = new T.Group()
    this.scene.add(root)
    street.setStartLights(this.road!,0)
    return root
  }
  private startRain() {
    this.rain=makeRain()
    this.scene.add(this.rain.root,rainLight(this.rain.beams))
  }
  private finishVehicle(car:Vehicle,light:SkyLight) {
    this.reflected?.apply(car.root)
    if(this.rain) applyRainFinish(car.root)
    filterSurfaces(car.root,this.filtering)
    const pool=car.root.getObjectByName('Tyre shadows and sill light')
    if(pool instanceof T.Mesh && light!=='aurora' && !this.rain) pool.material.color.multiplyScalar(light==='day'?.32:.67)
  }
  prepareVehicle(car:VehicleModel) {
    if(!this.fieldView || !this.fieldSky || this.vehicles.includes(car)) return
    this.finishVehicle(car,this.fieldSky)
    this.vehicles.push(car)
  }
  // An aircraft gets the valley's reflections and filtering without joining
  // the car list; the returned function keeps its reflection field nearby.
  prepareCraft(root:T.Group) {
    if(!this.fieldView || !this.fieldSky) return
    this.reflected?.apply(root)
    if(this.rain) applyRainFinish(root)
    filterSurfaces(root,this.filtering)
    return (x:number,z:number)=>this.reflected?.updateField(x,z)
  }
  drawField(eye:T.Vector3,target:T.Vector3,fov:number,dt:number,driver?:VehicleModel,speed=0) {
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
    this.landscapeView(eye,target,fov,dt,speed,true)
    this.still='field'
    this.stillEye??=new T.Vector3()
    this.stillTarget??=new T.Vector3()
    this.stillEye.copy(eye)
    this.stillTarget.copy(target)
    this.stillFov=fov
    this.stillSpeed=speed
    this.paintedRevision=this.resizeCount
    this.adaptToLoad(dt)
  }
  // Two people on one field in a split view (Karmageddon K13): the same
  // scene through two lenses, in the rectangles of the profile's layout
  // (t3/split-layout). As in a split race, each half renders straight to its
  // own pixels, so neither the resolve nor the shutter reads or clears its
  // neighbour; only the first pass advances the shared clocks. Dynamic draws
  // two full-screen lenses cut by the shared stencil path, or one pass while
  // the pair still fits one lens (frame.w 0).
  drawFieldPair(top:FieldLens,bottom:FieldLens,dt:number,driver?:VehicleModel,frame?:FieldFrame) {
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
    const canvas=this.canvas, view=this.view, aspect=view.aspect
    const viewport=canvas.getViewport(new T.Vector4()), scissor=canvas.getScissor(new T.Vector4())
    const testing=canvas.getScissorTest(), autoClear=canvas.autoClear
    const {width,height}=canvas.domElement, scale=canvas.getPixelRatio()
    const choice=frame?.choice ?? 'stack', live=choice==='dynamic', cut=live && frame!.w>0
    const stencil=this.fieldStencil ??= new SplitStencil()
    const bench=this.benchSplit
    if(bench) {
      canvas.info.autoReset=false
      canvas.info.reset()
    }
    canvas.setScissorTest(true)
    try {
      if(cut) stencil.mask(canvas,frame!.angle)
      for(const seat of live && !cut ? [0] as const : [0,1] as const) {
        const lens=seat ? bottom : top
        const [x,y,cols,rows]=live ? [0,0,width,height] : halves(choice,width,height,seat)
        view.aspect=cols/Math.max(1,rows)
        canvas.setViewport(x/scale,y/scale,cols/scale,rows/scale)
        canvas.setScissor(x/scale,y/scale,cols/scale,rows/scale)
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
        canvas.render(this.scene,view)
      }
    } finally {
      stencil.unlock(canvas)
      canvas.autoClear=autoClear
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
    this.adaptToLoad(dt)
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
    this.canvas.compile(root,this.view,this.scene)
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
    const box=this.canvas.getScissor(new T.Vector4())
    const testing=this.canvas.getScissorTest()
    try {
      this.canvas.setScissorTest(true)
      this.canvas.setScissor(0,0,1,1)
      const draw=()=>this.renderView()
      try {
        warmScene(this.scene,draw)
      } catch(error) {
        // As in the race line-up: the warm-up only saves stalls, so a node
        // that cannot be drawn revealed never holds the field back.
        console.warn('Field warm-up failed; starting without it',error)
        draw()
      }
    } finally {
      this.canvas.setScissor(box)
      this.canvas.setScissorTest(testing)
    }
    this.programs?.release(this.scene)
    this.canvas.getContext().flush()
  }
  drawTour(eye:T.Vector3,target:T.Vector3,fov:number,dt:number) {
    street.updateRoad(this.road!,dt,this.p.motion)
    updateWorld(this.world!,dt)
    this.landscapeView(eye,target,fov,dt)
  }
  start(race:Race,tune:Tune,reference?:LapGhost,light=this.p.light,parallel=false,winter=this.p.winter,fog?:number) {
    return this.startRace(race,tune,reference,light,parallel,undefined,winter,fog)
  }
  startSplit(first:Race,second:Race,tune:Tune,secondTune:Tune,secondPlate:string,light:SkyLight,parallel=false) {
    return this.startRace(first,tune,undefined,light,parallel,{second,secondTune,secondPlate})
  }
  private startRace(race:Race,tune:Tune,reference:LapGhost|undefined,light:SkyLight,parallel:boolean,
                    pair?:{second:Race,secondTune:Tune,secondPlate:string},winter=this.p.winter,fog?:number) {
    const {track} = race, prizes = isRacingTrack(track) ? race.items.competitive ? 'all' : 'none' : undefined
    this.landscape(track,light,'race',race.racers.length>1,winter,prizes)
    if(fog && this.scene.fog instanceof T.FogExp2)this.scene.fog.density=2/fog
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
      this.spindrift=makeSpindrift(race.track,light,winterGusts)
      this.scene.add(this.spindrift.root)
    }
    this.spray = makeSpray(race.track,light,this.p.motion,this.road!.pavement.stationHeights,winter)
    this.vapour = gridVapour(light)
    this.scene.add(this.spray.root,this.vapour.root)
    this.streaks = new SpeedStreaks()
    this.scene.add(this.streaks.mesh)
    if(isRacingTrack(race.track)) {
      if (race.items.competitive) {
        this.flight = new FlightPrizeArt(race.track,this.view)
        this.scene.add(this.flight.root)
        if(this.split) {
          this.split.flight=new FlightPrizeArt(race.track,this.split.camera)
          this.scene.add(this.split.flight.root)
        }
        if(race.starLift)this.starLift=new StarLiftArt(this.scene,race.track)
        if(race.driftKite)this.driftKite=new DriftKiteArt(this.scene,race.track)
        if(race.tern)this.tern=new TernRaceArt(this.scene,race.track)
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
    // Link what the race adds to the valley while the CPU builds the cars.
    const guests = this.guests()
    this.shadows!.prepare(guests)
    this.canvas.compile(guests,this.view,this.scene)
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
      const dust = fitRoadDust(car,race.track,this.road!.pavement.material.map!,!!this.rain,winter)
      this.shadows!.prepare(car.root)
      if((driver===race.player || (pair && i===1)) && race.racers.length>1) {
        this.canvas.compile(car.root,this.view,this.scene)
        this.canvas.getContext().flush()
      }
      const pool=car.root.getObjectByName('Tyre shadows and sill light')
      this.vehicles.push(Object.assign(car,{dust,pool}))
      this.scene.add(car.root)
    }
    if(this.grid?.glow) this.scene.add(this.grid.glow.mesh)
    this.powers?.bindCars(this.vehicles.map(({root},i)=>({root,id:race.racers[i].car.id})))
    if(!pair && (race.turn || isDescent(race.track))) {
      this.ghost=makeGhostCar(race.player.car,tune,race.track,this.vehicles[0])
      this.scene.add(this.ghost.root)
    }
    // Last, so that nothing copies a car whose parts no longer cast alone.
    if(this.canvas.shadowMap?.enabled) this.frameList?.cast(new CarCasters(this.vehicles.map(car=>car.root)))
    return this.lineUp(race,true,parallel)
  }
  restart(race:Race) {
    // The course, lighting, cars and tuning cannot change through Retry.
    // Rewind the effects without discarding the compiled scene.
    for (const car of this.vehicles) car.resetMotion?.()
    this.vapour?.reset()
    this.spindrift?.reset()
    this.stunts?.reset()
    this.flight?.reset()
    this.split?.flight?.reset()
    this.spray!.reset()
    this.streaks?.reset()
    // Start the setting sun and its water glints from the same elevation.
    this.sky!.rewindSun()
    rewindSun(this.world!)
    this.resize()
    this.lineUp(race)
  }
  private lineUp(race:Race,first:unknown=false,parallel=false) {
    // The render clock interpolates the moving chassis. Keep the live
    // inventory separate so the last frame of a replay can't restore it.
    this.liveRace=race
    this.road!.pavement.markGrid(race.racers)
    this.replaySide=0
    this.chase.reset()
    this.split?.chase.reset()
    this.split?.reset()
    // Film and geometry tools need a synchronous first frame. The game links
    // in parallel, which lets the loading screen paint during the link wait
    // only: the scene build before it and the prime draw after it still
    // block. On Apple Metal it shortens neither the start nor its first frames.
    if(first && parallel && this.canvas.extensions.has('KHR_parallel_shader_compile'))
      return this.linkGrid(race)
    if(first) this.canvas.compile(this.guests(),this.view,this.scene)
    this.primeGrid(race,!!first)
  }
  private async linkGrid(race:Race) {
    const retired=this.linking=new Set<T.Material>()
    try {
      // The programs of the valley are ahead of these in the queue.
      await this.canvas.compileAsync(this.guests(),this.view,this.scene)
    } catch(error) {
      console.warn('Grid compilation failed; warming by drawing',error)
    }
    if(this.linking!==retired) {
      for(const material of retired) material.dispose()
      return
    }
    this.linking=undefined
    this.primeGrid(race,true)
  }
  private primeGrid(race:Race,first:boolean) {
    // GL drivers may wait until the first draw before compiling a Metal
    // pipeline. Every car, item, effect, weather layer and set-piece is in
    // the scene by now. Draw all of it once behind the loading screen, so
    // nothing new links or compiles after the countdown starts. A retry
    // keeps the same scene, already drawn, so it primes one plain frame.
    const box=this.canvas.getScissor(new T.Vector4())
    const testing=this.canvas.getScissorTest()
    try {
      this.canvas.setScissorTest(true)
      this.canvas.setScissor(0,0,1,1)
      const draw=()=>this.drawRace(race,0,undefined,true)
      if(!first) draw()
      else try {
        warmScene(this.scene,draw)
      } catch(error) {
        // The warm-up only saves stalls. A node that cannot be drawn
        // revealed must never hold the race back: prime as a retry does.
        console.warn('Race warm-up failed; starting without it',error)
        draw()
      }
    } finally {
      this.canvas.setScissor(box)
      this.canvas.setScissorTest(testing)
    }
    if(this.split) {
      // Every split race draws one forced two-pass frame through the stencil
      // here, whatever its layout, so the mask's program links behind the
      // loading screen and a layout changed mid-race compiles nothing.
      if(this.split.stencil) this.drawSplit(race,this.split.second,0,true)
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
    // A live driver's tally has no place in a free-camera photo.
    if(this.flight?.showingTally) this.flight.root.visible=false
    this.streaks?.hide()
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
    this.shadows!.follow(target,Math.min(112,Math.max(26,eye.distanceTo(target)*.7)))
    this.sky!.update(dt,this.view,this.p.motion)
    // A stationary lens sees the drops at the paused instant, without the
    // forward streak from the moving chase camera.
    this.rain?.update(this.view,this.fieldView?.nearby??this.grid?.nearby??this.vehicles,this.rainTime,speed,
      this.p.motion,this.p.quality==='performance',this.fieldView?.origin)
    this.renderView()
  }
  savePhoto(name:string) {
    this.canvas.domElement.toBlob(blob=>{
      if(!blob) return
      const link = document.createElement('a')
      link.download = name
      link.href = URL.createObjectURL(blob)
      link.click()
      window.setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    },'image/jpeg',.97)
  }
  // The split check's probe (scripts/check-split-layouts.mjs), in bench mode only.
  private benchSplit?:{calls:number,passes:number}
  /** The split view this frame drew, for the HUD's divider and anchors. */
  get splitFrame() { return this.split?.frameState }
  /** A split layout chosen from the pause menu. The paused still repaints in it. */
  setSplitLayout(choice:SplitChoice) {
    if(!this.split || this.split.choice===choice) return
    this.split.setChoice(choice)
    this.paintedRevision=-1
  }
  drawSplit(first:SceneState,second:SceneState,dt:number,warm=false) {
    const split=this.split!
    // A finisher keeps their own arrival clock. The shared grid still
    // ages out completed opponents while the other driver finishes.
    split.time=Math.max(first.time,second.time)
    // Together and apart draws as side by side where a lens cannot be
    // shared: no stencil buffer, a descent's own camera or the bumper view.
    split.live=warm || (split.choice==='dynamic' && split.stencil && !split.fixed && this.p.camera!==2)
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
    } finally {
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
    // A merged frame is cheap; let the scale settle for the split ones.
    if(!merged) this.adaptToLoad(dt)
  }
  // The planner's inputs and the shared camera, once a frame before either pass.
  private planSplit(first:SceneState,second:SceneState,dt:number,warm:boolean) {
    const split=this.split!, track=first.track, stunts=this.stunts ? track : undefined
    const sample=({player}:SceneState)=>({distance:player.distance,lateral:player.lateral,speed:player.speed,
      finished:player.finished!==null,
      side:rideAt(stunts,player.distance,split.ride).side || rideAt(stunts,player.distance+splitTune.lookahead*player.speed,split.ride).side})
    split.plan(sample(first),sample(second),track.length,dt,this.canvas,warm)
    const {width,height}=this.canvas.domElement, aspect=width/Math.max(1,height)
    const fov=59+Math.max(0,1.27-aspect)*19
    const lanes=this.splitLanes ??= [makeTrackFrame(),makeTrackFrame()]
    const spots=this.splitHere ??= [new T.Vector3(),new T.Vector3()]
    let field=false
    const seats=[first,second].map(({player},i)=>{
      const frame=track.at(player.distance,lanes[i])
      const rig=chaseRig(player.car,this.p.camera===1)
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
  // mode: 'own' draws this seat's picture; in a merged dynamic frame 'quiet'
  // runs seat one's set-up without a render and 'pair' draws the one picture.
  private drawDriver(race:SceneState,dt:number,seat:0|1,replay?:number,prime=false,mode:'own'|'quiet'|'pair'='own') {
    const {player,track} = race
    const split=this.split
    const pair=mode==='pair'
    // A merged picture is framed round the rear car: sample the scenery there.
    const sceneDistance=pair ? split!.rearDistance : player.distance
    // 1 split, 0 merged; the blend towards the shared camera runs below 1.
    const blend=split?.live ? split.w : 1
    const cam = seat ? split!.camera : this.view
    // The second lens resamples position-dependent scenery at the same
    // instant. Only the first pass advances shared animation clocks.
    const elapsed=seat ? 0 : dt
    const time=split?.time ?? race.time
    const tractor = hasTallCab(player.car)
    this.reflected?.update(sceneDistance)
    const driver = track.at(player.distance,this.driving)
    // The piece under the driver directs the lens; a ring takes the side view.
    const ride = rideAt(this.stunts ? track : undefined,player.distance,this.ride ??= makeRide())
    const loop = ride.side
    const bumper = replay===undefined && this.p.camera===2 && !ride.chase
    let lift=seat ? split!.lift : 0, pitch=seat ? split!.pitch : 0
    const live=seat ? split!.second : replay===undefined ? this.liveRace : undefined
    // World transforms always use the authoritative P1 order. The local
    // P2 frame swaps the first two racers for camera and item presentation.
    if(!seat)for(let i=0;i<this.vehicles.length;i++) {
      const car = this.vehicles[i]
      const r = race.racers[i]
      car.root.visible = i===0 ? !bumper : (split && i===1) || r.finished===null || time-r.finished<=3
      // Photo mode can reveal the player immediately from bumper view.
      // Keep the hidden chassis in step with its tyres and reflected lights.
      if(i && !car.root.visible) continue
      if(car.dust) {
        car.dust.value = onGravel(track) ? dustLoad(r.distance) : 0
        car.dust.verge.set(r.filmLeft ?? 0, r.filmRight ?? 0)
      }
      const frame = i ? track.at(r.distance,this.rival) : track.at(r.distance,this.cameraLane)
      const elevated = !!this.stunts && stuntFrame(track,r.distance,r.lateral,r.speed,frame,this.jump)
      if (!i && elevated) {
        lift=this.jump.lift
        pitch=this.jump.pitch
      }
      if(split && !i) split.lifts[0]=elevated ? this.jump.lift : 0
      if(split && i===1) {
        split.lift=split.lifts[1]=elevated ? this.jump.lift : 0
        split.pitch=elevated ? this.jump.pitch : 0
      }
      car.root.position.copy(frame.position).addScaledVector(frame.right,r.lateral)
      up.crossVectors(frame.right,frame.forward).normalize()
      car.root.position.addScaledVector(up,.013)
      forward.copy(frame.forward).negate()
      car.root.quaternion.setFromRotationMatrix(rotation.makeBasis(frame.right,up,forward))
      car.root.rotateY(-r.yaw)
      // Keep reactions on the hillside. A stunt still owns its entire pose.
      const field=track.openSides && !elevated && (!i || (i===1 && split))
      let twist=field ? fitOpenContact(car,track,frame,r) : 0
      const reacting=applyReaction(car.root,r.reaction,r.react,r,track,i,this.p.motion,elevated)
      if(!field && !reacting && !elevated) twist=fitRoadContact(car.root,track,frame,r)
      if (car.pool) car.pool.visible=!elevated || !this.jump.airborne
      if (this.stunts) car.root.scale.y=1-(this.p.motion?.046*this.jump.compression:0)
      if(live && this.p.motion) {
        const hop=i===0 ? live.hop : i===1 && split ? split.second.hop : i===live.proDrifterSlot ? live.proDrift?.hop
          : i===2 ? live.cupDrift?.hop : 0
        if(hop)car.root.position.y+=hop*.16
      }
      const gridRpm = race.countdown > 0 && this.p.motion
        ? i===0 ? race.rpm : i===1 ? split?.second.rpm : undefined
        : undefined
      car.update(dt,r.speed,r.steer,r.brake,prime||r.boost,this.p.motion,twist,gridRpm)
    }
    this.ghost?.update(replay===undefined?this.reference:undefined,race.time,dt,player.distance,player.lateral)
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
      // The interpolated view carries no surface; the live races name it.
      this.spray!.update(dt,race,this.p.motion,this.vehicles,emitters,live?.impactKind,
        live ? split?.second.impactKind : undefined,split?.second.drifting)
    }
    if(split) this.spray!.follow(player,driver,nearby)
    // Racers this lens hides carry nothing drawn either (the P2 pass swaps
    // the first two racers against the vehicles).
    let hidden=0
    for(let i=0;i<race.racers.length&&i<31;i++) if(!this.vehicles[seat&&i<2?1-i:i]?.root.visible) hidden|=1<<i
    this.stunts?.update(elapsed,race,this.p.motion,bumper,this.ghost?.distance,this.ghost?.lateral,hidden)
    this.spindrift?.update(sceneDistance,elapsed,this.p.motion,player.speed)
    if(live) this.trainingArt?.update(live,this.p.motion)
    if(this.powers) {
      // One picture, two audiences: a comic word shows unless both seats mute it.
      this.powers.blasts.merged=pair
      if(live)this.powers.update(live,race,this.p.motion,prime,bumper)
      else this.powers.root.visible=false
    }
    const {forward:f,right,position} = driver
    const here = this.here.copy(position).addScaledVector(right,player.lateral)
    // Follow the car's height through the vault, without pitching the chase
    // lens into the sky. On the ring the horizon stays fixed to the valley.
    if (loop) here.copy(this.vehicles[seat].root.position)
    else here.y+=lift
    const field=track.openSides && !ride.spec && followOpenGround(track,player,here,f)
    const look = track.at(player.distance+14,this.ahead)
    // The ghost overlaps the player at the start, so the normal proximity
    // fade hides it. Warm its buffers in the scissored frame before the retry.
    if(prime && this.ghost && this.reference) {
      this.ghost.root.position.copy(look.position)
      this.ghost.root.quaternion.copy(this.vehicles[0].root.quaternion)
      this.ghost.root.visible=true
    }
    aimHeadlights(this.beams,this.vehicles[seat])
    const motion = this.p.motion?1:0
    const wide = this.p.camera===1
    const chase=seat ? split!.chase : this.chase
    chase.update(race,driver,look,dt,!!motion,tractor,wide,bumper)
    const rig = chaseRig(player.car,wide)
    const follow = rig.follow
    const intro = bumper ? 0 : motion*T.MathUtils.smootherstep(race.introCountdown ?? race.countdown,.4,3)
    // Keep the lens half a metre behind the nose at contact. The normal
    // car mount would put it inside the vehicle ahead of the motorcycle.
    const circuitBumper = bumper && !isDescent(track)
    const reach = circuitBumper ? Math.min(1.73,player.halfLength-.5) : 1.73
    const rider = circuitBumper && player.car.id==='motorbike'
    const back = bumper ? -reach : follow-intro*.75+chase.back
    const rover = player.car.id==='rover' || player.car.id==='toggi'
    // The arcade bumper view sits just above the helmet crown. At close
    // contact the wagon stays in the lower frame with the road above it.
    const height = bumper ? (rider ? 1.70 : 1.2) : rig.height+chase.height
    cam.fov = (bumper?68:59) + chase.zoom + Math.max(0,1.27-cam.aspect)*19
    if(isDescent(track)) {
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
      const lens=this.lens ??= makeLens()
      lens.here=here; lens.eye=cam.position; lens.target=target; lens.forward=f; lens.right=right
      lens.lift=lift; lens.pitch=pitch; lens.raise=0; lens.bumper=bumper; lens.rider=rider; lens.reach=reach
      lens.split=!!split; lens.motion=!!motion
      cam.fov+=directCamera(track,player.distance,ride,lens)
      if(field) clearOpenEye(track,cam.position)
      cam.lookAt(target)
      // Together and apart: ease towards the shared camera before the roll,
      // and roll only as much as the view is this seat's own.
      if(blend<1 && replay===undefined) split!.blend(cam,target)
    }
    cam.rotateZ(chase.bank*blend)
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
      const landing=Math.max(feel.landing.step(loop ? 0 : landingLift(ride.spec,lift),dt),
        this.stunts ? feel.thumps.step(track,player.distance,player.speed,dt,race.time) : 0)
      if(landing) impacts.emit({kind:'landing',intensity:landing,cause:'landing',seat,audio:false,
        x:at.x,y:at.y,z:at.z})
    }
    const shaking=!!motion && !prime && replay===undefined
    seatTrauma.rumble=lift>.05 ? 0 : T.MathUtils.smoothstep(player.speed,12,45)*(track.id==='airport' ? .25 : 1)
    seatTrauma.update(dt,shaking)
    // A merged picture shakes with the harder-hit seat, gently: neither is thrown about by the other's hit.
    const trauma=pair && own.trauma>seatTrauma.trauma ? own : seatTrauma
    cam.fov+=trauma.fov
    // Rings and glides keep a level horizon. The bumper lens sits close to the nose.
    trauma.apply(cam,ride.level ? 0 : 1,(loop ? .5 : bumper ? .4 : 1)*(split?.live ? splitTune.shake+(1-splitTune.shake)*blend : 1))
    cam.updateProjectionMatrix()
    // Streaks follow speed and the settled boost, never in a replay or a
    // shader warm-up. Each lens advances its own phase at its driver's level.
    let streak=replay===undefined && !prime ? Math.max(chase.boost,T.MathUtils.smoothstep(player.speed,40,60)) : 0
    if(split) split.streaks[seat]=streak
    // One picture shows the streaks once, a little softer than the faster seat's.
    if(pair) streak=splitTune.streaks*Math.max(split!.streaks[0],streak)
    this.streaks?.update(cam,streak,dt,!!motion,prime,seat,split?.clipFrame(seat))
    if(!seat) {
      const {x,y,z,w}=cam.quaternion
      impacts.listen(cam.position.x,cam.position.y,cam.position.z,1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w))
      earAt(cam)
    }
    this.starLift?.update(cam,player.distance,prime ? undefined : live?.starLift,this.p.motion)
    this.driftKite?.update(cam,player.distance,prime ? undefined : live?.driftKite,this.p.motion)
    this.tern?.update(player.distance,race.time,prime ? undefined : live?.tern,this.p.motion)
    // Place the collected pins once the chase lens has settled for this
    // frame. Never consume pins in a shader warm-up or a replay.
    let flightNote=0
    const flight=seat ? split!.flight : this.flight
    const otherFlight=seat ? this.flight : split?.flight
    // A merged picture keeps both tallies, each to its own side.
    if(otherFlight && !pair)otherFlight.root.visible=false
    if(flight) flight.shift=pair || mode==='quiet' ? (seat ? 1 : -1) : 0
    if(flight) {
      if(!live || prime) flight.root.visible=false
      else if(flight.update(race,this.p.motion,bumper) && dt>0) flightNote=flight.chain.count
    }
    const shadowWindow=Shadows.raceWindow(activeGraphics().shader)
    // A merged picture centres the window on the pair, so both cars keep their shadows.
    const centre=pair ? (this.pairCentre ??= new T.Vector3()).copy(this.vehicles[0].root.position).add(this.vehicles[1].root.position).multiplyScalar(.5) : here
    this.shadows!.follow(centre.addScaledVector(f,shadowWindow.ahead),shadowWindow.radius,shadowWindow.normalBias)
    this.sky!.update(elapsed,cam,this.p.motion)
    if(this.rain) {
      this.rainTime=time-race.countdown
      this.rain.update(cam,nearby,this.rainTime,player.speed,this.p.motion,this.p.quality==='performance')
    }
    if(!prime && !bumper && replay===undefined && mode!=='quiet') {
      const focus=this.vehicles[seat].root.position, partner=pair ? this.vehicles[1-seat].root.position : undefined
      for(let i=0;i<this.vehicles.length;i++){
        // Never hide a player's car while the two views share or blend.
        if(i===seat || ((pair || blend<1) && i<2))continue
        const {root}=this.vehicles[i]
        const model=race.racers[seat && i===0 ? 1 : i].car
        const tall=hasTallCab(model)||model.id==='rover'
        if(root.visible && (blocksDriver(cam.position,focus,root.position,tall) || (partner && blocksDriver(cam.position,partner,root.position,tall)))) {
          root.visible=false
          this.obstructing.push(root)
        }
      }
    }
    let expose:Expose|undefined
    if(!split && replay===undefined && motion && this.p.quality!=='performance' &&
        (!this.shutterLimited || this.p.quality==='high') && (prime || chase.exposure>0)) {
      const shutter=this.shutter ??= new Shutter()
      // The 24 m strip continues well into the lens's peripheral blur.
      // Shorten the exposure there and ease it back over the apron.
      const runway=track.id==='airport' && activeGraphics().shader==='high' && !this.rain && !this.p.winter
        ?runwayBlend(track,player.distance%track.length):0
      expose=target=>shutter.draw(this.canvas,cam,driver,this.vehicles[0].root.position,player.speed,
        player.sideSpeed,chase.exposure*(1-.68*runway),bumper,tractor,prime,target)
    }
    try {
      if(mode==='quiet') {
        // Seat one's set-up ran; the merged picture is seat two's to draw.
        // The blast kit sorts seat one's next split frame from this lens.
        cam.updateMatrixWorld()
        this.powers?.blasts.lens(0,cam)
      } else if(split) {
        // The normal resolve and shutter own the full drawing buffer.
        // Render directly so neither pass reads or clears its neighbour.
        this.grid?.glow?.update(cam)
        split.aim(cam,seat)
        try {
          this.canvas.render(this.scene,cam)
        } finally {
          split.release(cam)
        }
      } else this.renderView(expose)
    } finally {
      // Restore photo mode, replays and the starting grid even on GPU loss.
      for(const root of this.obstructing)root.visible=true
      this.obstructing.length=0
    }
    if(!split && replay===undefined) this.adaptToLoad(dt)
    return flightNote
  }

  private hear(e:Readonly<Impact>) {
    // A seat's own contacts are painted at the contact patch by the spray.
    if(e.seat<0) this.spray?.burst(e)
    this.trauma?.hear(e,0,this.view.position)
    this.split?.trauma.hear(e,1,this.split.camera.position)
  }

  private adaptToLoad(dt:number) {
    if(!this.adaptive?.sample(dt,menuRefresh.hz)) return
    this.ratio = this.desiredRatio*this.adaptive.scale
    this.canvas.setPixelRatio(this.ratio)
  }
}
