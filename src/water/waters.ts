import * as T from 'three'
import { waveSpectrum, waveSteps } from '../coastal-waves'
import { activeGraphics } from '../graphics'
import { landReady } from '../ground/land'
import type { SkyLight } from '../sky'
import type { Steps } from '../steps'
import type { terrainFor } from '../terrain-height'
import { tidalMaps, tidalSteps } from '../tidal-profile'
import { laceMap, laceSteps } from './lace'
import { riverMesh } from './river'
import { seaMesh } from './sea'
import { flyingWater, skerries } from './air'
import { stonesInWater } from './boulders'
import { bedSteps, streamBeds } from './streams'

type Land = ReturnType<typeof terrainFor>

/** High with its ground of real materials gets water of the same light (river.ts, sea.ts). The rest keeps water-material.ts. */
export const watersReady = (sky?: T.CubeTexture): sky is T.CubeTexture => !!sky && activeGraphics().shader === 'high' && landReady()

/** What the waters read, painted ahead. */
export function* watersPrints(): Steps<void> {
  yield* waveSteps()
  yield* laceSteps()
  yield* tidalSteps(true)
}

export function* watersOf(land: Land, light: SkyLight, winter: boolean, time: T.IUniform<number>, origin: T.Vector2, sky: T.CubeTexture, bay = false): Steps<T.Group> {
  const root = new T.Group()
  root.name = 'Áin, tributaries and Önundarfjörður'
  const { riverProfile, riverOrigin, tidalWaves, tidalFloor } = tidalMaps(land.track, true, true)
  tidalFloor.value?.dispose()
  tidalWaves.value?.dispose()
  const maps = { waves: waveSpectrum(), lace: laceMap(), skyline: riverProfile.value!, skylineAt: riverOrigin.value!, sky }
  maps.waves.anisotropy = 8
  yield* bedSteps(land)
  yield
  const river = riverMesh(land, light, winter, time, origin, maps)
  river.material.addEventListener('dispose', () => { for (const map of [maps.waves, maps.lace, maps.skyline]) map.dispose() })
  yield
  const { boulders } = streamBeds(land)
  root.add(river, stonesInWater(boulders.filter(b => b.radius < .56), 'Áin | stones in the stream', winter), stonesInWater(boulders.filter(b => b.radius >= .56), 'Áin | boulders', winter, 2))
  yield
  if (!bay) root.add(seaMesh(land, light, winter, time, origin, maps))
  const rocks = skerries(land)
  if (rocks.length) root.add(stonesInWater(rocks, 'Sker við ströndina', false))
  yield
  const flying = flyingWater(land, light, winter, time, maps)
  if (flying) root.add(flying)
  return root
}
