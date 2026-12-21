import { MathUtils } from 'three'
import type { Bakery } from './bakery'
import { cupRace, harbourShow } from './cup-day'
import { Puffs } from './cutscenes/night-lights'
import type { Flight } from './flight'
import type { BeatContext, SagaUnit } from './saga-beats'
import type { Story } from './story'
import type { Wildlife } from './wildlife'

const smooth=MathUtils.smoothstep

function finishLine({field,say}:BeatContext){
  if(field&&'say' in field)field.say=say
}

function bettyAnswers({field,say,ctx}:BeatContext){
  if(ctx?.sagaOpening!=='s04-open'||!field||!('story' in field))return
  const {story}=field as Story
  if(story.step||story.target)return
  let time=0
  const update=field.update.bind(field)
  field.update=(dt,input)=>{
    update(dt,input)
    if(story.phase!=='drive'||time>=2)return
    time+=dt
    if(time>=2)say('utkall-answer-betty')
  }
}

// Paint into the little print, never the sight of the live camera. A
// distant flock on the far side of the last bird, a patch of white behind
// them, one bright bulb. The saved album has exactly the same clue.
function farShore(photo:HTMLCanvasElement){
  const pen=photo.getContext('2d')
  if(!pen)return
  pen.save()
  pen.scale(photo.width/240,photo.height/180)
  // Across the water above the oystercatcher's raised beak.
  pen.translate(11,-22)
  pen.filter='blur(3px)'
  pen.fillStyle='#fffde2b8'
  pen.beginPath()
  pen.moveTo(173,77)
  pen.bezierCurveTo(177,50,195,52,197,69)
  pen.lineTo(206,77)
  pen.fill()
  pen.filter='blur(1px)'
  for(const [x,y] of [[156,82],[180,86],[207,81]]) {
    pen.fillStyle='#253643'
    pen.beginPath();pen.ellipse(x,y,8,3,.1,0,2*Math.PI);pen.fill()
    pen.fillStyle='#fbffe8'
    pen.beginPath();pen.ellipse(x-4,y-3,4,2.6,-.7,0,2*Math.PI);pen.fill()
  }
  pen.filter='none'
  const glow=pen.createRadialGradient(190,66,0,190,66,8)
  glow.addColorStop(0,'#ffffed');glow.addColorStop(.25,'#fff26c');glow.addColorStop(1,'#ffd54200')
  pen.fillStyle=glow
  pen.fillRect(182,58,16,16)
  pen.restore()
}

function lastPrint({field,ctx}:BeatContext){
  if(!field||!ctx||!('play' in field))return
  const {play}=field as Wildlife
  const prints=ctx.hud.querySelectorAll?.<HTMLCanvasElement>('.wildlife-album canvas')
  if(!prints?.[2])return
  const update=field.update.bind(field),advance=field.advance.bind(field),dispose=field.dispose.bind(field)
  const card=ctx.hud.ownerDocument.createElement('canvas')
  card.width=prints[2].width;card.height=prints[2].height
  card.style.cssText='position:absolute;left:50%;top:46%;width:min(58vw,64vh);border:1.1vh solid #fff5d4;border-bottom-width:3vh;box-shadow:0 .6em 1.7em #04112999;pointer-events:none;z-index:2'
  let age=-1,puffin=false
  const release=()=>{
    if(age<0)return
    card.remove()
    field.sagaBusy=false
    age=-1
    // The three-second shot replaces the ordinary "caught" hold.
    play.reward=1
  }
  field.advance=()=>age>=0?release():advance()
  field.dispose=()=>{release();dispose()}
  field.update=(dt,input)=>{
    if(age<0){
      const before=play.reward
      update(dt,input)
      if(before||!play.reward||play.index!==2)return
      farShore(prints[2])
      play.print(2,prints[2].toDataURL('image/jpeg',.88))
      card.getContext('2d')?.drawImage(prints[2],0,0)
      ctx.hud.append(card)
      ctx.sceneCue?.('clue',{gain:.42})
      field.sagaBusy=true
      age=0
    }else if(input.item){release();return}
    age+=dt
    if(age>=3){release();return}
    if(!puffin&&age>=2.12){
      puffin=true
      card.getContext('2d')?.drawImage(prints[0],0,0)
    }
    const fly=ctx.motion===false?0:puffin?1-smooth(age,2.12,2.43):smooth(age,1.46,2.12)
    card.style.transform='translate(-50%,-50%) translate('+(fly*(puffin?16:38))+'vw,'+(-fly*36)+'vh) rotate('+(puffin?3:-4)+'deg) scale('+(1-.88*fly)+')'
  }
}

