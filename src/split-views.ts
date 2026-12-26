import * as T from 'three'
import { CameraTrauma } from './camera-trauma'
import { Chase } from './chase'
import type { FlightPrizeArt } from './flight-prize-art'
import { setRegion } from './multisample'
import type { Race } from './race'
import type { VehicleModel } from './types'
import { SharedRig, SplitPlanner, anchorPercent, clipFrame, halves, maskPolygon, region, seam, shifted, type Box, type Region, type SeatSample, type SplitChoice, type SplitFrame } from './split-layout'
import { makeRide } from './set-piece-director'

// Seat two's region written into the stencil: a fan of at most five
// vertices in normalised device coordinates, drawn through an identity lens.
function makeFan() {
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(15),3))
  geometry.setIndex([0,1,2,0,2,3,0,3,4])
  const material=new T.MeshBasicMaterial({colorWrite:false,depthTest:false,depthWrite:false,
    stencilWrite:true,stencilFunc:T.AlwaysStencilFunc,stencilRef:1,stencilZPass:T.ReplaceStencilOp})
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  const scene=new T.Scene()
  scene.add(mesh)
  const camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
  return {scene,camera,mesh,geometry}
}

/**
 * The stencil path every two-picture frame shares (races and Karmageddon):
 * one clear, seat two's side of the divider written as 1, then each pass
 * locked to its own seat's value.
 */
export class SplitStencil {
  private fan?:ReturnType<typeof makeFan>
  private locked=false

  /**
   * One clear for the whole frame, then seat two's region written as 1 in
   * the stencil. No clear between the passes: glClear ignores the stencil
   * test, and a fragment that fails the test writes no depth either.
   */
  mask(renderer:T.WebGLRenderer, angle:number, left=0) {
    const {width,height}=renderer.domElement, room=(width-left)/width
    renderer.autoClear=false
    setRegion(renderer,0,0,width,height,false)
    renderer.clear(true,true,true)
    const fan=this.fan ??= makeFan()
    const points=maskPolygon(width-left,height,angle)
    const position=fan.geometry.getAttribute('position') as T.BufferAttribute
    for(let i=0;i<5;i++) {
      const [x,y]=points[Math.min(i,points.length-1)]
      position.setXYZ(i,1-(1-x)*room,y,-1)
    }
    position.needsUpdate=true
    renderer.render(fan.scene,fan.camera)
  }

  /**
   * Each pass draws only where the stencil holds its seat. Set KEEP before
   * locking, as MaskPass does: setOp is not guarded by the lock, and the
   * fan's REPLACE would otherwise let seat one's pass overwrite seat two's 1s.
   */
  lock(renderer:T.WebGLRenderer, seat:0|1) {
    const stencil=renderer.state.buffers.stencil
    if(this.locked) stencil.setLocked(false)
    stencil.setTest(true)
    stencil.setFunc(T.EqualStencilFunc,seat,0xff)
    stencil.setOp(T.KeepStencilOp,T.KeepStencilOp,T.KeepStencilOp)
    stencil.setLocked(true)
    this.locked=true
  }

  unlock(renderer:T.WebGLRenderer) {
    if(!this.locked) return
    const stencil=renderer.state.buffers.stencil
    stencil.setLocked(false)
    stencil.setTest(false)
    this.locked=false
  }

  dispose() {
    this.fan?.geometry.dispose()
    this.fan?.mesh.material.dispose()
    this.fan=undefined
  }
}

// The two chase lenses share a scene and a drawing buffer. Keep the second
// spring, camera-attached tally and jump pose independent of the first.
export class SplitViews {
  readonly camera = new T.PerspectiveCamera(60,1,.11,6500)
  readonly chase = new Chase()
  readonly trauma = new CameraTrauma(2)
  flight?:FlightPrizeArt
  time=0
  lift=0
  pitch=0
  /** Each seat's jump lift last frame, for the shared camera. */
  readonly lifts=[0,0]
  /** Each seat's streak level last frame; a merged frame shows the larger. */
  readonly streaks=[0,0]
  private readonly spray:VehicleModel[]=[]
  private readonly viewport=new T.Vector4()
  private readonly scissor=new T.Vector4()
  private testing=false
  private autoClear=true
  private readonly aimed:T.PerspectiveCamera[]=[]
  /** The rectangle each seat drew into last, in drawing-buffer pixels. */
  readonly boxes:[Box,Box]=[[0,0,1,1],[0,0,1,1]]
  private readonly stencilPath=new SplitStencil()
  private readonly blendTarget=new T.Vector3()
  /** The context has a stencil buffer: without one, dynamic draws as side by side. */
  stencil=false
  /** A track whose own camera cannot be shared (descents): dynamic draws as side by side. */
  fixed=false
  /** Dynamic is drawing this frame. */
  live=false
  /** Drawing-buffer pixels at the left where nobody's picture is: a menu lies over them. */
  left=0
  readonly planner=new SplitPlanner()
  readonly rig=new SharedRig()
  /** The shared camera's pose this frame, and its full-screen field of view. */
  readonly shared={eye:new T.Vector3(),target:new T.Vector3(),fov:59}
  /** The rear car's distance: a merged picture samples the scenery there. */
  rearDistance=0
  /** The planner's own side-view lookahead (never the stage's per-pass ride). */
  readonly ride=makeRide()
  private regions:[Region,Region]=[region(2,2,0,1,0),region(2,2,0,1,1)]
  /** What the last dynamic frame drew, for the HUD. */
  frameState?:SplitFrame

