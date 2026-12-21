import { WheelHud } from './story-wheels'
import { callBadge, sheepPath, showCall } from './story-call'
import { handset, storyCall } from './handset'
import { storyPortrait } from './story-portraits'
import { christmasEntry } from './christmas-hud'
import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyBook, storyCast, type StoryId, type StoryLine } from './story-book'
import type { StoryAction, StoryPlay } from './story-play'
import type { StoryPage } from './story-games'
import type { StoryHero } from './story-controls'
import { assistive, lightRow, nearPips, pacePips, thingRow } from './hud-things'
import { answersRadio } from './story-horn'

// The chapter list and driving prompt use matching pictures. The awards in
// Aron's logbook show what he draws after each drive.
const drawings = {
  assist:'M16 2l4.5 9.1 10 1.5-7.2 7 1.7 10L16 25l-9 4.6 1.7-10-7.2-7 10-1.5Z',
  sheep:sheepPath,
  mow:'M3 27h26M8 22 5 12l8 8L12 5l6 14 7-11-2 12 6-3M4 22h24',
  rake:'M16 3v16M5 20h22v7M5 27v-7l11-7 11 7M12 20v7m8-7v7',
  bale:'M12 6a9 10 0 1 0 .1 0H20a9 10 0 1 1 0 20H12M12 16q0-3 3-1c3 4-4 8-7 3s3-10 9-6M22 11h5m-4 9h4',
  wrap:'M5 9q0-4 5-4h12q5 0 5 4v14q0 4-5 4H10q-5 0-5-4ZM6 13l19-7M5 20l22-8M7 26l20-8',
  rubbish:'M4 9h24M12 8V4h8v4M7 10l2 18h14l2-18M13 14v9m6-9v9',
  feed:'M3 15h26l-4 9H7ZM9 24l-2 5m16-5 2 5M7 13 5 8l7 4-1-9 6 9 5-8 1 8 5-4',
  bonfire:'M13 23C2 18 13 12 12 4q7 2 7 11l5-6q5 9-5 14M6 24l20 5M26 24 6 29',
  snowmobile:'M3 15h11l5-6 8 9-6 3H6ZM16 6h4l-1 3M22 21l4 5m-7 0h9l2-2M7 21q-6 6 0 6h6q3 0 6-6',
  rally:'M5 29V5q5-3 11 0t11 0v13q-5 3-11 0T5 18M5 11q5-3 11 0t11 0M12 4v13m8-11v13',
  barn:'M2 15 7 6l9-3 9 3 5 9M5 13v15h22V13M11 28V17h10v11M11 17l10 11m0-11L11 28M14 10h4',
  check:'M5 17l7 7L28 7',
  next:'M8 6l10 10L8 26M17 6l10 10-10 10',
  bolt:'M18 2 4 19h10l-1 11 15-18H17Z',
  replay:'M5 6v8h8M5 14a11 11 0 1 1 2 9',
  book:'M16 8Q9 3 3 6v19q6-3 13 2 7-5 13-2V6q-6-3-13 2v19',
  home:'M3 15 16 4l13 11M6 13v15h7v-9h6v9h7V13',
  grass:'M6 28C4 16 16 6 28 4Q26 25 6 28ZM3 30l17-18',
  hay:'M6 4l7 11-8 10 10 3 12-2-8-11 7-11-12 2ZM11 5l4 9m6-9-4 9m-5 10 4-8 4 9M10 14h12m-11 3h10',
  pancake:'M3 11q0-4 6-4l16 6q5 1 4 7t-7 5L6 19q-4-2-3-8ZM25 13c-5-1-9 10-3 12s6-8 3-8q-2 0-2 3M6 12l11 4',
  bow:'M13 13Q4 1 3 9v10q2 4 10-2m6-4Q28 1 29 9v10q-2 4-10-2M13 12h6v6h-6ZM14 19l-5 8m9-8 5 8M7 13l5 2m13-2-5 2',
  shell:'M13 26 3 15C-1 8 7 4 10 6Q16 0 22 6C26 4 33 10 29 15L19 26ZM10 6l5 16m7-16-5 16M5 12l7 9m15-9-7 9M11 25l-1 4h12l-1-4',
  wool:'M8 23C0 20 1 11 7 10Q6 3 14 5Q20 0 24 9C32 8 32 20 27 20Q26 29 18 26Q11 32 8 23ZM9 17c-3-6 7-10 10-4s-4 9-6 5 1-4 2-3M24 13q2 6-3 8',
  cocoa:'M5 11h19v10q-1 7-9 7h-2q-8 0-8-7ZM24 13q7-2 6 4t-6 5M9 7q-2-2 0-4m5 4q-2-2 0-4m5 4q-2-2 0-4M14 18q-2-3-5 1-1 1-2 0 3 5 7 1 4 4 7-1-1 1-2 0-3-4-5-1Z',
  horn:'M11 13.5A5 5 0 1 0 11 18.5ZM11 14h6l11-7v18l-11-7h-6',
  radio:'M11 9V2M8 9h14v21H8ZM11 13h8v6h-8ZM11 23h8M11 26h8M25 6q3 3 0 6M28 3q5 6 0 12',
}
const icon=(id:keyof typeof drawings)=>`<svg aria-hidden="true" focusable="false" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="${drawings[id]}"/></svg>`
export { icon as storyIcon }
const chapterLabel=()=>tr('Chapter','Kafli')