// Follow the already animated sheep and neck rather than starting a second
// clock. Hold on the little bell between her bite and the basket arriving.
function brassBell({field,ctx}:BeatContext){
  if(!field||!ctx||!('play' in field))return
  const {play}=field as Bakery,cam=ctx.hud.querySelector?.<HTMLElement>('.bk-cam')
  const sheep=cam?.querySelector<HTMLElement>('.bk-kolla')
  const mouth=sheep?.querySelector<SVGPathElement>('.bk-kolla-mouth')
  if(!cam||!mouth||!sheep)return
  const plates=cam.querySelector<HTMLElement>('.bk-station[data-station="share"]')
  // Let the collar clear the sill, and the diners lean back while she
  // looks up from her bite. The bell rides on the same sprite as the nose.
  sheep.style.clipPath='inset(0 0 397px 0)'
  mouth.ownerSVGElement?.insertAdjacentHTML('afterbegin','<path d="M-54 28Q-68 46-56 62Q-71 80-62 96Q-75 105-75 146H75Q73 104 62 97Q70 79 55 61Q66 45 54 28Z" stroke="#140f19" stroke-width="6" fill="#292430"/>')
  mouth.insertAdjacentHTML('beforebegin','<g stroke="#543517" stroke-width="2"><path d="M-70 38Q0 80 70 38" fill="#292430" stroke="#110f13" stroke-width="5"/><path d="M-63 35Q0 66 63 35" fill="none" stroke="#d04429" stroke-width="7"/><circle cy="68" r="4" fill="#cd7526"/><path d="M-11 65Q-7 63 -7 57A7 7 0 0 1 7 57Q7 63 11 65Z" fill="#efad32"/><path d="M-6 63L-4 55" stroke="#fff5b5"/></g>')
  const update=field.update.bind(field)
  field.update=(dt,input)=>{
    update(dt,input)
    if(play.feast<3.16)return
    if(play.feast>=6.16){
      sheep.style.translate=''
      if(plates)plates.style.translate=''
      return
    }
    const focus=ctx.motion===false?1:smooth(play.feast,3.16,3.56)*(1-smooth(play.feast,5.76,6.16))
    const z=1+1.68*focus
    sheep.style.translate='0 '+(-47*focus)+'px'
    if(plates)plates.style.translate='0 '+(68*focus)+'px'
    cam.style.transform='translate('+720*(1-z)+'px,'+218*(1-z)+'px) scale('+z+')'
  }
}

// The aircraft crosses the roof on the way to its third mail drop. The
// wind peels off three ribbons from the wing tips and tail. Their colours
// spread west over the dark letters without covering the aiming disc.
function flyingColours({field,ctx}:BeatContext){
  if(!field||!ctx||!('play' in field)||ctx.motion===false)return
  const {play}=field as Flight,update=field.update.bind(field)
  const count=48,period=.05
  const colours=[0x1cddf0,0xffca3d,0xf33178].map(hex=>new Puffs(count,hex,'Flugpóstur'))
  const trail=Array.from({length:count},()=>({age:10,x:0,y:0,z:0,yaw:0}))
  for(const c of colours){ctx.root.add(c.mesh);c.mesh.visible=false}
  let gap=0,head=0
  field.update=(dt,input)=>{
    const painting=play.phase==='drive'&&play.target>=9&&play.target<=10&&play.z>-995&&play.z<-600
    if(painting||colours[0].mesh.visible){
      gap+=dt
      for(const dot of trail)dot.age+=dt
      if(painting&&gap>=period){
        gap%=period
        const dot=trail[head]
        head=(head+1)%count
        dot.age=0;dot.x=play.x;dot.y=play.y;dot.z=play.z;dot.yaw=play.yaw
      }
      let total=0
      for(const {age,x,y,z,yaw} of trail){
        const u=age/(count*period)
        if(u>=1)continue
        const gust=age*age*10
        for(let i=0;i<3;i++){
          const wing=(i-1)*(4+5*u)
          colours[i].set(total,x+Math.cos(yaw)*wing-gust,y-1.6*age+Math.sin(age*4+i)*u,
            z+Math.sin(yaw)*wing+gust*.55,1.4+6*u,.54*(1-u*u))
        }
        total++
      }
      for(const c of colours){c.mesh.visible=!!total;c.commit(total)}
    }
    update(dt,input)
  }
}

export const beatsA3:SagaUnit={
  events:{'rung-6':'duel','rung-5':'duel','cup-1':cupRace(0),'cup-2':cupRace(1),show:harbourShow,'cup-3':cupRace(2)},
  beats:[
    {mission:'rubbish',moment:'intro',run:bettyAnswers},
    {mission:'birds',moment:'intro',run:lastPrint},
    {mission:'plane',moment:'intro',run:flyingColours},
    {mission:'bakery',moment:'intro',run:brassBell},
    {mission:'cup-1',moment:'intro',run:finishLine},
    {mission:'cup-2',moment:'intro',run:finishLine},
    {mission:'show',moment:'intro',cue:'s05-mid-3'},
  ],
  relief:[{scene:'s04-end',at:7,relief:10.9},{scene:'s05-end',at:14.3,relief:15.6}],
}
