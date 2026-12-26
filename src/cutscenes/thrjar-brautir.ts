import type { Cutscene, Shot } from '../cutscene'
import { cardBeat } from '../kappakort'
import type { SceneBed } from '../scene-cues'
import { coastView } from '../tour-coast'

const boast=cardBeat('logi',16)
const fly=(t0:number,cam:Shot['cam']):Shot=>({t0,dur:2,cam,out:'whip',cues:[{at:t0,cue:'drum',gain:.86}]})
const track={kind:'drone',move:'track',fov:50,ease:'linear'} as const
// Use the coast leg of ValleyTour, transposed to the Road 624 frame. The
// first and third legs follow the same arc over the gable and the hayfield.
const shore=(p:readonly number[]):[number,number,number]=>[p[2],p[1],p[0]]
export const thrjarBrautir:Cutscene={
  id:'s05-open',title:{is:'Þrjár brautir, einn bikar',en:'Three Tracks, One Cup'},stamp:'cup',site:'hall',
  world:{light:'day',winter:false},total:36,cast:['aron','joi','arelia','kristjan','sigurvins','gauja','logi','car','grid','rival'],
  handoff:{vehicle:'cx30',mark:'hall.cup.start',speed:10,liveAt:35.2},
  shots:[
    {t0:0,dur:4,cam:{kind:'card',on:'hall.yard',from:[0,4,-5],aim:[0,4,0],fov:40,move:'hold'},
      lines:[{t:.8,cue:'s05-open-1',who:'sigurvins',via:'radio',is:'Vorblóms Bikarinn! Þrjár brautir. Einn bikar.',en:'The Vorblóm Cup! Three tracks. One cup.',hold:3}],
      cues:[{at:.02,cue:'title'},{at:1.6,cue:'glint'},{at:3.26,cue:'cheer',until:10.5,gain:.66}]},
    fly(4,{...track,on:'hall.drone.1',from:[-55,30,62],to:[18,10,19],aim:[-8,3,0],aimTo:[-5,5,-12]}),
    fly(6,{...track,on:'hall.drone.2',from:shore(coastView.from),to:shore(coastView.to),aim:shore(coastView.focus)}),
    fly(8,{...track,on:'hall.drone.3',from:[58,38,49],to:[-28,14,-36],aim:[-16,2,-89],aimTo:[0,5,-130]}),
    {t0:10,dur:6,
      cam:{kind:'wide',on:'hall.cup',from:[-.94,1.59,7.57],to:[-.19,1.26,5.05],aim:[-.38,1.23,0],aimTo:[-.07,1.2,0],fov:50,move:'push'},
      acts:[
        {who:'arelia',at:'hall.polish',t:10,do:'polish',dur:4.54,toward:'hall.cup'},
        {who:'kristjan',at:'hall.handle',t:10,do:'look',dur:5.7,toward:'hall.cup'},
        {who:'kristjan',at:'hall.handle',t:14.6,do:'brows',dur:1.2},
      ],
      lines:[{t:10.6,captionBreak:1.8,cue:'s05-open-2',who:'arelia',via:'room',is:'Félagið Vorblóm byggði húsið. Bikarinn fær sá sem er fljótastur í dag.',en:'The Vorblóm society built this house. The Cup goes to the fastest today.',hold:4.6}],
      cues:[{at:10.02,cue:'cloth',gain:.46},{at:14.58,cue:'glint',gain:.81}]},
    {t0:16,dur:6,
      cam:{kind:'wide',on:'hall.grid.lancer',from:[-4.67,1.42,5.54],aim:[-1.82,.99,-1.54],fov:55,move:'hold',shake:.3},
      rivals:boast.rivals,lines:boast.lines,cues:[...boast.cues,{at:16.7,cue:'slide',until:17.5},{at:17.3,cue:'crunch'},{at:18.04,cue:'keys'},{at:19.76,cue:'thump'},{at:20.12,cue:'thump'}],
      acts:[
        {who:'rival',at:'hall.grid.lancer',t:16,do:'park'},
        {who:'logi',at:'hall.logi',t:17.82,do:'catch',dur:1.4},
        {who:'logi',at:'hall.logi',t:19.44,do:'slap',dur:1.3},
      ]},
    {t0:22,dur:4,props:['cabin'],
      cam:{kind:'close',on:'car',from:[.07,1.22,1.72],aim:[0,1.18,-.08],fov:37,move:'hold'},
      acts:[
        {who:'aron',at:'hall.grid.saga',t:22,do:'sit',face:'set',dur:4},
        {who:'joi',at:'hall.grid.saga',t:22,do:'sit',dur:4},
        {who:'joi',at:'hall.grid.saga',t:22.49,do:'glance',toward:'aron',dur:2.52},
        {who:'joi',at:'hall.grid.saga',t:23.12,do:'tuckHair',toward:'aron',dur:.44},
        {who:'logi',at:'hall.logi',t:24.1,do:'thumb',dur:1.65},
      ],cues:[{at:24.42,cue:'horn-logi',gain:.74}]},
    {t0:26,dur:5,
      cam:{kind:'wide',on:'hall.yard',from:[-5.3,5.7,16.3],aim:[-2.9,1.15,-5],fov:55,move:'hold'},
      acts:[{who:'gauja',at:'hall.cup.flag',t:26,do:'flag',dur:7.55},{who:'gauja',at:'hall.cup.flag',t:26.12,do:'carry',dur:6.31}],
      badges:[{t:26.3,who:'logi',tool:'car'},{t:27.1,who:'gauja',tool:'kubb'},{t:27.9,who:'gummi',tool:'lummur'},{t:28.7,who:'aron',tool:'cup'}],
      lines:[{t:26.5,cue:'s05-open-5',who:'gauja',via:'room',is:'Fyrsta braut núna! Svo kubb og lummur í hléinu.',en:'First track now! Then kubb and lummur in the break.',hold:3.6}],
      cues:[{at:26.3,cue:'pluck',notes:[60]},{at:27.1,cue:'pluck',notes:[64]},{at:27.9,cue:'pluck',notes:[67]},{at:28.7,cue:'drum'}]},
    {t0:31,dur:1.6,
      cam:{kind:'car',on:'hall.yard',from:[10,.35,2.6],to:[-9,.35,2.4],aim:[6,.8,-2],aimTo:[-7,.81,-3.5],fov:40,move:'track',ease:'linear'},
      lines:[{t:31.2,cue:'s05-open-6',who:'gauja',via:'room',is:'Viðbúnir ... tilbúnir ...',en:'Ready ... steady ...',hold:1.6}],
      cues:[{at:31,cue:'bark',car:'massey',gain:.55},{at:31.5,cue:'bark',car:'lancer',gain:.62},{at:32.2,cue:'bark',car:'cx30',gain:.69}]},
    {t0:32.6,dur:1,
      cam:{kind:'insert',on:'hall.cup.flag',from:[.5,1.28,4.68],aim:[.53,2.89,0],aimTo:[1,1.48,0],fov:30,move:'tilt',ease:'in'},
      acts:[{who:'gauja',at:'hall.cup.flag',t:33.44,do:'drop'},{who:'grid',at:'hall.yard',t:33.54,do:'launch'},{who:'car',at:'hall.grid.saga',t:33.54,do:'launch'}],
      lines:[{t:33.3,cue:'s05-open-7',who:'gauja',via:'room',is:'Nú!',en:'Go!',hold:.5}],
      cues:[{at:33.4,cue:'cloth'},{at:33.55,cue:'launch',car:'cx30',until:36}]},
    {t0:33.6,dur:2.4,cam:{kind:'car',on:'car',from:[-2.2,1.2,-5.42],aim:[1,1,4.8],fov:43,move:'chase'},
      cues:[{at:33.63,cue:'crunch'},{at:33.75,cue:'cheer',until:36,gain:.76}]},
  ],
}
export const cupBed:SceneBed={name:'neon',steps:[
  {t:0,level:.03,wall:1100,lag:.02},{t:2,level:.32,wall:6000,lag:1.3},{t:4,level:.8,wall:15000,lag:.18},
  {t:9.92,level:.15,wall:2200,lag:.16},{t:16,level:.68,wall:9600,lag:.17},{t:22,level:.18,wall:1800,lag:.25},
  {t:26,level:.38,wall:6500,lag:.34},{t:31,level:0,wall:1100,lag:.35},{t:33.4,level:.89,wall:16000,lag:.18},
]}
