import type { Cam, Cutscene } from '../cutscene'

// All of the yard shots look towards the kitchen side of Brekka. Only the
// image on the tablet takes the audience to the airfield.
const yard:Cam={kind:'wide',on:'brekka.bonnet',from:[-1.54,2.22,10.4],aim:[.48,1.9,-3],fov:50,move:'hold'}
const hoof={stamp:'hoof',is:'Brekkuskotta I · Sporin í þokunni',en:'Brekkuskotta I · Tracks in the Fog',shield:true} as const
const table='brekka.bonnet'
export const aFlug:Cutscene={
  id:'s06-open',title:{is:'Á flug',en:'Into the air'},site:'brekka',stamp:'hoof',
  total:30,world:{light:'nightFog',winter:false},
  cast:['aron','joi','arelia','kristjan','logi','car'],
  handoff:{vehicle:'cx30',mark:'brekka.air',speed:6,liveAt:29.2},
  shots:[
    {t0:0,dur:.8,cam:yard,cues:[{at:0,cue:'lurk',until:21,gain:.65},{at:.1,cue:'torch',gain:.52}],
      acts:[{who:'joi',at:'brekka.joi',t:0,do:'torch',dur:4}]},
    {t0:.8,dur:2.8,cam:yard,card:hoof,cues:[{at:.8,cue:'title',gain:.58}],
      lines:[{t:.9,cue:'s06-open-1',who:'arelia',via:'over',hold:2.9,is:'Brekkuskotta, fyrsti hluti: Sporin í þokunni.',en:'Brekkuskotta, part one: Tracks in the Fog.'}]},
    {t0:3.6,dur:.4,cam:yard},
    {t0:4,dur:3.3,cam:{kind:'high',on:table,from:[0,2.44,1],to:[0,2.03,.74],aim:[0,.931,0],fov:40,move:'push'},
      lines:[{t:4.6,cue:'s06-open-2',who:'kristjan',via:'room',hold:4.5,is:'Draugar? Iss, vitleysa. Ég þarf að ... gá að kartöflunum.',en:'Ghosts? Pah, nonsense. I have to ... see to the potatoes.'}],
      acts:[4.15,5.13,6.18].map(t=>({t,who:'aron',at:table,do:'point',dur:.52})),
      cues:[{at:4,cue:'paper'},{at:4.2,cue:'start',until:9.73,gain:.23,car:'motorbike'},
        ...[4.53,5.51,6.56].map(at=>({at,cue:'tick' as const,gain:.34}))]},
    {t0:7.3,dur:2.7,cam:{kind:'two',on:'brekka.quad',from:[-1.8,1.52,4.27],aim:[.1,1.45,0],aimTo:[.61,1.38,0],fov:25,move:'pan'},
      acts:[{who:'kristjan',at:'brekka.quad',do:'wipe',t:8.4,dur:.48}],
      cues:[{at:8.48,cue:'cloth'},{at:9.2,cue:'launch',car:'motorbike',gain:.48}]},
    {t0:10,dur:3.4,cam:{kind:'insert',on:table,from:[-.09,1.9,1.12],aim:[0,.929,0],fov:30,move:'hold'},
      cues:[10.24,10.87,11.52,12.19,12.93].map((at,i)=>({at,cue:'thump',pitch:1+.1*i,gain:.38})),
      lines:[{t:11.2,cue:'s06-open-3',who:'arelia',via:'room',hold:3.6,is:'Óhræddur, segirðu, Logi minn? Með þrjár samlokur!',en:'Not scared, you say, Logi dear? With three sandwiches!'}]},
    {t0:13.4,dur:1.18,cam:{kind:'two',on:table,from:[-.7,1.12,4.78],aim:[.58,1.19,0],fov:43,move:'hold'},
      acts:[{who:'logi',at:'brekka.packs',do:'folded',t:13.4,dur:1.6},{who:'logi',at:'brekka.packs',do:'shake',t:13.65,dur:1.02}]},
    {t0:14.58,dur:.72,cam:{kind:'close',on:'brekka.afi',from:[.42,1.65,1.83],aim:[0,1.53,0],fov:28,move:'hold'},
      acts:[{who:'joi',at:'brekka.afi',t:14.58,do:'sideEye',dur:.45},{who:'joi',at:'brekka.afi',t:14.83,do:'nod',dur:.38}],
      cues:[{at:15,cue:'call',gain:.55}]},
    {t0:15.3,dur:2.4,cam:{...yard,from:[-1.12,1.95,7.4],aim:[1.82,1.33,-2]},
      badges:[{t:15.3,who:'joi',tool:'heli'},{t:16.1,who:'logi',tool:'torch'},{t:16.9,who:'aron',tool:'drone'}],
      acts:[{who:'arelia',at:'brekka.radio',do:'speak',t:15.34,dur:4.12},{who:'aron',at:'brekka.aron',do:'point',t:16.9,dur:1.3}],
      lines:[{t:15.6,cue:'s06-open-4',who:'arelia',via:'radio',hold:3.9,is:'Sandur, Sandur, Brekka kallar. Við leitum að sporum!',en:'Sandur, Sandur, Brekka calling! We are looking for tracks!'}],
      cues:[{at:15.38,cue:'key',gain:.41}]},
    {t0:17.7,dur:1.8,cam:{kind:'two',on:'brekka.radio',from:[1.08,2.42,4.72],aim:[-.22,1.83,.22],fov:24,move:'hold'}},
    {t0:19.5,dur:1.5,cam:{kind:'insert',on:'brekka.hooks',from:[-.12,1.55,1.48],aim:[0,1.5,0],fov:30,move:'hold'},
      cues:[19.64,20.03,20.42].map((at,i)=>({at,cue:'glint',pitch:.8+.16*i,gain:.36}))},
    {t0:21,dur:3.5,cam:{kind:'close',on:'brekka.launch',from:[1.52,.97,2.36],aim:[0,.92,.2],aimTo:[0,1.37,.2],fov:37,move:'tilt'},
      acts:[{who:'aron',at:'brekka.launch',do:'lookUp',t:21.6,dur:2.5,face:'oh'},{who:'aron',at:'brekka.launch',do:'hero',t:23,dur:1.5,face:'set'}],
      cues:[{at:21,cue:'rotor',until:30,pitch:1.45,gain:.32},{at:21.24,cue:'wind',until:30,gain:.35}]},
    {t0:24.5,dur:4.7,cam:{kind:'over',on:'brekka.launch',from:[.48,1.21,-.46],to:[0,.889,.032],aim:[0,.81,.34],fov:43,move:'push'},
      cues:[{at:24.66,cue:'beep',gain:.28}]},
    {t0:29.2,dur:.8,cam:{kind:'drone',on:'brekka.air',from:[0,10,-10],aim:[0,3,10],fov:56,move:'chase'},out:'match'},
  ],
}
