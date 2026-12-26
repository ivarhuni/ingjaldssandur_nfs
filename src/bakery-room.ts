import * as T from 'three'
import { Make, type Look, type P3 } from './bakery-make'
import { RoomLight } from './bakery-light'
import { carve, egg, melt } from './bakery-skin'
import { rangeInside } from './bakery-range'
import { barnInside, barnOutside, festoon, hay, leaf, straws } from './bakery-barn'
import { barn, door, lampPlace, room, table } from './bakery-plan'
export { barn, door, lampPlace, pane, room, table } from './bakery-plan'

// The little kitchen in Gummi's barn at Ástún: a table, a counter, a black grill
// and two shelves, in the corner between the hatch and the big door. The barn
// itself is in bakery-barn.ts. The lens comes in through the hatch.

const iron=0x25262a
const wood=(tone:number,grain:0|1|2=0):Look=>({tone,stuff:'wood',grain})

/** Something loose that jumps when the table or the floor is struck. */
export interface Loose {mesh:T.Object3D,x:number,y:number,z:number,turn:number,lift:number,speed:number,rock:number,rockSpeed:number,light:number,on:'table'|'shelf'|'floor'|'hook'}

function tableTop(m:Make) {
  const {x,z,half,deep,top}=table,n=6,w=2*deep/n
  for(let i=0;i<n;i++)m.board([x,top-.024,z-deep+(i+.5)*w],[2*half,.048,w-.0025],[0xb9a68a,0xab977b,0xc2b094,0xa38f73][(i*5)%4],{rough:.5,seed:(i*.271+.09)%1},.006)
  for(const s of [-1,1]) {
    m.board([x+s*(half-.13),top-.10,z],[.05,.10,2*deep-.14],0x9a6a3c)
    for(const q of [-1,1])m.turned([x+s*(half-.13),0,z+q*(deep-.11)],[[0,0],[.030,0],[.036,.03],[.034,.10],[.046,.13],[.046,.16],[.032,.19],[.040,.40],[.046,.56],[.034,.59],[.050,.62],[.050,.77]],{tone:0x9a6a3c,stuff:'wood',grain:1},20)
  }
  for(const q of [-1,1])m.board([x,top-.10,z+q*(deep-.07)],[2*half-.26,.10,.032],0xa2713f)
  // The drawer and its knob.
  m.board([x+.42,top-.10,z+deep-.048],[.56,.078,.016],0xb37f4c);m.turned([x+.42,top-.10,z+deep-.03],[[0,-.014],[.014,-.014],[.018,0],[.012,.014],[0,.016]],{tone:0xc79a4a,stuff:'copper'},16)
}
/** Two shelves on the back wall, and the rail where the pans hang. */
function shelves(m:Make) {
  const z=-room.z
  for(const [y,x0,x1] of [[1.40,-.24,1.16],[1.82,-.24,1.16]] as const) {
    m.board([(x0+x1)/2,y,z+.12],[x1-x0,.03,.23],0xa5723f,{seed:y*.3},.008)
    for(const s of [x0+.14,x1-.14]){m.pipe([[s,y-.02,z+.21],[s,y-.07,z+.16],[s,y-.15,z+.05],[s,y-.20,z+.025]],.008,{tone:iron,stuff:'iron'});m.box([s,y-.10,z+.012],[.03,.22,.012],{tone:iron,stuff:'iron'},.004)}
  }
  // A rail of hooks under the lower shelf.
  m.bar([-.18,1.30,z+.09],[1.10,1.30,z+.09],.007,{tone:0xc79a4a,stuff:'copper'})
}
function sacks(m:Make) {
  // Flour under the hatch, where nobody works: two that lie, and one that stands open.
  const lying=(at:P3,yaw:number,tone:number,k:number)=>{
    const g=carve((a,b,c)=>{
      const l=.006*Math.sin(b*46+a*13)+.007*Math.sin(a*27+c*19+k*9),u=Math.abs(a)/.31
      return melt(egg(a,b,c,-.05,0,0,.27,.098,.185),egg(a,b,c,.07,.002,0,.26,.094,.180),.10)+l+.020*Math.max(0,u-.72)
    },[-.38,-.15,-.24],[.38,.15,.24],.017)
    g.rotateY(yaw);m.add(g,at,{tone,stuff:'sack',seed:k})
    for(const s of [-1,1])m.bar([at[0]+Math.cos(yaw)*s*.315,at[1]+.012,at[2]-Math.sin(yaw)*s*.315-.10],[at[0]+Math.cos(yaw)*s*.315,at[1]+.012,at[2]-Math.sin(yaw)*s*.315+.10],.010,{tone:0x8f4a34,stuff:'sack',rough:1})
  }
  lying([-1.18,.105,-2.36],.06,0xd9c8a2,.2);lying([-1.15,.285,-2.38],-.09,0xe0d1ae,.6)
  m.turned([-1.86,0,-2.38],[[0,.004],[.150,.004],[.182,.03],[.196,.12],[.190,.25],[.178,.36],[.176,.43],[.192,.455],[.200,.440],[.198,.400],[.206,.392],[.212,.42],[.204,.466],[.186,.474],[.166,.452],[.163,.40],[0,.405]],{tone:0xdccba6,stuff:'sack',rough:1},44)
  m.turned([-1.86,.395,-2.38],[[0,.040],[.07,.030],[.165,.002]].reverse() as [number,number][],{tone:0xf4eee0,stuff:'plaster',rough:1},30)
}
export const cup=(m:Make,tone:number,at:P3=[0,0,0])=>{
  m.turned(at,[[0,.004],[.022,.004],[.026,0],[.030,.004],[.037,.03],[.040,.062],[.0425,.066],[.041,.069],[.038,.066],[.035,.032],[.026,.012],[0,.010]],{tone,stuff:'enamel'},28,(_x,y)=>y>.060?0x1c3a63:undefined)
  m.pipe([[at[0]+.036,at[1]+.052,at[2]],[at[0]+.062,at[1]+.050,at[2]],[at[0]+.060,at[1]+.022,at[2]],[at[0]+.034,at[1]+.018,at[2]]],.0045,{tone,stuff:'enamel'},false,14,8)
}
const pan=(m:Make,r:number,deep:number,copper:boolean)=>{
  const look:Look=copper?{tone:0xc6703c,stuff:'copper'}:{tone:0xe8e6df,stuff:'enamel'}
  m.turned([0,0,0],[[0,.003],[r*.92,.003],[r*.98,.012],[r,deep],[r*1.045,deep+.003],[r*1.03,deep+.008],[r*.965,deep],[r*.94,.018],[0,.012]],look,40,copper?undefined:(_x,y)=>y>deep-.002?0x23467c:undefined)
  m.pipe([[r*.98,deep-.012,0],[r*1.25,deep+.01,0],[r*2.2,deep+.028,0],[r*2.45,deep+.022,0]],.0085,copper?{tone:iron,stuff:'iron'}:{tone:0x23467c,stuff:'enamel'})
}
export const jar=(m:Make,tone:number,h=.15)=>m.turned([0,0,0],[[0,0],[.042,0],[.050,.008],[.052,h*.7],[.040,h*.86],[.040,h*.92],[.047,h*.93],[.047,h*1.04],[0,h*1.06]],{tone,stuff:'enamel'},28,(_x,y)=>y>h*.92?0xb98a55:y>h*.30&&y<h*.56?0xf3ead4:undefined)

