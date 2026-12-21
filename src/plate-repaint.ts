import type { Texture } from 'three'

// A kept car can be dealt another registration. Every atlas with a plate on it
// remembers how it was painted, so the whole sheet comes out as a new one would.
const painters = new WeakMap<Texture,()=>Texture|null>()

export function repaintable<M extends Texture>(sheet:M, paint:()=>Texture|null) {
  painters.set(sheet,paint)
  return sheet
}

/** Paints the sheet again under the plate in force now. The texture object stays. */
export function repaint(sheet:Texture) {
  const fresh=painters.get(sheet)?.()
  if(!fresh) return false
  sheet.image=fresh.image
  sheet.needsUpdate=true
  return true
}
