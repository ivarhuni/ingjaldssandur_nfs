import * as T from 'three'
import { joinSheets, plainCopies, type Coach, type Sheet } from './coachwork'

// Parts of a modelled machine that move on their own: a fan, a fork, a chain.

/** One side of parts that were made once and mirrored. The right side comes first. */
export function half(sheet: Sheet, left: boolean): Sheet {
  const n = sheet.bake.length / 2, k = sheet.index.length / 2, from = left ? n : 0
  const part = <A extends Float32Array>(a: A, size: number) => a.slice(from * size, (from + n) * size)
  return { position: part(sheet.position, 3), normal: part(sheet.normal, 3), uv: part(sheet.uv, 2), bake: part(sheet.bake, 1),
    index: sheet.index.slice(left ? k : 0, left ? 2 * k : k).map(i => i - from) }
}

export function dressed(geometry: T.BufferGeometry, material: T.Material) {
  const mesh = new T.Mesh(geometry, material)
  mesh.name = material.name
  mesh.castShadow = mesh.receiveShadow = material instanceof T.MeshStandardMaterial && !material.transparent
  return mesh
}

export interface Mover {
  coach: Coach
  /** 0 beside the camera, 1 on a plain graphics card. */
  close: 0 | 1
  /** What a finish of the file is made of here. */
  material(finish: string): T.Material
  /** A colour for every corner, where one finish holds many. */
  tint?(finish: string, sheet: Sheet): Float32Array | undefined
}

/** All parts of one name, about a point of their own. side 1 or -1 takes one half of what was made once and mirrored. */
export function moving({ coach, close, material, tint }: Mover, name: string, about: T.Vector3Tuple, side = 0) {
  const far = new Map(coach.parts([name], 2).map(({ finish, sheet }) => [finish as string, sheet])), [x, y, z] = about
  const own = (sheet: Sheet) => {
    const s = side ? half(sheet, side < 0) : sheet, position = s.position.slice()
    for (let i = 0; i < position.length; i += 3) { position[i] -= x; position[i + 1] -= y; position[i + 2] -= z }
    return { ...s, position }
  }
  return coach.parts([name], close).map(({ finish, sheet }) => {
    const geometry = joinSheets(undefined, own(sheet), 0), plain = far.get(finish), copy = plain && own(plain)
    plainCopies.set(geometry, copy ? { far: copy, rise: 0, shade: joinSheets(undefined, copy, 0), tint: tint?.(finish, copy) } : { rise: 0, shade: geometry })
    return dressed(geometry, material(finish))
  })
}
