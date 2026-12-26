import { fastNormals } from '../fast-normals'
import * as T from 'three'
import type { Cutscene } from '../cutscene'
import { heroPose, makeHeroes, tappedActs } from '../cutscene-actors'
import { Company, emptySeat } from '../cutscene-cast'
import { settle, type SetBuilder } from '../cutscene-set'
import type { SceneBed } from '../scene-cues'
import { stageDress } from '../saga-dress'
import { lampSets } from '../saga-lamps'
import { showHomes } from '../lit-homes'
import { allNeon,neon as book,type NeonPlace } from '../neon-save'
import { dippedBeams } from '../roam-lights'
import { brekkaYardLight } from '../brekka-yard'
import { wallsLight } from '../farm-surface'
import { winterFlashback } from '../season'
import { gradeUniforms, setGrade } from '../grade'
import { makeSky,skyDirection } from '../sky'
import { aerialLook,setAerial } from '../aerial-fog'
import { Parts } from '../story-machinery-parts'
import { makeCabin } from './cabin'
import { hall } from './neon-night-set'
import { brekkaStage } from './brekka-set'
import { Glows, neon, neonSign, pictures } from './night-lights'
import { marksA1 as marks } from './marks-a1'

const pov={kind:'pov',on:'car',from:[-.22,1.3,.13],aim:[-.2,1.08,22],fov:50,move:'hold'} as const
const card={kind:'card',on:'hall.yard',from:[0,3,20],aim:[0,3,-14],fov:44,move:'hold'} as const
export const myrkrid:Cutscene={
  id:'s01-myrkrid',title:{is:'Myrkrið',en:'The Dark'},stamp:'neon',site:'hall',total:25,
  // Build spring once. The snowy opening borrows the winter shaders until
  // the time card, then returns the stage to the live Brekka landscape.
  world:{light:'aurora',winter:false},cast:['aron','joi','arelia','car'],
  handoff:{vehicle:'cx30',mark:'brekka.start',speed:6,liveAt:24.2},
  shots:[
    {t0:0,dur:2.5,speed:.4,light:'lit',
      cam:{kind:'car',on:'car',from:[5,.9,.8],aim:[0,.82,.08],fov:40,move:'track'},
      cues:[{at:0,cue:'launch',gain:.4,until:.4},{at:.4,cue:'hush',until:2.48}]},
    {t0:2.5,dur:3,light:'stutter',
      cam:{kind:'high',on:'hall.blackout',from:[28,29,-45],aim:[-7,8,23],fov:58,move:'hold'},
      cues:[{at:2.5,cue:'winddown'},{at:4.2,cue:'ghost',pos:[-717,71,-809],gain:.4},
        {at:5.4,cue:'wind',gain:.6,until:15.6}]},
    {t0:5.5,dur:2.5,cam:pov,light:'off',props:['cabin'],
      cues:[{at:7.06,cue:'clatter',gain:.17,room:'valley'}]},
    {t0:8,dur:.6,cam:{kind:'close',on:'car',from:[.25,1.13,1.09],aim:[.36,1.15,-.03],fov:34,move:'hold'},
      acts:[{who:'aron',t:8,dur:.59,at:'hall.bales',do:'still',face:'oh'}],props:['cabin']},
    {t0:8.6,dur:.4,cam:pov,props:['cabin']},
    {t0:9,dur:3.5,cam:{kind:'wide',on:'hall.bales',from:[17.9,1.23,-1.4],aim:[0,3.4,0],fov:55,move:'hold'},
      cues:[{at:9.94,cue:'thump',gain:.86},{at:10,cue:'pops'}]},
    {t0:12.5,dur:3,out:'fade',cam:{kind:'two',on:'hall.roadside',from:[.7,.88,-3.7],aim:[-.08,1.11,0],fov:43,move:'hold'},
      acts:[{who:'joi',t:12.5,at:'hall.roadside',do:'handOnShoulder',toward:'aron',dur:2.98},
        {who:'aron',t:12.5,at:'hall.roadside',do:'lookUp',face:'oh',dur:2.95}]},
    {t0:15.5,dur:3.5,cam:card,out:'fade',card:{stamp:'neon',is:'Neonnóttin',en:'The Neon Night',unlit:true},
      cues:[{at:15.5,cue:'bleat',gain:.33},{at:16,cue:'buzz',gain:.47,until:18.05},{at:18.07,cue:'tick'}],
      lines:[{t:16.4,cue:'s01-myrkrid-1',who:'arelia',via:'over',is:'Engin ljós. Engin Neonnótt.',en:'No lights. No Neon Night.',hold:2}]},
    {t0:19,dur:1.6,cam:card,out:'dissolve',card:{stamp:'sun',is:'Vorið eftir',en:'The spring after'},
      cues:[{at:19.25,cue:'meadow',gain:.83,until:25}],
      lines:[{t:19.2,cue:'title-vorid-eftir',who:'arelia',via:'over',is:'Vorið eftir.',en:'The spring after.',hold:1.1}]},
    {t0:20.6,dur:4.05,cam:{kind:'low',on:'brekka.yard',from:[6.25,.92,2.45],to:[7.62,1.03,3.06],aim:[.6,1.43,-.64],fov:50,move:'pull',ease:'out'},
      acts:[{who:'joi',at:'brekka.joi',t:20.65,dur:1.65,do:'pull'},
        {who:'aron',at:'brekka.aron',t:20.7,dur:1.51,do:'pull'},
        {who:'aron',at:'brekka.aron',t:22.5,dur:.62,do:'bounce',face:'grin'},
        {who:'aron',at:'brekka.aron',t:23.55,dur:1.45,do:'point',toward:'brekka.house',face:'set',tapBy:'aron',window:[23.1,23.55]},
        {who:'arelia',at:'brekka.door',t:22.2,dur:2.14,do:'wave'}],
      cues:[{at:20.9,cue:'sheet'},{at:22.39,cue:'cloth'},{at:23.95,cue:'start',car:'cx30',gain:.7,until:25}],
      lines:[{t:21.35,cue:'s01-myrkrid-3',who:'arelia',via:'room',is:'Nema við kveikjum á þeim aftur. Eitt á hverjum bæ.',en:'Unless we light them again. One on every farm.',hold:3.27}]},
    // Cut on the ignition to the exact station and heading of sheep.
    {t0:24.65,dur:.35,cam:{kind:'car',on:'car',from:[.42,5.42,-10.37],aim:[0,.86,6],fov:58,move:'chase'}},
  ],
}
export const myrkridBed:SceneBed={name:'neon',steps:[
  {t:0,level:.84,wall:16000,lag:0},{t:.01,level:.105,wall:550,lag:.39},
  {t:2.45,level:0,wall:320,lag:.12},
]}

