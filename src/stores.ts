import { loadBarn } from './barn-room'
import { loadCoaches } from './coachwork'
import { loadFarms } from './farm-models'
import { loadAnimals } from './creatures/pack'
import { loadLand } from './ground/valley-relief'
import { loadMaterials } from './material-library'
import { loadToys } from './toy-models'
import { loadSkins } from './yard-skins'

/**
 * Everything the game draws from files of its own in public/. The game waits
 * for it before the first stage is built, and so do the scripts that take
 * stills and films, so a new kind of file belongs here and nowhere else.
 * No loader may throw: without its file a thing is built the plain way.
 */
export const loadStores = (base = import.meta.env?.BASE_URL ?? './') => Promise.all([
  loadCoaches(base + 'cars/'),
  loadBarn(base + 'cars/'),
  loadFarms(base + 'farms/'),
  loadAnimals(base + 'animals/'),
  loadLand(base + 'land/'),
  loadMaterials(base + 'materials/'),
  loadToys(base + 'toys/'),
  loadSkins(base + 'trackside/yard.skins'),
])
