import * as T from 'three'
import {Airframe,blue,scarlet,cyan,orange,ink,sides,type Pilot} from './flight-craft-detail'
import {dark,ivory,steel,yellow,tau,type Point} from './story-machinery-parts'
import {Spitfire,defaultAirframe,type AirframeChoice} from './spitfire-craft'
import type {FlightState} from './spitfire-rig'

export type FlightKind='heli'|'plane'|'haywing'

import {helicopter} from './flight-heli'

// Tapered foil roots, sail ribs and struts are built into the opaque batch.
function fixedWing(root:T.Group,plate:string,farm:boolean) {
  const body=new Airframe(root,farm?1.289:1.244,-.417,.324)
  const {shell:p,lights:l,glass:g}=body
  const paint=farm?scarlet:yellow
  const w=farm?.837:.722, height=farm?2.52:2.459
  p.box(paint,[w*2,.607,2.107],[0,.934,-.382],.172)
  p.box(dark,[w*1.913,.189,1.875],[0,1.191,-.467],.065)
  p.box(ink,[w*1.727,.186,.368],[0,1.529,-1.003],.057,.103)
  g.box(0x418ca9,[w*1.956,1.166,1.648],[0,1.821,-.439],.225)
  p.box(paint,[2*w+.141,.157,1.721],[0,height-.066,-.408],.063)
  for(const s of sides) {
    const x=w*s
    p.bar(ink,.051,[x,1.153,-1.269],[x*.901,height-.066,-1.134])
    p.bar(dark,.049,[x,1.153,.361],[x*.901,height-.066,.287])
    p.bar(ink,.033,[x,1.153,-.005],[x*.966,height-.066,-.009])
    p.bar(paint,.068,[x,1.191,-1.255],[x,1.192,.415])
    p.bar(ivory,.031,[x,1.316,-1.256],[x,1.317,.408])
    p.box(dark,[.05,.052,.227],[x,1.251,-.154],.014)
    l.oval(0xfff6dc,[.097,.082,.052],[s*.521,1.336,-1.316])
  }
  if(farm)hayKit(body)
  else bushKit(body)
  if(farm)body.plate(plate,[0,.948,1.897],.843)
  else body.plate(plate,[0,1.361,4.465],.867)
  return body
}