export function storyPicker(selected:number, completed:readonly string[], checkpoints?:Partial<Record<StoryId,{step:number}>>|null,motion=true,films='') {
  const total=storyBook.filter(c=>completed.includes(c.id)).length
  const chapters=storyBook.map((chapter,i)=>{
    const done=completed.includes(chapter.id), resume=checkpoints?.[chapter.id]
    const state=resume?tr('Continue','Halda áfram'):done?tr('Play again','Spila aftur'):tr('Play','Spila')
    const label=chapter.steps[resume?.step??0]?.label??chapter.steps[0].label
    return `<button data-act="story-${i}" class="story-choice${i===selected?' selected':''}"
        aria-label="${chapterLabel()} ${i+1} · ${chapter.title} · ${state} · ${label}${done?' · '+chapter.reward:''}">
      <span class="story-row">${icon(chapter.id)}<b>${chapter.title}</b>
        ${resume?`<em>${state}</em>`:done?icon('check'):'<i>'+icon('next')+'</i>'}
      </span>
      <span class="story-preview">
        <small>${state}</small>
        <strong>${chapter.title}</strong>
        <span>${done&&!resume?tr('Souvenir','Minjagripur')+' · '+chapter.reward:label}</span>
      </span>
    </button>`
  }).join('')
  return `<section class="story-picker">
    <div class="story-family">
      <div>${storyPortrait('joi')}${storyPortrait('aron')}</div>
      <p>Aron Máni ${tr('and','og')} ${storyCast.joi.name}</p>
    </div>
    <p class="story-count"><span aria-hidden="true">${tr('Stickers','Límmiðar')}</span>
      <span class="story-stickers" aria-hidden="true">${storyBook.map(c=>completed.includes(c.id)?
        '<i class="got">'+icon(c.id)+'</i>':'<i></i>').join('')}</span>
      <span class="${assistive}">${tr('Chapters completed','Loknir kaflar')} ${total} / ${storyBook.length}</span></p>
    <nav class="menu story-menu" aria-label="${tr('Chapters','Kaflar')}">
      ${christmasEntry(motion)}
      ${chapters}
      <button class="story-garage" data-act="garage">${icon('barn')} ${tr('Barn at Brekka','Hlaða á Brekku')}</button>${films}
    </nav>
  </section>`
}

// The page's score as stamped pips; the header names the number for
// assistive technology separately.
const pagePips=(score:number,total:number)=>
  '<span data-pips aria-hidden="true">'+thingRow(score,total,icon('check'),'inked')+'</span>'

function souvenir(id:StoryId) {
  if(id==='rally')return '<div class="story-pair">'+storyPortrait('joi')+storyPortrait('aron')+'</div>'
  const marks={
    sheep:'sheep',mow:'grass',rake:'hay',bale:'pancake',wrap:'bow',rubbish:'shell',
    feed:'wool',bonfire:'cocoa',snowmobile:'rally',
  } as const
  return icon(marks[id])
}

