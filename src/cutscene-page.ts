import { stampArt } from './cutscene-ui'
import { reels, type Reel } from './cutscenes'
import { tr } from './i18n'

// Bíó: every film this family has seen, each with a frame of its own. Nobody
// has to read to choose one.

// A frame of the finished film, written by scripts/cutscene-stills.mjs --poster.
// Vite gives local URLs on desktop and data URLs in the standalone build; a reel
// without a frame shows its stamp.
const frames = import.meta.env?.MODE
  ? import.meta.glob<string>('./cutscenes/frames/*.jpg', { query: '?url', import: 'default', eager: true })
  : {}

export const bioTitle=()=>tr('Cinema','Bíó')
export const seenReels=(seen:readonly string[])=>reels.filter(r=>seen.includes(r.id))
export const reelTitle=({films:[{scene}]}:Reel)=>tr(scene.title.en,scene.title.is)

export function bioPage(seen:readonly string[]) {
  const shown=seenReels(seen)
  return `<section class="bio-page"><nav class="bio-strip" aria-label="${bioTitle()}">${shown.map(reel=>{
    const src=frames[`./cutscenes/frames/${reel.id}.jpg`], title=reelTitle(reel)
    return `<button class="bio-film" data-act="film-${reel.id}" aria-label="${title} · ${tr('Watch again','Horfa aftur')}">
      <span class="bio-frame" aria-hidden="true">${src?`<img src="${src}" alt="">`:stampArt(reel.films[0].scene.stamp??'neon')}</span>
      <b>${title}</b></button>`
  }).join('')}</nav></section>`
}

const strip='<svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h26v18H3ZM9 7v18M23 7v18M3 13h6M3 19h6M23 13h6M23 19h6M14 12l5 4-5 4Z"/></svg>'
/** The way in from the shelf. Nothing to see, no button. */
export const bioEntry=(seen:readonly string[])=>seenReels(seen).length
  ?`<button class="sh-door" data-act="films" aria-label="${bioTitle()}">${strip}</button>`:''
