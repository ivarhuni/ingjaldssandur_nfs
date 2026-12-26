import { Cup, cupKey, splitCupKey } from './cup'
import { cupRoutes } from './cup-routes'
import { driftBest, driftVenues } from './drift-run'
import { tr } from './i18n'
import { arenaName } from './arena-name'
import { write } from './party/album'
import { paintPlateFace, plateStyles, validPlateStyle, type PlateStyle } from './plates'
import { flowers, openPresent, presentBox } from './present'
import { circuitBoards, courseVersion, type CourseVersion, type Profile } from './profile'
import { storyBook } from './story-book'
import { tracks } from './tracks'

// The family shares one book on this device. Keep it independent of the active
// driver, the resumable Cup and the story slot, all of which can be replaced.
export const progressKey = 'sandur.plates.v1'
const circuits = new Set(tracks.map(t=>t.id))
const events = new Set([...circuits,'road-624','drift','arena','circuit'])
const titles = {
  classic:['Classic','Sígild'], rally:['Rally','Rallý'], sunset:['Sunset','Sólsetur'],
  aurora:['Aurora','Norðurljós'], glacier:['Glacier','Jökull'],
  turbo:['Turbo','Túrbó'], champion:['Champion','Meistari'],
} as const satisfies Record<PlateStyle,readonly [string,string]>
const title = (id:PlateStyle)=>tr(titles[id][0],titles[id][1])

type StorageSlot = Pick<Storage,'getItem'|'setItem'>
type Notice = (styles:PlateStyle[], stamps:number, saved:boolean)=>void

// `current` is the raced layout generation; only tests pass a later one.
export function createProgression(storage:()=>StorageSlot, announce:Notice, current:CourseVersion=courseVersion) {
  const finishes = new Set<string>()
  let chapters=0, cup=false, dirty=false
  const stamps=()=>finishes.size+chapters
  const read=(key:string)=>{
    try { return storage().getItem(key) } catch { return null }
  }
  function merge(ids:unknown, count:unknown, complete:unknown) {
    if(Array.isArray(ids)) for(const id of ids) if(events.has(id)) finishes.add(id)
    // Only the number of *different* completed chapters is supplied by the story.
    // A restart, replay or restored earlier chapter must never take a stamp away.
    if(typeof count==='number' && Number.isInteger(count) && count<=storyBook.length) chapters=Math.max(chapters,count)
    cup ||= complete===true
  }
  function load() {
    try {
      const saved=JSON.parse(read(progressKey) ?? 'null')
      if(saved) merge(saved.finishes,saved.chapters,saved.cup)
    } catch { /* Other records can still recover the collection. */ }
  }
  load()

  function unlocked(id:PlateStyle) {
    switch(id) {
      case 'aurora': return stamps()>=1
      case 'glacier': return stamps()>=2 || finishes.has('road-624')
      case 'turbo': return stamps()>=3 || finishes.has('drift') || finishes.has('arena')
      case 'champion': return stamps()>=5 || cup
      default: return true
    }
  }
  function plateReward(id:string) {
    if(!validPlateStyle(id)) return {title:'',unlocked:false,hint:''}
    const ready=unlocked(id)
    const n=stamps()
    let hint=tr('Ready to use','Tilbúið')
    if(!ready) switch(id) {
      case 'aurora': hint=tr('Finish a chapter, track or event','Ljúktu kafla, braut eða keppni'); break
      case 'glacier': hint=n+tr('/2 stamps · or Road 624','/2 stimplar · eða vegur 624'); break
      case 'turbo': hint=n+tr('/3 stamps · or Drift/'+arenaName(),'/3 stimplar · eða Drift/'+arenaName()); break
      case 'champion': hint=n+tr('/5 stamps · or finish a Cup','/5 stimplar · eða ljúktu bikarmóti'); break
    }
    return {title:title(id),unlocked:ready,hint}
  }
  function plateCollection() {
    return plateStyles.filter(unlocked).length+'/'+plateStyles.length+tr(' styles',' útlit')
  }

  function record(ids:string[], count:number, complete:boolean, silent=false) {
    // A second open copy can have added stamps since our last result.
    load()
    const before=stamps(), won=cup
    const locked=plateStyles.filter(id=>!unlocked(id))
    merge(ids,count,complete)
    const changed=before!==stamps() || won!==cup
    if(!changed && !dirty) return
    try {
      write(storage(), progressKey, JSON.stringify({finishes:[...finishes],chapters,cup}))
      dirty=false
    } catch { dirty=true }
    if(silent || !changed) return
    const earned=locked.filter(unlocked)
    if(earned.length || (locked.length && before!==stamps())) announce(earned,stamps(),!dirty)
  }

  function restoreProgress(p:Profile, storyCount=0) {
    const ids:string[]=[]
    for(const records of circuitBoards(p)) {
      for(const board of [records.results,records.assistedResults]) {
        for(const id of Object.keys(board)) if(circuits.has(id)) ids.push(id)
      }
    }
    if(Object.keys(p.stageBests).length || Object.keys(p.assistedStageBests).length) ids.push('road-624')
    if(driftVenues.some(v=>driftBest(v.track)>0)) ids.push('drift')
    // Split-screen Cup rounds count too, so a family that only played split
    // screen recovers the stamps its finished rounds earned. A newer split
    // Cup archives the one it displaced under that route's slot.
    const archived=[...cupRoutes.map(r=>r.id),'custom'].map(id=>splitCupKey+'.'+id)
    for(const key of [cupKey,splitCupKey,...archived]) {
      const series=Cup.restore(read(key),undefined,undefined,current)
      if(series) for(const t of series.route.slice(0,series.round-1)) ids.push(t.id)
    }
    // If the app closed during the ending, the story log may be one
    // chapter ahead of the plate collection.
    record(ids,storyCount,false,true)
  }
  /** silent: the plate waits in the workshop, and nothing lies over the board of the race. */
  function awardFinish(id:string, completeCup=false, silent=false) {
    if(events.has(id)) record([id],0,completeCup && circuits.has(id),silent)
  }
  function awardStory(completedCount:number) {
    // The plate waits in the workshop: no present lies over the page's buttons.
    record([],completedCount,false,true)
  }
  return {plateReward,plateCollection,restoreProgress,awardFinish,awardStory}
}

