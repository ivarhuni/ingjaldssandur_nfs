import * as T from 'three'
import { bakedLight } from './coachwork-body'
import { activeGraphics } from './graphics'
import { drain, type Steps } from './steps'
import { surround, surroundImage, Surroundings } from './surroundings'

// What a tractor is made of. Two materials do nearly all of it: enamel, the
// red paint with its chips, chalk and grime, and works, one draw that holds
// everything else from cast iron to vinyl. The bodies from
// art/blender/machines say for every corner how knocked about it is and how
// much oil it has seen. A block of solid noise turns that into chips and
// stains, so that they run round edges and need no unwrapped sheet.

/** In the order of TONES in art/blender/machines/machine.py. The last is paint in the colour of the corner, for src/machine-parts.ts. */
export const tones = ['iron', 'cast', 'steel', 'zinc', 'chrome', 'black', 'rubber', 'vinyl', 'brass', 'copper', 'alloy', 'silver', 'rust', 'blued',
  'cream', 'accent', 'dark', 'glossy', 'galvanised', 'scarlet', 'leather', 'gauge', 'white', 'yellow', 'crackle', 'polished', 'carbon', 'gold', 'own'] as const
export type Tone = typeof tones[number]

// Colour, roughness and metal of each, then what comes to light where it is worn off and how much metal that is.
const stuff: Record<Tone, readonly [number, number, number, number, number]> = {
  iron: [0x747a7a, .50, .20, 0x57504a, .55], cast: [0x4a4744, .70, .45, 0x7d7a75, .8], steel: [0xa3a7ab, .34, .92, 0xd2d4d6, .95],
  zinc: [0xb1ad99, .42, .88, 0x8a8478, .8], chrome: [0xdde2e6, .07, 1, 0xb9a98a, .8], black: [0x0b0c0e, .36, .0, 0x4d4a47, .7],
  rubber: [0x111112, .80, 0, 0x262524, 0], vinyl: [0x141416, .44, 0, 0x7a6a55, 0], brass: [0xb48c43, .34, .95, 0xd9b566, 1],
  copper: [0xb0603a, .34, .95, 0xd08a62, 1], alloy: [0xa4a6a4, .52, .78, 0xc9cbca, .9], silver: [0xb3b7b9, .38, .30, 0x4b4641, .5],
  rust: [0x55301d, .92, .10, 0x3a2b24, .3], blued: [0xb9bdc2, .24, .95, 0xd2d4d6, .95], cream: [0xe9dec1, .38, 0, 0x6d655c, .2],
  accent: [0xffffff, .34, 0, 0x5a554f, .5], dark: [0x040405, .95, 0, 0x040405, 0], glossy: [0x07080a, .12, 0, 0x2a2a2c, 0],
  galvanised: [0x8b9094, .50, .66, 0xc3c6c8, .92], scarlet: [0xb31217, .32, 0, 0x4a413b, .4], leather: [0x4d2f1e, .58, 0, 0x9a7a58, 0],
  gauge: [0x101113, .30, 0, 0x101113, 0], white: [0xe6e7e2, .24, 0, 0x6d6f70, .3], yellow: [0xf0b400, .22, 0, 0x4a453c, .3],
  crackle: [0x121316, .66, 0, 0x6a6c6e, .8], polished: [0xc8ccd0, .20, .96, 0xb0aea8, .9],
  carbon: [0x0b0c0e, .13, .0, 0x1b1c1e, 0], gold: [0xd39a35, .24, .92, 0xe2c68a, .95],
  own: [0xeee8e3, .33, 0, 0xa29d94, .35],
}
/** The colour a thing has from far off. */
export function toneColour(tone: number, red: T.Color, accent: T.Color, into = new T.Color()) {
  const name = tones[tone]
  return name === 'scarlet' ? into.copy(red) : name === 'accent' ? into.copy(accent) : into.setHex(stuff[name][0])
}

// ---- noise ----------------------------------------------------------------

