import { SplatHud } from './hud-splat'
import { tr } from './i18n'
import { styleTag } from './item-style'
import { warningTime } from './item-seam'
import type { Profile } from './profile'
import type { ItemEvent, RaceItems } from './race-items'

// Two bits per lesson. The field stays absent on profiles that have never
// seen one, and both local players count toward the same three showings.
const lessons=['slide','release','air','draft','fuse','hitch','glove'] as const
type Lesson=typeof lessons[number]
export function itemLessons(profile:Pick<Profile,'itemHints'>,save:()=>void) {
  return (lesson:Lesson)=>{
    const shift=lessons.indexOf(lesson)*2, seen=profile.itemHints ?? 0
    if(((seen>>shift)&3)===3)return false
    profile.itemHints=seen+(1<<shift)
    save()
    return true
  }
}
let teach=itemLessons({},()=>{})
export function bindItemHints(p:Profile,save:()=>void) {teach=itemLessons(p,save)}

const glove='M9 25L4 16Q3 10 8 12L12 16V6Q15 1 17 6V14V4Q20 0 22 5V14V7Q25 3 27 8V16V11Q31 9 31 14V22L26 30H13Z'
const symbols:Record<Lesson,string>={
  glove:'<circle cx="18" cy="18" r="17"/><path d="'+glove+'" fill="currentColor" stroke="#12334b"/>',
  hitch:'<path d="M15 13L21 7Q31 1 31 13L23 21Q19 24 16 20M21 23L15 29Q5 35 5 23L13 15Q17 12 20 16M13 23L23 13" stroke-width="4"/>',
  fuse:'<path fill="currentColor" d="M4 7H14V17H4ZM4 21H14V31H4ZM24 10L33 19L24 28V23H19V15H24Z"/>',
  draft:'<path d="M4 14L18 4L32 14M4 24L18 14L32 24M8 31L18 24L28 31" stroke-width="4"/>',
  air:'<path d="M18 30L7 19L2 7L15 12L18 21L21 12L34 7L29 19ZM6 15L14 18M30 15L22 18" fill="currentColor"/>',
  slide:'<path d="M3 24Q15 19 10 33M13 22Q24 17 21 29M8 15L11 7L24 4L30 12L32 18L10 23Z" fill="currentColor"/><path d="M13 14L15 10L22 8L26 11Z" fill="#12334b" stroke="none"/>',
  release:'<path d="M17 32L21 19L9 21L22 3L20 15L31 13Z" fill="currentColor"/>',
}
const button='<circle cx="49" cy="18" r="11" fill="#fff8d3"/><path d="M46 12H52V16H56V21H52V25H46V21H42V16H46Z" fill="#12334b" stroke="none"/>'
const pictogram=(lesson:Lesson,press:boolean)=>'<svg aria-hidden="true" viewBox="0 0 '+(press?62:36)+' 36" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+symbols[lesson]+(press?button:'')+'</svg>'

function notice(e:ItemEvent):[Lesson,string,string] | undefined {
  if(e.kind==='block' && e.tags===styleTag.block)return ['hitch',tr('Blocked!','Varið!'),'mint']
  if(e.kind==='style' && !e.heat)switch(e.tags){
    case styleTag.catch:return ['glove',tr('Caught!','Gripið!'),'mint']
    case styleTag.fumble:return ['glove',tr('Oops!','Úps!'),'gold']
    case styleTag.fuse:return e.level===3?['fuse',tr('Triple!','Þrenna!'),'pink']:['fuse',tr('Double!','Tvenna!'),'gold']
    case styleTag.draft:return ['draft',tr('Draft!','Kjölsog!'),'ice']
    default:return ['hitch',tr('Hitch','Krókur'),'gold']
  }
  if(e.heat && (e.kind==='use' || e.kind==='style')){
    const tags=e.tags ?? 0
    if(tags&styleTag.air)return ['air','','white']
    if(tags&styleTag.release)return ['release','',e.heat===3?'pink':'gold']
    if(tags&styleTag.slide)return ['slide','','ice']
  }
}

