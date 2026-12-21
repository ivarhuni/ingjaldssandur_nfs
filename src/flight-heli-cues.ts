import { tr } from './i18n'

// Þyrlubjörgun's spoken cues, in Neon's words (.studio/t3/story/missions/heli/
// text.md), with the moment each one plays (spec heli 9.3). Data only: the
// director in flight-voice.ts decides when a line may start. Rows 0 and 1 are
// the two intro lines, so a line still playing when the pedal starts the
// flight is the same clip and carries on.
//
// when.at is a mark index on the heli route (src/flight-routes.ts): 1 to 4
// the strip and sea rings, 5 and 6 the beach search and wheel, 7 to 11 the
// carry, 12 Gummi's pad, 13 to 18 the river, 19 and 20 the lamb, 21 Kolla at
// Brekka, 22 and 23 the gold lap and 24 the pad at Brekka.
export type HeliTrigger=
  | {on:'intro',line:number}
  | {on:'liftoff'|'gate'|'idle'|'press'|'auto'}
  | {on:'target'|'prompt'|'passed'|'begin',at:number}
  | {on:'progress',at:number,from:number}
  | {on:'since',at:number,after:number}
  | {on:'pull',n:number,job:string}
  | {on:'outro',after:number}
// intro and outro are in person; prompt lines belong to the job asked for;
// counts answer a tap and may cut in; cheers, nudges and flavour are dropped
// when they cannot start within 1.5 s; beats and instructions wait their turn.
export type HeliCueKind='intro'|'instruction'|'prompt'|'auto'|'beat'|'count'|'cheer'|'nudge'|'flavour'|'outro'
export type HeliCue={
  id:string,speaker:'gummi'|'arelia',is:string,en:string,radio:boolean,kind:HeliCueKind,
  tier:'M'|'S',max:number,when:HeliTrigger,legs?:readonly [number,number],pause?:number,
}

