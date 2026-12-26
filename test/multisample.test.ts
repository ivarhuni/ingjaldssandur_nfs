import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { aerialUniforms } from '../src/aerial-fog'
import type { Moving } from '../src/camera-motion'
import { activateGraphics } from '../src/graphics'
import { gradeUniforms, setGrade } from '../src/grade'
import { sceneToneMapping } from '../src/hdr'
import { askDriver, worldDrawing } from '../src/light-formats'
import type { Focus } from '../src/focus'
import { standingGrass } from '../src/meadow-size'
import { Multisample, setRegion } from '../src/multisample'

const glow = [1,2,3,4,5,6].map(i=>'Scattered light '+i)
const scatter = [...glow,...glow.slice(0,5).reverse()]
const contact = ['Half-size distance','Near contact shading, raw','Near contact shading']
// The first picture of a new drawing goes through every pass there is, needed
// or not: it is drawn behind the loading screen, and there all of them link.
const soft = ['Light at half size','Discs of light','Out of focus']
const first = [...contact,'Travel during the exposure','Gathered while the shutter was open',...soft,...glow,'Light shafts 1','Light shafts 2',...glow.slice(0,5).reverse()]

// A name in capitals is a macro here. One that nobody has defined stops the
// driver from linking, and the picture is black: on every setting below High,
// once. So look at each pass as its driver would, without the lines it skips.
const read = new WeakSet<T.Material>()
function defined({name,defines,vertexShader,fragmentShader}:T.ShaderMaterial) {
  for(const source of [vertexShader,fragmentShader]) {
    const known = new Set(Object.keys(defines ?? {})), open = [true], loose = new Set<string>()
    for(const line of source.replace(/\/\*[^]*?\*\/|\/\/.*/g,'').split('\n')) {
      const [,word,rest = ''] = /^\s*#\s*(\w+)\s*(.*)/.exec(line) ?? []
      const live = open.every(Boolean)
      if(word==='ifdef' || word==='ifndef') open.push(known.has(rest.trim())===(word==='ifdef'))
      else if(word==='else') open.push(!open.pop())
      else if(word==='endif') open.pop()
      else if(!live) continue
      else if(word==='define') known.add(/^\w+/.exec(rest)![0])
      else assert.equal(word,undefined,name+': '+line)
      if(!live || word) continue
      if(/\bconst\b/.test(line)) for(const [,constant] of line.matchAll(/(\w+)\s*=/g)) known.add(constant)
      for(const [n] of line.matchAll(/\b[A-Z][A-Z\d_]{2,}\b/g)) if(!known.has(n)) loose.add(n)
    }
    assert.deepEqual([open.length,[...loose]],[1,[]],name)
  }
}

