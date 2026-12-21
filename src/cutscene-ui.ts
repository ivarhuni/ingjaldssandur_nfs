import type { Badge, Cutscene, MuteId, RivalCard, Stamp, TitleCard, Tool } from './cutscene'
import type { SceneScreen } from './cutscene-timeline'
import { lineText, tubeLevel } from './cutscene-timeline'
import { tubeAdvance, tubeLetters } from './cutscenes/tube-letters'
import { driverPortrait } from './driver-art'
import { handset } from './handset'
import type { DriverId } from './driver-roster'
import { tr } from './i18n'
import { storyCast, type StoryPerson, type StorySpeaker } from './story-book'
import { storyPortrait } from './story-portraits'

// The screen layer of every cutscene. It draws the numbers of screenAt() and
// keeps no clock of its own, so a paused film is a still picture.

// Each speaker keeps one colour in every caption and on the radio card.
export const speakerColour:Record<StorySpeaker,string>={
  arelia:'#ffc9d8',kristjan:'#ffd98a',brodir:'#8fd3ff',sigurvins:'#5fefff',betty:'#ff9d8a',gudni:'#a5e887',
  mundi:'#d6e36f',una:'#e3b6ff',halli:'#9fb4ff',gauja:'#ff9fd0',gummi:'#ffb84d',
}
// The six who never say a word: a name and a colour for what they mean, and the
// face they race with. The motorcyclist is 'kristjan' on the racing roster.
export const muteCast:Record<MuteId,{name:string,colour:string,driver:DriverId}>={
  logi:{name:'Logi',colour:'#ffe15a',driver:'logi'},eyrun:{name:'Eyrún Mamma',colour:'#ff8fb0',driver:'eyrun'},
  siggi:{name:'Siggi',colour:'#86e0c0',driver:'siggi'},halla:{name:'Halla Signý',colour:'#c9a7ff',driver:'halla'},
  kristjanG:{name:'Kristján Guðmunds',colour:'#b7c8d8',driver:'kristjan'},oskar:{name:'Kristján Óskar',colour:'#f2b79a',driver:'oskar'},
}
type Face = StoryPerson|MuteId
const mute=(who:Face):who is MuteId=>Object.hasOwn(muteCast,who)
const face=(who:Face)=>mute(who)?driverPortrait(muteCast[who].driver):storyPortrait(who)
/** Whose words a caption shows, and in which colour. */
const named=(who:StorySpeaker|MuteId)=>mute(who)?muteCast[who]:{name:storyCast[who].name,colour:speakerColour[who]}

