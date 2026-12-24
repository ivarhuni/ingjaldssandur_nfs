import * as T from 'three'
import { DisplayTarget } from './multisample'

// The floor of the workshop is polished, so the car stands on its own image.
// The room is drawn once more, half as large, by a lens below the floor. The
// floor's program (barn-glsl.ts) softens it by how rough the slab is and how
// far the mirrored thing stands from it.

const size = new T.Vector2(), aim = new T.Vector3(), up = new T.Vector3(), toMap = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1)

export class BarnMirror {
  readonly uniforms = {
    mirror: { value: null as T.Texture | null }, mirrorDepth: { value: null as T.Texture | null },
    mirrorMatrix: { value: new T.Matrix4() }, mirrorView: { value: new T.Vector4() },
  }
  private readonly lens = new T.PerspectiveCamera()
  private target?: DisplayTarget

  /** Draws what the floor mirrors for this lens. hidden stays out of it. */
  draw(renderer: T.WebGLRenderer, scene: T.Scene, view: T.PerspectiveCamera, hidden: readonly T.Object3D[]) {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(16, Math.round(size.x / 2)), h = Math.max(16, Math.round(size.y / 2))
    if (this.target?.width !== w || this.target.height !== h) {
      this.close()
      const target = this.target = new DisplayTarget(w, h, { type: T.HalfFloatType, format: T.RGBAFormat, internalFormat: 'RGBA16F', colorSpace: T.SRGBColorSpace,
        generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) })
      target.texture.name = 'What the workshop floor mirrors'
    }
    const { lens, uniforms: u } = this, target = this.target!
    view.updateMatrixWorld()
    lens.position.setFromMatrixPosition(view.matrixWorld)
    view.getWorldDirection(aim)
    up.set(0, 1, 0).applyQuaternion(view.quaternion)
    lens.up.set(-up.x, up.y, -up.z).negate()
    lens.position.y *= -1
    lens.lookAt(aim.set(lens.position.x + aim.x, lens.position.y - aim.y, lens.position.z + aim.z))
    lens.updateMatrixWorld()
    // Seen from below, left and right change places.
    lens.projectionMatrix.copy(view.projectionMatrix)
    lens.projectionMatrix.elements[8] *= -1
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    u.mirrorMatrix.value.copy(toMap).multiply(lens.projectionMatrix).multiply(lens.matrixWorldInverse)
    const { shadowMap, info, autoClear } = renderer, { autoUpdate, needsUpdate } = shadowMap, before = renderer.getRenderTarget()
    const shown = hidden.map(o => o.visible), { autoReset } = info
    for (const o of hidden) o.visible = false
    shadowMap.autoUpdate = shadowMap.needsUpdate = false
    renderer.autoClear = true
    info.autoReset = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, lens)
    } finally {
      renderer.setRenderTarget(before)
      renderer.autoClear = autoClear
      info.autoReset = autoReset
      shadowMap.autoUpdate = autoUpdate
      shadowMap.needsUpdate = needsUpdate
      hidden.forEach((o, i) => { o.visible = shown[i] })
    }
    u.mirror.value = target.texture
    u.mirrorDepth.value = target.depthTexture
    u.mirrorView.value.set(view.near, view.far, h, 1)
  }

  close() {
    this.uniforms.mirror.value = this.uniforms.mirrorDepth.value = null
    this.uniforms.mirrorView.value.w = 0
    this.target?.depthTexture?.dispose()
    this.target?.dispose()
    this.target = undefined
  }
}
