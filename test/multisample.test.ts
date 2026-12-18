import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics } from '../src/graphics'
import { Multisample } from '../src/multisample'
import { gradeUniforms } from '../src/grade'
import { Shutter, type Expose } from '../src/shutter'

function display(colour=[8,4,2],depth=[8,4,2],maxSamples=8,camera:T.Camera=new T.Camera()) {
  const scene = new T.Scene()
  const size = new T.Vector2(1600,900)
  let target:T.WebGLRenderTarget|null = null
  const attempts:number[] = [], disposed:number[] = []
  const worlds:(T.WebGLRenderTarget|null)[] = [], copies:T.Mesh[] = []
  const reads:T.FramebufferTexture[]=[], shutters:T.Mesh<T.BufferGeometry,T.ShaderMaterial>[]=[]
  const post:T.WebGLRenderTarget[] = []
  const driver = {
    incomplete:new Set<number>(), actual:undefined as number|undefined, fail:'',
    FRAMEBUFFER:1, FRAMEBUFFER_COMPLETE:2, RENDERBUFFER:3, RGBA8:4,
    DEPTH_COMPONENT24:5, SAMPLES:6, MAX_RENDERBUFFER_SIZE:7,
    getInternalformatParameter(buffer:number,format:number,name:number) {
      assert.equal(buffer,this.RENDERBUFFER)
      assert.equal(name,this.SAMPLES)
      assert.ok(format===this.RGBA8 || format===this.DEPTH_COMPONENT24)
      return new Int32Array(format===this.RGBA8 ? colour : depth)
    },
    getParameter(name:number) {
      if(name===this.MAX_RENDERBUFFER_SIZE) return 8192
      assert.equal(name,this.SAMPLES)
      return this.actual ?? target!.samples
    },
    checkFramebufferStatus(buffer:number) {
      assert.equal(buffer,this.FRAMEBUFFER)
      const n = target!.samples
      attempts.push(n)
      target!.addEventListener('dispose',()=>disposed.push(n))
      if(this.fail==='allocation') throw Error('allocation interrupted')
      if(this.fail==='depth' && target!.depthTexture) return 0
      return this.incomplete.has(n) ? 0 : this.FRAMEBUFFER_COMPLETE
    },
  }
  const renderer = {
    autoClear:true, info:{autoReset:true}, capabilities:{maxSamples,maxTextureSize:16384},
    outputColorSpace:T.SRGBColorSpace, toneMapping:T.NeutralToneMapping,
    getContext:()=>driver, getDrawingBufferSize:(v:T.Vector2)=>v.copy(size),
    setRenderTarget(t:T.WebGLRenderTarget|null) { target = t },
    copyFramebufferToTexture(texture:T.FramebufferTexture) {
      assert.equal(target,null)
      assert.ok(!this.autoClear && !this.info.autoReset)
      reads.push(texture)
    },
    render(object:T.Object3D,view:T.Camera) {
      if(object===scene) {
        assert.equal(view,camera)
        view.updateMatrixWorld()
        worlds.push(target)
        if(driver.fail==='scene') throw Error('scene interrupted')
      } else {
        assert.equal(this.autoClear,false)
        assert.equal(this.info.autoReset,false)
        if(object instanceof T.Scene) {
          assert.equal(target,null)
          shutters.push(object.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>)
          return
        }
        assert.ok(object instanceof T.Mesh)
        if(target) {
          assert.ok(['Near contact shading','Sun and lens diffusion'].includes(target.texture.name))
          post.push(target)
          if(driver.fail==='post') throw Error('post interrupted')
          return
        }
        copies.push(object)
        if(driver.fail==='copy') throw Error('copy interrupted')
      }
    },
  }
  const aa = new Multisample(renderer as unknown as T.WebGLRenderer)
  const draw = (n:0|2|4|8,expose?:Expose)=>aa.draw(scene,camera,n,expose)
  return {aa,draw,worlds,copies,post,reads,shutters,attempts,disposed,renderer,size,driver,current:()=>target}
}

