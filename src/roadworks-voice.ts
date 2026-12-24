import { tr } from './i18n'
import type { StorySpeaker } from './story-book'
import { storyVoiceClips } from './story-voices'
import type { PlayEvent, RoadworksPlay } from './roadworks-play'

// Every spoken line of Vegavinna and the director that decides which one is
// current. Words are Neon's final text (.studio/t3/story/missions/roadworks/
// text.md). Gummi í Ástúni is the foreman and gives every instruction in
// person, Mummi speaks twice, Adda Langamma calls twice on the radio from Brekka.
// Aron Máni and Jói afi never speak. Instructions say "takkann"; the glyph
// over the tool shows which button. Pure: no DOM, no audio.
export type CuePriority='story'|'instruction'|'praise'|'suggestion'
export type Cue={id:string,speaker:StorySpeaker,radio:boolean,priority:CuePriority,max:number,tier:1|2,
  is:string,en:string,readonly text:string,draft?:boolean}
function cue(id:string,speaker:StorySpeaker,radio:boolean,priority:CuePriority,max:number,tier:1|2,is:string,en:string):Cue {
  return {id,speaker,radio,priority,max,tier,is,en,get text(){return tr(en,is)}}
}
export const roadworksCues:readonly Cue[]=[
  cue('host-roadworks-1','gummi',false,'story',4.5,1,
    'Aron Máni og Jói! Regnið skolaði burt mölinni á leiðinni að Brekku.',
    'Aron Máni and Jói! The rain washed away the gravel on the way to Brekka.'),
  cue('roadworks-open-2','brodir',false,'story',3.5,1,
    'Sjáið! Ég sótti sex vinnuvélar handa ykkur!',
    'Look! I brought six machines for you!'),
  cue('roadworks-open-3','gummi',false,'story',4,1,
    'Bettý bíður með rjómann á vöfflurnar! Opnum veginn!',
    'Bettý’s waiting with the cream for the waffles! Let’s open the road!'),
  cue('roadworks-name-1','gummi',false,'story',1.2,1,
    'Beltagrafan!',
    'The tracked excavator!'),
  cue('roadworks-name-2','gummi',false,'story',1.2,1,
    'Hjólagrafan!',
    'The wheeled excavator!'),
  cue('roadworks-name-3','gummi',false,'story',1.2,1,
    'Búkolla!',
    'Búkolla!'),
  cue('roadworks-name-4','gummi',false,'story',1.2,1,
    'Vörubíllinn!',
    'The truck!'),
  cue('roadworks-name-5','gummi',false,'story',1.2,1,
    'Jarðýtan!',
    'The bulldozer!'),
  cue('roadworks-name-6','gummi',false,'story',1.2,1,
    'Valtarinn!',
    'The roller!'),
  cue('roadworks-job-1','gummi',false,'story',3,1,
    'Lyftum grjótinu af veginum!',
    'Let’s lift the rocks off the road!'),
  cue('roadworks-job-2','gummi',false,'story',3,1,
    'Mokum blautu leðjunni burt!',
    'Let’s scoop the wet mud away!'),
  cue('roadworks-job-3','gummi',false,'story',3,1,
    'Sturtum nýju og góðu grjóti í holurnar!',
    'Let’s tip good new stone into the holes!'),
  cue('roadworks-job-4','gummi',false,'story',3,1,
    'Og svo kemur fína mölin ofan á!',
    'And next, the fine gravel goes on top!'),
  cue('roadworks-job-5','gummi',false,'story',3,1,
    'Ýtum mölinni yfir allan veginn!',
    'Let’s push the gravel right across the road!'),
  cue('roadworks-job-6','gummi',false,'story',3,1,
    'Loksins! Völtum veginn rennisléttan!',
    'At last! Let’s roll the road super smooth!'),
  cue('roadworks-go','gummi',false,'instruction',2,1,
    'Keyrið af stað!',
    'Drive on!'),
  cue('roadworks-press','gummi',false,'instruction',1.5,1,
    'Ýtið á takkann!',
    'Press the button!'),
  cue('roadworks-hold','gummi',false,'instruction',2,1,
    'Haldið takkanum inni!',
    'Hold the button down!'),
  cue('roadworks-release','gummi',false,'instruction',1.2,1,
    'Og sleppið!',
    'And let go!'),
  cue('roadworks-demo','gummi',false,'instruction',1.5,1,
    'Sjáið, svona!',
    'Look, like this!'),
  cue('roadworks-try-turbo','gummi',false,'suggestion',3,1,
    'Ýtið á takkann, þá ýtir hún fastar!',
    'Press the button and she pushes harder!'),
  cue('roadworks-try-vibro','gummi',false,'suggestion',3,1,
    'Haldið takkanum inni, þá hristist valsinn!',
    'Hold the button down and the drum shakes!'),
  cue('roadworks-yay-1','gummi',false,'praise',1.5,1,
    'Vel gert!',
    'Well done!'),
  cue('roadworks-yay-2','gummi',false,'praise',1.5,1,
    'Flott hjá ykkur!',
    'Nice work, you two!'),
  cue('roadworks-yay-3','gummi',false,'praise',1.5,1,
    'Glæsilegt!',
    'Brilliant!'),
  cue('roadworks-next','gummi',false,'story',1.2,1,
    'Næsta vél!',
    'Next machine!'),
  cue('roadworks-boulder','gummi',false,'story',3,1,
    'Sjáið þennan risastein! Brjótum hann!',
    'Look at that giant boulder! Let’s smash it!'),
  cue('roadworks-boom','gummi',false,'story',2,1,
    'Búmm! Þar fór hann!',
    'Boom! There it goes!'),
  cue('roadworks-half','arelia',true,'story',3.5,1,
    'Þið eruð hálfnaðir! Ég er að hita vöfflujárnið.',
    'You’re halfway! I’m heating the waffle iron.'),
  cue('roadworks-ribbon','gummi',false,'story',2.5,1,
    'Keyrið beint í gegnum borðann!',
    'Drive right through the ribbon!'),
  cue('roadworks-open','gummi',false,'story',2,1,
    'Vegurinn er opinn!',
    'The road is open!'),
  cue('roadworks-honk','brodir',false,'story',2.5,1,
    'Flautið! Þá svara vélarnar!',
    'Honk! The machines will answer!'),
  cue('roadworks-smooth','gummi',false,'story',4.5,1,
    'Sjáið hvað vegurinn er sléttur! Nú kemst Bettý að Brekku!',
    'Look how smooth the road is! Now Bettý can get to Brekka!'),
  cue('roadworks-waffles','arelia',true,'story',3.5,1,
    'Takk, Aron Máni og Jói! Vöfflurnar eru tilbúnar.',
    'Thank you, Aron Máni and Jói! The waffles are ready.'),
  cue('roadworks-count-1','gummi',false,'praise',0.8,2,
    'Einn!',
    'One!'),
  cue('roadworks-count-2','gummi',false,'praise',0.8,2,
    'Tveir!',
    'Two!'),
  cue('roadworks-count-3','gummi',false,'praise',0.8,2,
    'Þrír!',
    'Three!'),
  cue('roadworks-count-4','gummi',false,'praise',0.8,2,
    'Fjórir!',
    'Four!'),
  // The fifth count leads into the boom, so it ranks with the story lines.
  cue('roadworks-count-5','gummi',false,'story',0.8,2,
    'Fimm!',
    'Five!'),
  cue('roadworks-again','gummi',false,'instruction',1,2,
    'Aftur!',
    'Again!'),
  cue('roadworks-keep','gummi',false,'suggestion',1.5,2,
    'Áfram, áfram!',
    'Keep going!'),
  cue('roadworks-back','gummi',false,'instruction',2,2,
    'Bakkið að holunni!',
    'Back up to the hole!'),
  cue('roadworks-try-horn','gummi',false,'suggestion',2,2,
    'Prófið að flauta!',
    'Try the horn!'),
  cue('roadworks-yay-4','gummi',false,'praise',1.5,2,
    'Þvílíkur kraftur!',
    'What power!'),
  cue('roadworks-yay-5','gummi',false,'praise',2,2,
    'Svona á að gera þetta!',
    'That’s how it’s done!'),
  cue('roadworks-yay-6','gummi',false,'praise',1.2,2,
    'Frábært!',
    'Fantastic!'),
  cue('roadworks-next-2','gummi',false,'story',1.5,2,
    'Hver kemur næst?',
    'Who’s next?'),
  cue('roadworks-splash','gummi',false,'praise',1,2,
    'Skvamp!',
    'Splash!'),
  cue('roadworks-avalanche','gummi',false,'praise',2,2,
    'Vá, þarna kemur grjótið!',
    'Whoa, here come the stones!'),
  cue('roadworks-rock','gummi',false,'praise',2,2,
    'Burt með þennan stein!',
    'Out of the way, rock!'),
  cue('roadworks-almost','gummi',false,'suggestion',1.5,2,
    'Næstum búið!',
    'Almost done!'),
]
const byId=new Map(roadworksCues.map((c,i)=>[c.id,i]))
const rank:Record<CuePriority,number>={story:3,instruction:2,praise:1,suggestion:0}
const life:Record<CuePriority,number>={story:40,instruction:4,praise:3,suggestion:3}