export function storyPageReplay(game?:StoryPage,id=game?.id) {
  if(!id)return ''
  const label=tr('Play this again','Spila leikinn aftur')
  return `<button class="action" data-act="story-page-replay" aria-label="${game?label+' · '+game.play.title:label}">
    ${icon(id)}<span>${label}</span>${icon('replay')}<i>${icon('next')}</i></button>`
}

export const chapterCover=(id:StoryId)=>{
  const chapter=storyBook.find(c=>c.id===id)!
  return `<div class="story-pair">${storyPortrait('joi')}${storyPortrait('aron')}</div>
    <div class="story-page-header">
      <span data-bookmark>${icon(chapter.id)}</span>
      <b>${chapter.title}</b>
    </div>`
}

export const pageSnapshot=(id:StoryId,title:string,score:number,total:number)=>`<div class="story-page-header">
    <span data-bookmark>${icon(id)}</span>
    <b>${title}</b><span class="story-page-count">${pagePips(score,total)}</span>
  </div><canvas width="960" height="480"></canvas>`

// A closed book means starting the whole chapter again. Keep the
// illustrated activity open when only its current page would be lost.
export function pausedChapter(ui:HTMLElement,index:number) {
  const chapter=storyBook[index]
  const cover=document.createElement('aside')
  cover.className='story-snapshot story-cover'
  cover.setAttribute('aria-hidden','true')
  cover.innerHTML=chapterCover(chapter.id)
  ui.append(cover)
}

// Keep the same illustration, bookmark and score visible next to Pause.
// Copy the frozen frame once, without ticking or redrawing the game.
export function pausedPage(ui:HTMLElement,hud:HTMLElement,game:StoryPage) {
  if(game.id==='feed')game.release(undefined,true)
  const original=hud.querySelector<HTMLCanvasElement>('.story-page canvas')
  if(!original)return
  const {title,score,total}=game.play
  const page=document.createElement('aside')
  page.className='story-snapshot'
  page.setAttribute('aria-hidden','true')
  page.innerHTML=pageSnapshot(game.id,title,score,total)
  ui.append(page)
  const picture=page.querySelector('canvas')!
  picture.getContext('2d',{alpha:false})?.drawImage(original,0,0,picture.width,picture.height)
}

export function storyResult(index:number) {
  const chapter=storyBook[index]
  const action=(name:string,label:string,picture:keyof typeof drawings)=>
    `<button class="action" data-act="${name}">${icon(picture)}<span>${label}</span><i>${icon('next')}</i></button>`
  return `<section class="overlay story-result">
    <div class="story-prize">${souvenir(chapter.id)}<span>${tr('Souvenir','Minjagripur')}<strong>${chapter.reward}</strong></span></div>
    <p><span aria-hidden="true">${tr('Chapter complete','Kafla lokið')}</span><span class="${assistive}">${tr('Chapter '+(index+1)+' complete',(index+1)+'. kafla lokið')}</span></p>
    <h2>${chapter.title}</h2>
    <nav class="menu">
      ${index+1<storyBook.length?action('story-next',tr('Next chapter','Næsti kafli'),'next'):''}
      ${action('story-retry',tr('Play again','Spila aftur'),'replay')}
      ${action('story-menu',tr('Chapters','Kaflar'),'book')}
      ${action('home',tr('Main menu','Aðalvalmynd'),'home')}
    </nav>
  </section>`
}

function interaction(action:StoryAction) {
  switch(action) {
    case 'call':return tr('Call her over!','Kallaðu á kindina!')
    case 'bale':return tr('Roll it up!','Rúllaðu upp!')
    case 'wrap':return tr('Wrap it up!','Pakkaðu inn!')
    case 'stack':return tr('Help stack the bales!','Stöflum saman!')
    case 'load':return tr('Grab the hay!','Gríptu heyið!')
    case 'feed':return tr('Drop some hay!','Gefðu hey!')
    case 'collect':return tr('Grab the bag!','Gríptu pokann!')
    case 'sort':return tr('Help sort the rubbish!','Flokkum saman!')
    case 'wood':return tr('Grab the bundle!','Gríptu búntið!')
    case 'deliver':return tr('Help unload the wood!','Réttum þeim timbrið!')
    default:return tr('Help out','Hjálpa til')
  }
}

