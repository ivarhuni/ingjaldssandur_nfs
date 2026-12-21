import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
export { kjallariSet } from './alfadalur-set'

// "Kjallarinn": the warm explanation. One door, one lamp, and a car for a sheep.
const room='alfadalur.kjallari', hall='alfadalur.skapur'
export const kjallarinn:Cutscene={
  id:'s07-kjallarinn',
  title:{is:'Kjallarinn',en:'The Cellar'},
  stamp:'net',
  site:'alfadalur',
  world:{light:'aurora',winter:false},
  total:13.5,
  open:0,
  cast:['aron','joi','kristjan','arelia','kolla','car'],
  handoff:{vehicle:'cx30',mark:'alfadalur.bill',speed:6,liveAt:13.5},
  shots:[
    // Dark, then a plank door, then light on two faces nobody can see from here.
    {t0:0,dur:2,in:{black:0,fade:.35},props:['door'],
      cam:{kind:'wide',on:room,from:[.1,1.24,-3.75],to:[.06,1.27,-3.35],aim:[-.12,1.12,2.2],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'kristjan',at:'alfadalur.kristjan.dyr',t:0,do:'smile'},
        {who:'kristjan',at:'alfadalur.kristjan.dyr',t:1.05,dur:.9,do:'beckon'},
        {who:'aron',at:'alfadalur.aron.dyr',t:0,dur:.6,do:'lookUp',toward:'alfadalur.kristjan.dyr'},
        {who:'aron',at:'alfadalur.aron.dyr',t:1.1,dur:.8,do:'bounce'},
        {who:'joi',at:'alfadalur.joi.dyr',t:.8,dur:1,do:'lean'},
      ],
      cues:[{at:0,cue:'wind',until:2,gain:.4},{at:.35,cue:'barn-door',gain:.7}]},
    // What he has been doing up here every night: three wheels on, one to go.
    {t0:2,dur:1.5,
      cam:{kind:'wide',on:room,from:[1.68,1.32,5.55],to:[1.6,1.3,5.35],aim:[-.62,.82,1.9],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'kristjan',at:'alfadalur.kristjan.vagn',t:2,dur:1.4,do:'raise',toward:'car'},
        {who:'kristjan',at:'alfadalur.kristjan.vagn',t:2,do:'smile'},
        {who:'aron',at:'alfadalur.aron.vagn',t:2,dur:1.4,do:'glance',toward:'car',face:'oh'},
        {who:'aron',at:'alfadalur.aron.vagn',t:2.35,dur:1,do:'point',toward:'car',face:'oh'},
        {who:'joi',at:'alfadalur.joi.vagn',t:2,dur:1.4,do:'glance',toward:'car'},
        {who:'joi',at:'alfadalur.joi.vagn',t:2.4,dur:1,do:'brows'},
      ],
      cues:[{at:2.05,cue:'glint',gain:.5}]},
    // The Cup, straight. And next to it one the size of an egg cup.
    {t0:3.5,dur:4.5,out:'iris',props:['bench'],
      cam:{kind:'insert',on:room,from:[-.02,1.3,3.7],to:[-.02,1.16,4.2],aim:[.0,.88,5.6],aimTo:[-.12,.9,5.6],fov:40,move:'push',ease:'inOut'},
      acts:[{who:'kolla',at:'alfadalur.kolla.inni',t:5.4,do:'trot'}],
      lines:[{t:4,cue:'s07-kjallarinn-1',who:'kristjan',via:'room',is:'Bikarinn þurfti nýjan hanka. Og Kolla þurfti bíl.',en:'The Cup needed a new handle. And Kolla needed a car.',hold:3.6}],
      cues:[{at:4.75,cue:'glint',gain:.6},{at:6.05,cue:'glint',gain:.35},{at:5.6,cue:'bell',gain:.3},{at:7.3,cue:'crunch',gain:.42}]},
    // Last week, in the porch of the hall. He left a note.
    {t0:8,dur:1.35,props:['hall'],
      cam:{kind:'wide',on:hall,from:[-1.25,1.42,5.15],aim:[.12,1.2,.3],fov:27,move:'hold'},
      acts:[{who:'kristjan',at:'alfadalur.skapur.kristjan',t:8,do:'smile'},{who:'kristjan',at:'alfadalur.skapur.fra',t:8.85,do:'smile'}],
      cues:[{at:8.45,cue:'glint',gain:.35},{at:8.72,cue:'paper',gain:.7}]},
    // And somebody read it with her nose.
    {t0:9.35,dur:1.15,out:'iris',props:['hall','nose'],
      cam:{kind:'insert',on:hall,from:[.12,1.12,2.7],aim:[.08,.88,.3],fov:32,move:'hold'},
      cues:[{at:9.4,cue:'bell',gain:.4},{at:9.8,cue:'paper',gain:.6},{at:10.25,cue:'pluck',notes:[86],gain:.4}]},
    // The same drawing. It has been in his book for a whole chapter.
    {t0:10.5,dur:3,
      cam:{kind:'two',on:room,from:[.3,1.22,4.92],aim:[.5,1.2,2.2],fov:43,move:'hold'},
      acts:[
        {who:'arelia',at:'alfadalur.arelia.inni',t:10.5,do:'smile'},
        {who:'arelia',at:'alfadalur.arelia.inni',t:12.55,dur:.9,do:'laugh'},
        {who:'aron',at:'alfadalur.aron.inni',t:10.5,dur:1.7,do:'raise',face:'grin'},
        {who:'aron',at:'alfadalur.aron.inni',t:12.35,dur:1.1,do:'glance',toward:'alfadalur.snura',face:'oh'},
        {who:'joi',at:'alfadalur.joi.inni',t:10.6,dur:1.4,do:'glance',toward:'aron'},
        {who:'joi',at:'alfadalur.joi.inni',t:11,dur:1.2,do:'brows'},
        {who:'joi',at:'alfadalur.joi.inni',t:12.5,dur:1,do:'glance',toward:'alfadalur.snura'},
      ],
      lines:[{t:10.7,cue:'s07-kjallarinn-2',who:'arelia',via:'room',is:'Miðinn þinn datt á bak við skápinn, Kristján minn!',en:'Your note fell behind the cabinet, Kristján dear!',hold:2.7}],
      cues:[{at:12.1,cue:'rope',gain:.7},{at:12.5,cue:'creak',gain:.3}]},
  ],
}
export const kjallariBed:SceneBed={name:'night',steps:[{t:0,level:.2,wall:700,lag:.1},{t:.6,level:.42,wall:4200,lag:.8},{t:8,level:.36,wall:900,lag:.15},{t:10.5,level:.42,wall:4200,lag:.3},{t:13,level:.15,wall:1200,lag:.4}]}
