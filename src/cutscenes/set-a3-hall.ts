import * as T from 'three'
import { cars, makeTune } from '../cars'
import { held, keys } from '../cast-props'
import { leanOut } from '../cutscene-cast'
import { makeView, shotView } from '../cutscene-camera'
import type { MarkPoint, SetBuilder } from '../cutscene-set'
import { shellLife, shellSpread, shells } from '../item-firework-show'
import { readLadder, rivalCar, type Ladder } from '../kappalisti'
import { allNeon, neon } from '../neon-save'
import { withPlate } from '../plates'
import { stageDress } from '../saga-dress'
import { picture } from '../saga-props-a2'
import { cupCard, paleShape, trophyCase } from '../saga-props-a3'
import { startingFlag } from '../story-cinema-props'
import { Parts, pivot } from '../story-machinery-parts'
import { makeVehicle } from '../vehicle'
import { duskOver } from './astun-set'
import { makeCabin } from './cabin'
import { facing, hallDay, hash, rollOut, seatAt, troupe, way, wheelsAt, type Machine, type Way } from './hall-day-set'
import { marks } from './marks'
import { cupRail } from './marks-a3'
import { goldPlate, hall, neonGrid } from './neon-night-set'
import { Glows } from './night-lights'

const smooth=T.MathUtils.smoothstep
const park=(m:MarkPoint):Way=>({at:()=>m,speed:()=>0,steer:()=>0})

// The Áramótaraketta's three colours and expanding shells, seen above
// the village hall instead of above a driver's bonnet.
function rockets(){
  const glows=new Glows(shells.length*48)
  const points=shells.flatMap((s,k)=>Array.from({length:48},(_,i)=>{
    const a=i*2.39996,r=.33+.67*Math.sqrt(hash(i+.7))
    const v=new T.Vector3(Math.sin(a)*r,Math.cos(a)*r,.05).multiplyScalar(s.radius*.4)
    const index=glows.add(s.colors[i%3],.64,.015)
    return {index,s,k,v}
  }))
  return {mesh:glows.mesh,frame(t:number){
    for(const {index,s,k,v} of points){
      const age=t-s.delay-(k===2?1.6:.09)
      if(age<0||age>shellLife){glows.dim(index,0);continue}
      const u=shellSpread(age)
      glows.move(index,{x:v.x*u+s.side*.96,y:10+v.y*u-age**2,z:0})
      glows.dim(index,2.2*(1-age/shellLife))
    }
  }}
}
function yardFlags(){
  const root=new T.Group(),p=new Parts()
  for(const z of [-775,-745]){
    for(const x of [-699,-677])p.bar(0x76432e,.065,[x,0,z],[x,7,z])
    for(let i=0;i<29;i++){
      const x=-699+i*22/28,y=6.8-1.5*Math.sin(i*Math.PI/28)
      if(i)p.bar(0xe4ddbc,.014,[x-22/28,6.8-1.5*Math.sin((i-1)*Math.PI/28),z],[x,y,z],5)
      const geometry=new T.ConeGeometry(.32,.76,3).rotateZ(Math.PI).translate(x,y-.38,z)
      p.add([0x00b79d,0xffb12b,0xdc285f,0xfcebdc][i%4],geometry)
    }
  }
  p.finish(root,'Fánar')
  return root
}
function chalkBox(){
  const root=new T.Group(),p=new Parts()
  for(const s of [-1,1]){
    p.box(0xfff4d3,[.074,.022,5.35],[s*1.32,0,0])
    p.box(0xfff4d3,[2.7,.022,.074],[0,0,s*2.65])
  }
  p.finish(root,'Stæði Loga')
  return root
}