export function storyDirection(bearing:number) {
  const degrees=Math.round(bearing*180/Math.PI)
  const direction=Math.abs(degrees)>155?tr('Turn around','Snúðu við'):
    degrees>15?tr('Right','Til hægri'):degrees< -15?tr('Left','Til vinstri'):tr('Ahead','Beint áfram')
  return {degrees,direction}
}

export function storyPrompt(story:Pick<StoryPlay,'interact'|'progress'|'inRange'|'goal'>) {
  if(story.interact && (story.inRange || story.progress>0)) {
    const label=story.goal.action==='stack'?tr('The bales are stacking up!','Rúllurnar fara í stafla!'):
      story.goal.action==='sort'?tr('The bags are going in the bin!','Pokarnir fara í gáminn!'):
      tr('The grown-ups take it from here!','Fullorðna fólkið tekur við!')
    return {key:null,label}
  }
  return {key:'throttle' as const,label:story.progress>0?tr('That’s it!','Svona já!'):
    tr('Hold to follow the arrow','Haltu inni og fylgdu örinni')}
}

// Announce each success once. A reset never costs progress, and no countdown
// or flicker competes with the next marker on the road. The marks on the
// task's track show how many; the number is only for assistive technology.
export function storySuccess(story:Pick<StoryPlay,'spark'|'haste'|'helped'>,coop=false) {
  if(!story.spark)return ''
  return tr('Got it!','Komið!')+
    (coop && story.helped?tr(' · Teamwork!',' · Samvinna!'):story.haste?tr(' · Boost!',' · Nitró!'):'')
}

export function storySuccessLabel(story:Pick<StoryPlay,'spark'|'streak'>) {
  return story.spark?tr('Goal','Markmið')+' '+story.streak:''
}

// How near the next stop is, as pips under the arrow, and how fast the
// car rolls, as chevrons. The numbers stay for assistive technology.
export function storyDistance(metres:number) {
  return {pips:nearPips(metres),label:Math.max(0,Math.round(metres))+' m'}
}

// The guided top speed of each chapter in m/s, as StoryPlay.controls caps
// the pedal (src/story-play.ts): full pedal fills the chevrons.
const guidedTop:Partial<Record<StoryId,number>>={rally:46,snowmobile:20,mow:7,rake:7,sheep:10}

export function storySpeed(metresPerSecond:number,chapter?:StoryId) {
  const top=chapter?guidedTop[chapter]??15:25
  return {pips:pacePips(metresPerSecond,top),reverse:metresPerSecond<-.05,
    label:(metresPerSecond<-.05?'R ':'')+Math.round(Math.abs(metresPerSecond)*3.6)}
}

