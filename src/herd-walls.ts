import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lots } from './creatures/flock'
import { fastNormals } from './fast-normals'
import { activeGraphics } from './graphics'
import { libraryMaterial, metreUV } from './material-library'

// Old walls of the farms: loose stones laid by hand, moss on top, one of them half
// fallen, one of them with its gap. And the timber that a fold is built of.

type Ground = (x: number, z: number) => number
interface Spot { x: number; z: number }

/** One hewn stone, a metre each way, no two alike. */
function stone(seed: number) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 2, 3), p = g.getAttribute('position'), random = lots(seed * 31 + 5), v = new T.Vector3(), push = Array.from({ length: 7 }, () => [random() * 6, random() * 6, random() * 6, random()])
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // Corners worn round, faces a little hollow, and a lean.
    const long = v.length(), k = .5 / Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)), round = .72 / long
    v.multiplyScalar(k * .62 + round * .38)
    let off = 0
    for (const [a, b, c, d] of push) off += Math.sin(v.x * 5 + a) * Math.sin(v.y * 5 + b) * Math.sin(v.z * 5 + c) * (.4 + d)
    v.multiplyScalar(1 + off * .045)
    v.x += v.y * .10 * Math.sin(seed)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  return fastNormals(g)
}

/** Grey basalt with lichen, and moss where the rain stays. */
function stoneMaterial(light: string) {
  const m = new T.MeshStandardMaterial({ name: 'Old wall', roughness: .96, metalness: 0 })
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 stoneAt; varying vec3 stoneUp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 laid = vec4(position,1.);
        #ifdef USE_INSTANCING
          laid = instanceMatrix*laid;
          stoneUp = normalize(mat3(instanceMatrix)*normal);
        #else
          stoneUp = normal;
        #endif
        stoneAt = (modelMatrix*laid).xyz;`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 stoneAt; varying vec3 stoneUp;
        float lotOf(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float grainOf(vec3 p) { vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
          return mix(mix(mix(lotOf(i),lotOf(i + vec3(1.,0.,0.)),f.x),mix(lotOf(i + vec3(0.,1.,0.)),lotOf(i + vec3(1.,1.,0.)),f.x),f.y),
            mix(mix(lotOf(i + vec3(0.,0.,1.)),lotOf(i + vec3(1.,0.,1.)),f.x),mix(lotOf(i + vec3(0.,1.,1.)),lotOf(i + 1.),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rough = grainOf(stoneAt*9.)*.55 + grainOf(stoneAt*31.)*.45, spot = grainOf(stoneAt*5.3 + 7.);
        diffuseColor.rgb *= .62 + .74*rough;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.47,.40),smoothstep(.66,.80,spot)*.62);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.27,.055),smoothstep(.74,.84,grainOf(stoneAt*7.7 + 31.))*.45);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.105,.135,.030),smoothstep(.25,.75,stoneUp.y + .55*(rough - .5) + .3*(spot - .5))*.88);`)
  }
  m.customProgramCacheKey = () => 'old-wall ' + light
  return m
}

