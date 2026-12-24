import type { FieldContext } from './field'
import { tr } from './i18n'
import { VisitKey, VisitPlate } from './visit-glass'
import { wildlifeCount, type WildlifePlay } from './wildlife-play'

function caption(birds:boolean,index:number) {
  return birds ? [tr('Puffin','Lundi'),tr('Gull','Mávur'),tr('Oystercatcher','Tjaldur')][index] :
    [tr('Silver fins','Silfuruggar'),tr('Golden spots','Gullblettir'),tr('Coral fins','Rauðuggar')][index]
}
export function wildlifeConversation(birds:boolean,outro:boolean) {
  if(birds)return outro?
    tr('Look at that puffin! Aron Máni, save a place for these three by my kitchen window.',
      'Sjáið lundann! Aron Máni, geymdu pláss fyrir þessar þrjár myndir í eldhúsglugganum mínum.') :
    tr('Aron Máni and Jói, will you take three bird photos for me?',
      'Aron Máni og Jói, takið þið þrjár fuglamyndir handa mér?')
  return outro?
    tr('There goes the last one, back to its friends! Did you see those red fins, Aron Máni?',
      'Þarna syndir sá síðasti til vina sinna! Sástu rauðu uggana, Aron Máni?') :
    tr('See those ripples, Aron Máni and Jói? Guide the float there. When it dips, reel in and let the fish swim free!',
      'Sjáið þið gárurnar, Aron Máni og Jói? Færið flotið þangað. Þegar það sekkur, dragið inn og sleppið fiskinum aftur!')
}

function write(node:HTMLElement,text:string) {
  if(node.textContent!==text)node.textContent=text
}
const camera='<path fill="#5de8ee" stroke="#fff" stroke-width="3" d="M6 16H15L20 8H37L42 16H50V45H6Z"/><circle cx="28" cy="30" r="12" fill="#09203a" stroke="#fff" stroke-width="3"/><circle cx="25" cy="27" r="3" fill="#fff"/><circle cx="44" cy="21" r="2" fill="#ce3515"/>'
const fishing='<path d="M28 6V19" stroke="#fff" stroke-width="4"/><ellipse cx="28" cy="27" rx="11" ry="15" fill="#ff572a" stroke="#fff" stroke-width="3"/><path d="M18 27H38V34H18" fill="#fff"/><path d="M4 41Q10 36 16 41T28 41T40 41T52 41M9 48H47" fill="none" stroke="#5de8ee" stroke-width="4"/>'
const picture=(art:string)=>`<svg viewBox="0 0 56 56" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`

const smooth=(u:number)=>{const t=Math.max(0,Math.min(1,u));return t*t*(3-2*t)}
/** Seconds each line of the host lasts: Bettý's two recordings, Halli's words. */
const spoken={birds:[3.4,6.4],fishing:[4,3]} as const

export class WildlifeHud {
  private readonly root=document.createElement('div')
  private readonly ui
  private readonly birds:boolean
  private readonly plate
  private readonly key
  private previous=-1
  private said=0
  private act=''
  private slide?:{photo:HTMLElement,x:number,y:number,scale:number}
  constructor(ctx:FieldContext,private readonly play:WildlifePlay) {
    const {root}=this
    const birds=this.birds=play.kind==='birds'
    root.className='story-hud wildlife'
    root.dataset.kind=play.kind
    root.innerHTML=`
      <div class="visit-strip">${picture(birds?camera:fishing)}<b></b></div>
      <div class="wildlife-album" role="img">
        ${Array.from({length:wildlifeCount},(_,i)=>`<div><canvas width="640" height="480"></canvas><span>${caption(birds,i)}</span></div>`).join('')}
      </div>
      <div class="wildlife-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`
    const el=(s:string)=>root.querySelector<HTMLElement>(s)!
    this.ui={caption:el('.visit-strip b'),album:el('.wildlife-album'),frame:el('.wildlife-frame'),photos:[...root.querySelectorAll('canvas')]}
    this.plate=new VisitPlate(root)
    this.key=new VisitKey(root,ctx)
    ctx.hud.appendChild(root)
    for(const [i,photo] of this.ui.photos.entries()) {
      const saved=play.print(i)
      if(!saved)continue
      const image=new Image()
      image.onload=()=>{
        if(!root.isConnected)return
        photo.getContext('2d')?.drawImage(image,0,0,photo.width,photo.height)
        photo.parentElement!.classList.add('wildlife-print')
      }
      image.src=saved
    }
  }

