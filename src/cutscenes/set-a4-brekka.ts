import * as T from 'three'
import { held, soot } from '../cast-props'
import { castMaterial } from '../cast-kit'
import { droneGlass } from '../suspects-page'
import { sceneActs, type ActorId, type MarkId } from '../cutscene'
import { heroPose, makeHeroes, tappedActs } from '../cutscene-actors'
import { Company, seats, steering } from '../cutscene-cast'
import { settle, type Marks, type SetBuilder } from '../cutscene-set'
import { makeTrailVehicle } from '../trail-vehicles'
import { dark, ivory, Parts, pivot, steel, tau, yellow } from '../story-machinery-parts'
import { sceneVehicle } from './airstrip-set'
import { brekkaSet } from './brekka-set'
import { marksA1 } from './marks-a1'
import { marksA4 } from './marks-a4'
import { Glows, Puffs } from './night-lights'

const sm=T.MathUtils.smoothstep
const marks:Marks={...marksA1,...marksA4}
const ochre=0xdba455,orange=0xff571e,teal=0x1bccd2

/** The logbook is ink on paper. The tablet uses a second, animated texture
 * so no extra WebGL scene or render target has to run behind the film. */
function picture(parent:T.Group,w:number,h:number,width=768) {
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=width*h/w
  const pen=canvas.getContext('2d')!
  pen.scale(width/768,width/768)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const screen=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}))
  parent.add(screen)
  return {pen,map,screen}
}

function logbook(parent:T.Group) {
  const root=pivot(parent,'Ferðabókin',0,.018,0)
  const p=new Parts()
  p.box(0x593235,[.88,.04,.526],[0,0,0],.018)
  for(const s of [-1,1])p.box(ivory,[.402,.035,.48],[s*.21,.031,0],.012)
  for(let i=-3;i<=3;i++)p.add(steel,new T.TorusGeometry(.023,.004,5,14).translate(0,.046,i*.06))
  p.finish(root,'Map · cover and wire')
  if(typeof document==='undefined')return {root,frame:(_:number)=>{}}
  const {pen:c,screen}=picture(root,.8,.449)
  screen.rotation.x=-Math.PI/2;screen.position.y=.052
  c.fillStyle='#fae8b9';c.fillRect(0,0,768,432)
  c.strokeStyle='#c89d6d';c.lineWidth=2
  for(let i=0;i<432;i+=26){c.beginPath();c.moveTo(0,i);c.lineTo(768,i);c.stroke()}
  const line=(path:string,ink:string,w:number)=>{
    c.strokeStyle=ink;c.lineWidth=w;c.lineJoin='round';c.lineCap='round';c.stroke(new Path2D(path))
  }
  for(let i=0;i<6;i++)line('M0 '+(225+i*34)+' Q96 '+(183+i*33)+' 148 '+(291+i*35)+' L237 440','#5da6b5',27)
  line('M165 329 Q249 122 418 143 T638 291','#d5724c',19)
  line('M170 330 Q253 127 417 147 T638 294','#fff3db',7)
  c.save();c.translate(145,208);c.rotate(-.15)
  c.fillStyle='#fffcf0';c.fillRect(-95,-78,190,166)
  c.fillStyle='#4a6d7e';c.fillRect(-83,-65,166,121)
  c.fillStyle='#9eb9a2';c.fill(new Path2D('M-83 56L-83 21L-53 4L-13 12L30 -21L82 10L82 56Z'))
  c.filter='blur(6px)';line('M-22 34Q-19 -8 10 30L36 31','#ffffee',27);c.restore()
  line('M94 122L97 154Q117 169 118 153L111 93Q88 73 83 101L88 128','#796965',8)
  line('M330 90L444 20L508 104','#879e7c',10)
  line('M417 198L496 198Q482 182 483 148A27 27 0 1 0 429 148Q431 184 417 198M447 210L466 210','#413a32',10)
  line('M433 190L482 190Q469 143 457 130Q443 153 433 190','#f4ae18',15)
  line('M558 288L558 185L634 123L711 181L711 288Z M592 288V219H643V288','#4f565a',10)
  c.setLineDash([10,9]);line('M555 342A74 31 0 1 0 703 342A74 31 0 1 0 555 342','#b73539',9)
  const pin=new T.Mesh(new T.RingGeometry(.062,.07,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xe13e13}))
  root.add(pin)
  return {root,frame(t:number) {
    const i=t<5.27?0:t<6.32?1:2
    pin.position.set([-.24,.076,.25][i],.056,[0,-.055,.113][i])
    pin.scale.setScalar(1+.17*Math.sin(t*8))
  }}
}

