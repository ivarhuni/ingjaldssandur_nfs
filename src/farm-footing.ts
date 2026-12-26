import * as T from 'three'
import { activeGraphics } from './graphics'
import { corners, laySquare } from './ground-sheet'
import type { Frame } from './farm-kit'
import type { Turf } from './meadow-plan'
import { herbOut } from './meadow-size'
import type { SkyLight } from './sky'
import type { Steps } from './steps'

// The ground beside four farm buildings, fitted to the walls that stand on it.
// art/blender/farms/footings.py has worked out, every nine centimetres of a
// plot 48 metres across, how much sky the walls, steps and eaves take away and
// what the lamps at the doors reach without going through a corner. Here that
// becomes one sheet over the ground of a farm. Without the file, on Low, and
// where not all of a farm's houses stand, the painted patches of FarmKit stay.

const side = 512, layers = 4, across = 48
/** What a building lays on the ground: its plot, how many share it, and for the one it is measured from where its middle lies. */
const plots: Record<string, { layer: number, parts: number, middle?: readonly [number, number] }> = {
  brekka: { layer: 0, parts: 1, middle: [0, 0] },
  // Six metres east of its middle, so that both sheep houses lie on it to their far doors.
  'brekka-garage': { layer: 1, parts: 3, middle: [6, 0] },
  'brekka-sheepFront': { layer: 1, parts: 3 },
  'brekka-sheepBack': { layer: 1, parts: 3 },
  astun: { layer: 2, parts: 1, middle: [0, 0] },
  // Both wings of the barn at Hraun are measured from the middle of its parcel (farm-parcels.ts).
  'barn-hraun': { layer: 3, parts: 2, middle: [1.75, -4.45] },
  'barn-hraun-wing': { layer: 3, parts: 2 },
}

let data: Uint8Array<ArrayBuffer> | undefined

/** Hands in the four plots, two numbers a place: lost sky and lamp light. Nothing takes them away. */
export function deliverPlots(all?: Uint8Array<ArrayBuffer>) {
  if (all && all.length !== side * side * layers * 2) throw Error('Unexpected size of the footings')
  data = all
}

/** The four lie two by two in one picture. The browser unpacks it beside the game. */
export async function readPlots(bytes: ArrayBuffer) {
  const picture = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = picture.width
  canvas.height = picture.height
  const brush = canvas.getContext('2d', { willReadFrequently: true })!
  brush.drawImage(picture, 0, 0)
  picture.close()
  if (canvas.width !== 2 * side || canvas.height !== 2 * side) throw Error('Unexpected size of the footings')
  const all = new Uint8Array(side * side * layers * 2)
  for (let l = 0, k = 0; l < layers; l++) {
    const tile = brush.getImageData(l % 2 * side, (l >> 1) * side, side, side).data
    for (let i = 0; i < tile.length; i += 4) { all[k++] = tile[i]; all[k++] = tile[i + 1] }
  }
  deliverPlots(all)
}

/** The plot a building of this name belongs to, when there is one to lay. */
export const plotOf = (id: string) => data && activeGraphics().model !== 'low' ? plots[id] : undefined

function halved(from: Uint8Array) {
  const small = side / 2, out = new Uint8Array(small * small * 2)
  for (let y = 0, k = 0; y < small; y++) for (let x = 0; x < small; x++) for (let c = 0; c < 2; c++) {
    const i = (2 * y * side + 2 * x) * 2 + c
    out[k++] = from[i] + from[i + 2] + from[i + 2 * side] + from[i + 2 * side + 2] + 2 >> 2
  }
  return out
}