export class BakeryRoom {
  readonly root=new T.Group()
  readonly light=new RoomLight(new T.Vector4(table.x,table.z,table.half,table.deep),table.top,{left:-barn.west,open:true})
  readonly paint:T.MeshStandardMaterial
  readonly loose:Loose[]=[]
  readonly lamp=new T.Group()
  readonly leaves=new T.Group()
  readonly shell=new T.Group()
  private swing=0
  private swingSpeed=0
  private sway=0
  constructor() {
    this.root.name='Barn'
    this.paint=this.light.paint({side:T.FrontSide})
    const still=new Make(),straw=new Make()
    barnInside(still);hay(still);tableTop(still);shelves(still);rangeInside(still);sacks(still);festoon(still)
    this.furnish(still)
    this.root.add(still.mesh(this.paint,'Barn · room'),straws(this.light,straw))
    this.things();this.hang();this.doors();this.outside()
    this.root.add(this.lamp,this.leaves,this.shell)
  }
  private furnish(m:Make) {
    // The milk churn and the flour barrel, by the wall beside the big door.
    m.turned([3.02,0,-.52],[[0,0],[.155,0],[.165,.02],[.168,.30],[.150,.40],[.095,.47],[.090,.53],[.112,.545],[.115,.565],[.075,.57],[.070,.60],[0,.605]],{tone:0xb4babd,stuff:'iron',metal:.75,rough:.40},36)
    m.turned([2.94,0,-1.16],[[0,0],[.24,0],[.29,.18],[.30,.34],[.285,.62],[.255,.72],[.245,.70],[.26,.40],[0,.40]],{tone:0x9d6c3c,stuff:'wood',grain:1},26,(_x,y)=>y>.09&&y<.125||y>.55&&y<.585?0x4a4c50:undefined)
  }
  private put(m:Make,name:string,x:number,y:number,z:number,on:Loose['on'],light=1,turn=0) {
    const mesh=m.mesh(this.paint,'Barn · '+name)
    mesh.position.set(x,y,z);mesh.rotation.y=turn
    this.root.add(mesh)
    const item:Loose={mesh,x,y,z,turn,lift:0,speed:0,rock:0,rockSpeed:0,light,on}
    this.loose.push(item)
    return item
  }
  private things() {
    const z=-room.z,shelfCup=[0xf2efe6,0xd9e6ea,0xf2efe6,0xe9c9b8]
    shelfCup.forEach((tone,i)=>{const m=new Make();cup(m,tone);this.put(m,'cup '+i,-.12+i*.135,1.415,z+.13,'shelf',1.2,.6+i*.9)})
    const tones=[0x3f6a78,0xb5493c,0x7d8f52,0xd9a63c]
    tones.forEach((tone,i)=>{const m=new Make();jar(m,tone,.15-.012*(i%2));this.put(m,'jar '+i,.48+i*.17,1.415,z+.12,'shelf',.7)})
    for(let i=0;i<3;i++){const m=new Make();pan(m,.10-.013*i,.07-.006*i,true);const p=this.put(m,'copper pan '+i,.05+i*.33,1.27-.02*i,z+.10,'hook',.8);p.mesh.rotation.set(0,0,-Math.PI/2);p.mesh.position.y=1.29}
    {const m=new Make();pan(m,.13,.11,false);this.put(m,'enamel pan',-.02,1.835,z+.13,'shelf',.6,.4)}
    {const m=new Make();m.turned([0,0,0],[[0,0],[.066,0],[.085,.02],[.090,.10],[.068,.15],[.048,.165],[.050,.18],[.02,.20],[.012,.215],[0,.22]],{tone:0x2f6f7a,stuff:'enamel'},36)
      m.pipe([[.08,.05,0],[.13,.07,0],[.145,.12,0],[.17,.15,0]],.011,{tone:0x2f6f7a,stuff:'enamel'});m.pipe([[-.05,.15,0],[-.08,.25,0],[.02,.29,0],[.07,.24,0],[.05,.15,0]],.005,{tone:iron,stuff:'iron'})
      this.put(m,'coffee pot',.34,1.835,z+.12,'shelf',.6,-.5)}
    {const m=new Make();m.box([0,.075,0],[.26,.15,.12],{tone:0x7a3f26,stuff:'wood',grain:0},.018);m.box([-.055,.08,.061],[.11,.10,.004],{tone:0xcdb58c,stuff:'sack'},.002);m.box([.075,.10,.061],[.085,.045,.004],{tone:0xf0e2b4,stuff:'glow',rough:.75},.002);for(const s of [.055,.095])m.turned([s,.045,.062],[[0,0],[.012,0],[.012,.012],[0,.014]],{tone:0xe9dcc0,turn:[Math.PI/2,0,0]},14)
      this.put(m,'radio',.76,1.835,z+.12,'shelf',.5)}
    // On pegs over the hay: a coil of rope, and the lantern for the way to the sheep.
    {const m=new Make();for(let i=0;i<6;i++)m.add(new T.TorusGeometry(.125+.012*Math.sin(i*2.1),.0105,7,40),[.004*Math.sin(i*3),-.13+.006*Math.cos(i*4),.012*(i-2.5)],{tone:[0xc9a66a,0xbd9858,0xd3b27a][i%3],stuff:'sack',rough:1});m.pipe([[-.02,-.02,0],[0,-.10,.045],[.01,-.25,.05],[.03,-.33,.02]],.0105,{tone:0xc9a66a,stuff:'sack'})
      this.put(m,'rope',-2.62,1.93,z+.13,'hook',.5)}
    {const m=new Make(),red={tone:0xa63a28,stuff:'enamel'} as const
      m.turned([0,-.40,0],[[0,0],[.075,0],[.080,.012],[.078,.052],[.045,.066],[.040,.075],[0,.076]],red,30);m.turned([0,-.325,0],[[.034,0],[.052,.030],[.055,.066],[.040,.116],[.034,.12]],{tone:0xffcf8e,stuff:'glow',rough:1.7},26);m.turned([0,-.205,0],[[.036,0],[.060,.006],[.056,.020],[.030,.052],[.028,.070],[0,.074]],red,28)
      for(const s of [-1,1])m.pipe([[s*.070,-.345,0],[s*.088,-.28,0],[s*.086,-.20,0],[s*.050,-.165,0]],.0055,red,false,12,8);m.pipe([[-.07,-.20,0],[-.06,-.06,0],[0,0,0],[.06,-.06,0],[.07,-.20,0]],.003,{tone:iron,stuff:'iron'},false,20,6)
      this.put(m,'lantern',-3.02,1.98,z+.17,'hook',.5)}
    // What lies on the table: a crock of spoons, a cup of coffee, a candle.
    {const m=new Make();jar(m,0xb9b2a2,.15);for(let i=0;i<5;i++){const a=i*1.3;m.bar([.012*Math.cos(a),.05,.012*Math.sin(a)],[.050*Math.cos(a),.27+.015*(i%3),.050*Math.sin(a)],.0055,wood([0xc79560,0xa8713d,0xd3a56a][i%3],1));m.add(carve((x,y,z)=>egg(x,y,z,0,0,0,.022,.032,.007),[-.03,-.04,-.015],[.03,.04,.015],.006),[.054*Math.cos(a),.295+.015*(i%3),.054*Math.sin(a)],{...wood([0xc79560,0xa8713d,0xd3a56a][i%3],1),turn:[0,a,0]})}
      this.put(m,'spoons',-1.13,table.top,.19,'table',.5)}
    {const m=new Make();cup(m,0xf2efe6);m.turned([0,.050,0],[[0,.0002],[.035,0]],{tone:0x2a1509,rough:.05},20);this.put(m,'coffee',-1.10,table.top,-.62,'table',1.3,-.8)}
  }
  private hang() {
    const m=new Make(),shade=0x2f5f63
    m.bar([0,.0,0],[0,.60,0],.0045,{tone:0x2a2624})
    m.turned([0,-.16,0],[[.030,.175],[.034,.15],[.052,.135],[.120,.085],[.182,.018],[.190,.004],[.186,0],[.178,.012],[.115,.074],[.048,.122],[.028,.135]],{tone:shade,stuff:'enamel'},44,(_x,y)=>y<.006?0xc79a4a:undefined)
    m.turned([0,-.075,0],[[0,.052],[.020,.052],[.021,.02],[0,.02]],{tone:0xc79a4a,stuff:'copper'},18)
    m.turned([0,-.125,0],[[0,.0],[.018,.006],[.030,.024],[.032,.040],[.024,.062],[.014,.078],[0,.080]],{tone:0xffd9a0,stuff:'glow',rough:7},22)
    // Under the shade it is white, and it glows.
    m.turned([0,-.162,0],[[.176,.014],[.113,.075],[.046,.122]].reverse() as [number,number][],{tone:0xffe3b8,stuff:'glow',rough:1.15},44)
    this.lamp.add(m.mesh(this.paint,'Barn · lamp'))
    this.lamp.position.set(lampPlace[0],room.high-.02,lampPlace[2])
    this.lamp.children[0].position.y=-.60
  }
  private doors() {
    // Both leaves are open to the evening.
    for(const [s,z,turn] of [[1,door.z0,2.45],[-1,door.z1,-1.95]] as const) {
      const m=new Make(),g=new T.Group()
      leaf(m,s);g.add(m.mesh(this.paint,'Barn · door'));g.position.set(room.x+barn.wall+.04,0,z);g.rotation.y=turn
      this.leaves.add(g)
    }
  }
  private outside() {
    const out=new Make()
    barnOutside(this.shell,out)
    this.shell.add(out.mesh(this.light.paint({inside:0,key:'-out'}),'Barn · outside')) // only the light differs, and that is a number
  }

