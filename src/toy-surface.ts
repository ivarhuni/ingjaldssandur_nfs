import * as T from 'three'
import { activeGraphics } from './graphics'
import type { SkyLight } from './sky'
import { toySpan } from './toy-models'
import { toyLayers, toySkins } from './toy-skins'

// One paint for everything that stands about in the heath. Each corner says
// what it is made of (the order of SURFACES in art/blender/toys/kit.py), its
// colour, how open it is to the sky, how it gives and how worn it is; each
// thing says how it is moving (toy-batch.ts). So all of it is one draw.

// Metres of one tile; roughness, relief, brightness and share of metal; how much light comes through from behind.
const table: Record<string, [layer: typeof toyLayers[number], u: number, v: number, rough: number, relief: number, tone: number, metal: number, through: number]> = {
  film: ['film', 1, 1, .33, .40, 1.0, 0, .10],
  hay: ['hay', .62, .62, .95, 1.25, 1.75, 0, .22],
  wood: ['wood', .34, 1.5, .72, .62, 1.0, 0, 0],
  raw: ['wood', .20, .9, .90, 1.0, 1.35, 0, .08],
  gold: ['gold', .42, .42, .23, .42, 1.2, 1, 0],
  metal: ['metal', .8, .8, .40, .3, 1., .55, 0],
  paint: ['paint', .6, 1.1, .36, .3, .8, 0, 0],
  vinyl: ['vinyl', .62, .62, .42, .55, 1.1, 0, .04],
  mat: ['mat', .11, .11, .78, .55, 1.3, 0, .05],
  cloth: ['cloth', .22, .22, .95, .3, .9, 0, .42],
  knit: ['knit', .16, .16, .97, .9, 1.3, 0, .16],
  stone: ['stone', 1.1, 1.1, .9, 1., 1.5, 0, 0],
  turf: ['turf', .7, .7, .97, 1.1, 1.8, 0, .1],
  snow: ['snow', 1.6, 1.6, .75, .5, .6, 0, .16],
  lamp: ['gold', 1, 1, .2, 0, 0, 0, .4],
  leather: ['vinyl', .4, .4, .50, .5, 1.1, 0, 0],
  net: ['cloth', .22, .22, .8, .2, .8, 0, .2],
  lid: ['lid', 1.5, 1.5, .33, .52, 1.15, 0, .10],
  coil: ['coil', 1.5, 1.5, .95, 1.25, 1.75, 0, .16],
  leaf: ['hay', .5, .5, .82, .5, .55, 0, .55],
  bloom: ['cloth', .3, .3, .80, .2, .35, 0, .60],
}
export const toySurfaces = Object.keys(table)
const surface = (name: string) => toySurfaces.indexOf(name)
const list = (type: string, name: string, of: (row: typeof table[string]) => string) =>
  `const ${type} ${name}[${toySurfaces.length}] = ${type}[${toySurfaces.length}](${Object.values(table).map(of).join(', ')});\n`
const f = (x: number) => x.toFixed(4)
const macro = f(toyLayers.length - 1)

const head = /* glsl */`
  uniform highp sampler2DArray toySkins;
  uniform float toyNight, toyRain, toySnow;
  uniform vec4 moonShade; // what the shade on moonlit snow is like, and how much light it gets
  uniform vec3 moonFace;
  flat varying int toyMake;
  flat varying vec4 toyOwn; // the thing's own colour, and how it glows
  varying vec2 toyAt;
  varying vec4 toyTint;
  varying vec2 toyMarks; // give, wear
  varying vec3 toyUp, toyPlace;
  ${list('int', 'toyLayer', r => String(toyLayers.indexOf(r[0])))}
  ${list('vec2', 'toyTile', r => `vec2(${f(1 / r[1])}, ${f(1 / r[2])})`)}
  ${list('vec4', 'toyLook', r => `vec4(${r.slice(3, 7).map(x => f(x as number)).join(', ')})`)}
  ${list('float', 'toyThrough', r => f(r[7]))}
  vec2 toyLean = vec2(0.);
  float toyRough = .8, toyMetal = 0., toyOpen = 1., toyPale = 0.; // toyPale: how much of it is snow under the moon
  const vec3 toyLuma = vec3(.2126,.7152,.0722);
`

