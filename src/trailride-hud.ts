import type { FieldContext } from './field'
import { tr } from './i18n'
import { storyCast } from './story-book'
import { handset, hostCall } from './handset'
import { storyPortrait } from './story-portraits'
import { trailTitle, type TrailDrive } from './trailride-drive'

const paths={
  quad:'M6 22h20l-3-5v-6a7 7 0 0 0-14 0v6ZM13 26q3 5 6 0M2 8 1 14m29-6 1 6',
  six:'M3 10h26v17H3Zm7 0V6h12v4M3 17h26M9 16v4m14-4v4',
  sled:'m16 2 4.4 8.9 9.6 1.2-7 7 1.8 9.8-8.8-4.7-8.8 4.7L9 19l-7-7 9.6-1.1Z',
  home:'M2 15 16 4l14 11M6 12v16h7v-9h6v9h7V12',
  bolt:'M16 2H24L18 13h6L9 30l4-12H7Z',
  next:'M8 6l10 10L8 26M17 6l10 10-10 10',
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

function activity(play:TrailDrive){
  if(play.home)return play.kind==='six'?tr('Home to Ástún','Heim að Ástúni'):tr('Home to Brekka','Heim að Brekku')
  if(play.kind==='six')return [tr('Get the spare wheel','Ná í varadekkið'),tr('Find the rope','Finna reipið'),tr('Get the toolbox','Sækja verkfærakassann')][play.target]
  return play.kind==='quad'?tr('Find the bells','Finna bjöllurnar'):tr('Catch the stars','Grípa stjörnurnar')
}
function jumpMark(){
  return `<svg viewBox="0 0 148 32" role="img" aria-label="${tr('Bonus ready','Bónus tilbúinn')}" fill="currentColor">
    <path d="M2 29Q23 9 54 10Q27 14 2 29M19 29Q35 18 53 17Q36 21 19 29
             M146 29Q125 9 94 10Q121 14 146 29M129 29Q113 18 95 17Q112 21 129 29"/>
    <path transform="translate(58)" d="${paths.sled}" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="m68.5 16 4 4 7-7.5" fill="none" stroke="var(--ice)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
}
function action(play:TrailDrive,bolt:boolean){
  if(play.winch>0)return tr('Loading…','Hleð…')
  if(bolt)return tr('Boost!','Nitró!')
  if(!play.ready)return tr('Follow the arrows','Fylgdu örvunum')
  switch(play.kind){
    case 'quad':return tr('Ring!','Hringdu!')
    case 'six':return tr('Load up!','Taktu upp!')
    case 'sled':return tr('Jump!','Hoppaðu!')
  }
}
function write(el:HTMLElement,s:string) {if(el.textContent!==s)el.textContent=s}

export function trailPanel(ctx:FieldContext,play:TrailDrive,confirm:()=>string,advance:()=>void){
  const root=document.createElement('div')
  const {kind}=play
  const who=kind==='six'?'gummi':kind==='quad'?'arelia':'kristjan'
  root.className='story-hud trail-ride'
  root.innerHTML=`
    <div class="story-task">
      <span data-picture>${icon(kind)}</span>
      <div><small>${trailTitle(kind)}</small><b data-task></b><span data-track></span></div>
    </div>
    <div class="story-compass" role="img">
      <span data-pointer><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4"/></svg></span>
      <b data-distance></b>
    </div>
    <div class="trail-award">${icon('sled')}<b></b><i></i></div>
    <div class="story-voice">
      <div data-face></div>
      <div class="story-words" role="status">
        <b>${storyCast[who].name}</b><span>${storyCast[who].role}</span><p></p>
      </div>
      <button data-act="trail-advance"><kbd></kbd><span></span>${icon('next')}</button>
    </div>
    <div class="story-instruments">
      <div class="story-command" role="status"><kbd></kbd><b></b>${kind==='sled'?jumpMark():''}<i></i></div>
      <div class="story-speed"><span></span><strong></strong> km/h</div>
    </div>
    <div class="trail-fuel">${icon('bolt')}<i></i><b></b></div>`
  const pick=(selector:string)=>root.querySelector<HTMLElement>(selector)!
  const el={face:pick('[data-face]'),hint:pick('button kbd'),label:pick('button span'),words:pick('.story-words p'),
    task:pick('[data-task]'),track:pick('[data-track]'),picture:pick('[data-picture]'),pointer:pick('[data-pointer]'),
    distance:pick('[data-distance]'),score:pick('.trail-award b'),bonus:pick('.trail-award i'),
    key:pick('.story-command kbd'),action:pick('.story-command b'),fill:pick('.story-command i'),
    speed:pick('.story-speed strong'),reset:pick('.story-speed span'),nitro:pick('.trail-fuel i'),remaining:pick('.trail-fuel b')}
  pick('button').onclick=advance
  let last=-1,arrow=-1000
  ctx.hud.append(root)
  return {
    update(){
      const {phase,run,target}=play
      if(phase==='done')return
      if(root.dataset.phase!==phase){
        root.dataset.phase=phase
        el.face.innerHTML=storyPortrait(who)+handset(hostCall(kind,phase,0))
        write(el.words,words(play))
        write(el.label,phase==='intro'?tr('Let’s go!','Af stað!'):tr('Finish','Ljúka'))
      }
      if(phase!=='drive'){write(el.hint,confirm());return}
      if(last!==target){
        last=target
        const type=play.home?'home':kind==='six'?(target===0?'wheel':target===1?'rope':'six'):kind
        el.picture.innerHTML=icon(type)
        write(el.task,activity(play)+' · '+(target+1)+' / '+play.route.stops.length)
        el.track.innerHTML=play.route.stops.map((_,i)=>`<i class="${i<target?'past':i===target?'now':''}"></i>`).join('')
      }
      const bolt=play.bolt>=0,ready=bolt||play.ready
      const jumped=!bolt&&ready&&play.jumpAccepted
      if(root.hasAttribute('data-ready')!==ready)root.toggleAttribute('data-ready',ready)
      const bearing=Math.round(play.bearing*180/Math.PI)
      if(arrow!==bearing){
        arrow=bearing
        el.pointer.style.transform='rotate('+bearing+'deg)'
      }
      write(el.distance,Math.round(play.route.distances[play.cursor]-play.route.distances[play.next]+
        Math.hypot(run.x-play.route.path[play.cursor].x,run.z-play.route.path[play.cursor].z))+' m')
      write(el.score,String(play.score))
      write(el.bonus,play.spark>0?(play.chain>1?'×'+play.chain:'+'+play.prize):play.charged>0?'⚡':'')
      write(el.key,jumped?'':play.winch?'✓':ready?ctx.hint?.('item')??'V':ctx.hint?.('throttle')??'W')
      write(el.action,jumped?'':action(play,bolt))
      el.fill.style.transform='scaleX('+Math.min(1,play.winch)+')'
      write(el.speed,String(Math.round(Math.abs(run.speed)*3.6)))
      write(el.reset,(ctx.hint?.('reset')??'R')+tr('  Rejoin','  Á slóðina'))
      el.nitro.style.transform='scaleX('+run.nitro+')'
      write(el.remaining,(play.remaining/1000).toFixed(1).replace('.',tr('.',','))+' km')
    },
    dispose(){root.remove()},
  }
}