function bushKit(body:Airframe){
  const {shell:p,lights:l}=body
  p.oval(yellow,[.716,.553,1.031],[0,1.189,-1.561],.075)
  p.bar(dark,.45,[0,1.281,-2.34],[0,1.281,-2.543],30,.406)
  for(let i=0;i<9;i++) {
    const a=tau*i/9
    p.bar(steel,.083,[Math.cos(a)*.216,1.281+Math.sin(a)*.216,-2.531],
      [Math.cos(a)*.378,1.281+Math.sin(a)*.378,-2.503])
  }
  body.rotor('Propeller',[0,1.293,-2.634],'z',1.174,2,yellow,34)
  p.oval(scarlet,[.165,.165,.245],[0,1.293,-2.717])
  // Enamel bands follow the taper of the fabric-covered aft fuselage.
  p.bar(yellow,.655,[0,1.421,.067],[0,1.28,4.192],18,.116)
  p.profile(yellow,.353,0,[[.111,2.339],[3.292,1.434],[2.215,1.418],[.13,1.41]],.059)
  for(const s of sides) {
    p.bar(blue,.048,[s*.649,1.36,.2],[s*.119,1.274,4.069],9,.02)
    p.bar(ivory,.036,[s*.674,1.473,.199],[s*.122,1.326,4.061],9,.018)
    p.bar(blue,.046,[s*.7,1.058,-1.691],[s*.724,1.144,.277])
    p.bar(steel,.042,[s*.441,.815,-.177],[s*1.163,.389,-.883])
    p.bar(blue,.061,[s*.511,.974,-1.171],[s*1.142,.393,-.882])
    body.wheel(s*1.09,-.887,.37,.243,yellow)
    // Softly rounded tips, aileron gaps, pitot and high-contrast leading edge.
    const wing=(color:number,from:number,to:number,dy:number)=>{
      p.profile(color,to-from,s*(from+to)/2,[[-1.461,2.449+dy],[-1.349,2.57+dy],
        [-.838,2.608+dy],[.279,2.461+dy],[.249,2.428+dy],[-1.289,2.38+dy]],.021)
    }
    wing(yellow,.02,4.259,0)
    wing(blue,4.27,4.46,0)
    wing(ivory,4.47,4.611,0)
    wing(blue,4.62,4.819,0)
    wing(yellow,4.828,5.167,0)
    p.oval(yellow,[.216,.083,.866],[s*5.134,2.473,-.592])
    p.bar(blue,.029,[s*.722,2.469,-1.469],[s*5.151,2.469,-1.469])
    p.bar(ink,.01,[s*2.726,2.512,.028],[s*4.812,2.512,.028])
    for(const z of [-1.214,-.169])p.bar(ink,.031,[s*.615,.833,-.307],[s*3.603,2.419,z])
    p.bar(steel,.015,[s*1.577,1.341,-.263],[s*1.577,2.427,-.4])
    l.oval(s<0?0xff2414:0x12ff96,[.068,.055,.141],[s*5.326,2.492,-.698])
    p.oval(0x242631,[.09,.107,.287],[s*.644,1.193,-1.901])
  }
  const tail:[number,number][]=[[3.135,1.346],[3.664,1.413],[4.33,1.353],[4.281,1.324],[3.253,1.302]]
  p.profile(yellow,2.4,0,tail,.01)
  for(const s of sides) {
    p.profile(ivory,.091,s*1.258,tail,.01)
    p.profile(blue,.156,s*1.394,tail,.01)
    p.profile(yellow,.187,s*1.578,tail,.01)
  }
  p.profile(yellow,.137,0,[[2.694,1.571],[3.455,2.523],[3.79,2.676],[4.214,2.57],[4.391,1.293],[3.33,1.306]],.023)
  p.profile(blue,.188,0,[[3.389,2.441],[4.219,2.368],[4.221,2.548],[3.79,2.652],[3.47,2.511]],.014)
  body.flag(.099,2.138,3.856)
  body.beacon([0,2.698,3.806])
  p.bar(blue,.057,[0,1.265,3.865],[0,.157,4.122])
  p.bar(steel,.031,[0,1.144,3.359],[0,.201,4.122])
  body.wheel(0,4.103,.158,.125,steel)
}

