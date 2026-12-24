import type { RescueWay, RescueWhy } from './rescue-call'
import type { CrewId } from './rescue-crew'

// What the three on board say. Neon wrote the lines, the voices lane records
// them under the same ids; until then a small card shows them. Each is heard
// once before any comes back, and what fits the place or the way she is picked
// up goes before what always fits.

export type RescueMoment='come'|'grab'|'fly'|'drop'|'race'
export interface RescueLine {
  readonly id:string
  readonly who:CrewId
  readonly when:RescueMoment
  /** A reason, a way of being picked up, or any. */
  readonly fits:string
  readonly is:string
  readonly en:string
}
export const rescueLines:readonly RescueLine[]=[
  {id:'rescue-come-1',who:'blaer',when:'come',fits:'any',is:'Lóan er komin. Kaffið er enn heitt.',en:'Lóan\'s here. The coffee\'s still hot.'},
  {id:'rescue-come-2',who:'garpur',when:'grab',fits:'any',is:'Of seint, Blær, ég er löngu stokkinn!',en:'Too late, Blær, I jumped ages ago!'},
  {id:'rescue-come-3',who:'talia',when:'come',fits:'any',is:'Hæ aftur! Sautjánda skiptið í vikunni.',en:'Hi again! Seventeenth time this week.'},
  {id:'rescue-come-4',who:'blaer',when:'come',fits:'any',is:'Bara smá gola, skeggið hreyfist varla.',en:'Just a breeze. My moustache barely moved.'},
  {id:'rescue-come-5',who:'blaer',when:'come',fits:'river',is:'Jæja, ókeypis bílaþvottur í Ánni.',en:'Well, free car wash in the River.'},
  {id:'rescue-come-6',who:'talia',when:'come',fits:'river',is:'Þrettán endur í Ánni og einn fínn bíll!',en:'Thirteen ducks in the River and one nice car!'},
  {id:'rescue-come-7',who:'garpur',when:'come',fits:'sea',is:'Úthafssigling á bíl! Þessa verður minnst!',en:'To sea in a car! They\'ll sing about this one!'},
  {id:'rescue-come-8',who:'blaer',when:'come',fits:'capsized',is:'Dekkin eiga yfirleitt að snúa niður.',en:'The tyres usually face downwards.'},
  {id:'rescue-come-9',who:'talia',when:'come',fits:'stuck',is:'Pikkfastur! Nítján sentimetrum of djúpt!',en:'Stuck solid! Nineteen centimetres too deep!'},
  {id:'rescue-come-10',who:'garpur',when:'come',fits:'cliff',is:'Flugferð af klettabrún! Djarfir kappar!',en:'Flying off a cliff edge! Bold champions!'},
  // A record and a figure, so it is never said. Its recording is still in the pack.
  {id:'rescue-come-11',who:'talia',when:'come',fits:'never',is:'Þið kölluðuð! Ellefu sekúndur, nýtt met!',en:'You called! Eleven seconds, new record!'},
  {id:'rescue-grab-1',who:'blaer',when:'grab',fits:'any',is:'Ekki hreyfa ykkur, ég er með kaffibolla.',en:'Hold still, I\'m holding a coffee cup.'},
  {id:'rescue-grab-2',who:'garpur',when:'grab',fits:'any',is:'Fram, fram, aldrei að víkja! Náði honum!',en:'Forward, never give way! Got it!'},
  {id:'rescue-grab-3',who:'talia',when:'grab',fits:'any',is:'Bíll númer fimmtán í dag! Komin með hann!',en:'Car number fifteen today! Got it!'},
  {id:'rescue-grab-4',who:'blaer',when:'grab',fits:'any',is:'Smá vesen bara. Þetta reddast.',en:'Just a tiny bother. It\'ll all work out.'},
  {id:'rescue-grab-5',who:'garpur',when:'grab',fits:'hook',is:'Krókur og fjórar ólar! Nú skal lyfta!',en:'Hook and four straps! Now we lift!'},
  {id:'rescue-grab-6',who:'talia',when:'grab',fits:'magnet',is:'Segullinn tók bíl, ísskáp og sjö lykla!',en:'The magnet grabbed a car, a fridge, and seven keys!'},
  {id:'rescue-grab-7',who:'blaer',when:'grab',fits:'magnet',is:'Mjólkurbrúsinn kom með. Gott út í kaffið.',en:'The milk churn came along. Good for the coffee.'},
  {id:'rescue-grab-8',who:'talia',when:'grab',fits:'net',is:'Þrjátíu og einn fiskur hoppaði glaður út!',en:'Thirty-one fish hopped happily back out!'},
  {id:'rescue-grab-9',who:'garpur',when:'grab',fits:'cup',is:'Drullusokkur á þakið! Afrek aldarinnar!',en:'Plunger on the roof! Feat of the century!'},
  {id:'rescue-grab-10',who:'blaer',when:'grab',fits:'ring',is:'Gula öndin er uppblásin. Fer ykkur vel.',en:'The yellow duck\'s inflated. Suits you well.'},
  {id:'rescue-grab-11',who:'talia',when:'grab',fits:'sheet',is:'Fimmta skoppið á dúknum! Hærra, hærra!',en:'Fifth bounce on the sheet! Higher, higher!'},
  {id:'rescue-grab-12',who:'garpur',when:'grab',fits:'lasso',is:'Snaran er föst! Á tveimur hjólum heim!',en:'Lasso\'s fast! Home on two wheels!'},
  {id:'rescue-grab-13',who:'garpur',when:'grab',fits:'sunroof',is:'Veifið úr þaklúgunni, hetjur dalsins!',en:'Wave from the sunroof, heroes of the valley!'},
  {id:'rescue-fly-1',who:'blaer',when:'fly',fits:'any',is:'Fínasta veður til að fljúga bíl.',en:'Lovely weather for flying a car.'},
  {id:'rescue-fly-2',who:'talia',when:'fly',fits:'any',is:'Ég tel fjörutíu og sjö kindur hér niðri!',en:'I count forty-seven sheep down there!'},
  {id:'rescue-fly-3',who:'garpur',when:'fly',fits:'any',is:'Fagur er dalurinn héðan af vírnum!',en:'Fair is the valley from here on the cable!'},
  {id:'rescue-fly-4',who:'blaer',when:'fly',fits:'any',is:'Gott útsýni, sést alveg í kaffistofuna.',en:'Fine view. I can see the coffee room.'},
  {id:'rescue-fly-5',who:'talia',when:'fly',fits:'any',is:'Blær er á níunda kaffibollanum í dag.',en:'Blær is on his ninth cup of coffee today.'},
  {id:'rescue-fly-6',who:'garpur',when:'fly',fits:'any',is:'Víkið, ský! Hér svífur hetjubíll!',en:'Make way, clouds! Here soars a hero-car!'},
  {id:'rescue-fly-7',who:'blaer',when:'fly',fits:'any',is:'Engin umferð hér uppi. Bara fuglar.',en:'No traffic up here. Just birds.'},
  {id:'rescue-fly-8',who:'garpur',when:'fly',fits:'magnet',is:'Ísskápur í lausu lofti! Söguleg sjón!',en:'A fridge in mid-air! A historic sight!'},
  {id:'rescue-fly-9',who:'talia',when:'fly',fits:'edge',is:'Ætluðuð þið í bæinn? Þriðja tilraunin!',en:'Heading into town? Third attempt!'},
  {id:'rescue-drop-1',who:'blaer',when:'drop',fits:'any',is:'Mjúk lending. Ekki dropi helltist niður.',en:'Soft landing. Not a drop spilled.'},
  {id:'rescue-drop-2',who:'garpur',when:'drop',fits:'any',is:'Haldið áfram! Sögur munu af ykkur fara!',en:'Carry on! Tales will be told of you!'},
  {id:'rescue-drop-3',who:'talia',when:'drop',fits:'any',is:'Tíu komma þrjú af tíu! Sjáumst bráðum!',en:'Ten point three out of ten! See you soon!'},
  {id:'rescue-drop-4',who:'blaer',when:'drop',fits:'any',is:'Allt er gott sem lendir á fjórum.',en:'All\'s well that lands on all four.'},
  {id:'rescue-drop-5',who:'garpur',when:'drop',fits:'any',is:'Stórvirki unnið! Vegurinn er ykkar!',en:'A mighty deed done! The road is yours!'},
  {id:'rescue-drop-6',who:'talia',when:'drop',fits:'any',is:'Tuttugu og fimm beygjur í kleinurnar!',en:'Twenty-five bends to the doughnuts!'},
  {id:'rescue-drop-7',who:'blaer',when:'drop',fits:'any',is:'Við bíðum bara rétt handan við hólinn.',en:'We\'ll just wait right behind the hill.'},
  {id:'rescue-drop-8',who:'blaer',when:'drop',fits:'any',is:'Ljómandi færi hérna uppi á veginum.',en:'Splendid conditions up here on the road.'},
  {id:'rescue-drop-9',who:'talia',when:'drop',fits:'sea',is:'Tuttugu og þrjár skeljar á þakinu!',en:'Twenty-three shells on the roof!'},
  {id:'rescue-drop-10',who:'garpur',when:'drop',fits:'lake',is:'Þurr jörð undir dekkjum! Vatnið sigrað!',en:'Dry ground under the tyres! Lake conquered!'},
  {id:'rescue-race-1',who:'blaer',when:'race',fits:'any',is:'Áfram, rólega!',en:'Onward, calmly!'},
  {id:'rescue-race-2',who:'garpur',when:'race',fits:'any',is:'Í botn, hetjur!',en:'Floor it, heroes!'},
  {id:'rescue-race-3',who:'talia',when:'race',fits:'any',is:'Í sjöunda gír!',en:'Into seventh gear!'},
  {id:'rescue-race-4',who:'garpur',when:'race',fits:'any',is:'Sigurinn bíður!',en:'Victory awaits!'},
  {id:'rescue-race-5',who:'talia',when:'race',fits:'any',is:'Þrisvar hraðar!',en:'Three times faster!'},
]

/** Remembers what has been said for as long as the game is open. */
export class RescueTalk {
  private readonly said=new Map<string,number>()
  private turn=0
  private last?:CrewId
  constructor(private readonly random:()=>number=Math.random) {}
  /** The next line for this moment. */
  next(when:RescueMoment,why:RescueWhy,way:RescueWay):RescueLine {
    const fit=rescueLines.filter(l=>l.when===when&&(l.fits==='any'||l.fits===why||l.fits===way))
    const least=Math.min(...fit.map(l=>this.said.get(l.id)??0)), fresh=fit.filter(l=>(this.said.get(l.id)??0)===least)
    // What belongs to this very moment first, then somebody who did not speak last.
    const own=fresh.filter(l=>l.fits!=='any'), pool=own.length?own:fresh, others=pool.filter(l=>l.who!==this.last), from=others.length?others:pool
    const line=from[Math.min(from.length-1,Math.floor(this.random()*from.length))]
    this.said.set(line.id,least+1)
    this.last=line.who
    this.turn++
    return line
  }
  get count() {return this.turn}
}