function kit(parent:T.Group) {
  return [10.24,10.87,11.52,12.19,12.93].map((t,i)=>{
    const p=new Parts()
    if(i===0) {
      p.bar(dark,.042,[0,.054,-.128],[0,.054,.1])
      p.bar(yellow,.057,[0,.054,.07],[0,.054,.135])
      p.bar(ivory,.046,[0,.054,.13],[0,.054,.14])
      for(let j=0;j<5;j++)p.bar(steel,.044,[0,.054,-.115+j*.025],[0,.054,-.11+j*.025])
    } else if(i===1) {
      p.bar(0x96332a,.021,[0,.023,-.1],[0,.023,.22])
      p.add(0xff612e,new T.TorusGeometry(.105,.009,6,24).rotateX(Math.PI/2).translate(0,.034,-.086))
      for(let i=-3;i<=3;i++) {
        const k=i*.028,r=Math.sqrt(.011-k*k)
        p.bar(ivory,.002,[k,.025,-.086-r],[k,.025,-.086+r],4)
        p.bar(ivory,.002,[-r,.023,-.086+k],[r,.023,-.086+k],4)
      }
    } else {
      p.box(0xe29538,[.185,.035,.187],[0,.019,0],.016)
      p.box(0x739e29,[.197,.013,.195],[0,.039,0],.006)
      p.box(0xbb311e,[.169,.017,.178],[0,.052,0],.008)
      p.box(0xffde61,[.184,.013,.191],[0,.062,.008],.006)
      p.box(ochre,[.19,.044,.19],[0,.09,0],.02)
      p.box(0xffe3a2,[.164,.01,.165],[0,.111,0],.005)
      for(let s=0;s<6;s++)p.oval(0xb97137,[.004,.002,.006],[Math.sin(s*5)*.066,.116,Math.cos(4*s)*.06])
    }
    const item=p.finish(parent,'Logi · '+(i===0?'torch':i===1?'net':'sandwich'))
    item.rotation.y=i*.55
    item.position.x=[-.42,-.19,.04,.23,.385][i];item.position.z=[.01,.03,-.075,.09,-.091][i]
    const hand=pivot(parent,'Logi · sleeve')
    const arm=new Parts(),skin=0xf1b287
    arm.bar(0x057a8c,.074,[0,.02,-.13],[i%2?-.31:.31,.44,-.76],12,.113)
    arm.bar(0xf2f8dd,.074,[0,.02,-.13],[i%2?-.014:.014,.041,-.162],12,.076)
    arm.oval(skin,[.067,.029,.098],[0,0,-.035])
    arm.oval(skin,[.023,.024,.068],[-.062,-.02,-.002],.24)
    for(let j=0;j<4;j++) {
      const x=(j-1.5)*.029
      arm.bar(skin,.015,[x,.001,.019],[x,-.02,.112-j*.007],8,.013)
      arm.oval(skin,[.013,.015,.015],[x,-.02,.112-j*.007])
    }
    arm.finish(hand,'Fingertips and cuff')
    const patch=new T.Mesh(new T.CircleGeometry(.14,28).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x321725,transparent:true,opacity:.42,depthWrite:false}))
    parent.add(patch)
    const height=-.026*(item.position.x/.42)**2
    patch.position.set(item.position.x,height+.008,item.position.z);patch.scale.set(i===0?.49:1,1,1.03)
    return (now:number)=>{
      const lift=1-sm(now,t-.18,t),away=sm(now,t+.024,t+.315)
      item.visible=now>t-.18
      patch.visible=now>t-.065
      item.position.y=height+.22*lift+.015*Math.sin(Math.PI*sm(now,t,t+.16))
      hand.visible=item.visible&&away<1
      hand.position.set(item.position.x,height+(i===1?.06:i===0?.128:.147)+.22*lift+.38*away,item.position.z-.24*away)
    }
  })
}