function hayKit(body:Airframe) {
  const {shell:p,lights:l}=body
  const straw=0xeeb44c,shadow=0x895228
  p.box(scarlet,[1.168,.881,1.458],[0,1.058,-1.838],.108)
  p.box(ink,[1.068,.633,.062],[0,1.021,-2.571],.022)
  for(let i=0;i<11;i++)p.box(steel,[.028,.54,.032],[.086*(i-5),1.021,-2.613])
  p.box(ivory,[1.004,.079,.061],[0,1.477,-2.513],.017)
  p.bar(ink,.063,[-.452,1.413,-1.714],[-.452,2.202,-1.714],14)
  p.bar(steel,.084,[-.452,2.078,-1.714],[-.452,2.231,-1.773],12)
  p.box(ivory,[1.833,.058,1.822],[0,2.499,-.399],.017)
  p.box(scarlet,[1.941,.089,1.924],[0,2.565,-.401],.037)
  p.box(shadow,[1.902,.137,1.645],[0,.818,1.039],.044)
  p.bar(ink,.142,[-1.151,.503,.911],[1.151,.503,.911])
  p.bar(ink,.107,[-.892,.331,-1.721],[.892,.331,-1.721])
  for(const s of sides){
    l.oval(0xffed9f,[.115,.115,.074],[s*.398,1.338,-2.622])
    p.bar(steel,.046,[s*.444,.829,-1.157],[s*.836,.331,-1.715])
    body.wheel(s*.828,-1.718,.323,.217,scarlet,true)
    body.wheel(s*1.075,.927,.535,.263,scarlet,true)
    p.profile(scarlet,.459,s*1.077,[[.253,.907],[.538,1.131],[1.191,1.137],[1.528,.912],[1.51,.858],[.307,.854]],.029)
    // Clamped boards support two big wire-caged fans. The alternating
    // sail panels and lashings make it clear this one was built on the farm.
    for(const z of [-.653,.624]){
      p.bar(shadow,.074,[s*.614,1.04,z],[s*2.93,1.53,z])
      p.bar(steel,.037,[s*.772,1.043,z],[s*2.853,1.617,z])
    }
    for(let i=0;i<5;i++) {
      const x=s*(.946+.232*i)
      p.profile(i%2?ivory:orange,.22,x,[[-.805,1.734],[-.653,1.834],[.742,1.754],[.709,1.71],[-.642,1.674]],.008)
      p.bar(shadow,.028,[x+s*.111,1.766,-.788],[x+s*.111,1.766,.755])
    }
    const x=s*3.047
    p.bar(ink,.045,[s*1.849,1.731,0],[s*2.013,1.731,0])
    for(const y of [1.632,1.981])p.add(scarlet,new T.TorusGeometry(1.041,.058,7,40).rotateX(Math.PI/2).translate(x,y,0))
    for(let i=0;i<8;i++){
      const a=tau*i/8,u=Math.cos(a),v=Math.sin(a)
      p.bar(steel,.023,[x+u*1.039,1.636,v*1.039],[x+u*1.039,1.98,v*1.039],6)
      if(i%2===0)p.bar(ink,.024,[x,1.634,0],[x+u*1.039,1.634,v*1.039],7)
    }
    p.bar(steel,.127,[x,1.59,0],[x,1.959,0],16)
    body.rotor(s<0?'Port fan':'Starboard fan',[x,1.8,0],'y',.977,5,yellow,s*14)
    l.oval(s<0?0xff4b42:cyan,[.093,.066,.107],[s*4.095,1.991,0])
  }
  // Horizontal bales behind the cab, complete with spiral ends and twine.
  for(let i=0;i<3;i++) {
    const x=i===2?0:(i?1:-1)*.422,y=i===2?2.011:1.277
    p.bar(straw,.406,[x,y,.51],[x,y,1.721],19)
    const coil:Point[]=[]
    for(let j=0;j<=55;j++){
      const a=j*.437,r=.017+j*.0065
      coil.push([x+r*Math.cos(a),y+r*Math.sin(a),1.726])
    }
    p.pipe(0xc48730,.018,coil,57)
    for(const z of [.674,1.509])p.add(ink,new T.TorusGeometry(.402,.021,5,21).translate(x,y,z))
  }
  p.bar(shadow,.089,[0,1.088,1.212],[0,1.82,3.077])
  p.box(scarlet,[2.172,.088,.748],[0,1.908,2.83],.044)
  for(const s of sides) {
    p.box(ivory,[.099,.1,.75],[s*.831,1.908,2.83],.039)
    p.box(orange,[.052,.1,.75],[s*.705,1.908,2.83],.022)
  }
  p.profile(scarlet,.141,0,[[2.246,1.906],[2.839,2.701],[3.137,2.676],[3.293,1.786]],.022)
  body.flag(.093,2.218,2.883)
  body.beacon([0,2.712,2.979])
}

// The flight simulation sets the world pose. The model keeps the contact
// point at y=0 and only turns the moving assemblies in local space.
export class FlightCraft {
  readonly root=new T.Group()
  private readonly body:Airframe|Spitfire
  constructor(kind:FlightKind,pilot:Pilot,plate:string,airframe:AirframeChoice=defaultAirframe()){
    const spitfire=kind==='plane'&&airframe!=='bush'
    this.root.name=kind==='heli'?'Brekka · Hringur':kind==='plane'?'Brekka · Lóa':'Brekka · Heyvængur'
    if(spitfire)this.root.name='Spitfire Mk IX · Lundi'
    this.body=kind==='heli'?helicopter(this.root,plate):spitfire?new Spitfire(this.root,plate):fixedWing(this.root,plate,kind==='haywing')
    this.body.finish()
    this.update(0,0,0,pilot)
  }
  update(time:number,speed:number,airborne:number,pilot:Pilot,state?:FlightState) {
    return this.body.pose(time,speed,airborne,pilot,state)
  }
  /** They have climbed out: nobody sits in it any more. */
  leave() {
    for(const who of ['Aron Máni','Jói']) {
      const seat=this.root.getObjectByName(who)
      if(seat)seat.visible=false
    }
  }
}
