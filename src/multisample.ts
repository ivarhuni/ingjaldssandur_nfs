import * as T from 'three'
import type { Moving } from './camera-motion'
import { activeGraphics, forceDrawingPixels } from './graphics'
import { benchSession, GpuTimer } from './gpu-timer'
import './hdr'
import { expectLate, laidOver, lateDrawing } from './late-light'
import { askDriver, halves, worldDrawing, worldTypes } from './light-formats'
import type { Focus } from './focus'
import { Picture, type Eye, type Seam } from './picture'

export type { Eye, Seam } from './picture'

// In Three r180 this flag selects the same tone mapping, output colour space,
// background and fog uniforms as the canvas. Ordinary targets force linear
// output and disable tone mapping, changing the sky and transparent layers.
export class DisplayTarget extends T.WebGLRenderTarget {
  readonly isXRRenderTarget = true
}

/**
 * The drawing the world goes into and the way from there to the screen: a
 * multisampled half-float target (hdr.ts), resolved once a frame and handed to
 * the passes in picture.ts.
 */
export class Multisample {
  readonly supported:readonly number[]
  readonly maxSamples:number
  private readonly limit:number
  private readonly size = new T.Vector2()
  private key = ''
  private target?:DisplayTarget
  private picture?:Picture
  // The passes of the last size, kept until their successors have linked.
  private retired?:Picture
  private actual = 0
  /** The most samples that were asked of the driver for it. */
  private most = 0
  private opened = false
  /** Behind the loading screen nobody sees the picture: one pixel of the world has every pipeline built.
   *  What finishes a picture is drawn when this says so. */
  glance?:()=>boolean
  // Bench mode only (sessionStorage sandur.bench=1): GPU spans and repeats.
  private timer?:GpuTimer
  private armed = false
  private repeats = 1

  constructor(private readonly renderer:T.WebGLRenderer) {
    askDriver(renderer)
    const gl = renderer.getContext() as WebGL2RenderingContext
    const counts = (format:number):Int32Array =>
      gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES) ?? new Int32Array()
    const colour = counts(halves ? gl.RGBA16F : gl.RGBA8), depth = counts(gl.DEPTH_COMPONENT24)
    const { maxSamples, maxTextureSize } = renderer.capabilities
    this.supported = [0,...[2,4,8].filter(n=>n<=maxSamples && colour.includes(n) && depth.includes(n))]
    this.maxSamples = this.supported[this.supported.length-1]
    this.limit = Math.min(maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
    const bench = benchSession()
    if(bench) this.startBench(bench.pixels,bench.gpu)
  }

  // Stage creates this before it listens for resize, so a forced pixel
  // count is in place for its first drawing scale.
  private startBench(pixels:number|undefined,gpu:boolean) {
    const r = this.renderer, shadows = r.shadowMap
    if(pixels) {
      forceDrawingPixels(pixels)
      globalThis.dispatchEvent?.(new Event('resize'))
    }
    const size = new T.Vector2()
    const timer = this.timer = gpu ? new GpuTimer(r.getContext() as WebGL2RenderingContext) : undefined
    Object.assign(globalThis,{sandurBench:{
      gpu:()=>timer?.read() ?? {},
      programs:()=>r.info.programs?.length ?? 0,
      info:()=>{
        r.getDrawingBufferSize(size)
        return {shader:activeGraphics().shader,samples:this.actual,width:size.x,height:size.y,timer:timer?.supported ?? false}
      },
      freezeShadows:(on:boolean)=>{ shadows.autoUpdate = !on },
      repeat:(k:number)=>{ this.repeats = Math.max(1,Math.floor(k) || 1) },
      reset:()=>timer?.reset(),
    }})
    if(!timer) return
    // WebGLRenderer calls the instance's render before every scene draw.
    // Only the armed world draw splits there; resolve quads pass through.
    const render = shadows.render
    shadows.render = (lights,scene,camera)=>{
      if(!this.armed) return render.call(shadows,lights,scene,camera)
      this.armed = false
      timer.begin('shadow')
      try {
        render.call(shadows,lights,scene,camera)
      } finally {
        timer.begin('main')
      }
    }
  }