const smooth=T.MathUtils.smoothstep, east=Math.PI/2
// Match the acceleration of the twenty-four notes in the sound strip.
export const popTimes=Array.from({length:24},(_,i)=>10+2.5*(i/23)**.8)
function travelling(t:number){
  // The first 2.5 seconds are photographed at 40 percent speed.
  const at=Math.min(2.5,t)*.4+Math.max(0,t-2.5)
  const slow=Math.max(0,Math.min(3.5,t-5.5))
  const brake=Math.max(0,Math.min(1,t-9))
  const distance=Math.min(at,4)*12+slow*(12-2*slow/3.5)+brake*(8-4*brake)
  return {x:-691+distance,z:-769-1.25*smooth(t,9,10),yaw:east-1.25*smooth(t,8.92,10)}
}

function bales(root:T.Group,ground:(x:number,z:number)=>number){
  const parts=new Parts()
  parts.bar(0xdfebe9,.82,[-.65,0,0],[.65,0,0],27)
  for(const side of [-1,1])for(const r of [.77,.48,.19]){
    parts.add(0xc1d0cc,new T.TorusGeometry(r,.022,5,24).rotateY(Math.PI/2).translate(side*.662,0,0))
  }
  for(let n=0;n<8;n++)parts.add(n%2?0xe3e9df:0xcbded7,
    new T.TorusGeometry(.805,.019,5,24).rotateY(Math.PI/2).translate(-.635+n*.18,0,0))
  const template=parts.finish(root,'Myrkrið · wrapped hay')
  const rolls=Array.from({length:9},(_,i)=>{
    const roll=i?template.clone():template
    root.add(roll)
    return roll
  })
  return (t:number)=>rolls.forEach((roll,i)=>{
    const h=i>4?1:0,j=i-5*h
    const x=-607.08+j*1.53+h*.74,z=-772.62
    const dt=Math.max(0,t-9.94-.065*(i-6))
    const bounce=i>=6?Math.max(0,dt*((i-5)*1.33+1.6)-4.9*dt*dt):0
    roll.position.set(x+(i>=6?(.72*i-5.1)*smooth(dt,0,1.65):0),
      ground(x,z)+.81+h*1.57+bounce,z-(i>=6?smooth(dt,0,1.17):0))
    roll.rotation.x=i>=6?-smooth(dt,0,1.65)*1.22:0
  })
}

