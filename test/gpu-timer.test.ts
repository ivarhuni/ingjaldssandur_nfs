import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, drawingScale, forceDrawingPixels } from '../src/graphics'
import { GpuTimer, type GpuSpan } from '../src/gpu-timer'
import { Multisample } from '../src/multisample'

type Query = { id:number, start:number, ns:number, ended:boolean, ready:boolean, reads:number }

// A WebGL2 context with EXT_disjoint_timer_query_webgl2. Each query measures
// the fake clock between beginQuery and endQuery, in nanoseconds.
function timerContext(supported=true) {
  const ext = { TIME_ELAPSED_EXT:0x88bf, GPU_DISJOINT_EXT:0x8fbb }
  const queries:Query[] = []
  const gl = {
    QUERY_RESULT:0x8866, QUERY_RESULT_AVAILABLE:0x8867,
    clock:0, disjoint:false, autoReady:true, active:null as Query|null, resultReads:0,
    getExtension(name:string) { return supported && name==='EXT_disjoint_timer_query_webgl2' ? ext : null },
    createQuery() {
      const q:Query = { id:queries.length, start:0, ns:0, ended:false, ready:false, reads:0 }
      queries.push(q)
      return q
    },
    beginQuery(target:number,q:Query) {
      assert.equal(target,ext.TIME_ELAPSED_EXT)
      assert.equal(this.active,null,'timer queries never nest')
      assert.ok(!q.ended || q.ready,'a query is reused only after its result is available')
      Object.assign(q,{ start:this.clock, ended:false, ready:false })
      this.active = q
    },
    endQuery(target:number) {
      assert.equal(target,ext.TIME_ELAPSED_EXT)
      const q = this.active!
      assert.ok(q,'endQuery needs an active query')
      q.ns = (this.clock-q.start)*1e6
      q.ended = true
      q.ready = this.autoReady
      this.active = null
    },
    getQueryParameter(q:Query,name:number) {
      if(name===this.QUERY_RESULT_AVAILABLE) return q.ready
      assert.equal(name,this.QUERY_RESULT)
      assert.ok(q.ready,'results are read only once available')
      this.resultReads++
      return q.ns
    },
    getParameter(name:number) {
      assert.equal(name,ext.GPU_DISJOINT_EXT)
      const value = this.disjoint
      this.disjoint = false
      return value
    },
    release() { for(const q of queries) if(q.ended) q.ready=true },
  }
  return { gl, queries }
}
const timer = (gl:unknown) => new GpuTimer(gl as WebGL2RenderingContext)
function span(t:GpuTimer, gl:{clock:number}, name:GpuSpan, ms:number) {
  t.begin(name)
  gl.clock += ms
  t.end()
}
const flush = (t:GpuTimer, frames=4) => { for(let i=0;i<frames;i++) t.frame() }

test('without the timer extension every call is inert', () => {
  const { gl, queries } = timerContext(false)
  const t = timer(gl)
  assert.equal(t.supported,false)
  span(t,gl,'main',3)
  flush(t)
  assert.deepEqual(t.read(),{})
  assert.equal(queries.length,0)
})

test('spans never nest: a new span ends the open one first', () => {
  const { gl } = timerContext()
  const t = timer(gl)
  t.begin('shadow')
  gl.clock += 2
  t.begin('main')
  gl.clock += 5
  t.end()
  t.end()
  t.frame()
  flush(t)
  const spans = t.read()
  assert.deepEqual(spans.shadow,{ p50:2, p95:2, n:1 })
  assert.deepEqual(spans.main,{ p50:5, p95:5, n:1 })
})

test('results are read two frames late and attributed to the span and frame that issued them', () => {
  const { gl } = timerContext()
  gl.autoReady = false
  const t = timer(gl)
  span(t,gl,'shadow',2)
  span(t,gl,'main',5)
  t.frame()
  gl.release()
  span(t,gl,'main',7)
  t.frame()
  // Available or not, nothing is read before the second frame boundary.
  assert.equal(gl.resultReads,0)
  // Hold the second frame's result back for several frames.
  for(let i=0;i<5;i++) t.frame()
  assert.equal(gl.resultReads,2)
  assert.deepEqual(t.read(),{ shadow:{ p50:2, p95:2, n:1 }, main:{ p50:5, p95:5, n:1 } })
  gl.release()
  t.frame()
  // The same nearest-rank percentiles as the frame-interval benchmark.
  assert.deepEqual(t.read().main,{ p50:7, p95:7, n:2 })
})

