import * as T from 'three'
import { placeSkyLight, type SkyLight } from '../../src/sky'
import type { Track } from '../../src/types'

// Offline art direction for the four title plates. The game itself ships
// only the light presets and the winter flag. These hooks recolour the
// same named landscape materials for one still, the way src/season.ts
// does for winter, and never touch the playable build.
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
type RGB = readonly [number, number, number]
export type Look = Readonly<{
  light: SkyLight
  winter: boolean
  // The title's own sun (or, under 'aurora', moon): true bearing and
  // elevation in degrees for the date in poses.json. It replaces the
  // preset's direction for every material, light and the sky.
  sun?: readonly [bearing: number, elevation: number]
  // Diameter of the drawn moon in degrees (the game's disc is 2.46°).
  moon?: number
  // Diameter of the drawn sun in degrees (the game's sunset disc is about
  // 2.4° and rides the preset's 4.2° setting-sun ramp). Set, the sunset sky
  // draws the disc at the placed sun itself, at this size.
  sunDisc?: number
  // [low, high] of the High tier's mountain snow load (src/terrain-from-ice.ts:
  // 431, 494) and the share of the summer melt round the farm that still
  // applies (1 is the game). Load is metres of altitude plus shelter terms,
  // minus that melt, so both move the line on the faces near Brekka.
  snowline?: readonly [number, number]
  melt?: number
  // Valley meadow: mix toward a dry tone, then a warm heath on the slopes.
  // field is the share of that dry mix left on the home field below 46 m
  // (the slopes above 190 m take all of it); 0.72 when unset.
  meadow?: Readonly<{ dry: number, field?: number, tint: RGB, heath: RGB }>
  // The ground colour of the preset's hemisphere fill (src/sky.ts), sRGB.
  ground?: number
  // A last grade on the lit valley colour, before mist: pull the selected
  // pixels toward their own brightness times tint. 'green' picks pixels whose
  // green leads red and blue (live turf; rock, gravel and snow keep their
  // colour); 'grass' picks saturated warm pixels (turf under a low warm sun).
  // The share is low on the home field (below 46 m) and high above 190 m.
  grade?: Readonly<{ select: 'green' | 'grass', low: number, high: number, tint: RGB }>
  // Grass and verge meshes: share of a tinted copy of their own light.
  grass?: Readonly<{ share: number, tint: RGB }>
  // A photographer's key on the car (scene.ts), bearing and elevation from the car.
  key?: Readonly<{ bearing: number, elevation: number, distance: number, intensity: number, colour: number }>
}>

const straw: RGB = [1.42, 1.13, .66]

// Each light preset is the game's own, with the sun or moon moved to the
// real position for the date and time in poses.json (facts.md, "Season,
// preset and date"; scripts/title-stills/bodies.ts computes them). Fix round 2
// (review-r2 item 4) re-derives the hour of each season for the new pose,
// geography pose A: the lens looks along 316.7° at the house and Hlaða, and
// sees the car's tail (facing 92°) and left flank (182°), the house's south
// end (172.6°) and east wall (82.6°) and Hlaða's south gable (166.8°).
export const seasons: Readonly<Record<Season, Look>> = {
  // A bright mid-May morning, 15 May 10:30: the sun (125.3°, 34.5°) stands
  // behind the camera's right shoulder and lights the car's tail and flank,
  // the house's white walls and Hlaða's gable. The home field greens first,
  // the heath on the slopes is still winter-brown and old snow lies in the
  // gullies above about 300 m. The melt round the farm is mostly lifted for this.
  spring: {
    light: 'day', winter: false, sun: [125.3, 34.5], snowline: [305, 358], melt: .22,
    meadow: { dry: .95, field: .18, tint: [1.3, .96, .6], heath: [.13, .035, -.04] }, grass: { share: .42, tint: straw },
    // The Brekka hills' own turf (src/brekka-hills.ts) is the summer green the
    // meadow tint cannot reach: brown it on the slopes, keep the home field.
    grade: { select: 'green', low: .12, high: .82, tint: [1.24, 1, .64] },
  },
  // Midsummer night, 21 June 23:02: the sun has just come out past
  // Álfadalsfjall's north shoulder, 324.9° and 4.3° up, between the house and
  // Hlaða (it clears the 4 m DEM march by 0.47°; its centre crossed the crest
  // at 22:57). The home field is green under the warm low light.
  summer: {
    light: 'sunset', winter: false, sun: [324.92, 4.34], sunDisc: .533,
    meadow: { dry: .5, field: .9, tint: [.84, 1.2, .46], heath: [0, 0, 0] }, grass: { share: .45, tint: [.86, 1.24, .5] },
    // The preset's violet ground light (0x796782) turns the meadow grey-mauve;
    // a warm olive bounce keeps it green under the low sun.
    ground: 0x8a8a52,
    grade: { select: 'grass', low: .55, high: .12, tint: [.84, 1.17, .5] },
  },
  // A wet late-September afternoon, 25 Sep 15:00: golden grass, rust heath,
  // a first dusting on the rim above 500 m (artistic), overcast with the hidden
  // sun where it really is (205.2°, 20.9°), never in the north.
  autumn: {
    light: 'rain', winter: false, sun: [205.2, 20.9], snowline: [505, 545], melt: .15,
    meadow: { dry: .9, field: .85, tint: [1.46, .98, .48], heath: [.17, .03, -.05] }, grass: { share: .72, tint: straw },
  },
  // Þorláksmessa before dawn, 23 Dec 2026 09:05: a 99% moon (310.95°, 12.0°,
  // 0.56° across) resting on Álfadalsfjall's rim just right of the title, the
  // aurora toward magnetic north, a snow-covered valley. The winter snow line
  // drops about 140 load units below the game's summer-drift line, so benches
  // above 200 m hold snow and the steep basalt bands stay dark (review round 1, item 3).
  winter: { light: 'aurora', winter: true, sun: [310.95, 12], moon: .559, snowline: [290, 350] },
}

