import * as T from 'three'
import { farmSurfaces, wallTint } from '../../farm-surface'

// The snow on the roofs of Brekka lies in sheets a hand thick. Where a sheet
// ends it thins out on the iron, over half a metre and never in a straight line.

const cell = .18, reach = 3, iron = farmSurfaces.indexOf('iron'), white = farmSurfaces.indexOf('snow')

/** Seen from above, how much snow lies here: whole in the middle of a sheet, half at its edge, none a metre beside it. */
function lying(sheet: T.BufferGeometry) {
  const at = sheet.getAttribute('position'), make = sheet.getAttribute('make').array, tint = sheet.getAttribute('tint').array, index = sheet.index!.array, colour = new T.Color(0, 0, 0)
  const low = [Infinity, Infinity], high = [-Infinity, -Infinity]
  let count = 0
  for (let i = 0; i < at.count; i++) if (make[4 * i] === white) {
    const x = at.getX(i), z = at.getZ(i)
    low[0] = Math.min(low[0], x); low[1] = Math.min(low[1], z); high[0] = Math.max(high[0], x); high[1] = Math.max(high[1], z)
    colour.r += tint[4 * i] / 255; colour.g += tint[4 * i + 1] / 255; colour.b += tint[4 * i + 2] / 255
    count++
  }
  if (!count) return
  colour.multiplyScalar(1 / count)
  const edge = (2 * reach + 1) * cell, x0 = low[0] - edge, z0 = low[1] - edge, w = Math.ceil((high[0] - low[0] + 2 * edge) / cell), h = Math.ceil((high[1] - low[1] + 2 * edge) / cell)
  let map = new Float32Array(w * h)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2]
    if (make[4 * a] !== white) continue
    const ax = (at.getX(a) - x0) / cell, az = (at.getZ(a) - z0) / cell, bx = (at.getX(b) - x0) / cell, bz = (at.getZ(b) - z0) / cell, cx = (at.getX(c) - x0) / cell, cz = (at.getZ(c) - z0) / cell
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
    if (Math.abs(area) < 1e-6) continue
    for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)); j + .5 <= Math.max(az, bz, cz) && j < h; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); i + .5 <= Math.max(ax, bx, cx) && i < w; i++) {
      const x = i + .5, z = j + .5, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0002) map[j * w + i] = 1
    }
  }
  // Twice a running mean along and across.
  for (const [step, next, n, rows] of [[1, w, w, h], [w, 1, h, w], [1, w, w, h], [w, 1, h, w]] as const) {
    const out = new Float32Array(w * h)
    for (let r = 0; r < rows; r++) {
      let sum = 0
      for (let i = -reach; i < n; i++) {
        if (i + reach < n) sum += map[r * next + (i + reach) * step]
        if (i - reach - 1 >= 0) sum -= map[r * next + (i - reach - 1) * step]
        if (i >= 0) out[r * next + i * step] = sum / (2 * reach + 1)
      }
    }
    map = out
  }
  const texture = new T.DataTexture(Uint8Array.from(map, v => Math.round(255 * Math.min(1, Math.max(0, v)))), w, h, T.RedFormat)
  texture.magFilter = texture.minFilter = T.LinearFilter
  texture.needsUpdate = true
  return { texture, colour, from: new T.Vector4(x0, z0, 1 / (w * cell), 1 / (h * cell)) }
}

/** The iron that looks at the sky, a finger above itself. */
function plates(house: T.BufferGeometry) {
  const at = house.getAttribute('position'), normal = house.getAttribute('normal'), make = house.getAttribute('make').array, index = house.index!.array, position: number[] = [], lean: number[] = []
  for (let t = 0; t < index.length; t += 3) {
    if (make[4 * index[t]] !== iron || normal.getY(index[t]) < .4) continue
    for (let k = 0; k < 3; k++) { const i = index[t + k], x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i); position.push(at.getX(i) + .015 * x, at.getY(i) + .015 * y, at.getZ(i) + .015 * z); lean.push(x, y, z) }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(lean, 3))
  return g
}

function thin({ texture, colour, from }: NonNullable<ReturnType<typeof lying>>, walls?: { value: T.Vector3 }) {
  // The tone the sheets have at night, when the pale things of a farm step back (farm-surface.ts).
  const material = new T.MeshStandardMaterial({ name: 'Heim fyrir jól · snjór á þaki', color: colour.multiply(new T.Color(.91, .78, .74)), roughness: .75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  // As much light as the walls get, and none of their tint: snow has its own.
  const tint = wallTint('aurora')[2], fill = { get value() { return walls ? walls.value.z / tint : 1 } }
  material.customProgramCacheKey = () => 'jol-roof'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { roofSnow: { value: texture }, roofFrom: { value: from }, roofFill: fill })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 roofAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nroofAt = position.xz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 roofAt;
      uniform sampler2D roofSnow;
      uniform vec4 roofFrom;
      uniform float roofFill;
      float roofLot(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float roofCloth(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(roofLot(i),roofLot(i + vec2(1.,0.)),f.x),mix(roofLot(i + vec2(0.,1.)),roofLot(i + 1.),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float roofLies = texture2D(roofSnow,(roofAt - roofFrom.xy) * roofFrom.zw).r, roofBroken = .6 * roofCloth(roofAt * 2.7) + .4 * roofCloth(roofAt.yx * 7.9 + 3.7);
      diffuseColor.a *= .94 * smoothstep(.02 + .22 * roofBroken,.36 + .22 * roofBroken,roofLies);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= roofFill;')
  }
  return material
}

/** Thin snow round the sheets on every roof of a farm that has them. */
export class Roofs {
  private readonly laid: T.Mesh<T.BufferGeometry, T.Material>[] = []
  private readonly maps: T.Texture[] = []
  constructor(scene: T.Object3D | null, farm: string) {
    const houses: T.LOD[] = []
    scene?.traverse(node => { if (node instanceof T.LOD && String(node.userData.model).startsWith(farm)) houses.push(node) })
    for (const house of houses) {
      const near = house.levels.slice(0, 2).map(l => l.object as T.Mesh<T.BufferGeometry, T.Material>), last = near.at(-1), sheet = near[0]?.children.find((o): o is T.Mesh<T.BufferGeometry> => o instanceof T.Mesh && o.name.endsWith('· snow'))
      if (!last || !sheet?.geometry.index || !sheet.geometry.getAttribute('make')) continue
      const snow = lying(sheet.geometry)
      if (!snow) continue
      const geometry = plates(last.geometry), material = thin(snow, last.material.userData.farm?.farmFill)
      this.maps.push(snow.texture)
      for (const copy of near) {
        const mesh = new T.Mesh(geometry, material)
        mesh.name = 'Heim fyrir jól · snjór á þaki'
        mesh.receiveShadow = copy.receiveShadow
        copy.add(mesh)
        this.laid.push(mesh)
      }
    }
  }
  dispose() {
    for (const mesh of this.laid) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose() }
    for (const map of this.maps) map.dispose()
  }
}
