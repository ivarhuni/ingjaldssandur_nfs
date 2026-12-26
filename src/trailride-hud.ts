import type { FieldContext } from './field'
import { farewell } from './closing'
import { tr } from './i18n'
import { GlassPlate, GlassStrip, GoKey, MateKey } from './glass'
import { hostCall } from './handset'
import { storyVoiceClips } from './story-voices'
import type { TrailDrive } from './trailride-drive'

const paths={
  six:'M3 10h26v17H3Zm7 0V6h12v4M3 17h26M9 16v4m14-4v4',
  sled:'m16 2 4.4 8.9 9.6 1.2-7 7 1.8 9.8-8.8-4.7-8.8 4.7L9 19l-7-7 9.6-1.1Z',
  home:'M2 15 16 4l14 11M6 12v16h7v-9h6v9h7V12',
  jack:'M5 28h22M9 28l3-11h8l3 11M14 17V9m4 8V9M10 9h12V5H10ZM2 13h12m4 0h12',
  horn:'M3 13v6h5l12 7V6L8 13Zm21-1a5 5 0 0 1 0 8m3-13a11 11 0 0 1 0 18',
  bell:'M6 22h20l-3-5v-6a7 7 0 0 0-14 0v6ZM13 26q3 5 6 0M2 8 1 14m29-6 1 6',
  hook:'M16 3v11m0 0a6 6 0 1 1-6 6M8 9l8-6 8 6',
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
      tr('You found everything! Now I’ll fix the tractor.','Þið funduð allt! Nú laga ég traktorinn.'):
      tr('Boys, fetch the jack, the rope and my toolbox.','Strákar, sækið tjakkinn, reipið og verkfærakassann minn.')
    case 'quad':return done?
      // In the story Kolla's own bell is not found until that night.
      inStory?tr('The bells are home. Can you hear the whole flock?','Bjöllurnar eru komnar heim. Heyrið þið í allri hjörðinni?'):
      tr('Kolla got her bell back! Can you hear it?','Kolla fékk bjölluna sína! Heyrið þið í henni?'):
      tr('My bells blew all over the hill! Fetch them all.','Bjöllurnar mínar fuku um hlíðina! Sækið þær allar.')
    case 'sled':return done?
      tr('The sky is glowing! I saw you from Brekka.','Himinninn ljómar! Ég sá ykkur frá Brekku.'):
      inStory?tr('The radio is stuck in Guðnabúð. Follow the stars down!','Útvarpið er fast í Guðnabúð. Fylgið stjörnunum niður!'):
      tr('Catch the stars on the way down!','Grípið stjörnurnar á leiðinni niður!')
  }
}

const tracks={
  quad:()=>tr('The lost bells','Týndu bjöllurnar'),six:()=>tr('Six-wheeler','Sexhjól'),sled:()=>tr('Snowmobile','Snjósleði'),
}
/** The clip of the first words: what is said in the story, or on a visit from the map. */
const opening=(kind:TrailDrive['kind'],inStory=false)=>'host-'+kind+(kind==='sled'&&inStory?'-2':'-1')
/** And of the last ones: in the story Kolla's own bell is still lost when the quad comes home. */
const last=(kind:TrailDrive['kind'],inStory=false)=>'host-'+kind+'-outro'+(kind==='quad'&&inStory?'-2':'-1')
export const hornPicture=()=>icon('horn')

/** The strip, whoever calls, the one key, and what the second seat has: the bell, or the hook that fetches what lies ahead. */
export function trailPanel(ctx:FieldContext,play:TrailDrive){
  const root=document.createElement('div')
  const {kind}=play, {length}=play.route.stops
  const who=kind==='six'?'gummi':kind==='quad'?'arelia':'kristjan'
  root.className='trail-ride'
  const strip=new GlassStrip(root,{picture:icon(kind==='quad'?'bell':kind),title:tracks[kind](),steps:length-1,
    marks:kind==='six'?(['jack','rope','six','home'] as const).map(icon):undefined})
  const plate=new GlassPlate(root),go=new GoKey(root,ctx),mate=kind==='sled'?undefined:new MateKey(root,ctx,icon(kind==='quad'?'bell':'hook'))
  ctx.hud.append(root)
  let parted=false
  return {
    update(dt=0,rung=false){
      const {phase,run,target}=play
      if(phase==='done')return
      const end=phase==='outro', clip=(end?last:opening)(kind,ctx.onTrail)
      if(root.dataset.phase!==phase)root.dataset.phase=phase
      // The welcome is heard to its end when he drives off, so its words stay too.
      plate.frame(dt)
      if(phase==='intro')plate.tell(who,words(play,ctx.onTrail),{clip,radio:hostCall(kind,phase,0)})
      // The end of the bell ride has words only when somebody says them.
      else if(end&&!parted&&!(kind==='quad'&&!storyVoiceClips[clip]))farewell(ctx.kit,{id:clip,line:{speaker:who,text:words(play,ctx.onTrail)}})
      parted=end
      // The end is a film: who speaks, and nothing else on the glass.
      strip.show(phase!=='outro')
      strip.steps(phase==='outro'?length:target)
      // His key stands there until he drives himself. At a stop the machine stands by itself.
      go.frame(dt,(phase==='intro'||phase==='drive')&&!play.stopped,phase==='drive'&&play.touched,Math.abs(run.speed)>1)
      mate?.frame(dt,phase==='drive'&&(kind==='quad'||play.calling),rung)
    },
    dispose(){root.remove()},
  }
}
