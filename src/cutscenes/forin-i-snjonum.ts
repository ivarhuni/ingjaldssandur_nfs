import type { Cutscene } from '../cutscene'

export const forinISnjonum:Cutscene={
  id:'s08-end',title:{is:'Förin í snjónum',en:'Tracks in the Snow'},stamp:'snowflake',site:'hraun',total:12,
  world:{light:'aurora',winter:true},cast:['kolla','gauja','kristjan','halli','logi','car','rival'],open:0,
  handoff:{vehicle:'cx30',mark:'hraun.yard',speed:6,liveAt:12},
  shots:[
    {t0:0,dur:2.6,cam:{kind:'wide',on:'hraun.gate',from:[3.9,1.56,-8.62],aim:[.12,2.17,0],fov:55,move:'hold'},
      acts:[{who:'gauja',at:'hraun.gauja',t:.28,dur:1.7,do:'point',toward:'hraun.gate'}],
      cues:[{at:0,cue:'snowfall',gain:.4,until:12},{at:.05,cue:'glint',gain:.42}],lines:[{t:.3,cue:'s08-end-1',who:'gauja',via:'room',hold:2.2,
        is:'Sjáið þið! Nú er snjórinn fjólublár.',en:"Look at that! Now the snow is violet."}]},
    {t0:2.6,dur:5.2,cam:{kind:'wide',on:'hraun.slope',from:[1.8,1.08,-7.3],to:[6,1.1,-5.5],aim:[-3.3,.82,0],aimTo:[4.4,.79,-.5],move:'track',fov:50},
      acts:[{who:'kristjan',at:'hraun.plank',t:2.72,dur:1,do:'lean'},
        {who:'kristjan',at:'hraun.plank',t:3.2,dur:.74,do:'arm'},{who:'kolla',at:'hraun.slope',t:6.8,dur:1,do:'headUp'}],
      cues:[{at:3.15,cue:'creak'},{at:3.62,cue:'slide',until:6.48},{at:6.48,cue:'thump',gain:.68},{at:7.15,cue:'bleat',gain:.54}],
      lines:[{t:4.2,cue:'s08-end-2',who:'kristjan',via:'room',hold:3.9,
        is:'Fjórða hjólið, Aron! Annars fer hún bara í skaflinn.',en:"That fourth wheel, Aron! Or she just goes into the drift."}]},
    {t0:7.8,dur:2.6,cam:{kind:'insert',on:'hraun.tracks',from:[-.4,1.3,-5.8],to:[-.26,2.5,-5.4],aim:[.1,.05,1.6],aimTo:[.25,.48,11],fov:30,move:'tilt'},
      acts:[{who:'halli',at:'hraun.corolla',t:7.97,dur:.69,do:'turnTo',toward:'hraun.tracks'}],
      cues:[{at:7.8,cue:'wind',gain:.49,until:10.4}],lines:[{t:8.3,cue:'s08-end-3',who:'halli',via:'room',hold:1.6,
        is:'Þetta eru ekki mín för.',en:"Those are not my tracks."}]},
    {t0:10.4,dur:1.6,cam:{kind:'two',on:'hraun.drift',from:[1,1.02,-3.57],aim:[.55,.68,0],fov:43,move:'hold'},
      acts:[{who:'logi',at:'hraun.socks',t:10.63,dur:1.12,do:'lean'}],
      cues:[{at:10.57,cue:'cloth'},{at:10.9,cue:'button'},{at:11.05,cue:'boots-snow'}]},
  ],
}