function humla(parent:T.Group) {
  const root=pivot(parent,'Humla')
  const p=new Parts()
  p.box(dark,[.18,.08,.24],[0,0,0],.025)
  p.box(0xf4faff,[.19,.054,.227],[0,.042,0],.018)
  p.box(orange,[.17,.031,.21],[0,.071,0],.011)
  p.box(dark,[.082,.08,.077],[0,-.065,.067],.011)
  p.bar(steel,.034,[0,-.054,.08],[0,-.054,.124])
  p.bar(dark,.024,[0,-.054,.12],[0,-.054,.132])
  const blades:T.Group[]=[]
  for(const x of [-1,1]) {
    p.bar(dark,.008,[x*.09,-.11,-.11],[x*.09,-.11,.12])
    for(const z of [-1,1]) {
      p.bar(ivory,.009,[x*.066,-.02,z*.08],[x*.09,-.11,z*.08])
      p.bar(dark,.016,[0,.017,0],[x*.2,.023,z*.18])
      p.bar(z===1?teal:orange,.027,[x*.2,.013,z*.18],[x*.2,.067,z*.18])
      p.add(dark,new T.TorusGeometry(.141,.004,5,30).rotateX(Math.PI/2).translate(x*.2,.067,z*.18))
      const blade=pivot(root,'Rotor',x*.2,.072,z*.18)
      const b=new Parts();b.box(steel,[.259,.006,.017],[0,0,0],.002);b.finish(blade,'Blades');blades.push(blade)
    }
  }
  p.finish(root,'Skids, battery and belly camera')
  return {root,spin(t:number){blades.forEach((b,i)=>{b.rotation.y=(i%2?1:-1)*t*51+i})}}
}

// Three machine badges on hooks. Pictograms painted in relief, lit in order.
function hooks(parent:T.Group) {
  const board=pivot(parent,'Snagabrettið')
  const p=new Parts()
  p.box(0x925637,[1.31,.66,.083],[0,0,0],.032)
  for(let i=-2;i<=2;i++)p.box(0xb77946,[1.28,.121,.025],[0,i*.125,.042],.008)
  const glow=new Glows(3)
  for(let i=-1;i<=1;i++) {
    const x=i*.4
    p.bar(steel,.015,[x,.25,.061],[x,.25,.13])
    p.bar(dark,.163,[x,-.02,.06],[x,-.02,.09],32)
    p.add(0xeac373,new T.TorusGeometry(.167,.01,6,28).translate(x,-.02,.091))
    if(i===-1) {
      p.oval(teal,[.08,.05,.012],[x+.031,-.012,.097]);p.box(ivory,[.144,.023,.011],[x-.044,0,.102])
      p.box(ivory,[.017,.06,.011],[x,.05,.107]);p.box(ivory,[.215,.012,.011],[x,.071,.11])
      p.box(ivory,[.152,.01,.011],[x+.015,-.093,.11])
    } else if(!i) {
      p.box(orange,[.047,.2,.012],[0,-.02,.108]);p.box(ivory,[.207,.035,.012],[0,0,.11])
      p.box(ivory,[.105,.028,.012],[0,-.096,.11])
    } else {
      p.box(orange,[.11,.058,.012],[x,0,.11])
      for(const s of [-1,1]) {
        p.bar(ivory,.01,[x,0,.115],[x+s*.079,.032,.114])
        p.box(ivory,[.078,.011,.012],[x+s*.079,.048,.114])
        p.bar(ivory,.008,[x,-.03,.115],[x+s*.055,-.075,.115])
      }
    }
    glow.add(0xffc051,.49,0,x,-.02,.14,.2,0)
  }
  p.finish(board,'Three badges');board.add(glow.mesh)
  return {board,frame(t:number){for(let i=0;i<3;i++)glow.dim(i,.08+sm(t,19.56+i*.39,19.73+i*.39))}}
}

