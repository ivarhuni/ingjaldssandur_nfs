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
// Brekka, 22 and 23 the lap and 24 the pad at Brekka.
export type HeliTrigger=
  | {on:'intro',line:number}
  | {on:'liftoff'}
  | {on:'target'|'prompt'|'passed'|'begin',at:number}
  | {on:'progress',at:number,from:number}
  | {on:'since',at:number,after:number}
  | {on:'pull',n:number,job:string}
  | {on:'outro',after:number}
// intro and outro are in person; prompt lines belong to the job asked for;
// counts answer a pull and may cut in; beats and instructions wait their turn.
// Nobody cheers, chats or nags: one line for a leg and one for a job.
export type HeliCueKind='intro'|'instruction'|'prompt'|'beat'|'count'|'outro'
export type HeliCue={
  id:string,speaker:'gummi'|'arelia',is:string,en:string,radio:boolean,kind:HeliCueKind,
  max:number,when:HeliTrigger,legs?:readonly [number,number],pause?:number,
}

export const heliCues:readonly HeliCue[]=[
  {id:'host-heli-1',speaker:'gummi',is:'Aron Máni og Jói! Hjólið datt af Masseynum og rúllaði niður í fjöru!',en:'Aron Máni and Jói! The wheel fell off my Massey and rolled to the beach!',
    radio:false,kind:'intro',max:5,when:{on:'intro',line:0}},
  {id:'host-heli-2',speaker:'gummi',is:'Sækið það á þyrlunni! Haldið inni og upp, upp, upp!',en:'Fetch it in the helicopter! Hold down and up, up, up!',
    radio:false,kind:'intro',max:4,when:{on:'intro',line:1},legs:[0,0]},
  {id:'heli-liftoff',speaker:'gummi',is:'Vá, þið fljúgið!',en:'Whoa, you’re flying!',
    radio:true,kind:'beat',max:2,when:{on:'liftoff'}},
  {id:'heli-gate',speaker:'gummi',is:'Í gegnum hringina!',en:'Through the rings!',
    radio:true,kind:'instruction',max:3,when:{on:'target',at:1},legs:[1,4]},
  {id:'heli-beach',speaker:'gummi',is:'Þarna er fjaran! Hjólið mitt er í sandinum.',en:'There’s the beach! My wheel is in the sand.',
    radio:true,kind:'instruction',max:3.5,when:{on:'passed',at:4}},
  {id:'heli-lamp',speaker:'gummi',is:'Kveikið á ljósinu! Ýtið á stóra takkann!',en:'Light on! Press the big button!',
    radio:true,kind:'prompt',max:3,when:{on:'prompt',at:5}},
  {id:'heli-found-wheel',speaker:'gummi',is:'Þarna er það! Hjólið mitt!',en:'There it is! My wheel!',
    radio:true,kind:'beat',max:2,when:{on:'progress',at:5,from:.85}},
  {id:'heli-winch-wheel',speaker:'gummi',is:'Krókurinn er á! Ýtið þrisvar og hífið!',en:'Hook’s on! Press three times to winch!',
    radio:true,kind:'prompt',max:3,when:{on:'prompt',at:6}},
  {id:'heli-one',speaker:'gummi',is:'Einn!',en:'One!',
    radio:true,kind:'count',max:0.9,when:{on:'pull',n:1,job:'lift'}},
  {id:'heli-two',speaker:'gummi',is:'Tveir!',en:'Two!',
    radio:true,kind:'count',max:0.9,when:{on:'pull',n:2,job:'lift'}},
  {id:'heli-three',speaker:'gummi',is:'Þrír! Og upp!',en:'Three! And up!',
    radio:true,kind:'count',max:1.5,when:{on:'pull',n:3,job:'lift'}},
  {id:'heli-carry-wheel',speaker:'gummi',is:'Komið með það til mín! Eltið hringina!',en:'Bring it back to me! Follow the rings!',
    radio:true,kind:'instruction',max:3,when:{on:'target',at:7},legs:[7,11]},
  {id:'heli-lower-wheel',speaker:'gummi',is:'Varlega niður! Ýtið á takkann!',en:'Gently down! Press the button!',
    radio:true,kind:'prompt',max:2.5,when:{on:'prompt',at:12}},
  {id:'heli-tractor',speaker:'gummi',is:'Hann fer í gang! Takk, kappar!',en:'The Massey’s running! Thanks, champs!',
    radio:true,kind:'beat',max:3,when:{on:'since',at:12,after:.3}},
  {id:'heli-lamb-call',speaker:'arelia',is:'Lambið hennar Kollu er fast úti í Ánni! Getið þið sótt það?',en:'Kolla’s lamb is stuck out in Áin! Can you fetch it?',
    radio:true,kind:'instruction',max:4.5,when:{on:'since',at:12,after:2.5},legs:[13,18]},
  {id:'heli-lamp-lamb',speaker:'arelia',is:'Það er hérna! Kveikið á ljósinu!',en:'It’s right here! Light on!',
    radio:true,kind:'prompt',max:2.5,when:{on:'prompt',at:19}},
  {id:'heli-found-lamb',speaker:'arelia',is:'Þarna er litla skinnið!',en:'There’s the little dear!',
    radio:true,kind:'beat',max:2,when:{on:'progress',at:19,from:.85}},
  {id:'heli-winch-lamb',speaker:'arelia',is:'Karfan er komin. Ýtið þrisvar, varlega!',en:'The basket’s down. Press three times, gently!',
    radio:true,kind:'prompt',max:3,when:{on:'prompt',at:20}},
  {id:'heli-carry-lamb',speaker:'arelia',is:'Upp að Brekku! Kolla bíður við ljósið.',en:'Up to Brekka! Kolla’s waiting by the light.',
    radio:true,kind:'instruction',max:3,when:{on:'target',at:21}},
  {id:'heli-lower-lamb',speaker:'arelia',is:'Niður til mömmu! Ýtið á takkann!',en:'Down to mum! Press the button!',
    radio:true,kind:'prompt',max:2.5,when:{on:'prompt',at:21}},
  {id:'heli-reunion',speaker:'arelia',is:'Kolla fékk lambið sitt! Takk, elsku Aron Máni og Jói!',en:'Kolla has her lamb back! Thank you, Aron Máni and Jói!',
    radio:true,kind:'beat',max:4,when:{on:'since',at:21,after:.5}},
  {id:'heli-lap',speaker:'gummi',is:'Sigurhringur!',en:'Victory lap!',
    radio:true,kind:'instruction',max:3,when:{on:'since',at:21,after:.6},legs:[22,23],pause:1},
  {id:'heli-land',speaker:'gummi',is:'Lendið á pallinum! Ýtið á takkann!',en:'Land on the pad! Press the button!',
    radio:true,kind:'prompt',max:2.5,when:{on:'prompt',at:24}},
  {id:'heli-countdown',speaker:'gummi',is:'Þrír … tveir … einn … lent!',en:'Three … two … one … landed!',
    radio:true,kind:'count',max:3.6,when:{on:'begin',at:24}},
  {id:'host-heli-outro-1',speaker:'gummi',is:'Þið björguðuð hjólinu og lambinu hennar Kollu! Besta björgunarsveitin í dalnum!',en:'You rescued the wheel and Kolla’s lamb! The best rescue team in the valley!',
    radio:false,kind:'outro',max:6,when:{on:'outro',after:2}},
]

export const heliCueIndex=(id:string)=>heliCues.findIndex(c=>c.id===id)
// The recording for a director index, during the flight and its finisher.
export const heliVoiceId=(index:number)=>heliCues[index]?.id
export const heliRadio=(index:number)=>heliCues[index]?.radio===true
export const heliCaption=(cue:HeliCue)=>tr(cue.en,cue.is)

// The finish screen's line under the title, and the sticker's name.
export const heliSummary=()=>tr('The wheel and the lamb are home!','Hjólið og lambið eru komin heim!')
export const heliSticker=()=>tr('The rescue badge','Björgunarmerkið')
