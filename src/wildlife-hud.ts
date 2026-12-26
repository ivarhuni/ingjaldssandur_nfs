import type { FieldContext } from './field'
import { tr } from './i18n'
import { GlassPlate, GlassStrip, PairKey } from './glass'
import { wildlifeCount, type WildlifePlay } from './wildlife-play'

export function caption(index:number) {
  return [tr('Puffin','Lundi'),tr('Gull','Mávur'),tr('Oystercatcher','Tjaldur')][index]
}
export function wildlifeConversation(outro:boolean) {
  return outro?
    tr('Lovely pictures! I am hanging them up in the kitchen.','Fínar myndir! Ég hengi þær upp í eldhúsinu.') :
    tr('Aron Máni and Jói, will you take three bird photos for me?',
      'Aron Máni og Jói, takið þið þrjár fuglamyndir handa mér?')
}

const camera='<svg viewBox="0 0 56 56" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><path fill="#5de8ee" stroke="#fff" stroke-width="3" d="M6 16H15L20 8H37L42 16H50V45H6Z"/><circle cx="28" cy="30" r="12" fill="#09203a" stroke="#fff" stroke-width="3"/><circle cx="25" cy="27" r="3" fill="#fff"/><circle cx="44" cy="21" r="2" fill="#ce3515"/></svg>'

const smooth=(u:number)=>{const t=Math.max(0,Math.min(1,u));return t*t*(3-2*t)}

export class WildlifeHud {
  private readonly root=document.createElement('div')
  private readonly ui
  private readonly strip
  private readonly plate
  private readonly key
  private previous=-1
  private slide?:{photo:HTMLElement,x:number,y:number,scale:number}
  constructor(ctx:FieldContext,private readonly play:WildlifePlay) {
    const {root}=this
    root.className='wildlife'
    root.innerHTML='<div class="wildlife-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>'
    // The three photographs are the pips of this visit: a frame each, until it is taken.
    this.strip=new GlassStrip(root,{picture:camera})
    const album=document.createElement('div')
    album.className='wildlife-album'
    album.setAttribute('role','img')
    album.innerHTML=Array.from({length:wildlifeCount},(_,i)=>'<div><canvas width="640" height="480"></canvas><span>'+caption(i)+'</span></div>').join('')
    this.strip.root.append(album)
    this.ui={album,frame:root.querySelector<HTMLElement>('.wildlife-frame')!,photos:[...root.querySelectorAll('canvas')]}
    this.plate=new GlassPlate(root)
    this.key=new PairKey(root,ctx)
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
    const {play,ui,root}=this
    const {phase,count,reward}=play
    if(phase==='done')return
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    if(this.previous!==count) {
      this.previous=count
      ui.album.setAttribute('aria-label',tr('Photos','Myndir')+' '+count+' / '+wildlifeCount)
      if(reward)this.photograph()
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
    const {plate}=this, end=phase==='outro'
    plate.frame(dt,film)
    if(!film&&phase!=='drive')plate.tell('betty',wildlifeConversation(end),{clip:end?'host-birds-outro-1':'host-birds-1'})
    const speaks=!film&&plate.showing
    // One thing at a time: the key comes when the words are gone.
    this.key.frame(dt,phase==='drive'&&!speaks&&!reward&&!play.leaving,hand,count>0)
  }
  dispose(){this.root.remove()}
}
