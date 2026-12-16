import { PerspectiveCamera, Vector4, type WebGLRenderer } from 'three'
import { CameraTrauma } from './camera-trauma'
import { Chase } from './chase'
import type { FlightPrizeArt } from './flight-prize-art'
import type { Race } from './race'
import type { VehicleModel } from './types'

// The two chase lenses share a scene and a drawing buffer. Keep the second
// spring, camera-attached tally and jump pose independent of the first.
export class SplitViews {
  readonly camera = new PerspectiveCamera(60,1,.11,6500)
  readonly chase = new Chase()
  readonly trauma = new CameraTrauma(2)
  flight?:FlightPrizeArt
  time=0
  lift=0
  pitch=0
  private readonly spray:VehicleModel[]=[]
  private readonly viewport=new Vector4()
  private readonly scissor=new Vector4()
  private testing=false

  constructor(readonly second:Race) {}

  // Particle history is indexed by the physical grid, never by camera order.
  // A distant second car must keep its tyres working outside P1's lamp pack.
  emitters(nearby:readonly VehicleModel[],second:VehicleModel) {
    if(nearby.includes(second))return nearby
    this.spray.length=0
    for(const car of nearby)this.spray.push(car)
    this.spray.push(second)
    return this.spray
  }

  begin(renderer:WebGLRenderer) {
    renderer.getViewport(this.viewport)
    renderer.getScissor(this.scissor)
    this.testing=renderer.getScissorTest()
    renderer.setScissorTest(true)
  }

  frame(renderer:WebGLRenderer,camera:PerspectiveCamera,seat:0|1) {
    // Split after rounding to device pixels. Otherwise fractional DPR and
    // odd heights leave a stale row or let P2's depth clear reach P1.
    const {width,height}=renderer.domElement
    const scale=renderer.getPixelRatio()
    const boundary=Math.floor(height/2)
    const y=seat===0?boundary:0
    const rows=seat===0?height-boundary:boundary
    camera.aspect=width/Math.max(1,rows)
    renderer.setViewport(0,y/scale,width/scale,rows/scale)
    renderer.setScissor(0,y/scale,width/scale,rows/scale)
  }

  end(renderer:WebGLRenderer) {
    renderer.setViewport(this.viewport)
    renderer.setScissor(this.scissor)
    renderer.setScissorTest(this.testing)
  }
}
