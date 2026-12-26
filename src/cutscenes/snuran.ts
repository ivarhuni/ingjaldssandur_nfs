import type { Cutscene } from '../cutscene'

export const snuran:Cutscene={
  id:'s04-end',title:{is:'Snúran',en:'The Washing Line'},stamp:'net',site:'saebol',
  world:{light:'aurora',winter:false},total:12,open:0,cast:['betty','siggi','halla','kolla','car'],
  handoff:{vehicle:'rover',mark:'saebol.rover',speed:6,liveAt:12},
  shots:[
    {t0:0,dur:3,
      cam:{kind:'wide',on:'saebol.stoop',from:[2.25,1.32,7.48],aim:[-.48,2.66,-.8],fov:55,move:'hold'},
      acts:[{who:'betty',at:'saebol.stoop',t:0,do:'folded',dur:2.9},{who:'betty',at:'saebol.stoop',t:.35,do:'smile',dur:1.9}],
      lines:[{t:.3,who:'betty',via:'room',cue:'s04-end-1',is:'Markið verður hjá mér. Líka þegar snjóar.',en:'The finish will be at my place. Even when it snows.',hold:2.66}],
      cues:[{at:0,cue:'hum',until:3,gain:.3},{at:0,cue:'surf',until:10,gain:.55}]},
    {t0:3,dur:3.5,out:'dissolve',
      cam:{kind:'insert',on:'saebol.wash',from:[0,2.53,-4.34],aim:[0,2.36,0],fov:30,move:'hold'},
      lines:[{t:3.3,who:'betty',via:'room',cue:'s04-end-2',is:'Heyrðu! Hvað varð um sængurverið mitt?',en:'Wait! What happened to my duvet cover?',hold:2.8}],
      cues:[{at:3,cue:'gust',until:6.35,gain:.42},{at:3.72,cue:'tick',gain:.52}]},
    {t0:6.5,dur:3.5,
      cam:{kind:'wide',on:'saebol.strand',from:[0,1.38,0],aim:[-4,1,120],aimTo:[4,1,120],fov:25,move:'pan',ease:'linear'},
      acts:[{who:'kolla',at:'saebol.strand',t:6.5,do:'trot'}],
      cues:[{at:6.71,cue:'bell',gain:.63},{at:7,cue:'ghost',pos:[-962,1,-2720],gain:.65}]},
    {t0:10,dur:2,
      cam:{kind:'wide',on:'saebol.pot',from:[.1,1.06,-2.75],aim:[0,.95,0],fov:50,move:'hold'},
      acts:[{who:'halla',at:'saebol.halla',t:10,do:'look',toward:'saebol.strand'},{who:'siggi',at:'saebol.siggi',t:10,do:'look',toward:'saebol.strand'}],
      cues:[{at:10.34,cue:'plip'},{at:10.64,cue:'plip',pitch:.75},{at:10.9,cue:'button'}]},
  ],
}
