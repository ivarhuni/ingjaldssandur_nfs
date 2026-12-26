import * as T from 'three'
import { yardName, yardWear } from './brekka-yard'
import { courseBoxes } from './course-culling'
import { freshlyCut } from './hay-rows'
import { clearings, printClearings } from './meadow-clear'
import { Daylight, landPlan } from './meadow-ground'
import { hayKind, herbGLSL, mostKinds } from './meadow-herbs'
import { forMap, linkAhead } from './link-ahead'
import { herbOut, nearPlan, reachOf, type PlanSize } from './meadow-size'
import { tidy, tidyGLSL } from './meadow-tidy'
import type { HeathTracks } from './rough-tracks'

// The ground as the grass sees it: a map of the turf round the lens, drawn
// from straight above with the terrain's own shader. Each texel holds the
// colour of the soil and, in alpha, how tall the grass stands there. The depth
// buffer is the height of the ground. Blades look all of it up at their root,
// so they always match the hillside they grow from.
//
// The map wraps round: a place in the valley has one texel, wherever the lens
// is. Driving on redraws the squares that come into reach, one each frame.
//
// A second map holds what grows there besides grass (meadow-herbs.ts): the
// kind of flower, how rough and how dry the ground is, and in alpha how
// thickly the flowers stand.

const roof = 1500, near = 1, far = 1900
/** The grass may ask for ground this far from the lens. */
export const reachOfPlan = reachOf(nearPlan)

/** The uniforms are called after the map: meadowPlan, meadowLie and meadowHerb, or farPlan and so on. */
export const planGLSL = ({ across, texels }: PlanSize = nearPlan, map = 'meadow') => /* glsl */`
  uniform sampler2D ${map}Plan;
  uniform highp sampler2D ${map}Lie;
  uniform sampler2D ${map}Herb;
  vec2 onPlan(vec2 ground) { return vec2(ground.x,-ground.y) * ${(1 / across).toFixed(8)}; }
  vec4 turfAt(vec2 ground) { return textureLod(${map}Plan,onPlan(ground),0.); }
  vec4 herbAt(vec2 ground) { return textureLod(${map}Herb,onPlan(ground),0.); }
  // How high cut hay lies. The kinds do not mix, so its edges are blended here.
  float hayOn(ivec2 at) { vec4 v = texelFetch(${map}Herb,at & ${texels - 1},0); return abs(v.r*${mostKinds}. - ${hayKind}.) < .5 ? v.a : 0.; }
  float ridgeAt(vec2 ground) {
    vec2 at = vec2(ground.x,-ground.y) * ${(texels / across).toFixed(4)} - .5, cell = floor(at), f = at - cell;
    ivec2 i = ivec2(cell);
    return mix(mix(hayOn(i),hayOn(i+ivec2(1,0)),f.x),mix(hayOn(i+ivec2(0,1)),hayOn(i+ivec2(1,1)),f.x),f.y);
  }
  float meadowDepth(ivec2 at) { return texelFetch(${map}Lie,at & ${texels - 1},0).r; }
  // Depth has no filter of its own. The terrain is flat between its corners.
  float groundAt(vec2 ground) {
    vec2 at = vec2(ground.x,-ground.y) * ${(texels / across).toFixed(4)} - .5, cell = floor(at), f = at - cell;
    ivec2 i = ivec2(cell);
    float d = mix(mix(meadowDepth(i),meadowDepth(i+ivec2(1,0)),f.x),mix(meadowDepth(i+ivec2(0,1)),meadowDepth(i+ivec2(1,1)),f.x),f.y);
    return ${(roof - near).toFixed(1)} - d * ${(far - near).toFixed(1)};
  }
`

const misty = 'float mist = exp(-abs(p.y'
const stripped = 'col = farmland(col, packedStone, along, lateral, broad, mottle, turf, grit);'
const lipped = 'gravel *= 1. - verge;'
const plots = 'float gravel = max(bank,'

