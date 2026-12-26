import { Vector2, Vector3, Vector4, type IUniform, type Texture } from 'three'
import type { Cloudscape } from './cloudscape'
import { span } from './cloudscape-field'
import type { SkyLight } from './sky'
import type { SkyMood } from './sky-mood'

// The shadows of the clouds on the ground, on the ridges and on the cars. The
// same field that draws the clouds is looked through along the sun once, and
// laid out over the height of their feet (cloudscape.ts). The wind moves it.

export type CloudDeck = {
  /** How much sun comes through, over one round of the weather. */
  shade: IUniform<Texture>
  /** Where the clouds have drifted to, in metres. */
  drift: IUniform<Vector3>
  time: IUniform<number>
  /** Their feet in metres above the sea, the steps of the sun to the side per metre up, and how deep a shadow is. */
  frame: IUniform<Vector4>
}

// Below a heap of cloud the whole blue sky and its white flanks still shine, and the eye opens. Deeper than
// this a lawn under a cloud was near black and its shadows gone, while the next field lay in full sun.
const depths: Partial<Record<SkyLight, number>> = { day: .46, sunset: .46 }

export function cloudDeck(clouds: Cloudscape, mood: SkyMood, key: Vector3, time: IUniform<number>, light: SkyLight): CloudDeck | undefined {
  const depth = depths[light]
  if (depth === undefined) return
  return { ...clouds.cast, time, frame: { value: new Vector4(mood.clouds.base, key.x / key.y, key.z / key.y, depth) } }
}

export function cloudProjection(deck: CloudDeck) {
  return { cloudTile: deck.shade, cloudDrift: deck.drift, cloudFrame: deck.frame, cloudTime: deck.time }
}

/** The place in the shadow map of a point of the world. As the shader has it, for tests. */
export function shadowPlace({ frame, drift }: CloudDeck, at: Vector3, out = new Vector2()) {
  const f = frame.value, up = f.x - at.y
  return out.set(at.x + f.y * up + drift.value.x, at.z + f.z * up + drift.value.z).divideScalar(span)
}

export const cloudLightGLSL = /* glsl */`
  #ifdef CLOUD_LIGHT
    uniform sampler2D cloudTile;
    uniform vec3 cloudDrift;
    uniform vec4 cloudFrame;
    uniform float cloudTime;
    float cloudSun(vec3 position) {
      vec2 at = position.xz + cloudFrame.yz * (cloudFrame.x - position.y) + cloudDrift.xz;
      // One read at a fixed sharpness: both sides of a seam agree, and nothing sparkles far off.
      return mix(1., textureLod(cloudTile, at / ${span.toFixed(1)}, 0.).r, cloudFrame.w);
    }
  #endif
`
