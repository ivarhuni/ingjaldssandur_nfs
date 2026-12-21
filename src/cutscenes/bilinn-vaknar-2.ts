import { garageBeat } from './garage-beat'
import { marksA3 } from './marks-a3'

export const bilinnVaknar2=garageBeat({
  id:'s04-garage',stage:2,
  title:{is:'Bíllinn vaknar',en:'The Car Wakes Up'},stamp:'net',site:'saebol',chapter:'rally',
  world:{light:'sunset',winter:false},lit:['brekka','astun','bales'],
  marks:marksA3,at:{car:'saebol.fjaran',away:'saebol.away',mummi:'saebol.mummi',legacy:'saebol.legacy'},
  line:{cue:'s04-garage-1',is:'Hálfnaðir, strákar! Nú lýsir hann upp alla fjöruna.',en:'Halfway, boys! Now he lights up the whole shore.',hold:2.6},
  inserts:['sill','stripe','flank'],wet:true,
})
