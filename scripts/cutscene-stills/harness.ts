// The page behind scripts/cutscene-stills.mjs: the real stage, the real scene
// player and the real screen layer, driven one scene time at a time.
import '/src/style.css'
import '/src/story.css'
import '/src/handset.css'
import '/src/cutscene-ui.css'
import { cars, makeTune } from '/src/cars'
import { films as reel, type Film } from '/src/cutscenes'
import { worldLight, type Cutscene, type Shot } from '/src/cutscene'
import { drawFogIn } from '/src/cutscene-field'
import { CutscenePlayer } from '/src/cutscene-player'
import { CutsceneUi } from '/src/cutscene-ui'
import type { FieldContext } from '/src/field'
import { drivingSurface } from '/src/field-session'
import { setLanguage } from '/src/i18n'
import { applyDriverPlate, grandpaName } from '/src/plates'
import { readProfile } from '/src/profile'
import { road624 } from '/src/road-624'
import { Stage } from '/src/stage'
import { loadStores } from '/src/stores'
import { framing } from '/src/story-chase'

// Every card of the screen layer over one quiet shot, for looking at them only.
const still={...reel['i-fyrra'].scene.shots[1].cam,move:'hold' as const}
const badges=(t0:number,row:NonNullable<Shot['badges']>):Shot=>({t0,dur:2,cam:still,badges:row.map((b,i)=>({...b,t:t0+.1+.2*i}))})
const cards:Cutscene={...reel['i-fyrra'].scene,id:'cards',total:32,open:0,shots:[
  {t0:0,dur:4,cam:{...reel['i-fyrra'].scene.shots[1].cam,move:'hold'},badges:[
    {t:.4,who:'joi',tool:'handset'},{t:1.2,who:'brodir',tool:'wrench'},{t:2,who:'betty',tool:'flag'},{t:2.8,who:'una',tool:'rope'}]},
  {t0:4,dur:7,cam:{...reel['i-fyrra'].scene.shots[1].cam,move:'hold'},rivals:[{t:4.4,dur:6,who:'gudni',name:'Guðni',
    machine:{is:'Massey Ferguson',en:'Massey Ferguson'},line:{is:'Masseyinn minn þekkir hverja beygju á Brekku!',en:'My Massey knows every bend at Brekka!'}}]},
  {t0:11,dur:4,cam:{...reel['i-fyrra'].scene.shots[1].cam,move:'hold'},rivals:[
    {t:11.4,dur:3,who:'logi',name:'Logi',machine:{is:'Lancer',en:'Lancer'},half:'left'},
    {t:11.4,dur:3,who:'halli',name:'Halli í Hrauni',machine:{is:'Corolla',en:'Corolla'},half:'right'}]},
  {t0:15,dur:2,cam:still,out:'iris'},
  badges(17,[{t:0,who:'halli',tool:'rake'},{t:0,who:'gauja',tool:'bale'},{t:0,who:'mundi',tool:'wrap'},{t:0,who:'kristjan',tool:'mower'}]),
  badges(19,[{t:0,who:'logi',tool:'car'},{t:0,who:'halla',tool:'kubb'},{t:0,who:'siggi',tool:'lummur'},{t:0,who:'eyrun',tool:'cup'}]),
  badges(21,[{t:0,who:'gummi',tool:'heli'},{t:0,who:'logi',tool:'torch'},{t:0,who:'sigurvins',tool:'drone'},{t:0,who:'oskar',tool:'digger'}]),
  badges(23,[{t:0,who:'kristjanG',tool:'blade'},{t:0,who:'aron',tool:'point'}]),
  // A rival without a voice: the host speaks, the card and the caption are theirs.
  {t0:25,dur:7,cam:still,acts:[{who:'grid',at:'hall.yard',t:27,do:'ignite'}],rivals:[{t:25.4,dur:6,who:'eyrun',name:'Eyrún Mamma',
    machine:{is:'Mazda CX-30',en:'Mazda CX-30'},line:{is:'Minn rauði bíll er sneggri!',en:'MY red car is quicker!'}}],
    lines:[{t:27.6,cue:'kappakort-eyrun-boast',who:'sigurvins',via:'radio',is:'Mamma hlær: Minn rauði bíll er sneggri!',en:'Mamma laughs: MY red car is quicker!',hold:2.8,
      shown:{who:'eyrun',is:'Minn rauði bíll er sneggri!',en:'MY red car is quicker!'}}]},
]}
const films:Record<string,Film>={...reel,cards:{...reel['i-fyrra'],scene:cards}}

const profile=readProfile(null)
profile.motion=true
await loadStores()
const stage=new Stage(document.querySelector<HTMLElement>('#scene')!,profile)
const hud=document.querySelector<HTMLElement>('#telemetry')!
const ground=drivingSurface(road624)
let player:CutscenePlayer|undefined
let last=0
Object.assign(window,{
  ready:true,
  language(id:'is'|'en') {setLanguage(id)},
  films:()=>Object.keys(films),
  open(id:string) {
    const {scene,set}=films[id]
    stage.stop()
    const {light,winter,fog}=scene.world?worldLight(scene.world):{light:'day' as const,winter:false,fog:undefined}
    const root=stage.field(road624,light,false,winter,undefined)
    const car=cars.find(c=>c.id===scene.handoff.vehicle)!
    applyDriverPlate(car.id,grandpaName)
    const ctx={root,hud,track:road624,light,winter,motion:true,car,tune:()=>makeTune(car),ground,
      prepareVehicle:v=>stage.prepareVehicle(v),draw:(...a)=>stage.drawField(...a),end(){}} as FieldContext
    hud.replaceChildren()
    player=new CutscenePlayer(ctx,scene,set,{framing:framing('rally'),ui:new CutsceneUi(hud),seen:false})
    stage.prepareField(root)
    drawFogIn(root,fog)
    last=0
    return scene.total
  },
  // Warm the wheels and the moving average of the sky over a few frames.
  at(t:number,ring=0) {
    const p=player!
    Object.assign(p,{time:t})
    const steps=3
    for(let i=0;i<steps;i++)p.frame(Math.max(0,t-(steps-1-i)/60),1/60)
    if(ring)document.querySelector<HTMLElement>('.cutscene-skip')!.style.cssText='opacity:1;--ring:'+ring
    const gap=t-last;last=t
    return gap
  },
  view(eye:[number,number,number],aim:[number,number,number],fov:number) {
    stage.drawField(new (stage.view.position.constructor as any)(...eye),new (stage.view.position.constructor as any)(...aim),fov,1/60)
  },
  player:()=>player,
})