  // Read the freshly rendered game frame before the browser clears its drawing
  // buffer. The HUD and the player's controls live outside the canvas. The
  // print holds what stood between the four corner marks, and starts there.
  private photograph() {
    const {index}=this.play
    const canvas=this.ui.photos[index]
    const source=this.root.ownerDocument.querySelector<HTMLCanvasElement>('#scene canvas')
    const brush=canvas.getContext('2d')
    if(!source?.width || !source.height || !brush)return
    const h=Math.min(source.height*.49,source.width*.6)
    const w=h*4/3
    brush.drawImage(source,(source.width-w)/2,(source.height-h)/2,w,h,0,0,canvas.width,canvas.height)
    const photo=canvas.parentElement!
    photo.classList.add('wildlife-print')
    const seen=this.ui.frame.getBoundingClientRect(), place=photo.getBoundingClientRect()
    if(place.width)this.slide={photo,x:seen.x+seen.width/2-place.x-place.width/2,y:seen.y+seen.height/2-place.y-place.height/2,scale:seen.height/place.height}
    const small=this.root.ownerDocument.createElement('canvas')
    small.width=240;small.height=180
    small.getContext('2d')?.drawImage(canvas,0,0,small.width,small.height)
    this.play.print(index,small.toDataURL('image/jpeg',.88))
  }

  /** hand: somebody follows or steers. */
  update(dt=0,hand=false,film=false) {
    const {birds,play,ui,root}=this
    const {phase,index,count,reward}=play
    if(phase==='done')return
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    write(ui.caption,phase==='outro' ? (birds?tr('Bettý’s album','Albúmið hennar Bettýjar'):tr('All swimming free','Allir frjálsir')) : caption(birds,index))
    if(this.previous!==count) {
      this.previous=count
      ui.album.setAttribute('aria-label',(birds?tr('Photos','Myndir'):tr('Released','Sleppt'))+' '+count+' / '+wildlifeCount)
      ui.photos.forEach((photo,i)=>photo.parentElement!.classList.toggle('wildlife-earned',i<count))
      if(reward && birds)this.photograph()
    }
    // The print stands a moment where it was taken and slides into its frame.
    const {slide}=this
    if(slide) {
      const left=reward?1-smooth((reward-.2)/.65):0
      slide.photo.style.transform=left?`translate(${slide.x*left}px,${slide.y*left}px) scale(${1+(slide.scale-1)*left})`:''
      slide.photo.style.zIndex=left?'2':''
      if(!left)this.slide=undefined
    }
    const framed=phase==='drive'&&play.focus>0&&!reward&&!play.leaving?'yes':'no'
    if(root.dataset.framed!==framed)root.dataset.framed=framed
    const taken=reward||play.leaving?'yes':'no'
    if(root.dataset.taken!==taken)root.dataset.taken=taken
    // Whoever speaks stands there until the recording is over, also when play has begun.
    if(!film) {
      if(phase!=='drive'&&this.act!==phase) {this.act=phase;this.said=0}
      else this.said+=dt
    }
    const secs=spoken[play.kind][Number(this.act==='outro')]
    const speaks=!film&&!!this.act&&this.said<secs+.5&&(phase!=='drive'||birds)
    // One thing at a time: the key comes when the words are gone.
    this.key.frame(dt,phase==='drive'&&!speaks&&!reward&&!play.leaving,hand,count>0)
    if(speaks)this.plate.show(birds?'betty':'halli',wildlifeConversation(birds,this.act==='outro'))
    else this.plate.hide()
  }
  dispose(){this.root.remove()}
}