// A cloth grid rolls over the roof, drops over the boy and pools around
// his boots. The double hem stays stitched to the moving edge.
function tarp(root:T.Group,ground:(x:number,z:number)=>number){
  const cols=46,rows=30,g=new T.PlaneGeometry(1,1,cols,rows),p=g.attributes.position
  const colours=[]
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const c=new T.Color(i===1||i===cols-1||j===1||j===rows-1?0xffd370:0x238287)
    colours.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  const cloth=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.75}))
  cloth.name='Brekka · tarp'
  cloth.frustumCulled=false
  root.add(cloth)
  const car=marks['brekka.yard'],kid=marks['brekka.aron']
  // Sample the apron once. Interpolate its tilt under the pooling cloth.
  const h=ground(car.x,car.z)
  const dx=(ground(car.x+2,car.z)-ground(car.x-2,car.z))/4
  const dz=(ground(car.x,car.z+3)-h)/3
  return (t:number)=>{
    cloth.visible=t>=20.6
    if(!cloth.visible)return
    const drag=smooth(t,20.78,22.24),tumble=smooth(t,21.5,22.42),drop=smooth(t,22.43,22.97)
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols*2-1,v=j/rows*2-1
      const x=car.x+u*(2.44-.74*tumble)-.34*tumble
      const z=car.z+v*(1.42-.60*tumble)+2.24*drag
      const hood=.46*smooth(u,.23,.68)+.24*smooth(u,.65,.91)
      const roof=(1.81-hood)*(1-.93*smooth(Math.abs(u),.84,1))*(1-.91*smooth(Math.abs(z-car.z),.92,1.41))
      const tent=(1.78-1.72*drop)*Math.exp(-1.8*((x-kid.x)**2+(z-kid.z)**2))
      const ripples=.044*Math.sin(u*38+v*5+t*6)+.032*Math.sin(v*24+u*3)
      p.setXYZ(j*(cols+1)+i,x,h+dx*(x-car.x)+dz*(z-car.z)+.112+Math.max(roof,tent*tumble)+ripples,z)
    }
    p.needsUpdate=true
    fastNormals(g)
  }
}

