import type { Cutscene } from '../cutscene'
import { neonNight } from './neon-night-set'
import type { SceneBed } from '../scene-cues'

// "Í fyrra": last winter's Neonnóttin, the first half of the saga's cold open
// (story.md section 4, chapter 1). Twenty seconds from black to the pedal.
export const iFyrra:Cutscene={
  id:'i-fyrra',
  title:{is:'Í fyrra',en:'Last winter'},
  stamp:'neon',
  site:'hall',
  world:{light:'aurora',winter:true},
  total:20,
  cast:['aron','joi','arelia','sigurvins','betty','car','grid'],
  handoff:{vehicle:'cx30',mark:'hall.exit',speed:12,liveAt:19.2},
  shots:[
    // 1. Up the valley from the sea. Ten places, ten colours.
    {t0:0,dur:3.5,in:{black:.8,fade:.6},
      cam:{kind:'drone',on:'road.north',from:[-34,46,-70],via:[[-16,36,-12]],to:[8,24,62],aim:[-70,250,700],aimTo:[-100,44,700],
        fov:44,fovTo:40,move:'track',ease:'inOut'},
      lines:[{t:1.0,cue:'i-fyrra-arelia-1',who:'arelia',via:'over',is:'Í fyrravetur ...',en:'Last winter ...',hold:1.9}],
      cues:[{at:.1,cue:'hiss',until:1.3,gain:.5},{at:1.2,cue:'ident',gain:.8}]},
    // 2. From the whole grid to the Massey that starts the next shot.
    // Land the orange plug on the lower right, clear of the waving crowd.
    {t0:3.5,dur:4,
      cam:{kind:'wide',on:'hall.yard',from:[-1,9,22],to:[-6,1.55,10.2],aim:[1,6,-17],aimTo:[8.5,3.8,-14],fov:43,fovTo:35,move:'crane',ease:'out'},
      lines:[{t:4.3,cue:'i-fyrra-sigurvins-1',who:'sigurvins',via:'radio',is:'Útvarp Sandur! Þetta er Neonnóttin!',en:'Radio Sandur! This is the Neon Night!',hold:2.7}],
      cues:[{at:3.5,cue:'cheer',until:11,gain:.9},{at:4.1,cue:'key'},
        // The first starter turns before the cut to it.
        {at:7.13,cue:'start',pos:[-689,37,-751],pitch:.62,gain:.7,until:15.4}]},
    // 3. Along the bumpers while the engines wake one by one.
    {t0:7.5,dur:3.5,
      cam:{kind:'car',on:'hall.yard',from:[11.4,.42,2.2],via:[[4,.42,2.4],[-4.2,.42,2.6]],to:[-12.1,.62,1.3],aim:[7.6,.8,-3.6],aimTo:[-8.2,.95,-3.4],fov:43,move:'track',ease:'inOut'},
      acts:[{who:'grid',at:'hall.yard',t:7.55,dur:1.6,do:'ignite'},{who:'car',at:'hall.grid.saga',t:9.2,do:'ignite'}],
      // Each catches on the frame its lamps come on, .42 s after its starter.
      cues:[{at:7.53,cue:'start',pos:[-689,37,-755.5],pitch:.9,gain:.7,until:15.4},
        {at:7.93,cue:'start',pos:[-689,37,-760],pitch:1.1,gain:.7,until:15.4},{at:8.33,cue:'start',pos:[-689,37,-764],pitch:1.25,gain:.7,until:15.4},
        {at:8.78,cue:'start',pos:[-689,37,-769],pitch:1,gain:.8,until:15.5}]},
    // 4. Through the windscreen: one of them is racing already.
    {t0:11,dur:2.4,props:['cabin'],
      cam:{kind:'close',on:'hall.grid.saga',from:[.05,1.2,1.92],to:[.03,1.2,1.8],aim:[.0,1.2,-.05],fov:31,move:'push',ease:'linear'},
      acts:[
        {who:'joi',at:'hall.grid.saga',t:11,do:'sit'},
        {who:'aron',at:'hall.grid.saga',t:11,do:'sit',face:'set'},
        {who:'joi',at:'hall.grid.saga',t:11.35,dur:1.2,do:'glance',toward:'aron'},
        {who:'joi',at:'hall.grid.saga',t:12.05,dur:.25,do:'wink',toward:'aron'},
        {who:'aron',at:'hall.grid.saga',t:11.95,dur:.55,do:'glance',toward:'joi'},
        {who:'aron',at:'hall.grid.saga',t:12.65,do:'nod',tapBy:'aron',face:'set'},
      ],
      cues:[{at:12.65,cue:'jacket',gain:.3}]},
    // 5. Over their shoulders: what they are both looking at.
    {t0:13.4,dur:1.3,props:['cabin'],
      cam:{kind:'over',on:'hall.grid.saga',from:[.38,1.245,-.98],to:[.37,1.245,-.9],aim:[-1.9,1.32,6],fov:38,move:'push',ease:'linear'},
      acts:[
        // The first of five: two fingers off the wheel, and her flag answers.
        {who:'joi',at:'hall.grid.saga',t:13.4,dur:.6,do:'greet',toward:'betty'},
        {who:'betty',at:'hall.flag',t:13.9,dur:.3,do:'arm',toward:'joi'},
      ],
      lines:[{t:13.4,cue:'i-fyrra-betty-1',who:'betty',via:'room',is:'Viðbúnir ... tilbúnir ...',en:'Ready ... steady ...',hold:1.6}]},
    // 6. The flag.
    {t0:14.7,dur:1.4,
      cam:{kind:'insert',on:'hall.flag',from:[-.56,1.48,-4.53],to:[-.56,1.45,-4.41],aim:[-.62,3.21,6],aimTo:[-1.47,.91,6],fov:37,move:'tilt',ease:'inOut'},
      acts:[{who:'betty',at:'hall.flag',t:15.0,do:'drop'},{who:'car',at:'hall.grid.saga',t:15.35,do:'launch'}],
      lines:[{t:15.0,cue:'i-fyrra-betty-2',who:'betty',via:'room',is:'NÚ!',en:'GO!',hold:1}],
      cues:[{at:15.02,cue:'cloth'},{at:15.35,cue:'launch',gain:1.7,until:20}]},
    // 7. Away, and the lens becomes the chase camera.
    {t0:16.1,dur:3.9,
      cam:{kind:'car',on:'car',from:[-2.1,1.0,-5],aim:[1.2,1.15,4],fov:46,move:'chase',ease:'inOut'},
      cues:[{at:16.1,cue:'cheer',until:18,gain:1.3}]},
  ],
}