  constructor(readonly second:Race, public choice:SplitChoice='side') {}

  /** A layout changed from the pause menu: the next frame cuts the new rectangles. */
  setChoice(choice:SplitChoice) {
    this.choice=choice
    this.reset()
  }

  /** Prime or retry: the first live frame picks its state from the gap. */
  reset() {
    this.planner.reset()
    this.rig.reset()
    this.frameState=undefined
  }

  /** This frame's blend: 0 merged, 1 split (a warm frame is fully split). */
  w=1
  /** Both seats share one picture this frame: one scene pass, one shadow pass. */
  get merged() { return this.live && this.w===0 }

  // Particle history is indexed by the physical grid, never by camera order.
  // A distant second car must keep its tyres working outside P1's lamp pack.
  emitters(nearby:readonly VehicleModel[],second:VehicleModel) {
    if(nearby.includes(second))return nearby
    this.spray.length=0
    for(const car of nearby)this.spray.push(car)
    this.spray.push(second)
    return this.spray
  }

  /** The planner's step and both regions; no GL. warm forces one full split at rest. */
  plan(a:SeatSample,b:SeatSample,length:number,dt:number,renderer:T.WebGLRenderer,warm=false) {
    const {width:whole,height}=renderer.domElement, {left}=this, width=whole-left
    if(!warm) this.planner.step(a,b,length,dt,width,height)
    const {w,angle,state}=warm ? {w:1,angle:0,state:'split' as const} : this.planner
    this.w=w
    this.regions=[region(width,height,angle,w,0),region(width,height,angle,w,1)]
    this.frameState={choice:this.choice,state,w,angle,
      anchors:[0,1].map(seat=>{
        const {x,y}=anchorPercent(this.regions[seat],width,height)
        return {x:(100*left+x*width)/whole,y}
      }) as SplitFrame['anchors']}
  }

  /** Clip-space map for art authored in clip space (the speed streaks). */
  clipFrame(seat:0|1) { return this.live ? clipFrame(this.regions[seat]) : undefined }

  begin(renderer:T.WebGLRenderer) {
    renderer.getViewport(this.viewport)
    renderer.getScissor(this.scissor)
    this.testing=renderer.getScissorTest()
    this.autoClear=renderer.autoClear
  }

  /** The frame's one clear and seat two's region in the stencil (SplitStencil.mask). */
  mask(renderer:T.WebGLRenderer) {
    this.stencilPath.mask(renderer,this.live ? this.frameState?.angle ?? 0 : 0,this.left)
  }

  frame(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,seat:0|1) {
    // Every layout splits after rounding to device pixels (split-layout.ts).
    const {width,height}=renderer.domElement, {left}=this
    const r=this.live ? this.regions[seat] : undefined
    const [inset,y,cols,rows]=r ? r.box : halves(this.choice,width-left,height,seat), x=left+inset
    this.boxes[seat]=[x,y,cols,rows]
    camera.aspect=r ? r.aspect : cols/Math.max(1,rows)
    setRegion(renderer,x,y,cols,rows)
    if(!r || this.merged) return
    this.stencilPath.lock(renderer,seat)
  }

  /** The line between the two pictures this frame, for the passes that finish it. */
  seam(renderer:T.WebGLRenderer) {
    const {width,height}=renderer.domElement
    return shifted(seam(this.choice,width-this.left,height,this.live ? this.frameState?.angle : 0),this.left)
  }

  /** Ease one seat's own pose towards the shared camera by 1 - w. Before the bank roll. */
  blend(camera:T.PerspectiveCamera,target:T.Vector3) {
    const w=this.w, s=this.shared
    camera.position.lerpVectors(s.eye,camera.position,w)
    this.blendTarget.lerpVectors(s.target,target,w)
    camera.fov=s.fov+(camera.fov-s.fov)*w
    camera.lookAt(this.blendTarget)
  }

  /** The region's off-axis frustum, until the frame is finished. */
  aim(camera:T.PerspectiveCamera,seat:0|1) {
    const o=this.live ? this.regions[seat].offset : undefined
    if(!o) return
    camera.setViewOffset(o.fullWidth,o.fullHeight,o.x,o.y,o.width,o.height)
    this.aimed.push(camera)
  }

  release() {
    for(const camera of this.aimed.splice(0)) camera.clearViewOffset()
  }

  /** The race is over. */
  dispose() { this.stencilPath.dispose() }

  /** Every pass after the second picture covers the whole frame again. */
  unlock(renderer:T.WebGLRenderer) {
    this.stencilPath.unlock(renderer)
    renderer.autoClear=this.autoClear
  }

  end(renderer:T.WebGLRenderer) {
    this.unlock(renderer)
    renderer.setViewport(this.viewport)
    renderer.setScissor(this.scissor)
    renderer.setScissorTest(this.testing)
  }
}
