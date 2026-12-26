import * as T from 'three'
import { materialsOf } from './pristine'

type Program = {usedTimes:number, destroy():void}
type Listener = (event:{type:'dispose',target:T.Material})=>void
const listeners=(material:T.Material)=>[...(material as unknown as {_listeners?:{dispose?:Listener[]}})._listeners?.dispose ?? []]

// Half of the custom shaders hang on no mesh of the scene: the air, the plan of
// the meadow, the passes of the picture. Their owners let go of them the moment
// a race ends. While a scene is held they wait with the rest.
let waiting:Set<T.Material>|undefined
// Three's own listener, which frees the program: the one that most materials have.
let threes:Listener|undefined
const letGo=T.ShaderMaterial.prototype.dispose
T.ShaderMaterial.prototype.dispose=function() {
  if(!waiting) {letGo.call(this);return}
  waiting.add(this)
  // Only the program waits. Clouds, shadows and tables that end with this material end now.
  if(threes) for(const free of listeners(this)) if(free!==threes) {
    this.removeEventListener('dispose',free as never)
    free.call(this,{type:'dispose',target:this})
  }
}

// Linking a race's shaders costs more than sending them their uniforms for a
// minute. Three drops a program with its last material, so every new scene
// linked the same ones again. Hold those of a scene that ends until the next
// one has been drawn, then let go of what it did not use.
export class KeptPrograms {
  private held:Program[] = []
  // A custom shader is looked up by a number that dies with its last material.
  private shaders = new Set<T.Material>()

  constructor(private readonly renderer:T.WebGLRenderer) {}

  /** Call before the scene is freed. The returned materials must not be disposed. */
  hold(scene:T.Object3D):ReadonlySet<T.Material> {
    this.release(scene)
    this.held=[...(this.renderer.info.programs ?? []) as unknown as Program[]]
    for(const program of this.held) program.usedTimes++
    const count=new Map<Listener,number>()
    let most=1
    for(const material of materialsOf(scene)) {
      if(material instanceof T.ShaderMaterial) this.shaders.add(material)
      for(const listener of listeners(material)) {
        const n=(count.get(listener) ?? 0)+1
        count.set(listener,n)
        if(n>most) {most=n;threes=listener}
      }
    }
    waiting=this.shaders
    return this.shaders
  }

  /** Something else goes before the next scene is drawn: a race that was made ready and is not driven. Its programs wait with the rest. */
  holdMore() {
    const known=new Set(this.held)
    for(const program of (this.renderer.info.programs ?? []) as unknown as Program[]) if(!known.has(program)) {
      program.usedTimes++
      this.held.push(program)
    }
    waiting=this.shaders
  }

  /** The workshop or the tour comes next, not a race. What they throw away goes at once. */
  settle() { if(waiting===this.shaders) waiting=undefined }

  /** The next scene has drawn every program it needs. */
  release(scene:T.Object3D) {
    if(waiting===this.shaders) waiting=undefined
    const live=materialsOf(scene), programs=(this.renderer.info.programs ?? []) as unknown as Program[]
    for(const material of this.shaders) if(!live.has(material)) material.dispose()
    this.shaders.clear()
    // As releaseProgram in three's WebGLPrograms. After a lost context the list is a new one.
    for(const program of this.held) {
      if(--program.usedTimes) continue
      const i=programs.indexOf(program)
      if(i<0) continue
      programs[i]=programs[programs.length-1]
      programs.pop()
      program.destroy()
    }
    this.held=[]
  }
}

// Three asks the driver for three logs per program before its first use, and
// each answer is a trip to the GPU process. Ask only when the link failed.
export function logFailedLinksOnly(gl:WebGL2RenderingContext|WebGLRenderingContext) {
  const program=gl.getProgramInfoLog, shader=gl.getShaderInfoLog
  let failed=false
  gl.getProgramInfoLog=linked=>{
    failed=!gl.getProgramParameter(linked,gl.LINK_STATUS)
    return failed ? program.call(gl,linked) : ''
  }
  gl.getShaderInfoLog=compiled=>failed ? shader.call(gl,compiled) : ''
}

// Chrome keeps asking the driver by itself about every program it was told to
// link, until that link is done. Delete one meanwhile, as when somebody leaves
// the garage while the next cars are still linking, and each of its questions is
// an error. So ask before the delete: a program that is still linking goes when
// it is done.
const linked=0x91b1 // COMPLETION_STATUS_KHR
export function finishBeforeDelete(gl:WebGL2RenderingContext|WebGLRenderingContext,
  later:(again:()=>void)=>void=again=>{setTimeout(again,40)}) {
  const ask=gl.getProgramParameter, free=gl.deleteProgram, leaving=new WeakSet<WebGLProgram>()
  // Nobody has to wait for a program that is on its way out.
  gl.getProgramParameter=(program:WebGLProgram,what:number)=>
    what===linked && leaving.has(program) ? true : ask.call(gl,program,what)
  gl.deleteProgram=(program:WebGLProgram|null)=>{
    if(!program || leaving.has(program)) return
    leaving.add(program)
    // A driver that never answers gets a minute.
    let left=1500
    const go=()=>{
      if(left-->0 && !gl.isContextLost() && gl.getExtension('KHR_parallel_shader_compile') && ask.call(gl,program,linked)===false) return later(go)
      free.call(gl,program)
    }
    go()
  }
}
