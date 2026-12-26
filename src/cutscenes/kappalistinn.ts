import * as T from 'three'
import { makeTune } from '../cars'
import type { Cutscene, Shot } from '../cutscene'
import { held } from '../cast-props'
import { type SceneSet, type SetBuilder } from '../cutscene-set'
import { rivalCar } from '../kappalisti'
import { withPlate } from '../plates'
import { dressSagaCar } from '../saga-dress'
import { chalkDrawing, livingRung } from '../saga-props-a2'
import type { SceneBed } from '../scene-cues'
import { makeVehicle } from '../vehicle'
import { makeCabin } from './cabin'
import { hallDay, hash, rollOut, seatAt, troupe, way, wheelsAt } from './hall-day-set'
import { marksA2 as marks } from './marks-a2'
import { neon as hues, Puffs } from './night-lights'
import { neon, allNeon } from '../neon-save'

// "Kappalistinn", the opening of chapter 2 (story.md section 4): the list goes
// up on the wall of the hall, and Aron draws the two of them at the bottom.
const slate=(row:number)=>1.18+(420-(15+(row-1)*97+47))*1.92*.81/840
const insert=(row:number):Shot['cam']=>({kind:'insert',on:'hall.slate',from:[.02,slate(row)+.03,1.2],to:[.01,slate(row)+.02,1.12],aim:[0,slate(row),0],fov:30,move:'push',ease:'linear'})
// The last stroke lands at 19.6 and the hand is out of the picture by 20.1:
// the close-up belongs to the finished car.
const draws=17.55, drawFor=1.6
const yard={kind:'wide',on:'hall.park',from:[8.6,1.5,9.2],aim:[9.4,1.75,-8],fov:55,move:'hold'} as const

