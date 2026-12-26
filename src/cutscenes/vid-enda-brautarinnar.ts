import type { Cutscene } from '../cutscene'

export const runwayEnd:Cutscene={
  id:'s06-end',site:'astun',total:12,open:0,stamp:'hoof',
  title:{is:'Við enda brautarinnar',en:'At the end of the runway'},
  world:{light:'blue',winter:false},cast:['car','aron','logi','gummi','kolla'],
  handoff:{vehicle:'lancer',mark:'astun.verge',liveAt:11.2,speed:6},
  shots:[
    // Establish the whole 200 m line. The cut along the sightline brings
    // out the two glints in the fabric without bringing her close to us.
    {t0:0,dur:1.74,cam:{kind:'pov',on:'astun.sock',from:[.7,1.64,-1],aim:'astun.shape',fov:50,move:'hold'},
      acts:[{who:'kolla',at:'astun.shape',do:'headUp',t:1,dur:2}],
      cues:[{at:0,cue:'wind',until:12,gain:.28},{at:.15,cue:'glint',gain:.38},{at:1.04,cue:'bell',gain:.32}]},
    {t0:1.74,dur:2.76,cam:{kind:'pov',on:'astun.runway',from:[-3.5,2.21,168],aim:[.03,.68,200],
      aimTo:[3.9,.64,200],move:'pan',fov:20},
      acts:[{who:'kolla',at:'astun.shape',do:'trot',t:3}],
      cues:[{at:3.2,cue:'clatter',gain:.27},{at:3.42,cue:'plip',pitch:.79,gain:.66},
        {at:3.68,cue:'thump',pitch:1.4,gain:.44},{at:4.08,cue:'thump',pitch:1.6,gain:.26}]},
    {t0:4.5,dur:4,cam:{kind:'two',on:'astun.logi',from:[4.25,1.58,-3.05],to:[4.43,1.49,-2.8],aim:[-.64,1.16,1.01],fov:33,move:'push'},
      acts:[{who:'logi',at:'astun.logi',do:'hop',t:4.56},{who:'logi',at:'astun.logi',do:'point',t:4.65,toward:'astun.shape'},
        {who:'gummi',at:'astun.pad',do:'talk',t:4.9,dur:2.8}],
      lines:[{t:4.9,cue:'s06-end-1',who:'gummi',via:'room',hold:2.8,is:'Sástu þetta, Logi? Brekkuskotta missti rófu!',en:'Did you see that, Logi? Brekkuskotta dropped a turnip!'}],
      cues:[{at:4.6,cue:'boots',gain:.48},{at:5.08,cue:'thunk',gain:.44},{at:7.8,cue:'button'}]},
    {t0:8.5,dur:1.5,cam:{kind:'insert',on:'astun.turnip',from:[.25,.31,-.94],to:[.14,.27,-.81],aim:[0,.14,0],fov:30,move:'push'},
      lines:[{t:8.9,cue:'s06-end-2',who:'arelia',via:'radio',hold:2.2,is:'Þá stöndum við vaktina. Í kvöld!',en:'Then we keep watch. Tonight!'}],
      cues:[{at:8.68,cue:'key',gain:.28}]},
    {t0:10,dur:2,cam:{kind:'close',on:'astun.aron',from:[-.44,1.05,1.96],aim:[0,.95,0],fov:37,move:'hold'},
      acts:[{who:'aron',at:'astun.aron',do:'hero',t:10,dur:2,face:'set'},{who:'aron',at:'astun.aron',do:'nod',t:11.12,dur:.43}],
      cues:[{at:11.55,cue:'paper',gain:.65}]},
  ],
}
