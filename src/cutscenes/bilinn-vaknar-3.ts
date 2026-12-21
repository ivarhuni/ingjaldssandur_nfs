import { spindrift } from '../storm-night'
import type { Film } from './index'
import { garageBeat } from './garage-beat'
import { marksA6 } from './marks-a6'

const garage=garageBeat({
  id:'s08-garage',stage:3,title:{is:'Bíllinn vaknar',en:'The Car Wakes Up'},stamp:'snowflake',site:'hraun',
  chapter:'feed',world:{light:'blue',winter:true},snow:true,mummi:'blow',
  lit:['brekka','astun','bales','saebol','hall','airstrip','alfadalur'],marks:marksA6,
  at:{car:'hraun.yard',away:'hraun.away',mummi:'hraun.mummi',legacy:'hraun.legacy'},
  inserts:['pod','bonnet','flank'],
  line:{cue:'s08-garage-1',hold:2.7,is:'Örfá ljós eftir! Hann verður flottastur á Neonnóttinni.',
    en:'Only a few lights left! It will be the finest car on the Neon Night.'},
})

// Hraun slopes across the car. Lift the two short lenses on the uphill
// side, keeping Mummi's hat out of the bars and the flank above the snow.
export const bilinnVaknar3:Film={
  ...garage,scene:{...garage.scene,shots:garage.scene.shots.map((shot,i)=>{
    if(i===0)return {...shot,cam:{...shot.cam,from:[-1,.92,-9.3],to:[-1.05,.9,-8.9],aim:[-2.3,1.26,-1]}}
    if(i===3)return {...shot,cam:{...shot.cam,from:[-1.94,.86,1.89],to:[-2,.81,1.63],aim:[-.95,.49,-.06]}}
    return shot
  })},
  set(ctx,scene,own){
    const set=garage.set(ctx,scene,own),snow=spindrift(set.root,1020)
    return {...set,frame(t,dt,shot,taps,eye){
      set.frame(t,dt,shot,taps,eye)
      snow(eye,t,.93)
    }}
  },
}
