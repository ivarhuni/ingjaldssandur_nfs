import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
import { kappakort } from '../kappakort'
import { hornSignature } from '../horn-signature'
import { iFyrra } from './i-fyrra'

// Same lenses, same order. This time nobody pulls out the orange plug.
const mirror=(i:number)=>iFyrra.shots[i].cam
export const iAr:Cutscene={
  id:'s10-open',title:{is:'Í ár',en:'This year'},stamp:'neon',site:'hall',total:43.5,world:{light:'sunset',winter:false},
  handoff:{vehicle:'cx30',mark:'hall.a7.away',speed:8,liveAt:42.7},
  cast:['car','grid','kolla','brodir','arelia','kristjan','sigurvins','gauja','betty','eyrun','logi','aron','joi'],
  shots:[
    {t0:0,dur:4,in:{black:.8,fade:.6},cam:mirror(0),
      lines:[{t:1,cue:'s10-open-1',who:'sigurvins',via:'radio',is:'Útvarp Sandur! Þetta ER Neonnóttin!',en:'Radio Sandur! This IS the Neon Night!',hold:2.8}],
      cues:[{at:.05,cue:'hiss',until:1.2,gain:.38},{at:.86,cue:'strum',notes:[50,57,62,66]},{at:1.24,cue:'ident',gain:.47}]},
    {t0:4,dur:4.5,cam:mirror(1),
      acts:[{who:'brodir',at:'hall.ladder',t:4,do:'lookUp'},{who:'brodir',at:'hall.ladder',t:5.14,do:'raise',dur:.36},
        {who:'brodir',at:'hall.ladder',t:6.19,do:'smile',dur:1.5}],
      lines:[{t:5.6,cue:'s10-open-2',who:'brodir',via:'room',is:'Svona! Nú blikkar það ekki meir.',en:'There! Now it will not blink any more.',hold:2.3}],
      cues:[{at:4,cue:'cheer',gain:.43,until:8.48},{at:5.58,cue:'tick',gain:1.25}]},
    {t0:8.5,dur:6.5,cam:{kind:'wide',on:'hall.cart',from:[-3.9,1.4,5.95],to:[-3.1,1.17,4.72],aim:[0,1.04,0],fov:50,move:'push'},
      acts:[{who:'kristjan',at:'hall.kristjan',t:8.5,do:'pull',dur:2.1},{who:'arelia',at:'hall.arelia',t:8.5,do:'pull',dur:2.1},
        {who:'kristjan',at:'hall.kristjan',t:11.1,do:'point',toward:'hall.cart',dur:1.5},
        {who:'arelia',at:'hall.arelia',t:12.3,do:'clap',dur:1.8},{who:'kolla',at:'hall.cart',t:12.62,do:'hop'}],
      lines:[{t:11.2,cue:'s10-open-3',who:'kristjan',via:'room',is:'Fjögur hjól, Kolla mín.',en:'Four wheels, Kolla my girl.',hold:1.6}],
      cues:[{at:8.6,cue:'strum',notes:[55,62,67,71]},{at:9.12,cue:'sheet'},{at:10.56,cue:'glint'},{at:13.1,cue:'bell',gain:.6}]},
    {t0:15,dur:6.5,cam:mirror(2),rivals:[{...kappakort('eyrun',18.35),half:'left',line:undefined,dur:3}],
      acts:[{who:'grid',t:15,at:'hall.yard',do:'ignite'},{who:'arelia',at:'hall.arelia',t:17.5,do:'gasp'},
        {who:'eyrun',at:'hall.mother',t:19.58,do:'shades',dur:.88},{who:'logi',at:'hall.grid.lancer',t:18.83,do:'point',dur:1.46},
        {who:'eyrun',at:'hall.mother',t:20.31,do:'wave',dur:1.16}],
      lines:[{t:17.6,cue:'s10-open-4',who:'arelia',via:'room',is:'Eyrún?! Ætlar mamma ykkar að keppa líka?',en:'Eyrún?! Is your mum racing as well?',hold:2.9}],
      cues:[{at:15.07,cue:'start-twice',car:'massey'},{at:15.88,cue:'start',car:'volvo'},{at:16.68,cue:'start',car:'lancer'},
        {at:17.97,cue:'start',car:'cx30'},...hornSignature('eyrun',18.7),{at:21.06,cue:'cloth'}]},
    {t0:21.5,dur:6,cam:{kind:'wide',on:'hall.bale',from:[-.12,1.36,5.24],aim:[.47,1.25,0],fov:50,move:'hold'},
      acts:[{who:'gauja',at:'hall.gauja',t:21.7,do:'flag',dur:2.7},{who:'aron',at:'hall.bale',t:21.6,do:'glance',toward:'gauja',dur:2.7},
        {who:'gauja',at:'hall.gauja',t:24.95,do:'arm',toward:'aron',dur:1.8},{who:'aron',at:'hall.bale',t:25.72,do:'reach',toward:'gauja',dur:1.54}],
      lines:[{t:21.7,cue:'rally-intro-1',who:'betty',via:'radio',is:'Ég er með fánann á Sæbóli. Eruð þið tilbúnir við brúna?',en:"I've got the flag here at Sæból. Are you ready by the bridge?",hold:3.14},
        {t:25,cue:'rally-intro-2',who:'gauja',via:'room',is:'Munið þið hvað við ákváðum? Aron Máni, þú ræsir!',en:'Remember what we agreed? Aron Máni, you start the race!',hold:4.04}],
      cues:[{at:21.5,cue:'call'},{at:26.46,cue:'cloth'}]},
    {t0:27.5,dur:5.5,cam:{kind:'low',on:'hall.bale',from:[-.4,.5,3.2],to:[-.35,.5,2.8],aim:[.04,1.61,0],fov:40,move:'push'},
      acts:[{who:'aron',at:'hall.bale',t:27.5,do:'hero',face:'set',dur:4.5},{who:'aron',at:'hall.bale',t:28.15,do:'raise',dur:3.14}],
      cues:[{at:30.4,cue:'hush',until:31.6},{at:31.8,cue:'cloth',gain:1.5}]},
    {t0:33,dur:4,cam:{kind:'wide',on:'hall.cart',from:[-7,1.25,6.5],aim:[0,1.15,-1],aimTo:[0,1.1,7.8],fov:55,move:'pan'},
      acts:[{who:'kristjan',at:'hall.kristjan',t:33,do:'push',dur:3.8},{who:'car',at:'hall.grid.saga',t:34.42,do:'launch'}],
      cues:[{at:33,cue:'bell'},{at:33.6,cue:'bleat'},...hornSignature('logi',34.4),{at:34.9,cue:'horn-tractor'},{at:35.2,cue:'cheer',until:37.1}]},
    {t0:37,dur:2.5,props:['cabin'],cam:{...mirror(3),on:'car'},
      acts:iFyrra.shots[3].acts!.map(a=>({...a,t:a.t+26})),cues:[{at:37,cue:'door'},{at:38.65,cue:'jacket',gain:.4}]},
    {t0:39.5,dur:4,cam:mirror(6),cues:[{at:39.5,cue:'launch',car:'cx30',until:43.5,gain:.68}],
      lines:[{t:39.6,cue:'s10-open-7',who:'arelia',via:'radio',is:'Sandur, Sandur, Brekka kallar! Af stað!',en:'Sandur, Sandur, Brekka calling! Off we go!',hold:2.7}]},
  ]
}
export const iArBed:SceneBed={name:'neon',steps:[
  {t:0,level:0,wall:950,lag:.08},{t:1.1,level:.46,wall:2200,lag:.3},{t:8.47,level:.25,wall:1500,lag:.18},
  {t:15,level:.68,wall:8100,lag:.12},{t:21.5,level:.34,wall:3700,lag:.15},{t:30.3,level:0,wall:800,lag:.09},
  {t:31.89,level:1,wall:16000,lag:.32},{t:37,level:.34,wall:1200,lag:.1},{t:39.5,level:.69,wall:16000,lag:.42},
]}