  // The main span covers the world draw and the MSAA resolve after it.
  private world(scene:T.Scene,camera:T.Camera) {
    const r = this.renderer, timer = this.timer
    for(let i = 0; i<this.repeats; i++) {
      if(!timer) {
        r.render(scene,camera)
        continue
      }
      this.armed = true
      try {
        r.render(scene,camera)
      } finally {
        this.armed = false
        timer.end()
      }
    }
  }

  get samples() { return this.actual }

  /** Hands the passes to the driver before the first picture. */
  link(requested:0|2|4|8,stencil:boolean) {
    if(this.bind(requested,activeGraphics().shader==='high',stencil)) this.picture!.link(this.renderer)
    this.renderer.setRenderTarget(null)
  }
  /** What the next pictures will be asked for: whatever is drawn before the first of them can already match it.
   *  A drawing that stays for them keeps the samples its driver has really given it. */
  expect(requested:number) {
    const [most] = this.countsFor(requested)
    worldDrawing.samples = this.target && this.most===most ? this.actual : most
    expectLate(laidOver())
  }
  // Prefer the closest count at or below the request, then a plain target.
  private countsFor(requested:number) {
    return this.supported.filter(n=>n<=requested || (n===this.supported[1] && requested>0)).reverse()
  }

  private release() {
    if(this.picture) {
      this.retired?.dispose()
      this.picture.free()
      this.retired = this.picture
      this.picture = undefined
    }
    this.target?.dispose()
    this.target = undefined
    this.actual = 0
    // A room or a valley that comes next has one lens until it says otherwise.
    worldDrawing.stencil = false
  }
  /** Of the world only the first pixel, or all of it again. */
  private clip(corner:boolean) {
    const {target} = this
    if(!target) return
    target.viewport.set(0,0,target.width,target.height)
    target.scissor.set(0,0,corner ? 1 : target.width,corner ? 1 : target.height)
    target.scissorTest = corner
  }