const wide = 64
let noise: T.Data3DTexture | undefined
/** Red: soft clouds. Green: clouds with ever finer ones in them. Blue: sand. Alpha: the way to the nearest crack. */
export function* grainSteps(): Steps<T.Data3DTexture> {
  if (noise) return noise
  let state = 7919
  const random = () => { state = Math.imul(state ^ state >>> 15, 2246822519) + 1013904223 | 0; return (state >>> 8) / 0xffffff }
  const n = wide, total = n ** 3, sum = [new Float32Array(total), new Float32Array(total), new Float32Array(total)]
  for (const [cells, a, b, c] of [[4, .62, 0, 0], [8, .38, .46, 0], [16, 0, .33, .22], [32, 0, .21, .48]] as const) {
    const at = Float32Array.from({ length: cells ** 3 }, random), low: number[] = [], share: number[] = []
    for (let i = 0; i < n; i++) { const q = i * cells / n, f = q % 1; low.push(Math.floor(q)); share.push(f * f * (3 - 2 * f)) }
    let k = 0
    for (let z = 0; z < n; z++) {
      if (z && !(z & 15)) yield
      const z0 = low[z] * cells * cells, z1 = (low[z] + 1) % cells * cells * cells, fz = share[z]
      for (let y = 0; y < n; y++) {
        const y0 = low[y] * cells, y1 = (low[y] + 1) % cells * cells, fy = share[y]
        for (let x = 0; x < n; x++, k++) {
          const x0 = low[x], x1 = (x0 + 1) % cells, fx = share[x]
          const p = at[z0 + y0 + x0] * (1 - fx) + at[z0 + y0 + x1] * fx, q = at[z0 + y1 + x0] * (1 - fx) + at[z0 + y1 + x1] * fx
          const r = at[z1 + y0 + x0] * (1 - fx) + at[z1 + y0 + x1] * fx, s = at[z1 + y1 + x0] * (1 - fx) + at[z1 + y1 + x1] * fx
          const v = (p * (1 - fy) + q * fy) * (1 - fz) + (r * (1 - fy) + s * fy) * fz
          sum[0][k] += v * a; sum[1][k] += v * b; sum[2][k] += v * c
        }
      }
    }
    yield
  }
  const data = new Uint8Array(total * 4), cells = 8, spot = Float32Array.from({ length: cells ** 3 * 3 }, random)
  for (let k = 0; k < total; k++) {
    if (k && !(k & 65535)) yield
    data[4 * k] = 255 * T.MathUtils.clamp(.5 + (sum[0][k] - .5) * 1.7, 0, 1)
    data[4 * k + 1] = 255 * T.MathUtils.clamp(.5 + (sum[1][k] - .5) * 1.7, 0, 1)
    data[4 * k + 2] = 255 * T.MathUtils.clamp(.5 + (sum[2][k] + .3 * random() - .5) * 1.5, 0, 1)
  }
  for (let z = 0, k = 0; z < n; z++) {
    if (z % 16 === 0) yield
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, k++) {
      const cx = x >> 3, cy = y >> 3, cz = z >> 3
      let one = 9, two = 9
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const i = 3 * ((cx + a + cells) % cells + cells * ((cy + b + cells) % cells + cells * ((cz + c + cells) % cells)))
        const dx = cx + a + spot[i] - x / 8, dy = cy + b + spot[i + 1] - y / 8, dz = cz + c + spot[i + 2] - z / 8, d = dx * dx + dy * dy + dz * dz
        if (d < one) { two = one; one = d } else if (d < two) two = d
      }
      data[4 * k + 3] = 255 * Math.min(1, (Math.sqrt(two) - Math.sqrt(one)) * 1.6)
    }
  }
  noise = new T.Data3DTexture(data, n, n, n)
  noise.wrapS = noise.wrapT = noise.wrapR = T.RepeatWrapping
  noise.magFilter = T.LinearFilter
  noise.minFilter = T.LinearMipmapLinearFilter
  noise.generateMipmaps = true
  noise.needsUpdate = true
  return noise
}

// ---- shared pieces --------------------------------------------------------