// The song of the night, heard through the wall of the hall until the flag.
export const iFyrraBed:SceneBed={name:'neon',steps:[
  {t:0,level:0,wall:900,lag:.01},{t:1.2,level:.5,wall:1800,lag:.5},{t:3.5,level:.62,wall:2600,lag:.3},
  {t:7.5,level:.42,wall:700,lag:.4},{t:11,level:.36,wall:320,lag:.08},{t:14.6,level:.16,wall:320,lag:.1},
  {t:15.02,level:1,wall:16000,lag:.04},{t:18.8,level:.85,wall:16000,lag:.4},
]}

// What became of it, in five seconds of black: the name of the night as a sign
// nobody has lit, and then the spring the saga is told from. They are shots 6
// and 7 of "Myrkrið" and cover the drive to the next world until it is built.
// The station is off the air here, so the host says nothing and nothing plays.
export const yearTurns:Cutscene={
  id:'year-turns',
  title:{is:'Neonnóttin',en:'The Neon Night'},
  stamp:'neon',
  site:'hall',
  world:{light:'aurora',winter:true},
  total:5.5,
  cast:['car'],
  handoff:{vehicle:'cx30',mark:'hall.exit',speed:12,liveAt:5.5},
  open:0,
  shots:[
    {t0:0,dur:3.5,out:'fade',card:{stamp:'neon',is:'Neonnóttin',en:'The Neon Night',unlit:true},
      lines:[{t:.9,cue:'s01-myrkrid-1',who:'arelia',via:'over',is:'Engin ljós. Engin Neonnótt.',en:'No lights. No Neon Night.',hold:2.2}],
      cam:{kind:'card',on:'hall.yard',from:[0,3,20],aim:[0,3,-14],fov:44,move:'hold'},cues:[{at:.5,cue:'buzz',until:2.55}]},
    {t0:3.5,dur:2,card:{stamp:'sun',is:'Vorið eftir',en:'The spring after',say:{cue:'title-vorid-eftir',who:'arelia'}},
      cam:{kind:'card',on:'hall.yard',from:[0,3,20],aim:[0,3,-14],fov:44,move:'hold'}},
  ],
}
// Nothing under the dead sign; the spring comes in with its own card.
export const yearTurnsBed:SceneBed={name:'spring',steps:[{t:0,level:0,wall:900,lag:.01},{t:3.4,level:.75,wall:6000,lag:.35}]}
export const iFyrraSet=neonNight
