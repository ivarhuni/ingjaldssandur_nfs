import * as T from 'three'
import type { FieldContext } from './field'
import type { Drive } from './types'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset } from './handset'
import { storyPortrait } from './story-portraits'
import { roadMachines, type MachineKind, type RoadworksPlay } from './roadworks-play'
import type { CueDirector } from './roadworks-voice'
import { assistive } from './hud-things'

// The same side views appear on the strip, the tool prompt and the card.
export function roadMachineIcon(kind:MachineKind) {
  const wheel=(x:number,r=6)=>'<circle cx="'+x+'" cy="35" r="'+r+'" fill="#12263b"/><circle cx="'+x+'" cy="35" r="'+(r*.45)+'" fill="#bdebf1"/>'
  const track='<rect x="5" y="30" width="36" height="11" rx="5" fill="#14283e"/><path d="M11 35.5h24" stroke="#c0dee6" stroke-dasharray="3 2" stroke-width="4"/>'
  const cab='<path fill="#14314b" d="M18 29V12h14l6 17Z"/><path fill="#bdebf1" d="M22 23v-8h8l3 8Z"/>'
  let body:string
  if(kind==='tracked'||kind==='wheeled')body=(kind==='tracked'?track:wheel(12)+wheel(32))+cab+
    '<g class="rw-arm"><path d="M4 29v-9h14v6h16L47 4l12 22-3 2-10-15-8 17Z"/><path d="m59 23 5 13-16 3 7-12Z"/></g>'
  else if(kind==='truck'||kind==='hauler')body=
    '<g class="rw-bed"><path d="M7 14h29l3-4h4l-5 17H11Z" transform="rotate('+(kind==='hauler'?-13:0)+' 11 27)"/></g>'+
    '<path d="M8 27h33V13h12l8 11v9H8Z"/><path fill="#a9e3ef" d="M45 22v-6h6l5 6Z"/>'+
    wheel(15)+wheel(28)+wheel(51,kind==='hauler'?8:6)
  else body=cab+(kind==='roller'?wheel(15,8)+'<g class="rw-drum"><path d="M5 18h16v8h25l4 7H6Z"/><circle cx="48" cy="31" r="11" fill="#688299"/><circle cx="48" cy="31" r="6"/></g>':
    track+'<g class="rw-blade"><path d="M4 29V18h15v6h23v6Zm34 1 17 4V20h6l-1 13 5 7H51v-4l-13-2Z"/></g>')
  return '<svg aria-hidden="true" viewBox="0 0 68 46" fill="#ffba35" stroke="#08192d" stroke-width="2" stroke-linejoin="round">'+body+'</svg>'
}
const tick='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="4" d="m3 12 6 6L21 6"/></svg>'
const pennant='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="#08192d" stroke-width="1.5" d="M5 2v20M5 3h14l-4 5 4 5H5Z"/></svg>'
const arrow='<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M12 1 2 12h6v10h8V12h6Z"/></svg>'
const horn='<svg aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" stroke="#08192d" stroke-width="1.6" d="M4 12h6l14-8v24l-14-8H4Z"/><path d="M27 10q3 6 0 12" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'
function text(el:HTMLElement,value:string){if(el.textContent!==value)el.textContent=value}
function attr(el:HTMLElement,name:string,value:string){if(el.dataset[name]!==value)el.dataset[name]=value}

export const machineName=(i:number)=>roadMachines[i].name
// The tool prompt's caption, for the grown-up: the verb of this stop.
export function toolCaption(play:Pick<RoadworksPlay,'kind'|'spot'|'success'|'mode'>) {
  if(play.success)return tr('Well done!','Vel gert!')
  const k=play.kind
  if(k==='tracked')return play.spot===1?tr('Smash the boulder','Brjóta steininn'):tr('Lift the rocks','Lyfta grjótinu')
  if(k==='dozer'&&play.mode==='pass')return tr('Push harder','Ýta fastar')
  if(k==='roller')return tr('Shake the drum','Hrista valsinn')
  return roadMachines.find(m=>m.kind===k)!.action
}