function tablet(parent:T.Group) {
  const pad=pivot(parent,'Humla · live feed')
  const p=new Parts()
  p.box(dark,[.432,.268,.034],[0,0,0],.016)
  for(const s of [-1,1])p.box(orange,[.026,.22,.046],[s*.212,0,0],.01)
  p.finish(pad,'Tablet')
  if(typeof document==='undefined')return {pad,frame:(_:number)=>{}}
  const {pen:c,map,screen}=picture(pad,.391,.22)
  screen.position.z=.019
  const frame=(t:number)=>{
    const k=sm(t,24.5,29.2),mist=.56-.37*k+.22*sm(t,28.6,29.2)
    c.fillStyle='#344f54';c.fillRect(0,0,768,432)
    c.save();c.translate(390,240-30*k);c.rotate(-.28)
    const line=(d:string,ink:string,w:number)=>{c.lineWidth=w;c.strokeStyle=ink;c.stroke(new Path2D(d))}
    for(let i=-12;i<13;i++)line('M-500 '+i*31+'q350 -60 1000 50',i%2?'#748349':'#86904e',32)
    line('M-550 -66Q-260 -213 3 -181T488 -173','#ae9258',18)
    line('M-550 -115Q-219 -84 76 -209T472 -226','#98cdce',14)
    line('M-281 3L285 3','#a7986b',52)
    // Three disconnected marks in the grass. They only join up when
    // the helicopter catches their shadows later in the day.
    line('M-304 -64q41 -19 74 -19M19 101q49 2 94 -3M160 -93l56 7','#4b562f54',3)
    for(let i=0;i<3;i++) {
      const x=i*88-88
      c.save();c.translate(x,47);c.rotate(i*.34)
      line('M0 22V-15M-15 -11H15M-8 20H8',['#ff9c35','#d63b22','#ffeead'][i],7)
      if(i===0)line('M-20 -20L20 6M-19 6L19 -20','#243241',3)
      c.restore()
    }
    c.restore()
    for(let i=0;i<11;i++) {
      const x=75*i+63*Math.sin(i*17+t*.51),y=196+164*Math.cos(7*i)
      const g=c.createRadialGradient(x,y,0,x,y,240)
      g.addColorStop(0,'rgba(229,244,250,'+mist+')');g.addColorStop(1,'rgba(229,244,250,0)')
      c.fillStyle=g;c.fillRect(x-240,y-240,480,480)
    }
    c.strokeStyle='#e6ffff';c.lineWidth=4;c.strokeRect(24,22,720,389)
    line('M352 216H416M384 184V248','#fff',3)
    c.fillStyle='#fa522b';c.beginPath();c.arc(66,59,13,0,tau);c.fill()
    map.needsUpdate=true
  }
  return {pad,frame}
}

