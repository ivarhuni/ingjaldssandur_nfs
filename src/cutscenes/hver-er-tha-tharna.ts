import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
import { neonJingle } from '../neon-lever'
export { hladSet } from './alfadalur-set'

// "Hver er þá þarna?": everything has just been explained, and then the wind
// has a tune in it. Kolla hears it too. The relief is Logi, .7 s later.
const yard='alfadalur.hlad'
export const hverErTha:Cutscene={
  id:'s07-hver-er-tha',
  title:{is:'Hver er þá þarna?',en:'Then Who Is That?'},
  stamp:'net',
  site:'alfadalur',
  world:{light:'aurora',winter:false},
  total:16,
  open:0,
  cast:['aron','joi','arelia','kristjan','betty','logi','kolla','car'],
  handoff:{vehicle:'cx30',mark:'alfadalur.bill',speed:6,liveAt:16},
  shots:[
    // One lantern, and one window the size of a hand.
    {t0:0,dur:3,
      cam:{kind:'wide',on:yard,from:[3.3,1.5,10.2],to:[3.08,1.47,10],aim:[-1.35,1.5,0],fov:45,move:'push',ease:'linear'},
      acts:[
        {who:'arelia',at:'alfadalur.arelia.ut',t:0,do:'smile'},
        {who:'arelia',at:'alfadalur.arelia.ut',t:.3,dur:2,do:'raise',toward:'alfadalur.gluggi'},
        {who:'betty',at:'alfadalur.betty.ut',t:0,do:'carry'},
        {who:'betty',at:'alfadalur.betty.ut',t:0,dur:3,do:'smile'},
        {who:'kristjan',at:'alfadalur.kristjan.ut',t:0,dur:3,do:'smile'},
        {who:'kristjan',at:'alfadalur.kristjan.ut',t:.2,dur:2.4,do:'look',toward:'alfadalur.gluggi'},
        {who:'logi',at:'alfadalur.logi.ut',t:.1,dur:2.6,do:'look',toward:'betty'},
        {who:'aron',at:'alfadalur.aron.ut',t:.35,dur:2.3,do:'glance',toward:'alfadalur.gluggi',face:'smile'},
        {who:'joi',at:'alfadalur.joi.ut',t:.45,dur:2.2,do:'glance',toward:'alfadalur.gluggi'},
      ],
      lines:[{t:.3,cue:'s07-hver-er-tha-1',who:'arelia',via:'room',is:'Eitt ljós handa huldufólkinu líka.',en:'One light for the hidden folk as well.',hold:2.4}],
      cues:[{at:0,cue:'wind',until:15.5,gain:.35},{at:0,cue:'hum',until:3.1,gain:.25},{at:.9,cue:'bell',gain:.3,pos:[-674.2,38,-464.4]},{at:.4,cue:'cloth',gain:.3}]},
    // Two seconds with nothing in them. She stops chewing first.
    {t0:3,dur:2,
      cam:{kind:'low',on:yard,from:[-2.55,.72,7.2],to:[-2.67,.74,7.05],aim:[-4.25,.98,4.5],fov:37,move:'push',ease:'linear'},
      acts:[{who:'kolla',at:'alfadalur.kolla',t:3.15,dur:5.6,do:'headUp'}],
      cues:[{at:3,cue:'hush',until:5}]},
    // Three notes. Everybody turns, and nobody says anything.
    {t0:5,dur:1,
      cam:{kind:'wide',on:yard,from:[4.2,1.2,9.0],aim:[-1.8,1.3,2.1],fov:35,move:'hold'},
      acts:[
        {who:'arelia',at:'alfadalur.arelia.ut',t:5.2,dur:4,do:'look',toward:'road.beygjur'},
        {who:'arelia',at:'alfadalur.arelia.ut',t:5.2,dur:.9,do:'gasp'},
        {who:'betty',at:'alfadalur.betty.ut',t:5.12,dur:3.6,do:'look',toward:'road.beygjur'},
        {who:'kristjan',at:'alfadalur.kristjan.ut',t:5.05,dur:3.7,do:'look',toward:'road.beygjur'},
        {who:'logi',at:'alfadalur.logi.ut',t:5.25,dur:3.5,do:'look',toward:'road.beygjur'},
        {who:'logi',at:'alfadalur.logi.ut',t:5.3,dur:3,do:'worry'},
        {who:'aron',at:'alfadalur.aron.ut',t:5.02,dur:3.6,do:'lookUp',toward:'road.beygjur',face:'oh'},
        {who:'joi',at:'alfadalur.joi.ut',t:5.18,dur:3.4,do:'glance',toward:'road.beygjur'},
      ],
      // Clear, and from everywhere: the lens leaves for the mountain in the middle of it.
      cues:[{at:5,cue:'ghost',gain:.5}]},
    // A car made of green light, two bends, no sound at all.
    {t0:6,dur:3,props:['bends'],
      cam:{kind:'wide',on:'road.beygja',from:[3.6,40.9,157],aim:[78,14,347],aimTo:[-62,8,346],fov:20,move:'push'}},
    // The one question langafi has. The answer is Logi.
    {t0:9,dur:3.6,
      cam:{kind:'two',on:yard,from:[.95,1.24,5.45],aim:[-.62,1.28,1.4],fov:43,move:'hold'},
      acts:[
        {who:'kristjan',at:'alfadalur.kristjan.ut',t:9,dur:3.4,do:'look',toward:'aron'},
        {who:'kristjan',at:'alfadalur.kristjan.ut',t:11.3,dur:1.1,do:'shrug'},
        {who:'aron',at:'alfadalur.aron.ut',t:9,dur:1.9,do:'glance',toward:'kristjan',face:'closed'},
        {who:'aron',at:'alfadalur.aron.ut',t:11.2,dur:1.3,do:'glance',toward:'logi',face:'grin'},
        {who:'joi',at:'alfadalur.joi.ut',t:9.1,dur:2,do:'glance',toward:'kristjan'},
        {who:'joi',at:'alfadalur.joi.ut',t:10.4,dur:1.2,do:'brows'},
        {who:'betty',at:'alfadalur.betty.ut',t:9,dur:2.4,do:'look',toward:'kristjan'},
        {who:'betty',at:'alfadalur.betty.ut',t:11.75,dur:.8,do:'look',toward:'logi'},
        {who:'logi',at:'alfadalur.logi.ut',t:9.3,dur:3.4,do:'hood'},
      ],
      lines:[{t:9.2,cue:'s07-hver-er-tha-2',who:'kristjan',via:'room',is:'Bíddu nú við. Ef Kolla er hérna ... hver er þá þarna uppi?',en:'Hold on now. If Kolla is here ... then who is that up there?',hold:3.4}],
      cues:[{at:9.5,cue:'cloth',gain:.3},{at:10.8,cue:'cloth',gain:.3}]},
    // The top rung, where there is only an outline.
    {t0:12.6,dur:1.4,props:['board'],
      cam:{kind:'insert',on:'alfadalur.tafla',from:[.3,2.0,1.4],to:[.35,2.01,1.22],aim:[.42,2.06,0],fov:27,move:'push',ease:'linear'},
      cues:[{at:12.75,cue:'chalk',gain:.22}]},
    {t0:14,dur:1.5,out:'fade',
      cam:{kind:'close',on:yard,from:[-4.7,.86,6.9],aim:[-4.2,1.0,4.9],fov:37,move:'hold'},
      acts:[{who:'kolla',at:'alfadalur.kolla',t:14.05,do:'chew'}],
      cues:[{at:14.02,cue:'crunch',gain:.38},{at:14.3,cue:'bleat',gain:.48},{at:15,cue:'button',gain:.5}]},
    {t0:15.5,dur:.5,props:['black'],
      cam:{kind:'close',on:yard,from:[-4.7,.86,6.9],aim:[-4.2,1.0,4.9],fov:37,move:'hold'},
      cues:[{at:15.5,cue:'jingle',notes:neonJingle.alfadalur,gain:.5}]},
  ],
}
export const hverErThaBed:SceneBed={name:'night',steps:[{t:0,level:.42,wall:3600,lag:.1},{t:2.9,level:.04,wall:700,lag:.12},{t:9,level:.14,wall:900,lag:.6},{t:14,level:.35,wall:3600,lag:.3},{t:15.4,level:0,wall:900,lag:.1}]}