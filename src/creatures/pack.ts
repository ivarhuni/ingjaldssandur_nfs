// The bodies drawn in art/animals and written to public/animals: three copies of
// each animal with the bones that carry its skin. A file is NFC1, the length of
// a JSON header, the header, then plain buffers on four-byte borders. Without
// its file an animal is drawn the old way, or not at all, so nothing waits for one.

const kinds = { uint8: Uint8Array, uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, float32: Float32Array }
interface Slice { at: number; n: number; type: keyof typeof kinds }
interface Copy {
  triangles: number
  index: Slice; position: Slice & { low: number[]; size: number[] }; normal: Slice; joint: Slice; weight: Slice; mark: Slice; coat: Slice
}
export interface Bone { name: string; parent: number; at: readonly [number, number, number] }
export interface Measure { stand: number; muzzle: readonly number[]; sole: readonly number[]; tall: number; long: number; [more: string]: unknown }

export class Pack {
  readonly bones: readonly Bone[]
  readonly measure: Measure
  private readonly copies: Copy[]
  private readonly from: number
  constructor(readonly name: string, private readonly bytes: ArrayBuffer) {
    const view = new DataView(bytes)
    if (view.getUint32(0, false) !== 0x4e464331) throw Error('Not a file of an animal: ' + name)
    const length = view.getUint32(4, true)
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, length))) as { bones: Bone[]; measure: Measure; copies: Copy[] }
    this.from = 8 + length
    this.bones = head.bones
    this.measure = head.measure
    this.copies = head.copies
  }
  get levels() { return this.copies.length }
  bone(name: string) { return this.bones.findIndex(b => b.name === name) }
  /** The middle of the left eye, in the pose the body was drawn in. */
  eye(): [number, number, number] {
    const { position, joint, low, size } = this.copy(0), sum = [0, 0, 0]
    let n = 0
    for (let i = 0; i < joint.length / 4; i++) {
      if (joint[4 * i + 3] !== 5) continue
      const at = [0, 1, 2].map(k => low[k] + position[3 * i + k] / 65535 * size[k])
      if (at[0] <= 0) continue
      n++
      at.forEach((x, k) => { sum[k] += x })
    }
    return sum.map(x => x / Math.max(1, n)) as [number, number, number]
  }
  copy(level: number) {
    const c = this.copies[Math.min(level, this.copies.length - 1)]
    const read = ({ at, n, type }: Slice) => new kinds[type](this.bytes, this.from + at, n)
    return { triangles: c.triangles, low: c.position.low, size: c.position.size, index: read(c.index), position: read(c.position), normal: read(c.normal),
      joint: read(c.joint), weight: read(c.weight), mark: read(c.mark), coat: read(c.coat) }
  }
}

export const species = ['sheep', 'horse', 'gull', 'raven', 'dog', 'fox', 'calf'] as const
export type Species = typeof species[number]
const packs = new Map<string, Pack>()
/** An animal's file, once it is here. */
export const packOf = (name: Species): Pack | undefined => packs.get(name)
export function keepPack(name: Species, bytes: ArrayBuffer) { packs.set(name, new Pack(name, bytes)) }

async function fetched(from: string, name: Species): Promise<ArrayBuffer> {
  // The offline page carries them inside itself (scripts/portable.mjs).
  const inside = document.getElementById('beast-' + name)?.textContent?.trim()
  if (inside) return Uint8Array.from(atob(inside), c => c.charCodeAt(0)).buffer
  const answer = await fetch(from + name + '.beast')
  if (!answer.ok) throw Error(name + '.beast ' + answer.status)
  return answer.arrayBuffer()
}
/** Reads every file. Never throws: without its file an animal is drawn the old way, or stays at home. */
export async function loadAnimals(from: string) {
  await Promise.all(species.map(async name => {
    try { if (!packs.has(name)) keepPack(name, await fetched(from, name)) }
    catch (reason) { console.warn('No body for the ' + name, reason) }
  }))
}