/** Turn the terrain's fragment shader into the one that draws the map. */
export function planFragment(source: string, { range } = nearPlan) {
  const swap = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error('The terrain shader has changed: ' + from)
    source = source.replace(from, () => to)
  }
  // The colour has to suit every distance a blade is seen from.
  swap('float range = length(cameraPosition - point);', 'float range = ' + range.toFixed(1) + ';')
  // The wind moves the blades instead of the paint below them.
  swap('gust = smoothstep(.4,.72,bend.r + .27 * (bend.g - .43));', '')
  swap(plots, 'float lipSoil = 0.;\n    ' + plots)
  swap(lipped, lipped + '\n      lipSoil = verge * bare;')
  swap(stripped, 'vec3 unmade = col;\n    ' + stripped)
  swap('void main() {', herbGLSL() + (source.includes(tidyGLSL) ? '' : tidyGLSL) + '\n  void main() {')
  const end = source.indexOf(misty)
  if (end < 0) throw Error('The terrain shader has changed: ' + misty)
  return herbOut + source.slice(0, end) + /* glsl */`{
    float laid = distance(col,unmade) / max(.05,dot(unmade,vec3(.3333)));
    float sod = smoothstep(3.4,6.2,altitude) * smoothstep(2.7,6.,coverage.z) * (1. - smoothstep(.04,.4,coverage.x))
              * smoothstep(.58,.79,n.y) * (1. - smoothstep(.12,.5,rock)) * (1. - smoothstep(168.,262.,altitude));
    sod *= 1. - smoothstep(.16,.42,laid);
    // Worn away at the lip of the road, in tongues and islands.
    float lip = coverage.y + 1.5 * (turf.r - .5) + 1.1 * (mottle.g - .43);
    sod *= smoothstep(-.05,.95,lip) * (1. - .9 * lipSoil);
    // Rank and uncut beside the road, grazed short on the open hill, in
    // tussocks with paths between them.
    float tuft = clamp(.5 + 1.25 * (mottle.r - .5) + .9 * (turf.g - .43) + .7 * (broad.g - .43),0.,1.);
    float verge = 1. - smoothstep(3.,15.,coverage.y + 9. * (broad.r - .5));
    float tall = mix(.24 + .36 * tuft,.56 + .42 * tuft,verge);
    float crop = 0., ridge = 0.;
    // The hayfields: thick and even where they stand, stubble where they are cut.
    vec2 plot = base + vec2(676.46,1917.8);
    vec2 lie = plot;
    plot = (vec2(plot.x - .32 * plot.y,plot.y) - vec2(-384.,-160.)) / vec2(1024.,4096.);
    if (all(greaterThan(plot,vec2(0.))) && all(lessThan(plot,vec2(1.)))) {
      vec4 tile = textureLod(hay,plot,0.);
      float inside = smoothstep(.2,2.4,tile.r * 25.5 - 5. + 1.2 * (turf.r - .5));
      // Fields that were cut last are stubble with the hay still in rows. Those cut least stand high, the rest are half and half.
      float edge = tile.r * 25.5 - 5.;
      float cut = max(smoothstep(.25,.62,tile.a) * smoothstep(.40,.55,broad.g + .5 * (mottle.r - .5)),step(${(freshlyCut - .02).toFixed(3)},tile.a));
      ridge = hayRow(lie,textureLod(hay,plot,0.).ga,edge,broad,mottle) * inside;
      tall = mix(tall,mix(.70 + .22 * tuft,.20 + .07 * tuft,cut),inside);
      crop = inside;
    }
    float strip = max(max(-along,along-dimensions.x),abs(lateral)-dimensions.y*.5);
    tall *= mix(.24,1.,smoothstep(2.,13.,strip + 4. * (mottle.r - .5)));
    vec2 spot = floor(gl_FragCoord.xy);
    float lot = fract(52.9829189 * fract(dot(spot,vec2(.06711056,.00583715))));
    herb = herbsOf(base,coverage.y,coverage.z,altitude,crop,lot);
    // Lupines shade the grass below them; cotton grass stands in short sedge.
    if (abs(herb.r * ${mostKinds}. - 9.) < .5) tall = mix(tall,.55,herb.a);
    if (abs(herb.r * ${mostKinds}. - 5.) < .5) tall = mix(tall,.36 + .2 * tuft,herb.a);
    if (abs(herb.r * ${mostKinds}. - 15.) < .5) tall = mix(tall,.13 + .10 * tuft,herb.a);
    // Cut hay is a kind of its own: it stands for how high the ridge is.
    if (ridge > .06) { herb = vec4(${(hayKind / mostKinds).toFixed(6)},0.,1.,ridge); tall = .5; }
    tall = tidied(base,tall,turf.r,herb);
    gl_FragColor = vec4(sRGBTransferEOTF(vec4(max(col,0.),1.)).rgb,sod * tall);
    }
  }
  `
}