/** Lays a wall of loose stones from a to b. near: where people come close; there the stones are small. */
export function stoneWall(ground: Ground, light: string, runs: readonly { a: Spot; b: Spot; high: number; fallen?: Spot }[], near: Spot, reach = 46) {
  const kinds = 5, rows: T.Matrix4[][] = Array.from({ length: kinds }, () => []), tints: number[][] = Array.from({ length: kinds }, () => []), random = lots(41), q = new T.Quaternion(), e = new T.Euler(), at = new T.Vector3(), size = new T.Vector3()
  const low = activeGraphics().model !== 'high'
  for (const { a, b, high, fallen } of runs) {
    const long = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / long, dz = (b.z - a.z) / long, yaw = Math.atan2(-dz, dx)
    let row = 0
    for (let y = 0; y < high; row++) {
      const course = .17 + .10 * random()
      for (let s = random() * .3; s < long;) {
        const x = a.x + dx * s, z = a.z + dz * s, far = Math.hypot(x - near.x, z - near.z), coarse = 1 + Math.min(2.2, Math.max(0, far - reach * .45) / reach * 1.6) * (low ? 1.8 : 1)
        const wide = (.30 + .34 * random()) * coarse, tall = course * (1 + (coarse - 1) * .7)
        // Where it has fallen the upper courses lie at its foot.
        const gone = fallen ? Math.max(0, 1 - Math.hypot(x - fallen.x, z - fallen.z) / 17) : 0, torn = gone * (.75 + .5 * Math.sin(s * .9) * Math.sin(s * .37))
        const lies = y > high * (1 - torn), k = Math.floor(random() * kinds)
        if (coarse > 1.4 && row % 2) { s += wide; continue }
        const off = lies ? (random() < .5 ? -1 : 1) * (.55 + 1.2 * random()) : (random() - .5) * .10, px = x - dz * off, pz = z + dx * off
        if (!lies || random() < .55) {
          e.set((random() - .5) * (lies ? 1.2 : .14), yaw + (random() - .5) * (lies ? 2 : .16) + (random() < .5 ? Math.PI : 0), (random() - .5) * (lies ? .9 : .12))
          at.set(px, ground(px, pz) + (lies ? tall * .3 : y + tall * .48), pz)
          size.set(wide * 1.06, tall * (lies ? 1.2 : 1.14), (.52 + .22 * random()) * (1 - .28 * y / high) * (lies ? .6 : 1))
          rows[k].push(new T.Matrix4().compose(at, q.setFromEuler(e), size))
          tints[k].push(.72 + .5 * random())
        }
        s += wide * .97
      }
      y += course * (1 + (low ? .4 : 0))
    }
  }
  const root = new T.Group(), material = stoneMaterial(light), tone = new T.Color()
  root.name = 'Gamlir garðar'
  rows.forEach((list, k) => {
    const mesh = new T.InstancedMesh(stone(k + 1), material, list.length)
    list.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, tone.setRGB(.150, .143, .135).multiplyScalar(tints[k][i])) })
    mesh.name = 'Old wall'
    mesh.castShadow = mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    root.add(mesh)
  })
  return root
}

/** Collects sawn timber and turns it into one body for each kind of wood. */
export class Timber {
  private readonly parts: T.BufferGeometry[] = []
  /** A plank from a to b: thick across the ground, high upwards. */
  plank(a: T.Vector3Tuple, b: T.Vector3Tuple, thick: number, high: number) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), long = from.distanceTo(to), g = metreUV(new T.BoxGeometry(long, high, thick), [this.parts.length * .37 % 2, this.parts.length * .53 % 2])
    const x = to.clone().sub(from).normalize(), z = new T.Vector3().crossVectors(x, new T.Vector3(0, 1, 0)).normalize(), y = new T.Vector3().crossVectors(z, x)
    g.applyMatrix4(new T.Matrix4().makeBasis(x, y, z).setPosition(from.add(to).multiplyScalar(.5)))
    this.parts.push(g)
    return this
  }
  /** A round post, thicker at its foot. */
  post(x: number, y: number, z: number, high: number, r = .075) {
    const g = new T.CylinderGeometry(r * .86, r * 1.05, high, 9, 1).translate(0, high / 2, 0)
    const uv = g.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * high, uv.getX(i) * r * 6.3)
    this.parts.push(g.translate(x, y, z))
    return this
  }
  get empty() { return !this.parts.length }
  build(name: string, wood: 'planks' | 'driftwood' = 'driftwood', color: T.ColorRepresentation = 0xffffff) {
    const plain = this.parts.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const key of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(key)) n.deleteAttribute(key); return n })
    const mesh = new T.Mesh(mergeGeometries(plain), libraryMaterial(wood, { color }))
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}