// Colour, roughness, metal and slope, ahead of the lights.
const base = /* glsl */`
  {
    vec4 look = toyLook[toyMake];
    vec4 fine = texture(toySkins, vec3(toyAt * toyTile[toyMake], float(toyLayer[toyMake])));
    vec3 broad = texture(toySkins, vec3(toyAt * .23 + toyOwn.rg * 3.1, ${macro})).rgb;
    float wear = toyMarks.y, up = smoothstep(.35,.85,toyUp.y);
    vec3 col = toyTint.rgb * toyOwn.rgb;
    float tone = (fine.b - .502) * 2.;
    toyLean = (fine.rg - .502) * 2. * look.y;
    toyRough = look.x + (.5 - fine.b) * .3;
    toyMetal = look.w;
    toyOpen = toyTint.a;
    if (toyMake == ${surface('film')} || toyMake == ${surface('lid')}) {
      // Six layers of stretched film over damp hay: a skin that shines, with
      // an edge every hand's breadth, dust in the puckers and earth below.
      col *= 1. + tone * look.z;
      col *= 1. - .22 * fine.a;
      col *= .955 + .09 * broad.b;
      float shut = smoothstep(.95,.45,toyOpen);
      col = mix(col, col * vec3(.80,.79,.70), shut * .6);
      col = mix(col, vec3(.16,.135,.085), wear * (.45 + .5 * smoothstep(.35,.75,broad.b)));
      toyRough = mix(.27 + .16 * smoothstep(.4,.7,broad.r), .85, wear * .8);
    } else if (toyMake == ${surface('hay')} || toyMake == ${surface('coil')}) {
      col *= max(.12, 1. + tone * look.z);
      // Sun-bleached on top, green where it was packed first.
      col = mix(col, col * vec3(.74,.92,.60), .55 * smoothstep(.45,.75,broad.r));
      col *= .86 + .3 * broad.b;
    } else if (toyMake == ${surface('wood')}) {
      // Weather takes the paint off along the grain and leaves the silver of the wood.
      float grain = max(0., 1. + tone * look.z);
      float bare = smoothstep(.80 - .62 * wear, 1.0 - .42 * wear, broad.g * .55 + broad.b * .30 + (.5 - fine.b) * .65 + .10 * fine.a);
      vec3 grey = vec3(.30,.27,.225) * mix(.55, 1.25, clamp(fine.b * 1.6 - .3,0.,1.));
      col = mix(col * mix(1., grain, .22), grey, bare * .92);
      col *= 1. - fine.a * mix(.16, .5, bare);
      toyRough = mix(.50, .92, bare);
      toyLean *= mix(.55, 1.25, bare);
    } else if (toyMake == ${surface('raw')}) {
      col *= max(.25, 1. + tone * look.z);
    } else if (toyMake == ${surface('gold')}) {
      col *= 1. + tone * look.z;
      float dirt = smoothstep(.75,.35,toyOpen);
      col = mix(col, vec3(.30,.13,.022), dirt * .75);
      toyRough = .17 + .13 * smoothstep(.35,.7,broad.b) + .30 * dirt + .10 * fine.a;
    } else if (toyMake == ${surface('metal')}) {
      col *= 1. + tone * look.z;
      float rust = smoothstep(.95 - wear * .8, 1.3 - wear * .6, fine.a * .8 + .55 * broad.b) * smoothstep(.02,.25,wear);
      col = mix(col, mix(vec3(.19,.066,.025), vec3(.33,.14,.05), broad.r), rust * .9);
      toyRough = mix(toyRough,.93,rust);
      toyMetal *= 1. - rust;
    } else if (toyMake == ${surface('paint')}) {
      col *= 1. + tone * look.z;
      float bare = smoothstep(.55,.9,fine.a) * smoothstep(.2,.9,wear);
      col = mix(col, vec3(.22,.13,.085), bare * .85);
      toyRough = mix(toyRough,.85,bare);
    } else {
      col *= max(.1, 1. + tone * look.z);
      col *= 1. - .22 * wear * smoothstep(.4,.7,broad.b);
    }
    if (toyMake != ${surface('lamp')}) {
      // Rain soaks what drinks and shines on what does not.
      float drinks = smoothstep(.5,.85,look.x);
      col *= 1. - toyRain * mix(.06,.40,drinks) * (.6 + .4 * toyOpen);
      toyRough = mix(toyRough, toyRough * mix(.42,.62,drinks), toyRain * (.45 + .55 * up));
      if (toySnow > 0. && toyMake != ${surface('snow')} && toyMake != ${surface('gold')} && toyMake != ${surface('net')}) {
        float lies = up * smoothstep(.34,.7,toyTint.a) * smoothstep(.20,.44, broad.b * .8 + .3 * up - .12) * toySnow * toyOwn.a;
        col = mix(col, vec3(.80,.85,.92) * (.94 + .12 * broad.b), lies);
        toyRough = mix(toyRough,.72,lies);
        toyMetal *= 1. - lies;
        toyPale = lies;
      }
      if (toyMake == ${surface('snow')}) toyPale = 1.;
      toyPale *= toySnow * step(.9,toyNight);
    }
    diffuseColor.rgb = col;
  }
`