export type BoardInput={press:boolean,held:boolean}
export class WorkBoard {
  private readonly root=document.createElement('div')
  private readonly ui
  private step=-1
  private cue=-1
  private marks=''
  private strip=''
  private pressed=false
  private holding=false
  private pedal=false
  private release=()=>{this.pedal=this.holding=false}
  constructor(private readonly ctx:FieldContext) {
    const root=this.root
    root.className='roadworks'
    root.innerHTML=`
      <div class="rw-board">
        <div data-jobs aria-hidden="true"></div>
        <div class="rw-name"><span class="${assistive}" data-step></span><b></b><div data-stops role="img"></div></div>
      </div>
      <div class="rw-voice" role="status" aria-atomic="true">
        <div data-face></div>
        <div><b></b><p></p></div>
      </div>
      <button class="rw-pedal" data-pedal><kbd></kbd>${arrow}<span></span></button>
      <button class="rw-tool" data-tool><kbd></kbd><span data-verb></span><i></i><small></small></button>
      <div class="rw-horn" aria-hidden="true">${horn}<span></span></div>
      <div class="rw-stickers" aria-hidden="true"></div>`
    const el=(selector:string)=>root.querySelector<HTMLElement>(selector)!
    this.ui={jobs:el('[data-jobs]'),name:el('.rw-board b'),step:el('[data-step]'),marks:el('[data-stops]'),
      voice:el('.rw-voice'),face:el('[data-face]'),who:el('.rw-voice b'),line:el('.rw-voice p'),
      pedal:el('[data-pedal]'),pedalKey:el('[data-pedal] kbd'),pedalText:el('[data-pedal] span'),
      tool:el('[data-tool]'),toolKey:el('[data-tool] kbd'),verb:el('[data-verb]'),bar:el('[data-tool] i'),caption:el('[data-tool] small'),
      horn:el('.rw-horn'),hornText:el('.rw-horn span'),stickers:el('.rw-stickers')}
    this.ui.tool.addEventListener('pointerdown',e=>{
      this.ui.tool.setPointerCapture((e as PointerEvent).pointerId)
      this.pressed=this.holding=true
    })
    this.ui.tool.addEventListener('lostpointercapture',()=>{this.holding=false})
    this.ui.pedal.addEventListener('pointerdown',e=>{
      this.ui.pedal.setPointerCapture((e as PointerEvent).pointerId)
      this.pedal=true
    })
    this.ui.pedal.addEventListener('lostpointercapture',()=>{this.pedal=false})
    window.addEventListener('blur',this.release)
    ctx.hud.appendChild(root)
  }
  // The on-screen buttons work like the keys: a tap presses, a touch holds.
  controls(input:Drive):Drive&BoardInput {
    const press=!!input.item||this.pressed
    const held=press||this.holding||!!this.ctx.itemHeld?.()
    this.pressed=false
    return {...input,throttle:this.pedal?1:input.throttle,press,held}
  }
  update(play:RoadworksPlay,voice:Pick<CueDirector,'cue'|'index'>,dt=0) {
    const {root,ui,ctx}=this
    attr(root,'phase',play.phase)
    attr(root,'beat',play.beat)
    const wants=play.wants
    attr(root,'command',wants==='tool'||wants==='hold'?'press':wants)
    const working=play.work>0&&play.work<1||play.charging||play.pouring>=0&&play.pouring<1||play.mode==='pass'
    attr(root,'state',play.success?'success':working?'working':wants==='pedal'?'drive':'ready')
    // The six machines: stickers for the finished ones, gold where earned.
    const finale=play.mode==='finale'||play.phase==='done'
    const stamp=play.step+'-'+play.gold+'-'+finale
    if(this.strip!==stamp) {
      this.strip=stamp
      ui.jobs.innerHTML=roadMachines.map((m,i)=>{
        const done=i<play.step||finale
        return '<i class="'+(done?'past':i===play.step?'now':'')+(done&&play.gold&(1<<i)?' gold':'')+'">'+roadMachineIcon(m.kind)+'</i>'
      }).join('')
    }
    if(this.step!==play.step) {
      this.step=play.step
      text(ui.name,machineName(play.step))
      text(ui.step,tr('Machine','Vél')+' '+(play.step+1)+' / '+roadMachines.length)
      ui.verb.innerHTML=roadMachineIcon(play.kind)
      attr(ui.tool,'kind',play.kind)
    }
    // Spot marks: three pennants at the holes, a bar on the passes.
    const pass=play.spec.pass
    const marks=pass?'pass':play.spot+'-'+play.success
    if(this.marks!==marks) {
      this.marks=marks
      const done=play.spot+Number(play.success)
      ui.marks.innerHTML=pass?'<i class="rw-bar"><i></i></i>':[0,1,2].map(i=>'<i'+(i<done?' class="done">'+tick:'>'+pennant)+'</i>').join('')
      ui.marks.setAttribute('aria-label',pass?tr('Job in progress','Verk í gangi'):tr('Spots repaired','Loknir verkþættir')+' '+done+' / 3')
    }
    if(pass){const bar=ui.marks.querySelector<HTMLElement>('.rw-bar i');if(bar)bar.style.transform='scaleX('+play.progress.toFixed(3)+')'}
    // The caption toast for the current line.
    const cue=voice.cue
    if(this.cue!==voice.index) {
      this.cue=voice.index
      ui.voice.toggleAttribute('data-quiet',!cue)
      if(cue) {
        ui.face.innerHTML=storyPortrait(cue.speaker)+handset(cue.radio)
        text(ui.who,storyCast[cue.speaker].name)
        text(ui.line,cue.text)
      }
    }
    // Prompts: the seat that owns the button sees its own glyph.
    text(ui.toolKey,ctx.hint?.('item')||'V')
    text(ui.pedalKey,ctx.hint?.('throttle')||'W')
    text(ui.pedalText,play.kind==='hauler'&&!finale?tr('Hold to reverse','Haltu inni og bakkaðu'):tr('Hold to drive','Haltu inni og aktu'))
    ui.pedal.toggleAttribute('data-back',play.kind==='hauler'&&!finale)
    ui.pedal.toggleAttribute('data-want',wants==='pedal')
    const tool=wants==='tool'||wants==='hold'||play.success||working&&play.mode!=='pass'||
      play.mode==='pass'&&(play.kind==='dozer'||play.kind==='roller'||play.kind==='truck')
    ui.tool.toggleAttribute('hidden',!tool||finale)
    ui.tool.toggleAttribute('data-want',wants==='tool'||wants==='hold')
    text(ui.caption,toolCaption(play))
    const fill=play.kind==='wheeled'?play.charge:play.kind==='hauler'||play.kind==='truck'?play.tilt:play.work
    ui.bar.style.transform='scaleX('+Math.max(0,Math.min(1,fill)).toFixed(3)+')'
    ui.horn.toggleAttribute('hidden',wants!=='horn')
    text(ui.hornText,tr('Honk','Flauta'))
    // F4: the stickers slam on one after another.
    const shown=play.finale?.stickers??0
    if(ui.stickers.children.length!==shown) {
      ui.stickers.innerHTML=roadMachines.slice(0,shown).map((m,i)=>'<i class="'+(play.gold&(1<<i)?'gold':'')+'">'+roadMachineIcon(m.kind)+'</i>').join('')
    }
    void dt
  }
  dispose(){
    window.removeEventListener('blur',this.release)
    this.root.remove()
  }
}