/** The painted ground (Medium's shader, and High where the pictures of the new land are missing) as the plan draws it. */
function painted(from: T.ShaderMaterial, size: PlanSize) {
  // No lights: the sun is part of the paint, and shadows fall on the blades themselves.
  // With them three would fill the terrain's own uniforms from this empty scene.
  const plain = { ...from.defines }
  // Lamps shine on the blades themselves too, and would only stain the map.
  delete plain.LAMPS
  const turf = new T.ShaderMaterial({ name: 'Meadow plan', defines: plain, uniforms: { ...from.uniforms, ...tidy.uniforms },
    vertexShader: from.vertexShader, fragmentShader: from.fragmentShader, toneMapped: false })
  turf.customProgramCacheKey = () => from.customProgramCacheKey() + '-meadow-plan-' + size.range
  turf.onBeforeCompile = (shader, renderer) => {
    from.onBeforeCompile.call(from, shader, renderer)
    shader.fragmentShader = planFragment(shader.fragmentShader, size)
  }
  return turf
}

// Whatever stands on the ground or lies on it keeps the grass from growing
// through. Sunk by this much, a floor or a deck disappears below the turf and
// a roof does not.
const sink = .9

const blockVertex = /* glsl */`
  #include <common>
  #include <batching_pars_vertex>
  void main() {
    #include <begin_vertex>
    #include <batching_vertex>
    #ifdef USE_BATCHING
      transformed = (batchingMatrix * vec4(transformed,1.)).xyz;
    #endif
    #ifdef USE_INSTANCING
      transformed = (instanceMatrix * vec4(transformed,1.)).xyz;
    #endif
    vec4 place = modelMatrix * vec4(transformed,1.);
    place.y -= ${sink};
    gl_Position = projectionMatrix * viewMatrix * place;
  }
`

// The second map has to be written by whatever is drawn into the first.
const gateFragment = herbOut + 'void main() { gl_FragColor = vec4(0.); herb = vec4(0.); }'

type Square = { i: number, j: number, drawn: boolean }
/** A sheet on the ground that wears the grass down, or shades it, brings the material for it along as userData.turf (farm-apron.ts, farm-footing.ts). */
export type Turf = () => { cover: T.ShaderMaterial, /** It takes light from the soil: every new light on the soil needs it again. */ shade?: boolean }
type Section = { index: ArrayLike<number>, boxes: readonly T.Box3[], size: number }
const box = new T.Box3()
let quads = new Uint32Array(6 * 4096)

// Three uses the sphere centre to sort even an uncullable mesh. A change
// of index buffer must not make it scan the entire valley again. Every
// square in both surveys uses the same static positions, and Three takes
// its bounds over those positions independently of the index and range.
const surveyBounds = new WeakMap<T.BufferAttribute | T.InterleavedBufferAttribute, T.Sphere>()

export class MeadowPlan {
  readonly target: T.WebGLRenderTarget
  readonly uniforms: { meadowPlan: T.IUniform<T.Texture>, meadowLie: T.IUniform<T.Texture>, meadowHerb: T.IUniform<T.Texture> }
  private readonly scene: T.Scene
  private readonly daylight?: Daylight
  private readonly camera: T.OrthographicCamera
  private readonly squares: Square[]
  private readonly span: number
  private readonly owned: { dispose(): void }[] = []
  private readonly sections: Section[]
  /** The terrain below each square, and only that. */
  private readonly beds: T.Mesh[]
  private readonly blocks: { mesh: T.Mesh, reach: T.Box3, shade?: boolean }[] = []
  private readonly corners: Readonly<Record<string, T.BufferAttribute | T.InterleavedBufferAttribute>>
  private turn = 0
  /** A new light on a square that is already there. */
  private relit = false
  /** Squares drawn so far, for tests and measurements. */
  count = 0

