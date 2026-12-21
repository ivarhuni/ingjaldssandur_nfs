import * as T from 'three'
import { materialsOf } from './pristine'

type Program = {usedTimes:number, destroy():void}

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
    for(const material of materialsOf(scene)) if(material instanceof T.ShaderMaterial) this.shaders.add(material)
    return this.shaders
  }

  /** The next scene has drawn every program it needs. */
  release(scene:T.Object3D) {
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