// Slopes along the texture turned into a normal, as Three does for its maps.
const relief = /* glsl */`
  {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(toyAt), st1 = dFdy(toyAt);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 along = q1p * st0.x + q0p * st1.x, rise = q1p * st0.y + q0p * st1.y;
    float size = max(dot(along,along), dot(rise,rise));
    if (size > 0.) normal = normalize(normal + (along * toyLean.x + rise * toyLean.y) * inversesqrt(size));
  }
`

const glow = /* glsl */`
  if (toyMake == ${surface('lamp')}) {
    // Coloured glass by day, a small hot light by night, and when somebody is at home.
    totalEmissiveRadiance += diffuseColor.rgb * (7. * toyNight + toyMarks.x);
    diffuseColor.rgb *= mix(.75,.3,toyNight);
  } else if (toyMake == ${surface('leather')}) {
    // The ball is the moon of the heath.
    totalEmissiveRadiance += diffuseColor.rgb * vec3(.80,.92,1.) * .42 * toyNight * toyNight;
  } else if (toyMake == ${surface('gold')}) {
    // Gold in a child's eyes is never quite dark, and at night a candle stands behind every shoe.
    totalEmissiveRadiance += diffuseColor.rgb * (.09 + toyNight * (.42 + .5 * toyOpen));
  }
`

/** Medium and Low paint their land with its light already in the colour, darker than lit snow is. What lies flat on it and
    wants to be the same snow takes this share of its white. */
export const snowTone = (light: SkyLight): readonly [number, number, number] => activeGraphics().shader === 'high' ? [1, 1, 1]
  : light === 'aurora' ? [.40, .47, .48] : light === 'sunset' ? [.50, .50, .54] : [.40, .54, .62]

/** What lies on moonlit snow takes the light as the snow of the land does (snow-skin.ts): the green of the sky is
    laid down to a pale blue, the shade gets more of it. The light of a lamp keeps its colour. */
export const moonlight = () => activeGraphics().shader === 'high'
  ? { moonShade: { value: new T.Vector4(.65, 1, 1.65, 1.7) }, moonFace: { value: new T.Vector3(.805, .985, 1.28) } }
  // The painted land is greyer, and dark where no lamp is.
  : { moonShade: { value: new T.Vector4(.62, 1, 1.12, .7) }, moonFace: { value: new T.Vector3(.70, 1, 1.10) } }
export const moonlit = (share: string) => /* glsl */`
  if (${share} > .01) {
    const vec3 luma = vec3(.2126,.7152,.0722);
    vec3 paint = max(diffuseColor.rgb,vec3(1e-3)), moon = reflectedLight.directDiffuse / paint, sky = reflectedLight.indirectDiffuse / paint;
    float own = dot(moon,luma), all = own + moonShade.w * dot(sky,luma);
    vec3 pale = mix(moonShade.rgb,moonFace,smoothstep(.1,.45,own / (all + 1e-5)));
    reflectedLight.directDiffuse = paint * mix(moon,own * pale,${share} * smoothstep(-.1,.1,(moon.b - moon.r) / max(1e-5,moon.b)));
    reflectedLight.indirectDiffuse = paint * mix(sky,(all - own) * pale,${share});
  }
`

