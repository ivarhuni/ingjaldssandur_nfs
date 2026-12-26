import type { Cutscene } from '../cutscene'
import { rivalLines } from '../kappakort-lines'
import type { SceneBed } from '../scene-cues'

export const bikarinnErHorfinn:Cutscene={
  id:'s05-end',title:{is:'Bikarinn er horfinn',en:'The Cup Is Gone'},stamp:'cup',site:'hall',
  world:{light:'aurora',winter:false},total:29,open:0,
  cast:['aron','joi','arelia','logi','kolla','sigurvins','car','rival'],
  handoff:{vehicle:'cx30',mark:'hall.cup.end',speed:6,liveAt:29},
  shots:[
    {t0:0,dur:4,cam:{kind:'wide',on:'hall.door',from:[.4,1.57,9.4],aim:[0,2.69,0],fov:55,move:'hold'},
      acts:[
        {who:'arelia',at:'hall.cup.board',t:0,do:'chalk',dur:1.21,toward:'hall.slate'},
        {who:'arelia',at:'hall.polish',t:1.36,do:'turnTo',toward:'hall.cup',dur:1.3},
      ],
      cues:[{at:.04,cue:'thump',gain:.54},{at:.42,cue:'chalk'},{at:.21,cue:'cheer',until:4},{at:1.86,cue:'thump',pitch:1.3}],
      lines:[{t:1.4,cue:'s05-end-1',who:'sigurvins',via:'radio',is:'Og nú ... bikarinn sjálfur!',en:'And now ... the Cup itself!',hold:2.2}]},
    {t0:4,dur:1.6,cam:{kind:'wide',on:'hall.cup',from:[-.72,1.23,5.13],aim:[-.15,1.04,0],fov:36,move:'hold'},
      acts:[{who:'arelia',at:'hall.polish',t:4,do:'pull',dur:1.48,toward:'hall.cup'}],
      cues:[{at:4.36,cue:'tick'},{at:4.61,cue:'creak',until:5.59,gain:.75}]},
    {t0:5.6,dur:4.4,still:[7,8.2],
      cam:{kind:'insert',on:'hall.cup',from:[-.26,1.48,1.13],to:[-.25,1.412,1.12],aim:[-.064,.85,.11],aimTo:[-.056,.84,.09],fov:30,move:'push'},
      cues:[{at:6.95,cue:'hush',until:8.2}],
      lines:[{t:8.2,cue:'s05-end-2',who:'arelia',via:'room',is:'Bikarinn ... hann er horfinn!',en:'The Cup ... it is gone!',hold:1.8}]},
    {t0:10,dur:5,cam:{kind:'over',on:'hall.window',from:[0,1.23,-2.19],to:[.05,1.13,-1.96],aim:[0,1.25,11],fov:43,move:'push'},
      acts:[
        {who:'aron',at:'hall.window.aron',t:10,do:'glance',toward:'hall.window.bell',face:'oh',dur:4.8},
        {who:'joi',at:'hall.window.joi',t:10.21,do:'glance',toward:'hall.window.bell',dur:4.7},
        {who:'kolla',at:'hall.window.bell',t:12.4,do:'trot',dur:1.5},
      ],
      cues:[{at:10.03,cue:'buzz',until:10.3},{at:10.38,cue:'bell'},{at:10.6,cue:'ghost',pos:[-670,39,-781],until:14.3},{at:11.51,cue:'buzz',until:11.78},{at:13.3,cue:'buzz',until:13.58}]},
    {t0:15,dur:5,cam:{kind:'two',on:'hall.window.aron',from:[.49,1.16,4.18],aim:[.27,1.1,0],fov:43,move:'hold'},
      acts:[
        {who:'aron',at:'hall.window.aron',t:15,do:'glance',toward:'logi',face:'oh',dur:2.1},
        {who:'aron',at:'hall.window.aron',t:17.3,do:'glance',toward:'joi',face:'grin',dur:2.3},
        {who:'logi',at:'hall.window.logi',t:15.06,do:'crouchBehind',toward:'hall.window.shoulders',dur:4.54},
        {who:'joi',at:'hall.window.joi',t:15.64,do:'sideEye',toward:'logi',dur:2.65},
        {who:'joi',at:'hall.window.joi',t:17.3,do:'brows',dur:1.6},
      ],
      cues:[{at:15.6,cue:'chirp',gain:.92},{at:15.94,cue:'chirp',gain:.8}],
      lines:[{t:15.9,cue:'s05-end-3',who:'arelia',via:'room',is:'Logi minn ... ætlarðu að fela þig á bak við litla bróður?',en:'Logi, dear ... are you going to hide behind your little brother?',hold:4.5}]},
    {t0:20,dur:3.2,cam:{kind:'close',on:'hall.window.aron',from:[.04,1.13,1.79],to:[.05,1.09,1.82],aim:[.04,.887,.19],aimTo:[.04,.845,.16],fov:37,move:'tilt'},
      acts:[{who:'aron',at:'hall.window.aron',t:20,do:'reach',dur:.78,face:'set'},
        {who:'joi',at:'hall.window.joi',t:20.92,do:'torch',toward:'hall.window.bell',dur:1.23}],
      cues:[{at:20.14,cue:'paper'},{at:21.42,cue:'torch'},{at:22.55,cue:'torch'}],
      lines:[{t:20.5,cue:'s05-end-4',who:'sigurvins',via:'radio',is:'Hver tók bikarinn? Útvarp Sandur fylgist með!',en:'Who took the Cup? Radio Sandur is on the case!',hold:2.8}]},
    {t0:23.2,dur:1.4,cam:{kind:'card',on:'hall.yard',from:[0,4,-5],aim:[0,4,0],fov:40,move:'hold'},
      acts:[{who:'logi',at:'hall.window.logi',t:23.52,do:'wave',dur:2.3}],
      lines:[{...rivalLines('logi').grace,t:23.5}]},
    {t0:24.6,dur:4.4,cam:{kind:'wide',on:'car',from:[-6.8,1.49,5.2],aim:[0,.8,-2.72],fov:50,move:'hold'},
      cues:[{at:24.75,cue:'horn-logi',gain:.87}],
      lines:[{t:26.1,cue:'s05-end-5',who:'sigurvins',via:'radio',is:'Þá keppum við um bikarinn á Neonnóttinni.',en:'Then we race for the Cup on the Neon Night.',hold:2.8}]},
  ],
}
export const missingBed:SceneBed={name:'night',steps:[
  {t:0,level:.57,wall:9000,lag:.02},{t:4,level:.07,wall:1200,lag:.4},{t:6.49,level:0,wall:300,lag:.12},
  {t:16.2,level:.23,wall:7600,lag:.21},{t:20,level:.5,wall:9600,lag:.5},{t:28.54,level:0,wall:1200,lag:.35},
]}
