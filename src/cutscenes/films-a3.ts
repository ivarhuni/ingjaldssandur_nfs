import { bikarinnErHorfinn, missingBed } from './bikarinn-er-horfinn'
import { hallCup } from './set-a3-hall'
import { cupBed, thrjarBrautir } from './thrjar-brautir'
import type { Film } from './index'
import { bilinnVaknar2 } from './bilinn-vaknar-2'
import { saebolSet } from './saebol-set'
import { snuran } from './snuran'
import { shoreBed, yfirHaedina } from './yfir-haedina'

export const filmsA3:readonly Film[]=[
  {scene:yfirHaedina,set:saebolSet,bed:shoreBed,chapter:'rubbish',room:'yard',at:'opening'},
  bilinnVaknar2,
  {scene:snuran,set:saebolSet,chapter:'rubbish',room:'valley'},
  {scene:thrjarBrautir,set:hallCup,bed:cupBed,chapter:'rally',room:'yard'},
  {scene:bikarinnErHorfinn,set:hallCup,bed:missingBed,chapter:'rally',room:'hall'},
]
