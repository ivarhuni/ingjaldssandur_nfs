// Reads public/cars/hlada.car: the workshop at Brekka as Blender built and lit
// it (art/blender/hlada). Tables are packed so that they squeeze well: every
// axis apart, every byte of a number apart, corners as steps from the last one.

type Numbers = Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Int16Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | Float32Array<ArrayBuffer>
const kinds = { uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array }
interface Table { at: number, size: number, type: keyof typeof kinds, count: number, wide: number }
interface PictureSpot { at: number, size: number, w: number, h: number }
export interface Span { name: string, at: number, n: number }
export interface ArtSpan extends Span { first: number, points: number, place: string }
export interface BarnHead {
  tables: Record<string, Table>
  pictures: Record<string, PictureSpot>
  low: number[]
  size: number[]
  /** The brightest a point and the floor get, by light: the door, the bulbs, the cloths. */
  top: number[]
  floorTop: number[]
  spans: Span[]
  art: ArtSpan[]
  /** Half the width and length of the room. */
  half: number[]
  /** How far the normals leaned when it was measured from which side light comes. */
  lean: number
  /** Waves of corrugated iron on one tile of it. */
  waves: number
}

/** Puts the bytes of a table back in order. */
export function gather(raw: Uint8Array, { type, count, wide }: Pick<Table, 'type' | 'count' | 'wide'>): Numbers {
  const Kind = kinds[type], out = new Kind(count * wide), bytes = new Uint8Array(out.buffer), each = Kind.BYTES_PER_ELEMENT, total = count * wide
  if (raw.length !== total * each) throw Error('A table of the workshop has ' + raw.length + ' bytes instead of ' + total * each)
  for (let b = 0, k = 0; b < each; b++) for (let c = 0; c < wide; c++) for (let i = 0, to = c * each + b; i < count; i++, to += wide * each) bytes[to] = raw[k++]
  return out
}
/** Corners were written as steps, a small one either way as a small number. */
export function corners(steps: Uint32Array) {
  const out = new Uint32Array(steps.length)
  for (let i = 0, at = 0; i < steps.length; i++) out[i] = at += steps[i] >>> 1 ^ -(steps[i] & 1)
  return out
}
async function inflate(bytes: Uint8Array<ArrayBuffer>) {
  const wire = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(wire).arrayBuffer())
}

export class BarnFile {
  readonly head: BarnHead
  private readonly body: number
  constructor(private readonly bytes: ArrayBuffer) {
    const view = new DataView(bytes)
    if (view.getUint32(0, true) !== 0x3143464e) throw Error('Not a workshop')
    const long = view.getUint32(4, true)
    this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, long)))
    this.body = 8 + long
  }
  private slice({ at, size }: { at: number, size: number }) { return new Uint8Array(this.bytes, this.body + at, size) }
  async table(name: string) {
    const spot = this.head.tables[name]
    if (!spot) throw Error('The workshop has no ' + name)
    return gather(await inflate(this.slice(spot)), spot)
  }
  /** A picture, first row first. */
  async picture(name: string, size?: { w: number, h: number }) {
    const spot = this.head.pictures[name]
    if (!spot) throw Error('The workshop has no picture ' + name)
    const smaller: ImageBitmapOptions = size ? { resizeWidth: size.w, resizeHeight: size.h, resizeQuality: 'medium' } : {}
    return createImageBitmap(new Blob([this.slice(spot)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...smaller })
  }
}
