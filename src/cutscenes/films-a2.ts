import { bjallan, bjallanBed, bjallanSet } from './bjallan-a-asnum'
import { bilinnVaknar } from './garage-beat'
import { heyljosin, heyljosinBed, heyljosinSet } from './heyljosin'
import { hverGerirHvad, hverGerirHvadBed, hverGerirHvadSet } from './hver-gerir-hvad'
import type { Film } from './index'
import { kappalistinn, kappalistinnBed, kappalistinnSet } from './kappalistinn'

export const filmsA2:readonly Film[]=[
  {scene:kappalistinn,set:kappalistinnSet,bed:kappalistinnBed,room:'yard',chapter:'rally'},
  {scene:bjallan,set:bjallanSet,bed:bjallanBed,room:'valley',chapter:'rally'},
  {scene:hverGerirHvad,set:hverGerirHvadSet,bed:hverGerirHvadBed,room:'valley',chapter:'mow'},
  bilinnVaknar,
  {scene:heyljosin,set:heyljosinSet,bed:heyljosinBed,room:'valley',chapter:'mow'},
]
