import { Vector3 } from 'three'
import { isDescent } from './descent'
import { tr } from './i18n'
import { descentViews } from './descent-views'
import { cameraPath, tourStops } from './tour'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

// Local metres from the course pin. Height is measured above the rendered
// terrain or sea so close shots follow the grading around each farm.
type Offset = [east: number, height: number, south: number]
type Shot = [name: string, eye: Offset, focus: Offset, verticalFov: number]

const shots: Record<string, Shot[]> = {
  brekka: [
    ['Brekka', [-29, 7, -1], [-5, 4, -19], 36],
    [tr('The farmyard', 'Bæjarhlaðið'), [-16, 17, 61], [20, 5, -21], 35],
    [tr('Bridge over Áin', 'Áin við brúna'), [69, 15, 319], [22, 8, 241], 49],
    [tr('The green roof', 'Græna þakið'), [10, 13, -42], [-7, 3.3, -18], 29],
    ['Brekkufjall', [-240, 61, 133], [-21, 39, -56], 53],
    [tr('The flock', 'Kindahópurinn'), [-172.51, 2.92, -20.08], [-172.96, .55, -8.09], 27],
  ],
  astun: [
    ['Ástún', [-20, 7, 27], [2, 4, 10], 38],
    [tr('The hayfields', 'Slægjutúnin'), [109, 35, -99], [-3, 8, 36], 45],
    [tr('Meadow run', 'Túnasprettur'), [-186, 23, 589], [-73, 11, 467], 49],
    [tr('The south gable', 'Suðurgaflinn'), [33, 4.5, 25], [-1.2, 3.4, 1.2], 34],
  ],
  saebol: [
    ['Sæból', [44, 7.36, -15], [-2, 2.4, -1.8], 34],
    ['Sæbólskirkja', [36, 2.85, -4], [58, 4.3, -17], 34],
    ['Sæbólsvík', [-87, 6, -205], [62, 15, -200], 53],
    [tr('The three farms', 'Bæirnir þrír'), [127, 92, 289], [-60, 15, -20], 43],
    [tr('At the waterline', 'Í flæðarmálinu'), [254, 1.75, -224], [102, 10, -292], 51],
    [tr('Áin meets the sea', 'Áin fellur til sjávar'), [715, 66, -375], [557, 30, -298], 50],
    ['Sauðanes', [0, 2.12, -208], [91, 0, -386], 31],
  ],
  hraun: [
    ['Hraun', [-31, 8, 17], [-6, 4.5, -9], 35],
    [tr('Both banks', 'Báðir bakkar'), [181, 42, 67], [32, 15, -92], 48],
    [tr('Þverá meets Áin', 'Þverá og Áin mætast'), [64, 35, 433], [109, 6, 315], 49],
    [tr('By the lane', 'Við heimreiðina'), [18, 8.22, 9], [-6, 2.32, -8], 30],
    [tr('The cross-wing', 'Þverálman'), [-5, 13.6, 140], [-34, 3.8, 82], 26],
  ],
  vonarland: [
    ['Samkomuhúsið', [29, 6, 20], [5, 3.9, 15], 38],
    ['Vorblóm', [17, 3, 7], [6, 2.8, 14], 39],
    [tr('Road to Ástún', 'Leiðin að Ástúni'), [-32, 38, 121], [5, 7, -94], 52],
  ],
  'saebol-1': [
    ['Sæból 1', [32, 4, 5], [2.5, 3, 3.2], 29],
    [tr('Western shore', 'Vesturströndin'), [-220, 15, -275], [-82, 18, -260], 48],
    [tr('Bay circuit', 'Víkurhringur'), [-152, 82, 135], [98, 17, -56], 43],
  ],
  alfadalur: [
    [tr('Álfadalur cellar', 'Álfadalur · kjallarinn'), [12, 3.1, -8], [1, 1.5, 0], 37],
    ['Bolaflöt', [-48, 14, 12], [10, 5, -4], 45],
    [tr('Upstream', 'Upp með ánni'), [-118, 12, 92], [-139, 4, 190], 45],
    [tr('Valley crossing', 'Þvert yfir dalinn'), [406, 22, 516], [484, 10, 308], 48],
  ],
  'saebol-3': [
    ['Sæból 3', [-20, 8, 28], [3, 4.5, 3], 36],
    [tr('The south fields', 'Suðurtún'), [84, 41, 65], [-13, 8, -65], 43],
    [tr('Landing strip', 'Flugbrautin'), [221, 59, 256], [353, 10, 594], 47],
  ],
  villingadalur: [
    ['Villingadalur', [11, 7, 18], [-3, 1.2, 0], 44],
    [tr('East bank', 'Austurbakkinn'), [65, 31, 95], [-41, 26, -53], 53],
    [tr('The high stream', 'Lækurinn í hlíðinni'), [305, 31, -174], [106, 28, -287], 47],
    [tr('Bends of Áin', 'Áin í bugðum'), [-187, 40, 86], [-308, 22, -124], 55],
  ],
  hals: [
    ['Háls', [11, 5.4, 13], [0, 1, 0], 45],
    ['Þverá', [82, 17, -299], [170, 6, -235], 43],
    ['Þorsteinshorn', [-82, 96, 458], [79, 78, 691], 47],
  ],
  airport: [
    [tr('Ingjaldssandur airstrip', 'Flugbrautin á Ingjaldssandi'), [92, 24, 421], [0, 13, 0], 45],
    [tr('Final approach', 'Lokaaðflug'), [-188, 98, -463], [24, 13, 85], 46],
    [tr('Windsock', 'Vindpokinn'), [81, 5, 244], [71, 4, 234], 45],
    [tr('Runway sprint', 'Sprettur á flugbrautinni'), [51, 6, 253], [4, 7, 48], 48],
  ],
}

export function viewpoints(track: Track) {
  const terrain = terrainFor(track)
  const point = ([x, height, z]: Readonly<Offset>) =>
    new Vector3(x, Math.max(terrain.water, terrain.height(x, z)) + height, z)
  // Training has a vehicle camera but no landscape presets.
  const list = isDescent(track) ? descentViews : shots[track.id] ?? []
  const views = list.map(([name, eye, focus, fov]) => ({
    name, position: point(eye), target: point(focus), fov,
  }))
  // Keep existing shot numbers stable. The final camera is the midpoint
  // of the main-menu glide, now orbitable with the race's selected sky.
  const stop = tourStops.find(s => s.track.id === track.id)
  if (stop) {
    const {from,to,focus,fov} = cameraPath(stop)
    views.push({name:stop.name+' · '+tr('Valley tour', 'Útsýnisferð'),position:from.lerp(to,.5),target:focus,fov})
  }
  return views
}
