import type { Film } from './index'
import { iAr, iArBed } from './i-ar'
import { hallFinal } from './set-a7-hall'
import { pipurnar } from './pipurnar-thrjar'
import { topSet } from './gudnabud-set'
import { allHere } from './thar-sem-allir-bida'
import { finishSet } from './finish-set'

export const filmsA7:readonly Film[]=[
  {scene:iAr,set:hallFinal,bed:iArBed,chapter:'rally',room:'yard'},
  {scene:pipurnar,set:topSet,chapter:'rally',room:'valley'},
  {scene:allHere,set:finishSet,chapter:'rally',room:'valley'},
]
