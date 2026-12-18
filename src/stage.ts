import { makeJumpPose, stuntFrame } from './stunt-pose'
import { directCamera, landingLift, makeLens, makeRide, rideAt, type Lens, type Ride } from './set-piece-director'
import { PieceThumps } from './set-piece-cues'
import { stuntCourse } from './stunt-course'
import { activateGraphics, activeGraphics, drawingScale, graphics } from './graphics'
import { AdaptiveResolution, menuRefresh } from './adaptive-resolution'
import { Multisample } from './multisample'
import { setGrade } from './grade'
import { filterSurfaces } from './texture-filter'
import { fieldHorizon } from './field-horizon'
import { FieldLights } from './field-lights'
import { warmScene } from './warm-scene'
import * as T from 'three'
import { applySeason } from './season'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { hasTallCab, isTractor, makeTune } from './cars'
import { gridVapour } from './grid-vapour'
import { GridDetail, blocksDriver } from './grid-detail'
import { aimHeadlights } from './vehicle-light'
import { makeVehicle } from './vehicle'
import { fitRoadContact } from './road-contact'
import { applyReaction } from './reaction-pose'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { isDescent } from './descent'
import { DescentCamera } from './descent-camera'
import { Chase } from './chase'
import { CameraTrauma } from './camera-trauma'
import { ContactOnset, LandingOnset, impacts, type Impact } from './impact-events'
import { SpeedStreaks } from './speed-streaks'
import { SplitViews } from './split-views'
import { fieldLens } from './story-impacts'
import { withPlate } from './plates'
import { Shutter, type Expose } from './shutter'
import { makeGhostCar } from './ghost-car'
import type { LapGhost } from './lap-ghost'
import { Shadows } from './shadows'
import { makeWorkshop } from './workshop'
import { GarageInspection, type InspectionPart } from './garage-inspection'
import { rainLight } from './rain-light'
import { makeRain } from './rain'
import { applyRainFinish } from './rain-paint'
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

function dispose(root:T.Object3D, programs?: Set<T.Material>) {
  const resources = new Set<{dispose:()=>void}>()
  function collect(asset:unknown) {
    // Render targets own their attachments and release them with their framebuffer.
    if (asset instanceof T.Texture && !asset.isRenderTargetTexture) resources.add(asset)
  }
  root.traverse(obj => {
    if (obj instanceof T.InstancedMesh) resources.add(obj)
    if (obj instanceof T.Light && obj.shadow) resources.add(obj.shadow)
    if (!(obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line || obj instanceof T.Sprite)) return
    if (!(obj instanceof T.Sprite)) resources.add(obj.geometry)
    for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if(programs) programs.add(material)
      else resources.add(material)
      Object.values(material).forEach(collect)
      if(material instanceof T.ShaderMaterial) Object.values(material.uniforms).forEach(value=>collect(value.value))
    }
  })
  for (const resource of resources) {
    resource.dispose()
    // Kept materials are never drawn again. Release their canvas and
    // pixel data too, without mutating a source shared with another map.
    if(programs && resource instanceof T.Texture) resource.source = new T.Source(null)
  }
  root.removeFromParent()
}
const forward = new T.Vector3()
const up = new T.Vector3()
const rotation = new T.Matrix4()

/** One lens of a split field view: where it stands, what it looks at, its field of view. */
export type FieldLens = {eye:T.Vector3,target:T.Vector3,fov:number}