  /** The table, or the floor, is struck: 0 to 1. Everything loose jumps, the nearest first. */
  whump(power:number,x=table.x,z=table.z) {
    for(const l of this.loose) {
      const far=Math.hypot(l.x-x,l.z-z),k=power*l.light*(l.on==='table'?1.35:l.on==='shelf'?.85:.45)/(1+far*.18)
      if(l.lift<.02)l.speed=Math.max(l.speed,k*1.7)
      ;l.rockSpeed+=k*(((l.x*37.7)%1+1)%1>.5?1:-1)*(5+4*k)
    }
    this.swingSpeed+=power*(x>=0?.9:-.9)
    this.sway=Math.max(this.sway,power)
  }
  update(dt:number,time:number) {
    this.light.uniforms.roomTime.value=time
    for(const l of this.loose) {
      if(l.lift<=0&&l.speed<=0&&Math.abs(l.rock)<.002&&Math.abs(l.rockSpeed)<.02) {if(l.rock){l.rock=0;l.mesh.rotation.z=l.on==='hook'?l.mesh.rotation.z:0}continue}
      l.speed-=9.8*dt;l.lift+=l.speed*dt
      if(l.lift<0) {
        l.lift=0;l.rockSpeed*=.55;l.speed=l.speed<-.35?-l.speed*.36:0
      }
      l.rockSpeed+=(-l.rock*190-l.rockSpeed*(l.lift>0?.6:7))*dt;l.rock+=l.rockSpeed*dt
      l.rock=Math.max(-.6,Math.min(.6,l.rock))
      if(l.on==='hook')l.mesh.rotation.y=l.rock*.6
      else {l.mesh.position.y=l.y+l.lift;l.mesh.rotation.z=l.rock*.5;l.mesh.rotation.y=l.turn+l.rock*.3}
    }
    this.swingSpeed+=(-this.swing*14-this.swingSpeed*.5)*dt;this.swing+=this.swingSpeed*dt
    this.lamp.rotation.set(this.swing*.55,0,this.swing)
  }
  /** Where the lamp's bulb is now, in the room. */
  bulb(out:T.Vector4) {
    const y=-.70
    return out.set(lampPlace[0]-Math.sin(this.swing)*y,room.high-.02+Math.cos(this.swing)*y,lampPlace[2]+Math.sin(this.swing*.55)*y,.10)
  }
}