export const kappalistinn:Cutscene={
  id:'s02-open',
  title:{is:'Kappalistinn',en:'The Racers’ List'},
  stamp:'sun',
  site:'hall',
  world:{light:'day',winter:false},
  total:30,
  cast:['aron','joi','arelia','sigurvins','gummi','car','rival'],
  handoff:{vehicle:'cx30',mark:'hall.away',speed:9,liveAt:29.2},
  shots:[
    // 1. Morning. They drive up to the hall, and nothing on it is lit.
    {t0:0,dur:3.5,in:{black:.1,fade:.5},
      cam:{kind:'wide',on:'hall.spur',from:[3.5,4,-3],to:[.6,1.2,1.6],aim:[-5,3.6,24],aimTo:[-3.2,2.6,20],fov:55,move:'crane',ease:'inOut'},
      lines:[{t:.3,cue:'s02-open-1',who:'sigurvins',via:'radio',is:'Góðan daginn, Sandur! FM sextíu og tvö komma fjögur.',en:'Good morning, Sandur! FM sixty-two point four.',hold:3.1}],
      cues:[{at:0,cue:'hiss',until:.45,gain:.5},{at:.05,cue:'meadow',until:8,gain:.5},{at:.2,cue:'ident',gain:.7},{at:.3,cue:'bark',car:'cx30',pos:[-692,38,-769],gain:.35},{at:2.5,cue:'crunch',pos:[-688,37.4,-769],gain:.45}]},
    // 2. Over their shoulders: eight faces in chalk, and one that has none.
    {t0:3.5,dur:4.5,
      cam:{kind:'over',on:'hall.list',from:[.34,1.56,-3.35],to:[.3,1.48,-2.75],aim:[.42,1.2,1.8],fov:36,move:'push',ease:'inOut'},
      acts:[
        {who:'arelia',at:'hall.list.arelia',t:3.5,dur:.7,do:'look',toward:'joi'},
        {who:'arelia',at:'hall.list.arelia',t:4.25,dur:2.1,do:'point',toward:'hall.slate.top'},
        {who:'arelia',at:'hall.list.arelia',t:6.6,dur:1.3,do:'smile',toward:'aron'},
        {who:'aron',at:'hall.list.aron',t:3.6,dur:.9,do:'glance',toward:'arelia'},
        {who:'aron',at:'hall.list.aron',t:5,dur:2.8,do:'glance',toward:'hall.slate.top',face:'oh'},
        {who:'joi',at:'hall.list.joi',t:4.6,dur:2.8,do:'glance',toward:'hall.slate.top'},
        {who:'joi',at:'hall.list.joi',t:6.9,dur:.5,do:'nod'},
      ],
      lines:[{t:4,cue:'s02-open-2',who:'arelia',via:'room',is:'Þetta er Kappalistinn: þeir átta fljótustu í dalnum.',en:'This is the Racers’ List: the eight fastest in the valley.',hold:3.9}],
      cues:[{at:3.62,cue:'chalk',pos:[-703.4,39.3,-757.4],gain:.6}]},
    // 3. Three of them wake on the slate, and then the line with no face.
    {t0:8,dur:1.3,out:'whip',cam:insert(8),cues:[{at:8.1,cue:'bark',car:'massey-rally',gain:.7},{at:8.95,cue:'thump',gain:.5}]},
    {t0:9.3,dur:1.3,out:'whip',cam:insert(6),cues:[{at:9.42,cue:'bark',car:'volvo',gain:.7},{at:9.6,cue:'slide',gain:.45,until:10.5}]},
    {t0:10.6,dur:1.3,out:'whip',cam:insert(2),cues:[{at:10.72,cue:'bark',car:'lancer',gain:.7},{at:11.5,cue:'chirp',gain:.45}]},
    {t0:11.9,dur:1.1,
      cam:{kind:'insert',on:'hall.slate',from:[.3,slate(1)+.02,.98],to:[.29,slate(1)+.01,.84],aim:[.3,slate(1)-.015,0],fov:30,move:'push',ease:'linear'},
      cues:[{at:11.92,cue:'ghost',gain:.3},{at:12.6,cue:'horn-tractor',pos:[-735,40,-742],gain:.5}]},
    // 4. What it does to a racer, and what that does to his grandfather.
    {t0:13,dur:2,
      cam:{kind:'close',on:'aron',from:[.34,1.03,1.08],to:[.31,1.03,1],aim:[.02,1.0,0],fov:37,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'hall.list.aron',t:13,dur:1.2,do:'glance',toward:'hall.slate.top',face:'oh'},
        {who:'aron',at:'hall.list.aron',t:14.15,dur:.7,do:'nod',toward:'hall.slate.top',face:'set'},
      ],
      lines:[{t:13.3,cue:'s02-open-3',who:'arelia',via:'room',is:'Efst er Brekkuskotta. Enginn nær henni.',en:'At the top is Brekkuskotta. Nobody catches her.',hold:3}]},
    {t0:15,dur:2,
      cam:{kind:'close',on:'joi',from:[.62,1.56,1.18],aim:[.04,1.55,0],fov:37,move:'hold'},
      acts:[
        {who:'joi',at:'hall.list.joi',t:15.15,dur:1.3,do:'sideEye',toward:'aron'},
        {who:'joi',at:'hall.list.joi',t:15.6,dur:.9,do:'brows'},
      ]},
    // 5. There is room for one more at the bottom.
    {t0:17,dur:2,
      cam:{kind:'two',on:'hall.slate',from:[3.4,.65,1.46],to:[3.25,.65,1.42],aim:[-.1,1.1,.75],fov:43,move:'push',ease:'linear'},
      acts:[
        {who:'aron',at:'hall.list.draw',t:17,dur:.55,do:'reach',toward:'arelia'},
        {who:'arelia',at:'hall.list.arelia',t:17,dur:.75,do:'toast',toward:'aron'},
        {who:'joi',at:'hall.list.near',t:17,dur:1.8,do:'glance',toward:'aron'},
        {who:'aron',at:'hall.list.draw',t:draws,dur:drawFor,do:'chalk',face:'set'},
        {who:'arelia',at:'hall.list.arelia',t:18.4,dur:3.4,do:'smile',toward:'aron'},
      ],
      lines:[{t:18.6,cue:'s02-open-4',who:'arelia',via:'room',is:'Og neðst ... eruð þið tveir!',en:'And at the bottom ... it is you two!',hold:2.3}],
      cues:[{at:18.5,cue:'chalk',pos:[-703.4,38.6,-757.3]}]},
    {t0:19,dur:2,
      cam:{kind:'insert',on:'hall.slate',from:[.21,.83,.55],to:[.19,.78,.51],aim:[.005,.476,0],fov:22,move:'push',ease:'linear'},
      cues:[{at:19.05,cue:'chalk',pos:[-703.4,38.6,-757.3]}]},
    {t0:21,dur:1,
      cam:{kind:'two',on:'hall.slate',from:[1.1,.8,3.5],aim:[.45,1.18,.45],fov:43,move:'hold'},
      acts:[
        {who:'aron',at:'hall.list.draw',t:21,dur:.9,do:'glance',toward:'joi',face:'grin'},
        {who:'joi',at:'hall.list.near',t:21,dur:.95,do:'glance',toward:'aron'},
        {who:'joi',at:'hall.list.near',t:21.3,dur:.5,do:'nod'},
      ]},
    // 6. Round the corner comes the one at the bottom of the list. The lens
    // jumps a little as four tonnes stop.
    {t0:22,dur:1.4,cam:yard,
      cues:[{at:22.05,cue:'horn-tractor',pos:[-704,38,-748],gain:1},{at:22.75,cue:'horn-tractor',pos:[-1050,120,-790],gain:.35,room:'valley'},{at:22.1,cue:'crunch',pos:[-694,37,-755],gain:.7}]},
    {t0:23.4,dur:2.2,cam:{...yard,shake:.3},
      acts:[
        {who:'gummi',at:'hall.park',t:23.55,dur:1.5,do:'wave',toward:'car'},
        {who:'arelia',at:'hall.porch.arelia',t:23.4,dur:2.2,do:'speak'},
      ],
      lines:[{t:23.5,cue:'s02-open-5',who:'gummi',via:'room',is:'Fyrst lögum við veginn. Svo keppum við!',en:'First we mend the road. Then we race!',hold:2.6}],
      cues:[{at:23.4,cue:'thunk',pos:[-685.5,37,-763.8],gain:.8}]},
    // One driver to another: two fingers, and the horn answers.
    {t0:25.6,dur:1.4,props:['cabin'],
      cam:{kind:'over',on:'car',from:[-.02,1.32,-.98],to:[0,1.3,-.9],aim:[.5,.75,6],fov:46,move:'push',ease:'linear'},
      acts:[
        {who:'joi',at:'hall.park',t:25.62,dur:.75,do:'greet',toward:'rival'},
        {who:'aron',at:'hall.park',t:25.7,dur:.9,do:'glance',toward:'joi',face:'grin'},
        {who:'gummi',at:'hall.park',t:25.95,dur:.9,do:'wave',toward:'car'},
        {who:'car',at:'hall.park',t:26,do:'launch'},
      ],
      lines:[{t:26.3,cue:'s02-open-6',who:'arelia',via:'radio',is:'Sandur, Sandur, Brekka kallar. Vegurinn bíður!',en:'Sandur, Sandur, Brekka calling! The road is waiting!',hold:3.4}],
      cues:[{at:25.62,cue:'call',gain:.75},{at:26.02,cue:'horn-tractor',pos:[-679,37,-765],gain:.75}]},
    {t0:27,dur:3,
      cam:{kind:'car',on:'car',from:[-2.3,1.1,-4.7],aim:[1.1,1,5],fov:43,move:'chase',ease:'inOut'},
      cues:[{at:27,cue:'crunch',gain:.35}]},
  ],
}

