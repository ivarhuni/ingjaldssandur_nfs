import * as T from 'three'

// The fine surface of everything a toy is made of, from one grey picture
// (art/blender/toys/skins.py): height, brightness and a mask for each
// material. The slopes are worked out here, once, when the game starts.
export const toyLayers = ['film', 'hay', 'wood', 'gold', 'metal', 'paint', 'vinyl', 'mat', 'cloth', 'knit', 'stone', 'turf', 'snow', 'lid', 'coil', 'macro'] as const
const side = 512

/** Red and green lean along u and v, blue is brightness, alpha the mask. The last layer keeps its three pictures as they are. */
export function toySlopes(grey: Uint8Array | Uint8ClampedArray, stride = 1) {
  const layers = toyLayers.length, wide = 3 * side, out = new Uint8Array(layers * side * side * 4)
  const at = (l: number, x: number, y: number, part: number) => grey[((l * side + (side - 1 - y)) * wide + part * side + x) * stride]
  for (let l = 0, k = 0; l < layers; l++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++, k += 4) {
    if (l === layers - 1) {
      out[k] = at(l, x, y, 0)
      out[k + 1] = at(l, x, y, 1)
      out[k + 2] = at(l, x, y, 2)
      out[k + 3] = 255
      continue
    }
    // The pictures close on themselves.
    const e = at(l, x + 1 & side - 1, y, 0) - at(l, x - 1 & side - 1, y, 0), n = at(l, x, y + 1 & side - 1, 0) - at(l, x, y - 1 & side - 1, 0)
    out[k] = Math.max(0, Math.min(255, 128 - 3.5 * e))
    out[k + 1] = Math.max(0, Math.min(255, 128 - 3.5 * n))
    out[k + 2] = at(l, x, y, 1)
    out[k + 3] = at(l, x, y, 2)
  }
  return out
}

function texture(data: Uint8Array<ArrayBuffer>, size: number) {
  const map = new T.DataArrayTexture(data, size, size, toyLayers.length)
  map.name = 'Toys · fine surface'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

export const toySkins = {
  /** Flat until the picture is here. */
  map: new T.Uniform<T.DataArrayTexture>(texture(new Uint8Array(4 * toyLayers.length).fill(128), 1)),
  async read(bytes: ArrayBuffer) {
    const picture = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    const brush = canvas.getContext('2d', { willReadFrequently: true })!
    brush.drawImage(picture, 0, 0)
    picture.close()
    if (canvas.width !== 3 * side || canvas.height !== side * toyLayers.length) throw Error('Unexpected size of the toy skins')
    this.map.value = texture(toySlopes(brush.getImageData(0, 0, canvas.width, canvas.height).data, 4), side)
  },
}
