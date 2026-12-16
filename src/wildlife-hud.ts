import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { storyPortrait } from './story-portraits'
import { wildlifeCount, type WildlifePlay } from './wildlife-play'

function caption(birds:boolean,index:number) {
  return birds ? [tr('Puffin','Lundi'),tr('Gull','Máfur'),tr('Oystercatcher','Tjaldur')][index] :
    [tr('Silver fins','Silfuruggar'),tr('Golden spots','Gullblettir'),tr('Coral fins','Rauðuggar')][index]
}
export function wildlifeConversation(birds:boolean,outro:boolean) {
  if(birds)return outro?
    tr('Look at that puffin! Aron Máni, save a place for these three by my kitchen window.',
      'Sjáið lundann! Aron Máni, geymdu pláss fyrir þessar þrjár myndir í eldhúsglugganum mínum.') :
    tr('Aron Máni and Jói, can you make me a little album? Follow each bird and take a photo when it’s ready.',
      'Aron Máni og Jói, getið þið búið til litla myndabók handa mér? Fylgið fuglinum og takið mynd þegar hann er tilbúinn.')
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
const star='<path d="M28 4 35 20 52 21 39 33 43 50 28 41 13 50 17 33 4 21 21 20Z" fill="#ffcd46" stroke="#fff" stroke-width="2"/>'
const picture=(art:string)=>`<svg viewBox="0 0 56 56" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`

export class WildlifeHud {
  private readonly root=document.createElement('div')
  private readonly ui
  private readonly birds:boolean
  private previous=-1
  constructor(private readonly ctx:FieldContext,private readonly play:WildlifePlay,
    private readonly confirm:()=>string,advance:()=>void) {
    const {root}=this
    const birds=this.birds=play.kind==='birds'
    const speaker=birds?'betty':'halli'
    root.className='story-hud wildlife'+(ctx.motion===false?'':' wildlife-motion')
    root.dataset.kind=play.kind
    root.innerHTML=`
      <div class="wildlife-title">${picture(birds?camera:fishing)}
        <div><small>${birds?'Sæbólsvík':'Áin'}</small><b></b></div>
      </div>
      <div class="wildlife-album" role="img">
        ${Array.from({length:wildlifeCount},(_,i)=>`<div>${picture(star)}<canvas width="240" height="180"></canvas><span>${caption(birds,i)}</span></div>`).join('')}
      </div>
      <div class="story-voice">
        <div data-face>${storyPortrait(speaker)}</div>
        <div class="story-words" role="status" aria-atomic="true">
          <b>${storyCast[speaker].name}</b><span>${storyCast[speaker].role}</span><p></p>
        </div>
        <button data-act="story-advance"><kbd></kbd><span></span></button>
      </div>
      <div class="wildlife-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="wildlife-cue" role="status" aria-atomic="true">
        <kbd></kbd><b></b><i></i>
      </div>`
    const el=(s:string)=>root.querySelector<HTMLElement>(s)!
    this.ui={caption:el('.wildlife-title b'),album:el('.wildlife-album'),
      photos:[...root.querySelectorAll('canvas')], words:el('.story-words p'),
      confirm:el('button kbd'),next:el('button span'),key:el('.wildlife-cue kbd'),
      action:el('.wildlife-cue b'),bar:el('.wildlife-cue i')}
    el('button').addEventListener('click',advance)
    ctx.hud.appendChild(root)
    for(const [i,photo] of this.ui.photos.entries()) {
      const saved=play.print(i)
      if(!saved)continue
      const image=new Image()
      image.onload=()=>{
        if(!root.isConnected)return
        photo.getContext('2d')?.drawImage(image,0,0)
        photo.parentElement!.classList.add('wildlife-print')
      }
      image.src=saved
    }
  }

  // Read the freshly rendered game frame before the browser clears its drawing
  // buffer. The HUD and the player's controls live outside the canvas.
  private photograph() {
    const {index}=this.play
    const canvas=this.ui.photos[index]
    const source=this.root.ownerDocument.querySelector<HTMLCanvasElement>('#scene canvas')
    const brush=canvas.getContext('2d')
    if(!source?.width || !source.height || !brush)return
    const h=Math.min(source.height*.78,source.width*.75)
    const w=h*4/3
    brush.drawImage(source,(source.width-w)/2,(source.height-h)/2,w,h,0,0,canvas.width,canvas.height)
    canvas.parentElement!.classList.add('wildlife-print')
    this.play.print(index,canvas.toDataURL('image/jpeg',.88))
  }

  update() {
    const {birds,play,ui,root}=this
    const {phase,index,count,ready,focus,reward}=play
    if(phase==='done')return
    if(root.dataset.phase!==phase)root.dataset.phase=phase
    write(ui.caption,phase==='outro' ? (birds?tr('Bettý’s album','Albúmið hennar Bettýjar'):tr('All swimming free','Allir frjálsir')) : caption(birds,index))
    if(this.previous!==count) {
      this.previous=count
      ui.album.setAttribute('aria-label',(birds?tr('Photos','Myndir'):tr('Released','Sleppt'))+' '+count+' / '+wildlifeCount)
      ui.photos.forEach((photo,i)=>photo.parentElement!.classList.toggle('wildlife-earned',i<count))
      if(reward && birds)this.photograph()
    }
    if(phase!=='drive') {
      const outro=phase==='outro'
      write(ui.words,wildlifeConversation(birds,outro))
      write(ui.confirm,this.confirm())
      write(ui.next,outro?tr('Finish','Ljúka'):tr('Let’s go!','Af stað!'))
      return
    }
    const guide=Math.abs(play.target-play.aim)<.24 || ready || reward?'':play.target>play.aim?'right':'left'
    if(root.dataset.guide!==guide)root.dataset.guide=guide
    const state=reward?'success':ready?'ready':'follow'
    if(root.dataset.state!==state)root.dataset.state=state
    const key=ready?'item':'throttle'
    write(ui.key,reward?'':this.ctx.hint?.(key)??(ready?'V':'↑'))
    write(ui.action,reward?
      (birds?tr('In the album!','Komin í albúmið!'):tr('Off you swim!','Syntu nú!')) : ready?
      (birds?tr('Take a photo!','Taktu mynd!'):tr('Reel in and release!','Dragðu inn og slepptu!')) :
      play.tip?tr('Hold this first','Haltu þessu fyrst inni') :
      birds?tr('Hold to follow the bird','Haltu inni og fylgdu fuglinum'):
        tr('Hold to guide the float','Haltu inni og færðu flotið'))
    ui.bar.style.transform=`scaleX(${focus})`
  }
  dispose(){this.root.remove()}
}