const shade = /* glsl */`
  {
    vec3 tone = clamp(diffuseColor.rgb,0.,.9);
    vec3 open = max(vec3(toyOpen), ((toyOpen * (2.0404 * tone - .3324) - (4.7951 * tone - .6417)) * toyOpen + (2.7552 * tone + .6903)) * toyOpen);
    reflectedLight.indirectDiffuse *= open;
    reflectedLight.indirectSpecular *= clamp(pow(clamp(dot(normal,normalize(vViewPosition)),0.,1.) + toyOpen, exp2(-16. * material.roughness - 1.)) - 1. + toyOpen, 0., 1.);
    float sunny = smoothstep(.02,.26,toyOpen);
    reflectedLight.directDiffuse *= sunny;
    reflectedLight.directSpecular *= sunny;
    #if NUM_DIR_LIGHTS > 0
      // Cloth and film let the sun through from behind.
      float through = toyThrough[toyMake];
      if (through > 0.) reflectedLight.directDiffuse += tone * tone * directionalLights[0].color * through * max(0., -dot(normal, directionalLights[0].direction)) * RECIPROCAL_PI * 1.6;
    #endif
  }
  ${moonlit('toyPale')}
`

export function replaceIn(source: string, anchor: string, text: string) {
  const next = source.replace(anchor, () => text)
  if (next === source) throw Error('Three has moved ' + anchor)
  return next
}

// How a thing gives. toyAct: how far, since when, and two of its own.
export const toyBend = /* glsl */`
  int toyId = int(getIndirectIndex(gl_DrawID));
  vec4 toyMine = texelFetch(toyStates, ivec2((toyId & 63) * 2, toyId >> 6), 0), toyAct = texelFetch(toyStates, ivec2((toyId & 63) * 2 + 1, toyId >> 6), 0);
  int toyStuff = int(make.x * 255. + .5);
  if (toyStuff == ${surface('leaf')} || toyStuff == ${surface('bloom')} || toyStuff == ${surface('snow')} && make.y > 0.) {
    // It leans from its foot: with the wind, and flat under a wheel. x: how flat, y: the clock, zw: which way.
    float tall = transformed.y, breeze = sin(toyAct.y*1.7 + transformed.x*1.3) + .5*sin(toyAct.y*4.1 + transformed.z*2.1 + transformed.x);
    float lean = min(1.50,toyAct.x*(1.15 + .5*make.y) + .045*breeze*(1. - toyAct.x));
    transformed.xz += toyAct.zw*tall*sin(lean);
    transformed.y = tall*cos(lean) + .02;
  } else if (make.y > 0. && (toyAct.x != 0. || toyAct.z != 0.)) {
    if (toyStuff == ${surface('mat')}) {
      // The cloth of the trampoline: pushed in, then ringing.
      float r = length(position.xz);
      transformed.y -= toyAct.x * make.y;
      transformed.y += toyAct.z * make.y * sin(r * 5.5 - toyAct.y * 38.);
    } else if (toyStuff == ${surface('cloth')} || toyStuff == ${surface('knit')} || toyStuff == ${surface('net')}) {
      // Held above, free at the foot. x: how hard it blows, zw: which way, in its own axes.
      float t = toyAct.y, u = position.x, d = make.y;
      float slow = sin(t * 2.3 + u * 1.9), quick = sin(t * 7.1 + u * 4.3 - d * 3.4), flap = sin(t * 13. + u * 7. - d * 6.);
      // Wool is heavy and hardly lifts.
      float push = d * toyAct.x * (.62 + .22 * slow + .13 * quick + .05 * flap) * (toyStuff == ${surface('knit')} ? .45 : 1.);
      transformed.xz += toyAct.zw * push;
      transformed.y += push * push * .42;
    } else {
      // A bale: a drum of wet hay that goes oval and shivers under its film.
      float round = atan(position.y, position.x), beat = cos(toyAct.y * 27.);
      transformed.xy *= 1. + toyAct.x * cos(2. * round - toyAct.w) * beat;
      transformed.z *= 1. - toyAct.x * .5 * beat;
      transformed += objectNormal * toyAct.x * .16 * sin(round * 7. + position.z * 9. - toyAct.y * 41.);
    }
  }
  // A loose piece never fills the lens: it is gone in a few frames just before.
  if (toyMine.w == 0.) transformed *= smoothstep(1.8, 3.3, distance(batchingMatrix[3].xyz, cameraPosition));
`