// Contact order follows the picture, not parcel order. The flash at each
// relay is over before the next one drops. All six can be read from above.
function blackout(ctx:Parameters<SetBuilder>[0],root:T.Group) {
  const lights=new Glows(260),building=hall(ctx,lights)
  const night=new T.Group()
  night.add(lights.mesh,building.root)
  root.add(night)
  const signals=[
    [pictures.wave,neon.saebol,-757,-883,2.63,'saebol'],
    [pictures.chevrons,neon.strip,-632,-895,2.98,'airstrip'],
    [pictures.wrench,neon.astun,-730,-846,3.33,'astun'],
    [pictures.flake,neon.hraun,-637,-828,4.73,'hraun'],
    [pictures.roof,neon.brekka,-709,-800,5.08,'brekka'],
  ] as const
  const lamps=signals.map(([shape,colour,x,z,when,id])=>{
    const sign=neonSign(shape,colour,.038)
    sign.root.scale.setScalar(5)
    sign.root.position.set(x,ctx.ground(x,z)+10,z)
    sign.root.rotation.x=-.35
    night.add(sign.root)
    const glow=lights.add(colour,20,.06,x,sign.root.position.y,z,.62,0)
    return {sign,glow,when,id}
  })
  // Every house goes dark with the sign over it.
  const homes:Partial<Record<NeonPlace,boolean>>={}
  // The photographed signs carry their own relay timings. During a
  // replay, later chapters' saved tubes must not relight the valley.
  book.show(allNeon('off'),false)
  return {dispose(){building.dispose();book.show();showHomes()},frame(t:number){
    night.visible=t<5.5
    const letters=8-Math.floor(8*smooth(t,3.36,4.62))
    building.frame(t,smooth(letters,0,3),true,letters)
    homes.hall=letters>0
    for(const {sign,glow,when,id} of lamps){
      sign.level=1-smooth(t,when,when+.11)
      lights.dim(glow,sign.level*.88)
      homes[id]=t<when
    }
    showHomes(homes)
  }}
}

function sparks(root:T.Group,model:ReturnType<typeof brekkaStage>['driver'],anchors:T.Vector3[]){
  const trail=8,fire=new Glows(24*trail),launch=new T.Vector3()
  root.add(fire.mesh)
  const paths=popTimes.map((at,i)=>{
    const colour=lampSets[Math.floor(i/4)][0]
    const dots=Array.from({length:trail},(_,j)=>fire.add(colour,.89-j*.081,.002))
    const direction=i===23?-1.13:(i*.61803399%1)*2.9-1.45
    return {at,dots,vx:Math.sin(direction)*17,vy:10+(i*5%9),vz:-Math.cos(direction)*13}
  })
  return (t:number)=>{
    fire.mesh.visible=t>=10&&t<15.5
    if(!fire.mesh.visible)return
    model.lamps.frame.updateWorldMatrix(true,false)
    let remaining=24
    for(const [i,{at,dots,vx,vy,vz}] of paths.entries()){
      if(t>=at)remaining--
      const origin=anchors[23-i]
      for(const [j,id] of dots.entries()){
        const age=t-at-j*.019
        fire.dim(id,age<0?0:(1-j/trail)*(1-smooth(age,1.35,2.6))*1.6)
        if(age<0)continue
        launch.copy(origin).applyMatrix4(model.lamps.frame.matrixWorld)
        launch.x+=age*vx;launch.y+=age*(vy-4.905*age);launch.z+=age*vz
        fire.move(id,launch)
      }
    }
    return remaining
  }
}