// The drive HUD's fixed markup. Numbers go only into its assistive nodes:
// the distance, the speed, the page tally and the goal count.
export const storyHudMarkup=()=>`
      <div class="story-task">
        <span data-picture></span>
        <div><small data-chapter></small><b data-task></b><span data-track></span></div>
      </div>
      <div class="story-compass" role="img">
        <span data-pointer><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4" stroke-linejoin="round"/></svg></span>
        <span data-near aria-hidden="true">${'<i></i>'.repeat(5)}</span>
        <b data-distance class="${assistive}"></b>
      </div>
      <div class="story-wheels" hidden></div>
      <div class="story-spark" role="status">${icon('check')}${icon('bolt')}<span></span><small class="${assistive}"></small></div>
      <div class="story-page">
        <div class="story-page-header">
          <span data-bookmark></span>
          <div><small data-page-chapter></small><b data-page-title></b></div>
          <div class="story-page-count"><span data-pips aria-hidden="true"></span>
            <b data-tally class="${assistive}" role="status" aria-atomic="true"></b></div>
        </div>
        <canvas width="1440" height="720" role="img"></canvas>
        <div class="story-voice">
          <div data-face></div>
          <div class="story-words" role="status" aria-atomic="true">
            <b data-name></b><span data-role></span><p data-words></p>
          </div>
          <span class="story-kvitta" role="img"><kbd></kbd>${icon('horn')}${icon('radio')}</span>
          <button data-act="story-advance"><kbd></kbd><span></span>${icon('next')}</button>
        </div>
        <button class="story-page-play">
          <span class="story-page-keys">
            <span class="story-page-face" data-helper-face role="img"></span><kbd data-help></kbd>
            <span>${tr('or','eða')}</span>
            <span class="story-page-face" data-driver-face role="img"></span><kbd data-pedal></kbd>
            <svg aria-hidden="true" viewBox="0 0 56 64" fill="#fffcea" stroke="#10283c" stroke-width="4" stroke-linejoin="round">
              <path d="M15 55 5 39c-4-8 4-13 9-7l4 5V10c0-8 10-8 10 0v12c3-5 8-4 9 1 4-3 8-1 8 4 4-2 8 1 7 7l-2 11-6 11v5H18Z"/>
              <path d="M18 51h29v9H18Z" fill="#40cddb"/>
            </svg>
          </span>
          <span data-instruction></span>
        </button>
      </div>
      <div class="story-instruments">
        ${callBadge}
        <div class="story-assist" hidden>${icon('assist')}<kbd></kbd><b></b></div>
        <div class="story-command" role="status" aria-atomic="true"><kbd></kbd><b></b><i></i></div>
        <div class="story-speed"><span data-reset></span>
          <em data-pace aria-hidden="true">${'<i></i>'.repeat(5)}</em><small class="${assistive}"><strong></strong> km/h</small></div>
      </div>`

function write(node:HTMLElement,value:string) {
  if(node.textContent!==value)node.textContent=value
}

type StoryHint='item'|'throttle'|'reset'

// Every word the drive HUD and its pages show for one state of the story.
// The HUD writes exactly these into visible text, so a test over every
// state of every chapter sees what the child sees.
export function storyHudWords(story:StoryPlay,coop:boolean,hint:(action:StoryHint)=>string|undefined,confirm:()=>string) {
  const {phase,chapter}=story
  const line=story.quietLeg?undefined:story.line
  const who=line&&storyCast[line.speaker]
  const item=hint('item')??'V'
  const words={
    item,heading:chapter.title,spark:storySuccess(story,coop),helperTask:interaction(story.goal.action),
    name:who?.name??'',role:who?.role??'',line:line?.text??'',
    confirm:'',next:'',task:'',key:'',command:'',reset:'',kvitta:'',
    caption:chapter.title,title:'',pedal:'',instruction:'',
  }
  const game=story.game
  if(game) {
    const pedal=hint('throttle')??'W'
    words.title=game.play.title
    words.pedal=pedal
    words.instruction=game.won?tr('Well done!','Vel gert!'):game.releasePedal?
      tr('Release '+pedal+' and press again','Slepptu '+pedal+' og ýttu aftur'):game.play.hint
  } else if(phase==='intro'||phase==='outro') {
    const last=story.lineIndex===chapter[phase].length-1
    words.confirm=confirm()
    words.next=!last?tr('Next','Áfram'):phase==='intro'?tr('Let’s go!','Af stað!'):tr('Finish','Ljúka')
  } else if(phase==='drive') {
    const prompt=storyPrompt(story)
    words.task=chapter.steps[story.step].label
    words.key=prompt.key?hint(prompt.key)??'W':'✓'
    words.command=prompt.label
    // Kvitta. In a pair the seat HUD shows each seat's key by its badge,
    // so the strip's button is the picture alone.
    const key=hint('reset')??'R'
    words.kvitta=coop?'':key
    words.reset=key+'  '+tr('Horn','Flauta')
  }
  return words
}

export class StoryHud {
  private readonly root=document.createElement('div')
  private readonly ui
  private lastLine?:StoryLine
  private lastGoal?:StoryPlay['goal']
  private chapter?:StoryId
  private wheels?:WheelHud
  private angle=Infinity
  private progress=-1
  private near=-1
  private pace=-1
  private game?:StoryPage
  private pageDriver?:StoryHero
  // What a Kvitta press sounds like now, and what the button last showed.
  private radio?:boolean
  private shownRadio?:boolean
  private shownKey?:string

