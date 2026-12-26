import * as T from 'three'

// What a driver can draw light into. WebGL 2 promises only bytes. Nearly every
// machine adds floats of all sizes, some old and some small ones half floats
// alone, and a few neither. Each family of targets asks here before it is made,
// so what a driver lacks costs one effect and never the picture.

export type Attachment = Pick<T.RenderTargetOptions, 'format' | 'type' | 'internalFormat'>

/** Half floats: the drawn light itself, a mirror's picture, the grass seen from above. */
export let halves = true
/** Packed small floats and single 32-bit ones, which only the full extension brings. */
let full = true
/** Whether the driver can draw into 32-bit floats, for a map that keeps times and places. */
export const wholeFloats = () => full
/** Samples a half float can have, for targets that have edges of their own. */
let counts: readonly number[] = [4, 2]

export function askDriver(r: T.WebGLRenderer) {
  const has = (name: string) => r.extensions?.has?.(name) ?? true
  full = has('EXT_color_buffer_float')
  halves = full || has('EXT_color_buffer_half_float')
  const gl = r.getContext() as WebGL2RenderingContext
  counts = halves ? [...(gl.getInternalformatParameter?.(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) ?? [4, 2]) as Int32Array] : []
}
/** How the world itself is kept, best first: light above white where the driver can. */
export const worldTypes = (): readonly T.TextureDataType[] => halves ? [T.HalfFloatType, T.UnsignedByteType] : [T.UnsignedByteType]

/** Light without a share of anything: glow, shafts, sparks. */
export const plainLight = (): Attachment => full ? { format: T.RGBFormat, type: T.UnsignedInt101111Type } : halves ? { type: T.HalfFloatType } : {}
/** One distance in metres. A half float keeps a thousandth of it, which is plenty for shade and blur. */
export const oneDistance = (): Attachment => full ? { format: T.RedFormat, type: T.FloatType } : { format: T.RedFormat, type: T.HalfFloatType }
/** How the world was drawn last. Metal keeps one pipeline for all targets alike, and makes a new one for every other kind. */
export const worldDrawing = { samples: 0, stencil: false }
/** The most samples up to wanted. */
export const samplesUpTo = (wanted: number) => counts.filter(n => n <= wanted).reduce((a, b) => Math.max(a, b), 0)
