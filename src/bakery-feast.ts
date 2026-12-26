import * as T from 'three'
import { fastNormals } from './fast-normals'
import { Company, type Act, type CastId } from './cutscene-cast'
import { Beast, dogWay, Rig } from './creatures/rig'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { smallRow } from './creatures/coats'
import type { FieldContext } from './field'
import type { Kitchen, View } from './bakery-kitchen'
import { onTable } from './bakery-hands'
import { cup } from './bakery-room'
import { crossed, ease, every, mix, near, type Station } from './bakery-station'
import { cake } from './bakery-cake'
import { Make } from './bakery-make'
import { plate, plates, rest, type Top } from './bakery-top'
import type { Fry } from './bakery-fry'

// The long table in the grass below the hatch, in the low sun, and seven
// people at it. Nine seconds and no key: the lens comes round the table's end to
// Adda Langamma, a mitten holds a warm lumma to her mouth, she bites a piece out
// of it and claps, and then the lens draws back to all of them. It is the very one
// that was thrown and dressed: its shape, its freckles, and what lies on it.

/** They dance at the very end, together with the two who baked. */
export const dancers:readonly CastId[]=['arelia','una','gudni','gummi','siggi']
const seats:readonly CastId[]=['siggi','una','oskar','arelia','gummi','halla','mundi']
const middle:{readonly x:number,readonly z:number}={x:-1.4,z:-9.4}
const long=5.6,deep=.86
/** Where the three plates stand along it, from the middle: hers first. */
const along=[0,.88,-.88] as const
/** Seconds: the lens is there, the bite, the lumma is laid down, the lens leaves, all of it is over. */
const there=3.0,bite=3.7,down=4.35,leave=5.0,end=9.0
interface Guest {id:CastId,x:number,acts:Act[],path:ReturnType<Company['path']>,open:number,lean:number,chew:number}
type Spot3=[number,number,number]