export class Stage {
  // Hold the first set of shader references for each of the four stops.
  // Buffers, maps, shadow targets and meshes still retire on every cut.
  private tourPrograms = new Set<T.Material>()
  // Three polls material properties until compileAsync settles. If the
  // driver backs out meanwhile, retire the materials after the last poll.
  private linking?:Set<T.Material>
  private visited = new Set<Track>()
  private tourTrack?: Track
  private canvas = new T.WebGLRenderer({antialias:false, powerPreference:'high-performance'})
  private readonly obstructing:T.Group[]=[]
  private readonly multisample = new Multisample(this.canvas)
  private readonly textureLimit = Math.max(1,this.canvas.capabilities.getMaxAnisotropy())
  private readonly renderLimit = Math.min(this.canvas.capabilities.maxTextureSize,
    this.canvas.getContext().getParameter(this.canvas.getContext().MAX_RENDERBUFFER_SIZE))
  private aa: 0 | 2 | 4 | 8 = 0
  private filtering = 1
  readonly view = new T.PerspectiveCamera(60,1,.11,6500)
  private scene = new T.Scene()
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
  private vehicles: (VehicleModel & {dust?:T.Uniform<number>, pool?:T.Object3D})[] = []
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
  private paintedRevision = -1
  get stale() {return this.still!=='none' && this.paintedRevision!==this.resizeCount}
  repaint() {
    if(!this.stale) return
    if(this.still==='split') this.drawSplit(this.stillFirst!,this.stillSecond!,0)
    else if(this.still==='race') this.drawRace(this.stillFirst!,0)
    else if(this.still==='field-pair') this.drawFieldPair(...this.stillPair!,0)
    else {
      this.landscapeView(this.stillEye!,this.stillTarget!,this.stillFov,0,this.stillSpeed)
      this.paintedRevision=this.resizeCount
    }
  }
  private adaptive?:AdaptiveResolution
  private mode:'off'|'garage'|'race'|'tour'|'field' = 'off'
  constructor(private host:HTMLElement, private p:Profile) {
    const r = this.canvas
    r.toneMapping = T.NeutralToneMapping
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
    this.aa = options.msaa
    this.filtering = Math.min(options.filter,this.textureLimit)
    this.adaptive = new AdaptiveResolution(this.p)
    if (this.mode !== 'off') filterSurfaces(this.scene,this.filtering)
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
    this.mode = 'off'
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
    if(nextStop && this.tourTrack && !this.visited.has(this.tourTrack)) {
      this.visited.add(this.tourTrack)
      dispose(this.scene,this.tourPrograms)
    } else dispose(this.scene,this.linking)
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
    this.reflected?.dispose()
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
  private landscape(track:Track, light:SkyLight, mode:'race'|'tour'|'field', rivals=false, winter=this.p.winter) {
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
    this.roadLights = mode==='race' ? new RoadLights() : undefined
    // The sea and the bodywork use the same sky exposure. Only the
    // coastal tour stop needs a probe of its own.
    if (mode==='race') this.reflected = valleyReflections(this.canvas,sky.root,track,rivals ? light : undefined, this.scene.environmentIntensity)
    else if (mode==='field') this.reflected=valleyReflections(this.canvas,sky.root,track,rivals?light:undefined,
      this.scene.environmentIntensity,fieldHorizon(track))
    else if (track.id==='saebol') this.tourSky = captureSky(this.canvas,sky.root)
    // The outdoor sky was already convolved for vehicle paint. Let the
    // valley's standard materials share that light instead of the workshop.
    if(this.reflected?.outdoor) {
      this.scene.environment=this.reflected.outdoor
      if(mode==='race') this.view.near=.32
      this.view.updateProjectionMatrix()
    }
    // Set up the final light counts and shadow mode before linking. Heading
    // straight into a race adds the headlights to the program variants.
    if(mode==='race') for (const beam of this.beams) {
      beam.intensity = light==='day' ? 4 : light==='sunset' ? 17 : light==='rain' ? 23 : 28
      this.scene.add(beam,beam.target)
    }
    this.shadows=new Shadows(this.canvas,this.scene,this.p,light,track,sky.clouds)
    const road = this.road = street.makeRoad(track,light,this.roadLights,mode==='race'?this.reflected:undefined)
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
    anchorLandscape(this.scene,this.world,farm)
    applySeason(this.scene,light,winter)
    filterSurfaces(this.scene,this.filtering)
    return farm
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
  // scene through two lenses, seat one in the top half. As in a split race,
  // each half renders straight to its own rows, so neither the resolve nor
  // the shutter reads or clears its neighbour; only the first pass advances
  // the shared clocks.
  drawFieldPair(top:FieldLens,bottom:FieldLens,dt:number,driver?:VehicleModel) {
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
    const testing=canvas.getScissorTest()
    const {width,height}=canvas.domElement, scale=canvas.getPixelRatio()
    const boundary=Math.floor(height/2)
    canvas.setScissorTest(true)
    try {
      for(const seat of [0,1] as const) {
        const lens=seat ? bottom : top
        const y=seat ? 0 : boundary, rows=seat ? boundary : height-boundary
        view.aspect=width/Math.max(1,rows)
        canvas.setViewport(0,y/scale,width/scale,rows/scale)
        canvas.setScissor(0,y/scale,width/scale,rows/scale)
        const elapsed=seat ? 0 : dt
        view.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(lens.fov/2))*Math.max(1,1.23/view.aspect)))
        view.position.copy(lens.eye)
        view.lookAt(lens.target)
        fieldLens.frame(view,elapsed,this.p.motion)
        view.updateProjectionMatrix()
        this.shadows!.follow(lens.target,Math.min(112,Math.max(26,lens.eye.distanceTo(lens.target)*.7)))
        this.sky!.update(elapsed,view,this.p.motion)
        this.rain?.update(view,this.fieldView?.nearby??this.vehicles,this.rainTime,0,this.p.motion,
          this.p.quality==='performance',this.fieldView?.origin)
        this.grid?.glow?.update(view)
        canvas.render(this.scene,view)
      }
    } finally {
      canvas.setViewport(viewport)
      canvas.setScissor(scissor)
      canvas.setScissorTest(testing)
      view.aspect=aspect
      view.updateProjectionMatrix()
    }
    this.still='field-pair'
    this.stillPair=[top,bottom]
    this.paintedRevision=this.resizeCount
    this.adaptToLoad(dt)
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
    this.canvas.getContext().flush()
  }
  drawTour(eye:T.Vector3,target:T.Vector3,fov:number,dt:number) {
    street.updateRoad(this.road!,dt,this.p.motion)
    updateWorld(this.world!,dt)
    this.landscapeView(eye,target,fov,dt)
  }
  start(race:Race,tune:Tune,reference?:LapGhost,light=this.p.light,parallel=false) {
    return this.startRace(race,tune,reference,light,parallel)
  }
  startSplit(first:Race,second:Race,tune:Tune,secondTune:Tune,secondPlate:string,light:SkyLight,parallel=false) {
    return this.startRace(first,tune,undefined,light,parallel,{second,secondTune,secondPlate})
  }
  private startRace(race:Race,tune:Tune,reference:LapGhost|undefined,light:SkyLight,parallel:boolean,
                    pair?:{second:Race,secondTune:Tune,secondPlate:string}) {
    const farm=this.landscape(race.track,light,'race',race.racers.length>1)
    if(pair) {
      this.split=new SplitViews(pair.second)
      this.split.camera.near=this.view.near
    }
    this.reference=reference
    if(light==='rain') {
      this.startRain()
    } else if(isDescent(race.track) || this.p.winter) {
      const winterGusts=this.p.winter && graphics(this.p).particles==='high'
      this.spindrift=makeSpindrift(race.track,light,winterGusts)
      this.scene.add(this.spindrift.root)
    }
    this.spray = makeSpray(race.track,light,this.p.motion,this.road!.pavement.stationHeights,this.p.winter)
    this.vapour = gridVapour(light)
    this.scene.add(this.spray.root,this.vapour.root)
    this.streaks = new SpeedStreaks()
    this.scene.add(this.streaks.mesh)
    if(isRacingTrack(race.track)) {
      this.stunts=stuntCourse(race.track,light,this.p.winter,race.items.competitive?'all':'none',this.reflected)
      this.scene.add(this.stunts.root)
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
      this.powers=new TrackPowers(race.track,light,this.p.winter)
      this.scene.add(this.powers.root)
    }
    // Link the rest of the landscape while the CPU builds the cars.
    this.shadows!.prepare(this.scene)
    this.canvas.compile(this.scene,this.view)
    this.canvas.getContext().flush()
    if(pair || race.racers.length===localGridSize) this.grid=new GridDetail(race,pair?.secondPlate)
    for(const [i,driver] of race.racers.entries()) {
      // Both players keep the full garage model even when sharing a car ID.
      const car = i===1 && pair
        ? withPlate(driver.car.id,this.grid!.plates[i],()=>makeVehicle(driver.car,pair.secondTune),'classic')
        : i && this.grid ? this.grid.rival(driver.car,i)
        : makeVehicle(driver.car, driver===race.player?tune:makeTune(driver.car))
      this.finishVehicle(car,light)
      const dust = fitRoadDust(car,race.track,this.road!.pavement.material.map!,!!this.rain,this.p.winter)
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
    return this.lineUp(race,farm,parallel)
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
  private lineUp(race:Race,farm?:T.Group,parallel=false) {
    // The render clock interpolates the moving chassis. Keep the live
    // inventory separate so the last frame of a replay can't restore it.
    this.liveRace=race
    this.road!.pavement.markGrid(race.racers)
    this.replaySide=0
    this.chase.reset()
    this.split?.chase.reset()
    // Film and geometry tools need a synchronous first frame. The game links
    // in parallel, which lets the loading screen paint during the link wait
    // only: the scene build before it and the prime draw after it still
    // block. On Apple Metal it shortens neither the start nor its first frames.
    if(farm && parallel && this.canvas.extensions.has('KHR_parallel_shader_compile'))
      return this.linkGrid(race)
    if(farm) this.canvas.compile(this.scene,this.view)
    this.primeGrid(race,!!farm)
  }
  private async linkGrid(race:Race) {
    const retired=this.linking=new Set<T.Material>()
    try {
      await this.canvas.compileAsync(this.scene,this.view)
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
    if(this.split)this.drawSplit(race,this.split.second,0)
    else this.drawRace(race,0)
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
  drawSplit(first:SceneState,second:SceneState,dt:number) {
    const split=this.split!
    // A finisher keeps their own arrival clock. The shared grid still
    // ages out completed opponents while the other driver finishes.
    split.time=Math.max(first.time,second.time)
    split.begin(this.canvas)
    try {
      split.frame(this.canvas,this.view,0)
      this.drawDriver(first,dt,0)
      split.frame(this.canvas,split.camera,1)
      this.drawDriver(second,dt,1)
    } finally {
      split.end(this.canvas)
    }
    this.still='split'
    this.stillFirst=first
    this.stillSecond=second
    this.paintedRevision=this.resizeCount
    this.adaptToLoad(dt)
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
  private drawDriver(race:SceneState,dt:number,seat:0|1,replay?:number,prime=false) {
    const {player,track} = race
    const split=this.split
    const cam = seat ? split!.camera : this.view
    // The second lens resamples position-dependent scenery at the same
    // instant. Only the first pass advances shared animation clocks.
    const elapsed=seat ? 0 : dt
    const time=split?.time ?? race.time
    const tractor = hasTallCab(player.car)
    this.reflected?.update(player.distance)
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
      if(car.dust) car.dust.value = dustLoad(r.distance)
      const frame = i ? track.at(r.distance,this.rival) : track.at(r.distance,this.cameraLane)
      const elevated = !!this.stunts && stuntFrame(track,r.distance,r.lateral,r.speed,frame,this.jump)
      if (!i && elevated) {
        lift=this.jump.lift
        pitch=this.jump.pitch
      }
      if(split && i===1) {
        split.lift=elevated ? this.jump.lift : 0
        split.pitch=elevated ? this.jump.pitch : 0
      }
      car.root.position.copy(frame.position).addScaledVector(frame.right,r.lateral)
      up.crossVectors(frame.right,frame.forward).normalize()
      car.root.position.addScaledVector(up,.013)
      forward.copy(frame.forward).negate()
      car.root.quaternion.setFromRotationMatrix(rotation.makeBasis(frame.right,up,forward))
      car.root.rotateY(-r.yaw)
      const twist = applyReaction(car.root,r.reaction,r.react,r,track,i,this.p.motion,elevated) || elevated ? 0 : fitRoadContact(car.root,track,frame,r)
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
    const nearby=this.grid?.follow(this.vehicles,undefined,prime,seat) ?? this.vehicles
    this.roadLights?.update(nearby)
    this.reflected?.updatePack(nearby)
    street.setStartLights(this.road!,race.countdown)
    street.updateRoad(this.road!,elapsed,this.p.motion,player.distance)
    if(this.feathers) {
      this.feathers.mesh.visible=!!live?.formation
      this.feathers.update(player.distance,this.p.motion ? live?.formation : undefined)
    }
    updateWorld(this.world!,elapsed,this.p.motion,player.distance,live)
    if(prime) this.grid?.lineUp(this.vehicles)
    if(!seat) {
      const launch=this.grid?.vapour(race)
      this.vapour!.update(dt,launch??race,this.grid?.outlets??this.vehicles,this.p.motion)
      const emitters=split ? split.emitters(nearby,this.vehicles[1]) : nearby
      // The interpolated view carries no surface; the live races name it.
      this.spray!.update(dt,race,this.p.motion,this.vehicles,emitters,live?.impactKind,live ? split?.second.impactKind : undefined)
    }
    // Racers this lens hides carry nothing drawn either (the P2 pass swaps
    // the first two racers against the vehicles).
    let hidden=0
    for(let i=0;i<race.racers.length&&i<31;i++) if(!this.vehicles[seat&&i<2?1-i:i]?.root.visible) hidden|=1<<i
    this.stunts?.update(elapsed,race,this.p.motion,bumper,this.ghost?.distance,this.ghost?.lateral,hidden)
    this.spindrift?.update(player.distance,elapsed,this.p.motion,player.speed)
    if(live) this.trainingArt?.update(live,this.p.motion)
    if(this.powers) {
      if(live)this.powers.update(live,race,this.p.motion,prime,bumper)
      else this.powers.root.visible=false
    }
    const {forward:f,right,position} = driver
    const here = this.here.copy(position).addScaledVector(right,player.lateral)
    // Follow the car's height through the vault, without pitching the chase
    // lens into the sky. On the ring the horizon stays fixed to the valley.
    if (loop) here.copy(this.vehicles[seat].root.position)
    else here.y+=lift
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
    const follow = wide?10.3:tractor?8.65:6.55
    const intro = bumper ? 0 : motion*T.MathUtils.smootherstep(race.countdown,.4,3)
    // Keep the lens half a metre behind the nose at contact. The normal
    // car mount would put it inside the vehicle ahead of the motorcycle.
    const circuitBumper = bumper && !isDescent(track)
    const reach = circuitBumper ? Math.min(1.73,player.halfLength-.5) : 1.73
    const rider = circuitBumper && player.car.id==='motorbike'
    const back = bumper ? -reach : follow-intro*.75+chase.back
    const rover = player.car.id==='rover' || player.car.id==='toggi'
    // The arcade bumper view sits just above the helmet crown. At close
    // contact the wagon stays in the lower frame with the road above it.
    const height = bumper ? (rider ? 1.70 : 1.2)
      : (wide?(tractor?4.95:rover?4.6:4.16):tractor?4:rover?3.55:2.68)+chase.height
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
      cam.lookAt(target)
    }
    cam.rotateZ(chase.bank)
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
    const trauma=seat ? split!.trauma : own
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
    trauma.rumble=lift>.05 ? 0 : T.MathUtils.smoothstep(player.speed,12,45)*(track.id==='airport' ? .25 : 1)
    trauma.update(dt,shaking)
    cam.fov+=trauma.fov
    // Rings and glides keep a level horizon. The bumper lens sits close to the nose.
    trauma.apply(cam,ride.level ? 0 : 1,loop ? .5 : bumper ? .4 : 1)
    cam.updateProjectionMatrix()
    // Streaks follow speed and the settled boost, never in a replay or a
    // shader warm-up. Each lens advances its own phase at its driver's level.
    this.streaks?.update(cam,replay===undefined && !prime ? Math.max(chase.boost,T.MathUtils.smoothstep(player.speed,40,60)) : 0,
      dt,!!motion,prime,seat)
    if(!seat) {
      const {x,y,z,w}=cam.quaternion
      impacts.listen(cam.position.x,cam.position.y,cam.position.z,1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w))
    }
    this.starLift?.update(cam,player.distance,prime ? undefined : live?.starLift,this.p.motion)
    this.driftKite?.update(cam,player.distance,prime ? undefined : live?.driftKite,this.p.motion)
    this.tern?.update(player.distance,race.time,prime ? undefined : live?.tern,this.p.motion)
    // Place the collected pins once the chase lens has settled for this
    // frame. Never consume pins in a shader warm-up or a replay.
    let flightNote=0
    const flight=seat ? split!.flight : this.flight
    const otherFlight=seat ? this.flight : split?.flight
    if(otherFlight)otherFlight.root.visible=false
    if(flight) {
      if(!live || prime) flight.root.visible=false
      else if(flight.update(race,this.p.motion,bumper) && dt>0) flightNote=flight.chain.count
    }
    const shadowWindow=Shadows.raceWindow(activeGraphics().shader)
    this.shadows!.follow(here.addScaledVector(f,shadowWindow.ahead),shadowWindow.radius,shadowWindow.normalBias)
    this.sky!.update(elapsed,cam,this.p.motion)
    if(this.rain) {
      this.rainTime=time-race.countdown
      this.rain.update(cam,nearby,this.rainTime,player.speed,this.p.motion,this.p.quality==='performance')
    }
    if(!prime && !bumper && replay===undefined) {
      const focus=this.vehicles[seat].root.position
      for(let i=0;i<this.vehicles.length;i++){
        if(i===seat)continue
        const {root}=this.vehicles[i]
        const model=race.racers[seat && i===0 ? 1 : i].car
        if(root.visible && blocksDriver(cam.position,focus,root.position,hasTallCab(model)||model.id==='rover')) {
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
      if(split) {
        // The normal resolve and shutter own the full drawing buffer.
        // Render directly so neither pass reads or clears its neighbour.
        this.grid?.glow?.update(cam)
        this.canvas.render(this.scene,cam)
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