  /** ground are the terrain's sections; still is what stands in the valley and never moves. */
  constructor(ground: readonly T.Mesh<T.BufferGeometry>[], still: readonly T.Object3D[], private readonly size: PlanSize = nearPlan, valley?: { scene: T.Scene, noise: T.Texture }) {
    const { across, texels, parts } = size, span = this.span = across / parts
    this.target = new T.WebGLRenderTarget(texels, texels, { count: 2, type: T.HalfFloatType, format: T.RGBAFormat, internalFormat: 'RGBA16F',
      minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: false, stencilBuffer: false })
    const herb = this.target.textures[1]
    herb.type = T.UnsignedByteType
    herb.internalFormat = null
    herb.minFilter = herb.magFilter = T.NearestFilter
    herb.name = 'Meadow · what grows there'
    this.camera = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, near, far)
    this.squares = Array.from({ length: parts * parts }, () => ({ i: NaN, j: NaN, drawn: false }))
    const depth = new T.DepthTexture(texels, texels, T.UnsignedIntType)
    depth.name = 'Meadow · height of the ground'
    this.target.depthTexture = depth
    this.target.texture.name = 'Meadow · turf from above'
    this.uniforms = { meadowPlan: { value: this.target.texture }, meadowLie: { value: depth }, meadowHerb: { value: herb } }
    this.camera.rotation.x = -Math.PI / 2
    const from = ground[0].material
    let turf: T.Material
    if (from instanceof T.MeshStandardMaterial) {
      // The new land is lit by the sun and sky of its scene, and so is the map.
      if (!valley) throw Error('No light for the map of the ground')
      turf = landPlan(from, valley.noise)
      this.daylight = new Daylight(valley.scene)
    } else turf = painted(from as T.ShaderMaterial, size)
    this.scene = this.daylight?.scene ?? new T.Scene()
    this.owned.push(turf)
    // All sections share their corners. Only the triangles differ.
    this.corners = ground[0].geometry.attributes
    this.sections = ground.map(section => {
      const { index, boundingSphere } = section.geometry, known = courseBoxes.get(section)
      return { index: index!.array, size: known?.indicesPerBox ?? index!.count, boxes: known?.boxes ?? [boundingSphere!.getBoundingBox(new T.Box3())] }
    })
    this.beds = this.squares.map(() => {
      const mesh = new T.Mesh(new T.BufferGeometry(), turf)
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false
      // How tall the grass stands does not change with the light.
      mesh.onBeforeRender = renderer => { if (this.relit) renderer.getContext().colorMask(true, true, true, false) }
      mesh.onAfterRender = renderer => { if (this.relit) renderer.getContext().colorMask(true, true, true, true) }
      this.scene.add(mesh)
      return mesh
    })
    this.block(still)
    this.scene.matrixWorldAutoUpdate = false
    this.scene.updateMatrixWorld(true)
  }

  /** Something came to stand there after the valley was sown: a table, a hot spring. No grass grows through it. */
  stand(things: readonly T.Object3D[]) {
    this.block(things)
    this.scene.updateMatrixWorld(true)
    this.forget()
  }

  private block(still: readonly T.Object3D[]) {
    const gate = new T.ShaderMaterial({ name: 'Meadow blocker', vertexShader: blockVertex, side: T.DoubleSide, toneMapped: false,
      fragmentShader: gateFragment, depthFunc: T.GreaterDepth, depthWrite: false })
    this.owned.push(gate)
    const growing = /grass|pasture|sedge|verge|fescue|seed head|leaves|shelterbelt|contact shadow|wire|banner|halo|glint|sheep|wool|bell|flag|lens|nameplate|signal|streak|locality|marker|ÍslandsDEM|Áin|cross current|wheel paths|peat ruts|aggregate|talus|turn panels|direction|post/i
    for (const root of still) {
      root.updateWorldMatrix(true, true)
      root.traverse(node => {
        const own = (node.userData.turf as Turf | undefined)?.(), yard = node.name === yardName || !!own, shade = own?.shade
        if (!(node instanceof T.Mesh) || Array.isArray(node.material) || node.material.transparent && !yard) return
        if (growing.test(node.name) || !node.geometry.attributes.position) return
        // Of a building that is simplified far away, the near one stands here.
        for (let up: T.Object3D = node; up.parent; up = up.parent) if (up.parent instanceof T.LOD && up.parent.levels[0].object !== up) return
        let mesh: T.Mesh
        const reach = new T.Box3()
        if (node instanceof T.InstancedMesh) {
          const copy = new T.InstancedMesh(node.geometry, gate, 0)
          copy.instanceMatrix = node.instanceMatrix
          copy.count = node.count
          copy.computeBoundingBox()
          reach.copy(copy.boundingBox!)
          mesh = copy
        } else if (node instanceof T.BatchedMesh || node.geometry instanceof T.InstancedBufferGeometry) return
        else {
          let cover = gate
          if (own) this.owned.push(cover = own.cover)
          else if (yard) {
            this.owned.push(cover = yardWear(node))
            cover.fragmentShader = herbOut + cover.fragmentShader.replace(/\}\s*$/, 'herb = gl_FragColor; }')
          }
          mesh = new T.Mesh(node.geometry, cover)
          if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
          reach.copy(node.geometry.boundingBox!)
        }
        mesh.name = node.name
        mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false
        mesh.matrix.copy(node.matrixWorld)
        mesh.renderOrder = 1
        // A whole course of gravel is cut to the square like it is to a lens.
        const trim = courseBoxes.has(node) ? node : undefined
        mesh.onBeforeRender = (...draw) => {
          trim?.onBeforeRender(...draw)
          if (!yard) draw[0].getContext().colorMask(false, false, false, true)
          else if (this.relit) draw[0].getContext().colorMask(true, true, true, false)
        }
        mesh.onAfterRender = (...draw) => {
          trim?.onAfterRender(...draw)
          if (!yard || this.relit) draw[0].getContext().colorMask(true, true, true, true)
        }
        this.scene.add(mesh)
        this.blocks.push({ mesh, reach: reach.applyMatrix4(node.matrixWorld), shade })
      })
    }
  }

  private readonly dug = new Map<T.InstancedMesh, { mesh: T.Mesh, reach: T.Box3 }>()
  /** Ground that people dig up while they play: nothing grows over the instances of this mesh. Call again when there are more. */
  clear(node: T.InstancedMesh) {
    let own = this.dug.get(node)
    if (!own) {
      const from = this.blocks.length
      this.block([node])
      own = this.blocks[from]
      if (!own) return
      this.dug.set(node, own)
    }
    (own.mesh as T.InstancedMesh).count = node.count
    node.computeBoundingBox()
    own.reach.copy(node.boundingBox!)
    const { span } = this, { min, max } = own.reach
    for (const s of this.squares) if (max.x > s.i * span && min.x < (s.i + 1) * span && max.z > -(s.j + 1) * span && min.z < -s.j * span) s.drawn = false
  }
  /** Ground that a mission has trodden bare. The fourth number of its colour says how bare it is. */
  bare(earth: T.Mesh) {
    const cover = new T.ShaderMaterial({ name: 'Meadow · trodden bare', toneMapped: false, side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending,
      blendSrc: T.ZeroFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 color; varying float worn; void main() { worn = color.a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: herbOut + 'varying float worn; void main() { gl_FragColor = vec4(0., 0., 0., smoothstep(.05, .75, worn)); herb = gl_FragColor; }' })
    this.owned.push(cover)
    earth.updateWorldMatrix(true, false)
    if (!earth.geometry.boundingBox) earth.geometry.computeBoundingBox()
    const mesh = new T.Mesh(earth.geometry, cover)
    mesh.name = earth.name
    mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false
    mesh.matrix.copy(earth.matrixWorld)
    mesh.matrixWorld.copy(earth.matrixWorld)
    mesh.renderOrder = 1
    this.scene.add(mesh)
    this.blocks.push({ mesh, reach: earth.geometry.boundingBox!.clone().applyMatrix4(earth.matrixWorld) })
    this.forget()
  }

  /** The triangles of the terrain that touch a square. */
  private bed(slot: number) {
    const { span } = this, { i, j } = this.squares[slot], left = i * span, right = left + span, front = -j * span, back = front - span
    const { array } = this.corners.position, mesh = this.beds[slot]
    let n = 0
    for (const { index, boxes, size } of this.sections) boxes.forEach(({ min, max }, b) => {
      if (min.x > right || max.x < left || min.z > front || max.z < back) return
      // Each piece of ground is two triangles, a b c and b d c, with a in its lowest corner and d in its highest.
      for (let k = b * size, end = Math.min(index.length, k + size); k < end; k += 6) {
        const a = 3 * index[k], d = 3 * index[k + 4]
        if (array[a] > right || array[d] < left || array[a + 2] > front || array[d + 2] < back) continue
        if (n + 6 > quads.length) {
          const more = new Uint32Array(2 * quads.length)
          more.set(quads)
          quads = more
        }
        for (let m = 0; m < 6; m++) quads[n++] = index[k + m]
      }
    })
    // A slot revisits a new piece of ground every 64 m. Keep its GPU buffer
    // and vertex bindings. A two-metre grid plus the boundary cells fits the
    // initial store. Finer terrain (the bridge on 624) can grow it on demand.
    let indices = mesh.geometry.index
    if (!indices || indices.count < n) {
      this.strip(mesh.geometry)
      const geometry = mesh.geometry = new T.BufferGeometry()
      for (const [name, attribute] of Object.entries(this.corners)) geometry.setAttribute(name, attribute)
      const bounds = surveyBounds.get(this.corners.position)
      if (bounds) geometry.boundingSphere = bounds
      else {
        geometry.computeBoundingSphere()
        surveyBounds.set(this.corners.position, geometry.boundingSphere!)
      }
      const capacity = Math.max(n, 6 * (span / 2 + 2) ** 2)
      indices = new T.BufferAttribute(new Uint32Array(capacity), 1).setUsage(T.DynamicDrawUsage)
      geometry.setIndex(indices)
    }
    indices.array.set(quads.subarray(0, n))
    indices.clearUpdateRanges()
    if (n) indices.addUpdateRange(0, n)
    indices.needsUpdate = true
    mesh.geometry.setDrawRange(0, n)
  }

  /** Free a bed without the corners, which are the terrain's. */
  private strip(geometry: T.BufferGeometry) {
    for (const name of Object.keys(geometry.attributes)) geometry.deleteAttribute(name)
    geometry.dispose()
  }

  /** Wheel tracks through the grass: how many of them this map knows, and from which race. */
  private known = 0
  private era = 0
  private cleared = clearings.turn

  /** Bring the squares round the lens up to date. Everything within reach is drawn at once, the rest in turn. The clouds need new light on the ground: one square every so many pictures, some after the others. */
  follow(renderer: T.WebGLRenderer, eye: T.Vector3, reach: number, moving: boolean, tracks?: HeathTracks, pace = 2, beat = 0) {
    if (tracks && tracks.era !== this.era) { this.era = tracks.era; if (this.known) this.forget(); this.known = 0 }
    if (this.cleared !== clearings.turn) { this.cleared = clearings.turn; this.forget() }
    const { span, size: { parts } } = this, wrap = (n: number) => ((n % parts) + parts) % parts
    const left = Math.round(eye.x / span) - parts / 2, low = Math.round(-eye.z / span) - parts / 2
    const due: { slot: number, gap: number }[] = []
    this.squares.forEach((square, slot) => {
      const a = slot % parts, b = Math.floor(slot / parts)
      const i = left + wrap(a - left), j = low + wrap(b - low)
      if (square.i !== i || square.j !== j) Object.assign(square, { i, j, drawn: false })
      if (square.drawn) return
      const dx = Math.max(i * span - eye.x, eye.x - (i + 1) * span, 0), dz = Math.max(j * span + eye.z, -eye.z - (j + 1) * span, 0)
      due.push({ slot, gap: Math.hypot(dx, dz) })
    })
    due.sort((a, b) => a.gap - b.gap)
    let count = due.findIndex(({ gap }) => gap > reach)
    // Allocate every slot during the first survey behind the loading
    // screen. Otherwise the far corners each allocate on a playable frame.
    if (count < 0 || !this.count) count = due.length
    // One square ahead of need. With none left, the light on the oldest is renewed.
    const list = due.slice(0, Math.max(1, count)).map(({ slot }) => slot)
    if (!list.length && moving && this.turn % pace === beat) list.push(Math.floor(this.turn / pace) % this.squares.length)
    this.turn++
    if (list.length) this.draw(renderer, list, tracks)
    // What the wheels have pressed down since, a few metres at a time: the car still hides it.
    if (!tracks || !list.length && tracks.laid - this.known < 6 && this.turn % 6) return
    const fresh = tracks.reach(this.known)
    if (fresh) this.draw(renderer, this.squares.flatMap(({ i, j, drawn }, slot) => drawn && !list.includes(slot) &&
      fresh.max.x > i * span && fresh.min.x < (i + 1) * span && fresh.max.z > -(j + 1) * span && fresh.min.z < -j * span ? [slot] : []), tracks, this.known)
    this.known = tracks.laid
  }

  /** Hands its programs to the driver, for the first map it draws. */
  link(renderer: T.WebGLRenderer, tracks?: HeathTracks) {
    forMap(renderer, () => {
      linkAhead(renderer, this.scene, this.camera)
      tracks?.link(renderer, this.camera)
    })
  }

  /** The place was cut: draw it all again, or only what lies round one place. */
  forget(x?: number, z = 0, radius = 0) {
    const { span } = this
    for (const square of this.squares) if (x === undefined || square.i * span < x + radius && (square.i + 1) * span > x - radius && square.j * span < radius - z && (square.j + 1) * span > -z - radius) square.drawn = false
  }

  private draw(renderer: T.WebGLRenderer, slots: readonly number[], tracks?: HeathTracks, since = -1) {
    const { target, camera, scene, span, size: { texels, parts } } = this, part = texels / parts, shadows = renderer.shadowMap
    const before = renderer.getRenderTarget(), clear = renderer.autoClear, auto = shadows.autoUpdate, due = shadows.needsUpdate
    const alpha = renderer.getClearAlpha(), colour = renderer.getClearColor(new T.Color())
    shadows.autoUpdate = shadows.needsUpdate = false
    this.daylight?.follow()
    renderer.setClearColor(0x000000, 0)
    try {
      for (const slot of slots) {
        const square = this.squares[slot], { i, j } = square, x = slot % parts * part, y = Math.floor(slot / parts) * part
        this.relit = square.drawn
        renderer.autoClear = !this.relit
        if (!this.relit) this.bed(slot)
        box.min.set(i * span, -Infinity, -(j + 1) * span)
        box.max.set((i + 1) * span, Infinity, -j * span)
        // The very first square asks for all of them, behind the loading screen: a whale in the
        // third bend has a shape of its own, and its program must not be linked on the road.
        for (const { mesh, reach, shade } of this.blocks) mesh.visible = (shade || !this.relit) && (!this.count || reach.intersectsBox(box))
        target.viewport.set(x, y, part, part)
        target.scissor.set(x, y, part, part)
        camera.position.set((i + .5) * span, roof, -(j + .5) * span)
        camera.updateMatrixWorld()
        // A fresh survey fills every square. Let the first clear wipe the
        // whole map, including the empty strip that warms the rut shader.
        // Then a new valley and a reused one begin with the same map.
        const first = !this.count && tracks && !tracks.laid
        target.scissorTest = !first
        renderer.setRenderTarget(target)
        if (first) tracks.print(renderer, camera)
        if (since >= 0) { tracks!.print(renderer, camera, since); continue }
        this.beds[slot].visible = true
        renderer.render(scene, camera)
        this.beds[slot].visible = false
        tracks?.print(renderer, camera, 0, this.relit)
        if (!this.relit) printClearings(renderer, camera)
        square.drawn = true
        this.count++
      }
    } finally {
      renderer.setRenderTarget(before)
      renderer.autoClear = clear
      renderer.setClearColor(colour, alpha)
      shadows.autoUpdate = auto
      shadows.needsUpdate = due
    }
  }

  dispose() {
    this.target.depthTexture?.dispose()
    this.target.dispose()
    for (const { geometry } of this.beds) this.strip(geometry)
    for (const one of this.owned) one.dispose()
    // Three keeps the places of an instanced mesh for the mesh that is drawn: here that is the copy, never the one that was dug.
    for (const { mesh } of this.dug.values()) (mesh as T.InstancedMesh).dispose()
  }
}
