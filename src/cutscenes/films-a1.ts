import { myrkrid, myrkridSet, myrkridBed } from './myrkrid'
import type { Film } from './index'
import { fyrstaLjosid, fyrstaSet } from './fyrsta-ljosid'

export const filmsA1:readonly Film[]=[
  {scene:myrkrid,set:myrkridSet,bed:myrkridBed,chapter:'sheep',room:'valley'},
  {scene:fyrstaLjosid,set:fyrstaSet,chapter:'sheep',room:'yard'},
]