test('sample counts require support for colour, depth and the WebGL maximum',()=>{
  const {aa,draw,worlds,copies,attempts} = display([16,8,4,2],[16,8,4],4)
  assert.deepEqual(aa.supported,[0,4])
  assert.equal(aa.maxSamples,4)
  draw(0)
  assert.deepEqual(worlds,[null])
  assert.equal(aa.samples,0)
  draw(2)
  assert.equal(aa.samples,4)
  draw(8)
  assert.equal(aa.samples,4)
  assert.equal(worlds.length,3)
  assert.equal(copies.length,2)
  assert.deepEqual(attempts,[4])
  const off = display([4],[2])
  off.draw(8)
  assert.deepEqual(off.aa.supported,[0])
  assert.equal(off.aa.maxSamples,0)
  assert.deepEqual(off.worlds,[null])
  assert.deepEqual(off.attempts,[])
})

test('MSAA keeps the display shader path and copies a single resolved colour frame to the screen',()=>{
  const {draw,aa,worlds,copies,attempts,renderer,driver,current} = display()
  driver.actual = 4
  draw(2)
  draw(2)
  assert.equal(aa.samples,4)
  assert.deepEqual(attempts,[2])
  assert.equal(worlds.length,2)
  const t = worlds[0]!
  assert.equal(worlds[1],t)
  assert.deepEqual([t.width,t.height],[1600,900])
  assert.ok('isXRRenderTarget' in t && t.isXRRenderTarget)
  assert.equal(t.texture.colorSpace,renderer.outputColorSpace)
  assert.equal(t.texture.internalFormat,'RGBA8')
  assert.ok(t.depthBuffer && !t.resolveDepthBuffer && !t.stencilBuffer)
  assert.equal(copies.length,2)
  assert.equal(copies[0],copies[1])
  assert.equal(copies[0].geometry.getAttribute('position').count,3)
  const material = copies[0].material as T.ShaderMaterial
  assert.equal(material.uniforms.colour.value,t.texture)
  assert.ok(!material.depthTest && !material.depthWrite && !material.toneMapped)
  // Medium and Low finish with the same shared grade as the High present pass.
  assert.equal(material.uniforms.gradeMap,gradeUniforms.gradeMap)
  assert.equal(material.uniforms.gradeMix,gradeUniforms.gradeMix)
  assert.match(material.fragmentShader,/gradePixel\(/)
  assert.equal(renderer.toneMapping,T.NeutralToneMapping)
  assert.ok(renderer.autoClear && renderer.info.autoReset)
  assert.equal(current(),null)
})

test('framebuffer failures fall back before rendering and retry only after a change',()=>{
  const {aa,draw,attempts,driver,disposed,size,worlds,copies} = display()
  driver.incomplete.add(8)
  draw(8)
  draw(8)
  assert.deepEqual(attempts,[8,4])
  assert.deepEqual(disposed,[8])
  assert.equal(aa.samples,4)
  driver.actual = 0
  size.set(1920,1080)
  draw(8)
  draw(8)
  assert.deepEqual(attempts,[8,4,8,4,2])
  assert.deepEqual(disposed,[8,4,8,4,2])
  assert.equal(aa.samples,0)
  assert.deepEqual(worlds.slice(2),[null,null])
  assert.equal(copies.length,2)
  size.set(8193,512)
  draw(8)
  assert.equal(attempts.length,5)
  driver.actual = undefined
  size.set(800,450)
  draw(2)
  assert.equal(aa.samples,2)
  assert.equal(worlds.at(-1)?.width,800)
})

test('switching off releases the framebuffer, copy material and geometry, and allows reuse',()=>{
  const {aa,draw,disposed,copies,worlds} = display()
  draw(4)
  let releases = 0
  const material = copies[0].material as T.ShaderMaterial
  material.addEventListener('dispose',()=>releases++)
  copies[0].geometry.addEventListener('dispose',()=>releases++)
  draw(0)
  draw(0)
  assert.equal(releases,2)
  assert.deepEqual(disposed,[4])
  assert.equal(aa.samples,0)
  assert.equal(material.uniforms.colour.value,null)
  assert.deepEqual(worlds.slice(1),[null,null])
  draw(4)
  assert.notEqual(worlds[0],worlds[3])
  aa.dispose()
  aa.dispose()
  assert.deepEqual(disposed,[4,4])
  assert.equal(releases,4)
})

test('the shutter reads the canvas after both MSAA and a failed allocation',()=>{
  const {aa,driver,draw,renderer,attempts,disposed,worlds,current,copies,size} = display()
  const shutter = new Shutter(), camera = new T.PerspectiveCamera()
  const frame = {position:new T.Vector3(),right:new T.Vector3(1,0,0),forward:new T.Vector3(0,0,-1),curvature:0}
  let reads = 0, exposures = 0
  const render = renderer.render.bind(renderer)
  renderer.render = (object,view)=>{
    if(view instanceof T.Camera && object instanceof T.Scene && object.children.length) {
      assert.equal(current(),null)
      assert.equal(renderer.autoClear,false)
      exposures++
    } else render(object,view)
  }
  const r = Object.assign(renderer,{
    copyFramebufferToTexture(texture:T.FramebufferTexture) {
      assert.equal(current(),null)
      assert.equal(copies.length,1)
      assert.deepEqual([texture.image.width,texture.image.height],size.toArray())
      reads++
    },
  }) as unknown as T.WebGLRenderer
  for(const fail of ['','allocation']) {
    driver.fail = fail
    draw(fail ? 4 : 8)
    shutter.draw(r,camera,frame,frame.position,40,0,.01,true,false,false)
  }
  assert.deepEqual(attempts,[8,4,2])
  assert.deepEqual(disposed,[8,4,2])
  assert.equal(aa.samples,0)
  assert.equal(worlds[1],null)
  assert.deepEqual([reads,exposures],[2,2])
  assert.ok(renderer.autoClear && renderer.info.autoReset)
  shutter.dispose()
})

for(const stage of ['scene','copy']) {
  test('an interrupted '+stage+' leaves the screen and counters ready for the next frame',()=>{
    const {draw,driver,renderer,current,worlds} = display()
    renderer.info.autoReset = false
    driver.fail = stage
    assert.throws(()=>draw(4),/interrupted/)
    assert.equal(current(),null)
    assert.ok(renderer.autoClear)
    assert.equal(renderer.info.autoReset,false)
    driver.fail = ''
    draw(4)
    assert.equal(worlds.length,2)
  })
}

test('only High perspective scenes resolve depth, retaining both reduced targets until a resize or tier change',()=>{
  const camera = new T.PerspectiveCamera(60,16/9,.32,2400)
  const {aa,draw,worlds,copies,post,attempts,disposed,size,renderer,current,driver}=display([4],[4],4,camera)
  try {
    activateGraphics({quality:'high'})
    size.set(2241,1203)
    draw(8)
    const main=worlds[0]!
    assert.ok(main.resolveDepthBuffer && main.depthTexture instanceof T.DepthTexture)
    assert.equal(main.depthTexture.type,T.UnsignedIntType)
    const [shelter,glow]=post
    assert.deepEqual(post.map(t=>[t.width,t.height,t.depthBuffer]),[[1121,602,false],[561,301,false]])
    const uniforms=(copies[0].material as T.ShaderMaterial).uniforms
    assert.equal(uniforms.shelter.value,shelter.texture)
    assert.equal(uniforms.relief.value,main.depthTexture)
    assert.deepEqual(uniforms.lens.value.toArray(),[1/.32-1/2400,1/2400,1203*camera.projectionMatrix.elements[5]*.5])
    camera.zoom=2
    camera.updateProjectionMatrix()
    draw(4)
    assert.equal(post[2],shelter)
    assert.equal(post[3],glow)
    assert.equal(uniforms.lens.value.z,1203*camera.projectionMatrix.elements[5]*.5)
    assert.deepEqual(attempts,[4])
    let freed=0
    for(const t of [shelter,glow]) t.addEventListener('dispose',()=>freed++)
    size.set(1600,900)
    driver.fail='post'
    assert.throws(()=>draw(4),/post interrupted/)
    assert.ok(renderer.autoClear && renderer.info.autoReset)
    assert.equal(current(),null)
    assert.equal(freed,2)
    driver.fail=''
    draw(4)
    assert.equal(post[4].width,800)
    activateGraphics({quality:'medium'})
    draw(4)
    assert.deepEqual(disposed,[4,4])
    assert.ok(!worlds.at(-1)?.resolveDepthBuffer && !worlds.at(-1)?.depthTexture)
    assert.equal(post.length,7)
    draw(0)
    assert.equal(worlds.at(-1),null)
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

test('failed depth resolve keeps colour coverage and glow without retrying every frame',()=>{
  const {aa,draw,post,attempts,driver,worlds,disposed}=display([4,2],[4,2],4,new T.PerspectiveCamera())
  try {
    activateGraphics({quality:'high'})
    driver.fail='depth'
    draw(4)
    draw(4)
    assert.equal(aa.samples,4)
    assert.deepEqual(attempts,[4,4])
    assert.deepEqual(disposed,[4])
    assert.ok(!worlds[0]?.depthTexture)
    assert.equal(worlds[0],worlds[1])
    assert.deepEqual(post.map(t=>t.texture.name),['Sun and lens diffusion','Sun and lens diffusion'])
  } finally { aa.dispose(); activateGraphics({quality:'low'}) }
})

function drivingDisplay() {
  const camera=new T.PerspectiveCamera(60,16/9,.32,2400)
  camera.position.set(0,2.7,6.5)
  camera.lookAt(0,0,-12)
  const screen=display([4],[4],4,camera)
  const renderer=screen.renderer as unknown as T.WebGLRenderer
  const frame={position:new T.Vector3(),right:new T.Vector3(1,0,0),forward:new T.Vector3(0,0,-1),curvature:0}
  const shutter=new Shutter()
  const shot=(seconds=.009,prime=false):Expose=>target=>shutter.draw(renderer,camera,frame,
    frame.position,45,3,seconds,false,false,prime,target)
  const cleanup=()=>{ shutter.dispose(); screen.aa.dispose(); activateGraphics({quality:'low'}) }
  return {...screen,camera,shot,cleanup}
}

test('High exposes the current camera in one presentation draw and clears it on photo, retry or zero exposure',()=>{
  const {draw,camera,shot,worlds,post,copies,reads,shutters,cleanup}=drivingDisplay()
  try {
    activateGraphics({quality:'high'})
    draw(4,shot(0,true))
    const material=copies[0].material as T.ShaderMaterial
    const version=material.version
    const {horizon,subject,travel,colour}=material.uniforms
    assert.equal(travel.value.length(),0)
    assert.ok(material.defines.SMOOTH_EXPOSURE)
    assert.ok(material.defines.ROAD_DEPTH)
    assert.equal(material.uniforms.relief.value,worlds[0]!.depthTexture)
    assert.equal(colour.value,worlds[0]!.texture)
    assert.equal(colour.value.minFilter,T.LinearFilter)
    assert.equal(colour.value.magFilter,T.LinearFilter)
    camera.position.x+=.5
    draw(4,shot())
    const focus=new T.Vector3(0,.8,0).project(camera)
    assert.deepEqual(subject.value.toArray(),[.5+.5*focus.x,.5+.5*focus.y,.235])
    assert.ok(horizon.value.length()>0 && travel.value.z>0)
    draw(4) // photo
    assert.equal(horizon.value.length(),0)
    draw(4,shot())
    assert.ok(horizon.value.length()>0)
    draw(4,shot(0))
    assert.equal(horizon.value.length(),0)
    draw(4,shot(0,true)) // retry warm-up
    assert.equal(travel.value.length(),0)
    draw(4)
    assert.equal(horizon.value.length(),0)
    assert.deepEqual([worlds.length,post.length,copies.length,reads.length,shutters.length],[7,14,7,0,0])
    assert.ok(copies.every(mesh=>mesh.material===material))
    assert.equal(material.version,version)
  } finally { cleanup() }
})

test('one live shutter follows the shader override, direct canvas and failed colour or depth allocations',()=>{
  const {draw,shot,worlds,post,copies,reads,shutters,driver,size,cleanup}=drivingDisplay()
  try {
    activateGraphics({quality:'high',graphics:{shader:'medium'}})
    draw(4,shot())
    assert.equal(worlds[0]?.texture.minFilter,T.NearestFilter)
    assert.ok(!shutters[0].material.defines.SMOOTH_EXPOSURE)
    let disposed=0
    reads[0].addEventListener('dispose',()=>disposed++)
    activateGraphics({quality:'medium',graphics:{shader:'high'}})
    driver.fail='depth'
    draw(4,shot())
    assert.equal(disposed,1)
    assert.ok(!worlds[1]?.depthTexture)
    assert.equal(worlds[1]?.texture.minFilter,T.LinearFilter)
    assert.ok(!(copies[1].material as T.ShaderMaterial).defines.ROAD_DEPTH)
    const fused=(copies[1].material as T.ShaderMaterial).uniforms
    assert.ok(fused.travel.value.z>0)
    assert.deepEqual([post.length,copies.length,reads.length,shutters.length],[1,2,1,1])
    draw(0,shot())
    assert.equal(worlds[2],null)
    assert.ok(shutters[1].material.defines.SMOOTH_EXPOSURE)
    const separate=shutters[1].material.uniforms
    for(const key of ['horizon','travel','subject','scale'])assert.deepEqual(separate[key].value,fused[key].value)
    driver.fail='allocation'
    draw(4,shot())
    assert.equal(worlds[3],null)
    assert.equal(reads[1],reads[2])
    assert.deepEqual([post.length,copies.length,reads.length,shutters.length],[1,2,3,3])
    driver.fail=''
    size.set(1280,720)
    activateGraphics({quality:'low'})
    draw(4,shot())
    assert.ok(!shutters[3].material.defines.SMOOTH_EXPOSURE)
    assert.deepEqual([post.length,copies.length,reads.length,shutters.length],[1,3,4,4])
  } finally { cleanup() }
})

test('interrupted High projection or presentation preserves counters and cannot expose the next still',()=>{
  const {draw,shot,copies,renderer,driver,current,reads,cleanup}=drivingDisplay()
  try {
    activateGraphics({quality:'high'})
    renderer.info.autoReset=false
    assert.throws(()=>draw(4,target=>{shot()(target); throw Error('projection')}),/projection/)
    assert.ok(renderer.autoClear && !renderer.info.autoReset)
    assert.equal(current(),null)
    driver.fail='copy'
    assert.throws(()=>draw(4,shot()),/copy interrupted/)
    assert.ok(renderer.autoClear && !renderer.info.autoReset)
    assert.equal(current(),null)
    driver.fail=''
    draw(4)
    assert.equal((copies.at(-1)!.material as T.ShaderMaterial).uniforms.horizon.value.length(),0)
    assert.equal(reads.length,0)
  } finally { cleanup() }
})

test('the smooth exposure follows High shader detail without carrying history between presets',()=>{
  const camera=new T.PerspectiveCamera()
  const frame={position:new T.Vector3(),right:new T.Vector3(1,0,0),forward:new T.Vector3(0,0,-1),curvature:0}
  try {
    for(const quality of ['high','medium','high','low'] as const) {
      activateGraphics({quality})
      const shutter=new Shutter()
      let copies=0,passes=0
      const renderer={
        autoClear:true,info:{autoReset:true},
        getDrawingBufferSize:(size:T.Vector2)=>size.set(2376,1432),
        copyFramebufferToTexture:()=>{copies++},
        render:(scene:T.Scene)=>{
          const quad=scene.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
          assert.equal(!!quad.material.defines.SMOOTH_EXPOSURE,quality==='high')
          passes++
        },
      } as unknown as T.WebGLRenderer
      shutter.draw(renderer,camera,frame,frame.position,36,0,0,false,false,false)
      assert.equal(copies,0)
      shutter.draw(renderer,camera,frame,frame.position,36,0,.01,false,false,false)
      assert.equal(copies,1)
      assert.equal(passes,1)
      assert.ok(renderer.autoClear && renderer.info.autoReset)
      shutter.dispose()
    }
  } finally { activateGraphics({quality:'low'}) }
})