const vertexHeader = /* glsl */`
  varying vec3 workPlace, workFacing;
  varying vec2 workWear;
  uniform vec4 workShake;
  #ifdef WORK_OWN
    attribute float above;
    varying float workAbove;
  #endif
`
const vertexBody = /* glsl */`
  #include <begin_vertex>
  workPlace = position;
  workFacing = normal;
  // Two more in the second number: it sits on the engine.
  float workMounted = step(1.5,uv.y);
  workWear = vec2(uv.x,uv.y - 2. * workMounted);
  #ifdef WORK_OWN
    workAbove = above;
  #endif
`
// The engine rocks on its mounts and takes the stack with it.
const rocking = /* glsl */`
  if (workShake.w * workMounted > 0.) {
    vec2 arm = position.xy - vec2(0.,.80);
    transformed.xy += workShake.x * vec2(-arm.y,arm.x) + workShake.yz;
  }
`
const fragmentHeader = /* glsl */`
  varying vec3 workPlace, workFacing;
  varying vec2 workWear;
  uniform highp sampler3D grain;
  uniform float workAge;
  float workBare = 0., workChalk = 0., workHeight = 0.;
  // Lights the edge of a chip, the sand in a casting. Height is in metres.
  vec3 workRelief(vec3 n, float height) {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), s = cross(dy,n), t = cross(n,dx);
    float area = dot(dx,s);
    vec3 slope = (dFdx(height) * s + dFdy(height) * t) * sign(area) / max(abs(area),1e-9);
    slope *= min(1.,.55 / max(length(slope),1e-4));
    return normalize(n - slope);
  }
`
const relief = /* glsl */`
  #include <normal_fragment_maps>
  #ifdef WORK_FINE
    normal = workRelief(normal,workHeight);
  #endif
`
const metal = /* glsl */`
  #include <metalnessmap_fragment>
  metalnessFactor *= workMetal;
`

const fine = () => activeGraphics().shader !== 'low'

function dress(material: T.MeshStandardMaterial, key: string, uniforms: Record<string, T.IUniform>, change: (fragment: string) => string, shakes: boolean) {
  const compile = material.onBeforeCompile, before = material.customProgramCacheKey(), live = Surroundings.live, detailed = fine()
  material.customProgramCacheKey = () => before + '-' + key + (live ? '-live' : '') + (detailed ? '-fine' : '')
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    Object.assign(shader.uniforms, uniforms, live ? surround : {})
    shader.vertexShader = vertexHeader + shader.vertexShader.replace('#include <begin_vertex>', vertexBody + (shakes ? rocking : ''))
    shader.fragmentShader = (detailed ? '#define WORK_FINE\n' : '') + (live ? '#define WORK_LIVE\n' : '') + change(shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + fragmentHeader + (live ? surroundImage : ''))
      .replace('#include <metalnessmap_fragment>', metal).replace('#include <normal_fragment_maps>', relief))
  }
  return bakedLight(material)
}

// ---- enamel ---------------------------------------------------------------

