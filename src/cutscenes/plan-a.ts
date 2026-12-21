import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
export { planASet } from './set-a5-hall'

// "Fyrri gildran": what the banner caught. One frame, six seconds: the joke is
// in front, and the ghost goes by behind it for whoever is looking.
const lens='hall.gildra'
export const planA:Cutscene={
  id:'s07-plan-a',
  title:{is:'Fyrri gildran',en:'The First Trap'},
  stamp:'net',
  site:'hall',
  world:{light:'aurora',winter:false},
  total:6,
  open:0,
  cast:['logi','mundi','gudni','kolla','car'],
  handoff:{vehicle:'cx30',mark:'hall.gildra',speed:6,liveAt:6},
  shots:[
    // Down it comes, and round him. A parcel. One thumb.
    {t0:0,dur:2.4,in:{black:0,fade:.12},
      cam:{kind:'wide',on:lens,from:[-.1,1.95,-.3],to:[0,1.9,.1],aim:[3.95,1.85,11],fov:36,move:'push',ease:'linear'},
      acts:[
        {who:'logi',at:'hall.gildra.logi',t:1.5,do:'thumb'},
        {who:'gudni',at:'hall.gildra.gudni',t:.5,dur:1.3,do:'glance',toward:'hall.gildra.logi'},
        {who:'gudni',at:'hall.gildra.gudni',t:1.75,dur:1.6,do:'laugh'},
        {who:'mundi',at:'hall.gildra.mundi',t:.4,dur:4.6,do:'glance',toward:'hall.gildra.logi'},
      ],
      cues:[{at:.12,cue:'cloth',gain:.8},{at:.62,cue:'sheet',gain:.9},{at:1.42,cue:'rope',gain:.7}]},
    // The same frame. Something with its lights on is having supper.
    {t0:2.4,dur:3.6,
      cam:{kind:'wide',on:lens,from:[0,1.9,.1],to:[.1,1.84,.5],aim:[3.95,1.85,11],fov:36,move:'push',ease:'linear'},
      acts:[
        {who:'mundi',at:'hall.gildra.mundi',t:2.4,dur:3.5,do:'lean'},
        {who:'mundi',at:'hall.gildra.mundi',t:5.05,dur:1.2,do:'nod'},
        {who:'kolla',at:'hall.gildra',t:2.4,do:'trot'},
      ],
      lines:[{t:2.6,cue:'s07-plan-a-1',who:'mundi',via:'room',is:'Jæja. Við náðum allavega Loga!',en:'Well. At least we caught Logi!',hold:2.4}],
      cues:[{at:2.9,cue:'bell',gain:.22,pos:[-700,21,-767]},{at:3.6,cue:'bell',gain:.22,pos:[-700,21,-763],take:2},{at:4.62,cue:'crunch',gain:.4,pos:[-699.7,21,-760]},
        {at:5.2,cue:'button',gain:.5},{at:5.35,cue:'bell',gain:.2,pos:[-701,21,-758]}]},
  ],
}
export const planABed:SceneBed={name:'night',steps:[{t:0,level:.3,wall:1200,lag:.05},{t:2.4,level:.2,wall:900,lag:.4},{t:5,level:.1,wall:900,lag:.2}]}