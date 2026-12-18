import { activeGraphics, forceDrawingPixels } from './graphics'
import { benchSession, GpuTimer } from './gpu-timer'
import { gradeShader, gradeUniforms } from './grade'
import { OpticalGlow } from './optical-glow'
import type { Expose } from './shutter'
import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

// In Three r180 this flag selects the same tone mapping, output colour space,
// background and fog uniforms as the canvas. Ordinary targets force linear
// output and disable tone mapping, changing the sky and transparent layers.
class DisplayTarget extends T.WebGLRenderTarget {
  readonly isXRRenderTarget = true
}

export class Multisample {
  readonly supported:readonly number[]
  readonly maxSamples:number
  private readonly limit:number
  private readonly size = new T.Vector2()
  private preferred = 0
  private wantsDepth = false
  private target?:DisplayTarget
  private actual = 0
  private readonly colour = new T.Uniform<T.Texture|null>(null)
  private glow?:OpticalGlow
  // Bench mode only (sessionStorage sandur.bench=1): GPU spans and repeats.
  private timer?:GpuTimer
  private armed = false
  private repeats = 1
  private readonly copy = new FullScreenQuad(new T.ShaderMaterial({
    uniforms:{colour:this.colour,...gradeUniforms}, depthWrite:false, depthTest:false,
    toneMapped:false, blending:T.NoBlending,
    vertexShader:'void main() { gl_Position = vec4(position, 1.); }',
    fragmentShader:`
      uniform sampler2D colour;
      ${gradeShader}
      void main() {
        vec4 c = texelFetch(colour, ivec2(gl_FragCoord.xy), 0);
        gl_FragColor = vec4(gradePixel(c.rgb), c.a);
      }
    `,
  }))

  constructor(private readonly renderer:T.WebGLRenderer) {
    const gl = renderer.getContext() as WebGL2RenderingContext
    const counts = (format:number):Int32Array =>
      gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES) ?? new Int32Array()
    const colour = counts(gl.RGBA8), depth = counts(gl.DEPTH_COMPONENT24)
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

  private releaseTarget() {
    this.glow?.dispose()
    this.glow=undefined
    this.target?.dispose()
    this.target = undefined
    this.colour.value = null
    this.actual = 0
  }

  // Validate a new framebuffer once, before drawing the world. Cache failures
  // too, so an unsupported size never causes another allocation every frame.
  private bind(requested:number,depth:boolean) {
    const r = this.renderer
    // Prefer the closest count at or below the request. Some drivers offer
    // just 4x, including for a 2x request. Reuse the buffer in that case.
    let i = this.supported.length-1
    while(i>1 && this.supported[i]>requested) i--
    const {x,y} = this.size
    const {x:w,y:h} = r.getDrawingBufferSize(this.size)
    if(this.wantsDepth===depth && this.preferred===this.supported[i] && w===x && h===y) {
      if(this.target) r.setRenderTarget(this.target)
      return
    }
    this.releaseTarget()
    this.preferred = this.supported[i]
    this.wantsDepth = depth
    if(!w || !h || w>this.limit || h>this.limit) return
    const gl = r.getContext() as WebGL2RenderingContext
    // Prefer full coverage without contact shade over dropping a sample
    // count when the driver cannot resolve the colour/depth pair.
    const options = depth ? [true,false] : [false]
    // High perspective views use fractional shutter taps even if the
    // depth attachment fails. Integer texelFetch reads remain exact.
    const filter=depth ? T.LinearFilter : T.NearestFilter
    for(; i>0; i--) {
      for (const resolveDepthBuffer of options) {
        const samples = this.supported[i]
        // Both colour buffers store display-encoded bytes. An sRGB texture would
        // apply a second transfer on write and decode them during the copy.
        const target = new DisplayTarget(w,h,{
          samples, resolveDepthBuffer, internalFormat:'RGBA8',
          depthTexture:resolveDepthBuffer ? new T.DepthTexture(w,h,T.UnsignedIntType) : null,
          colorSpace:r.outputColorSpace as T.ColorSpace,
          minFilter:filter, magFilter:filter,
        })
        try {
          r.setRenderTarget(target)
          if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE) {
            this.actual = gl.getParameter(gl.SAMPLES)
          }
        } catch {
          // Failed allocation. Release any partial attachments before retrying.
        }
        if(this.actual>=2) {
          this.target = target
          this.colour.value = target.texture
          return
        }
        this.actual = 0
        r.setRenderTarget(null)
        target.dispose()
      }
    }
  }

  draw(scene:T.Scene,camera:T.Camera,requested:0|2|4|8,expose?:Expose) {
    const r = this.renderer
    const high=activeGraphics().shader==='high'
    const lens=camera instanceof T.PerspectiveCamera ? camera : undefined
    this.timer?.frame()
    if(requested && this.maxSamples) this.bind(requested,high && !!lens)
    else this.dispose()
    if(!this.target) {
      this.world(scene,camera)
      expose?.()
      return
    }
    try {
      this.world(scene,camera)
    } finally {
      r.setRenderTarget(null)
    }
    // High reuses the resolved colour for the shutter. Other tiers expose
    // the finished canvas. Count every pass alongside the main draw.
    const clear = r.autoClear, reset = r.info.autoReset
    r.autoClear = r.info.autoReset = false
    try {
      if(high) {
        this.glow??=new OpticalGlow(this.colour,this.target.depthTexture,this.timer)
        for(let i = 0; i<this.repeats; i++)
          this.glow.draw(r,this.target.width,this.target.height,lens,lens ? expose : undefined)
      } else {
        // Shader detail can change without resizing the multisample target.
        this.glow?.dispose()
        this.glow=undefined
        for(let i = 0; i<this.repeats; i++) this.copy.render(r)
      }
    } finally {
      r.autoClear = clear
      r.info.autoReset = reset
    }
    if(!high || !lens) expose?.()
  }

  dispose() {
    if(!this.preferred) return
    this.releaseTarget()
    this.preferred = 0
    this.copy.material.dispose()
    this.copy.dispose()
  }
}
