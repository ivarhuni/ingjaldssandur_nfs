import * as T from 'three'

// The sun inside the cabin. A small picture of the trim, taken from the sun
// anew every frame, holds the shade of the wheel, the arms and the pillars:
// it runs over the dials and across the driver's lap when the road turns.

export const sunSize=1536
/** What stands in the way of the sun is on this layer as well. Glass is not. */
export const solid=5
const reach=1.18
/** A stand-in for the graphics card, as the tests of the stage use, cannot fill a picture of its own. */
export const paints=(renderer?:T.WebGLRenderer):renderer is T.WebGLRenderer=>!!renderer?.setRenderTarget

export class SunMap {
  readonly map={value:null as T.DepthTexture|null}
  readonly frame={value:new T.Matrix4()}
  private readonly target:T.WebGLRenderTarget
  private readonly lens=new T.OrthographicCamera(-reach,reach,reach,-reach,.1,4.1)
  private readonly dark=new T.MeshBasicMaterial({name:'Cockpit shade',side:T.DoubleSide,colorWrite:false})
  private readonly stage=new T.Scene()
  private readonly at=new T.Vector3()
  private readonly way=new T.Vector3()
  private blank=true

  /** middle is the point of the cabin that everything of note lies around. */
  constructor(private readonly middle:T.Vector3) {
    const depth=new T.DepthTexture(sunSize,sunSize,T.UnsignedIntType)
    depth.compareFunction=T.LessEqualCompare
    depth.minFilter=depth.magFilter=T.LinearFilter
    this.target=new T.WebGLRenderTarget(sunSize,sunSize,{depthTexture:depth,generateMipmaps:false})
    this.target.texture.name='Unused beside the shade of a cabin'
    this.map.value=depth
    this.stage.overrideMaterial=this.dark
    this.stage.matrixWorldAutoUpdate=false
    this.lens.layers.set(solid)
  }

  /** sun points to it, in the cabin. shown is false when none shines. */
  draw(renderer:T.WebGLRenderer, root:T.Object3D, sun:T.Vector3, shown:boolean) {
    if (!shown && this.blank) return
    const {lens,stage,target}=this, {shadowMap,info,autoClear}=renderer, before=renderer.getRenderTarget(), {autoUpdate,needsUpdate}=shadowMap, {autoReset}=info, scissor=renderer.getScissorTest()
    this.at.copy(this.middle).applyMatrix4(root.matrixWorld)
    this.way.copy(sun).transformDirection(root.matrixWorld)
    lens.position.copy(this.at).addScaledVector(this.way,2.1)
    lens.up.set(0,Math.abs(this.way.y)>.94 ? 0 : 1,Math.abs(this.way.y)>.94 ? 1 : 0)
    lens.lookAt(this.at)
    lens.updateMatrixWorld()
    this.frame.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(lens.projectionMatrix).multiply(lens.matrixWorldInverse).multiply(root.matrixWorld)
    // Not a child of this stage: only drawn from it.
    stage.children[0]=root
    if (!shown) stage.children.length=0
    shadowMap.autoUpdate=shadowMap.needsUpdate=info.autoReset=false
    renderer.autoClear=false
    renderer.setScissorTest(false)
    try {
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(stage,lens)
      this.blank=!shown
    } finally {
      stage.children.length=0
      renderer.setRenderTarget(before)
      renderer.autoClear=autoClear
      renderer.setScissorTest(scissor)
      info.autoReset=autoReset
      shadowMap.autoUpdate=autoUpdate
      shadowMap.needsUpdate=needsUpdate
    }
  }

  dispose() { this.target.dispose(); this.target.depthTexture?.dispose(); this.dark.dispose() }
}