// A renderer that records which target every draw lands in: the world, the
// passes that finish it and the last one, on the canvas.
function display(colour=[8,4,2],depth=[8,4,2],maxSamples=8,camera:T.Camera=new T.Camera(),missing:string[]=[]) {
  const scene = new T.Scene()
  const size = new T.Vector2(1600,900)
  let target:T.WebGLRenderTarget|null = null
  const attempts:string[] = [], disposed:string[] = []
  const worlds:(T.WebGLRenderTarget|null)[] = [], copies:T.Mesh<T.BufferGeometry,T.ShaderMaterial>[] = []
  const post:T.WebGLRenderTarget[] = [], corners:number[][] = []
  const name = (t:T.WebGLRenderTarget)=>(t.texture.type===T.HalfFloatType ? 'half ' : 'byte ')+t.samples+(t.depthTexture ? ' deep' : '')
  const driver = {
    incomplete:new Set<string>(), actual:undefined as number|undefined, fail:'',
    // Kinds of numbers this driver draws into no picture of its passes.
    refused:new Set<T.TextureDataType>(),
    FRAMEBUFFER:1, FRAMEBUFFER_COMPLETE:2, RENDERBUFFER:3, RGBA16F:4, RGBA8:8,
    DEPTH_COMPONENT24:5, SAMPLES:6, MAX_RENDERBUFFER_SIZE:7,
    getInternalformatParameter(buffer:number,format:number,what:number) {
      assert.equal(buffer,this.RENDERBUFFER)
      assert.equal(what,this.SAMPLES)
      // Asking after a format it does not have is an error in the driver's log.
      const own = missing.includes('EXT_color_buffer_half_float') ? this.RGBA8 : this.RGBA16F
      assert.ok(format===own || format===this.DEPTH_COMPONENT24)
      return new Int32Array(format===own ? colour : depth)
    },
    getParameter(what:number) {
      if(what===this.MAX_RENDERBUFFER_SIZE) return 8192
      assert.equal(what,this.SAMPLES)
      return this.actual ?? target!.samples
    },
    checkFramebufferStatus(buffer:number) {
      assert.equal(buffer,this.FRAMEBUFFER)
      // The passes' own targets are no attempt at a world.
      if(!('isXRRenderTarget' in target!)) return this.refused.has(target!.texture.type) ? 0 : this.FRAMEBUFFER_COMPLETE
      const n = name(target!)
      attempts.push(n)
      target!.addEventListener('dispose',()=>disposed.push(n))
      if(this.fail==='allocation') throw Error('allocation interrupted')
      if(this.fail==='depth' && target!.depthTexture) return 0
      return this.incomplete.has(n) ? 0 : this.FRAMEBUFFER_COMPLETE
    },
  }
  const renderer = {
    autoClear:true, info:{autoReset:true}, capabilities:{maxSamples,maxTextureSize:16384},
    outputColorSpace:T.SRGBColorSpace, toneMapping:sceneToneMapping,
    extensions:{has:(what:string)=>!missing.includes(what)},
    getContext:()=>driver, getDrawingBufferSize:(v:T.Vector2)=>v.copy(size), getPixelRatio:()=>2,
    getRenderTarget:()=>target, setRenderTarget(t:T.WebGLRenderTarget|null) { target = t },
    render(object:T.Object3D,view:T.Camera) {
      if(object===scene) {
        assert.equal(view,camera)
        view.updateMatrixWorld()
        worlds.push(target)
        corners.push(target ? [target.scissor.z,target.scissor.w,+target.scissorTest] : [])
        if(driver.fail==='scene') throw Error('scene interrupted')
        return
      }
      assert.equal(this.info.autoReset,false)
      const mesh = object as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
      if(!read.has(mesh.material)) { defined(mesh.material); read.add(mesh.material) }
      if(target) {
        assert.ok(!mesh.material.depthTest && !mesh.material.toneMapped)
        post.push(target)
        if(driver.fail==='post') throw Error('post interrupted')
        return
      }
      copies.push(mesh)
      if(driver.fail==='copy') throw Error('copy interrupted')
    },
  }
  const aa = new Multisample(renderer as unknown as T.WebGLRenderer)
  const draw = (n:0|2|4|8,moving?:()=>Moving,focus?:Focus)=>aa.draw(scene,camera,n,moving,false,focus)
  const names = ()=>post.map(t=>t.texture.name)
  return {aa,draw,scene,worlds,corners,copies,post,names,attempts,disposed,renderer,size,driver,current:()=>target}
}
const lens = ()=>new T.PerspectiveCamera(60,16/9,.32,2400)

test('sample counts require support for half floats, depth and the WebGL maximum',()=>{
  const {aa,draw,worlds,copies,attempts} = display([16,8,4,2],[16,8,4],4)
  assert.deepEqual(aa.supported,[0,4])
  assert.equal(aa.maxSamples,4)
  draw(0)
  assert.equal(aa.samples,0)
  draw(2)
  assert.equal(aa.samples,4)
  draw(8)
  assert.equal(aa.samples,4)
  assert.equal(worlds.length,3)
  assert.equal(copies.length,3)
  // Without antialiasing the light still goes through the same drawing.
  // 2x and 8x both come out as 4x here, so nothing is rebuilt between them.
  assert.deepEqual(attempts,['half 0','half 4'])
})

