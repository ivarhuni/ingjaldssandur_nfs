// The photographs of the family: the last one of every adventure, small, on
// the shelf and in the book. They are the least important thing the game
// keeps. When the storage is full they go first, and whatever else wants to be
// written has room.

type Slot=Pick<Storage,'getItem'|'setItem'|'removeItem'>
const key='sandur.photos.v1', probe='sandur.photos.room'
/** Characters of all of them together, and what is always left for the others. Of 45 measured pictures the fullest took
    13 400: every card of the shelf can have its own, and that is a ninth of what a browser keeps for a game (5 242 880). */
export const albumRoom=560_000, spare=96_000
const picture=/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/

/** Whether a storage says that it has no room. Anything else that goes wrong is no fault of the photographs. */
const full=(e:unknown)=>{
  const {name,code}=(e??{}) as {name?:string,code?:number}
  return name==='QuotaExceededError'||name==='NS_ERROR_DOM_QUOTA_REACHED'||code===22||code===1014
}
/** Writes what must not be lost: a win, a lamp, a page. When the storage is full the photographs make room for it, the oldest first,
    and as many of the newest as fit stay. Throws where even that does not help, and then every one of them is where it was. */
export function write(store:Pick<Storage,'setItem'>&Partial<Pick<Storage,'getItem'|'removeItem'>>,name:string,text:string) {
  try {store.setItem(name,text)}
  catch(e) {
    const before=full(e)&&store.removeItem?store.getItem?.(key):null
    if(!before||!store.removeItem)throw e
    store.removeItem(key)
    try {store.setItem(name,text)}
    catch(again) {
      try {store.setItem(key,before)} catch { /* They were there a moment ago: this storage has gone altogether. */ }
      throw again
    }
    // What was won is written. Now the photographs again, without the oldest ones that have no room any more.
    try {
      const rows:unknown=JSON.parse(before)
      if(Array.isArray(rows))for(let from=0;from<rows.length;from++) {
        try {store.setItem(key,JSON.stringify(rows.slice(from)));return} catch(e) {if(!full(e))return}
      }
    } catch { /* A damaged album is no loss. */ }
  }
}
/** Whether it is a whole small JPEG from its first mark to its last: what is damaged shows a torn picture on the shelf. */
function whole(jpeg:unknown):jpeg is string {
  if(typeof jpeg!=='string'||jpeg.length>=40_000||!picture.test(jpeg))return false
  let all:string
  try {all=atob(jpeg.slice(jpeg.indexOf(',')+1))} catch {return false}
  const at=(i:number)=>all.charCodeAt(i), two=(i:number)=>at(i)*256+at(i+1), end=all.length-2
  if(end<20||two(0)!==0xffd8||two(end)!==0xffd9)return false
  let sized=false
  for(let i=2;i+8<end;i+=2+two(i+2)) {
    const mark=two(i)
    if(mark===0xffda)return sized
    if(mark<0xffc0||two(i+2)<2)return false
    if(mark<=0xffc2) {const high=two(i+5), wide=two(i+7);sized=high>0&&wide>0&&high<=1024&&wide<=1024}
  }
  return false
}

export class Album {
  /** Oldest first. */
  private readonly all=new Map<string,string>()
  constructor(private readonly store:()=>Slot=()=>localStorage) {
    try {
      const data:unknown=JSON.parse(store().getItem(key)??'null')
      if(Array.isArray(data))for(const row of data)if(Array.isArray(row)&&typeof row[0]==='string'&&whole(row[1]))this.all.set(row[0],row[1])
    } catch { /* No storage, no album: it is one for this sitting. */ }
    this.trim()
  }
  /** All of them together stay small, here as well as in the storage: the oldest go. */
  private trim() {
    let long=0
    for(const j of this.all.values())long+=j.length+40
    for(const [id,j] of this.all) {
      if(long<=albumRoom||this.all.size<2)return
      this.all.delete(id)
      long-=j.length+40
    }
  }
  of(id:string) {return this.all.get(id)}
  /** The new one takes the place of the last one of the same adventure. */
  keep(id:string,jpeg:string) {
    if(!whole(jpeg))return
    this.all.delete(id)
    this.all.set(id,jpeg)
    this.trim()
    this.save()
  }
  private save() {
    try {
      const store=this.store()
      // A photograph must never be the reason that a setting is not written. A storage that takes no value as long as that room,
      // or is as good as full without them, says nothing about the photographs: then a little room is enough.
      for(const room of [spare,2000])for(const rows=[...this.all];rows.length;rows.shift()) {
        try {
          store.setItem(key,JSON.stringify(rows))
          store.setItem(probe,'.'.repeat(room))
          store.removeItem(probe)
          return
        } catch(e) {if(!full(e))return}
      }
    } catch { /* This sitting still has them. */ }
  }
}
/** One of them on paper, or nothing. */
export const print=(jpeg:string|undefined)=>jpeg?'<img class="album-print" alt="" src="'+jpeg+'">':''