const line=(d:string,extra='')=>`<path d="${d}"${extra}/>`
const svg=(box:string,body:string,kind='')=>`<svg${kind&&` class="${kind}"`} viewBox="${box}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const stamps:Record<Stamp,string>={
  // A row of lit letters becomes the saga's mark: a valley, a road, a light.
  neon:line('M6 74 30 28l14 22 16-34 30 58','  stroke="#29ff94"')+line('M14 88h68',' stroke="#ff1741"')+line('M48 88V66m0-10v-4',' stroke="#ffd54a"')+
    '<circle cx="78" cy="20" r="7" stroke="#5fefff"/>',
  sun:'<circle cx="48" cy="50" r="17" stroke="#ffd54a" fill="#ffd54a33"/>'+Array.from({length:10},(_,i)=>{
    const a=i*Math.PI/5,c=Math.cos(a),s=Math.sin(a)
    return line(`M${(48+c*26).toFixed(1)} ${(50+s*26).toFixed(1)}L${(48+c*36).toFixed(1)} ${(50+s*36).toFixed(1)}`,' stroke="#ffbd39"')
  }).join('')+line('M10 92q10-12 20 0q10-12 20 0q10-12 20 0q8-10 16 0',' stroke="#6fd36a"'),
  hoof:line('M34 18q-16 30 0 62q14 4 12-20q0-34-12-42ZM62 18q16 30 0 62q-14 4-12-20q0-34 12-42Z',' fill="currentColor"'),
  net:line('M8 24q40 22 80 0M14 44q34 20 68 0M22 64q26 16 52 0M30 82q18 8 36 0M8 24l22 58M88 24 66 82M30 33l10 51M66 33 56 84M48 37v48'),
  snowflake:line('M48 8v80M13 28l70 40M83 28 13 68M48 24l-9-8m9 8 9-8M48 72l-9 8m9-8 9 8M27 36l-12 2m12-2-4-11M69 60l12-2m-12 2 4 11M69 36l12 2m-12-2 4-11M27 60l-12-2m12 2-4 11'),
  cup:line('M28 14h40v22q0 22-20 22T28 36ZM28 20H14q0 20 16 22M68 20h14q0 20-16 22M48 58v16M32 84h32M36 74h24'),
}
const tools:Record<Tool,string>={
  wrench:line('M60 12q-18-4-24 10q-2 8 2 14L12 62q-4 8 2 14t14 2l26-26q8 4 16 0q12-8 8-24L66 40 52 26Z'),
  handset:line('M28 30h32v48H28ZM36 30V10M36 42h16M38 60h12M38 68h12'),
  rope:line('M20 60q0-30 26-30t26 22q0 18-24 18T28 56q0-12 16-12t16 10M72 52q10 14-2 28'),
  flag:line('M24 84V10q16-8 28 0t26 0v34q-14 8-26 0t-28 0'),
  bulb:line('M34 62q-14-12-14-28T46 10t26 24q0 16-14 28v10H34ZM36 80h20'),
  map:line('M10 22l24-8 24 8 24-8v56l-24 8-24-8-24 8ZM34 14v56M58 22v56'),
  spade:line('M62 12 78 28M70 20 42 48M48 34 22 60q-8 14-6 20q8 2 20-6l26-26Z'),
  rake:line('M82 12 38 60M18 46 56 82M18 46l-8 10M28 55l-8 10M37 64l-8 10M47 73l-8 10M56 82l-8 10'),
  bale:'<circle cx="46" cy="52" r="34"/>'+line('M46 52q8-8 12 2t-12 12-20-12 18-22 32 14')+line('M66 80h20'),
  wrap:'<circle cx="48" cy="50" r="34" fill="currentColor" fill-opacity=".22"/>'+line('M22 28 70 76M34 18 80 62M16 42l38 40'),
  mower:line('M8 34h80M20 34v14M48 34v14M76 34v14M12 52h16M40 52h16M68 52h16')+line('M14 84q2-12 8-16M28 86q0-12 6-18M46 86q0-12 6-18M62 86q0-12 6-18M78 86q0-12 6-18'),
  car:line('M6 62q0-12 14-14l14-16h26l16 16q14 2 14 14v6h-8M22 68h44M14 68H6v-6M40 34v14h34')+'<circle cx="22" cy="68" r="8"/><circle cx="74" cy="68" r="8"/>',
  kubb:line('M30 88V36h36v52ZM30 36l-4-22 12 10 10-14 10 14 12-10-4 22M30 52h36'),
  bun:line('M10 62q0-34 38-34t38 34q0 14-12 14H22Q10 76 10 62Z')+line('M48 62q-6-2-4-8t12-4 10 14-18 10-20-14 18-20'),
  cup:stamps.cup.replace(/ stroke="[^"]*"/g,''),
  heli:line('M12 22h66M45 22v12M28 34h26q22 2 24 22 0 8-10 8H36q-14 0-14-16M28 34l-8 14H6M6 38v18M52 34v18h24M30 78h44M40 64v14M62 64v14'),
  torch:line('M10 60 40 42l10 16-30 18ZM40 42l8-16 18 30-16 2M64 26l10-8M70 38l14-2M74 52l12 6'),
  drone:line('M34 44h28v14H34ZM34 46 20 36M62 46l14-10M36 58l-8 14M60 58l8 14M6 34h28M62 34h28M20 34v4M76 34v4')+'<circle cx="48" cy="64" r="5"/>',
  digger:line('M8 84h44M12 74h36q6 0 6 5t-6 5M18 74V54h22l4 20M28 54V40h12l2 14M44 60 58 22l22 18-4 20M76 60l-12 4q0 14 14 12t8-18Z'),
  blade:line('M10 36q38-12 76 0l4 32q-42 12-84 0ZM8 56q40 11 80 0M38 30V14h20v16M6 82q8-10 16 0 8-10 16 0 8-10 16 0 8-10 16 0 8-10 16 0'),
  point:line('M18 52h40M58 52q16-2 16-10T58 36H40l8-16q0-8-8-6L22 40q-6 6-4 12l4 22q4 8 14 8h16'),
}
const shield='<span class="cutscene-shield" aria-hidden="true"><b>624</b></span>'
const pedal=svg('0 0 64 64',line('M20 10h20q5 0 5 6l3 32q0 8-8 8H22q-8 0-7-8l1-32q0-6 4-6Z')+line('M22 22h18M21 32h20M21 42h21',' stroke-width="3"'))

export const stampArt=(stamp:Stamp)=>svg('0 0 96 100',stamps[stamp])
// Glass that nobody has lit. The letter that still tries is the round one.
function tubesHtml(text:string) {
  const word=text.toLocaleUpperCase('is'), live=Math.max(0,word.search(/Ó|(?<=E)O/))
  let x=0
  const glass=[...word].map((letter,i)=>{
    const strokes=tubeLetters[letter]??[], left=letter==='I'?x-1.3:x
    x+=tubeAdvance(letter)
    const d=strokes.map(s=>'M'+s.map(([u,v])=>`${(left+u).toFixed(2)} ${(8.4-v).toFixed(2)}`).join('L')).join('')
    return `<path class="glass" d="${d}"/><path class="shine" d="${d}"/>${i===live?`<path class="halo" d="${d}"/><path class="spark" d="${d}"/>`:''}`
  }).join('')
  return `<h1 class="cutscene-tubes" aria-label="${text}"><svg viewBox="-1 -.6 ${(x+.65).toFixed(2)} 10" aria-hidden="true" focusable="false">${glass}</svg></h1>`
}
const titleHtml=(card:TitleCard)=>card.unlit?tubesHtml(lineText(card)):`<div class="cutscene-stamp">${stampArt(card.stamp)}</div><h1>${lineText(card)}${card.shield?shield:''}</h1>`
/** A film's title card as it rests, with nothing running: what a loading screen
 *  shows while the world changes behind it, so the cut is never seen. Without a
 *  card it is the dark before the film. */
export const restingCard=(card?:TitleCard)=>`<div class="cutscene film-loading" role="status">
  <i class="cutscene-black" style="opacity:1"></i>${card?`<div class="cutscene-title" style="--hit:1;--drift:1;--late:1;--show:1">${titleHtml(card)}</div>`:''}</div>`

const set=(node:HTMLElement|SVGElement,name:string,value:string)=>{
  if(node.style.getPropertyValue(name)!==value)node.style.setProperty(name,value)
}
const num=(v:number,digits=3)=>String(Number(v.toFixed(digits)))

export interface SceneHud { ring:number, meter:number, seen:boolean }

export class CutsceneUi {
  readonly root:HTMLElement
  private readonly parts
  private title?:TitleCard
  private said=''
  private caller=''
  private row:readonly Badge[]=[]
  private rivals:readonly RivalCard[]=[]

  constructor(parent:HTMLElement) {
    const root=this.root=document.createElement('section')
    root.className='cutscene'
    root.innerHTML=`<i class="cutscene-grey"></i><i class="cutscene-iris"></i><i class="cutscene-veil"></i>
      <i class="cutscene-wipe"></i><i class="cutscene-bar top"></i><i class="cutscene-bar bottom"></i>
      <div class="cutscene-radio" aria-hidden="true"><span class="cutscene-face"></span><span class="cutscene-set"></span><span class="cutscene-meter"><i></i><i></i><i></i></span></div>
      <div class="cutscene-badges" aria-hidden="true"></div>
      <div class="cutscene-rivals"></div>
      <i class="cutscene-black"></i>
      <div class="cutscene-title"></div>
      <p class="cutscene-caption" role="status"><b></b><span></span></p>
      <div class="cutscene-skip" aria-hidden="true"><svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="31"/><circle class="ring" cx="36" cy="36" r="31" pathLength="1"/></svg>${pedal}</div>`
    const at=<T extends HTMLElement=HTMLElement>(name:string)=>root.querySelector<T>('.cutscene-'+name)!
    this.parts={black:at('black'),veil:at('veil'),iris:at('iris'),wipe:at('wipe'),grey:at('grey'),radio:at('radio'),face:at('face'),
      handset:at('set'),meter:at('meter'),badges:at('badges'),rivals:at('rivals'),title:at('title'),caption:at('caption'),skip:at('skip')}
    this.parts.handset.innerHTML=handset(true)
    parent.append(root)
  }

  open(scene:Cutscene) {
    this.root.hidden=false
    this.root.dataset.scene=scene.id
    this.root.setAttribute('aria-label',tr(scene.title.en,scene.title.is))
  }

  show(s:SceneScreen,{ring,meter,seen}:SceneHud) {
    const {root,parts}=this
    set(root,'--bars',num(s.bars))
    set(parts.black,'opacity',num(s.black))
    set(parts.veil,'opacity',num(s.veil))
    set(parts.iris,'--open',num(s.iris))
    parts.iris.hidden=s.iris>=1
    // Captions: the name in its colour, then the words, in one language.
    const words=s.caption?.text??'', who=s.caption&&(s.caption.line.shown??s.caption.line).who
    if(this.said!==words+who) {
      this.said=words+who
      const [name,text]=[parts.caption.children[0] as HTMLElement,parts.caption.children[1] as HTMLElement]
      name.textContent=who&&words?named(who).name:''
      text.textContent=words
      if(who)set(parts.caption,'--who',named(who).colour)
    }
    parts.caption.hidden=!words
    set(parts.caption,'opacity',num(Math.min(1,(s.caption?.age??0)/.12)))
    // The handset with the face of whoever is calling.
    const caller=s.radio?.line.who??''
    if(caller && caller!==this.caller) {
      this.caller=caller
      parts.face.innerHTML=storyPortrait(caller)
      set(parts.radio,'--who',speakerColour[caller])
    }
    parts.radio.hidden=!s.radio
    set(parts.radio,'--slide',num(s.radio?.slide??0))
    ;[...parts.meter.children].forEach((bar,i)=>set(bar as HTMLElement,'--level',num(Math.max(.12,Math.min(1,meter*(1.15-.3*Math.abs(i-1)))),2)))
    this.showBadges(s)
    this.showRivals(s)
    this.showTitle(s)
    set(parts.skip,'--ring',num(ring))
    set(parts.skip,'opacity',num(ring>0?1:s.bars>.5&&seen?.62:0))
  }

  /** The colour of a sign that has just come on, for .15 s. */
  wipe(colour:string,level:number) {
    set(this.parts.wipe,'background',colour)
    set(this.parts.wipe,'opacity',num(level*.35))
  }

  private showBadges({badges}:SceneScreen) {
    const row=badges.map(b=>b.badge)
    if(row.length!==this.row.length||row.some((b,i)=>b!==this.row[i])) {
      this.row=row
      this.parts.badges.innerHTML=row.map(b=>`<span class="cutscene-badge"><i>${face(b.who)}</i><em>${svg('0 0 96 96',tools[b.tool])}</em></span>`).join('')
    }
    badges.forEach(({age},i)=>{
      const u=Math.min(1,age/.32), pop=1-(1-u)**3*(1+2.2*u)
      set(this.parts.badges.children[i] as HTMLElement,'--in',num(pop))
    })
  }

  private showRivals({rivals}:SceneScreen) {
    const cards=rivals.map(r=>r.card)
    if(cards.length!==this.rivals.length||cards.some((c,i)=>c!==this.rivals[i])) {
      this.rivals=cards
      this.parts.rivals.innerHTML=cards.map(card=>`<article class="kappakort${card.half?' half '+card.half:''}">
        <div class="kappakort-board${card.empty?' empty':''}"><div class="kappakort-face">${card.empty?'':face(card.who)}${card.mate?face(card.mate):''}</div>
        ${card.heart?svg('0 0 90 90',line('M45 74C35 63 4 44 9 24Q17 0 44 22Q64 1 80 19C95 42 55 67 45 74Z'),'chalk-heart'):''}
        <h2 style="--letters:${card.name.length}" aria-label="${card.name}">${[...card.name].map((c,i)=>`<span style="--i:${i}">${c===' '?'&nbsp;':c}</span>`).join('')}</h2>
        <p class="kappakort-car">${tr(card.machine.en,card.machine.is)}</p>
        ${card.line?`<q>${tr(card.line.en,card.line.is)}</q>`:''}</div></article>`).join('')
    }
    let grey=0
    rivals.forEach(({card,age},i)=>{
      const node=this.parts.rivals.children[i] as HTMLElement
      // One grammar every time: slam, name, boast, sleeve. The short card
      // keeps the beats and loses the boast.
      const k=card.dur===6?1:.5, slam=.15*k, write=1.2*k, talk=2*k, sleeve=card.dur-.6
      const u=Math.max(0,Math.min(1,(age-slam)/.22))
      set(node,'--slam',num(1-(1-u)**3))
      set(node,'--jolt',num(u>=1?Math.exp(-(age-slam-.22)*16)*Math.sin((age-slam-.22)*70):0))
      set(node,'--name',num(Math.max(0,(age-write)/(.5*k))))
      set(node,'--talk',num(Math.max(0,Math.min(1,(age-talk)/.18))))
      set(node,'--sleeve',num(Math.max(0,Math.min(1,(age-sleeve)/.5))))
      grey=Math.max(grey,Math.min(1,age/.12)*(1-Math.max(0,Math.min(1,(age-card.dur+.3)/.3))))
    })
    set(this.parts.grey,'opacity',num(grey))
  }

  private showTitle({title,black}:SceneScreen) {
    const {title:node}=this.parts
    node.hidden=!title
    if(!title) {this.title=undefined;return}
    if(this.title!==title.card) {
      const {card}=title
      this.title=card
      node.innerHTML=titleHtml(card)
    }
    const {age}=title
    // The slam lands in three frames, the rest only breathes.
    const hit=Math.min(1,age/.11)
    set(node,'--hit',num(hit))
    set(node,'--drift',num(Math.min(3,age)/3))
    if(title.card.unlit)set(node,'--tube',num(tubeLevel(age)))
    set(node,'--late',num(Math.max(0,Math.min(1,(age-.28)/.2))))
    // The black of a card is whole from cut to cut; a fade takes the words.
    set(node,'--show',num(Math.min(1,age/.06)*(1-black)))
  }

  close() {this.root.hidden=true}
  remove() {this.root.remove()}
}