function celebrate(styles:PlateStyle[],stamps:number,saved:boolean) {
  // The finish handler replaces #ui synchronously. Attach to the new screen so
  // retry and exit also dismiss the present without intercepting a button press.
  queueMicrotask(()=>{
    if(typeof document==='undefined') return
    const ui=document.getElementById('ui')
    if(!ui) return
    ui.querySelector('.plate-award')?.remove()
    const notice=document.createElement('aside')
    notice.className='plate-award'
    notice.dataset.kind=styles.length ? 'plates' : 'stamp'
    notice.setAttribute('role','status')
    notice.setAttribute('aria-atomic','true')
    const spoken=styles.length ? styles.map(title).join(', ')+' · '+plateCollection()+' · '+tr('Choose driver → Plate style','Veldu ökumann → Útlit plötu') :
      stamps+tr('/5 · Try a new chapter, track or event','/5 · Prófaðu nýjan kafla, braut eða keppni')
    notice.innerHTML='<strong>'+(styles.length===0 ? tr('New stamp','Nýr stimpill') :
      styles.length===1 ? tr('New plate style','Ný númeraplata') : tr('New plate styles','Nýjar númeraplötur'))+'</strong>'+
      '<span class="present-spoken">'+spoken+'</span>'+
      presentBox(styles.length ? '<span class="present-plates"></span>' : '')+(styles.length ? '' : flowers(stamps))+
      (saved ? '' : '<span class="present-note">'+tr('Storage unavailable · this session only','Ekki tókst að vista · gildir í þessari lotu')+'</span>')
    for(const style of styles) {
      const canvas=document.createElement('canvas')
      paintPlateFace(canvas,title(style),style)
      notice.querySelector('.present-plates')!.append(canvas)
    }
    // A souvenir keeps its present beside it. Everywhere else it lies over the
    // picture for a while: nothing under it moves when it comes or goes.
    const shelf=ui.querySelector('.story-prize'), board=ui.querySelector('.award-board')
    ;(shelf ?? ui).append(notice)
    openPresent(notice,board ? 2500 : 500,!shelf)
  })
}

export const {plateReward,plateCollection,restoreProgress,awardFinish,awardStory} =
  createProgression(()=>window.localStorage,celebrate)