export const heliCues:readonly HeliCue[]=[
  {id:'host-heli-1',speaker:'gummi',is:'Aron Máni og Jói! Hjólið datt af Masseynum og rúllaði niður í fjöru!',en:'Aron Máni and Jói! The wheel fell off my Massey and rolled to the beach!',
    radio:false,kind:'intro',tier:'M',max:5,when:{on:'intro',line:0}},
  {id:'host-heli-2',speaker:'gummi',is:'Sækið það á þyrlunni! Haldið inni og upp, upp, upp!',en:'Fetch it in the helicopter! Hold down and up, up, up!',
    radio:false,kind:'intro',tier:'M',max:4,when:{on:'intro',line:1},legs:[0,0]},
  {id:'heli-liftoff',speaker:'gummi',is:'Vá, þið fljúgið!',en:'Whoa, you’re flying!',
    radio:true,kind:'beat',tier:'M',max:2,when:{on:'liftoff'}},
  {id:'heli-gate',speaker:'gummi',is:'Í gegnum hringina! Þeir gefa hraða!',en:'Through the rings! They give you speed!',
    radio:true,kind:'instruction',tier:'M',max:3,when:{on:'target',at:1},legs:[1,4]},
  {id:'heli-yay-1',speaker:'gummi',is:'Jibbí!',en:'Yippee!',
    radio:true,kind:'cheer',tier:'M',max:1.5,when:{on:'gate'}},
  {id:'heli-yay-2',speaker:'gummi',is:'Beint í gegn!',en:'Bullseye!',
    radio:true,kind:'cheer',tier:'M',max:1.5,when:{on:'gate'}},
  {id:'heli-yay-3',speaker:'gummi',is:'Vel flogið!',en:'Great flying!',
    radio:true,kind:'cheer',tier:'S',max:1.5,when:{on:'gate'}},
  {id:'heli-pedal-1',speaker:'gummi',is:'Haldið inni til að fljúga!',en:'Hold down to fly!',
    radio:true,kind:'nudge',tier:'M',max:2,when:{on:'idle'}},
  {id:'heli-pedal-2',speaker:'gummi',is:'Áfram! Haldið inni!',en:'Keep going! Hold down!',
    radio:true,kind:'nudge',tier:'M',max:2,when:{on:'idle'}},
  {id:'heli-beach',speaker:'gummi',is:'Þarna er fjaran! Hjólið mitt er í sandinum.',en:'There’s the beach! My wheel is in the sand.',
    radio:true,kind:'instruction',tier:'M',max:3.5,when:{on:'passed',at:4}},
  {id:'heli-lamp',speaker:'gummi',is:'Kveikið á ljósinu! Ýtið á stóra takkann!',en:'Light on! Press the big button!',
    radio:true,kind:'prompt',tier:'M',max:3,when:{on:'prompt',at:5}},
  {id:'heli-press-1',speaker:'gummi',is:'Stóri takkinn, einu sinni!',en:'The big button, once!',
    radio:true,kind:'prompt',tier:'M',max:2,when:{on:'press'}},
  {id:'heli-auto',speaker:'gummi',is:'Við gerum þetta saman! Og … núna!',en:'Let’s do it together! And … now!',
    radio:true,kind:'auto',tier:'M',max:3,when:{on:'auto'}},
  {id:'heli-puffin',speaker:'gummi',is:'Nei, þetta er ekki hjól! Þetta er lundi!',en:'Hey, that’s not a wheel! That’s a puffin!',
    radio:true,kind:'flavour',tier:'S',max:3,when:{on:'progress',at:5,from:.35}},
  {id:'heli-found-wheel',speaker:'gummi',is:'Þarna er það! Hjólið mitt!',en:'There it is! My wheel!',
    radio:true,kind:'beat',tier:'M',max:2,when:{on:'progress',at:5,from:.85}},
  {id:'heli-winch-wheel',speaker:'gummi',is:'Krókurinn er á! Ýtið þrisvar og hífið!',en:'Hook’s on! Press three times to winch!',
    radio:true,kind:'prompt',tier:'M',max:3,when:{on:'prompt',at:6}},
  {id:'heli-one',speaker:'gummi',is:'Einn!',en:'One!',
    radio:true,kind:'count',tier:'M',max:0.9,when:{on:'pull',n:1,job:'lift'}},
  {id:'heli-two',speaker:'gummi',is:'Tveir!',en:'Two!',
    radio:true,kind:'count',tier:'M',max:0.9,when:{on:'pull',n:2,job:'lift'}},
  {id:'heli-three',speaker:'gummi',is:'Þrír! Og upp!',en:'Three! And up!',
    radio:true,kind:'count',tier:'M',max:1.5,when:{on:'pull',n:3,job:'lift'}},
  {id:'heli-carry-wheel',speaker:'gummi',is:'Komið með það til mín! Eltið hringina!',en:'Bring it back to me! Follow the rings!',
    radio:true,kind:'instruction',tier:'M',max:3,when:{on:'target',at:7},legs:[7,11]},
  {id:'heli-swing',speaker:'gummi',is:'Sjáið hvað það sveiflast!',en:'Look at it swing!',
    radio:true,kind:'flavour',tier:'S',max:2,when:{on:'passed',at:8}},
  {id:'heli-wave',speaker:'gummi',is:'Ég sé ykkur! Ég er við gullna ljósið!',en:'I see you! I’m by the golden light!',
    radio:true,kind:'flavour',tier:'S',max:3,when:{on:'passed',at:11}},
  {id:'heli-lower-wheel',speaker:'gummi',is:'Varlega niður! Ýtið á takkann!',en:'Gently down! Press the button!',
    radio:true,kind:'prompt',tier:'M',max:2.5,when:{on:'prompt',at:12}},
  {id:'heli-wheel-down',speaker:'gummi',is:'Komið! Horfið nú á!',en:'Got it! Now watch!',
    radio:true,kind:'flavour',tier:'S',max:2.5,when:{on:'progress',at:12,from:.7}},
  {id:'heli-tractor',speaker:'gummi',is:'Hann fer í gang! Takk, kappar!',en:'The Massey’s running! Thanks, champs!',
    radio:true,kind:'beat',tier:'M',max:3,when:{on:'since',at:12,after:.3}},
  {id:'heli-lamb-call',speaker:'arelia',is:'Lambið hennar Kollu er fast úti í Ánni! Getið þið sótt það?',en:'Kolla’s lamb is stuck out in Áin! Can you fetch it?',
    radio:true,kind:'instruction',tier:'M',max:4.5,when:{on:'since',at:12,after:2.5}},
  {id:'heli-river',speaker:'gummi',is:'Fylgið Ánni og fljúgið lágt!',en:'Follow Áin and fly low!',
    radio:true,kind:'instruction',tier:'M',max:2.5,when:{on:'since',at:12,after:2.6},legs:[13,18]},
  {id:'heli-spray',speaker:'gummi',is:'Sjáið vatnið þyrlast!',en:'Look at the water swirl!',
    radio:true,kind:'flavour',tier:'S',max:2,when:{on:'passed',at:15}},
  {id:'heli-lamp-lamb',speaker:'arelia',is:'Það er hérna! Kveikið á ljósinu!',en:'It’s right here! Light on!',
    radio:true,kind:'prompt',tier:'M',max:2.5,when:{on:'prompt',at:19}},
  {id:'heli-found-lamb',speaker:'arelia',is:'Þarna er litla skinnið!',en:'There’s the little dear!',
    radio:true,kind:'beat',tier:'M',max:2,when:{on:'progress',at:19,from:.85}},
  {id:'heli-winch-lamb',speaker:'arelia',is:'Karfan er komin. Ýtið þrisvar, varlega!',en:'The basket’s down. Press three times, gently!',
    radio:true,kind:'prompt',tier:'M',max:3,when:{on:'prompt',at:20}},
  {id:'heli-carry-lamb',speaker:'arelia',is:'Upp að Brekku! Kolla bíður við ljósið.',en:'Up to Brekka! Kolla’s waiting by the light.',
    radio:true,kind:'instruction',tier:'M',max:3,when:{on:'target',at:21}},
  {id:'heli-lower-lamb',speaker:'arelia',is:'Niður til mömmu! Ýtið á takkann!',en:'Down to mum! Press the button!',
    radio:true,kind:'prompt',tier:'M',max:2.5,when:{on:'prompt',at:21}},
  {id:'heli-reunion',speaker:'arelia',is:'Kolla fékk lambið sitt! Takk, elsku Aron Máni og Jói!',en:'Kolla has her lamb back! Thank you, Aron Máni and Jói!',
    radio:true,kind:'beat',tier:'M',max:4,when:{on:'since',at:21,after:.5}},
  {id:'heli-lap',speaker:'gummi',is:'Sigurhringur! Í gegnum gullhringina!',en:'Victory lap! Through the gold rings!',
    radio:true,kind:'instruction',tier:'M',max:3,when:{on:'since',at:21,after:.6},legs:[22,23],pause:1},
  {id:'heli-land',speaker:'gummi',is:'Lendið á pallinum! Ýtið á takkann!',en:'Land on the pad! Press the button!',
    radio:true,kind:'prompt',tier:'M',max:2.5,when:{on:'prompt',at:24}},
  {id:'heli-countdown',speaker:'gummi',is:'Þrír … tveir … einn … lent!',en:'Three … two … one … landed!',
    radio:true,kind:'count',tier:'M',max:3.6,when:{on:'begin',at:24}},
  {id:'host-heli-outro-1',speaker:'gummi',is:'Þið björguðuð hjólinu og lambinu hennar Kollu! Besta björgunarsveitin í dalnum!',en:'You rescued the wheel and Kolla’s lamb! The best rescue team in the valley!',
    radio:false,kind:'outro',tier:'M',max:6,when:{on:'outro',after:2}},
]

export const heliCueIndex=(id:string)=>heliCues.findIndex(c=>c.id===id)
// The recording for a director index, during the flight and its finisher.
export const heliVoiceId=(index:number)=>heliCues[index]?.id
export const heliRadio=(index:number)=>heliCues[index]?.radio===true
export const heliCaption=(cue:HeliCue)=>tr(cue.en,cue.is)

// The finish screen's line under the title, and the sticker's name.
export const heliSummary=()=>tr('The wheel and the lamb are home!','Hjólið og lambið eru komin heim!')
export const heliSticker=()=>tr('The rescue badge','Björgunarmerkið')