  constructor(private readonly ctx:FieldContext, advance:()=>void, private readonly confirm:()=>string) {
    const root=this.root
    root.className='story-hud'
    root.innerHTML=storyHudMarkup()
    const el=(selector:string)=>root.querySelector<HTMLElement>(selector)!
    this.ui={
      picture:el('[data-picture]'), chapter:el('[data-chapter]'), task:el('[data-task]'), track:el('[data-track]'),
      compass:el('.story-compass'), pointer:el('[data-pointer]'), distance:el('[data-distance]'), near:el('[data-near]'),
      spark:el('.story-spark span'), streak:el('.story-spark small'), voice:el('.story-voice'),
      call:el('[data-pen-hint]'), assist:el('.story-assist'), helperKey:el('.story-assist kbd'), helperTask:el('.story-assist b'),
      face:el('[data-face]'), name:el('[data-name]'), role:el('[data-role]'), words:el('[data-words]'),
      confirm:el('button kbd'), next:el('button span'), key:el('.story-command kbd'),
      kvitta:el('.story-kvitta'), kvittaKey:el('.story-kvitta kbd'),
      command:el('.story-command b'), progress:el('.story-command i'), speed:el('.story-speed strong'), pace:el('[data-pace]'), reset:el('[data-reset]'),
      page:el('.story-page'), canvas:el('canvas') as HTMLCanvasElement, play:el('.story-page-play'),
      bookmark:el('[data-bookmark]'), caption:el('[data-page-chapter]'), title:el('[data-page-title]'),
      pips:el('[data-pips]'), tally:el('[data-tally]'), instruction:el('[data-instruction]'),
      pedal:el('[data-pedal]'), help:el('[data-help]'),
      helperFace:el('[data-helper-face]'), driverFace:el('[data-driver-face]'),
    }
    el('button').addEventListener('click',advance)
    const {canvas,play}=this.ui
    const point=(e:PointerEvent)=>{
      const bounds=canvas.getBoundingClientRect()
      return {x:(e.clientX-bounds.left)*960/bounds.width,y:(e.clientY-bounds.top)*480/bounds.height}
    }
    let contact:{id:number,page:StoryPage}|undefined
    let key:{name:string,page:StoryPage}|undefined
    const releaseKey=()=>{
      key?.page.release(undefined,true)
      key=undefined
    }
    for(const target of [canvas,play]) {
      target.addEventListener('pointerdown',e=>{
        if(!this.game || !e.isPrimary || e.button!==0)return
        // A canvas press precedes the focused button's blur. Hand off
        // before starting the stroke so that blur cannot release it.
        releaseKey()
        contact={id:e.pointerId,page:this.game}
        target.setPointerCapture(e.pointerId)
        this.game.press(target===canvas?point(e):undefined)
      })
      const end=(e:PointerEvent)=>{
        if(contact?.id!==e.pointerId)return
        const {page}=contact
        contact=undefined
        const cancel=e.type!=='pointerup'
        const last=!cancel&&target===canvas&&(page.id==='feed'||page.id==='rubbish')&&canvas.clientWidth?point(e):undefined
        page.release(last,cancel)
      }
      target.addEventListener('pointerup',end)
      target.addEventListener('pointercancel',end)
      target.addEventListener('lostpointercapture',end)
      // A touch ends on its original target even after Pause hides it.
      // Cancel only that lift's synthetic click, never a new menu press.
      target.addEventListener('touchend',e=>{
        if(ctx.hud.hidden)e.preventDefault()
      },{passive:false})
    }
    canvas.addEventListener('pointermove',e=>{
      if(contact?.id===e.pointerId && e.buttons===1)contact.page.move(point(e))
    })
    // Field controls normally consume Enter and Space. A player using Tab
    // can still press and hold this native button with either key.
    play.addEventListener('keydown',e=>{
      if(e.key!=='Enter' && e.key!==' ')return
      e.preventDefault()
      if(e.repeat || key || !this.game || contact?.page===this.game)return
      key={name:e.key,page:this.game}
      key.page.press()
    })
    play.addEventListener('keyup',e=>{
      if(key?.name===e.key)releaseKey()
    })
    play.addEventListener('blur',releaseKey)
    play.addEventListener('click',e=>{
      const page=this.game
      if(e.detail===0 && page && !key && contact?.page!==page){page.press();page.release()}
    })
    ctx.hud.appendChild(root)
  }