  // Validate a new framebuffer once, before drawing the world. Cache failures
  // too, so an unsupported size never causes another allocation every frame.
  private bind(requested:number,relief:boolean,stencil:boolean) {
    const r = this.renderer
    const {x:w,y:h} = r.getDrawingBufferSize(this.size)
    const counts = this.countsFor(requested)
    const key = [w,h,counts[0],relief,stencil].join()
    if(this.key===key) {
      if(!this.target) return false
      r.setRenderTarget(this.target)
      worldDrawing.samples = this.actual
      worldDrawing.stencil = stencil
      return true
    }
    this.release()
    this.key = key
    this.most = counts[0]
    if(!w || !h || w>this.limit || h>this.limit) return false
    const gl = r.getContext() as WebGL2RenderingContext
    // Half floats hold light above display white. A driver without them still
    // gets the whole path, with highlights cut at white.
    for(const type of worldTypes()) for(const samples of counts) {
      // The passes that read depth write floats themselves.
      for(const deep of relief && type===T.HalfFloatType ? [true,false] : [false]) {
        const target = new DisplayTarget(w,h,{
          samples, type, format:T.RGBAFormat, internalFormat:type===T.HalfFloatType ? 'RGBA16F' : 'RGBA8',
          stencilBuffer:stencil, resolveDepthBuffer:deep, resolveStencilBuffer:false,
          depthTexture:deep ? stencil ? new T.DepthTexture(w,h,T.UnsignedInt248Type,undefined,undefined,undefined,undefined,undefined,undefined,T.DepthStencilFormat)
            : new T.DepthTexture(w,h,T.UnsignedIntType) : null,
          // The materials encode their light themselves (hdr.ts). An sRGB
          // texture would apply a second transfer on write.
          colorSpace:r.outputColorSpace as T.ColorSpace,
          minFilter:T.LinearFilter, magFilter:T.LinearFilter,
        })
        target.texture.name = 'The drawn light'
        try {
          r.setRenderTarget(target)
          if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE) {
            const actual = samples ? gl.getParameter(gl.SAMPLES) : 0
            // The passes after it draw into targets of their own.
            this.picture = new Picture(target,this.timer)
            if(this.picture.complete(r)) {
              r.setRenderTarget(target)
              this.actual = worldDrawing.samples = actual
              worldDrawing.stencil = stencil
              this.target = target
              return true
            }
          }
        } catch {
          // Failed allocation. Release any partial attachments before retrying.
        }
        this.picture?.dispose()
        this.picture = undefined
        r.setRenderTarget(null)
        target.dispose()
      }
    }
    return false
  }

  /**
   * Draw one lens over the whole frame and finish it. moving is asked for once
   * the world's matrices are current. stencil keeps the drawing a split race
   * shares with its warm-up, so its pipelines link behind the loading screen.
   */
  draw(scene:T.Scene,camera:T.Camera,requested:0|2|4|8,moving?:()=>Moving,stencil=false,focus?:Focus) {
    const r = this.renderer
    const lens = camera instanceof T.PerspectiveCamera ? camera : undefined
    this.timer?.frame()
    const bound = this.bind(requested,activeGraphics().shader==='high' && !!lens,stencil)
    lateDrawing(bound && this.picture!.late,scene)
    if(!bound) {
      this.world(scene,camera)
      return
    }
    const {glance} = this
    if(glance) {
      this.clip(true)
      r.setRenderTarget(this.target!)
    }
    try {
      this.world(scene,camera)
    } finally {
      if(glance) this.clip(false)
      r.setRenderTarget(null)
    }
    if(glance && !glance()) return
    this.finish(lens ? [{camera:lens,x:0,y:0,w:this.size.x,h:this.size.y,moving:moving?.(),focus}] : [])
  }

  /**
   * Start a frame made of several lenses on one world. Until close(), the target takes the
   * place of the canvas: place each lens with region() before it renders.
   */
  open(requested:0|2|4|8,stencil:boolean,scene:T.Scene) {
    this.timer?.frame()
    this.opened = this.bind(requested,activeGraphics().shader==='high',stencil)
    lateDrawing(this.opened && this.picture!.late,scene)
    return this.opened
  }
  /** Finish the frame: its lenses and the line between them. */
  close(eyes:readonly Eye[],seam?:Seam) {
    if(!this.opened) return
    this.opened = false
    const r = this.renderer
    this.clip(false)
    r.setRenderTarget(null)
    if(eyes.length) this.finish(eyes,seam)
  }

  /** The last finished picture once more, from what its passes still hold. False before the first one. */
  again() {
    const r = this.renderer, clear = r.autoClear
    if(!this.picture) return false
    r.setRenderTarget(null)
    r.autoClear = false
    try { return this.picture.again(r) } finally { r.autoClear = clear }
  }

  private finish(eyes:readonly Eye[],seam?:Seam) {
    // Count every pass alongside the main draw.
    const r = this.renderer, clear = r.autoClear, reset = r.info.autoReset
    const testing = r.getScissorTest?.() ?? false
    r.autoClear = r.info.autoReset = false
    try {
      for(let i = 0; i<this.repeats; i++) this.picture!.draw(r,eyes,seam)
    } finally {
      r.autoClear = clear
      r.info.autoReset = reset
      if(testing) r.setScissorTest(true)
    }
    this.retired?.dispose(true)
    this.retired = undefined
  }

  dispose() {
    if(!this.key) return
    this.release()
    this.retired?.dispose()
    this.retired = undefined
    this.key = ''
  }
}

/**
 * Give a lens its rectangle, in drawing-buffer pixels, wherever the frame is
 * being drawn. A target keeps its own viewport: Three goes back to it after
 * the shadow pass, so setting only the renderer's would not last.
 */
export function setRegion(r:T.WebGLRenderer,x:number,y:number,w:number,h:number,test=true) {
  const target = r.getRenderTarget?.()
  if(target) {
    target.viewport.set(x,y,w,h)
    target.scissor.set(x,y,w,h)
    target.scissorTest = test
    r.setRenderTarget(target)
    return
  }
  const scale = r.getPixelRatio()
  r.setScissorTest(test)
  r.setViewport(x/scale,y/scale,w/scale,h/scale)
  r.setScissor(x/scale,y/scale,w/scale,h/scale)
}