export const myrkridSet:SetBuilder=(ctx,scene)=>{
  const {root,home,heroes,driver,ground,mark,stand,acts}=brekkaStage(ctx,scene)
  const winterCrew=makeHeroes('rally')
  root.add(winterCrew.root)
  const story=stageDress(driver,4),scatter=sparks(root,driver,story.anchors)
  const night=blackout(ctx,root),hay=bales(root,ground),sheet=tarp(root,ground)
  const company=new Company(['arelia'],ground),door=marks['brekka.door']
  const path=company.path('arelia',{...door,yaw:Math.PI-door.yaw},[
    {t:18.55,to:[.23,-14.05],speed:1.67,face:1.49},
  ])
  root.add(company.root)
  const cabin=makeCabin([0x152336,0x2b3b4b,0x182f46,0x18232d,0x142235])
  const inside=new T.Group()
  inside.add(cabin.root)
  root.add(inside)
  const crossing=new Glows(15)
  const beads=Array.from({length:15},(_,i)=>crossing.add(i%3?0xbef6ff:0xffefbe,.85,.014))
  const cold=new T.PointLight(0xc6e7ff,0,7),sun=new T.HemisphereLight(0xfff4de,0xa3b38e,0)
  const dawn=new T.DirectionalLight(0xffd58b,0)
  dawn.position.set(10,9,4)
  root.add(crossing.mesh,cold,dawn,sun)
  const beam=dippedBeams(ctx,driver)
  const world=ctx.root.parent as T.Scene|null
  const setYardLight=brekkaYardLight(world), setWalls=wallsLight(world)
  const snow=world&&winterFlashback(world,'aurora')
  const grade=gradeUniforms.gradeMap.value, amount=gradeUniforms.gradeMix.value
  let spring:boolean|undefined
  const fog=world?.fog instanceof T.FogExp2?world.fog:undefined
  const was=fog&&{density:fog.density,colour:fog.color.clone()}
  const aurora=world?.getObjectByName('Aurora'),visible=aurora?.visible
  let day:ReturnType<typeof makeSky>|undefined
  // Use the same sky and atmospheric scattering as the next drive. The
  // player can scrub backwards or skip the whole scene, including the card.
  function season(morning:boolean){
    if(!aurora||!fog||!was)return
    if(spring!==morning){
      snow?.(!morning)
      setYardLight(morning?'day':'aurora')
      setWalls(morning?'day':'aurora')
      setGrade(morning?'day':'aurora',!morning)
      spring=morning
    }
    if(morning&&!day){
      day=makeSky(ctx.track,'day')
      root.add(day.root)
    }
    if(day&&day.root.visible!==morning){
      const sky=morning?day.root:aurora
      const material=(sky.children[0] as T.Mesh).material
      const colour=morning?new T.Color(day.fog):was.colour
      const light=morning?'day':'aurora'
      setAerial(aerialLook(light),skyDirection(ctx.track,light),material,[colour.r,colour.g,colour.b])
      day.root.visible=morning
    }
    aurora.visible=!morning&&!!visible
    if(morning&&day){fog.color.set(day.fog);fog.density=day.density}
  }
  function restore(){
    if(fog&&was){fog.density=was.density;fog.color.copy(was.colour)}
  }
  const point=(id:Parameters<typeof mark>[0],t:number)=>{
    if(id==='arelia'){
      const {x,z,yaw}=path.at(t)
      return {x,z,y:ground(x,z),yaw:Math.PI-yaw}
    }
    if(id==='car'&&t<19){
      const p=travelling(t)
      return {...p,y:ground(p.x,p.z)+.023}
    }
    if((id==='aron'||id==='joi')&&t<19){
      const p=mark('hall.roadside')
      p.x+=id==='aron'?-.31:.29
      p.yaw=Math.PI-.1
      return p
    }
    if(id==='joi'){
      const p=mark(id)
      p.x+=1.12
      p.yaw=.22
      return p
    }
    if(id==='car'&&t>=24.65){
      // The apron slopes into the lane. Match the sprung height of the
      // first Story.draw, interpolated between the two real axle contacts.
      const p=mark('brekka.start')
      const dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
      const front=-driver.axles.front,rear=driver.axles.rear
      const f=ground(p.x+front*dx,p.z+front*dz),b=ground(p.x-rear*dx,p.z-rear*dz)
      p.y=(b*front+f*rear)/(front+rear)+.023
      return p
    }
    return mark(id)
  }
  return {root,driver,ground,pose:point,rides:id=>id==='car',dispose(){
      snow?.(false)
      setYardLight('aurora')
      setWalls('aurora')
      if(spring!==undefined){
        if(day)day.root.visible=false
        if(aurora)aurora.visible=!!visible
        if(aurora&&was){
          const colour=was.colour
          setAerial(aerialLook(ctx.light),skyDirection(ctx.track,ctx.light),(aurora.children[0] as T.Mesh).material,[colour.r,colour.g,colour.b])
        }
        gradeUniforms.gradeMap.value=grade
        gradeUniforms.gradeMix.value=amount
      }
      restore()
      night.dispose()
    },
    speed:t=>t<9?12-4*smooth(t,5.5,9):t<19?8*(1-smooth(t,9,10)):6*smooth(t,24.2,25),
    look(id,t,out){
      const p=point(id,t)
      return out.set(p.x,p.y+(id==='aron'||id==='joi'?heroes[id].eyeHeight:1),p.z)
    },
    frame(time,dt,shot,taps){
      // The set clock loses 1.5s in the slow-motion door shot. Voices,
      // acting and the relay strip still use the director's clock.
      const t=time<=1?time/.4:time+1.5
      const morning=t>=19, seated=!!shot.props?.includes('cabin')
      home.root.visible=morning
      // The kitchen insert belongs to the first broadcast after the lever.
      home.desk.visible=false
      home.frame(t,0)
      sun.intensity=morning?2.32:0
      dawn.intensity=morning?2.4:0
      restore()
      season(morning)
      if(fog&&t>=5.5&&t<9){fog.color.setHex(0x314356);fog.density=.032}
      night.frame(t)
      hay(t)
      sheet(t)
      const car=point('car',t)
      settle(driver,ground,car.x,car.z,car.yaw)
      driver.root.visible=!seated
      emptySeat(driver.root,t>=12.5?1:0)
      driver.update(dt,this.speed(t),0,t>=8.6&&t<10,false,true)
      story.frame(time,1,scatter(t)??(t<10?24:0))
      if(t<10)beam(car)
      else beam.off()
      crossing.mesh.visible=t>=6.4&&t<=8.2
      if(crossing.mesh.visible){
        const u=(t-6.4)/1.8
        for(const [i,id] of beads.entries()){
          const x=car.x+30+.28*Math.sin(i*1.8),z=car.z+(u-.5)*46+(i-7)*.23
          crossing.move(id,{x,y:ground(x,z)+.8+.17*Math.sin(i*.66+t*4)+.09*Math.sin(t*20),z})
          crossing.dim(id,1.4*smooth(u,0,.09)*(1-smooth(u,.88,1)))
        }
      }
      inside.visible=seated
      cold.intensity=seated?1.7:t>=12.5&&t<15.5?3.5:0
      cold.position.set(car.x+.65,car.y+1.84,car.z+.5)
      if(seated){
        inside.add(winterCrew.root)
        inside.position.set(car.x,car.y,car.z)
        inside.rotation.y=Math.PI-car.yaw
        cabin.frame(t)
        const played=tappedActs(acts,taps.history??{})
        for(const who of ['aron','joi'] as const){
          const hero=winterCrew[who],s=cabin.seats[who]
          hero.rig.visible=who==='aron'||shot.cam.kind!=='close'
          hero.bust(true)
          hero.rig.position.set(s.x,s.y-hero.eyeHeight,s.z)
          hero.rig.rotation.y=0
          hero.apply(heroPose(who,played,t,undefined,taps[who],{seat:'car',drives:who==='joi'}))
        }
      } else {
        root.add(winterCrew.root)
        winterCrew.joi.rig.visible=true
        if(t>=12.5)stand(t,taps,who=>point(who,t),morning?heroes:winterCrew)
      }
      heroes.root.visible=morning&&t<24.65
      winterCrew.root.visible=!morning&&(seated||t>=12.5)
      if(morning)company.play('arelia',t,[{do:'wave',t:22.2,dur:2},{do:'talk',t:22.2,dur:2.2}],{blocking:path})
      else company.exit('arelia')
    }}
}
