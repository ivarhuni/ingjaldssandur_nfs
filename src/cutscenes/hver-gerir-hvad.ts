import * as T from 'three'
import { cars, makeTune } from '../cars'
import { kollaProps } from '../cast-props'
import { emptySeat } from '../cutscene-cast'
import type { Cutscene } from '../cutscene'
import { type SceneSet, type SetBuilder } from '../cutscene-set'
import { kappakort } from '../kappakort'
import { Kolla, kollaAt, track } from '../kolla-ghost'
import { allNeon, neon } from '../neon-save'
import type { SceneBed } from '../scene-cues'
import { makeVehicle } from '../vehicle'
import { rollOut, troupe, way, wheelsAt, type Way } from './hall-day-set'
import { marksA2 as marks } from './marks-a2'
import { beat, boysWheel, brekkaBoard, farmGate, implement, opening, roofBeacon, tallGrass, withoutColumn } from './set-a2-brekka'

// "Hver gerir hvað", the opening of chapter 3 (story.md section 4): three red
// Masseys, one job each, and the fourth job goes to somebody who is four.
const gate='brekka.gate', stops=[6.35,6.75,7.15] as const, lands=[9.8,10.6,11.4] as const, call=24, away=26.4

export const hverGerirHvad:Cutscene={
  id:'s03-open',
  title:{is:'Hver gerir hvað',en:'Who Does What'},
  stamp:'sun',
  site:'brekka',
  world:{light:'sunset',winter:false},
  total:30,
  cast:['aron','joi','kolla','kristjan','gudni','mundi','brodir','arelia','car','rival','grid'],
  handoff:{vehicle:'massey',mark:'brekka.slattur.away',speed:7,liveAt:29.2},
  shots:[
    // 1. Over the hay that nobody has cut, towards a small green roof.
    {t0:0,dur:4.5,in:{black:.1,fade:.5},
      cam:{kind:'drone',on:'brekka.tun',from:[0,1.02,0],via:[[-1.2,1.3,18],[.8,1.65,37]],to:[0,2.3,54],aim:[0,3.6,176],fov:50,move:'track',ease:'linear'},
      lines:[{t:.6,cue:'mow-intro-1',who:'arelia',via:'over',is:'Aron Máni, sjáðu hvað túnið er orðið síðhært!',en:'Aron Máni, look how long the field’s hair has grown!',hold:3.25}],
      cues:[{at:0,cue:'meadow',until:29.4,gain:.8},{at:.1,cue:'gust',until:4.4,gain:.35}]},
    // 2. Over the rise and through the gate, three abreast. And one more.
    {t0:4.5,dur:5,
      cam:{kind:'wide',on:gate,from:[.7,.72,11],aim:[.1,2.05,-1.5],fov:55,move:'hold'},
      acts:[
        {who:'kristjan',at:'brekka.gate.langafi',t:4.7,dur:2.6,do:'point',toward:'mundi'},
        {who:'kristjan',at:'brekka.gate.langafi',t:7.4,dur:1.9,do:'smile'},
        {who:'gudni',at:gate,t:7.2,dur:1.2,do:'wave'},
        {who:'kolla',at:gate,t:5.8,do:'trot'},
      ],
      lines:[{t:5,cue:'mow-intro-2',who:'kristjan',via:'room',is:'Sjáið þið rauða Masseyinn? Nú klippum við túnið!',en:'See the red Massey? Let’s give the field a haircut!',hold:3.85}],
      cues:[
        {at:4.55,cue:'bark',car:'massey',pos:[0,41,8],gain:.3},
        ...stops.map((at,i)=>({at:at-.05,cue:'horn-tractor' as const,pitch:[.84,1,1.2][i],pos:[[0,42,13],[4,42,14],[6,42,10]][i] as [number,number,number],gain:.42})),
      ]},
    // 3. The three of them, and the picture of what each one does.
    {t0:9.5,dur:6,
      cam:{kind:'wide',on:gate,from:[.15,1,10.2],to:[.15,1,9.2],aim:[.05,1.02,-1],fov:50,move:'push',ease:'linear'},
      acts:[
        {who:'gudni',at:gate,t:9.75,dur:.9,do:'raise'},
        {who:'mundi',at:gate,t:10.55,dur:.9,do:'raise'},
        {who:'brodir',at:gate,t:11.35,dur:.9,do:'raise'},
        {who:'kristjan',at:'brekka.gate.langafi',t:12.95,dur:1.6,do:'point',toward:'brekka.lens'},
        {who:'gudni',at:gate,t:13.2,dur:1.6,do:'smile'},
        {who:'mundi',at:gate,t:13.35,dur:1.4,do:'thumb'},
        {who:'brodir',at:gate,t:13.3,dur:1.6,do:'smile'},
      ],
      badges:[{t:9.8,who:'gudni',tool:'rake'},{t:10.6,who:'mundi',tool:'bale'},{t:11.4,who:'brodir',tool:'wrap'},{t:13,who:'aron',tool:'mower'}],
      lines:[
        {t:9.9,cue:'s03-open-3',who:'gudni',via:'room',is:'Ég raka!',en:'I rake!',hold:.7},
        {t:10.7,cue:'s03-open-4',who:'mundi',via:'room',is:'Ég rúlla!',en:'I bale!',hold:.7},
        {t:11.5,cue:'s03-open-5',who:'brodir',via:'room',is:'Ég pakka!',en:'I wrap!',hold:.7},
        {t:13.1,cue:'s03-open-6',who:'kristjan',via:'room',is:'Og Aron slær!',en:'And Aron mows!',hold:1.1},
      ],
      cues:[...lands.map((at,i)=>({at,cue:'pluck' as const,notes:[[62,66,69][i]],gain:.8})),{at:13,cue:'drum',gain:.9}]},
    // 4. The driver. His hands. And who came along for the ride.
    {t0:15.5,dur:1.9,
      cam:{kind:'close',on:'aron',from:[.27,1.94,.62],to:[.24,1.93,.56],aim:[-.03,1.84,0],fov:55,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'brekka.slattur',t:15.5,do:'sit',face:'set'},
        {who:'aron',at:'brekka.slattur',t:15.6,dur:.5,do:'glance',toward:gate,face:'oh'},
        {who:'aron',at:'brekka.slattur',t:16.35,dur:.7,do:'nod',face:'set'},
      ]},
    {t0:17.4,dur:1.3,
      cam:{kind:'insert',on:'aron',from:[.46,1.76,.52],to:[.44,1.75,.49],aim:[-.04,1.64,.18],fov:46,move:'push',ease:'linear'},
      cues:[{at:17.75,cue:'creak',gain:.35}]},
    {t0:18.7,dur:.8,
      cam:{kind:'two',on:'aron',from:[-.2,2,1.4],aim:[0,1.98,-.1],fov:40,move:'hold'},
      acts:[
        {who:'joi',at:'brekka.slattur',t:18.7,do:'sit'},
        {who:'joi',at:'brekka.slattur',t:18.75,dur:.6,do:'brows'},
        {who:'aron',at:'brekka.slattur',t:18.85,dur:.5,do:'glance',toward:'joi',face:'grin'},
      ],
      cues:[{at:18.74,cue:'seat',gain:.9}]},
    // 5. Two brothers with something else on their minds.
    {t0:19.5,dur:4.5,
      cam:{kind:'wide',on:gate,from:[2.1,2.45,5.9],to:[2.05,2.42,5.6],aim:[1.05,1.75,-1],fov:46,move:'push',ease:'linear'},
      acts:[
        {who:'mundi',at:gate,t:19.6,dur:3.6,do:'lean'},
        {who:'mundi',at:gate,t:19.7,dur:1.5,do:'look',toward:'brekka.lens'},
        {who:'mundi',at:gate,t:21.3,dur:2.2,do:'look',toward:'gudni'},
        {who:'gudni',at:gate,t:20.1,dur:3,do:'lean'},
        {who:'gudni',at:gate,t:20.2,dur:3.4,do:'look',toward:'mundi'},
        {who:'mundi',at:gate,t:22.4,dur:1.3,do:'raise'},
        {who:'gudni',at:gate,t:22.5,dur:1.3,do:'laugh'},
      ],
      rivals:[{...kappakort('gudni',20.9,'right')}],
      lines:[{t:19.8,cue:'s03-open-7',who:'mundi',via:'room',is:'En í kvöld keppum við! Við Guðni erum númer sjö!',en:'But tonight we race! Guðni and I are number seven!',hold:3.6}],
      cues:[{at:19.55,cue:'bark',car:'massey',pos:[0,41,13],gain:.5},{at:23.35,cue:'bark',car:'massey-rod',pos:[4,41,14],gain:.55}]},
    // 6. Sandur calls, the mower is off its hook, and the old engine thinks about it.
    {t0:call,dur:1.2,
      cam:{kind:'insert',on:'brekka.board',from:[.04,1.6,2.95],to:[.55,1.68,2],aim:[0,1.53,0],aimTo:[.58,1.64,0],fov:30,move:'push',ease:'inOut'},
      cues:[{at:call,cue:'call'},{at:call+.42,cue:'switch',gain:.8}]},
    {t0:25.2,dur:2.2,
      cam:{kind:'low',on:'brekka.slattur',from:[-1.72,.3,2.75],aim:[-.42,.72,.9],fov:40,move:'hold'},
      lines:[{t:25.3,cue:'s03-open-8',who:'arelia',via:'radio',is:'Sandur, Sandur, Brekka kallar! Slátturinn er byrjaður!',en:'Sandur, Sandur, Brekka calling! The mowing has begun!',hold:3.5}],
      cues:[{at:25.22,cue:'start-twice',car:'massey',gain:.9},{at:away,cue:'launch',car:'massey',gain:.7}]},
    {t0:27.4,dur:2.6,
      cam:{kind:'car',on:'car',from:[-2.6,.8,-.6],to:[-1.6,2.1,-4.6],aim:[0,1.5,2],fov:45,move:'chase',ease:'inOut'},
      acts:[{who:'gudni',at:gate,t:27.6,dur:2.2,do:'wave'},{who:'kristjan',at:'brekka.gate.langafi',t:27.5,dur:2.3,do:'wave'}]},
  ],
}
export const hverGerirHvadBed:SceneBed={name:'spring',steps:[{t:0,level:0,wall:900,lag:.01},{t:.1,level:.42,wall:4200,lag:.8},{t:4.5,level:.3,wall:3000,lag:.3},{t:9.4,level:.5,wall:9000,lag:.3},
  {t:15.4,level:.1,wall:700,lag:.25},{t:19.4,level:.32,wall:3000,lag:.3},{t:call,level:.16,wall:1200,lag:.2},{t:away,level:.75,wall:14000,lag:.4},{t:29.6,level:0,wall:14000,lag:.3}]}

