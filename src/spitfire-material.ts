// Paint, metal and glass for the Spitfire. The valley's coat shader lacquers
// what is called enamel: this paint is matt, and 'Polished alloy' is metal.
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

/** Matt paint: the lens sees the wings along their whole length from behind, and lacquer throws the low light back at it as a white glow. */
export function paintwork(textures?: {map: T.Texture, normal: T.Texture}) {
  const m = new T.MeshPhysicalMaterial({name: P.name, roughness: P.roughness, metalness: P.metalness, specularIntensity: P.specular, vertexColors: !textures})
  if (textures) {
    m.map = textures.map
    m.normalMap = textures.normal
    m.normalScale.set(.8, .8)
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
