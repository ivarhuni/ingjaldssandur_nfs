import type { Film } from './index'
import { bilinnVaknar3 } from './bilinn-vaknar-3'
import { ekkertLjos } from './ekkert-ljos'
import { forinISnjonum } from './forin-i-snjonum'
import { hraunSet } from './hraun-set'
import { winterBrekka } from './set-a6-brekka'
import { switchSet } from './set-a6-hall'
import { storiRofinn } from './stori-rofinn'
import { thrjuHjol } from './thrju-hjol'

export const filmsA6:readonly Film[]=[
  {scene:thrjuHjol,set:winterBrekka,chapter:'feed',room:'barn'},
  bilinnVaknar3,
  {scene:forinISnjonum,set:hraunSet,chapter:'feed',room:'valley'},
  {scene:ekkertLjos,set:winterBrekka,chapter:'feed',room:'valley'},
  {scene:storiRofinn,set:switchSet,chapter:'feed',room:'hall'},
]