// A drawing with two crayon colours on a clean spread.
function journal(){
  const root=new T.Group(),cover=new Parts()
  cover.box(0xad2939,[.62,.356,.036],[0,0,-.029],.018)
  cover.box(0xffeab8,[.6,.33,.025],[0,0,-.007],.011)
  for(let i=0;i<9;i++)cover.bar(0x934339,.004,[-.02,-.133+i*.033,.012],[.02,-.133+i*.033,.012])
  cover.finish(root,'Akstursbókin')
  const art=picture('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="360" viewBox="0 0 360 180"><g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"><path stroke="#2b5099" d="M26 139Q46 99 45 64Q47 27 78 20Q129 17 129 71L150 137L124 126L103 145L76 128L52 141Z M74 58L75 74 M102 60L100 77"/><path stroke="#c22a28" d="M233 57Q235 25 274 25Q311 27 304 56Q302 68 275 81Q260 89 266 111 M265 135L266 144"/></g></svg>',.58,.29,'Draugur?')
  root.add(art)
  art.position.z=.016
  return root
}

function windowSeat(){
  const root=new T.Group(),p=new Parts()
  for(const side of [-1,1]){
    p.box(0x693832,[4.3,.105,.19],[0,1.42+side*1.02,0])
    p.box(0x86503b,[.155,2.18,.17],[side*2.05,1.42,0])
    p.box(0xdab37b,[.056,2.02,.08],[side*.95,1.42,.02])
    for(let i=0;i<5;i++)p.box(i%2?0x175a64:0x195865,[.128,3.1,.126],[side*(1.45+i*.129),1.32,.03])
  }
  p.box(0xb56b45,[4.51,.16,.41],[0,.65,0])
  p.box(0x58342b,[4.35,.67,.145],[0,.33,0])
  p.finish(root,'Gluggi')
  return root
}
// The reverse on the window needs a room behind the three faces. Keep
// the matching painted boards, framed hills and a pair of brass sconces
// in the window's local axes so the two sides of the cut line up.
function windowRoom(){
  const root=new T.Group(),p=new Parts()
  p.box(0x683b2d,[12,.15,3.4],[0,-.09,-1.4])
  p.box(0x19424d,[12,5,.18],[0,2.38,-2.9])
  for(let i=-19;i<=19;i++)p.box(i%2?0x235760:0x205159,[.302,.92,.05],[i*.31,.43,-2.783])
  p.box(0xb57242,[12,.068,.085],[0,.915,-2.75])
  p.box(0x7a4027,[12,.129,.12],[0,.063,-2.74])
  for(const s of [-1,1]){
    const x=s*2.53
    p.bar(0xc28b49,.034,[x,1.72,-2.81],[x,1.72,-2.57])
    p.box(0xffd080,[.27,.39,.22],[x,1.89,-2.57],.045)
    for(const y of [1.68,2.1])p.box(0xb67833,[.31,.04,.24],[x,y,-2.57])
    p.box(0xb67645,[1.36,.91,.12],[s*1.24,1.93,-2.79],.023)
    const hills=picture('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="312"><path fill="#de9375" d="M0 0h480v312H0z"/><circle cx="260" cy="149" r="91" fill="#ffe49d"/><path fill="#57475d" d="M0 84l195 88 120 27 165-62v175H0z"/><path fill="#1c4c59" d="M0 151l128 48 174 33 178 16v64H0z"/></svg>',1.24,.79,'Fjöll')
    hills.position.set(s*1.24,1.93,-2.717)
    hills.scale.x=s
    root.add(hills)
  }
  p.finish(root,'Stofa')
  const light=new T.PointLight(0xffc483,4,5)
  light.position.set(0,2.03,-1.68)
  root.add(light)
  return root
}
const stamps=['M5 36V17L21 5L37 17V36ZM10 21H32M13 14H29','M3 26Q8 17 12 26T21 26T30 26T39 26M6 33Q10 24 15 33T24 33T33 33','M5 29Q21 3 37 29M5 35Q21 9 37 35M21 9V3M15 10L9 5M27 10L33 5']
function stamp(i:number){
  return picture('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 42 42"><circle cx="21" cy="21" r="20" fill="#102f46" stroke="#ffbc40" stroke-width="1.5"/><path stroke-linecap="round" stroke-width="2.5" stroke="#fff5cc" fill="none" d="'+stamps[i]+'"/></svg>',1.13,1.13,'Braut '+(i+1))
}