export class Feast implements Station {
  readonly id='feast'
  done=false
  readonly ask=undefined
  readonly root=new T.Group()
  readonly company:Company
  readonly herd?:Herd
  /** Bites that have been taken. */
  bites=0
  /** The celebration has the valley: they get up and dance. */
  over=false
  private readonly guests:Guest[]=[]
  private readonly dogs:Beast[]=[]
  private readonly mouth=new T.Vector3()
  private readonly eye:Spot3=[0,0,0]
  private readonly aim:Spot3=[0,0,0]
  private readonly view:{eye:Spot3,aim:Spot3,fov:number}={eye:this.eye,aim:this.aim,fov:46}
  private t=0
  private clock=0
  private top=0
  constructor(k:Kitchen,private readonly ctx:FieldContext,private readonly fry:Fry,private readonly plates_:Top) {
    const {root}=this,paint=k.light.paint({inside:0,key:'-out'}),{lawn}=k
    root.name='Feast'
    let high=-1e9
    for(let i=-3;i<=3;i++)for(const z of [-.9,0,.9])high=Math.max(high,lawn.at(middle.x+i*.95,middle.z+z))
    const top=this.top=high+.76
    const m=new Make(),leg=(x:number,z:number)=>{const y=lawn.at(x,z)-.06;m.board([x,(y+top-.05)/2,z],[.07,top-.05-y,.07],0x8a5a34)}
    m.board([middle.x,top-.035,middle.z],[long,.04,deep-.06],0xa8713d)
    for(const x of [-long/2+.3,0,long/2-.3])for(const z of [-.32,.32])leg(middle.x+x,middle.z+z)
    // The bench they sit on, and one for the players.
    for(const z of [.98]){m.board([middle.x,top-.30,middle.z+z],[long,.045,.30],0x9a6a3c);for(const x of [-2.4,-.8,.8,2.4]){const y=lawn.at(middle.x+x,middle.z+z)-.05;m.board([middle.x+x,(y+top-.33)/2,middle.z+z],[.06,top-.33-y,.26],0x7e5230)}}
    // The cloth, with hems that hang and a red border.
    const cloth=new T.PlaneGeometry(1,1,120,34),p=cloth.getAttribute('position'),place=new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++) {
      const u=p.getX(i)*(long+.50),v=p.getY(i)*(deep+.52),ox=Math.max(0,Math.abs(u)-long/2-.01),oz=Math.max(0,Math.abs(v)-deep/2-.01),fold=.022*Math.sin(u*13)*Math.min(1,oz*8)+.02*Math.sin(v*15)*Math.min(1,ox*8)
      p.setXYZ(i,middle.x+Math.sign(u)*Math.min(Math.abs(u),long/2+.012+.10*ox+Math.abs(fold)*(ox?1:0)),top+.004+.0015*Math.sin(u*31)*Math.sin(v*27)-ox-oz,middle.z-Math.sign(v)*Math.min(Math.abs(v),deep/2+.012+.12*oz+fold*(oz?1:0)))
      place.set([u,v,0],3*i)
    }
    cloth.setAttribute('place',new T.BufferAttribute(place,3));fastNormals(cloth)
    m.add(cloth,[0,0,0],{tone:0xf3eee2,stuff:'cloth'},(_x,y,z)=>{const d=Math.max(0,top-y),e=deep/2-Math.abs(z-middle.z);return d>.17&&d<.205||d>.215&&d<.225||d<.01&&e<.07&&e>.045?0xb3241f:undefined})
    // The three plates they bring.
    for(let i=0;i<plates;i++)plate(m,[middle.x+along[i],top+.004,middle.z-.12])
    // Plates, cups, milk, butter, lupins in a jar, rye bread from the spring, two lanterns.
    this.guests.push(...seats.map((id,i)=>({id,x:middle.x+(3-i)*.76,acts:[],path:undefined as never,open:0,lean:0,chew:0})))
    let dice=.31;const lot=()=>(dice=(dice*9301+.49297)%1)
    for(const g of this.guests) {
      m.turned([g.x,top+.004,middle.z+.20],[[0,.006],[.075,.006],[.088,.012],[.122,.020],[.124,.023],[.088,.017],[0,.012]],{tone:0xf0eee6,stuff:'enamel'},36,(_x,y)=>y>.0205?0x23467c:undefined)
      cup(m,[0xd9574a,0xe8c04a,0x4a8a9a,0xeeeae0][Math.floor(lot()*4)],[g.x-.20+.03*lot(),top+.004,middle.z+.14+.05*lot()])
    }
    for(const [x,z] of [[-2.05,-.06],[.58,-.08],[1.95,-.04]] as const){const at:[number,number,number]=[middle.x+x,top+.004,middle.z+z]
      m.turned(at,[[0,0],[.060,0],[.072,.02],[.074,.10],[.052,.17],[.050,.20],[.060,.225],[.054,.225],[.044,.20],[.046,.165],[.066,.10],[.062,.02],[0,.012]],{tone:0xf0eee6,stuff:'enamel'},34,(_x,y)=>y>.215?0x23467c:undefined)
      m.pipe([[at[0]+.050,at[1]+.19,at[2]],[at[0]+.105,at[1]+.17,at[2]],[at[0]+.108,at[1]+.08,at[2]],[at[0]+.072,at[1]+.055,at[2]]],.007,{tone:0x23467c,stuff:'enamel'},false,14,8)
      m.turned([at[0],at[1]+.165,at[2]],[[0,0],[.045,0]].reverse() as [number,number][],{tone:0xfbf8ee,rough:.12,stuff:'plain'},24)}
    for(const x of [-1.25,1.15]){const a:[number,number,number]=[middle.x+x,top+.004,middle.z-.02]
      m.turned(a,[[0,0],[.040,0],[.050,.015],[.050,.09],[.034,.115],[.036,.13],[.030,.13],[.028,.115],[.042,.09],[.042,.015],[0,.01]],{tone:0x9ec4c0,stuff:'enamel',rough:.08},28)
      for(let i=0;i<9;i++){const t=i*2.4,r=.05+.05*lot(),h=.26+.12*lot(),tip:[number,number,number]=[a[0]+Math.cos(t)*r,a[1]+h,a[2]+Math.sin(t)*r];m.bar([a[0]+Math.cos(t)*.012,a[1]+.05,a[2]+Math.sin(t)*.012],tip,.0028,{tone:0x4d7a34,stuff:'plain',rough:.8})
        if(i%3===2)for(let j=0;j<9;j++){const q=j/9*6.283;m.add(new T.SphereGeometry(.0095,8,6).scale(1,.45,1.9).rotateY(-q+Math.PI/2),[tip[0]+Math.cos(q)*.021,tip[1],tip[2]+Math.sin(q)*.021],{tone:0xf7f4ea,stuff:'plain',rough:.7})}
        else for(let j=0;j<16;j++){const q=j*2.4,s=j/16;m.add(new T.SphereGeometry(.0085*(1-.5*s),7,5),[tip[0]+Math.cos(q)*.014*(1-.6*s),tip[1]-.055+.10*s,tip[2]+Math.sin(q)*.014*(1-.6*s)],{tone:s>.7?0xc9b6e6:0x6a4fb0,stuff:'plain',rough:.7})}
        if(i%3===2)m.add(new T.SphereGeometry(.013,10,8).scale(1,.6,1),tip,{tone:0xf2b92a,stuff:'plain',rough:.8})}}
    const bowl:[number,number,number]=[middle.x-.45,top+.004,middle.z-.06]
    m.turned(bowl,[[0,.0],[.055,.0],[.085,.014],[.088,.018],[0,.010]],{tone:0xf0eee6,stuff:'enamel'},30);m.box([bowl[0],bowl[1]+.040,bowl[2]],[.105,.050,.066],{tone:0xf6d870,rough:.32,stuff:'plain'},.010)
    const bk:[number,number,number]=[middle.x+2.42,top+.004,middle.z+.02]
    for(let i=0;i<4;i++)m.add(new T.TorusGeometry(.135+.008*i,.015,7,34).rotateX(Math.PI/2),[bk[0],bk[1]+.018+.024*i,bk[2]],{tone:[0xb98a4e,0xa8783e][i%2],stuff:'wood',grain:0})
    for(const [x,z,a] of [[-.05,.02,.3],[.06,-.03,1.4]] as const)m.turned([bk[0]+x,bk[1]+.05,bk[2]+z],[[0,0],[.060,0],[.066,.02],[.066,.10],[.052,.125],[0,.13]],{tone:0x3a1c10,rough:.6,stuff:'plain',turn:[.2,a,.15]},24)
    for(const x of [-2.62,2.68]){const l:[number,number,number]=[middle.x+x,top+.004,middle.z-.12];m.turned(l,[[0,0],[.055,0],[.058,.014],[.036,.026],[.036,.12],[.052,.13],[.036,.165],[0,.18]],{tone:0x2b2c30,stuff:'iron'},22);m.turned([l[0],l[1]+.028,l[2]],[[0,0],[.042,.012],[.045,.045],[.034,.088],[0,.09]],{tone:0xffc97a,stuff:'glow',rough:3},18)}
    // Lamps on a line from the eaves to two poles.
    const poles=[[middle.x-3.3,middle.z-.05],[middle.x+3.3,middle.z-.05]] as const,line=(a:readonly [number,number,number],b:readonly [number,number,number],sag:number,many:number)=>{
      const q=(u:number):[number,number,number]=>[mix(a[0],b[0],u),mix(a[1],b[1],u)-sag*4*u*(1-u),mix(a[2],b[2],u)]
      m.pipe(Array.from({length:15},(_,i)=>q(i/14)),.006,{tone:0x201d1b,stuff:'iron'},false,30,6)
      for(let i=0;i<many;i++){const [x,y,z]=q((i+.5)/many);m.turned([x,y-.095,z],[[0,0],[.022,.006],[.032,.030],[.026,.056],[.012,.075],[.013,.095],[0,.096]],{tone:[0xffc97a,0xffb45a,0xffd79a][i%3],stuff:'glow',rough:3.4},16)}}
    const heads=poles.map(([x,z])=>{const y=lawn.at(x,z);m.bar([x,y-.3,z],[x,y+2.75,z],.034,{tone:0x8a6038,stuff:'wood',grain:1},.028);return [x,y+2.70,z] as const})
    line(heads[0],heads[1],.42,13);line(heads[0],[-3.2,2.94,-3.02],.30,8);line(heads[1],[3.2,2.94,-3.02],.30,8)
    root.add(m.mesh(paint,'Feast · table'))
    k.house.add(root)
    // Everybody in the valley who could smell it.
    this.company=new Company(seats,ctx.ground);ctx.root.add(this.company.root)
    const yaw=Math.PI+k.house.rotation.y
    for(const g of this.guests){const w=k.world(g.x,0,middle.z+.88);g.path=this.company.path(g.id,{x:w.x,z:w.z,yaw})}
    const pack=packOf('dog')
    if(pack) {
      this.herd=new Herd(pack,new Rig(pack,dogWay),2,'feast dogs',pack.measure.tall)
      for(const [i,[x,z]] of ([[middle.x+1.05,middle.z-1.02],[middle.x-1.25,middle.z-1.08]] as const).entries()) {
        const w=k.world(x,0,z),d=new Beast(w.x,w.z,k.house.rotation.y+(i?.35:-.35),.86,.2+.5*i);d.coat=smallRow(i?'dogBlack':'dog');d.sit=1;this.dogs.push(d);this.herd.beasts.push(d)
      }
      ctx.root.add(this.herd.root)
    }
    root.visible=false;this.show(false)
  }
  private show(on:boolean) { this.company.root.visible=on;if(this.herd)this.herd.root.visible=on }
  private get lady() { return this.guests[3] }
  /** The one she gets: on top of the first plate. */
  private get hers() { return this.plates_.pair(0)[1] }
  begin(k:Kitchen) {
    this.root.visible=true;this.show(true);this.done=false;this.t=0;this.bites=0
    k.gummi.root.visible=false;k.shade=14;k.hearth=false
    k.air.over([middle.x,this.top-.7,middle.z],9)
    // Their arms lie on the cloth, and come over the edge that is towards the lens.
    const edge=middle.z-deep/2-.12,cloth=(_x:number,z:number)=>this.top+.006-2.2*Math.max(0,edge-z)
    for(const h of k.hands){h.floor=cloth;h.indoors(0);h.jump(middle.x,this.top-.4,middle.z-2.2)}
    this.fry.batch.indoors(0)
    for(let i=0;i<plates;i++)this.plates_.stand(i,middle.x+along[i],this.top+.004+rest,middle.z-.12)
    this.round(0);k.cut(this.view as View)
  }
  end(k:Kitchen) {
    this.root.visible=false;this.show(false);this.fry.batch.indoors(1);for(const c of this.fry.batch.list)c.reset()
    k.gummi.root.visible=true;k.hearth=true;k.air.over();for(const h of k.hands){h.floor=onTable;h.indoors(1)}
  }
  private chomp(k:Kitchen) {
    const p=this.mouth
    this.hers.bite();this.lady.chew=2.2;this.bites++
    k.sound()?.chomp?.(.35);k.crumbs.throw('crumb',14,p.x,p.y-.03,p.z-.06,.6,{up:.2,vz:-.5,spread:.03})
    this.lady.acts.push({do:'clap',t:this.clock+.75,dur:1.6})
  }
  // The way of the lens: round the end of the table, to her, a little nearer for the bite, and back to all of them.
  private round(dt:number) {
    const {t,top}=this,path=[[middle.x+3.3,top+1.45,middle.z-3.0],[middle.x+1.9,top+1.05,middle.z-2.9],[middle.x+.34,top+.70,middle.z-2.15]] as const,look=[[middle.x+.4,top+.20,middle.z+.2],[middle.x-.1,top+.36,middle.z+.4],[middle.x+.05,top+.40,middle.z+.55]] as const
    if(t<there) {
      const u=t/there,s=ease(u)*.55+u*.45,f=Math.min(1.9999,s*2),i=Math.floor(f),v=f-i
      for(const [list,out] of [[path,this.eye],[look,this.aim]] as const) {
        const a=list[Math.max(0,i-1)],b=list[i],c=list[i+1],d=list[Math.min(2,i+2)]
        for(let j=0;j<3;j++)out[j]=.5*(2*b[j]+(c[j]-a[j])*v+(2*a[j]-5*b[j]+4*c[j]-d[j])*v*v+(3*b[j]-a[j]-3*c[j]+d[j])*v*v*v)
      }
      this.view.fov=mix(52,44,ease(u))
      return
    }
    const back=ease((t-leave)/2.5),near_=ease((t-there)/.6)*(1-back)
    const to:(a:number,b:number,c:number,out:Spot3,j:number)=>void=(a,b,c,out,j)=>{out[j]=mix(a+(b-a)*near_,c,back)}
    to(middle.x+.34,middle.x+.30,middle.x-.75,this.eye,0);to(top+.70,top+.66,top+1.18,this.eye,1);to(middle.z-2.15,middle.z-1.72,middle.z-5.0,this.eye,2)
    to(middle.x+.05,middle.x+.08,middle.x-.75,this.aim,0);to(top+.40,top+.44,top+.50,this.aim,1);to(middle.z+.55,middle.z+.55,middle.z+.5,this.aim,2)
    this.view.fov=near(this.view.fov,back>0?mix(42,54,back):42,6,dt)
  }
  update(dt:number,k:Kitchen) {
    this.t+=dt;this.clock+=dt
    const {t,top,clock,mouth}=this,{blue,red}=k,r=this.hers.root,at=(s:number)=>crossed(t-dt,t,s)
    for(const h of k.hands)h.pull=1.6
    // All of them steam in the low sun.
    if(every(clock,dt,2.6)){const l=this.plates_.pair(Math.floor(clock*2.6)%plates)[1].root.position;k.air.puff('steam',l.x+((clock*7.7)%1-.5)*.12,l.y+.05,l.z-.02,.026,.11,{vy:.20,vx:.10,rise:.09,grow:.10,life:1.5})}
    if(at(1.0))for(const g of this.guests)g.acts.push({do:'wave',t:clock+.06*Math.abs(g.x-middle.x),dur:1.7})
    if(at(5.6))for(const g of this.guests)g.acts.push({do:'clap',t:clock+.05*Math.abs(g.x-middle.x),dur:3})
    this.round(dt)
    // From the plate to her mouth, its upper side towards the lens; one bite; and down on her own plate.
    const up=ease((t-2.45)/.50),to=ease((t-there+.05)/.55),lay=ease((t-down)/.65),lean=1.02*to*(1-lay)+.30*up*(1-to)
    // Its far edge is at her mouth, two teeth deep.
    const deep=cake.r-.026,z0=middle.z-.12,mx=mouth.x,my=mouth.y-Math.sin(lean)*deep-.004,mz=mouth.z-Math.cos(lean)*deep
    const x=mix(mix(middle.x,mx,to),middle.x,lay),y=mix(mix(top+.004+rest+3*cake.half+.17*up,my,to),top+.022+cake.half,lay)+.05*Math.sin(lay*Math.PI),z=mix(mix(z0-.10*up,mz,to),middle.z+.20,lay)
    if(t<down+1.2&&t>2.3){r.position.set(near(r.position.x,x,20,dt),near(r.position.y,y,20,dt),near(r.position.z,z,20,dt));r.rotation.set(-lean,near(r.rotation.y,0,9,dt),0)}
    if(at(bite))this.chomp(k)
    if(t<down+.75) {
      // One mitten has it by its edge until it lies, away from her face and from what lies on it. The other one waits on the cloth.
      const come=ease((t-1.5)/.9),[ex,ey,ez]=this.eye
      blue.to(mix(ex+.34,r.position.x+cake.r+.085,come),mix(ey-.62,r.position.y-.055*Math.cos(lean)*(1-lay)+.045*lay+.10*(1-up),come),mix(ez+.42,r.position.z-.030,come),mix(.35,.95,up)).aim(.15,Math.PI-1.25,-.7).hold(r)
      red.to(mix(ex-.34,middle.x-.34,come),mix(ey-.62,top+.075,come),mix(ez+.42,middle.z-.20,come),.35).aim(.05,Math.PI+.35,-.2)
    // And out over the edge of the table, the way they came in.
    } else for(const h of k.hands)h.to(this.eye[0]+(h===blue?.34:-.34),this.eye[1]-.62,this.eye[2]+.42,.3)
    for(const h of k.hands)h.root.visible=t>1.5&&t<down+1.6&&!this.over
    if(t>=end)this.done=true
    this.people(dt,k)
    k.cut(this.view as View)
  }
  // ---------- who is there ----------
  /** Two of them fly over the farm: whoever is left at the table gets up and looks after them. */
  private watch(g:Guest,k:Kitchen) {
    const party=this.ctx.kit?.party, w=k.world(g.x,0,middle.z+.66)
    if(!party)return
    party.watch(seen)
    if(!this.standing.has(g.id)) {this.standing.set(g.id,this.company.path(g.id,{x:w.x,z:w.z,yaw:Math.PI+k.house.rotation.y}));g.acts=[]}
    const {phase}=party.play
    if(phase!==this.saw) {this.saw=phase;for(const [i,o] of this.guests.entries())o.acts=phase==='great'||phase==='fall'?[{do:'wave',t:this.clock+.3+i*.11,dur:2.2}]:phase==='up'?[{do:'laugh',t:this.clock+1.2+i*.07,dur:1.8},{do:'clap',t:this.clock+3.1+i*.05,dur:1.8}]:[]}
    this.company.play(g.id,this.clock,[{do:'look',t:-1,toward:[seen.x,seen.y-this.ctx.ground(w.x,w.z),seen.z],amount:.9},{do:'smile',t:-1},...g.acts],{blocking:this.standing.get(g.id)!})
  }
  private readonly standing=new Map<CastId,ReturnType<Company['path']>>()
  private saw=''
  private people(dt:number,k:Kitchen) {
    const l=this.hers.root.position,see=k.world(l.x,l.y+.03,l.z,seen),{t}=this
    for(const g of this.guests) {
      const her=g===this.lady,on=her&&t>there+.1&&t<bite
      g.open=near(g.open,on?1:0,on?14:20,dt);g.lean=near(g.lean,her&&t>there+.1&&t<bite+.3?1:0,9,dt);g.chew=Math.max(0,g.chew-dt)
      if(g.acts.length>5)g.acts=g.acts.filter(a=>a.t+(a.dur??1e9)+.6>this.clock)
      const figure=this.company.figure(g.id)
      // Whoever comes out to dance is not at the table as well.
      if(this.over&&dancers.includes(g.id)){this.company.exit(g.id);continue}
      if(this.over){this.watch(g,k);continue}
      // What they look at is asked for from the ground they sit on.
      this.company.play(g.id,this.clock,[{do:'look',t:-1,toward:[see.x,see.y-k.lawn.at(g.x,middle.z+.88)-k.house.position.y,see.z],amount:her?.6:.95},...g.acts],{blocking:g.path,seat:{height:this.top-.28-k.lawn.at(g.x,middle.z+.88),reach:.40,drop:.44},tweak:pose=>{
        pose.lean+=.22*g.lean
        if(g.open>.25){pose.mouth='open';pose.voice=Math.max(pose.voice,g.open);pose.brow.rise+=.5*g.open}
        else if(g.chew>.05){pose.mouth='open';pose.voice=.30+.30*Math.sin(g.chew*13);pose.brow.rise+=.3}
      }})
      // Where her mouth is, for the lumma to find.
      if(her&&t<bite+.1){const head=figure.joint('head');head.updateWorldMatrix(true,false);this.mouth.set(0,.045,.105).applyMatrix4(head.matrixWorld);k.local(this.mouth)}
    }
    for(const d of this.dogs){d.lookX=see.x;d.lookY=see.y;d.lookZ=see.z;d.look=1;d.perk=1;d.wag=.5}
    const eye=k.eyeAt;lensAt[0]=k.world(eye.x,eye.y,eye.z,lens_);this.herd?.update(dt,lensAt,this.ctx.ground)
  }
}
const seen=new T.Vector3(),lens_=new T.Vector3(),lensAt:T.Vector3[]=[lens_]