  // A swap changes the people beside the keys. The live bindings below
  // can change separately when a controller rejoins on resume.
  private pagePlayers(driver?:StoryHero) {
    if(driver===this.pageDriver)return
    this.pageDriver=driver
    const {play,helperFace,driverFace}=this.ui
    play.toggleAttribute('data-pair',!!driver)
    if(!driver)return
    const helper=driver==='aron'?'joi':'aron'
    helperFace.innerHTML=storyPortrait(helper)
    helperFace.setAttribute('aria-label',storyCast[helper].name)
    driverFace.innerHTML=storyPortrait(driver)
    driverFace.setAttribute('aria-label',storyCast[driver].name)
  }

  private page(game:StoryPage,coop:boolean,words:ReturnType<typeof storyHudWords>) {
    const {ui,root}=this
    const {play}=game
    if(game!==this.game) {
      this.game=game
      root.dataset.game=game.id
      if(!ui.canvas.width)ui.canvas.width=1440
      root.dataset.cue='game'
      ui.page.dataset.total=String(play.total)
      ui.page.toggleAttribute('data-motion',game.motion)
      ui.bookmark.innerHTML=icon(game.id)
      ui.caption.textContent=words.caption
      ui.title.textContent=words.title
      ui.canvas.setAttribute('aria-label',play.title+' · '+play.hint)
    }
    if(ui.page.dataset.score!==String(play.score)) {
      ui.page.dataset.score=String(play.score)
      ui.pips.innerHTML=thingRow(play.score,play.total,icon('check'),'inked')
      write(ui.tally,play.score+' / '+play.total)
      ui.page.toggleAttribute('data-won',game.won)
    }
    this.pagePlayers(coop?this.ctx.driverHero?.():undefined)
    write(ui.help,words.item)
    write(ui.pedal,words.pedal)
    if(ui.play.hasAttribute('data-point-at-pedal')!==game.pointAtPedal)
      ui.play.toggleAttribute('data-point-at-pedal',game.pointAtPedal)
    if(ui.play.hasAttribute('data-release')!==game.releasePedal)
      ui.play.toggleAttribute('data-release',game.releasePedal)
    write(ui.instruction,words.instruction)
    if(ui.play.hasAttribute('data-pressed')!==game.active)ui.play.toggleAttribute('data-pressed',game.active)
    game.draw(ui.canvas)
  }