const paintLayers = /* glsl */`
  #include <roughnessmap_fragment>
  float workMetal = 0.;
  {
    // One solid coat without metal in it. Full sun would bleach the pure colour to salmon.
    vec3 base = diffuseColor.rgb * vec3(.66,.58,.58);
    float up = smoothstep(.10,.95,normalize(workFacing).y), shut = 1. - smoothstep(.10,.66,openSky);
    #ifdef USE_MAP
      vec2 sheet = vec2(abs(fract(vMapUv.x * 2.) - .5),abs(vMapUv.y - .5)) * 2.;
      float worn = .62 * smoothstep(.945,1.,max(sheet.x,sheet.y)), oil = 0.;
    #else
      float worn = workWear.x, oil = workWear.y;
    #endif
    #ifdef WORK_FINE
      vec4 broad = texture(grain,workPlace * 1.27), mid = texture(grain,workPlace * 6.1 + .31), close_ = texture(grain,workPlace * 27. + .17);
      // Edges go first, in flakes. Here and there a stone has taken a piece out of a flat panel.
      float edge = worn * workAge * .92 + (mid.g - .5) * .86 + (close_.g - .5) * .52 + (broad.r - .5) * .30;
      float primer = smoothstep(.485,.515,edge);
      workBare = smoothstep(.565,.60,edge);
      vec3 rusty = mix(vec3(.105,.092,.083),vec3(.150,.058,.022),smoothstep(.36,.66,mid.r));
      // Years of sun chalk the top, and rain leaves streaks down the sides.
      float streak = texture(grain,workPlace * vec3(7.3,.55,7.3)).g;
      workChalk = clamp(up * (.35 + .75 * broad.r) + .30 * smoothstep(.5,.8,streak) * (1. - up),0.,1.) * workAge;
      base = mix(base,base * .80 + vec3(.075,.024,.018),workChalk * .60);
      base *= 1. - .16 * workAge * (mid.r - .35);
      base = mix(base,vec3(.30,.285,.265),primer);
      base = mix(base,rusty,workBare);
      // Dirt sits in every corner that is hard to reach, oil round whatever gets filled.
      float dirt = shut * (.40 + .60 * mid.r) * (.30 + .55 * workAge);
      float soak = oil * smoothstep(.30,.72,.6 * broad.r + .5 * mid.g);
      base = mix(base,vec3(.040,.031,.023),clamp(dirt,0.,.86));
      base *= 1. - .62 * soak;
      float low = (1. - smoothstep(.40,1.30,workPlace.y + (broad.r - .5) * .6)) * (.25 + .75 * mid.g) * .50 * workAge + up * smoothstep(.45,.85,mid.r) * .16 * workAge;
      base = mix(base,vec3(.215,.165,.112),low);
      roughnessFactor = mix(roughnessFactor,.72,max(max(primer,workBare),max(dirt,low)));
      roughnessFactor = mix(roughnessFactor,.30,soak);
      workMetal = .45 * workBare * (1. - low);
      workHeight = -.00022 * primer - .00012 * workBare;
      workBare = max(primer,max(low * 1.4,dirt));
    #else
      base = mix(base,vec3(.12,.10,.09),smoothstep(.45,.85,worn) * workAge * .7);
      base = mix(base,vec3(.04,.031,.023),shut * .35);
    #endif
    diffuseColor.rgb = base;
  }
`
const paintCoat = /* glsl */`
  #include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1. - clamp(workBare,0.,1.);
    material.clearcoatRoughness = mix(material.clearcoatRoughness,.42,clamp(workChalk * .85,0.,1.));
  #endif
`
const peel = /* glsl */`
  #include <clearcoat_normal_fragment_maps>
  #if defined(USE_CLEARCOAT) && defined(WORK_FINE)
    // Sprayed in a shed, not in a booth: the coat is not quite flat.
    clearcoatNormal = workRelief(clearcoatNormal,.000085 * (texture(grain,workPlace * 11. + .6).g + .35 * texture(grain,workPlace * 41.).r) * (.35 + .65 * workAge));
  #endif
`
const paintMirror = /* glsl */`
  #include <aomap_fragment>
  #if defined(WORK_LIVE) && defined(USE_CLEARCOAT)
  if (surroundOn > .5) {
    vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
    float skyShare = computeSpecularOcclusion(saturate(dot(geometryClearcoatNormal,geometryViewDir)),openSky,material.clearcoatRoughness);
    clearcoatSpecularIndirect = surroundLight(point,ray,material.clearcoatRoughness * 7.) * skyShare
      * EnvironmentBRDF(geometryClearcoatNormal,geometryViewDir,material.clearcoatF0 * 1.3,material.clearcoatF90,material.clearcoatRoughness);
  }
  #endif
`

/** Red paint on sheet metal. age runs from 0, just sprayed, to 1, half a century on a farm. */
export function enamel(name: string, colour: T.ColorRepresentation, age: number, map: T.Texture | null = null) {
  const material = new T.MeshPhysicalMaterial({ name, color: colour, map, roughness: .46, metalness: 1, clearcoat: .92, clearcoatRoughness: .05 + .10 * age,
    specularIntensity: .7, side: T.FrontSide })
  if (Surroundings.live) material.userData.lacquer = true
  return dress(material, 'enamel', { grain: { value: noise ?? drain(grainSteps()) }, workAge: { value: age }, workShake: { value: new T.Vector4() } }, fragment => fragment
    .replace('#include <roughnessmap_fragment>', paintLayers).replace('#include <lights_physical_fragment>', paintCoat)
    .replace('#include <clearcoat_normal_fragment_maps>', peel).replace('#include <aomap_fragment>', paintMirror), false)
}

// ---- works ----------------------------------------------------------------