// Spring, low enough to talk over; down six decibels for the line about Brekkuskotta.
export const kappalistinnBed:SceneBed={name:'spring',steps:[
  {t:0,level:0,wall:5000,lag:.01},{t:.7,level:.5,wall:9000,lag:.6},{t:11.8,level:.12,wall:900,lag:.12},{t:12.75,level:.26,wall:5000,lag:.3},
  {t:17,level:.5,wall:9000,lag:.5},{t:22,level:.62,wall:12000,lag:.3},{t:29,level:.4,wall:9000,lag:.6},
]}

const smooth=T.MathUtils.smoothstep
export const kappalistinnSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), {ground}=ctx
  root.name='Cutscene · Kappalistinn'
  ctx.root.add(root)
  // Only the roof at home is lit this early in the story.
  neon.show({...allNeon('off'),brekka:'on'})
  const hall=hallDay(ctx,{family:false})
  root.add(hall.root)

  const saga=own??makeVehicle(ctx.car,ctx.tune(ctx.car))
  if(!own)dressSagaCar(ctx.car,saga)
  const rally=rivalCar('gummi'), tune=makeTune(rally)
  tune.cab='retro'
  const massey=withPlate(rally.id,'Gummi',()=>makeVehicle(rally,tune))
  const {x:px,z:pz}=marks['hall.park']
  const carLine=rollOut(way([[-.8,-686.5,-749.6],[0,-692.4,-751.4],[.8,-696.4,-756.4],[1.6,-696.6,-762.6],[2.4,-693,-767.4],[3.6,px,pz],[8,px,pz]]),
    {launch:26,at:29.6,speed:scene.handoff.speed,jump:2.6})
  const masseyLine=way([[20.8,-716,-744.8],[21.6,-709,-745.2],[22.2,-701.6,-747.6],[22.8,-694.2,-754.2],[23.4,-686.6,-762.6],[25.2,-686.6,-762.6],
    [26.1,-683.6,-764.2],[27.2,-676,-767.2],[28.4,-665,-768.8],[29.6,-653,-768.9],[31,-638,-768.9]],Math.PI/2)
  const cabin=makeCabin([hues.warm,hues.alfadalur,hues.warm])
  // Where the empty line is, seen from where he kneels.
  const sketch=.14, spot=hall.slate(318,801,.034), kneel=marks['hall.list.draw']
  const board=[(spot.z-kneel.z)*100,(spot.y-hall.floor(kneel.x,kneel.z))*100,(kneel.x-spot.x)*100-1] as [number,number,number]

  const cast=troupe(ctx,scene,{marks,floor:hall.floor,hire:['arelia'],
    points:{'hall.slate.top':hall.slate(250,120).toArray() as [number,number,number]},
    machines:{
      car:{model:saga,line:carLine,dust:{strength:.3}},
      rival:{model:massey,line:masseyLine,driver:{id:'gummi',seat:'cab'},dust:{count:150,size:1.25,strength:.42}},
    },
    hero(who,t) {
      if(t<22) {
        const at=t<17?who==='aron'?'hall.list.aron':'hall.list.joi':who==='aron'?'hall.list.draw':'hall.list.near'
        return {...marks[at],stage:who==='aron'?{beside:1,apart:85,board:{at:board,width:sketch*100}}:{beside:-1,apart:85}}
      }
      if(t<25.6||t>=27)return
      return seatAt(who,cabin,saga,carLine.at(t),ground)
    },
    tweak(who,pose,t) {
      if(who!=='aron'||t<17||t>=22)return
      // Down on his heels: the last line of the list is below his belt.
      const down=smooth(t,17.35,17.95)*(1-smooth(t,20.95,21.5))
      pose.drop+=17*down
      pose.fore-=4*down
      pose.lean+=.24*down
    }})
  root.add(cast.root)

  const drawing=chalkDrawing(sketch)
  drawing.mesh.position.copy(spot)
  drawing.mesh.rotation.y=hall.board.root.rotation.y
  root.add(drawing.mesh)

  const alive=([[8,8],[6,9.3],[2,10.6]] as const).map(([row,at])=>{
    const one=livingRung(row,.98), rest=hall.slate(350,15+(row-1)*97+47,.03), holder=new T.Group()
    holder.position.copy(rest)
    holder.rotation.y=hall.board.root.rotation.y
    holder.add(one.root)
    root.add(holder)
    return {...one,at}
  })
  // Chalk that lets go of the top line though nobody touched it.
  const chalkDust=new Puffs(70,0xf3fff8,'Kappalistinn · krítarryk')
  root.add(chalkDust.mesh)

  const arelia=cast.company.figure('arelia')
  const stick=held.chalk(arelia,cast.material), handset=held.handset(arelia,cast.material)
  root.add(cabin.root)
  // A tractor that stops hard brings its own weather with it.
  const cloud=new Puffs(60,0xd9c6a2,'Cutscene · stop')
  root.add(cloud.mesh)

  const set:SceneSet={
    root,driver:saga,ground,
    pose:(id,t)=>cast.pose(id,t),
    look:(id,t,out)=>cast.look(id,t,out),
    rides:id=>cast.rides(id),
    speed:t=>carLine.speed(t),
    frame(t,dt,shot,taps) {
      const inside=!!shot.props?.includes('cabin')
      stick.visible=t<draws
      handset.visible=t>=22
      const close=t>=8&&t<13||t>=19&&t<20.75
      cast.frame(t,dt,taps,{hide:[...inside?['car']:[],...t<20.6?['rival']:[],...t<3.5?['arelia']:[],...close&&t<13?['aron','joi','arelia']:[]]})
      cabin.root.visible=inside
      if(inside) {
        const at=carLine.at(t)
        cabin.root.position.set(at.x,wheelsAt(saga,at,ground),at.z)
        cabin.root.rotation.y=Math.PI-at.yaw
        cabin.frame(t)
      }
      drawing.draw(t>=22?1:Math.min(1,Math.max(0,(t-draws-.45)/drawFor)))
      for(const {frame,at} of alive)frame(t-at)
      let n=0
      if(t>11.7&&t<17)for(let i=0;i<chalkDust.capacity;i++) {
        const born=11.75+hash(i)*1.5, age=t-born
        if(age<0||age>1.9)continue
        const p=hall.slate(28+122*hash(i+.2),34+62*hash(i+.4),.03+.05*age)
        const drift=.16*age+.05*age*age
        chalkDust.set(n++,p.x,p.y-.05*age*age+.012*Math.sin(age*5+i),p.z-drift*(.7+.6*hash(i+.6)),.004+.009*hash(i+.8)+.006*age,.75*smooth(age,0,.15)*(1-age/1.9))
      }
      chalkDust.commit(n)
      n=0
      const rest=masseyLine.at(23.6)
      if(t>22.9&&t<27)for(let i=0;i<cloud.capacity;i++) {
        const born=22.95+.7*hash(i+3), age=t-born, life=2.4
        if(age<0||age>life)continue
        const from=masseyLine.at(born), a=hash(i)*6.283, r=.5+age*(1.1+.9*hash(i+.5))
        const x=from.x+(rest.x-from.x)*.4+Math.cos(a)*r, z=from.z+(rest.z-from.z)*.4+Math.sin(a)*r
        cloud.set(n++,x,ground(x,z)+.15+age*(.35+.35*hash(i+.7)),z,.35+age*(.55+.3*hash(i+.9)),.34*smooth(age,0,.12)*(1-age/life))
      }
      cloud.commit(n)
    },
    dispose() {neon.show()},
  }
  return set
}
