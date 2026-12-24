import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import type { TrailDrive } from './trailride-drive'

const paths={
  quad:'M6 22h20l-3-5v-6a7 7 0 0 0-14 0v6ZM13 26q3 5 6 0M2 8 1 14m29-6 1 6',
  six:'M3 10h26v17H3Zm7 0V6h12v4M3 17h26M9 16v4m14-4v4',
  sled:'m16 2 4.4 8.9 9.6 1.2-7 7 1.8 9.8-8.8-4.7-8.8 4.7L9 19l-7-7 9.6-1.1Z',
  home:'M2 15 16 4l14 11M6 12v16h7v-9h6v9h7V12',
  wheel:'M16 3a13 13 0 1 0 .01 0M16 10a6 6 0 1 0 .01 0',
  rope:'M25 24a12 12 0 1 1 3-8l1 13m-6-13a7 7 0 1 0-7 7c6 0 5-8 0-6',
}
function icon(id:keyof typeof paths){
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
}
function words(play:TrailDrive){
  const done=play.phase==='outro'
  switch(play.kind){
    case 'six':return done?
      tr('You brought all three! Now I can fix the tractor.','Þið funduð allt! Nú get ég gert við traktorinn.'):
      tr('Aron and Jói, bring my spare wheel, rope and toolbox back to Ástún.',
        'Aron og Jói, sækið varadekkið, reipið og verkfærakassann minn fyrir mig.')
    case 'quad':return done?
      tr('Kolla has her bell back. Listen to the whole flock sing!','Kolla fékk bjölluna sína aftur. Heyrið þið í allri hjörðinni?'):
      tr('My bells are scattered on the hill. Ring them on your way back to Brekka!',
        'Bjöllurnar mínar fuku um hlíðina! Hringið þeim á leiðinni heim að Brekku.')
    case 'sled':return done?
      tr('The whole sky’s lit up! I saw you from Brekka.','Það ljómar allur himinninn! Ég sá ykkur frá Brekku.'):
      tr('Catch the stars on the way down from Sandsheiði. Jump to make them shine!',
        'Grípið stjörnurnar á leiðinni niður af Sandsheiði. Hoppið svo þær skíni!')
  }
}

function write(el:HTMLElement,s:string) {if(el.textContent!==s)el.textContent=s}


const tracks={
  quad:()=>tr('Quad bike','Fjórhjól'),six:()=>tr('Six-wheeler','Sexhjól'),sled:()=>tr('Snowmobile','Snjósleði'),
}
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

export function trailPanel(ctx:FieldContext,play:TrailDrive){
  const root=document.createElement('div')
  const {kind}=play
  const who=kind==='six'?'gummi':kind==='quad'?'arelia':'kristjan'
  const pips=(['wheel','rope','six','home'] as const).map(id=>`<i>${icon(id)}</i>`).join('')
  root.className='story-hud trail-ride'
  root.innerHTML=`
    <div class="story-task">
      <span data-picture>${icon(kind)}</span>
      <div><b>${tracks[kind]()}</b><span data-track class="${kind==='six'?'trail-pips':'trail-bar'}" aria-hidden="true">${kind==='six'?pips:'<i></i>'}</span></div>
    </div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status"><b>${storyCast[who].name}</b><p></p></div>
    </div>
    <kbd class="trail-key" hidden></kbd>`
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const face=pick('[data-face]'),line=pick('.story-words p'),key=wayKey(ctx,pick('.trail-key'))
  const track=[...pick('[data-track]').children] as HTMLElement[]
  const {length}=play.route.stops
  let last=-1
  ctx.hud.append(root)
  return {
    update(dt=0){
      const {phase,run,target}=play
      if(phase==='done')return
      if(root.dataset.phase!==phase){
        root.dataset.phase=phase
        face.innerHTML=storyPortrait(who)+handset(hostCall(kind,phase,0))
        write(line,words(play))
      }
      const done=phase==='outro'?length:target
      if(last!==done){
        last=done
        if(kind==='six')track.forEach((pip,i)=>pip.classList.toggle('got',i<done))
        else track[0].style.transform='scaleX('+Math.min(1,done/(length-1))+')'
      }
      // At a stop the machine stands by itself.
      key(dt,Math.abs(run.speed)>1,play.stopped,phase==='drive')
    },
    dispose(){root.remove()},
  }
}
