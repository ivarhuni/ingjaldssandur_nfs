import * as T from 'three'
import { cars, makeTune } from '../cars'
import { Company, leanOut } from '../cutscene-cast'
import { castMaterial } from '../cast-kit'
import type { Cutscene } from '../cutscene'
import { settle, type SetBuilder } from '../cutscene-set'
import { makeVehicle } from '../vehicle'
import { withPlate } from '../plates'
import { goldPlate } from './neon-night-set'
import { brekkaStage } from './brekka-set'
import { Glows, neon } from './night-lights'
import { marksA1 as marks } from './marks-a1'

export const fyrstaLjosid:Cutscene={
  id:'s01-end',title:{is:'Fyrsta ljósið',en:'The first light'},stamp:'hoof',site:'brekka',
  world:{light:'blue',winter:false},cast:['aron','joi','logi','arelia','sigurvins','car','rival'],
  handoff:{vehicle:'cx30',mark:'brekka.parked',liveAt:9.5,speed:6},total:9.5,open:0,
  shots:[
    {t0:0,dur:3,light:'lit',
      cam:{kind:'wide',on:'brekka.house',from:[8.9,1.61,17.25],aim:[2.2,3.34,3.36],fov:55,move:'hold'},
      acts:[{who:'arelia',at:'brekka.porch',t:.4,do:'wave',dur:1.7},
        {who:'aron',at:'brekka.aron',t:0,do:'lookUp',face:'smile',dur:2.8},
        {who:'joi',at:'brekka.joi',t:0,do:'handOnShoulder',toward:'aron',dur:2.8}],
      lines:[{t:.4,cue:'s01-end-1',who:'arelia',via:'room',is:'Komið eitt ljós. Sjáðu, Aron!',en:'That is one light! Look, Aron!',hold:2.1}],
      cues:[{at:0,cue:'hum',gain:.42,until:5}]},
    {t0:3,dur:2,cam:{kind:'insert',on:'brekka.radio',from:[.42,1.72,1.49],to:[.28,1.68,1.3],aim:[0,1.51,0],fov:34,move:'push'},
      cues:[{at:3,cue:'jingle',notes:[62,66,69,74],gain:.58}],
      lines:[{t:3.1,cue:'s01-end-2',who:'sigurvins',via:'radio',is:'Útvarp Sandur er komið í loftið!',en:'Radio Sandur is on the air!',hold:1.9}]},
    {t0:5,dur:1.1,cam:{kind:'wide',on:'brekka.lancer',from:[-9.4,3.24,7.95],aim:[-1.2,1,-3.2],aimTo:[-1.5,1.1,0],fov:55,move:'pan',ease:'out'},
      cues:[{at:5,cue:'slide',until:6.05,car:'lancer'},{at:6.08,cue:'crunch',gain:.42}]},
    {t0:6.1,dur:2.02,cam:{kind:'car',on:'brekka.lancer',from:[-3.9,1.29,4.68],aim:[-.92,1.22,.32],fov:24,move:'hold',shake:.23},
      acts:[{who:'logi',at:'brekka.lancer',do:'thumb',t:6.1,dur:.65,toward:'brekka.house'},
        {who:'logi',at:'brekka.lancer',do:'slap',t:6.76,dur:.8},{who:'logi',at:'brekka.lancer',do:'me',t:7.61,dur:.63}],
      cues:[{at:6.97,cue:'thunk',gain:.43},{at:7.4,cue:'thunk',gain:.44},{at:7.88,cue:'horn-logi'}],
      lines:[{t:6.2,cue:'s01-end-3',who:'arelia',via:'room',is:'Já, já, Logi minn. Bikarinn átt þú. Ennþá.',en:'Yes, yes, Logi dear. The Cup is yours. For now.',hold:3.1}]},
    // Cut on the horn. Her smile gives the last word to the challenge.
    {t0:8.12,dur:.68,cam:{kind:'close',on:'arelia',from:[-.5,1.54,4.73],aim:[0,1.43,0],fov:23,move:'hold'},
      acts:[{who:'arelia',at:'brekka.porch',t:8.13,dur:.66,do:'shake'}],
      cues:[{at:8.3,cue:'launch',car:'lancer',until:9.5}]},
    {t0:8.8,dur:.7,cam:{kind:'close',on:'aron',from:[-.22,1.04,1.16],aim:'aron',fov:37,move:'hold'},
      acts:[{who:'aron',at:'brekka.aron',t:8.8,dur:.69,do:'still',face:'set'}]},
  ],
}

