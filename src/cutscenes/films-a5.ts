import type { Film } from './index'
import { ertuSet, hverErtu, hverErtuBed } from './hver-ertu'
import { hladSet, hverErTha, hverErThaBed } from './hver-er-tha-tharna'
import { kjallariBed, kjallariSet, kjallarinn } from './kjallarinn'
import { planA, planABed, planASet } from './plan-a'
import { vaktin, vaktinBed, vaktinSet } from './vaktin'

export const filmsA5:readonly Film[]=[
  {scene:vaktin,set:vaktinSet,bed:vaktinBed,chapter:'rally'},
  {scene:planA,set:planASet,bed:planABed,chapter:'rally'},
  {scene:hverErtu,set:ertuSet,bed:hverErtuBed,chapter:'rally'},
  {scene:kjallarinn,set:kjallariSet,bed:kjallariBed,chapter:'rally',room:'barn'},
  {scene:hverErTha,set:hladSet,bed:hverErThaBed,chapter:'rally'},
]