test('several spans of one name in a frame add up to one sample', () => {
  const { gl } = timerContext()
  const t = timer(gl)
  span(t,gl,'main',3)
  span(t,gl,'present',1)
  span(t,gl,'main',4)
  t.frame()
  flush(t)
  assert.deepEqual(t.read(),{ main:{ p50:7, p95:7, n:1 }, present:{ p50:1, p95:1, n:1 } })
})

test('percentiles cover every recorded frame', () => {
  const { gl } = timerContext()
  const t = timer(gl)
  for(let ms=1; ms<=100; ms++) {
    span(t,gl,'gather',ms)
    t.frame()
  }
  flush(t)
  assert.deepEqual(t.read().gather,{ p50:51, p95:96, n:100 })
})

test('a disjoint event discards every frame still in flight', () => {
  const { gl } = timerContext()
  const t = timer(gl)
  for(let f=0; f<10; f++) {
    span(t,gl,'main',1)
    // In flight when the flag is seen: this frame and the two before it.
    if(f===5) gl.disjoint = true
    t.frame()
  }
  flush(t)
  assert.equal(t.read().main?.n,7)
})

test('reset clears samples and drops results still in flight', () => {
  const { gl } = timerContext()
  const t = timer(gl)
  for(let f=0; f<4; f++) { span(t,gl,'contact',2); t.frame() }
  t.reset()
  flush(t)
  assert.deepEqual(t.read(),{})
  span(t,gl,'contact',3)
  t.frame()
  flush(t)
  assert.deepEqual(t.read().contact,{ p50:3, p95:3, n:1 })
})

test('the query pool stops growing after warm-up, even when results lag', () => {
  const { gl, queries } = timerContext()
  gl.autoReady = false
  const t = timer(gl)
  assert.ok(queries.length>=16,'at least 16 queries up front')
  const spans:GpuSpan[] = ['shadow','main','contact','gather','present']
  const frame = (f:number) => {
    for(const s of spans) span(t,gl,s,1)
    t.frame()
    // The GPU finishes each frame three frames after it was issued.
    if(f%3===2) gl.release()
  }
  for(let f=0; f<30; f++) frame(f)
  const warm = queries.length
  for(let f=30; f<600; f++) frame(f)
  assert.equal(queries.length,warm)
  gl.release()
  flush(t)
  assert.equal(t.read().main?.n,600)
})

// A renderer that draws like WebGLRenderer: shadow map first, then the
// world. Each draw advances the fake GPU clock by one millisecond.
function benchRenderer() {
  const { gl } = timerContext()
  let target:T.WebGLRenderTarget|null = null
  const context = Object.assign(gl, {
    FRAMEBUFFER:1, FRAMEBUFFER_COMPLETE:2, RENDERBUFFER:3, RGBA16F:4, DEPTH_COMPONENT24:5, SAMPLES:6, MAX_RENDERBUFFER_SIZE:7,
    getInternalformatParameter:() => new Int32Array([8,4,2]),
    getParameter(name:number) {
      if(name===7) return 8192
      if(name===6) return target!.samples
      const value = gl.disjoint
      gl.disjoint = false
      return value
    },
    checkFramebufferStatus:() => 2,
  })
  const shadowMap = {
    autoUpdate:true, needsUpdate:false,
    // Like WebGLShadowMap, a full-screen quad casts nothing and costs nothing.
    render(_lights:T.Light[],scene:T.Object3D,_camera:T.Camera) { if(scene instanceof T.Scene) gl.clock++ },
  }
  const renderer = {
    autoClear:true, info:{ autoReset:true, programs:[{},{},{}] }, shadowMap,
    capabilities:{ maxSamples:8, maxTextureSize:16384 },
    outputColorSpace:T.SRGBColorSpace,
    getContext:() => context,
    getDrawingBufferSize:(v:T.Vector2) => v.set(1600,900),
    setRenderTarget(t:T.WebGLRenderTarget|null) { target = t },
    render(scene:T.Object3D,camera:T.Camera) {
      this.shadowMap.render([],scene,camera)
      gl.clock++
    },
  }
  return { gl, renderer, shadowMap }
}
function withBench(keys:Record<string,string>, run:() => void) {
  const g = globalThis as Record<string,unknown>
  const store = new Map(Object.entries(keys))
  g.sessionStorage = { getItem:(k:string) => store.get(k) ?? null }
  const resizes:string[] = []
  g.dispatchEvent = (e:Event) => { resizes.push(e.type); return true }
  try { run() } finally {
    delete g.sessionStorage
    delete g.dispatchEvent
    delete g.sandurBench
    forceDrawingPixels()
    activateGraphics({ quality:'low' })
  }
  return resizes
}
type Bench = {
  gpu():Partial<Record<GpuSpan,{p50:number,p95:number,n:number}>>
  programs():number
  info():{ shader:string, samples:number, width:number, height:number, timer:boolean }
  freezeShadows(on:boolean):void
  repeat(k:number):void
  reset():void
}
const bench = () => (globalThis as unknown as { sandurBench:Bench }).sandurBench