test('the world keeps the display shader path in a half float and reaches the screen in one last pass',()=>{
  const {draw,aa,worlds,copies,names,attempts,renderer,driver,current} = display()
  driver.actual = 4
  draw(2)
  draw(2)
  assert.equal(aa.samples,4)
  assert.deepEqual(attempts,['half 2'])
  const t = worlds[0]!
  assert.equal(worlds[1],t)
  assert.deepEqual([t.width,t.height],[1600,900])
  assert.ok('isXRRenderTarget' in t && t.isXRRenderTarget)
  assert.equal(t.texture.colorSpace,renderer.outputColorSpace)
  assert.equal(t.texture.type,T.HalfFloatType)
  assert.ok(t.depthBuffer && !t.resolveDepthBuffer && !t.stencilBuffer)
  assert.deepEqual(names(),[...scatter,...scatter])
  assert.equal(copies.length,2)
  assert.equal(copies[0],copies[1])
  assert.equal(copies[0].geometry.getAttribute('position').count,3)
  const {material} = copies[0]
  assert.equal(material.uniforms.colour.value,t.texture)
  // Every tier is developed and graded by the same pass.
  for(const key of ['gradeMap','gradeMix','curve','bloom','vividness'] as const)
    assert.equal(material.uniforms[key],gradeUniforms[key])
  assert.match(material.fragmentShader,/gradePixel\(toDisplay\(toneCurve\(/)
  assert.ok(renderer.autoClear && renderer.info.autoReset)
  assert.equal(current(),null)
})

test('failed framebuffers fall back before rendering and are retried only after a change',()=>{
  const {aa,draw,attempts,driver,disposed,size,worlds,copies} = display()
  driver.incomplete.add('half 8')
  draw(8)
  draw(8)
  assert.deepEqual(attempts,['half 8','half 4'])
  assert.deepEqual(disposed,['half 8'])
  assert.equal(aa.samples,4)
  // No half floats at all: the same path in eight bits, highlights cut at white.
  for(const n of [8,4,2,0]) driver.incomplete.add('half '+n)
  size.set(1920,1080)
  draw(8)
  assert.equal(attempts.at(-1),'byte 8')
  assert.equal(worlds.at(-1)?.texture.type,T.UnsignedByteType)
  // Nothing works: straight to the canvas, and no new attempt every frame.
  driver.fail = 'allocation'
  size.set(1280,720)
  const before = attempts.length, shown = copies.length
  draw(8)
  draw(8)
  assert.equal(attempts.length,before+8)
  assert.deepEqual(worlds.slice(-2),[null,null])
  assert.equal(copies.length,shown)
  size.set(8193,512)
  draw(8)
  assert.equal(attempts.length,before+8)
  driver.fail = ''
  driver.incomplete.clear()
  size.set(800,450)
  draw(2)
  assert.equal(aa.samples,2)
  assert.equal(worlds.at(-1)?.width,800)
})

// The paint mirrors the world through a drawing like this one (surroundings.ts),
// also in the frame that comes before the next bind.
test('whoever asks how the world is drawn hears it before the first picture, while it stays, and after a split race',()=>{
  const {aa,draw,scene,size,driver} = display([4],[4],4), was = {...worldDrawing}
  try {
    aa.expect(4)
    assert.deepEqual(worldDrawing,{samples:4,stencil:false})
    draw(4)
    // 2x is not to be had here: it is drawn as before, and with as many samples.
    for(const wanted of [2,4] as const) {
      aa.expect(wanted)
      assert.equal(worldDrawing.samples,4)
      draw(wanted)
      assert.equal(worldDrawing.samples,4)
    }
    aa.expect(0)
    assert.equal(worldDrawing.samples,0)
    draw(0)
    // A driver may round up. What it gave counts, for as long as the drawing stays.
    driver.actual = 8
    aa.expect(4)
    draw(4)
    aa.expect(4)
    assert.equal(worldDrawing.samples,8)
    driver.actual = undefined
    worldDrawing.samples = 1
    draw(4)
    assert.equal(worldDrawing.samples,8,'also when nothing is made anew')
    size.set(800,450)
    assert.ok(aa.open(4,true,scene))
    aa.close([])
    aa.expect(4)
    assert.ok(worldDrawing.stencil,'the split race goes on')
    aa.dispose()
    aa.expect(4)
    assert.deepEqual(worldDrawing,{samples:4,stencil:false})
  } finally { Object.assign(worldDrawing,was) }
})

test('behind the loading screen one pixel of the world is drawn, and what finishes it when it is told',()=>{
  const {aa,draw,corners,copies,post,current} = display()
  let ready = false
  aa.glance = ()=>ready
  draw(4)
  assert.equal(copies.length+post.length,0,'the passes are the same for every slice')
  ready = true
  draw(4)
  assert.deepEqual([copies.length,post.length>10,current()],[1,true,null])
  aa.glance = undefined
  draw(4)
  assert.equal(copies.length,2)
  assert.deepEqual(corners,[[1,1,1],[1,1,1],[1600,900,0]])
})

test('a resize frees the old drawing at once and its programs only after the new passes have linked',()=>{
  const {aa,draw,disposed,copies,post,size} = display()
  draw(4)
  const events:string[] = []
  copies[0].material.addEventListener('dispose',()=>events.push('program after '+copies.length))
  post[0].addEventListener('dispose',()=>events.push('light after '+copies.length))
  size.set(1280,720)
  draw(4)
  assert.deepEqual(events,['light after 1','program after 2'])
  assert.deepEqual(disposed,['half 4'])
  let last = 0
  copies[1].material.addEventListener('dispose',()=>last++)
  aa.dispose()
  aa.dispose()
  assert.equal(last,1)
  assert.equal(aa.samples,0)
  assert.deepEqual(disposed,['half 4','half 4'])
  draw(4)
  assert.equal(aa.samples,4)
})

for(const stage of ['scene','post','copy']) {
  test('an interrupted '+stage+' leaves the screen and counters ready for the next frame',()=>{
    const {draw,driver,renderer,current,worlds,copies} = display()
    renderer.info.autoReset = false
    driver.fail = stage
    assert.throws(()=>draw(4),/interrupted/)
    assert.equal(current(),null)
    assert.ok(renderer.autoClear)
    assert.equal(renderer.info.autoReset,false)
    driver.fail = ''
    draw(4)
    assert.equal(worlds.length,2)
    assert.equal(copies.length,stage==='copy' ? 2 : 1)
  })
}

test('only High perspective scenes resolve depth, and their passes last until a resize or tier change',()=>{
  const camera = lens()
  const {aa,draw,worlds,copies,post,names,attempts,disposed,size}=display([4],[4],4,camera)
  try {
    activateGraphics({quality:'high'})
    size.set(2241,1203)
    draw(8)
    const main=worlds[0]!
    assert.ok(main.resolveDepthBuffer && main.depthTexture instanceof T.DepthTexture)
    assert.equal(main.depthTexture.type,T.UnsignedIntType)
    assert.deepEqual(names(),first)
    assert.deepEqual(post.slice(0,4).map(t=>[t.width,t.height,t.depthBuffer]),
      [[1121,602,false],[1121,602,false],[1121,602,false],[1121,602,false]])
    const {uniforms}=copies[0].material
    assert.equal(uniforms.relief.value,main.depthTexture)
    assert.equal(uniforms.shelter.value,post[2].texture)
    const [near]=uniforms.depths.value
    assert.deepEqual(near.toArray(),[1/.32-1/2400,1/2400,1203*camera.projectionMatrix.elements[5]*.5])
    camera.zoom=2
    camera.updateProjectionMatrix()
    draw(4)
    assert.equal(near.z,1203*camera.projectionMatrix.elements[5]*.5)
    assert.deepEqual(names().slice(first.length),[...contact,...scatter])
    assert.equal(post[first.length],post[0])
    assert.deepEqual(attempts,['half 4 deep'])
    activateGraphics({quality:'medium'})
    draw(4)
    assert.deepEqual(disposed,['half 4 deep'])
    assert.ok(!worlds.at(-1)?.resolveDepthBuffer && !worlds.at(-1)?.depthTexture)
    assert.deepEqual(names().slice(-scatter.length),scatter)
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('a failed depth resolve keeps colour coverage and glow without retrying every frame',()=>{
  const {aa,draw,names,attempts,driver,worlds,disposed}=display([4,2],[4,2],4,lens())
  try {
    activateGraphics({quality:'high'})
    driver.fail='depth'
    draw(4)
    draw(4)
    assert.equal(aa.samples,4)
    assert.deepEqual(attempts,['half 4 deep','half 4'])
    assert.deepEqual(disposed,['half 4 deep'])
    assert.equal(worlds[0],worlds[1])
    assert.deepEqual(names(),[...scatter,...scatter])
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('what a driver cannot draw into costs one effect and never the picture',()=>{
  const camera=lens(), floats='EXT_color_buffer_float', halves='EXT_color_buffer_half_float'
  try {
    activateGraphics({quality:'high'})
    // Half floats alone: no packed small floats, no 32-bit distances.
    const some=display([4],[4],4,camera,[floats])
    some.driver.refused.add(T.UnsignedInt101111Type).add(T.FloatType)
    some.draw(4)
    assert.deepEqual(some.attempts,['half 4 deep'])
    assert.deepEqual(some.names(),first)
    assert.ok(standingGrass())
    // Bytes alone: the same light, cut at white.
    const bytes=display([4],[4],4,camera,[floats,halves])
    for(const type of [T.UnsignedInt101111Type,T.FloatType,T.HalfFloatType]) bytes.driver.refused.add(type)
    bytes.draw(4)
    assert.deepEqual(bytes.attempts,['byte 4'],'nothing is tried that it has not promised')
    assert.deepEqual(bytes.names(),scatter)
    assert.equal(bytes.copies.length,1)
    assert.ok(!standingGrass(),'its map keeps heights in half floats')
    // A driver that promises and then refuses: one kind of drawing after another.
    const liar=display([4],[4],4,camera)
    liar.driver.refused.add(T.FloatType)
    liar.draw(4)
    liar.draw(4)
    assert.deepEqual(liar.attempts,['half 4 deep','half 4'])
    assert.deepEqual(liar.disposed,['half 4 deep'])
    assert.deepEqual(liar.names(),[...scatter,...scatter])
    assert.equal(liar.current(),null)
    for(const one of [some,bytes,liar]) one.aa.dispose()
  } finally { askDriver(display().renderer as unknown as T.WebGLRenderer); activateGraphics({quality:'low'}) }
})

test('every setting reaches the screen, with each of its passes spelled out',()=>{
  const camera=lens()
  try {
    for(const quality of ['low','medium','high','performance'] as const) for(const msaa of [0,4] as const) {
      activateGraphics({quality})
      const {aa,draw,copies,worlds}=display([4],[4],4,camera)
      draw(msaa,()=>({open:.4,past:new T.Matrix4(),own:new T.Vector4(),bodies:[]}))
      assert.deepEqual([worlds.length,copies.length],[1,1],quality)
      const {defines,fragmentShader}=copies[0].material
      assert.equal('CRISP' in (defines ?? {}),quality==='high',quality+' at '+msaa)
      assert.match(fragmentShader,/toDisplay\(toneCurve\(/)
      aa.dispose()
    }
  } finally { activateGraphics({quality:'low'}) }
})

test('the open shutter adds one pass, and a photo or a pause none',()=>{
  const camera=lens()
  const {aa,draw,names,copies}=display([4],[4],4,camera)
  const moving=(open:number):Moving=>({open,past:new T.Matrix4(),own:new T.Vector4(),bodies:[
    {inside:new T.Matrix4().makeTranslation(1,2,3),gone:new T.Matrix4(),extent:new T.Vector4(1,1,2,.8)}]})
  try {
    activateGraphics({quality:'high'})
    draw(4)
    const {uniforms}=copies[0].material
    // How often each half of it has run. The first picture links it, and shows none of it.
    const runs=()=>[3,4].map(i=>names().filter(n=>n===first[i]).length)
    assert.ok(!uniforms.moving.value)
    assert.deepEqual(runs(),[1,1])
    draw(4)
    assert.deepEqual(runs(),[1,1])
    draw(4,()=>moving(.4))
    assert.ok(uniforms.moving.value)
    assert.deepEqual(runs(),[2,2])
    draw(4,()=>moving(0))
    assert.ok(!uniforms.moving.value)
    assert.deepEqual(runs(),[2,2])
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('a lens is out of focus only for a picture that asks, and a race pays nothing for it',()=>{
  const {aa,draw,names,copies}=display([4],[4],4,lens())
  const ran=(focus?:Focus)=>{
    const before=names().length
    draw(4,undefined,focus)
    return names().slice(before).filter(n=>soft.includes(n))
  }
  try {
    activateGraphics({quality:'high'})
    const shown=()=>copies.at(-1)!.material.uniforms.focused.value
    assert.deepEqual(ran(),soft,'the first picture links them')
    assert.ok(!shown())
    assert.deepEqual(ran(),[])
    assert.deepEqual(ran({at:6,deep:2,lens:.3}),soft)
    assert.ok(shown())
    assert.deepEqual(ran(),[])
    assert.ok(!shown())
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('light shafts run only while the sun is near the picture and the light has any, and link before that',()=>{
  const camera=lens(), sun=aerialUniforms.aerialSun.value, before={...sun}
  const {aa,draw,names,copies}=display([4],[4],4,camera)
  let seen=0
  const towards=(x:number,y:number,z:number)=>{
    camera.lookAt(x,y,z)
    draw(4)
    const all=names().filter(n=>n.startsWith('Light shafts')).length, ran=all-seen
    seen=all
    return [ran,copies.at(-1)!.material.uniforms.shaft.value>0]
  }
  try {
    activateGraphics({quality:'high'})
    const {x,y,z}=new T.Vector3(0,.2,-1).normalize()
    Object.assign(sun,{x,y,z})
    setGrade('sunset')
    assert.deepEqual(towards(0,-20,100),[2,false],'the first picture looks away, and links them all the same')
    assert.deepEqual(towards(0,20,-100),[2,true])
    assert.deepEqual(towards(100,0,0),[0,false])
    setGrade()
    assert.deepEqual(towards(0,20,-100),[0,false])
  } finally { aa.dispose(); setGrade(); Object.assign(sun,before); activateGraphics({quality:'low'}) }
})

test('two lenses share one drawing: each keeps its rectangle through the shadow pass and both are finished once',()=>{
  const camera=lens()
  const {aa,scene,renderer,worlds,copies,names,current,attempts}=display([4],[4],4,camera)
  const r=renderer as unknown as T.WebGLRenderer
  try {
    activateGraphics({quality:'high'})
    assert.ok(aa.open(4,true,scene))
    const target=current()!
    assert.ok(target.stencilBuffer && target.depthTexture)
    assert.equal(target.depthTexture.format,T.DepthStencilFormat)
    const boxes=[[0,0,800,900],[800,0,800,900]] as const
    for(const [x,y,w,h] of boxes) {
      setRegion(r,x,y,w,h)
      assert.deepEqual([...target.viewport.toArray(),target.scissorTest],[x,y,w,h,true])
      assert.deepEqual(target.scissor.toArray(),[x,y,w,h])
      renderer.render(scene,camera)
    }
    const eyes=boxes.map(([x,y,w,h])=>({camera,x,y,w,h}))
    aa.close(eyes,{x:1,y:0,z:-800})
    assert.equal(current(),null)
    assert.deepEqual(target.viewport.toArray(),[0,0,1600,900])
    assert.equal(target.scissorTest,false)
    assert.deepEqual(worlds,[target,target])
    assert.equal(copies.length,1)
    assert.deepEqual(names(),first)
    assert.deepEqual(copies[0].material.uniforms.seam.value.toArray(),[1,0,-800])
    // A broken frame gives the target back without finishing it.
    aa.open(4,true,scene)
    aa.close([])
    assert.equal(current(),null)
    assert.equal(copies.length,1)
    // One lens again has no line in it, and close without open does nothing.
    aa.open(4,true,scene)
    aa.close([{camera,x:0,y:0,w:1600,h:900}])
    aa.close(eyes)
    assert.equal(copies.length,2)
    assert.deepEqual(copies[1].material.uniforms.seam.value.toArray(),[0,0,-1])
    assert.deepEqual(attempts,['half 4 deep'])
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('without a target a region sets the canvas in its own units',()=>{
  const calls:unknown[]=[]
  setRegion({getPixelRatio:()=>1.5,setScissorTest:(v:boolean)=>calls.push(v),
    setViewport:(...v:number[])=>calls.push(v),setScissor:(...v:number[])=>calls.push(v)} as unknown as T.WebGLRenderer,300,0,600,450)
  assert.deepEqual(calls,[true,[200,0,400,300],[200,0,400,300]])
})

test('a new picture keeps the full-screen triangle already bound by its first draw', () => {
  const { aa, draw, size, copies } = display()
  draw(4)
  const { geometry, material } = copies[0]
  let releases = 0, retired = 0
  const count = () => releases++
  geometry.addEventListener('dispose', count)
  material.addEventListener('dispose', () => retired++)
  try {
    size.set(1720, 900)
    draw(4)
    assert.equal(copies[1].geometry, geometry)
    assert.equal(retired, 1)
    assert.equal(releases, 0)
    aa.dispose()
    assert.equal(releases, 1)
  } finally {
    geometry.removeEventListener('dispose', count)
  }
})