export class StyleHud {
  readonly node=document.createElement('div')
  private last?:RaceItems
  private serial=0
  private until=0
  private hintUntil=0
  private lesson?:Lesson
  private label=''
  private ink=''
  private key=''
  private amount=-1
  private wake=-1
  private distance=-1
  private readonly splat:SplatHud

  // screen: all that this driver sees.
  constructor(parent:HTMLElement,private rack:HTMLElement,screen=parent) {
    this.node.className='hud-style'
    this.node.setAttribute('role','status')
    this.node.hidden=true
    parent.append(this.node)
    this.splat=new SplatHud(screen)
  }

  update(items:RaceItems,time:number,active:boolean) {
    if(this.last!==items){
      this.last=items
      this.serial=this.until=this.hintUntil=0
    }
    this.splat.update(items,active)
    const s=items.player
    const on=active && items.pockets>1
    const glove=on ? items.catchOf?.() : undefined
    const distance=glove ? Math.round(24*glove.eta/warningTime) : 0
    if(distance!==this.distance){
      if(distance || this.distance>0)this.rack.style.setProperty('--ring-gap',distance/100+'em')
      this.distance=distance
    }
    const ring=glove ? glove.ready?'go':'wait' : ''
    if((this.rack.dataset.glove ?? '')!==ring){
      if(ring)this.rack.dataset.glove=ring
      else delete this.rack.dataset.glove
    }
    this.rack.classList.toggle('is-hitched',on && !!s.trail)
    if(on)for(const e of items.events){
      if(e.id<=this.serial)continue
      this.serial=e.id
      const own=e.racer===items.playerIndex
      if(!own && !(e.tags===styleTag.catch && e.owner===items.playerIndex))continue
      const result=notice(e)
      if(!result)continue
      const [lesson,label,ink]=result
      this.until=time-e.age+1.5
      this.hintUntil=own && teach(lesson)?time-e.age+1.2:0
      this.lesson=lesson
      this.label=label
      this.ink=ink
    }
    const hint=time<this.hintUntil
    const call=time<this.until && (!!this.label || hint)
    const draft=s.sog>0 || s.sogReady>0
    const hold=on ? items.hitchProgress : 0
    const hitch=s.trail || hold>0
    const icon=glove?'glove':hitch?'hitch':call?this.lesson:draft?'draft':undefined
    if(!on || !icon){
      if(!this.node.hidden)this.node.hidden=true
      this.key=''
      return
    }
    const label=glove?'':hitch?s.trail?tr('Release ↓','Slepptu ↓'):tr('Hold for hitch','Haltu til að krækja'):call?this.label:''
    const ink=glove?glove.ready?'mint':'gold':hitch?'gold':call?this.ink:'ice'
    const press=glove?glove.ready:hitch?!s.trail:hint && icon!=='fuse' && icon!=='draft'
    const key=icon+ink+label+press
    if(this.key!==key){
      this.key=key
      this.node.hidden=false
      this.node.dataset.ink=ink
      this.node.classList.toggle('is-fusion',icon==='fuse')
      this.node.innerHTML=pictogram(icon,press)+(label?'<b>'+label+'</b>':'')
    }
    // Keep a live wake meter even while another call owns the words.
    const wake=draft?Math.round(100*(s.sogReady>0?s.sogReady/4:s.sog)):0
    if(wake!==this.wake){
      this.wake=wake
      this.node.classList.toggle('has-wake',wake>0)
      this.node.style.setProperty('--wake',wake+'%')
    }
    const amount=hitch&&!s.trail?Math.round(100*hold):icon==='draft'?wake:0
    if(amount!==this.amount){
      this.amount=amount
      this.node.style.setProperty('--fill',amount+'%')
    }
  }
}