// The glyph of the button, floating over the bucket, bed, blade or drum.
export class WorldGlyph {
  readonly sprite:T.Sprite
  private readonly canvas:HTMLCanvasElement
  private readonly texture:T.CanvasTexture
  private label=''
  private time=0
  constructor() {
    this.canvas=document.createElement('canvas')
    this.canvas.width=this.canvas.height=128
    this.texture=new T.CanvasTexture(this.canvas)
    this.texture.colorSpace=T.SRGBColorSpace
    this.sprite=new T.Sprite(new T.SpriteMaterial({map:this.texture,depthTest:false,transparent:true,toneMapped:false}))
    this.sprite.name='624 · button over the tool'
    this.sprite.renderOrder=10
    this.sprite.visible=false
  }
  update(dt:number,label:string,at:T.Vector3|undefined,hold:boolean) {
    this.time+=dt
    this.sprite.visible=!!at&&!!label
    if(!at||!label)return
    if(label!==this.label) {
      this.label=label
      const g=this.canvas.getContext('2d')
      if(g) {
        g.clearRect(0,0,128,128)
        g.fillStyle='#08192d';g.beginPath();g.roundRect(6,6,116,116,26);g.fill()
        g.fillStyle='#ffffff';g.beginPath();g.roundRect(14,10,100,100,20);g.fill()
        g.fillStyle='#08192d';g.font='800 '+(label.length>2?40:62)+'px system-ui,sans-serif'
        g.textAlign='center';g.textBaseline='middle';g.fillText(label,64,62,96)
      }
      this.texture.needsUpdate=true
    }
    const bounce=Math.abs(Math.sin(this.time*(hold?3:5)))
    this.sprite.position.copy(at).setY(at.y+.35*bounce)
    this.sprite.scale.setScalar(.7+(hold?.08*Math.sin(this.time*8):0))
  }
}

// The finish card: bright, six stickers, the heading and the three buttons.
// The empty slot on the right waits for the machine this road unlocks.
export function roadworksResult(gold:number) {
  const sticker=(m:typeof roadMachines[number],i:number)=>{
    const earned=!!(gold&(1<<i))
    return '<li class="'+(earned?'gold':'')+'">'+roadMachineIcon(m.kind)+
      '<span class="'+assistive+'">'+m.name+' · '+(earned?tr('Gold sticker','Gylltur límmiði'):tr('Sticker','Límmiði'))+'</span></li>'
  }
  const go=(id:string,label:string,outline:string)=>'<button class="action" data-act="'+id+'"><svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+outline+
    '" fill="none" stroke="currentColor" stroke-width="2.5"/></svg><span>'+label+'</span></button>'
  return `<section class="overlay story-result roadworks-result">
    <p>${tr('Road crew','Vegavinna')}</p>
    <h2>${tr('Road 624 is open again!','Vegur 624 er opinn á ný!')}</h2>
    <ol class="rw-card-stickers">${roadMachines.map(sticker).join('')}<li class="rw-slot" aria-hidden="true"></li></ol>
    <nav class="menu">
      ${go('story-menu',tr('Valley map','Kort af Sandinum'),'M4 7l8-3 8 3 8-3v21l-8 3-8-3-8 3ZM12 4v21M20 7v21')}
      ${go('story-retry',tr('Play again','Spila aftur'),'M5 6v8h8M5 14a11 11 0 1 1 2 9')}
      ${go('home',tr('Main menu','Aðalvalmynd'),'M3 15 16 4l13 11M6 13v15h7v-9h6v9h7V13')}
    </nav>
  </section>`
}