export const fyrstaSet:SetBuilder=(ctx,scene)=>{
  const {root,home,heroes,driver,ground,mark,stand,acts}=brekkaStage(ctx,scene)
  const company=new Company(['arelia'],ground)
  const porch=marks['brekka.porch']
  const greeting=company.path('arelia',{...porch,yaw:Math.PI-porch.yaw})
  root.add(company.root)
  const lancer=cars.find(c=>c.id==='lancer')!
  const rival=withPlate('lancer','Logi',()=>makeVehicle(lancer,makeTune(lancer)))
  ctx.prepareVehicle?.(rival)
  goldPlate(rival)
  const logi=leanOut(rival.root,'logi',castMaterial(),{side:.915,sill:.93,ahead:.33})
  const seat=logi.root.position.x
  const moves=acts.filter(a=>a.who==='logi').map(a=>({
    t:a.t,do:a.do as 'slap'|'thumb'|'me',dur:a.dur,arm:'L' as const,
    toward:a.do==='slap'?[-.33,.783,-.1] as const:undefined,
  }))
  const pool=new Glows(1)
  pool.add(neon.brekka,13,0,-4,3,-18,.4,0)
  root.add(rival.root,pool.mesh)
  const yard=marks['brekka.parked']
  settle(driver,ground,yard.x,yard.z,yard.yaw)
  const pose=(id:Parameters<typeof mark>[0],t:number)=>{
    const p=mark(id==='car'?'brekka.parked':id==='arelia'?'brekka.porch':id)
    if(id==='rival'){
      const into=T.MathUtils.clamp((6.1-t)/1.1,0,1),away=Math.max(0,t-8.25)
      p.x+=into*into*14-10*away*away
      p.z+=2.35*into*into
      p.yaw-=.52*Math.sin(into*Math.PI)
      p.y=ground(p.x,p.z)
    } else if((id==='aron'||id==='joi')&&t>=5){
      // The boys watch from the nose of the CX-30, clear of the slide.
      p.x+=id==='joi'?5.05:3.98
      p.yaw=-.25
      p.y=ground(p.x,p.z)
    } else if(id==='aron'||id==='joi'){
      p.x=3.08
      p.z=id==='joi'?-12:-12.66
      p.y=ground(p.x,p.z)
    }
    return p
  }
  return {root,driver,ground,pose,speed:()=>0,rides:()=>false,
    look(id,t,out){
      const p=pose(id,t)
      return out.set(p.x,p.y+(id==='aron'||id==='joi'?heroes[id].eyeHeight:1.2),p.z)
    },
    frame(t,dt,_shot,taps){
      home.frame(t)
      home.desk.visible=t>=3&&t<5
      if(t>=3&&t<8.12||t>=8.8)company.exit('arelia')
      else company.play('arelia',t,[{do:'wave',t:.4,dur:1.7},{do:'talk',t:.4,dur:2.1},
        {do:'talk',t:6.2,dur:3.04},{do:'smile',t:7.93,dur:1.24},{do:'shake',t:8.1,dur:.82,amount:.52}],
        {blocking:greeting})
      pool.dim(0,.16+.72*(1-T.MathUtils.smoothstep(t,0,.8)))
      stand(t,taps,who=>pose(who,t))
      const p=pose('rival',t)
      rival.root.visible=t>=5&&t<8.7
      settle(rival,ground,p.x,p.z,p.yaw)
      rival.update(dt,Math.max(0,(6.1-t)*22,(t-8.25)*20),.43,t<6.1,false,true)
      const up=T.MathUtils.smoothstep(t,5.55,6.12)*(1-T.MathUtils.smoothstep(t,8.04,8.41))
      // Duck through the side window before straightening in the seat.
      // Otherwise the last few frames of the lean put his head through the roof.
      logi.root.position.y=-.91*(1-up)
      logi.root.position.x=seat+.33*(1-up)**2
      logi.play(t,moves,up)
    }}
}