// The main loop offers the cue at this index to the mixer every frame; 0 is
// silence. A cue id plays once until the index is released.
export const roadworksCueId=(index:number)=>roadworksCues[index-1]?.id
export const roadworksRadio=(index:number)=>!!roadworksCues[index-1]?.radio
// Second-tier lines are spoken only once their clips exist.
export const voiced=(id:string)=>{
  const at=byId.get(id)
  return at!==undefined&&(roadworksCues[at].tier===1||!!storyVoiceClips[id])
}
export function cueSeconds(id:string) {
  const c=roadworksCues[byId.get(id)!]
  const clip=storyVoiceClips[id]
  return clip?clip.duration+.25:Math.max(1,.07*c.is.length)
}

type Request={index:number,expires:number}
export class CueDirector {
  index=0
  clock=0
  // Seconds since a voice was last heard, for the 10 s rule.
  silence=0
  heard:string[]=[]
  private until=0
  private gap=0
  private queue:Request[]=[]
  private lastPress=-1e9
  private lastPraise=''
  private playedPraise=''
  private praiseTurn=0
  private demos=0
  private honked=false
  private hornTold=false

  constructor(private readonly clips:(id:string)=>boolean=voiced) {}

  get cue():Cue|undefined{return roadworksCues[this.index-1]}
  get calling(){return !!this.cue?.radio}

