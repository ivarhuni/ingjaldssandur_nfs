import { launchSet } from './set-a4-brekka'
import { aFlug } from './a-flug'
import type { Film } from './index'
import { runwayEnd } from './vid-enda-brautarinnar'
import { airstripSet } from './airstrip-set'

export const filmsA4:readonly Film[]=[
  {scene:aFlug,set:launchSet,room:'yard',chapter:'sheep'},
  {scene:runwayEnd,set:airstripSet,room:'valley',chapter:'rubbish'},
]