const vegetation = new Set([
  'Wild verge · leaves and flowers', 'Wild verge · roots',
  'Sedge and meadow grasses', 'Fescue on cut banks', 'Brekka | short pasture',
  'Flugvöllur | edge grasses and loose stone', 'Áin | sedge', 'Álfadalur | bent grass',
  'Farms · Hraun shelterbelt', 'Sæból | garden hedge', 'Pasture · field banks',
])

const rad = Math.PI / 180
// Call before stage.field(): the materials read the direction as they build.
export function placeLights(look: Look, _track: Track) {
  for (const light of ['day', 'sunset', 'rain', 'aurora'] as const) placeSkyLight(light)
  if (!look.sun) return
  const [bearing, elevation] = look.sun.map(v => v * rad)
  placeSkyLight(look.light, new T.Vector3(Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), -Math.cos(bearing) * Math.cos(elevation)))
}

export function keyLight(spec: NonNullable<Look['key']>) {
  const light = new T.SpotLight(spec.colour, spec.intensity, spec.distance * 2.2, 22 * rad, .6, 2)
  light.name = 'Title · key on the car'
  light.castShadow = false
  return light
}

function hook(material: T.Material, key: string, change: (source: string) => string) {
  const compile = material.onBeforeCompile
  const cache = material.customProgramCacheKey
  material.customProgramCacheKey = function () {
    const base = cache === T.Material.prototype.customProgramCacheKey ? compile.toString() : cache.call(this)
    return base + '-title-' + key
  }
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer)
    const before = shader.fragmentShader
    shader.fragmentShader = change(before)
    if (shader.fragmentShader === before) throw new Error('Season anchor missing: ' + key)
  }
  material.needsUpdate = true
}

const v3 = (c: readonly number[]) => 'vec3(' + c.map(n => n.toFixed(3)).join(',') + ')'
const swap = (source: string, from: string, to: string, what: string) => {
  if (!source.includes(from)) throw new Error('Season anchor missing: ' + what)
  return source.replace(from, to)
}

