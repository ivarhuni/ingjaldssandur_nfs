import type { Nav } from '../input'
import { EASE_IN, POP } from '../flow'
import { portraitColumns, seenRows, shelfMove, type ShelfMemory } from './move'

const upright=()=>matchMedia('(orientation:portrait)').matches

export interface ShelfStage {
  /** The card that stands in focus or that he comes back to. */
  readonly current:string
  /** An arrow, the stick or the direction pad. True when something else stands in focus now. */
  nav(a:Nav):boolean
  dispose():void
}
/** Life in the shelf: focus, the panel under it, the mouse, and a photograph that has just been taken. */
export function mountShelf(ui:HTMLElement,motion:boolean,arrives:boolean):ShelfStage {
  const root=ui.querySelector<HTMLElement>('.story-shelf')!, all=<E extends HTMLElement>(what:string)=>[...root.querySelectorAll<E>(what)]
  const cards=all<HTMLButtonElement>('.sh-card'), notes=all('[data-preview]')
  const step=root.querySelector<HTMLButtonElement>('.sh-step'), drive=root.querySelector<HTMLButtonElement>('.sa-drive')!, launch=root.querySelector<HTMLButtonElement>('.sa-go')!
  const rows=all('.sh-row').map(row=>[...row.querySelectorAll<HTMLElement>('.sh-card')].map(c=>c.dataset.act!))
  const mast=all<HTMLButtonElement>('.sh-mast button').map(b=>b.dataset.act!)
  const memory:ShelfMemory={card:cards.find(c=>c.tabIndex===0)?.dataset.act??rows[0][0]}
  root.classList.toggle('sh-living',motion)
  root.classList.toggle('sh-arriving',motion&&arrives)

  const cardAt=(act:string)=>cards.find(c=>c.dataset.act===act)
  const inSight=()=>{
    const on=root.ownerDocument.activeElement
    if(upright()&&on?.classList.contains('sh-card'))on.scrollIntoView({block:'nearest'})
  }
  // A finger or a turned screen is a new place to set out from.
  const forget=()=>{memory.column=undefined}
  const turned=()=>{forget();inSight()}
  let hover:number|undefined
  const settle=()=>window.clearTimeout(hover)
  function select(event:Event) {
    settle()
    const on=(event.target as Element).closest<HTMLButtonElement>('.sh-card,.sh-step')
    if(!on)return
    const stepping=on===step
    for(const card of cards) {
      card.setAttribute('aria-current',String(card===on))
      if(!stepping)card.tabIndex=card===on?0:-1
    }
    step?.setAttribute('aria-current',String(stepping))
    const act=on.dataset.act!
    if(!stepping)memory.card=act
    for(const note of notes)note.hidden=note.dataset.preview!==act
    const own=notes.find(n=>n.dataset.preview===act)?.dataset
    launch.hidden=!own?.go
    launch.lastElementChild!.textContent=own?.go??''
    drive.hidden=!own?.driveLabel
    if(own?.driveLabel)drive.setAttribute('aria-label',own.driveLabel)
    inSight()
  }
  // The pointer crosses other cards on its way. Only where it rests is looked at.
  function preview(event:PointerEvent) {
    settle()
    const card=(event.target as Element).closest<HTMLButtonElement>('.sh-card')
    if(!card||card===root.ownerDocument.activeElement||event.pointerType==='touch')return
    hover=window.setTimeout(()=>{forget();card.focus({preventScroll:true})},105)
  }
  const play=()=>cardAt(memory.card)?.click()
  root.addEventListener('focusin',select)
  root.addEventListener('pointermove',preview)
  root.addEventListener('pointerleave',settle)
  root.addEventListener('pointerdown',forget)
  launch.addEventListener('click',play)
  window.addEventListener('resize',turned)
  inSight()

  const landing=root.querySelector<HTMLElement>('.sh-landing')
  if(landing&&motion) {
    const tick=landing.querySelector('.sh-tick'), count=root.querySelector('.sh-count b')
    landing.querySelector('.album-print')?.animate([{translate:'0 -26%',scale:'1.55',rotate:'9deg',opacity:0},{translate:'0 0',scale:'1',rotate:'0deg',opacity:1}],{duration:380,easing:POP,fill:'backwards'})
    tick?.animate([{scale:'0'},{scale:'1'}],{duration:220,delay:380,easing:POP,fill:'backwards'})
    count?.animate([{scale:'1'},{scale:'1.45'},{scale:'1'}],{duration:220,delay:380,easing:POP})
  }
  return {
    get current() {return memory.card},
    nav(a) {
      const on=root.ownerDocument.activeElement as HTMLElement|null
      const {to,column,edge}=shelfMove({rows:seenRows(rows,upright()?portraitColumns:undefined),mast,flip:'story-flip',step:step?.dataset.act},memory,on?.dataset.act??'',a)
      memory.column=column
      if(edge&&motion)on?.animate([{translate:'0 0'},{translate:edge*6+'px 0'},{translate:'0 0'}],{duration:180,easing:EASE_IN})
      const target=root.querySelector<HTMLElement>('[data-act="'+to+'"]')
      if(!target||target===on)return false
      target.focus({preventScroll:true})
      return true
    },
    dispose() {
      settle()
      root.removeEventListener('focusin',select)
      root.removeEventListener('pointermove',preview)
      root.removeEventListener('pointerleave',settle)
      root.removeEventListener('pointerdown',forget)
      launch.removeEventListener('click',play)
      window.removeEventListener('resize',turned)
    },
  }
}