export const hverGerirHvadSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), {ground}=ctx
  root.name='Cutscene · Hver gerir hvað'
  ctx.root.add(root)
  neon.show({...allNeon('off'),brekka:'on',astun:'on'})
  opening.watched=0

  const car=(id:string)=>cars.find(c=>c.id===id)!
  const tractor=(id:string)=>{const c=car(id), tune=makeTune(c);tune.cab='retro';tune.neon=false;return makeVehicle(c,tune)}
  const mine=own??tractor('massey')
  const spot=marks['brekka.gate'], s=Math.sin(spot.yaw), c=Math.cos(spot.yaw)
  /** The gate's own frame: right and ahead, in metres. */
  const at=(right:number,ahead:number)=>[spot.x+right*c+ahead*s,spot.z+right*s-ahead*c] as const
  const abreast=(right:number,ahead:number,stop:number,lag:number):Way=>way([
    [3.2,...at(right*1.12,ahead-15.5-lag)],[4.5,...at(right*1.1,ahead-10.6-lag)],[stop-.75,...at(right,ahead-1.5)],[stop,...at(right,ahead)],[31,...at(right,ahead)]])
  const rides=[
    {id:'gudni' as const,name:'gudni.car',model:tractor('massey'),line:abreast(3.45,-2,stops[0],0),tool:'rake' as const,lamp:2.62},
    {id:'mundi' as const,name:'mundi.car',model:tractor('massey-rod'),line:abreast(0,.7,stops[1],.4),tool:'bale' as const,lamp:2.2},
    {id:'brodir' as const,name:'brodir.car',model:tractor('massey'),line:abreast(-3.45,-2,stops[2],.9),tool:'wrap' as const,lamp:2.62},
  ]
  const beacons=rides.map(({model,tool,lamp})=>{implement(model,tool);return roofBeacon(model,lamp)})
  const start=marks['brekka.slattur']
  const line=rollOut({at:()=>start,speed:()=>0,steer:()=>0},{launch:away,at:scene.total,speed:scene.handoff.speed,jump:2.4})

  emptySeat(mine.root)
  const wheel=boysWheel(), column=withoutColumn(mine.root)
  // The rider's own frame looks ahead along +z; the machine's looks along -z.
  const seat={ahead:-.78,up:.82}
  wheel.root.position.set(0,seat.up,-seat.ahead)
  wheel.root.rotation.y=Math.PI
  mine.lamps.frame.add(wheel.root)

  const lens=at(.4,10.5)
  const cast=troupe(ctx,scene,{marks,hire:['kristjan'],
    points:{'brekka.lens':[lens[0],ground(...lens)+1.4,lens[1]]},
    machines:{
      car:{model:mine,line,dust:{strength:.3,hex:0xc9b27e}},
      ...Object.fromEntries(rides.map(({id,name,model,line})=>[name,{model,line,driver:{id,seat:'cab' as const},dust:{count:60,strength:.24,hex:0xd8bd86}}])),
    },
    hero(who,t) {
      if(t<15.5)return
      const here=line.at(t), sin=Math.sin(here.yaw), cos=Math.cos(here.yaw), aron=who==='aron'
      if(!aron&&t<18.7)return
      const ahead=aron?seat.ahead:-1.24, right=aron?0:-.2
      return {x:here.x+ahead*sin+right*cos,z:here.z-ahead*cos+right*sin,yaw:here.yaw,
        y:wheelsAt(mine,here,ground)+(aron?seat.up:.6),stage:{seat:'car',drives:aron,beside:aron?-1:1,apart:40}}
    }})
  root.add(cast.root)

  const from=marks['brekka.tun'], dx=Math.sin(from.yaw), dz=-Math.cos(from.yaw)
  const hay=tallGrass(ground,[from.x-3*dx,from.z-3*dz],[from.x+84*dx,from.z+84*dz])
  root.add(hay.mesh,farmGate(ground,{...spot,x:spot.x-5.2*s,z:spot.z+5.2*c}))
  const board=brekkaBoard(ctx,marks['brekka.board'])
  root.add(board.root)

  // She has been at the hay, and it shows.
  const kolla=new Kolla(), props=kollaProps(kolla,cast.material), path=track([at(2,-9),at(1.85,-4),at(1.8,.4),at(1.55,4),at(.7,6.4),at(-1.5,7.7),at(-5.5,8.4),at(-12,8.7)])
  kolla.dress({})
  for(const [name,mesh] of Object.entries(props))mesh.visible=name==='hay'
  root.add(kolla.root)
  const run=(t:number)=>Math.max(0,t-5.15)*4.6
  const nose=new T.Vector3()

  return {
    root,driver:mine,ground,
    pose(id,t) {
      if(id==='kolla'){const p=path.at(run(t));return {x:p.x,z:p.z,yaw:Math.PI-p.yaw,y:ground(p.x,p.z)}}
      return cast.pose(id,t)
    },
    look(id,t,out) {
      if(id==='kolla'){const p=path.at(run(t));return out.set(p.x,ground(p.x,p.z)+.9,p.z)}
      return cast.look(id,t,out)
    },
    rides:id=>cast.rides(id),
    speed:t=>line.speed(t),
    frame(t,dt,shot,taps,eye) {
      // A skip jumps to the last frame without any time passing.
      if(dt>0)opening.watched=t
      const seat=t>=15.5&&t<19.5||t>=25.2
      cast.frame(t,dt,taps,{hide:[...t<15.5||t>=19.5&&t<25.2?['car']:[],...seat?[]:['aron','joi']]})
      wheel.root.visible=seat
      // The starter turns the whole tractor over twice before it catches.
      if(t>=25.25&&t<away+.6) {
        const cranks=t<25.75||t>=25.98&&t<away, caught=Math.max(0,1-(t-away)/.6)*Number(t>=away)
        mine.root.position.y+=(cranks?.007*Math.sin(t*62):0)+.02*caught*Math.abs(Math.sin(t*23))
        mine.root.rotation.z+=(cranks?.0035*Math.sin(t*47):0)+.008*caught*Math.sin(t*31)
      }
      if(seat)wheel.turn(line.steer(t)*1.4)
      hay.mesh.visible=t<4.5
      if(hay.mesh.visible)hay.frame(t,eye)
      beacons.forEach((flash,i)=>flash(t<lands[i]?.12*beat(t-4+i*.3,1.1):Math.max(1.05*Math.exp(-2.4*(t-lands[i])),beat(t-lands[i],1.3)*.55)))
      kolla.root.visible=t>=5.2&&t<9.5
      if(kolla.root.visible) {
        const q=kollaAt([{do:'look',t:7.3,dur:1.2,toward:nose.set(lens[0],ground(...lens)+1,lens[1]).toArray() as [number,number,number]}],t,{track:path,distance:run,gait:'trot'})
        kolla.pose(q,ground,t)
      }
      board.root.visible=shot.cam.kind==='insert'&&t>=call
      board.light('mower',t<call+.42?0:1,t-call-.42)
    },
    dispose() {
      // The tractor goes on to mow: its own driver and wheel are back in it.
      column()
      wheel.root.removeFromParent()
      emptySeat(mine.root,0)
      neon.show()
    },
  }
}