/** The plots of one farm, a layer each. A world that ends empties every picture it showed (scene-assets.ts), so no two farms share one. */
function plotMap(all: Uint8Array, found: readonly { layer: number }[]) {
  const size = activeGraphics().model === 'high' ? side : side / 2, own = new Uint8Array(size * size * 2 * found.length)
  found.forEach(({ layer }, i) => {
    const plot = all.subarray(layer * side * side * 2, (layer + 1) * side * side * 2)
    own.set(size === side ? plot : halved(plot), i * size * size * 2)
  })
  const map = new T.DataArrayTexture(own, size, size, found.length)
  map.name = 'Farms · footings'
  map.format = T.RGFormat
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

/** How much of the lamps' light the eye finds on the ground under each sky. */
export const lampGlow = (light: SkyLight) => light === 'day' ? 0 : light === 'sunset' ? .36 : 1
/** The most the lamps give, and how dark the ground gets where no sky is left. The sun fills half of that by day. */
const under = (light: SkyLight) => ({ lamp: .25 * lampGlow(light), dark: light === 'day' ? .19 : .38 })

export const plotName = 'Farm footings'

/** Another hour over the same farm. */
export function lightPlots(mesh: T.Object3D, light: SkyLight) {
  if (mesh.name !== plotName || !(mesh instanceof T.Mesh)) return
  const { lamp, dark } = under(light), { uniforms } = mesh.material
  uniforms.lamp.value = lamp
  uniforms.dark.value = dark
}

/** The two metre grid of a sheet is the ground's own, so rounding alone would decide which of the two is seen. A thousandth towards the lens moves nothing in the picture. */
export const above = 'mvPosition.xyz *= .999;'

/** The same plot for the grass: its soil is as dark as the ground, and along the walls, where the eaves keep the rain off, none stands. */
const turf = ({ plots, dark }: Record<string, T.IUniform>): Turf => () => ({ shade: true, cover: new T.ShaderMaterial({
  name: 'Meadow · shaded footing', uniforms: { plots, dark }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.SrcAlphaFactor,
  vertexShader: 'attribute vec3 place; varying vec3 plot; void main() { plot = place; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: herbOut + /* glsl */`
    uniform highp sampler2DArray plots;
    uniform float dark;
    varying vec3 plot;
    void main() {
      float lost = texture(plots, plot).r;
      vec2 m = plot.xy * ${across}.;
      float ragged = sin(m.x * 2.3 + 2. * sin(m.y * 1.7)) * sin(m.y * 2.9 + 1.6 * sin(m.x * 1.3));
      float left = 1. - smoothstep(.10, .40, lost + .05 * ragged);
      // The map keeps its colours as light, the sheet above works on the display's numbers: about the square.
      float bright = 1. - dark * lost;
      gl_FragColor = vec4(vec3(bright * bright), left);
      herb = vec4(1., 1., 1., left);
    }
  `,
}) })

/** One sheet over all the plots of a farm, on the very triangles of the ground, and only where there is something to see. */
export function* plotSteps(found: readonly { layer: number, frame: Frame }[], height: (x: number, z: number) => number, light: SkyLight): Steps<T.Mesh | undefined> {
  if (!data || !found.length) return
  const all = data, position: number[] = [], place: number[] = [], index: number[] = []
  for (const [own, { layer, frame: { origin, yaw } }] of found.entries()) {
    const c = Math.cos(yaw), s = Math.sin(yaw), reach = across / 2 * (Math.abs(c) + Math.abs(s))
    const local = (x: number, z: number) => [c * (x - origin.x) - s * (z - origin.z), s * (x - origin.x) + c * (z - origin.z)]
    const marked = (x: number, z: number) => {
      for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) {
        const [u, v] = local(x + i / 4, z + j / 4), column = Math.floor((u / across + .5) * side), row = Math.floor((v / across + .5) * side)
        if (column < 0 || row < 0 || column >= side || row >= side) continue
        const k = ((layer * side + row) * side + column) * 2
        if (all[k] > 2 || all[k + 1] > 2) return true
      }
      return false
    }
    const first = position.length / 3, numbered = corners((x, z) => {
      const [u, v] = local(x, z)
      position.push(x, height(x, z), z)
      place.push(u / across + .5, v / across + .5, own)
    }), corner = (x: number, z: number) => first + numbered(x, z)
    let n = 0
    for (let z = 2 * Math.floor((origin.z - reach) / 2); z < origin.z + reach; z += 2) for (let x = 2 * Math.floor((origin.x - reach) / 2); x < origin.x + reach; x += 2) {
      if (!marked(x, z)) continue
      laySquare(height, x, z, corner, index)
      if (++n % 32 === 0) yield
    }
    yield
  }
  if (!index.length) return
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('place', new T.Float32BufferAttribute(place, 3))
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
    name: plotName,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), plots: { value: plotMap(all, found) }, lamp: { value: under(light).lamp }, dark: { value: under(light).dark } },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: true,
    // What is there keeps its own share of light from the sky, which the picture carries in its alpha.
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: /* glsl */`
      attribute vec3 place;
      varying vec3 plot;
      varying float range, burning;
      #include <fog_pars_vertex>
      void main() {
        plot = place;
        // How far the lamps are on. A home whose sign is dark has a word in it (lit-homes.ts).
        burning = 1.;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        range = length(mvPosition.xyz);
        ${above}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */`
      uniform highp sampler2DArray plots;
      uniform float lamp, dark;
      varying vec3 plot;
      varying float range, burning;
      #include <fog_pars_fragment>
      void main() {
        // Seen flat along the ground a pixel is much longer than it is wide. Four looks along it instead of smaller copies.
        vec2 across = dFdx(plot.xy), down = dFdy(plot.xy), way = dot(across, across) > dot(down, down) ? across : down;
        vec2 seen = .25 * (texture(plots, vec3(plot.xy - .375 * way, plot.z)).rg + texture(plots, vec3(plot.xy - .125 * way, plot.z)).rg
          + texture(plots, vec3(plot.xy + .125 * way, plot.z)).rg + texture(plots, vec3(plot.xy + .375 * way, plot.z)).rg);
        seen *= (1. - smoothstep(150., 260., range)) * (1. - smoothstep(.06, .25, length(way)));
        // The same warm colour as the painted lamps of FarmKit.
        gl_FragColor = vec4(.84, .37, .085, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 warm = gl_FragColor.rgb;
        // The air in front of the ground is not in the shade.
        gl_FragColor = vec4(0., 0., 0., 1.);
        #include <fog_fragment>
        #ifdef USE_FOG
          warm = warm * (1. - fogFactor) + gl_FragColor.rgb;
        #endif
        float lit = lamp * burning * seen.g, shade = dark * seen.r;
        gl_FragColor = vec4(mix(gl_FragColor.rgb * shade, warm, lit), 1. - (1. - shade) * (1. - lit));
      }
    `,
  }))
  mesh.name = plotName
  mesh.userData.turf = turf(mesh.material.uniforms)
  mesh.renderOrder = -1
  return mesh
}
