import type { SkyLight } from './sky'

// Every course as the game itself draws it, filmed by scripts/course-films.mjs:
// from the air while its line runs out from the flag, and the field going
// through its best set piece in the weather that suits it. A screen shows the
// still and lets the film of whatever has the focus run. The stills are part of
// the program. The films lie in public/films and are fetched whole before they
// run, so the building of a course never makes one stutter, and where they are
// missing (the one-file edition) the stills stand alone.
const raced=['brekka','astun','saebol','hraun','vonarland','saebol-1','alfadalur','saebol-3','villingadalur','hals','airport']
const flown=new Set([...raced,'road-624','training'])
const still=(name:string)=>new URL(`./art/courses/${name}.webp`,import.meta.url).href

/** Films by name, one after another, the picture that stands before them, and the light laid over that picture (src/course-films.css). */
export interface Moving { films:readonly string[], still:string, tone:''|'sunset'|'rain'|'night' }
const alone=(name:string):Moving=>({films:[name],still:still(name),tone:''})

/** The course from the air at this hour. Its last picture is its still. */
export function courseAir(id:string, light:SkyLight='day', winter=false):Moving|undefined {
  if(!flown.has(id)) return
  // Day, night and snow are filmed. Low sun and rain are the day's film in another light.
  const name=id+'-'+(winter?'snow':light==='aurora'?'aurora':'day')
  return {films:[name],still:still(name),tone:light==='aurora'?winter?'night':'':light==='day'?'':light}
}
/** Its best set piece, always in its own weather. */
export const courseMoment=(id:string):Moving|undefined=>raced.includes(id)?alone(id+'-piece'):undefined
/** The whole course at rest, then its set piece, then the flight again. */
export function courseReel(id:string, light?:SkyLight, winter?:boolean):Moving|undefined {
  const air=courseAir(id,light,winter)
  return air && raced.includes(id) ? {...air,films:[id+'-piece',...air.films]} : air
}

export type Mode='arena'|'drift'|'roam'|'story'|'trial'
export const modeFilm=(mode:Mode)=>alone('mode-'+mode)

/** The still, with room for its film to run over it. */
export function moving(shot:Moving,cls='') {
  return `<span class="film${cls&&' '+cls}"${shot.tone?` data-tone="${shot.tone}"`:''} data-film="${shot.films.join(' ')}"><img src="${shot.still}" alt="" decoding="async" draggable="false"></span>`
}

// The film of the course that is about to be driven waits here with its first
// pictures decoded, so the loading screen opens on a moving picture.
const kept:HTMLVideoElement[]=[], ready=new WeakMap<HTMLVideoElement,Promise<boolean>>()
async function fetchFilm(video:HTMLVideoElement,name:string) {
  // The one-file edition is opened from the disk, where a page may fetch nothing.
  if(document.baseURI.startsWith('file:')) return false
  try {
    const answer=await fetch(new URL('films/'+name+'.webm',document.baseURI))
    if(!answer.ok) return false
    video.src=URL.createObjectURL(new Blob([await answer.arrayBuffer()],{type:'video/webm'}))
    return true
  } catch { return false }
}
function dropFilm(video:HTMLVideoElement) {
  if(video.src) URL.revokeObjectURL(video.src)
  video.removeAttribute('src')
}
export function warmFilm(name:string|undefined) {
  if(!name || typeof document==='undefined') return
  const at=kept.findIndex(v=>v.dataset.name===name)
  if(at>=0) return kept[at]
  const video=document.createElement('video')
  video.muted=video.defaultMuted=video.playsInline=true
  video.preload='auto'
  video.disablePictureInPicture=true
  video.tabIndex=-1
  video.dataset.name=name
  // Taken in its own weather, so no light is laid over it.
  if(/-piece$|^(mode|trophy)-/.test(name)) video.dataset.own=''
  ready.set(video,fetchFilm(video,name))
  kept.push(video)
  const spare=kept.length>3 ? kept.findIndex(v=>!v.isConnected && v!==video) : -1
  if(spare>=0) dropFilm(kept.splice(spare,1)[0])
  return video
}

const running=new WeakMap<HTMLElement,()=>void>()
/** Run the films of this frame. Each fades in on its first real picture; if none comes the still stands.
 * With `rest` the film lies on its first picture for so many ms, the still under it, before it moves (data-moves). */
export function runFilm(frame:HTMLElement|null|undefined, loop=true, rest=0) {
  const names=frame?.dataset.film?.split(' ')
  if(!frame || !names?.length || running.has(frame)) return
  let at=0, stopped=false
  const play=():HTMLVideoElement=>{
    const video=warmFilm(names[at%names.length])!, before=frame.querySelector('video')
    video.loop=loop && names.length===1
    video.classList.remove('on')
    try { video.currentTime=0 } catch { /* nothing decoded yet */ }
    const shown=()=>{
      if(stopped) return
      video.classList.add('on')
      frame.toggleAttribute('data-own','own' in video.dataset)
      if(rest) {
        video.pause()
        video.currentTime=0
        setTimeout(()=>{
          if(stopped || !video.isConnected) return
          frame.setAttribute('data-moves','')
          void video.play().catch(()=>{})
        },rest)
      }
      if(before && before!==video) setTimeout(()=>{if(!before.classList.contains('on') || frame.lastElementChild!==before) before.remove()},200)
    }
    if('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(shown)
    else (video as HTMLVideoElement).addEventListener('playing',shown,{once:true})
    if(loop && names.length>1) {
      video.onended=()=>{if(!stopped) {at++;play()}}
      warmFilm(names[(at+1)%names.length])
    }
    frame.append(video)
    void ready.get(video)?.then(there=>there && !stopped && video.isConnected ? video.play() : undefined).catch(()=>{})
    return video
  }
  running.set(frame,()=>{stopped=true})
  return play()
}
export function stopFilm(frame:HTMLElement|null|undefined) {
  if(!frame) return
  running.get(frame)?.()
  running.delete(frame)
  frame.removeAttribute('data-own')
  frame.removeAttribute('data-moves')
  for(const video of frame.querySelectorAll('video')) {
    video.onended=null
    video.pause()
    video.remove()
  }
}

const within=(place:HTMLElement|null|undefined)=>place ? place.matches('.film') ? [place] : [...place.querySelectorAll<HTMLElement>('.film')] : []
/** A screen of cards where only the one with the focus moves, or the first. Returns its end. */
export function followFilms(root:HTMLElement, of=(target:Element|null):HTMLElement|null|undefined=>target?.closest<HTMLElement>('button:has(.film)')) {
  let now:HTMLElement|null|undefined, wait=0
  const pick=(target:Element|null)=>{
    const next=of(target) ?? now ?? root.querySelector<HTMLElement>('.film')
    if(next===now) return
    within(now).forEach(stopFilm)
    now=next
    // Whoever hurries past does not start a film.
    clearTimeout(wait)
    wait=window.setTimeout(()=>{if(root.isConnected) for(const frame of within(now)) runFilm(frame)},140)
  }
  const follow=(e:Event)=>pick(e.target as Element)
  root.addEventListener('focusin',follow)
  pick(root.contains(document.activeElement)?document.activeElement:null)
  return ()=>{
    clearTimeout(wait)
    root.removeEventListener('focusin',follow)
    within(now).forEach(stopFilm)
  }
}
