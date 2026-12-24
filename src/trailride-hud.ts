import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import { storyVoiceClips } from './story-voices'
import { idleHelp, type TrailDrive } from './trailride-drive'
import { KeySign } from './visit-glass'

const paths={
  six:'M3 10h26v17H3Zm7 0V6h12v4M3 17h26M9 16v4m14-4v4',
  sled:'m16 2 4.4 8.9 9.6 1.2-7 7 1.8 9.8-8.8-4.7-8.8 4.7L9 19l-7-7 9.6-1.1Z',
  home:'M2 15 16 4l14 11M6 12v16h7v-9h6v9h7V12',
  wheel:'M16 3a13 13 0 1 0 .01 0M16 10a6 6 0 1 0 .01 0',
  horn:'M3 13v6h5l12 7V6L8 13Zm21-1a5 5 0 0 1 0 8m3-13a11 11 0 0 1 0 18',
  bell:'M6 22h20l-3-5v-6a7 7 0 0 0-14 0v6ZM13 26q3 5 6 0M2 8 1 14m29-6 1 6',
  rope:'M25 24a12 12 0 1 1 3-8l1 13m-6-13a7 7 0 1 0-7 7c6 0 5-8 0-6',
}
function icon(id:keyof typeof paths){
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
}
/** inStory: the ride is the next step of the story (FieldContext.onTrail). */
export function words(play:TrailDrive,inStory=false){
  const done=play.phase==='outro'
  switch(play.kind){
    case 'six':return done?
      tr('You brought all three! Now I can fix the tractor.','Þið funduð allt! Nú get ég gert við traktorinn.'):
      tr('Aron and Jói, bring my spare wheel, rope and toolbox back to Ástún.',
        'Aron og Jói, sækið varadekkið, reipið og verkfærakassann minn fyrir mig.')
    case 'quad':return done?
      tr('The bells are home. Can you hear the whole flock?','Bjöllurnar eru komnar heim. Heyrið þið í allri hjörðinni?'):
      tr('My bells are scattered on the hill. Ring them on your way back to Brekka!',
        'Bjöllurnar mínar fuku um hlíðina! Hringið þeim á leiðinni heim að Brekku.')
    case 'sled':return done?
      tr('The whole sky’s lit up! I saw you from Brekka.','Það ljómar allur himinninn! Ég sá ykkur frá Brekku.'):
      inStory?tr('The radio is stuck in the hut on the heath. Follow the stars down with it!',
        'Útvarpið er fast í kofanum á heiðinni. Fylgið stjörnunum niður með það!'):
      tr('Catch the stars on the way down from Sandsheiði. Jump to make them shine!',
        'Grípið stjörnurnar á leiðinni niður af Sandsheiði. Hoppið svo þær skíni!')
  }
}

function write(el:HTMLElement,s:string) {if(el.textContent!==s)el.textContent=s}
function mark(el:HTMLElement,name:string,s?:string) {
  if(el.dataset[name]===s)return
  if(s===undefined)delete el.dataset[name]
  else el.dataset[name]=s
}

const tracks={
  quad:()=>tr('The lost bells','Týndu bjöllurnar'),six:()=>tr('Six-wheeler','Sexhjól'),sled:()=>tr('Snowmobile','Snjósleði'),
}
/** Seconds the first words are spoken and written, also when he drives off during them. */
const welcome=5.2
/** Seconds of driving after which the key is known, and of standing still before it is shown again. */
const known=2,stuck=6

/** The one key of a drive: until he has driven a little, and again when he has
    stood for a while. rest: the machine stands by itself, nothing to press. */
export function wayKey(ctx:FieldContext,key:HTMLElement){
  let driven=0,still=0,nudge=0
  return (dt:number,moving:boolean,rest:boolean,on=true)=>{
    if(on){
      if(moving)driven+=dt
      still=moving||rest?0:still+dt
    }
    const show=on&&(driven<known||still>=stuck)
    if(key.hidden===show){key.hidden=!show;if(show)nudge=0}
    if(!show)return
    write(key,ctx.hint?.('throttle')??'W')
    const turn=Math.floor(still/stuck)
    if(turn!==nudge){nudge=turn;key.dataset.nudge=String(turn%2)}
  }
}