test('outside bench mode the renderer keeps its own shadow pass and no hook appears', () => {
  const { renderer, shadowMap } = benchRenderer()
  const original = shadowMap.render
  activateGraphics({ quality:'high' })
  new Multisample(renderer as unknown as T.WebGLRenderer).draw(new T.Scene(),new T.PerspectiveCamera(),8)
  assert.equal(shadowMap.render,original)
  assert.equal((globalThis as Record<string,unknown>).sandurBench,undefined)
  activateGraphics({ quality:'low' })
})

test('without the gpu key bench mode issues no timer queries and keeps the shadow pass', () => {
  withBench({ 'sandur.bench':'1' }, () => {
    const { gl, renderer, shadowMap } = benchRenderer()
    const original = shadowMap.render
    let queries = 0, worlds = 0
    gl.createQuery = () => { queries++; return {} as never }
    const render = renderer.render
    renderer.render = function(scene:T.Object3D,camera:T.Camera) {
      if(scene instanceof T.Scene) worlds++
      render.call(this,scene,camera)
    }
    activateGraphics({ quality:'high' })
    const aa = new Multisample(renderer as unknown as T.WebGLRenderer)
    assert.equal(shadowMap.render,original)
    bench().repeat(2)
    for(let i=0;i<3;i++) aa.draw(new T.Scene(),new T.PerspectiveCamera(),8)
    assert.equal(worlds,6)
    assert.equal(queries,0)
    assert.deepEqual(bench().gpu(),{})
    assert.deepEqual(bench().info(),{ shader:'high', samples:8, width:1600, height:900, timer:false })
    assert.equal(bench().programs(),3)
    bench().reset()
  })
})

test('bench mode with the gpu key times the shadow, world and High resolve passes separately', () => {
  withBench({ 'sandur.bench':'1', 'sandur.bench.gpu':'1' }, () => {
    const { renderer, shadowMap } = benchRenderer()
    activateGraphics({ quality:'high' })
    const aa = new Multisample(renderer as unknown as T.WebGLRenderer)
    const scene = new T.Scene(), lens = new T.PerspectiveCamera()
    // The first picture runs every pass there is, so that none has to link
    // later: two more for contact shading, two for the light shafts and three
    // for what a lens leaves out of focus.
    aa.draw(scene,lens,8)
    assert.deepEqual([bench().gpu().contact?.p50,bench().gpu().gather?.p50],[5,16])
    bench().reset()
    for(let i=0;i<6;i++) aa.draw(scene,lens,8)
    // The resolve passes call the same renderer but never open a shadow span.
    // Contact shading takes three passes, the scattered light eleven.
    const spans = (k:number) => {
      const of = (ms:number) => ({ p50:ms*k, p95:ms*k, n:6 })
      return { shadow:of(1), main:of(1), contact:of(3), gather:of(11), present:of(1) }
    }
    assert.deepEqual(bench().gpu(),spans(1))
    assert.deepEqual(bench().info(),{ shader:'high', samples:8, width:1600, height:900, timer:true })
    assert.equal(bench().programs(),3)

    bench().reset()
    bench().repeat(2)
    for(let i=0;i<6;i++) aa.draw(scene,lens,8)
    assert.deepEqual(bench().gpu(),spans(2))

    bench().freezeShadows(true)
    assert.equal(shadowMap.autoUpdate,false)
    bench().freezeShadows(false)
    assert.equal(shadowMap.autoUpdate,true)
  })
})

test('a bench pixel count overrides the drawing scale before the first resize', () => {
  const resizes = withBench({ 'sandur.bench':'1', 'sandur.bench.pixels':'5940000' }, () => {
    const { renderer } = benchRenderer()
    new Multisample(renderer as unknown as T.WebGLRenderer)
    const s = drawingScale({ quality:'high' },1440,900,2,16384)
    assert.ok(Math.abs(1440*900*s*s-5.94e6)<1)
  })
  assert.deepEqual(resizes,['resize'])
  // Leaving bench mode restores the preset budget.
  assert.equal(drawingScale({ quality:'high' },1440,900,2,16384),2)
})