const count = tones.length
const workHeader = /* glsl */`
  #ifdef WORK_OWN
    varying float workAbove;
  #endif
  uniform vec4 workTop[${count}], workUnder[${count}];
  uniform float workMetals[${count}];
  // Steel that has been hot: straw, bronze, purple, blue, and grey again.
  vec3 temper(float t) {
    vec3 c = mix(vec3(.50,.51,.53),vec3(.56,.40,.17),smoothstep(.02,.22,t));
    c = mix(c,vec3(.40,.17,.10),smoothstep(.22,.40,t));
    c = mix(c,vec3(.20,.115,.215),smoothstep(.38,.55,t));
    c = mix(c,vec3(.085,.135,.295),smoothstep(.52,.72,t));
    return mix(c,vec3(.17,.21,.27),smoothstep(.74,1.,t));
  }
`
const workLayers = /* glsl */`
  #include <roughnessmap_fragment>
  float workMetal = 0.;
  {
    int tone = int(clamp(workWear.x,0.,${count}.-.01));
    float worn = clamp((fract(workWear.x) - .04) / .9,0.,1.), oil = clamp(workWear.y,0.,1.);
    vec4 top = workTop[tone], under = workUnder[tone];
    vec3 base = top.rgb;
    #ifdef WORK_OWN
      base *= diffuseColor.rgb;
    #endif
    float rough = top.a, up = smoothstep(.10,.95,normalize(workFacing).y), shut = 1. - smoothstep(.10,.60,openSky);
    workMetal = workMetals[tone];
    #ifdef WORK_OWN
      float workHigh = workAbove;
    #else
      float workHigh = workPlace.y;
    #endif
    bool sandy = tone < 2 || tone == 12;
    if (tone == 13) { base = temper(oil); oil = 0.; }
    #ifdef WORK_FINE
      vec4 broad = texture(grain,workPlace * 1.27), mid = texture(grain,workPlace * 6.1 + .31), close_ = texture(grain,workPlace * 27. + .17);
      if (tone == 7) {
        // Vinyl splits where it is sat on, and the weave shows.
        float split = 1. - smoothstep(.02,.02 + .20 * worn * workAge,mid.a);
        base = mix(base * (1. + .8 * worn * close_.b),under.rgb,split * step(.12,worn));
        rough = mix(rough,.85,split);
        workHeight = .0011 * smoothstep(0.,.35,mid.a) * step(.12,worn) + .00012 * close_.a;
      } else {
        #ifdef WORK_OWN
          // Painted sheet is worn where hands, boots and stones go, not evenly along every fold like a seam.
          if (tone == ${count - 1}) worn *= mix(.42,1.,smoothstep(.52,.74,broad.g));
        #endif
        float edge = worn * (.45 + .55 * workAge) * .95 + (mid.g - .5) * .78 + (close_.g - .5) * .46;
        float bare = smoothstep(.50,.60,edge);
        #ifdef WORK_OWN
          // New paint is even. Clouds as strong as on old iron would quilt a big yellow panel.
          float cloud = tone == ${count - 1} ? .09 : .30;
        #else
          float cloud = .30;
        #endif
        base = mix(base * (1. - cloud * (mid.r - .5)),under.rgb,bare);
        workMetal = mix(workMetal,under.a,bare);
        rough = mix(rough + .16 * (mid.g - .5),min(rough,.42),bare);
        if (sandy) {
          // Sand cast: pitted all over, with rust in the pits.
          float pits = close_.b * .7 + close_.g * .5;
          base = mix(base,base * .55 + vec3(.040,.014,.004),smoothstep(.62,.95,1.2 - pits) * .55);
          workHeight = .00042 * pits;
        } else if (tone == 6) workHeight = .00010 * close_.b;
        else if (tone == 26) {
          // Two over, two under: the weave catches the light one way and then the other.
          vec3 face_ = abs(workFacing);
          vec2 cloth = (face_.x > max(face_.y,face_.z) ? workPlace.zy : face_.y > face_.z ? workPlace.xz : workPlace.xy) * 340.;
          vec2 cell = floor(cloth);
          float over = step(1.5,mod(cell.x + cell.y,4.)), clear_ = 1. - smoothstep(.25,.8,length(fwidth(cloth)));
          base *= 1. + clear_ * (2.6 * over * (.6 + .4 * sin(6.2832 * mix(cloth.x,cloth.y,over))) - .9);
        }
      }
      // Shiny things get wiped now and then.
      float kept = smoothstep(.03,.42,top.a);
      float dirt = shut * (.45 + .55 * mid.r) * (.35 + .50 * workAge) * mix(.45,1.,kept);
      float soak = oil * smoothstep(.22,.66,.55 * broad.r + .5 * mid.g);
      float low = ((1. - smoothstep(.35,1.15,workHigh + (broad.r - .5) * .6)) * (.20 + .80 * mid.g) * .55 + up * smoothstep(.40,.85,mid.r) * .22) * (.30 + .70 * workAge) * mix(.25,1.,kept);
      base = mix(base,vec3(.034,.027,.020),clamp(dirt,0.,.88));
      base = mix(base,base * vec3(.34,.29,.23),soak);
      base = mix(base,vec3(.215,.165,.112),low);
      rough = mix(rough,.86,max(dirt,low));
      rough = mix(rough,.24,soak * .85);
      workMetal *= 1. - max(low,max(dirt,soak) * .7);
      if (tone == 16) { base = top.rgb; rough = .95; }
    #else
      base = mix(base,under.rgb,smoothstep(.55,.95,worn) * .6);
      base = mix(base,vec3(.034,.027,.020),shut * .4);
    #endif
    diffuseColor.rgb = base;
    roughnessFactor = clamp(rough,.05,1.);
  }
`
const workMirror = /* glsl */`
  #include <aomap_fragment>
  #ifdef WORK_LIVE
  {
    // Bright metal shows the road it stands on. Dull metal has enough in the sky.
    float clear = surroundOn * (1. - smoothstep(.34,.58,material.roughness));
    if (clear > 0.) {
      vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
      vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 seen = surroundLight(point,ray,material.roughness * 7.) * EnvironmentBRDF(geometryNormal,geometryViewDir,material.specularColor,material.specularF90,material.roughness);
      reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular,seen,clear);
    }
  }
  #endif
`

