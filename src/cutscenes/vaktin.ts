import type { Cutscene } from '../cutscene'
import type { SceneBed } from '../scene-cues'
import { beside } from './marks-a5'
export { vaktinSet } from './set-a5-airstrip'

// "Vaktin": the stake-out that opens The Ghost, part two. One car, two people,
// fog, and a radio nobody has remembered to hang up. The first of the two jokes
// of its kind in the game: a silence, a sound, two fingers.
const at=(right:number,ahead:number,high=1):readonly [number,number,number]=>{
  const {x,z}=beside('astun.vaktin',right,ahead)
  return [+x.toFixed(1),19+high,+z.toFixed(1)]
}
const lancer=at(21.5,35), boot=at(0,-2.2), wheel=at(-.8,-1.4,.2)
const here='astun.vaktin'
export const vaktin:Cutscene={
  id:'s07-open',
  title:{is:'Vaktin',en:'The Watch'},
  stamp:'net',
  site:'astun',
  world:{light:'nightFog',winter:false},
  total:44,
  cast:['aron','joi','arelia','una','brodir','betty','kolla','car','rival'],
  handoff:{vehicle:'cx30',mark:'astun.vaktin.ut',speed:6,liveAt:43.2},
  shots:[
    // Wind and surf before there is anything to see.
    {t0:0,dur:.6,in:{black:.6,fade:0},
      cam:{kind:'wide',on:here,from:[2.9,1.15,-9],aim:[1.15,1.3,3],fov:43,move:'hold'},
      cues:[{at:0,cue:'wind',until:17.1,gain:.62},{at:0,cue:'surf',until:17.1,gain:.4},{at:.1,cue:'lurk',until:16.6,gain:.68}]},
    {t0:.6,dur:2.6,card:{stamp:'net',is:'Draugurinn: Gildran',en:'The Ghost: The Trap',say:{cue:'s07-open-1',who:'arelia'},shield:true},
      cam:{kind:'card',on:here,from:[2.9,1.15,-9],aim:[1.15,1.3,3],fov:43,move:'hold'},
      lines:[{t:.75,cue:'s07-open-1',who:'arelia',via:'over',is:'Draugurinn, annar hluti: Gildran.',en:'The Ghost, part two: The Trap.',hold:2.4}]},
    // 1. A red car hidden under a handful of hay, and out of it, small, a voice.
    {t0:3.2,dur:2.7,
      cam:{kind:'wide',on:here,from:[2.9,1.15,-9],to:[2.6,1.12,-8.3],aim:[1.15,1.3,3],fov:43,move:'push',ease:'linear'},
      lines:[{t:4.2,cue:'vaktin-una-1',who:'una',via:'radio',is:'Var baunasúpan góð, Jói minn?',en:'Was the pea soup good, Jói dear?',hold:2.2}]},
    // 2. Three bowls, stacked on the talk key.
    {t0:5.9,dur:2.45,props:['cabin'],
      cam:{kind:'close',on:'car',from:[.03,1.38,1.98],aim:[0,1.1,0],fov:37,move:'hold'},
      acts:[
        {who:'joi',at:here,t:5.9,do:'sit'},
        {who:'aron',at:here,t:5.9,do:'sit',face:'closed'},
        {who:'aron',at:here,t:5.9,dur:19.4,do:'torch'},
        {who:'joi',at:here,t:6.05,dur:.55,do:'nod'},
        {who:'joi',at:here,t:7.0,dur:.8,do:'brows'},
        {who:'aron',at:here,t:7.3,dur:1.1,do:'sideEye',toward:'joi'},
      ],
      lines:[{t:6.6,cue:'vaktin-una-2',who:'una',via:'radio',is:'Þrjár skálar! Geri aðrir betur!',en:'Three bowls! Beat that!',hold:2}],
      cues:[{at:5.97,cue:'spoon',gain:.7,room:'cabin'}]},
    // And where they went. Two pats, like a man with a good horse.
    {t0:8.35,dur:1.15,props:['cabin','belly'],
      cam:{kind:'insert',on:'car',from:[-.2,1.59,.83],to:[-.21,1.57,.78],aim:[-.36,1.06,-.02],fov:52,move:'push',ease:'linear'},
      acts:[{who:'joi',at:here,t:8.35,dur:.9,do:'pat'}],
      cues:[{at:8.76,cue:'jacket',gain:.4,room:'cabin'},{at:9.14,cue:'jacket',gain:.4,room:'cabin'}]},
    // 3. Fair play: the lid is ajar, the sack moves by itself, and one bell.
    {t0:9.5,dur:3.5,
      cam:{kind:'insert',on:'car',from:[1.05,.66,-4.55],to:[.92,.66,-4.4],aim:[.02,.83,-2.15],fov:30,move:'push',ease:'linear'},
      cues:[{at:11.4,cue:'bell',gain:.032,pos:boot},{at:11.4,cue:'cloth',gain:.12,pos:boot}]},
    // 4. What they have been staring at for three hours.
    {t0:13,dur:4,props:['cabin'],
      cam:{kind:'over',on:'car',from:[.1,1.34,-1.24],aim:[1.9,.35,12],fov:46,move:'hold'},
      lines:[{t:13.2,cue:'vaktin-mummi-1',who:'brodir',via:'radio',is:'Sérðu nokkuð, Jói? Logi er búinn að loka augunum.',en:'See anything, Jói? Logi has shut his eyes already.',hold:3.5}],
      cues:[{at:13.86,cue:'torch',gain:.35,pos:lancer},{at:14.5,cue:'torch',gain:.35,pos:lancer},{at:15.16,cue:'torch',gain:.35,pos:lancer},{at:15.96,cue:'torch',gain:.35,pos:lancer}]},
    // 5 to 7. One shot. Nothing, then the sound, then nothing, then the eyes.
    {t0:17,dur:8.5,props:['cabin'],still:[18.2,21.3],
      cam:{kind:'close',on:'car',from:[.03,1.38,1.98],aim:[0,1.1,0],fov:37,move:'hold'},
      acts:[
        {who:'joi',at:here,t:18.2,dur:3.1,do:'still'},
        {who:'aron',at:here,t:18.2,dur:3.1,do:'still',face:'closed'},
        {who:'aron',at:here,t:21.3,dur:1.5,do:'sideEye',toward:'joi'},
        {who:'joi',at:here,t:22.1,dur:1.7,do:'sideEye',toward:'aron'},
        {who:'aron',at:here,t:23,dur:1.7,do:'accuse',toward:'joi',tapBy:'aron',window:[21.3,24.5],face:'set'},
        {who:'joi',at:here,t:24,dur:.8,do:'accuse',toward:'aron',tapBy:'joi',window:[21.3,24.5]},
        // Who, him? It also keeps his eyes open for the picture.
        {who:'joi',at:here,t:24.2,dur:1.3,do:'brows'},
      ],
      cues:[{at:17,cue:'hush',until:18.2},{at:18.2,cue:'reed',take:1,room:'cabin',gain:.45},
        // Nothing else moves until somebody's eyes do.
        {at:21.3,cue:'wind',until:44,gain:.62},{at:21.3,cue:'surf',until:44,gain:.4},{at:23.1,cue:'jacket',gain:.22,room:'cabin'},{at:24.1,cue:'jacket',gain:.22,room:'cabin'}]},
    // 7 and 8. Fresh air. Nobody looks round.
    {t0:25.5,dur:7,props:['heads'],
      cam:{kind:'two',on:'car',from:[-.12,1.7,2.95],aim:[-.2,1.3,0],fov:37,move:'hold'},
      acts:[
        {who:'aron',at:here,t:25.5,dur:5.65,do:'leanOut',face:'oh'},
        {who:'joi',at:here,t:25.56,dur:5.6,do:'leanOut'},
        {who:'aron',at:here,t:27.9,do:'brows',face:'closed'},
        {who:'joi',at:here,t:27.95,do:'brows'},
        {who:'joi',at:here,t:30.55,dur:.75,do:'glance',toward:'aron'},
        {who:'aron',at:here,t:30.7,dur:.65,do:'glance',toward:'joi',face:'oh'},
      ],
      lines:[{t:27.7,cue:'vaktin-betty-1',who:'betty',via:'radio',is:'Halló, Brekka? Sæból hér.',en:'Hello, Brekka? Sæból here.',hold:1.7},
        {t:29.6,cue:'vaktin-betty-2',who:'betty',via:'radio',is:'Var þetta draugurinn að ýlfra?',en:'Was that the ghost howling?',hold:2}],
      cues:[{at:25.5,cue:'windows',gain:.9},{at:27,cue:'creak',gain:.3,pos:boot},{at:28.66,cue:'plip',gain:.12,pos:boot},{at:29.1,cue:'bell',gain:.06,pos:boot},{at:31.6,cue:'button',gain:.5}]},
    // 9. Three notes, and then what they were waiting for, between the wheel and the wing mirror.
    {t0:32.5,dur:5.5,props:['cabin'],
      cam:{kind:'pov',on:'car',from:[.1,1.34,-1.24],to:[.12,1.31,-.42],aim:[1.9,.35,12],aimTo:[1.1,.75,14],fov:46,fovTo:27,move:'push',ease:'inOut'},
      acts:[
        {who:'aron',at:here,t:33.1,dur:.9,do:'glance',toward:'joi'},
        {who:'aron',at:here,t:34.75,dur:2.8,do:'glance',toward:'kolla',face:'oh'},
        {who:'joi',at:here,t:35,dur:2.6,do:'glance',toward:'kolla'},
        {who:'kolla',at:here,t:34.6,dur:3,do:'trot'},
      ],
      lines:[{t:35.8,cue:'vaktin-mummi-2',who:'brodir',via:'radio',is:'ÞARNA ER HANN! Af stað, Jói!',en:'THERE IT IS! Go, Jói!',hold:1.9}],
      cues:[{at:32.8,cue:'ghost',pos:at(-60,25,6),gain:.58},{at:32.8,cue:'buzz',until:34.6,gain:.25},{at:34.8,cue:'bell',gain:.3,pos:at(-9,26)},{at:35.4,cue:'bell',gain:.3,pos:at(-4,26),take:2},
        {at:36,cue:'bell',gain:.3,pos:at(1,27),take:3},{at:36.6,cue:'bell',gain:.28,pos:at(7,27)},{at:35.3,cue:'beep',pos:lancer,gain:.75}]},
    // 10. The key, two suns in the fog, and gravel.
    {t0:38,dur:.8,props:['cabin','key'],
      cam:{kind:'insert',on:'car',from:[.03,.98,.12],aim:[-.23,.83,.44],fov:44,move:'hold'},
      acts:[{who:'joi',at:here,t:38,dur:.45,do:'key'},{who:'car',at:here,t:38.36,do:'ignite'}],
      cues:[{at:38.36,cue:'start',until:40.3}]},
    {t0:38.8,dur:1.3,
      cam:{kind:'low',on:'car',from:[2.15,.5,6.3],to:[2.05,.48,5.9],aim:[-.25,.86,0],fov:43,move:'push',ease:'linear'},
      lines:[{t:39.2,cue:'s07-open-8',who:'arelia',via:'radio',is:'Brekka kallar! Á eftir honum!',en:'Brekka calling! After it!',hold:1.9}],
      cues:[{at:38.8,cue:'chase',until:44}]},
    {t0:40.1,dur:3.9,
      cam:{kind:'car',on:'car',from:[2.05,.62,-4.75],to:[1.5,1.75,-6.4],aim:[-.3,.86,.4],aimTo:[0,1.1,5],fov:43,fovTo:50,move:'push',ease:'inOut'},
      acts:[{who:'car',at:here,t:40.12,do:'launch'}],
      cues:[{at:40.12,cue:'launch',until:44},{at:40.3,cue:'crunch',pos:wheel},{at:40.8,cue:'thump',pos:boot,gain:.9}]},
  ],
}

// "Something is out there" carries the watch, so the bed is only the night
// itself. It steps right back for the silence and what comes after it.
export const vaktinBed:SceneBed={name:'night',steps:[
  {t:0,level:0,wall:900,lag:.01},{t:.4,level:.5,wall:1500,lag:.8},{t:16.4,level:.5,wall:1500,lag:.1},{t:17,level:.12,wall:700,lag:.1},
  {t:21.3,level:.3,wall:1100,lag:.6},{t:25.5,level:.42,wall:1500,lag:.4},{t:32.4,level:.2,wall:900,lag:.4},{t:38,level:0,wall:1500,lag:.2},
]}