export const launchSet:SetBuilder=(ctx,scene,own)=>{
  const {ground}=ctx,base=brekkaSet(ctx),{root}=base
  // The title is intentionally superimposed over the sweep of the torch.
  // Keep these rules inside the film's own HUD and remove them with its set.
  const title=typeof document==='undefined'?undefined:document.createElement('style')
  if(title) {
    title.textContent='.cutscene[data-scene="s06-open"] .cutscene-title{justify-content:flex-start;padding-top:17.4vh;gap:1.1vh;background:linear-gradient(0deg,#0712221c,#07122261)}.cutscene[data-scene="s06-open"] .cutscene-title h1{font-size:min(11vh,5.1vw);text-shadow:0 .07em .16em #020619}.cutscene[data-scene="s06-open"] .cutscene-title>.cutscene-stamp{height:10.6vh}'
    ctx.hud.append(title)
  }
  const acts=sceneActs(scene)
  const driver=own??sceneVehicle(ctx,'cx30')
  const quad=makeTrailVehicle('quad',ctx.car,ctx.tune(ctx.car))
  for(const id of ['Jói','Aron Máni','Junior saddle and tall grab rails']) {
    const part=quad.root.getObjectByName(id);if(part)part.visible=false
  }
  const heroes=makeHeroes('sheep'),cast=new Company(['kristjan','arelia','logi'],ground)
  const elder=cast.figure('kristjan')
  const smudge=soot(elder),ash=castMaterial()
  ash.transparent=true;ash.depthWrite=false
  const cheek=elder.layer('Charcoal · wiped cheek',ash,b=>b.inHead(()=>{
    b.ribbon(b.face(.86),[[4.1,9.2],[6.7,9.5],[9.8,8.3]],[.6,2.1,.8],0x272831,'head')
    b.ribbon(b.face(.9),[[5.2,7.4],[7.4,7],[9.4,6.7]],[.5,1.23,.55],0x383335,'head')
  }))
  cheek.castShadow=false
  const glass=droneGlass(ctx.hud)
  held.handset(cast.figure('arelia'),cast.material)
  const pose=(id:ActorId|MarkId,t:number)=>{
    const where=id==='car'?'brekka.air':id==='kristjan'?'brekka.quad':id==='arelia'?'brekka.radio':
      id==='logi'?'brekka.packs':id==='aron'?'brekka.launch':id==='joi'?'brekka.afi':id
    const m=marks[where as MarkId]??marksA1['brekka.yard']
    const x=m.x+(id==='kristjan'?-.3*sm(t,9.2,10)**2:0),z=m.z+(id==='kristjan'?2.83*sm(t,9.2,10)**2:0)
    return {x,z,y:ground(x,z)+(id==='car'?5:0),yaw:m.yaw}
  }
  const bookStand=pivot(root,'Bonnet')
  const at=pose('brekka.bonnet',0)
  settle(driver,ground,at.x-1.54,at.z,at.yaw)
  bookStand.position.set(at.x,driver.root.position.y+.834,at.z)
  bookStand.rotation.y=Math.PI/2;bookStand.rotateX(.19)
  const book=logbook(bookStand),food=kit(bookStand)
  const badges=hooks(root),drone=humla(root),feed=tablet(root)
  const b=pose('brekka.hooks',0),launch=pose('brekka.launch',0)
  badges.board.position.set(b.x,b.y+1.5,b.z);badges.board.rotation.y=Math.PI/2
  const booth=pose('arelia',0)
  const window=pivot(root,'Kitchen · sash and warm jambs',booth.x+.53,booth.y+1.29,booth.z-.24)
  window.rotation.y=Math.PI/2
  const sash=new Parts()
  for(const s of [-1,1]) {
    sash.box(ivory,[.091,1.43,.14],[s*.82,.68,0])
    sash.box(0x705747,[.062,1.43,.1],[s*.89,.68,0])
  }
  sash.box(ivory,[1.94,.13,.44],[0,-.07,.13])
  sash.box(ivory,[1.85,.11,.14],[0,1.35,0])
  sash.box(0x73452c,[1.68,1.27,.04],[0,.65,-.56])
  sash.finish(window,'Warm kitchen')
  const dawn=new Puffs(48,0xbad3df,'Brekka · strands of valley fog')
  root.add(dawn.mesh)
  const operator=cast.path('arelia',{x:booth.x+.34,z:booth.z-.58,yaw:Math.PI/2})
  const packs=pose('logi',0)
  const logi=cast.path('logi',{x:packs.x,z:packs.z,yaw:Math.PI/2})
  const light=new T.Mesh(new T.ConeGeometry(1.5,8,28,1,true).rotateX(-Math.PI/2).translate(0,0,4),
    new T.ShaderMaterial({
      vertexShader:'varying float beam;void main(){beam=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:'varying float beam;void main(){gl_FragColor=vec4(1.0,.94,.75,.19*pow(max(0.,beam),1.45));}',
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}))
  const dew=new Puffs(130,0xffe8be,'Brekka · suspended moisture')
  light.add(dew.mesh)
  const glows=new Glows(1);glows.add(0xffc373,.86,0,0,0,0,.66)
  light.add(glows.mesh)
  const fill=new T.HemisphereLight(0xfff6de,0xd59b6d,1.1)
  root.add(driver.root,quad.root,heroes.root,cast.root,light,fill)
  ctx.root.add(root)
  const fog=(ctx.root.parent as T.Scene|null)?.fog
  const night=new T.Color(0x788ca6),day=new T.Color(0xc1dfe9)
  return {root,ground,driver,pose,dispose:()=>{title?.remove();glass?.dispose()},speed:t=>6*sm(t,27.5,29.2),rides:id=>id==='car'||id==='brekka.launch',
    look(id,t,out){const p=pose(id,t);return out.set(p.x,p.y+1,p.z)},
    frame(t,_,shot,taps) {
      const map=t>=4&&t<7.3,packing=t>=10&&t<13.4,air=t>=21&&t<29.2,screen=t>=24.5&&t<29.2
      base.frame(t,.63)
      if(fog instanceof T.FogExp2){
        fog.density=t<29.2?.069-.041*sm(t,2.7,20):.033
        fog.color.copy(night).lerp(day,sm(t,6,29.5))
      }
      glass?.frame(t-30)
      window.visible=t>=15.3&&t<19.5
      dawn.mesh.visible=t<4||t>=15.3&&t<17.7
      if(dawn.mesh.visible) {
        for(let i=0;i<dawn.capacity;i++) {
          const x=-3+Math.sin(4.6*i+t*.28)*6,z=-32+i%16*1.76+.42*t
          dawn.set(i,x,ground(x,z)+.31+.12*(i%5),z,2.15+.24*(i%4),.22*(1-sm(t,2,21)))
        }
        dawn.commit()
      }
      fill.intensity=1.25+1.68*sm(t,3,21)+3.8*sm(t,29.14,29.2)
      driver.root.visible=t<21;bookStand.visible=map||packing||t>=13.4&&t<15.3
      book.root.visible=map;book.frame(t)
      for(const set of food)set(t)
      badges.board.visible=t>=19.5&&t<21
      if(badges.board.visible)badges.frame(t)
      const k=pose('kristjan',t)
      quad.root.visible=t>=7.3&&t<10
      cast.only([])
      if(quad.root.visible) {
        const yard={x:k.x,z:k.z,yaw:.41}
        settle(quad,ground,k.x,k.z,Math.PI-.41)
        cast.play('kristjan',t,[steering(yard,.31,1.23,.43,ground(k.x,k.z)),{do:'talk',t:4.6,dur:4.47},{do:'wipe',t:8.4,dur:.47}],
          {blocking:cast.path('kristjan',yard),seat:seats.quad})
        const wipe=sm(t,8.49,8.94)
        smudge.wipe(wipe);ash.opacity=.94*(1-wipe);cheek.visible=wipe<1
      }
      if(t>=13.4&&t<14.58||t>=15.3&&t<17.7)cast.play('logi',t,[{do:'folded',t:13.25},{do:'shake',t:13.58,dur:1.04}],{blocking:logi})
      if(t>=15.3&&t<19.5)cast.play('arelia',t,[{do:'speak',t:14.8},{do:'talk',t:15.58,dur:3.83}],
        {blocking:operator,tweak:p=>{p.rise+=.54}})
      const active=tappedActs(acts,taps.history??{})
      heroes.root.visible=t<29.2&&!packing&&!badges.board.visible
      const pair=heroes.joi.rig
      pair.visible=t<4||t>=13.4&&t<19.5
      const front=pose('brekka.afi',0)
      pair.position.set(front.x,front.y,front.z)
      pair.rotation.y=Math.PI/2+.2
      heroes.joi.apply(heroPose('joi',active,t,()=>({yaw:.4-.66*sm(t,0,3.8),pitch:.04}),taps.joi))
      light.visible=t<4
      if(light.visible) {
        heroes.joi.lens.getWorldPosition(light.position)
        light.rotation.y=1.18+.54*Math.sin(t*1.25)
        for(let i=0;i<dew.capacity;i++) {
          const d=.25+7.2*((i*43%131)/131),a=i*2.39996+t*.31
          dew.set(i,.122*d*Math.cos(a),.135*d*Math.sin(a+t*.4),d,.01+.028*(i%5)/5,.26*(1-d*.12))
        }
        dew.commit()
      }
      const kid=heroes.aron.rig
      kid.visible=air||map||pair.visible
      const now=map?{x:at.x+.359,z:at.z+.04,y:at.y+.193}:air?launch:{x:front.x-.27,y:ground(front.x-.27,front.z-1.04),z:front.z-1.04}
      kid.position.set(now.x,now.y,now.z);kid.rotation.y=map?-Math.PI/2:Math.PI/2
      const aron=heroPose('aron',active,t,()=>({yaw:0,pitch:air?-.51:.1}),taps.aron)
      if(air||map)for(const hand of [0,1] as const) {
        const s=hand?1:-1,show=screen?1:1-sm(t,21.65,22.7)
        if(map) {
          // He stands on the bumper. His free hand braces the near edge
          // while the other taps the photo, bell and cup in turn.
          const i=t<5.27?0:t<6.32?1:2,pointing=hand===(i===0?1:0)
          const tip=[[20,86,36],[-11,88,43],[-27,84,25]][i]
          const lift=6*sm(Math.abs(t-[4.53,5.51,6.56][i]),.02,.34)
          const pose=aron.hands[hand]
          pose.curl=pointing?[.6,0,1,1,1]:[.15,.24,.21,.2,.32]
          pose.layers.push({w:1,shape:{of:'floor',by:pointing?'tip':'palm',
            at:pointing?[tip[0],tip[1]+lift,tip[2]]:[s*26,86,14],fingers:[0,pointing?-.55:-.33,1],
            palm:[0,-1,0],elbow:[s,-.51,-.3],curl:pose.curl}})
        } else {
          aron.hands[hand].layers.push({w:show,shape:{of:'floor',by:'palm',
            at:[s*(screen?21:10),screen?79:76,screen?32:29],fingers:[0,.24,1],
            palm:[-s*.42,1,0],elbow:[s,-1,-.3],curl:[.2,.1,.1,.1,.1]}})
        }
      }
      heroes.aron.apply(aron)
      drone.root.visible=air&&!screen||t>=29.2
      if(drone.root.visible) {
        const lift=sm(t,21.35,24.5),end=pose('car',t)
        drone.root.scale.setScalar(t>=29.2?2:1)
        if(t>=29.2)drone.root.position.set(end.x,end.y,end.z)
        else drone.root.position.set(launch.x+.34+lift*.46,launch.y+.888+lift*.615,launch.z+.02-.23*lift+.035*Math.sin(t*5))
        drone.root.rotation.y=Math.PI/2;drone.spin(t)
      }
      feed.pad.visible=screen
      if(screen) {
        feed.pad.position.set(launch.x+.34,launch.y+.81,launch.z)
        feed.pad.rotation.set(-.24,-Math.PI/2,0,'YXZ')
        feed.frame(t)
      }
    }}
}