// ---- glass ----------------------------------------------------------------

const paneShine = /* glsl */`
  // A pane is thin where it is looked through and solid where it mirrors the sky.
  {
    float shine = max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
    float solid = clamp(diffuseColor.a + shine,0.,1.);
    outgoingLight = (totalDiffuse * diffuseColor.a + totalSpecular) / max(solid,.001);
    diffuseColor.a = solid;
  }
  #include <opaque_fragment>
`
/** The window of a cab: green at heart, dusty, and clear enough to see who drives. */
export function cabGlass() {
  const material = new T.MeshStandardMaterial({ name: 'Cab glass', color: 0x17211d, roughness: .045, metalness: 0, transparent: true, opacity: .24, depthWrite: false, envMapIntensity: 1.25 })
  material.userData.castShadow = false
  material.customProgramCacheKey = () => 'cab-glass'
  material.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', paneShine) }
  return material
}

export interface Works { material: T.MeshStandardMaterial, shake: T.Vector4 }
/** Everything that is not red sheet metal. Its uv says what it is, how worn and how oily. */
export function works(red: T.ColorRepresentation, accent: T.ColorRepresentation, age: number, own = false): Works {
  const shake = new T.Vector4(), paint = new T.Color(red), trim = new T.Color(accent)
  const top = tones.map((name, i) => { const c = toneColour(i, paint, trim); return new T.Vector4(c.r, c.g, c.b, stuff[name][1]) })
  const under = tones.map(name => { const c = new T.Color(stuff[name][3]); return new T.Vector4(c.r, c.g, c.b, stuff[name][4]) })
  const material = new T.MeshStandardMaterial({ name: 'Polished steel', color: 0xffffff, roughness: .45, metalness: 1, vertexColors: own })
  if (own) Object.assign((material as unknown as { defines: Record<string, string> }).defines, { WORK_OWN: '' })
  dress(material, own ? 'works-own' : 'works', { grain: { value: noise ?? drain(grainSteps()) }, workAge: { value: age }, workShake: { value: shake }, workTop: { value: top },
    workUnder: { value: under }, workMetals: { value: tones.map(name => stuff[name][2]) } }, fragment => fragment
    .replace('#include <common>', '#include <common>\n' + workHeader).replace('#include <roughnessmap_fragment>', workLayers)
    .replace('#include <aomap_fragment>', workMirror), true)
  return { material, shake }
}
/** The coat of a whole work machine (src/machine-parts.ts): the colour comes with the corners, and so does the height for the dust. */
export const machinery = (age: number) => works(0xffffff, 0xffffff, age, true).material