/** How much of a lamp's light counts under each sky. */
export const toyNight = (light: SkyLight) => light === 'day' ? 0 : light === 'sunset' ? .3 : light === 'rain' ? .4 : 1

export function toySurface(light: SkyLight, winter: boolean, states: T.IUniform<T.Texture>, soft = false) {
  const material = new T.MeshStandardMaterial({ name: soft ? 'Toys · cloth' : 'Toys · surfaces', roughness: .8, side: soft ? T.DoubleSide : T.FrontSide })
  if (soft) material.alphaToCoverage = true
  const uniforms = {
    toySkins: toySkins.map, toyStates: states,
    toyNight: { value: toyNight(light) },
    toyRain: { value: light === 'rain' ? 1 : 0 },
    toySnow: { value: winter ? 1 : 0 },
    ...moonlight(),
  }
  material.customProgramCacheKey = () => 'toy-surface' + (soft ? '-cloth' : '')
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    let v = /* glsl */`
      attribute vec4 tint, make;
      uniform highp sampler2D toyStates;
      flat varying int toyMake;
      flat varying vec4 toyOwn;
      varying vec2 toyAt, toyMarks;
      varying vec4 toyTint;
      varying vec3 toyUp, toyPlace;
    ` + replaceIn(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>' + toyBend)
    v = replaceIn(v, '#include <project_vertex>', /* glsl */`
      #include <project_vertex>
      toyMake = toyStuff;
      toyOwn = toyMine;
      toyAt = uv * ${f(toySpan)};
      // A giant bale is wrapped in more film, not in thicker.
      if (toyStuff == ${surface('film')}) toyAt *= max(1., length(batchingMatrix[0].xyz));
      // Paint is mixed by eye, light is not.
      toyTint = vec4(pow(tint.rgb,vec3(2.2)), tint.a);
      toyMarks = make.yz;
      if (toyStuff == ${surface('lamp')}) toyMarks.x = toyAct.x;
      toyUp = normalize(mat3(modelMatrix) * mat3(batchingMatrix) * normal);
      toyPlace = (modelMatrix * batchingMatrix * vec4(transformed,1.)).xyz;
    `)
    shader.vertexShader = v
    let s = head + shader.fragmentShader
    s = replaceIn(s, '#include <map_fragment>', base + (soft ? netting : ''))
    s = replaceIn(s, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(toyRough,.05,1.);')
    s = replaceIn(s, '#include <metalnessmap_fragment>', 'float metalnessFactor = toyMetal;')
    s = replaceIn(s, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + relief + (soft ? quilt : ''))
    s = replaceIn(s, '#include <emissivemap_fragment>', glow)
    s = replaceIn(s, '#include <aomap_fragment>', shade)
    shader.fragmentShader = s
  }
  return material
}

// Of a rise in deep snow the eye sees half; the whole of it was a heap of round stones.
const quilt = /* glsl */`
  if (toyMake == ${surface('snow')}) normal = normalize(mix(normal,viewMatrix[1].xyz,.55));
`

// Mesh of wire or cord, as the share of a pixel it covers, so it never shimmers. uv are metres; wear is half the width of a mesh in decimetres.
const netting = /* glsl */`
  if (toyMake == ${surface('snow')}) {
    // A heap of deep snow has no edge: it thins out over its neighbour and over the land, broken up as fine as the snow is.
    diffuseColor.a = clamp(1.12 - smoothstep(.45,.97,length(toyAt) / 1.15) * 1.3 + (toyRough - ${f(table.snow[3])}) * 1.6,0.,1.);
    if (diffuseColor.a < .02) discard;
  } else if (toyMake == ${surface('net')}) {
    float mesh = max(.02, toyMarks.y * .5), cord = mesh * .055;
    vec2 g = toyAt / mesh, w = max(fwidth(g), 1e-4), k = vec2(cord / mesh) + w * .5;
    vec2 near = abs(fract(g + .5) - .5);
    vec2 line = clamp((k - near) / w, 0., 1.) * min(vec2(1.), vec2(2. * cord / mesh) / w + .0 + step(w, vec2(2. * cord / mesh)));
    diffuseColor.a = clamp(1. - (1. - line.x) * (1. - line.y), 0., 1.);
    if (diffuseColor.a < .02) discard;
  }
`
