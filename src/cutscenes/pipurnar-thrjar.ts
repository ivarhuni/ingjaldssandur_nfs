import type { Cutscene } from '../cutscene'
import { pipeSong } from '../ghost-pipes'

export const pipurnar:Cutscene={
  id:'s10-pipur',title:{is:'Pípurnar þrjár',en:'The three pipes'},stamp:'neon',site:'gudnabud',world:{light:'aurora',winter:false},total:10,open:0,
  cast:['arelia','aron','joi','car','rival'],handoff:{vehicle:'cx30',mark:'gudnabud.line',speed:8,liveAt:9.2},
  shots:[
    {t0:0,dur:4,cam:{kind:'wide',on:'gudnabud.top',from:[-8,4.6,-7],to:[-6,2.45,-3],aim:[.5,1.6,13],fov:55,move:'push'},
      lines:[{t:.3,cue:'s10-pipur-1',who:'arelia',via:'radio',is:'Nú er bara einn eftir á listanum. Kallaðu á hann, Aron.',en:'There is only one left on the list now. Call it, Aron.',hold:3.6}],
      cues:[{cue:'wind',at:0,until:9.95,gain:.21}]},
    {t0:4,dur:4,cam:{kind:'car',on:'car',from:[4.62,2.88,4.18],to:[4.56,2.41,-3.42],aim:[-.49,.75,.13],fov:46,move:'track'},
      cues:pipeSong.map(({at,cue})=>({at,cue}))},
    {t0:8,dur:.52,cam:{kind:'wide',on:'gudnabud.green',from:[1.69,1.51,-5.63],aim:[0,1.05,0],fov:53,move:'hold'}},
    {t0:8.52,dur:.8,props:['cabin'],cam:{kind:'insert',on:'car',from:[-.19,1.33,1.94],aim:[-.15,1.13,.11],fov:30,move:'hold'},
      acts:[{who:'joi',t:8.52,at:'gudnabud.line',do:'sit'},{who:'aron',t:8.52,at:'gudnabud.line',do:'sit'},
        {who:'joi',t:8.53,at:'gudnabud.line',do:'greet',dur:.27},{who:'aron',t:8.54,at:'gudnabud.line',do:'glance',toward:'joi'}]},
    {t0:9.32,dur:.68,cam:{kind:'car',on:'gudnabud.green',from:[-2.8,1.05,5.78],to:[-2.74,.94,5.5],aim:[0,.83,.23],fov:40,move:'push'},
      cues:[{at:9.37,cue:'hum',until:10,gain:.16}]},
  ],
}