  update(story:StoryPlay,speed:number,coop=false) {
    const {ui,root}=this
    const {phase,chapter,quietLeg,canHelp}=story
    const hint=(action:StoryHint)=>this.ctx.hint?.(action)
    const words=storyHudWords(story,coop,hint,()=>this.confirm())
    const call=coop?undefined:story.penHint
    showCall(ui.call,call,call?words.item:'')
    const helped=coop && phase==='drive' && !story.game && story.helped
    const offer=coop && story.baleCue ? story.baleCue==='bale' : canHelp
    if(root.hasAttribute('data-can-help')!==offer)root.toggleAttribute('data-can-help',offer)
    if(root.hasAttribute('data-helped')!==helped)root.toggleAttribute('data-helped',helped)
    // The roll and key sit beside the helper's portrait. No second prompt
    // at the moment the tractor reaches a row they already prepared.
    const assist=coop && offer && !story.baleCue
    if(ui.assist.hidden===assist)ui.assist.hidden=!assist
    if(assist) {
      write(ui.helperKey,words.item)
      write(ui.helperTask,words.helperTask)
    }
    if(phase==='done')return
    // The field loop's rule: a carried line, or the radio transmitting,
    // takes the press as the radio's answer. The seat HUD reads the flag.
    const hud=this.ctx.hud
    const radio=answersRadio(phase,story.carried || !!hud.hasAttribute?.('data-transmitting'))
    if(this.radio!==radio) {
      this.radio=radio
      hud.toggleAttribute?.('data-kvitta-radio',radio)
    }
    if(chapter.id==='rally') {
      this.wheels??=new WheelHud(root.querySelector('.story-wheels')!,this.ctx.motion!==false)
      this.wheels.update(story)
    }
    const line=quietLeg?undefined:story.line
    if(this.chapter!==chapter.id) {
      this.chapter=chapter.id
      ui.picture.innerHTML=icon(chapter.id)
      ui.chapter.textContent=words.heading
    }
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    write(ui.spark,words.spark)
    write(ui.streak,storySuccessLabel(story))
    if(root.hasAttribute('data-boost')!==story.haste)root.toggleAttribute('data-boost',story.haste)
    if(ui.voice.hidden!==quietLeg)ui.voice.hidden=quietLeg
    if(this.lastLine!==line) {
      this.lastLine=line
      if(line) {
        ui.face.innerHTML=storyPortrait(line.speaker)+handset(storyCall(story)||story.overRadio)
        ui.name.textContent=words.name
        ui.role.textContent=words.role
        ui.words.textContent=words.line
      } else {
        // Never announce a welcome over the radio before the car arrives.
        ui.face.replaceChildren()
        ui.name.textContent=ui.role.textContent=ui.words.textContent=''
      }
    }
    if(story.game) {this.page(story.game,coop,words);return}
    if(this.game) {
      this.game=undefined
      delete root.dataset.game
      // Release both backing stores while the 3D drive resumes.
      ui.canvas.width=0
    }
    if(phase!=='drive') {
      write(ui.confirm,words.confirm)
      write(ui.next,words.next)
      return
    }
    const {goal,goals,target}=story
    if(this.lastGoal!==goal) {
      this.lastGoal=goal
      ui.task.textContent=words.task
      ui.track.innerHTML=goals.map((_,i)=>`<i class="${i<target?'past':i===target?'now':''}"></i>`).join('')
      ui.track.setAttribute('role','img')
      ui.track.setAttribute('aria-label',tr('Target','Markmið')+' '+(target+1)+' / '+goals.length)
    }
    const {degrees,direction}=storyDirection(story.bearing)
    if(this.angle!==degrees) {
      this.angle=degrees
      ui.pointer.style.transform='rotate('+degrees+'deg)'
    }
    const distance=storyDistance(story.distance)
    if(ui.distance.textContent!==distance.label || ui.compass.dataset.turn!==direction) {
      ui.distance.textContent=distance.label
      ui.compass.dataset.turn=direction
      ui.compass.setAttribute('aria-label',direction+' · '+distance.label)
    }
    this.near=lightRow(ui.near,distance.pips,this.near)
    const prompt=storyPrompt(story)
    const mode=prompt.key??'busy'
    if(root.dataset.cue!==mode)root.dataset.cue=mode
    write(ui.key,words.key)
    write(ui.command,words.command)
    const percent=Math.round(story.progress*100)
    if(this.progress!==percent) {
      this.progress=percent
      ui.progress.style.transform='scaleX('+percent/100+')'
    }
    const pace=storySpeed(speed,chapter.id)
    write(ui.speed,pace.label)
    this.pace=lightRow(ui.pace,pace.pips,this.pace)
    if(ui.pace.hasAttribute('data-reverse')!==pace.reverse)ui.pace.toggleAttribute('data-reverse',pace.reverse)
    write(ui.reset,words.reset)
    this.kvittaButton(words.kvitta)
  }

  // The radio strip's pictured Kvitta button: the bound key with the
  // handset while a press answers the radio, with the horn otherwise.
  private kvittaButton(key:string) {
    const {kvitta,kvittaKey}=this.ui
    if(this.shownKey===key && this.shownRadio===this.radio)return
    this.shownKey=key
    this.shownRadio=this.radio
    kvitta.toggleAttribute('data-radio',!!this.radio)
    kvittaKey.textContent=key
    kvitta.setAttribute('aria-label',(key?key+' · ':'')+(this.radio?tr('Answer the radio','Svara í talstöðina'):tr('Horn','Flauta')))
  }

  dispose() {
    this.root.remove()
    this.ctx.hud.removeAttribute?.('data-kvitta-radio')
  }
}