export const hallCup:SetBuilder=(ctx,scene,own)=>{
  const end=scene.id==='s05-end',root=new T.Group(),{ground}=ctx
  root.name=scene.title.is;ctx.root.add(root)
  const ticked:Ladder={5:'tick',6:'tick',7:'tick',8:'tick'}
  const day=hallDay(ctx,{marks:ticked})
  const display=trophyCase(end),cabinet=marks['hall.cup']
  display.root.position.set(cabinet.x,day.floor(cabinet.x,cabinet.z),cabinet.z)
  display.root.rotation.y=Math.PI/2
  const flags=yardFlags()
  flags.position.y=ground(-692,-760)-1.1
  root.add(day.root,display.root,flags)
  neon.show({...allNeon('off'),brekka:'on',astun:'on',bales:'on',saebol:'on',hall:end?'on':'off'})
  const glows=new Glows(180),night=end?hall(ctx,glows):undefined,dusk=end?duskOver(ctx):undefined
  const shells=end?rockets():undefined
  root.add(glows.mesh)
  if(night&&dusk&&shells){
    root.add(night.root,dusk.mesh,shells.mesh)
    shells.mesh.position.copy(day.at(0,0,-10))
    shells.mesh.rotation.y=Math.PI/2
    dusk.on(true)
  }
  const family=own??makeVehicle(ctx.car,{...ctx.tune(ctx.car),wing:false,neon:false,paint:ctx.car.paint})
  const stage=stageDress(family,2)
  const logi=rivalCar('logi'),lancer=withPlate(logi.id,'Logi',()=>makeVehicle(logi,makeTune(logi)))
  goldPlate(lancer)
  const inside=makeCabin([0xffc567,0xfff3de,0x89edff])
  root.add(inside.root)
  const line=end?way([[0,-691,-768.9],[27.6,-691,-768.9],[29,-686,-768.9],[30,-680,-768.9]]):
    rollOut(park(marks['hall.grid.saga']),cupRail)
  const slide=way([[15.9,-693.6,-759.9],[16.48,-690.5,-761.8],[17.22,-689.2,-764.3],[21.5,-689.2,-764.3]])
  const rollout=rollOut(park(marks['hall.grid.lancer']),cupRail)
  const challenger:Way=end?way([[24.6,-702,-768.9],[27.6,-702,-768.9],[28.5,-694.2,-768.9],[29,-692.2,-768.9]]):{
    at(t){
      if(t>=22&&t<26)return {x:-693.2,z:-765.8,yaw:Math.PI/2}
      if(t>=26)return rollout.at(t)
      return {...slide.at(t),yaw:.54+1.031*smooth(t,16.28,17.22)}
    },
    speed:t=>t<22?slide.speed(t):rollout.speed(t),steer:t=>t<17.3?-.4:0,
  }
  const machines:Record<string,Machine>={car:{model:family,line,dust:{from:end?27.6:33.54}},rival:{model:lancer,line:challenger,dust:{from:end?27.6:16}}}
  const extras:string[]=[]
  if(!end)for(const {id,plate,late,jump} of neonGrid){
    if(id==='lancer')continue
    const car=cars.find(c=>c.id===id)!,model=withPlate(id,plate,()=>makeVehicle(car,makeTune(car)))
    const gridAt=marks[`hall.grid.${id}`]
    machines[id]={model,line:rollOut(park(gridAt),{...cupRail,launch:cupRail.launch+late,jump}),dust:false}
    extras.push(id)
  }
  const cast=troupe(ctx,scene,{
    marks,machines,hire:end?['arelia','logi']:['arelia','kristjan','logi','gauja'],
    points:{'hall.window.shoulders':[-694.91,day.floor(-694.91,-764.34)+.86,-764.34]},
    floor:day.floor,
    tweak(who,pose,t){
      if(!end||who!=='aron'||t<20||t>=23.2)return
      // Grip the outside edges of the moving spread. A straight reach
      // through the page would cover the child's red question mark.
      const u=smooth(t,20.22,21.36)
      pose.hands.forEach((hand,i)=>{
        const s=i?1:-1
        hand.curl=[.45,.24,.24,.3,.34]
        hand.layers.push({w:1,shape:{of:'floor',at:[s*30,47+25*u,33],by:'palm',
          fingers:[0,.7,.72],palm:[-s,0,.2],elbow:[s,-1,-.5],curl:hand.curl}})
      })
    },
    hero(who,t){
      if(end){
        if(t<10||t>=23.2)return
        return marks[who==='aron'?'hall.window.aron':'hall.window.joi']
      }
      if(t<22||t>=26)return
      return seatAt(who,inside,family,line.at(t),ground)
    },
  })
  root.add(cast.root)
  const pull=cast.company.path('arelia',facing(marks['hall.polish']))
  for(const a of cast.parts.get('logi')!.acts){
    if(a.do==='crouchBehind')a.amount=.64
    // Look directions measure from the actor's feet. A planted hand still
    // takes a point in the room, including the height of the hall floor.
    if(a.do==='hold'&&a.at){
      const boy=marks['hall.window.aron']
      for(const hand of ['L','R'] as const){
        const at=a.at[hand]
        if(at)a.at[hand]=[at[0],day.floor(boy.x,boy.z)+.88,at[2]]
      }
    }
  }
  const logiFigure=cast.company.figure('logi')
  const greeting=leanOut(lancer.root,'logi',cast.material,{side:.9,sill:1.04,ahead:.15})
  // Through the near side window, give the thumb room below the roof.
  if(!end)greeting.root.position.y=-.28
  const flag=startingFlag()
  if(!end){
    const gauja=cast.company.figure('gauja')
    held.flag(gauja,flag.root);held.clipboard(gauja,cast.material)
  }
  const chalk=held.chalk(cast.company.figure('arelia'),cast.material)
  const key=keys(logiFigure,cast.material)
  const box=chalkBox()
  box.rotation.y=Math.PI/2
  root.add(box)
  const signature=cupCard(end),prints=[0,1,2].map(stamp)
  const stagehand={...cast,ground},flight=makeView()
  root.add(signature.root,...prints)
  const window=windowSeat(),book=journal(),bell=paleShape(),room=end?windowRoom():undefined
  root.add(window,book,bell.root)
  const win=marks['hall.window'],boy=marks['hall.window.aron']
  window.position.set(win.x,ground(win.x,win.z),win.z)
  window.rotation.y=Math.PI/2
  if(room){room.position.copy(window.position);room.rotation.y=Math.PI/2;root.add(room)}
  const flash=new T.PointLight(0xff922f,0,9)
  flash.position.copy(window.position).add(new T.Vector3(.5,1.56,.53));root.add(flash)
  const dash=new T.PointLight(0xffdbc1,0,3.7)
  root.add(dash)
  const flares=new Glows(2)
  for(const s of [-1,1]){
    const at=lancer.lamps.front
    flares.add(0xffa826,1.2,.014,s*at[0],at[1],at[2]-.05)
  }
  lancer.root.add(flares.mesh)
  const tick=new Parts(),mark=pivot(root,'Kalkstrik')
  tick.bar(0xffed85,.009,[-.032,.002,0],[-.006,-.023,0])
  tick.bar(0xffed85,.009,[-.006,-.023,0],[.04,.041,0])
  tick.finish(mark,'Merki')
  mark.position.copy(day.slate(605,154,.04));mark.rotation.y=day.board.root.rotation.y
  const boom=readLadder()[2]==='gold'
  if(boom)mark.scale.setScalar(1.3)
  const amber=new T.Color(0xff8042),mint=new T.Color(0x6feedc)
  return {
    root,driver:family,ground,pose:cast.pose,look:cast.look,rides:cast.rides,speed:line.speed,
    frame(t,dt,shot,taps,eye){
      const cabin=!end&&t>=22&&t<26
      const deck=end&&t>=10&&t<23.2
      const card=shot.cam.kind==='card'
      // Langafi is not there when the cloth comes off: he is in his cellar already, with the Cup.
      const people=end?t<5.6?['arelia']:deck?['aron','joi',...t>=15&&t<20?['logi']:[]]:t>=24.6?['car','rival']:[]:
        t<10?[]:t<16?['arelia','kristjan']:t<22?['rival',...t>=17.64?['logi']:[]]:cabin?['aron','joi','rival']:['gauja','car','rival',...extras]
      cast.frame(t,dt,taps,{only:people})
      if(end&&t>=4&&t<5.6)cast.company.play('arelia',t,cast.parts.get('arelia')!.acts,{blocking:pull})
      // The shot of the key toss is cut directly to the hand on the wheel.
      key.visible=!end
      key.position.y=!end?.68*Math.sin(Math.PI*smooth(t,18.15,19.2)):0
      key.rotation.z=smooth(t,18.15,19.2)*Math.PI*2
      chalk.visible=end&&t<4
      mark.visible=end&&t>=.68
      mark.scale.setScalar(smooth(t,.68,1)*(boom?1.3:1))
      stage.frame(t)
      day.root.visible=!card
      flags.visible=!deck&&!card
      inside.root.visible=cabin
      if(cabin){
        const m=line.at(t)
        inside.root.position.set(m.x,wheelsAt(family,m,ground),m.z)
        inside.root.rotation.y=Math.PI-m.yaw
        inside.frame(t)
        dash.position.copy(inside.root.position).add(new T.Vector3(.79,1.35,0))
      }
      dash.intensity=cabin?1.2:0
      if(cabin||end&&t>=24.6)greeting.play(t,[{t:end?23.55:24.08,arm:'L',dur:2.4,do:end?'wave':'thumb'}])
      else greeting.root.visible=false
      flag.pose(t)
      box.visible=!end&&t>=16&&t<22
      const rest=marks['hall.grid.lancer']
      box.position.set(rest.x,ground(rest.x,rest.z)+.062,rest.z)
      display.root.visible=end?t<10:t>=10&&t<16
      display.frame(t)
      signature.root.visible=card
      if(card){
        signature.root.position.copy(eye).add(new T.Vector3(5,0,0))
        signature.root.lookAt(eye)
        signature.frame(t-shot.t0)
      }
      prints.forEach((print,i)=>{
        const age=t-4-2*i
        print.visible=!end&&age>=0&&age<2
        if(!print.visible)return
        const ray=shotView(shot,t,stagehand,flight).aim.sub(eye).normalize()
        const right=new T.Vector3().crossVectors(ray,T.Object3D.DEFAULT_UP).normalize()
        print.position.copy(eye).addScaledVector(ray,5.6).addScaledVector(right,-3.15)
        print.scale.setScalar(.38+.62*smooth(age,0,.18))
        print.lookAt(eye)
      })
      const dip=[10,11.5,13.3].some(u=>t>=u&&t<u+.22)
      night?.frame(t+2.83,dip?.09:1,false)
      shells?.frame(t)
      if(room)room.visible=deck
      window.visible=deck&&t<15
      bell.root.visible=deck&&t>=12.4&&t<=13.9
      if(bell.root.visible){
        const z=win.z-8.6+17.2*(t-12.4)/1.5
        bell.root.position.set(-670,ground(-670,z)+.12+.12*Math.abs(Math.sin(9*t)),z)
        bell.root.rotation.y=-Math.PI/2
        bell.root.scale.setScalar(1.32)
        bell.frame(t)
      }
      const blink=end&&(t>=15.6&&t<15.81||t>=15.94&&t<16.16||t>=24.76&&t<24.99||t>=25.16&&t<25.39)
      flares.mesh.visible=blink
      flash.color.copy(blink?amber:mint)
      flash.intensity=deck?(blink?9:dip?.05:1.36):0
      book.visible=end&&t>=20&&t<23.2
      if(book.visible){
        const u=smooth(t,20.22,21.36)
        book.position.set(boy.x+.4,day.floor(boy.x,boy.z)+.49+.25*u,boy.z)
        book.rotation.set(-.94+.72*u,Math.PI/2,0,'YXZ')
      }
    },
    dispose(){night?.dispose();dusk?.dispose();neon.show()},
  }
}