// Call after stage.field(), before the first exposure. legacyMelt brings back
// the winter melt round the farm that src/terrain-from-ice.ts used to apply.
export function dressSeason(scene: T.Object3D, look: Look, legacyMelt = false) {
  const done = new Set<T.Material>()
  let terrain = 0, sky = 0
  const valley = !!(look.snowline || look.meadow || look.grade || look.melt !== undefined || legacyMelt)
  scene.traverse(node => {
    if (look.ground !== undefined && node instanceof T.HemisphereLight) node.groundColor.setHex(look.ground)
    if (!(node instanceof T.Mesh)) return
    const materials: T.Material[] = Array.isArray(node.material) ? node.material : [node.material]
    for (const material of materials) {
      if (done.has(material)) continue
      if (node.name === 'ÍslandsDEM | valley floor and basalt plateaus' && valley) {
        done.add(material)
        terrain++
        // The program cache key carries every setting, so two looks never share a program.
        hook(material, 'valley' + JSON.stringify([look.snowline, look.melt, look.meadow, look.grade, legacyMelt]), source => {
          let out = source
          if (legacyMelt) out = swap(out, 'melt = 0.;', '', 'winter melt')
          if (look.melt !== undefined) out = swap(out, 'load -= melt * (255. - 72. * gill);',
            'melt *= ' + look.melt.toFixed(3) + ';\n    load -= melt * (255. - 72. * gill);', 'melt')
          if (look.snowline) out = swap(out, 'smoothstep(431.-softness,494.+softness,load)',
            'smoothstep(' + look.snowline[0].toFixed(1) + '-softness,' + look.snowline[1].toFixed(1) + '+softness,load)', 'snow line')
          if (look.meadow) {
            const {dry, tint, heath: rust} = look.meadow
            out = swap(out, 'meadow *= 1. - smoothstep(130., 270., altitude) * .25;',
              'meadow *= 1. - smoothstep(130., 270., altitude) * .25;\n' +
              '    { float straw = dot(meadow, vec3(.3,.59,.11));\n' +
              '      float uphill = smoothstep(46., 190., altitude);\n' +
              '      meadow = mix(meadow, straw * ' + v3(tint) + ', ' + dry.toFixed(3) + ' * mix(' + (look.meadow.field ?? .72).toFixed(3) + ', 1., uphill));\n' +
              '      meadow += ' + v3(rust) + ' * uphill * clamp(.5 + heath, 0., 1.) * (1. - bog); }', 'meadow')
          }
          if (look.grade) {
            const {select, low, high, tint} = look.grade
            const pick = select === 'green'
              ? 'smoothstep(0., .12, (col.g - max(col.r, col.b)) / max(l, 1e-4))'
              : 'smoothstep(.1, .3, (max(col.r, col.g) - col.b) / max(max(col.r, col.g), 1e-4))'
            out = swap(out, 'col = mix(col, haze, mist);',
              '{ float l = dot(col, vec3(.3,.59,.11));\n' +
              '      float share = mix(' + low.toFixed(3) + ', ' + high.toFixed(3) + ', smoothstep(46., 190., altitude));\n' +
              '      col = mix(col, l * ' + v3(tint) + ', share * ' + pick + '); }\n' +
              '    col = mix(col, haze, mist);', 'grade')
          }
          return out
        })
      } else if (look.grass && (vegetation.has(node.name) || node.name.startsWith('Garden grass · '))) {
        done.add(material)
        const {share, tint} = look.grass
        hook(material, 'grass' + JSON.stringify(look.grass), source => swap(source, '#include <opaque_fragment>',
          '{ float straw = dot(outgoingLight, vec3(.28,.61,.11));\n' +
          '  outgoingLight = mix(outgoingLight, ' + v3(tint) + ' * straw, ' + share.toFixed(3) + '); }\n' +
          '#include <opaque_fragment>', 'grass'))
      } else if (look.sunDisc && material instanceof T.ShaderMaterial && material.fragmentShader.includes('vec3 sun=settingSun(lightDirection,sunAge);')) {
        // The cumulus sunset sky (src/sky-cumulus.ts): the disc and its inner
        // glow at the real sun, not on the race's sinking ramp.
        done.add(material)
        sky++
        const r = Math.sin(look.sunDisc / 2 * rad)
        let source = swap(material.fragmentShader, 'vec3 sun=settingSun(lightDirection,sunAge);', 'vec3 sun=lightDirection;', 'sun ramp')
        source = swap(source, 'float limb=max(0., dist-.017);', 'float limb=max(0., dist-' + r.toFixed(5) + ');', 'sun limb')
        source = swap(source, 'return mix(sky,core,(1.-smoothstep(.018,.024,dist))*(.86+.14*through));',
          'return mix(sky,core,(1.-smoothstep(' + (r * .85).toFixed(5) + ',' + (r * 1.08).toFixed(5) + ',dist))*(.86+.14*through));', 'sun disc')
        material.fragmentShader = source
        material.needsUpdate = true
      } else if (look.moon && material instanceof T.ShaderMaterial && material.fragmentShader.includes('float disc = 1. - smoothstep(.020, .0215, dist);')) {
        // The sky box is a plain ShaderMaterial: resize the moon in place.
        done.add(material)
        sky++
        const r = Math.sin(look.moon / 2 * rad)
        material.fragmentShader = material.fragmentShader.replace('float disc = 1. - smoothstep(.020, .0215, dist);',
          'float disc = 1. - smoothstep(' + (r * .93).toFixed(5) + ', ' + r.toFixed(5) + ', dist);')
        material.needsUpdate = true
      }
    }
  })
  if (valley && !terrain) throw new Error('Valley terrain not found')
  if ((look.moon || look.sunDisc) && !sky) throw new Error((look.moon ? 'Moon' : 'Sun') + ' disc not found')
}