/** The one key of the second seat, right of the middle, with a picture of what
    it does: from the first second until it has been pressed, and again after
    six seconds without a press. */
export function mateKey(ctx:FieldContext,key:HTMLElement,does:'horn'|'bell'){
  const sign=new KeySign()
  key.innerHTML=icon(does)+'<span></span>'
  const label=key.querySelector<HTMLElement>('span')!
  let wobbles=0
  return (dt:number,open:boolean,pressed:boolean)=>{
    sign.frame(dt,open&&!!ctx.second?.(),pressed,pressed)
    if(key.hidden===sign.shown)key.hidden=!sign.shown
    if(!sign.shown)return
    write(label,ctx.hint?.('item','helper')??'')
    if(wobbles!==sign.wobbles){wobbles=sign.wobbles;key.dataset.nudge=String(wobbles%2)}
  }
}

export function trailPanel(ctx:FieldContext,play:TrailDrive){
  const root=document.createElement('div')
  const {kind}=play
  const who=kind==='six'?'gummi':kind==='quad'?'arelia':'kristjan'
  const pips=(['wheel','rope','six','home'] as const).map(id=>`<i>${icon(id)}</i>`).join('')
  root.className='story-hud trail-ride'
  root.innerHTML=`
    <div class="story-task">
      <span data-picture>${icon(kind==='quad'?'bell':kind)}</span>
      <div><b>${tracks[kind]()}</b><span data-track class="${kind==='six'?'trail-pips':'trail-bar'}" aria-hidden="true">${kind==='six'?pips:'<i></i>'}</span></div>
    </div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status"><b>${storyCast[who].name}</b><p></p></div>
    </div>
    <kbd class="trail-key" hidden></kbd>
    <svg class="trail-hand" viewBox="0 0 64 64" aria-hidden="true"><path d="M24 58q-9-8-14-20q-1-5 4-5l8 7V13q0-5 5-5t5 5v16q6-3 9 1q6-2 8 3q6-1 7 5v8q0 8-5 13Z"/></svg>
    <kbd class="trail-key" data-seat="helper" hidden></kbd>`
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const face=pick('[data-face]'),line=pick('.story-words p'),cap=pick('.trail-key'),key=wayKey(ctx,cap)
  const mate=kind==='quad'?mateKey(ctx,pick('.trail-key[data-seat=helper]'),'bell'):undefined
  const track=[...pick('[data-track]').children] as HTMLElement[]
  const {length}=play.route.stops
  // The welcome is heard to its end when he drives off, so its words stay too.
  let last=-1,said=play.phase==='intro'?0:welcome
  ctx.hud.append(root)
  return {
    update(dt=0,rung=false){
      const {phase,run,target,idle}=play
      if(phase==='done')return
      said=phase==='intro'?play.time:said+dt
      // The end of the bell ride has words only when somebody says them.
      const mute=kind==='quad'&&phase==='outro'&&!storyVoiceClips['host-quad-outro-1']
      mark(root,'spoken',phase==='drive'&&said>=welcome||mute?'':undefined)
      if(root.dataset.phase!==phase){
        root.dataset.phase=phase
        if(phase!=='drive'){
          face.innerHTML=storyPortrait(who)+handset(hostCall(kind,phase,0))
          write(line,words(play,ctx.onTrail))
        }
      }
      const done=phase==='outro'?length:target
      if(last!==done){
        last=done
        if(kind==='six')track.forEach((pip,i)=>pip.classList.toggle('got',i<done))
        else track[0].style.transform='scaleX('+Math.min(1,done/(length-1))+')'
      }
      // His key stands there until he drives himself. While the game drives for
      // him a hand shows what to do with it. At a stop the machine stands by itself.
      const open=phase==='intro'||phase==='drive',pair=!!ctx.second?.()
      key(dt,phase==='drive'&&!idle&&Math.abs(run.speed)>1,play.stopped,open)
      mark(cap,'hand',idle>idleHelp?'':undefined)
      mark(cap,'seat',pair?'driver':undefined)
      mate?.(dt,phase==='drive',rung)
    },
    dispose(){root.remove()},
  }
}
