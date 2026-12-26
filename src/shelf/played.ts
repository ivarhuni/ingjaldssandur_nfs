import { write } from '../party/album'

type Store=Pick<Storage,'getItem'|'setItem'>&Partial<Pick<Storage,'removeItem'>>
export const playedKey='sandur.played.v1'
const act=/^(story|atlas|mission)-[a-z0-9-]{1,40}$/, room=200

/** The adventures in the order they were last played, the latest at the end. No day or time is kept, only the order. */
export class Played {
  private acts:string[]=[]
  private unwritten=false
  // hints: what a save from before knows, the latest at the end. They count only until something has been written here.
  constructor(private readonly store:()=>Store=()=>localStorage,private readonly hints:readonly (string|undefined)[]=[]) {this.load()}
  get order():readonly string[] {return this.acts}
  add(card:string) {
    if(!act.test(card))return
    this.load()
    this.acts=[...this.acts.filter(a=>a!==card),card].slice(-room)
    this.unwritten=true
    try {
      write(this.store(),playedKey,JSON.stringify(this.acts))
      this.unwritten=false
    } catch { /* This sitting still knows the order. */ }
  }
  private load() {
    // What found no room is newer than what the storage has.
    if(this.unwritten)return
    let saved:unknown
    try {saved=JSON.parse(this.store().getItem(playedKey)??'null')} catch { /* Damaged, or no storage. */ }
    const list=Array.isArray(saved)?saved:this.acts.length?this.acts:this.hints
    const known=list.filter((a):a is string=>typeof a==='string'&&act.test(a))
    this.acts=known.filter((a,i)=>known.lastIndexOf(a)===i).slice(-room)
  }
}
