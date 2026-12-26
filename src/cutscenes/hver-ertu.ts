import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
export { ertuSet } from './set-a5-hall'

// "Hver ertu?": the unmasking. A ring of headlights, a very small boy, and the
// second of the two jokes of its kind in the game: a silence, a sound, and a
// sheet that nobody has touched.
const ring='hall.kerra', west='hall.kerra.vestur'
const her:readonly [number,number,number]=[-688,21,-760.6], over:readonly [number,number,number]=[-683.5,22,-755.6]
export const hverErtu:Cutscene={
  id:'s07-hver-ertu',
  title:{is:'Hver ertu?',en:'Who Are You?'},
  stamp:'net',
  site:'hall',
  world:{light:'nightFog',winter:false},
  total:32.5,
  cast:['aron','joi','arelia','betty','una','kristjan','logi','kolla','car'],
  handoff:{vehicle:'cx30',mark:'hall.engi',speed:6,liveAt:32.5},
  shots:[
    // One pair of lamps after another, until there is nowhere left to go.
    {t0:0,dur:4,in:{black:0,fade:.3},
      cam:{kind:'wide',on:ring,from:[-1.5,1.55,-13.6],to:[-.55,1.2,-8.9],aim:[.05,1.2,1.4],fov:45,move:'push',ease:'inOut'},
      acts:[
        {who:'aron',at:'hall.kerra.aron',t:0,dur:3.8,do:'still'},
        {who:'joi',at:'hall.kerra.joi',t:0,dur:3.8,do:'still'},
        {who:'arelia',at:'hall.kerra.arelia',t:0,dur:4,do:'glance',toward:'kolla'},
        {who:'betty',at:'hall.kerra.betty',t:0,dur:9,do:'glance',toward:'kolla'},
        {who:'una',at:'hall.kerra.una',t:0,dur:9,do:'glance',toward:'kolla'},
        {who:'logi',at:'hall.kerra.logi',t:0,dur:12.8,do:'glance',toward:'kolla'},
        {who:'kolla',at:'hall.kerra.kolla',t:0,do:'headUp'},
      ],
      cues:[{at:0,cue:'wind',until:9.2,gain:.4},{at:.2,cue:'lurk',until:3.2,gain:.45},
        {at:.4,cue:'switch',gain:.6},{at:.8,cue:'switch',gain:.6},{at:1.2,cue:'switch',gain:.6},{at:1.6,cue:'switch',gain:.6},{at:2,cue:'switch',gain:.75},
        {at:2.9,cue:'bell',gain:.3,pos:her}]},
    // She has brought up worse than this.
    {t0:4,dur:2.6,
      cam:{kind:'close',on:ring,from:[1.75,1.35,.35],to:[1.55,1.34,.2],aim:[-2.35,1.18,-1.95],fov:33,move:'push',ease:'linear'},
      acts:[{who:'arelia',at:'hall.kerra.arelia',t:4.05,dur:2.5,do:'hips'},{who:'arelia',at:'hall.kerra.arelia',t:5.3,dur:.8,do:'nod'}],
      lines:[{t:4.4,cue:'s07-hver-ertu-1',who:'arelia',via:'room',is:'Jæja, Brekkuskotta. Hver ertu?',en:'Well then, Brekkuskotta. Who are you?',hold:2.2}]},
    // One hand, one corner. He never gets there: a silence, and then a sound.
    {t0:6.6,dur:4.5,still:[8,11.1],
      cam:{kind:'low',on:ring,from:[2.95,.68,.3],to:[2.75,.66,.4],aim:[-.3,.98,.92],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'hall.kerra.aron.upp',t:6.6,dur:4.3,do:'reach',toward:'kolla',face:'closed'},
        {who:'joi',at:'hall.kerra.joi.aftar',t:6.6,dur:4.4,do:'still'},
        {who:'arelia',at:'hall.kerra.arelia',t:6.7,dur:4.3,do:'glance',toward:'kolla'},
      ],
      cues:[{at:7.1,cue:'boots-timber',pitch:1.3,gain:.4},{at:8,cue:'hush',until:9.2},{at:9.2,cue:'reed',take:2,room:'valley',gain:.45}]},
    // Up it goes. There are legs under it.
    {t0:11.1,dur:2.1,still:[11.1,13.2],
      cam:{kind:'low',on:ring,from:[1.25,.5,-2.5],to:[1.15,.46,-2.35],aim:[.05,1.05,1.9],aimTo:[.05,2.1,1.5],fov:47,move:'tilt',ease:'in'},
      acts:[{who:'aron',at:'hall.kerra.aron.upp',t:11.1,dur:2,do:'lookUp',face:'oh'}]},
    // Across every beam in the ring, and down on the one it fits. The mountain has the last word.
    {t0:13.2,dur:3,
      cam:{kind:'wide',on:ring,from:[1.5,1.35,-10.4],to:[1.9,1.35,-9.3],aim:[1.5,2.3,.6],aimTo:[2.5,1.55,1.6],fov:50,move:'pan',ease:'inOut'},
      acts:[
        {who:'aron',at:'hall.kerra.aron',t:13.2,dur:1.5,do:'lookUp',face:'oh'},
        {who:'joi',at:'hall.kerra.joi',t:13.2,dur:2.8,do:'glance',toward:'logi'},
        {who:'betty',at:'hall.kerra.betty',t:13.2,dur:2,do:'glance',toward:'logi'},
        {who:'una',at:'hall.kerra.una',t:13.2,dur:2,do:'glance',toward:'logi'},
        {who:'logi',at:'hall.kerra.logi',t:13.3,dur:1.6,do:'lookUp'},
        {who:'logi',at:'hall.kerra.logi',t:14.2,dur:.9,do:'gasp'},
        {who:'logi',at:'hall.kerra.logi',t:15.05,do:'armsOut'},
        {who:'logi',at:'hall.kerra.logi',t:15.4,do:'turnTo',toward:'hall.kerra.bill'},
      ],
      cues:[{at:13.25,cue:'cloth',gain:.5,pos:her},{at:15.98,cue:'sheet',gain:.34,pos:over}]},
    // And this is who it was.
    {t0:16.2,dur:3.8,out:'iris',
      cam:{kind:'close',on:ring,from:[1.12,1.12,-.62],to:[.98,1.1,-.42],aim:[-.06,.98,1.5],fov:37,move:'push',ease:'linear'},
      acts:[{who:'kolla',at:'hall.kerra.kolla',t:16.2,dur:.8,do:'chew'},{who:'kolla',at:'hall.kerra.kolla',t:17,dur:.85,do:'headUp'},{who:'kolla',at:'hall.kerra.kolla',t:18.1,do:'chew'},
        // They walk round to her while we look at something else.
        {who:'betty',at:'hall.kerra.betty.nar',t:18.5,do:'smile'},{who:'una',at:'hall.kerra.una.nar',t:18.5,do:'smile'}],
      cues:[{at:16.35,cue:'crunch',gain:.3},{at:17,cue:'bleat',gain:.72},{at:17.85,cue:'bell',gain:.3},{at:18.2,cue:'button',gain:.5},{at:19.1,cue:'crunch',gain:.35}]},
    // The watch. So that is who was in the boot.
    {t0:20,dur:2,out:'iris',props:['boot'],
      cam:{kind:'insert',on:'hall.skott',from:[.5,1.02,-4.2],to:[.42,1,-3.95],aim:[.02,.86,-2],fov:28,move:'push',ease:'linear'},
      acts:[{who:'kolla',at:'hall.skott',t:20,do:'headUp'}],
      cues:[{at:20.3,cue:'bell',gain:.2},{at:20.98,cue:'creak',gain:.6},{at:21.1,cue:'cloth',gain:.3}]},
    // And last winter: one foot, one string of lights, and the plug of a whole valley. Said aloud, for this is what the story asks from its first film on.
    {t0:22,dur:2,out:'iris',props:['winter'],
      cam:{kind:'wide',on:'hall.veggur',from:[-.35,1.5,7.2],aim:[-.45,1.3,0],fov:32,move:'hold'},
      acts:[{who:'kolla',at:'hall.veggur',t:22,do:'trot'}],
      lines:[{t:22.2,cue:'s07-hver-ertu-5',who:'arelia',via:'over',is:'Hún slökkti ljósin í fyrra!',en:'She put the lights out last year!',hold:1.56}],
      cues:[{at:22,cue:'snowfall',until:24,gain:.4},{at:22.35,cue:'boots-snow',gain:.35},{at:22.7,cue:'boots-snow',gain:.35},{at:23.02,cue:'pop',gain:.6},{at:23.06,cue:'winddown',gain:.35}]},
    // Him. No, him. No: her.
    {t0:24,dur:4.6,
      cam:{kind:'two',on:west,from:[0,1.35,-1],to:[0,1.33,-.75],aim:[.12,1.02,3.4],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'hall.kerra.aron.tveir',t:24,dur:.6,do:'glance',toward:'joi',face:'closed'},
        {who:'joi',at:'hall.kerra.joi.tveir',t:24.1,dur:.6,do:'glance',toward:'aron'},
        {who:'aron',at:'hall.kerra.aron.tveir',t:24.7,dur:1.2,do:'accuse',toward:'joi',tapBy:'aron',window:[24,26],face:'set'},
        {who:'joi',at:'hall.kerra.joi.tveir',t:24.95,dur:1.1,do:'accuse',toward:'aron',tapBy:'joi',window:[24,26]},
        {who:'aron',at:'hall.kerra.aron.tveir',t:26.35,dur:2.1,do:'point',toward:'kolla',face:'grin'},
        {who:'joi',at:'hall.kerra.joi.tveir',t:26.45,dur:2,do:'point',toward:'kolla'},
        {who:'betty',at:'hall.kerra.betty.nar',t:24,dur:2.4,do:'glance',toward:'kolla'},
        {who:'betty',at:'hall.kerra.betty.nar',t:26.6,dur:1.7,do:'laugh'},
        {who:'una',at:'hall.kerra.una.nar',t:24,dur:2.4,do:'glance',toward:'betty'},
        {who:'una',at:'hall.kerra.una.nar',t:26.5,dur:2,do:'shake'},
        {who:'kolla',at:'hall.kerra.kolla',t:24,do:'chew'},
      ],
      lines:[
        {t:24.2,cue:'s07-hver-ertu-2',who:'betty',via:'room',is:'Bara Kolla á Brekku að ýlfra.',en:'Just Kolla from Brekka howling.',hold:2.3},
        {t:26.6,cue:'s07-hver-ertu-3',who:'una',via:'room',is:'Og hún sem át rófurnar mínar!',en:'And she ate my turnips!',hold:1.9},
      ],
      cues:[{at:24,cue:'wind',until:32.5,gain:.4},{at:24.75,cue:'jacket',gain:.3},{at:25,cue:'jacket',gain:.3},{at:26.4,cue:'jacket',gain:.35},{at:25.6,cue:'crunch',gain:.35,pos:her},{at:28.3,cue:'bell',gain:.3,pos:her}]},
    // Somebody has known for weeks. He comes round in front of the lens and has already turned to go.
    {t0:28.6,dur:2.6,
      cam:{kind:'close',on:'hall.engi',from:[-.2,1.25,1.9],to:[.5,1.28,2.5],aim:[2.5,1.05,8.6],aimTo:[.5,1.05,8.4],fov:40,move:'pan',ease:'out'},
      acts:[{who:'kristjan',at:'hall.engi',t:29.7,dur:2.2,do:'beckon'},{who:'kolla',at:'hall.engi',t:29.3,do:'trot'},
        {who:'car',at:'hall.engi',t:30.9,do:'launch'}],
      lines:[{t:28.8,cue:'s07-hver-ertu-4',who:'kristjan',via:'room',is:'Sagði ég ykkur ekki? Kindurnar vilja keppa líka.',en:'Did I not tell you! The sheep want to race too!',hold:3.6}],
      cues:[{at:28.6,cue:'bark',pitch:1.5,gain:.3},{at:30.2,cue:'bell',gain:.3},{at:30.9,cue:'bell',gain:.3,take:2}]},
    // And everybody after him.
    {t0:31.2,dur:1.3,
      cam:{kind:'wide',on:'hall.engi',from:[2.5,1.75,-11.6],to:[1.4,1.95,-10.2],aim:[.5,.9,6],fov:50,move:'push',ease:'inOut'},
      cues:[{at:31.2,cue:'launch',until:32.5,gain:.5}]},
  ],
}
// The loop runs on from the trap and stops for her. Nothing under the silence,
// next to nothing under what comes out of it, and warm again when we know.
export const hverErtuBed:SceneBed={name:'night',steps:[
  {t:0,level:.5,wall:1200,lag:.1},{t:3,level:.12,wall:600,lag:.25},{t:7.8,level:.04,wall:400,lag:.15},{t:16.1,level:.3,wall:1500,lag:.4},
  {t:20,level:.24,wall:700,lag:.1},{t:24,level:.42,wall:2600,lag:.4},{t:31.4,level:.2,wall:1500,lag:.4},
]}