  say(id:string) {
    const index=(byId.get(id)??-1)+1
    if(!index||!this.clips(id))return false
    const c=roadworksCues[index-1]
    if(this.queue.some(r=>r.index===index)||this.index===index&&c.priority!=='story')return false
    this.queue.push({index,expires:this.clock+life[c.priority]})
    return true
  }

  private praise(special?:string) {
    if(special&&this.clips(special)&&special!==this.lastPraise){this.lastPraise=special;return this.say(special)}
    const pool=['roadworks-yay-1','roadworks-yay-2','roadworks-yay-3','roadworks-yay-6'].filter(id=>this.clips(id)&&id!==this.lastPraise&&id!==this.playedPraise)
    const id=pool[(this.praiseTurn++*7)%pool.length]
    this.lastPraise=id
    return this.say(id)
  }

  // Map one play event to the lines it calls for.
  hear(e:PlayEvent,play:Pick<RoadworksPlay,'kind'|'step'|'spot'>) {
    const n=e.step+1
    switch(e.kind) {
      case 'press':this.lastPress=this.clock;return
      case 'hero':
        if(e.step>0)this.say(this.clips('roadworks-next-2')&&e.step%2===0?'roadworks-next-2':'roadworks-next')
        this.say('roadworks-name-'+n);this.say('roadworks-job-'+n)
        if(e.step===3&&!this.honked&&!this.hornTold){this.hornTold=true;this.say('roadworks-try-horn')}
        return
      case 'work':
        // The pedal skipped the first hero shot: still name the machine.
        if(e.step===0){this.say('roadworks-name-1');this.say('roadworks-job-1')}
        return
      case 'hint': {
        const hint=e.hint
        if(hint==='go')return void this.say(play.kind==='hauler'&&this.clips('roadworks-back')?'roadworks-back':'roadworks-go')
        if(hint==='press'&&this.clips('roadworks-again')&&e.spot!==undefined&&this.heard.includes('roadworks-press')&&play.spot>0)
          return void this.say('roadworks-again')
        return void this.say('roadworks-'+hint)
      }
      case 'demo':
        if(this.demos++%2===0)this.say('roadworks-demo')
        return
      case 'arrive':
        if(e.value===1)this.say('roadworks-boulder')
        if(play.kind==='roller'&&play.step===5)this.say('roadworks-almost')
        this.demos=0
        return
      case 'slam':return void this.say('roadworks-count-'+e.value)
      case 'shatter':this.say('roadworks-count-5');this.say('roadworks-boom');return
      case 'fling':if(e.strong)this.say('roadworks-splash');return
      case 'pour':if(e.strong)this.say('roadworks-avalanche');return
      case 'boulder':if(e.value===0)this.say('roadworks-rock');return
      case 'spot':
        // Every spot of the first machine, then two in three.
        if(e.step===0||this.praiseTurn%3!==2)this.praise(e.step===1&&e.spot===2||e.step===2&&e.spot===2?'roadworks-yay-4':undefined)
        else this.praiseTurn++
        if(e.step===2&&e.spot===0)this.say('roadworks-half')
        return
      case 'machine':
        if(e.step>=3)this.praise(e.strong&&this.clips('roadworks-yay-5')?'roadworks-yay-5':undefined)
        return
      case 'finale':this.say('roadworks-ribbon');return
      case 'snap':this.say('roadworks-open');return
      case 'honk-prompt':this.say('roadworks-honk');return
      case 'answer':case 'all-answer':this.honked=true;return
      case 'crane':this.say('roadworks-smooth');this.say('roadworks-waffles');return
    }
  }

