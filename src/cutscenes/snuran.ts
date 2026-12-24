import type { Cutscene } from '../cutscene'

/** The first shot stands this much longer than a glance: Bettý asks and answers. */
export const asked=3.4

export const snuran:Cutscene={
  id:'s04-end',title:{is:'Snúran',en:'The Washing Line'},stamp:'net',site:'saebol',
  world:{light:'aurora',winter:false},total:15.4,open:0,cast:['betty','siggi','halla','kolla','car'],
  handoff:{vehicle:'rover',mark:'saebol.rover',speed:6,liveAt:15.4},
  shots:[
    {t0:0,dur:6.4,
      cam:{kind:'wide',on:'saebol.stoop',from:[2.25,1.32,7.48],aim:[-.48,2.66,-.8],fov:55,move:'hold'},
      acts:[{who:'betty',at:'saebol.stoop',t:0,do:'folded',dur:6.3},{who:'betty',at:'saebol.stoop',t:3.6,do:'smile',dur:2.2}],
      lines:[{t:.4,who:'betty',via:'room',cue:'rubbish-outro-1',is:'Aron, ertu að benda á Sæból? Viltu hafa markið hjá mér?',en:'Aron, are you pointing at Sæból? Want the finish line at my place?',hold:3.22},
        {t:3.85,who:'betty',via:'room',cue:'rubbish-outro-2',is:'Já, ég verð hér. Líka þegar snjóar.',en:"Yes, I'll be here. Even when it snows.",hold:2.37}],
      cues:[{at:0,cue:'hum',until:6.4,gain:.3},{at:0,cue:'surf',until:13.4,gain:.55}]},
    {t0:6.4,dur:3.5,out:'dissolve',
      cam:{kind:'insert',on:'saebol.wash',from:[0,2.53,-4.34],aim:[0,2.36,0],fov:30,move:'hold'},
      lines:[{t:6.7,who:'betty',via:'room',cue:'s04-end-2',is:'Heyrðu! Hvað varð um sængurverið mitt?',en:'Wait! What happened to my duvet cover?',hold:2.8}],
      cues:[{at:6.4,cue:'gust',until:9.75,gain:.42},{at:7.12,cue:'tick',gain:.52}]},
    {t0:9.9,dur:3.5,
      cam:{kind:'wide',on:'saebol.strand',from:[0,1.38,0],aim:[-4,1,120],aimTo:[4,1,120],fov:25,move:'pan',ease:'linear'},
      acts:[{who:'kolla',at:'saebol.strand',t:9.9,do:'trot'}],
      cues:[{at:10.11,cue:'bell',gain:.63},{at:10.4,cue:'ghost',pos:[-962,1,-2720],gain:.65}]},
    {t0:13.4,dur:2,
      cam:{kind:'wide',on:'saebol.pot',from:[.1,1.06,-2.75],aim:[0,.95,0],fov:50,move:'hold'},
      acts:[{who:'halla',at:'saebol.halla',t:13.4,do:'look',toward:'saebol.strand'},{who:'siggi',at:'saebol.siggi',t:13.4,do:'look',toward:'saebol.strand'}],
      cues:[{at:13.74,cue:'plip'},{at:14.04,cue:'plip',pitch:.75},{at:14.3,cue:'button'}]},
  ],
}
