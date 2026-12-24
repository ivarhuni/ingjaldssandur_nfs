import type { RescueWay, RescueWhy } from './rescue-call'
import type { CrewId } from './rescue-crew'

// What the three on board say. Neon wrote the lines, the voices lane records
// them under the same ids; until then a small card shows them. Each is heard
// once before any comes back, and what fits the place or the way she is picked
// up goes before what always fits.

export interface RescueLine {
  readonly id:string
  readonly who:CrewId
  /** A reason, a way of being picked up, or any. */
  readonly fits:string
  readonly is:string
  readonly en:string
}
export const rescueLines:readonly RescueLine[]=[
  {id:'rescue-come-1',who:'blaer',fits:'any',is:'Lóan er komin. Kaffið er enn heitt.',en:'Lóan\'s here. The coffee\'s still hot.'},
  {id:'rescue-come-3',who:'talia',fits:'any',is:'Hæ aftur! Sautjánda skiptið í vikunni.',en:'Hi again! Seventeenth time this week.'},
  {id:'rescue-come-4',who:'blaer',fits:'any',is:'Bara smá gola, skeggið hreyfist varla.',en:'Just a breeze. My moustache barely moved.'},
  {id:'rescue-come-5',who:'blaer',fits:'river',is:'Jæja, ókeypis bílaþvottur í Ánni.',en:'Well, free car wash in the River.'},
  {id:'rescue-come-6',who:'talia',fits:'river',is:'Þrettán endur í Ánni og einn fínn bíll!',en:'Thirteen ducks in the River and one nice car!'},
  {id:'rescue-come-7',who:'garpur',fits:'sea',is:'Úthafssigling á bíl! Þessa verður minnst!',en:'To sea in a car! They\'ll sing about this one!'},
  {id:'rescue-come-8',who:'blaer',fits:'capsized',is:'Dekkin eiga yfirleitt að snúa niður.',en:'The tyres usually face downwards.'},
  {id:'rescue-come-9',who:'talia',fits:'stuck',is:'Pikkfastur! Nítján sentimetrum of djúpt!',en:'Stuck solid! Nineteen centimetres too deep!'},
  {id:'rescue-come-10',who:'garpur',fits:'cliff',is:'Flugferð af klettabrún! Djarfir kappar!',en:'Flying off a cliff edge! Bold champions!'},
]

/** Remembers what has been said for as long as the game is open. */
export class RescueTalk {
  private readonly said=new Map<string,number>()
  private last?:CrewId
  constructor(private readonly random:()=>number=Math.random) {}
  /** The next line, said as she comes. */
  next(why:RescueWhy,way:RescueWay):RescueLine {
    const fit=rescueLines.filter(l=>l.fits==='any'||l.fits===why||l.fits===way)
    const least=Math.min(...fit.map(l=>this.said.get(l.id)??0)), fresh=fit.filter(l=>(this.said.get(l.id)??0)===least)
    // What belongs to this very moment first, then somebody who did not speak last.
    const own=fresh.filter(l=>l.fits!=='any'), pool=own.length?own:fresh, others=pool.filter(l=>l.who!==this.last), from=others.length?others:pool
    const line=from[Math.min(from.length-1,Math.floor(this.random()*from.length))]
    this.said.set(line.id,least+1)
    this.last=line.who
    return line
  }
}