  horn(){this.honked=true}

  // busy: a stroke is running. waiting: the child is waiting or driving a leg.
  update(dt:number,busy=false,waiting=false) {
    this.clock+=dt
    const current=this.cue
    if(current) {
      this.silence=0
      const cut=current.priority==='suggestion'&&this.queue.some(r=>rank[roadworksCues[r.index-1].priority]>0)
      if(this.clock>=this.until||cut){this.index=0;this.gap=this.clock+.4}
      return
    }
    this.silence+=dt
    // A praise line never follows itself, even when two were queued.
    this.queue=this.queue.filter(r=>r.expires>this.clock&&roadworksCues[r.index-1].id!==this.playedPraise)
    if(this.clock<this.gap)return
    let best:Request|undefined
    for(const r of this.queue) {
      const c=roadworksCues[r.index-1]
      // No instruction within 2 s of a press or while a stroke is running.
      if(c.priority==='instruction'&&(busy||this.clock-this.lastPress<2))continue
      if(!best||rank[c.priority]>rank[roadworksCues[best.index-1].priority])best=r
    }
    if(!best&&waiting&&this.silence>=9.5) {
      if(!this.say('roadworks-keep'))this.praise()
      return
    }
    if(!best)return
    this.queue.splice(this.queue.indexOf(best),1)
    const c=roadworksCues[best.index-1]
    this.index=best.index
    this.until=this.clock+cueSeconds(c.id)
    this.heard.push(c.id)
    if(c.priority==='praise')this.playedPraise=c.id
  }

  // Opening: three lines in order, the machine may already be rolling.
  open() {
    this.say('host-roadworks-1')
    this.say('roadworks-open-2')
    this.say('roadworks-open-3')
  }

  // Resuming: the first second stays silent.
  hush(){this.gap=this.clock+1}
}
