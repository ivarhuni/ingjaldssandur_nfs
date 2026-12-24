// Paint, metal and glass for the Spitfire. The names are what the valley
// coat shader looks for: 'Coach enamel' is lacquered, 'Polished alloy' metal.
import * as T from 'three'
import { spitfireSpec as S } from './spitfire-spec'
import type { Painted } from './spitfire-livery'

const P = S.materials.paint

/** The atlas pixel data as this aeroplane's own textures: the stage disposes them when the scene closes. */
export function atlasTextures(painted: Painted) {
  const make = (data: Uint8Array, colour: boolean) => {
    const t = new T.DataTexture(data, painted.size, painted.size, T.RGBAFormat)
    t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace
    t.generateMipmaps = true
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping
    t.needsUpdate = true
    return t
  }
  return {map: make(painted.albedo, true), normal: make(painted.normal, false)}
}

/** Coach enamel: clearcoated paint. The panel-line normal map is also the clearcoat's, which ignores normalMap. */
export function enamel(textures?: {map: T.Texture, normal: T.Texture}) {
  const m = new T.MeshPhysicalMaterial({name: P.name, roughness: P.roughness, metalness: P.metalness, clearcoat: P.clearcoat,
    clearcoatRoughness: P.clearcoat_roughness, vertexColors: !textures})
  if (textures) {
    m.map = textures.map
    m.normalMap = m.clearcoatNormalMap = textures.normal
    m.normalScale.set(.8, .8)
    m.clearcoatNormalScale.set(.8, .8)
  }
  return m
}

/** Hood glass: nearly clear face-on, a bright sheen at grazing angles. */
export function hoodGlass() {
  const m = new T.MeshPhysicalMaterial({name: 'Hood glass', color: 0xc9dce6, roughness: .05, metalness: 0, transparent: true,
    opacity: 1, depthWrite: false, side: T.DoubleSide})
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = min(1., abs(dot(normalize(normal), normalize(vViewPosition))));
      diffuseColor.a = mix(.08, .72, pow(1. - facing, 3.));
      #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'spitfire-hood-glass'
  return m
}
