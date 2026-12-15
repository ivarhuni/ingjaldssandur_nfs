import { tr } from './i18n'
import { box, ink, line, oval, poly, ring, star, type GameInput, type Pen, type StoryGame } from './story-game-kit'
import { sheep } from './story-games-flock'

const red='#ea3232', cherry='#9b2535', gold='#ffcc45', butter='#ffeb91', ivory='#fffbed'
const steel='#95b6c4', sea='#137d91', deep='#164f65', shade='#173c453c'
const tau=2*Math.PI, sides=[-1,1]
const unit=(n:number)=>Math.max(0,Math.min(1,n))
const ease=(n:number)=>n*n*(3-2*n)
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const arc=(t:number)=>Math.sin(t*Math.PI)

function band(c:Pen,y:number,h:number,...colors:string[]) {
  const g=c.createLinearGradient(0,y,0,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function wheel(c:Pen,x:number,y:number,r:number,angle:number,fill:string) {
  c.save();c.translate(x,y);c.rotate(angle);c.scale(r/40,r/40)
  oval(c,0,0,39,39,'#344757',ink,5)
  for(let i=0;i<16;i++){
    c.rotate(tau/16)
    line(c,[-4,-39,1,-35,5,-39],ink,5)
    line(c,[-3,-40,1,-38],'#69818a',2)
  }
  oval(c,0,0,26,26,ivory,ink,4)
  oval(c,0,0,20,20,steel,'',0)
  for(let i=0;i<6;i++){
    c.rotate(tau/6)
    oval(c,0,15,2.7,2.7,ink,'',0)
  }
  oval(c,0,0,9,9,fill,ink,3)
  c.restore()
}

// Jói and Aron inside the steel frame, with a high wave and a straight fringe.
function pair(c:Pen) {
  for(const small of [false,true]){
    c.save();c.translate(small?-27:0,-91)
    if(small)c.scale(.88,.88)
    oval(c,0,21,15,14,small?gold:sea,ink,2)
    oval(c,0,0,13.5,14.5,small?'#ffd3b2':'#f8b487',ink,2)
    if(small) {
      poly(c,[-13,1,-14,-8,-11,-13,-6,-16,3,-17,10,-14,14,-9,13,-4,10,-6,6,-5,4,-6,1,-5,-4,-4,-8,-5,-9,-1],'#f4c56f',ink,1.8)
      poly(c,[-12,-6,-10,-12,-5,-15,3,-15,9,-13,12,-8,8,-7,5,-11,6,-7,1,-7,-2,-12,-1,-6,-5,-6,-9,-11,-9,-6],'#ffe8a4','')
      for(const x of [-3,8]){
        oval(c,x,0,2.3,2.8,'#4f9bd3',ink,1)
        oval(c,x,.4,1.1,1.4,ink,'')
        oval(c,x-.65,-1,.68,.68,ivory,'')
      }
      poly(c,[-2,5,3,5.5,8,5,6,8.6,3,9.7,0,8.6],'#942d39','#6f2633',.9)
      for(const x of [-.55,3.33])box(c,x,5.55,3.22,1.85,.45,'#fffaf1','')
      oval(c,3,8.7,1.7,.5,'#fe8082','')
    } else {
      // Afi's high brown wave, cropped sides and smile lines at cab scale.
      poly(c,[-13,0,-14,-7,-11,-11,-8,-13,-4,-15,4,-15,10,-17,14,-14,12,-10,13,-3,10,-6,9,-9,3,-9,-4,-10,-9,-7,-10,-1],'#593923',ink,1.8)
      poly(c,[-13,-6,-9,-10,-5,-11,-9,-6,-10,0,-13,-1],'#8b6547','')
      line(c,[-6,-12,0,-13,6,-13,10,-15],'#b5895e',1.7)
      line(c,[-3,-7,2,-6.5,6,-7],'#cb8059',.8)
      for(const x of [-3,8])line(c,[x-2.6,-4,x,-5,x+2,-4],'#674026',1.8)
      line(c,[-9,1,-7,1.5,-6,1],'#b16a49',1)
      line(c,[-2,5,-3,7],'#b16a49',1)
      for(const x of [-3,8])oval(c,x,0,1.9,2.7,ink,'')
      line(c,[0,6,3,8,7,6],'#802f31',1.7)
    }
    oval(c,-7,4,3,1.8,'#f68273','')
    c.restore()
  }
}
function cab(c:Pen) {
  poly(c,[-53,-63,-50,-117,20,-117,28,-62],'#89dbe1',ink,6)
  poly(c,[-48,-113,-25,-113,-44,-81,-48,-81],'#c3f4ea','')
  pair(c)
  line(c,[-50,-109,-53,-63,28,-63,20,-113],ink,6)
  line(c,[-50,-107,-52,-69,25,-69,19,-107],steel,2)
  box(c,-60,-126,90,15,6,red,ink,5)
  line(c,[-53,-122,20,-122],'#ff9273',3)
  box(c,-44,-136,13,10,4,gold,ink,3)
  for(const x of [-51,20])oval(c,x,-116,4,3.5,ivory,ink,2)
}
function tractor(c:Pen,x:number,y:number,s:number,dir:number,distance:number) {
  c.save();c.translate(x,y);c.scale(s*dir,s)
  oval(c,1,0,99,11,shade,'')
  box(c,-89,-42,168,19,6,deep)
  box(c,-54,-75,85,47,9,red)
  cab(c)
  line(c,[51,-64,51,-111,58,-116],ink,9)
  line(c,[49,-81,49,-102],steel,2)
  box(c,15,-72,78,42,7,band(c,-72,42,'#ff6552',red,cherry))
  line(c,[18,-62,89,-62],ivory,6)
  box(c,70,-60,22,27,4,deep,ink,3)
  for(let i=0;i<4;i++)line(c,[74+4*i,-55,74+4*i,-43],steel,2)
  oval(c,92,-58,6,8,butter,ink,3)
  box(c,8,-32,25,6,2,steel,ink,3)
  line(c,[-77,-52,-61,-72,-20,-72,3,-53],ink,11)
  line(c,[-77,-52,-61,-72,-20,-72,3,-53],red,6)
  wheel(c,-39,-38,39,distance/39,red)
  wheel(c,63,-26,26,distance/26,red)
  c.restore()
}
function headOn(c:Pen,x:number,y:number,s:number) {
  c.save();c.translate(x+13*s,y);c.scale(s,s)
  for(const side of sides){
    const x=-13+side*62
    box(c,x-22,-76,44,99,13,'#334351',ink,5)
    for(let i=0;i<6;i++)line(c,[x-17,-63+i*14,x,-57+i*14,x+17,-63+i*14],ink,6)
    box(c,x-25,-81,50,20,6,red)
    box(c,x-17,-78,19,10,4,butter,ink,2)
  }
  box(c,-61,-74,94,80,9,cherry)
  cab(c)
  for(let i=0;i<3;i++)line(c,[-40,-49+i*10,14,-49+i*10],ink,4)
  c.restore()
}

// Keep Kolla on the other side of the fence. She follows the roll with
// her eyes and jumps for each finished wheel and each turn of the film.
function kolla(c:Pen,x:number,y:number,s:number,t:number,jump:number,look:number,done:boolean) {
  c.save();c.translate(x,y);c.scale(s,s)
  oval(c,0,51,69,11,shade,'')
  c.save();c.translate(0,-24*arc(jump));sheep(c,0,t,jump,look,done);c.restore()
  for(const side of sides){
    const px=side*86
    box(c,px-8,3,16,64,4,'#995635','#562f26',3)
    line(c,[px-4,8,px-4,59],'#e99454',3)
  }
  for(const py of [16,41]){
    box(c,-104,py,208,13,3,'#e59252','#562f26',3)
    line(c,[-100,py+3,100,py+3],butter,2)
    for(const px of [-86,86])oval(c,px,py+7,2.5,2.5,ink,'')
  }
  c.restore()
}

function tuft(c:Pen,x:number,y:number,s:number,a=0) {
  c.save();c.translate(x,y);c.rotate(a);c.scale(s,s)
  oval(c,0,11,42,9,shade,'')
  poly(c,[-44,11,-28,-4,-34,-6,-17,-9,-9,-18,-9,-13,3,-22,18,-16,15,-21,36,-9,27,-6,46,9,28,7,33,12,7,10,-6,14,-23,10],gold,'#8f501f',3)
  line(c,[-32,6,-15,-5,5,-12,19,-7,29,3],butter,4)
  line(c,[-8,5,8,-4,22,3],'#d18a22',3)
  line(c,[-19,6,-8,1,-2,0],ivory,2)
  line(c,[6,-15,15,-23,25,-23],gold,3)
  c.restore()
}
function glitter(c:Pen,x:number,y:number,t:number) {
  if(t<=0||t>=1)return
  for(let i=0;i<8;i++) {
    const a=i*tau/8,d=40+t*60
    star(c,x+d*Math.cos(a),y+d*Math.sin(a)-28*t,arc(t)*(i%2?8:14),i%2?ivory:gold,'#ab5c18',1.8)
  }
}

// Mow left to right, turn on the headland and come back. A quick press
// propels the mower a short distance. Tap the daisies to flush extra butterflies.
const bladeX=(row:number,p:number)=>row===1?795-p*630:165+p*630
const ground=(row:number,x:number)=>253+row*91+8*Math.sin(x*.014+row*2)
const flowerAt=[.16,.46,.76], flowerWindow=.12
function flower(c:Pen,x:number,y:number,petal:string) {
  line(c,[x,y+32,x,y],'#316d39',4)
  for(let i=0;i<6;i++)oval(c,x+7*Math.cos(i*tau/6),y+7*Math.sin(i*tau/6),5,5,petal,'')
  oval(c,x,y,6,6,gold,'#ad622b',2)
}
function butterfly(c:Pen,x:number,y:number,phase:number,color:string) {
  c.save();c.translate(x,y);c.rotate(.28*Math.sin(phase*.4))
  c.scale(.72+.28*Math.sin(phase),1)
  for(const side of sides) {
    oval(c,side*9,-7,9,10,color,ink,2)
    oval(c,side*8,5,6,6,color,ink,2)
    oval(c,side*11,-9,3,3,ivory,'')
  }
  line(c,[-3,-12,0,-8,3,-12],ink,2)
  oval(c,0,0,3,9,ink,'')
  c.restore()
}
// The same butterfly points the way across a strip and into the rake.
// A good sweep leaves one perched beside the row, even after the cheer.
const wings=['#ff8846','#54dbfa','#ee73a1']
function guide(c:Pen,x:number,y:number,dir:number,phase:number) {
  c.save();c.translate(x,y);c.scale(dir,1)
  oval(c,0,-2,29,29,'#10283ce8',ivory,2)
  const dx=46+4*Math.sin(phase*.3)
  line(c,[dx-8,-13,dx+6,0,dx-8,13],ink,12)
  line(c,[dx-8,-13,dx+6,0,dx-8,13],gold,6)
  c.scale(1.38,1.38)
  butterfly(c,0,0,phase,'#fff7a1')
  c.restore()
}
function perch(c:Pen,row:number,y:number,phase:number) {
  c.save();c.translate(row===1?892:68,y);c.scale(1.35,1.35)
  star(c,-20,-14,8,gold,ink,2)
  star(c,18,-19,6,ivory,ink,2)
  butterfly(c,0,0,phase,wings[row])
  c.restore()
}
function strip(c:Pen,row:number,p:number,wind:number,picked?:Set<number>) {
  const p0=bladeX(row,0),p1=bladeX(row,1)
  const turf=band(c,ground(row,480)-58,73,'#c6e651','#74af30','#368442')
  const bed:number[]=[]
  for(let x=159;x<=801;x+=12)bed.push(x,ground(row,x)+4)
  for(let x=801;x>=159;x-=12)bed.push(x,ground(row,x)-14)
  poly(c,bed,'#bbbe4c','#61873a',3)
  for(let i=0;i<132;i++) {
    const f=i/132,x=mix(p0,p1,f),y=ground(row,x)
    if(f<p) {
      line(c,[x-4,y-8-i%7,x+8,y-3-i%7],i%3?butter:'#cf8f26',3)
    } else {
      const h=27+12*Math.sin(i*2.3)+i%13+9*Math.cos(i*.31),d=5*Math.sin(wind+i*.18)
      poly(c,[x-7,y,x-10+d,y-h,x,y-h*.45,x+6+d,y-h-8,x+7,y],turf,'')
      line(c,[x,y-5,x+4+d,y-h*.7],i%4?'#427d35':'#c7e666',2)
    }
  }
  for(const [i,f] of flowerAt.entries())if(f>p&&!picked?.has(i)){
    const x=bladeX(row,f)
    for(const side of [-1,1,0])flower(c,x+side*21,ground(row,x)-55+Math.abs(side)*15,[ivory,'#ffb1ce','#ead8ff'][row])
  }
}
function mow():StoryGame {
  let row=0,p=0,drive=0,turn=0,boost=0
  let wing=0,finger:number|undefined
  const stick=stickGesture(),earned=new Set<number>()
  const caught=new Set<number>()
  return {
    get title(){return tr('Give the field a haircut','Klipptu túnið')},
    get hint(){return tr('Hold to mow. Tap the flowers!','Haltu inni til að slá. Ýttu á blómin!')},
    total:3,get score(){return row},
    update(dt,input){
      if(row>=3)return
      const dir=row===1?-1:1,steer=stick(input.steer).value*dir
      if(input.tap) {
        drive=.54
        const target=input.pointer
        const picked=target?flowerAt.findIndex(f=>f>p&&Math.hypot(
          target.x-bladeX(row,f),target.y-ground(row,bladeX(row,f))+53)<60):-1
        const hit=picked>=0?picked:flowerAt.findIndex((f,i)=>!caught.has(i)&&Math.abs(f-p)<flowerWindow)
        if(hit>=0){boost=.41;caught.add(hit);this.note=2*hit+2}
      }
      if(turn>0){turn=Math.max(0,turn-dt);return}
      drive=Math.max(0,drive-dt)
      boost=Math.max(0,boost-dt)
      // A fresh touch moves the guide directly without crediting flowers
      // skipped on the way. A continuous sweep can catch several in order.
      const point=input.held?input.pointer:undefined
      const touch=point&&Math.abs(point.y-ground(row,point.x)+53)<58?point.x:undefined
      const from=wing
      // A stationary finger must not block a helper steering the butterfly.
      const moved=touch!==undefined&&touch!==finger
      wing=Math.max(p,unit(moved?(touch-bladeX(row,0))*dir/630:wing+steer*dt))
      if(moved?finger!==undefined&&!input.tap:steer>0){
        for(const [i,f] of flowerAt.entries())if(f>from&&f<=wing&&!caught.has(i)){
          caught.add(i);boost=.41;this.note=2*i+2
        }
      }
      finger=touch
      if(caught.size>=2)earned.add(row)
      if(input.held||drive>0||steer>0){
        const before=p
        p+=dt*(.39+.09*Math.max(0,steer)+(boost>0 ? .23 : 0))
        for(const [i,f] of flowerAt.entries())if(before<f&&p>=f&&!caught.has(i))this.note=i+1
        wing=Math.max(wing,p)
        if(p>=1){row++;p=wing=0;finger=undefined;drive=boost=0;turn=.43;if(row<3)caught.clear()}
      }
    },
    draw(c,t,motion){
      const active=Math.min(2,row),cut=row===3?1:p
      for(let i=0;i<3;i++)strip(c,i,i<row?1:i===row?p:0,motion?t*2:0,i===row?caught:undefined)
      const dir=active===1?-1:1,theta=motion&&row<3?turn/.43:0
      const facing=dir*Math.cos(theta*Math.PI)
      const x=bladeX(active,cut),y=mix(ground(active,x),ground(active-1,x),ease(theta))
      // Keep the indicated blossoms in front of the tractor. Its wheels
      // follow the mower, tracing a half circle between alternating cuts.
      if(Math.abs(facing)<.66)headOn(c,x-facing*90,y-26,.64)
      else tractor(c,x-facing*90,y-arc(theta)*14,.7,facing,motion?cut*890:0)
      c.save();c.translate(x,y);c.scale(dir,1)
      line(c,[0,-16,-25,-24],ink,8)
      box(c,-29,-19,63,21,8,gold)
      box(c,-24,-24,52,11,4,red,ink,3)
      for(let i=-16;i<=16;i+=8)line(c,[i,-14,i-3,-7],'#b7681a',3)
      if(motion&&cut>0&&cut<1)for(let i=0;i<15;i++){
        const f=(i*.237+cut*12)%1
        line(c,[7-f*47,-12-arc(f)*(12+i%5*6),-f*47,-17-arc(f)*(12+i%5*6)],i%2?butter:'#d9ea68',3)
      }
      c.restore()
      const next=flowerAt.find((f,i)=>f>cut-flowerWindow&&!caught.has(i))
      if(next!==undefined){
        const fx=bladeX(active,next),fy=ground(active,fx)-51
        // Button players can catch a blossom a little late too.
        if(Math.abs(next-cut)<flowerWindow&&turn===0){
          const r=42+(motion?3*Math.sin(t*9):0)
          oval(c,fx,fy,r,r,'#ffdc583d',ink,12)
          oval(c,fx,fy,r,r,'',gold,8)
          star(c,fx+dir*r,fy-21,13,ivory,ink,3)
        }else ring(c,fx,fy,33,t,motion)
      }
      for(let i=0;i<3;i++){
        const f=flowerAt[i],age=unit(((caught.has(i)?Math.max(cut,wing):cut)-f)*4),fx=bladeX(active,f)
        if(age<=0&&!caught.has(i))continue
        if(motion&&caught.has(i)&&age<1)glitter(c,fx,y-65,1-boost/.41)
        for(let n=0;n<(caught.has(i)?3:1);n++) {
          const flap=motion?t*13+i*2+n:0
          butterfly(c,fx+dir*(age*47+n*23)+11*Math.sin(flap*.26),ground(active,fx)-53-age*107-n*22+6*Math.sin(flap*.38),flap,wings[(n+active)%3])
        }
      }
      if(row<3&&turn===0&&wing<.96){
        const gx=bladeX(row,wing)
        guide(c,gx,ground(row,gx)-54,dir,motion?t*11:0)
      }
      for(const i of earned)if(i<row)perch(c,i,225+i*91,motion?t*7:0)
    }
  }
}

function rotor(c:Pen,x:number,y:number,angle:number) {
  c.save();c.translate(x,y)
  oval(c,0,8,147,113,'#2352373d','')
  c.scale(1,.77)
  oval(c,0,0,136,136,'#efffd31f','#744025',9)
  oval(c,0,0,136,136,'#0000',gold,5)
  c.rotate(angle)
  for(let i=0;i<9;i++){
    c.rotate(tau/9)
    line(c,[0,-25,0,-107,9,-125],ink,10)
    line(c,[0,-25,0,-107,9,-125],steel,5)
    for(let j=0;j<3;j++){
      const d=-105-j*12
      line(c,[j*5,d,-13+j*4,d+3],ink,7)
      line(c,[j*5,d,-13+j*4,d+3],gold,3.5)
    }
  }
  oval(c,0,0,44,44,cherry)
  oval(c,0,-5,39,39,red)
  c.restore()
}
const loose=[{x:124,y:218},{x:840,y:318},{x:129,y:325},{x:832,y:211}]
function gather(remaining:number[],input:GameInput) {
  const {pointer}=input
  // The arrow starts at the ring. Following it pulls that exact tuft.
  if(!pointer)return remaining[0]
  const distance=(i:number)=>Math.hypot(loose[i].x-pointer.x,loose[i].y-pointer.y)
  return remaining.reduce((a,b)=>distance(a)<=distance(b)?a:b)
}
function rake():StoryGame {
  let row=0,step=0,p=0,turns=0,choice=-1,fast=false
  let gripX:number|undefined,sweep=0,taps=0
  const stick=stickGesture(),earned=new Set<number>()
  let remaining=[0,1,2,3]
  let queued:GameInput|undefined
  return {
    get title(){return tr('Build a hay road','Leggðu veg úr heyi')},
    get hint(){return tr('Pick a tuft or hold to rake','Veldu heyvisk eða haltu inni til að raka')},
    total:3,get score(){return row},
    update(dt,input){
      if(row===3)return
      const {pushed,value}=stick(input.steer)
      if(input.tap||(pushed&&choice<0&&!input.held))queued=input
      if(choice<0&&(queued||input.held)) {
        const pick=queued??input
        choice=gather(remaining,pick)
        const {x,y}=loose[choice],point=pick.pointer
        gripX=point&&Math.hypot(point.x-x,point.y-y)<80?point.x:undefined
        sweep=0
        if(pick.tap&&(!point||gripX!==undefined))taps++
        fast=!!queued
        queued=undefined
        this.note=1+step+(loose[choice].x>480?2:0)
      }
      if(choice<0)return
      // Follow the arrow or drag a tuft inwards. The tuft follows the sweep while
      // the normal rake stroke continues even if a little hand lets go.
      const dir=loose[choice].x<480?1:-1
      const point=input.held?input.pointer:undefined
      if(!point||input.tap&&p>0)gripX=undefined
      let pull=0
      if(point&&gripX!==undefined){
        pull=Math.max(0,(point.x-gripX)*dir)
        gripX+=dir*pull
      }
      const extra=p<.7?Math.max(0,dir*value*dt*1.4,Math.min(.32,pull/380)):0
      sweep+=extra
      if((sweep>=.14||taps>=2)&&!earned.has(row)){earned.add(row);this.note=6}
      const next=Math.min(1,p+dt/(queued ? .26 : fast ? .51 : .75)+extra)
      turns+=next-p
      p=next
      if(p<1)return
      remaining=remaining.filter(i=>i!==choice)
      choice=-1;p=0
      if(++step===4){
        step=taps=0;row++
        remaining=[row%2,1-row%2,2+row%2,3-row%2]
      }
    },
    draw(c,t,motion){
      // The tine wheels turn towards one another, combing four loose
      // wisps into each continuous swathe behind the tractor.
      for(let i=0;i<3;i++){
        const y=393+i*27
        const end=i<row?4:i===row?step:0
        line(c,[106,y+5,854,y+5],'#305a3654',20)
        for(let k=0;k<end*5;k++)tuft(c,123+k*37,y+Math.sin(k+i)*3,.68,.08*Math.cos(k))
      }
      for(const s of sides){
        const x=480+s*149,y=257
        rotor(c,x,y,motion?-s*turns*1.54:0)
      }
      headOn(c,480,175,1)
      for(const side of sides){
        const x=480+side*149
        line(c,[480,163,x,257,480,257],ink,21)
        line(c,[480,163,x,257,480,257],red,13)
        line(c,[480,161,x,255,480,255],'#ff8968',3)
        oval(c,x,257,20,16,ivory)
        oval(c,x,257,7,6,steel,ink,3)
      }
      box(c,454,236,52,43,8,cherry)
      poly(c,[480,240,499,268,461,268],gold,ink,3)
      for(const i of earned)perch(c,i,371+i*44,motion?t*7:0)
      if(row===3)return
      for(const i of remaining){
        const {x,y}=loose[i],selected=i===choice
        const f=selected?ease(unit(p/.7)):0
        const h=selected?ease(unit((p-.7)/.3)):0
        const px=mix(mix(x,480,f),204+step*184,h)
        const py=mix(mix(y,345,f)-arc(f)*(motion?141:0),393+row*27,h)
        const ready=choice<0&&i===remaining[0]
        if(ready)ring(c,x,y,61,t,motion)
        if(ready||(selected&&p<.7&&!earned.has(row))){
          const dir=x<480?1:-1
          guide(c,px+dir*78,py-32,dir,motion?t*11:0)
        }
        tuft(c,px,py,(1.21+arc(f)*.22)*(1-h*.25),motion?(x>480?-1:1)*f*tau:-.14)
        if(selected&&motion&&fast)glitter(c,px,py,p)
      }
    }
  }
}

// One cut face appears in the baler, on the field and again on the
// wrapping table. The spiral and stray stalks rotate with the roll.
function roll(c:Pen,x:number,y:number,r:number,spin:number) {
  if(r<1)return
  c.save();c.translate(x,y);c.scale(r/100,r/100)
  oval(c,0,0,100,100,band(c,-100,200,butter,gold,'#da8121'),'#80411c',6)
  c.rotate(spin)
  const thread:number[]=[]
  for(let i=0;i<145;i++){
    const a=i*tau/36,d=i*.63
    thread.push(d*Math.cos(a),d*Math.sin(a))
  }
  line(c,thread,'#c47722',8)
  c.translate(-1,-4)
  line(c,thread,butter,4)
  for(let i=0;i<32;i++){
    c.rotate(tau/32)
    line(c,[-7,96,3,97+i%4*2],i%3?'#b96c25':butter,3.5)
    const d=27+i*43%55
    line(c,[-6,d,4,d+2],i%3?'#f3b840':ivory,3)
  }
  c.restore()
}

const parking=[[78,371],[209,371],[143,266]]
function baler(c:Pen,open:number,spin:number) {
  oval(c,447,418,213,22,shade,'')
  line(c,[436,335,678,321],ink,24)
  line(c,[436,335,678,321],sea,14)
  poly(c,[308,335,308,152,367,93,473,93,540,160,540,309,464,356],red,ink,6)
  box(c,358,78,124,27,10,cherry)
  line(c,[367,84,472,84],'#ff9474',5)
  box(c,319,309,210,39,9,sea)
  for(const x of [358,481])wheel(c,x,374,44,spin,red)
  c.save();c.translate(418,102);c.rotate(open)
  poly(c,[0,-10,-74,-10,-129,46,-129,171,-108,200,-76,183,-76,86,0,30],red,ink,5)
  line(c,[-115,63,-115,152],ivory,11)
  for(let i=0;i<4;i++)line(c,[-122,69+i*23,-109,78+i*23],red,5)
  c.restore()
  oval(c,421,217,118,118,ivory,ink,6)
  oval(c,421,217,108,108,deep)
  for(let i=0;i<16;i++){
    const a=tau*i/16
    oval(c,421+97*Math.cos(a),217+97*Math.sin(a),9,9,steel,ink,3)
  }
  line(c,[527,283,567,369],ink,27)
  line(c,[527,283,567,369],steel,16)
  c.save();c.translate(568,368);c.rotate(spin)
  oval(c,0,0,35,35,gold)
  for(let i=0;i<9;i++) {
    c.rotate(tau/9)
    line(c,[0,-23,0,-43,10,-47],ink,8)
    line(c,[0,-23,0,-43,10,-47],steel,4)
  }
  oval(c,0,0,12,12,red)
  c.restore()
}
// Steering can still be down from the drive. Require a neutral sample
// before the first push and between pushes. A little stick drift is idle.
function stickGesture() {
  let ready=false,active=false
  return (steer:number)=>{
    if(Math.abs(steer)<=.25){ready=true;active=false}
    const pushed=ready&&Math.abs(steer)>=.55
    if(pushed){active=true;ready=false}
    return {pushed,value:active?steer:0}
  }
}

// Both wheels can wind the bale. Stay on the chosen wheel where the
// generous hit areas overlap. Crossing a hub or changing wheels re-grips.
type Grip={angle:number,pickup:boolean}
function grip(input:GameInput,previous?:Grip):Grip|undefined {
  if(!input.pointer||!input.held)return
  const {x,y}=input.pointer
  const big=Math.hypot(x-421,y-217),small=Math.hypot(x-568,y-368)
  const pickup=small<=82&&(previous?.pickup!==false||big>155)
  if(pickup?small<12:big<28||big>155)return
  return {pickup,angle:Math.atan2(y-(pickup?368:217),x-(pickup?568:421))}
}
function crank(c:Pen,angle:number,dir:number,engaged:boolean) {
  c.save();c.translate(421,217);c.rotate(angle);c.scale(1,dir)
  c.beginPath();c.arc(0,0,96,-1.77,-.26)
  c.strokeStyle=ink;c.lineWidth=20;c.stroke()
  c.strokeStyle=engaged?'#71f9de':ivory;c.lineWidth=12;c.stroke()
  poly(c,[74,-31,114,-31,96,4],engaged?'#71f9de':gold,ink,4)
  c.restore()
}
function bale():StoryGame {
  const stick=stickGesture()
  let made=0,feed=0,kick=0,beat=0,pump=0,punch=0
  let grabbed:Grip|undefined,direction=1,steering=false,coil=0
  return {
    get title(){return tr('Roll up the road','Rúllaðu upp veginum')},
    get hint(){return tr('Spin the big drum, tap or hold','Snúðu stóru tromlunni, ýttu eða haltu inni')},
    total:3,get score(){return made},
    update(dt,input){
      if(made===3)return
      beat=(beat+dt/1.14)%1
      punch=Math.max(0,punch-dt)
      const {pushed,value}=stick(input.steer)
      if(input.tap||(pushed&&!input.held)){
        // A press on the downbeat drives the flywheel further. A press
        // during kick-out primes the next pickup instead of being lost.
        pump=.73
        if(!input.motion||Math.abs(beat-.5)<.25||input.pointer&&Math.hypot(input.pointer.x-568,input.pointer.y-368)<88){
          punch=.5;this.note=5
        }else this.note=1
      }
      const next=kick>0?undefined:grip(input,grabbed)
      const delta=next&&grabbed&&next.pickup===grabbed.pickup&&!input.tap?next.angle-grabbed.angle:0
      grabbed=next
      // Shortest angular distance also works across the ±π seam. Limit
      // large jumps so one sweep can't consume a whole row at low FPS.
      const turns=Math.atan2(Math.sin(delta),Math.cos(delta))/tau
      steering=value!==0
      if(Math.abs(turns)>.001)direction=Math.sign(turns)
      else if(steering)direction=Math.sign(value)
      else if(!grabbed)direction=1
      if(kick>0){
        kick=unit(kick+dt/.84)
        if(kick===1){made++;feed=kick=coil=0}
      }else if(pump>0||input.held||steering){
        const before=feed
        const extra=Math.max(dt*Math.abs(value)*.42,Math.min(dt*.8,Math.abs(turns)*.52))
        feed=unit(feed+dt*(.435+(punch>0 ? .32 : 0))+extra)
        // The spiral follows the child's direction. The tractor and
        // pickup always move forward, even after reversing the gesture.
        coil+=direction*(feed-before)*tau*2
        pump=Math.max(0,pump-dt)
        if(feed===1)kick=.001
      }
    },
    draw(c,t,motion){
      const at=motion?(made+feed):0,spin=at*tau*2
      const thump=motion?arc(beat):1
      kolla(c,72,230,.63,motion?t:0,motion?kick:0,1,made===3)
      tractor(c,795,408,1.48,1,at*440)
      baler(c,motion?arc(kick)*1.14:0,spin)
      for(let i=0;i<made;i++) {
        const [x,y]=parking[i]
        oval(c,x,y+57,68,10,shade,'')
        roll(c,x,y,60,i*.54)
      }
      if(made===3)return
      // The moving windrow bends up round the pickup and disappears as
      // the spiral winds tighter. The growing area tracks intake.
      for(let i=0;i<16;i++){
        const d=(i*32-480*feed+512)%512-94
        const rise=unit(-d/94)
        if(rise<1)tuft(c,575+d,421-156*rise,(1-rise*.83)*.7,-rise*1.1)
      }
      const [x,y]=parking[made],place=ease(kick)
      const bx=mix(421,x,place),by=mix(217,y,place)-(motion?arc(kick)*36:0)
      const radius=mix(Math.sqrt(mix(17**2,85**2,feed)),60,place)
      roll(c,bx,by,radius,motion?coil-place*tau:0)
      if(kick===0) {
        // If nobody has started yet, demonstrate one turn, then wait.
        const demo=made===0&&feed===0?tau*ease(unit((t%6-1.5)/2)):0
        const angle=grabbed?.angle??(steering?coil:demo-.5+.25*thump)
        crank(c,motion?angle:-.5,direction,grabbed!==undefined||steering)
        ring(c,568,368,70-thump*18,t,motion)
        oval(c,568,368,8,8,!motion||Math.abs(beat-.5)<.25?ivory:red,'')
        if(motion&&punch>0)glitter(c,568,368,1-punch*2)
      } else if(motion)glitter(c,bx,by,kick)
    },
  }
}

function bow(c:Pen,x:number,y:number) {
  c.save();c.translate(x,y)
  for(const sign of sides){
    c.save();c.scale(sign,1)
    poly(c,[0,1,19,6,51,51,31,47,27,63,5,23],red,cherry,4)
    const loop=new Path2D('M0 -6Q38 -63 64 -43Q96 -11 61 5Q39 15 0 8Z')
    c.fillStyle=red;c.fill(loop);c.strokeStyle=cherry;c.lineWidth=5;c.stroke(loop)
    line(c,[14,-4,34,-17,53,-21],cherry,7)
    line(c,[32,-30,46,-37,56,-36],'#ff9972',6)
    c.restore()
  }
  box(c,-15,-16,30,34,9,red,cherry,4)
  line(c,[-7,-10,6,-10],'#ff9b7e',5)
  c.restore()
}

// Count the turns with pictures from the field. Each seal lands on the
// chime and travels with its parcel all the way to the winter stack.
function seal(c:Pen,index:number,p:number,x=(index-1)*106) {
  const s=.2+.8*ease(unit(p*2))+.22*arc(p)
  c.save();c.translate(x,-46*(1-ease(unit(p*2))))
  c.scale(s,s);c.rotate((index-1)*.12-.35*(1-p))
  oval(c,0,3,33,33,shade,'')
  oval(c,0,0,32,32,ivory,ink,3)
  oval(c,0,0,27,27,[sea,'#ffa44b',cherry][index],'')
  if(index===0){
    for(let i=0;i<6;i++){
      c.rotate(tau/6)
      oval(c,0,-13,6,10,ivory,'')
    }
    oval(c,0,0,8,8,gold,'#b35520',2)
  }else if(index===1){
    c.scale(1.2,1.2)
    butterfly(c,0,2,Math.PI/2,'#5be9fa')
  }else star(c,0,0,23,gold,ivory,3)
  c.restore()
}

// Project the same straw spiral onto the end of the cylinder. The film
// advances in overlapping courses, with a turquoise seal down the middle.
function parcel(c:Pen,x:number,y:number,s:number,f:number,spin:number,ribbon:boolean,courses=3,pop=1) {
  c.save();c.translate(x,y);c.scale(s,s)
  const straw=band(c,-116,232,butter,gold,'#e39a20','#b46121')
  const film=band(c,-116,232,'#fff7cc','#ffffff','#e9f7f9','#b3d6df','#83acbf')
  c.beginPath();c.roundRect(-170,-116,340,232,46)
  c.save();c.clip()
  if(f<1) {
    c.fillStyle=straw;c.fillRect(-170,-116,340,232)
    for(let i=0;i<62;i++) {
      const a=i*.83+spin,py=110*Math.sin(a),sx=(i*147)%320-170
      line(c,[sx,py,sx+17,py-3,sx+32+i%29,py+2],i%3?butter:'#a95d1d',3)
    }
    for(const x of [-75,74]){
      line(c,[x,-115,x-13,-50,x-13,50,x,115],'#8e4528',8)
      line(c,[x,-115,x-13,-50,x-13,50,x,115],ivory,3)
    }
  }
  // A slight diagonal on the leading edge shows which way to feed.
  const edge=-197+f*393
  poly(c,[-172,-118,edge+24,-118,edge-24,118,-172,118],film,'')
  for(let i=0;i<9;i++) {
    const bx=-160+38*i
    if(bx<edge-6){
      line(c,[bx+23,-114,bx-24,114],'#668fa536',4)
      line(c,[bx+27,-114,bx-20,114],'#ffffffc4',3)
    }
  }
  if(f>.52) {
    box(c,-9,-116,18,232,0,sea,'')
    line(c,[-4,-108,-4,106],'#89ece4',3)
  }
  c.restore()
  box(c,-170,-116,340,232,46,'',ink,5)
  if(f<.99) {
    c.save();c.translate(124,0);c.scale(.41,1)
    roll(c,0,0,113,spin)
    c.restore()
  }
  if(f>.8) {
    c.save();c.globalAlpha=unit((f-.8)*5)
    oval(c,124,0,44,112,film,'#8cadbc',4)
    oval(c,124,0,37,99,'','#ffffffb5',4)
    line(c,[115,-10,126,-5,119,12,134,-3],'#9ab9c3',4)
    c.restore()
  }
  for(let i=0;i<courses;i++)seal(c,i,i===courses-1?pop:1)
  if(ribbon)bow(c,0,-104)
  c.restore()
}
function cradle(c:Pen,angle:number,guide:number) {
  oval(c,320,438,233,19,shade,'')
  // The carriage retracts along the rail as each band seals.
  box(c,501,42,26,332,6,deep)
  line(c,[507,57,507,345],'#62cbd0',4)
  box(c,489,284,47,67,8,cherry)
  for(let i=0;i<3;i++)line(c,[502,300+i*15,523,300+i*15],ivory,5)
  line(c,[guide,59,514,59],ink,19)
  line(c,[guide,59,514,59],steel,11)
  line(c,[guide,56,514,56],ivory,3)
  oval(c,514,59,18,18,red)
  oval(c,514,59,7,7,steel,ink,3)
  for(const x of [170,454]){
    wheel(c,x,398,39,0,red)
    box(c,x-25,316,50,69,5,deep)
    wheel(c,x,336,27,angle,steel)
  }
  box(c,109,349,409,37,8,sea)
  line(c,[119,356,509,356],'#41c3bf',5)
  for(const x of [122,453]) {
    box(c,x,363,52,14,3,ivory,ink,2)
    for(let i=0;i<3;i++)line(c,[x+7+i*15,366,x+12+i*15,374],red,6)
  }
  box(c,278,352,66,39,6,cherry)
  poly(c,[292,358,330,358,311,384],gold,ink,3)
}
const stacks=[[660,363],[845,363],[751,238]]
function wrap():StoryGame {
  const stick=stickGesture()
  let packed=0,turns=0,queued=0,p=0,send=0,flick=0,pop=1
  let grabX:number|undefined,pulling=false
  const carriage=()=>186+(turns+ease(p))*93
  return {
    get title(){return tr('Wrap Kolla’s present','Pakkaðu inn fyrir Kollu')},
    get hint(){return tr('Pull right, tap or hold','Dragðu til hægri, ýttu eða haltu inni')},
    total:3,get score(){return packed},
    update(dt,input) {
      if(packed===3)return
      flick=Math.max(0,flick-dt)
      pop=unit(pop+dt/.26)
      const {pushed,value}=stick(input.steer)
      // A right push feeds one course. While a partner holds a button,
      // use the stick for speed without queuing a second course.
      if(input.tap||(pushed&&value>0&&!input.held)){
        queued=Math.min(9-packed*3-turns,queued+1)
        flick=.44
      }
      // Hold anywhere to play. A pull starts at the spool, spends only
      // new rightward travel, and ends on release or the return stroke.
      const point=input.held?input.pointer:undefined
      const onRail=point&&Math.abs(point.y-59)<86&&send===0
      if(input.tap||!onRail)grabX=undefined
      let travel=0
      if(point&&onRail){
        if(grabX===undefined&&Math.abs(point.x-carriage())<75)grabX=point.x
        if(grabX!==undefined){
          if(point.x<grabX-8)grabX=undefined
          else {
            travel=Math.max(0,Math.min(465,point.x)-grabX)
            grabX+=travel
          }
        }
      }
      pulling=false
      if(send>0) {
        send=unit(send+dt/.72)
        if(send===1){packed++;send=turns=p=0}
      }else if(p||queued||input.held){
        // The spool travels to the next marker on a tap, even on a
        // one-frame press. Steering with the carriage tightens the film.
        const pull=Math.max(Math.min(travel/110,dt*2.2),dt*2.2*value)
        pulling=pull>0
        p=unit(p+dt/(flick ? .49 : .73)+pull)
        if(p===1){
          p=pop=0;turns++
          queued=Math.max(0,queued-1)
          this.note=turns*2
          if(turns===3)send=.001
        }
      }
    },
    draw(c,t,motion){
      const f=(turns+ease(p))/3,angle=motion?f*tau*3:0
      const guide=mix(carriage(),186,ease(send))
      cradle(c,angle,guide)
      kolla(c,878,224,.76,motion?t:0,motion?p:0,-1,packed===3)
      oval(c,753,426,191,17,shade,'')
      for(let i=0;i<packed;i++)parcel(c,stacks[i][0],stacks[i][1],.53,1,0,i===2)
      // The next pictures wait on the rail until the spool collects them.
      if(packed<3)for(let i=turns;i<3;i++){
        c.save();c.translate(279+i*93,59);c.scale(.68,.68)
        seal(c,i,1,0)
        c.restore()
      }
      box(c,guide-48,50,96,18,5,deep)
      box(c,guide-34,32,68,52,9,ivory)
      line(c,[guide-26,57+13*Math.sin(angle),guide+26,57+13*Math.sin(angle)],steel,4)
      for(const s of sides)box(c,guide+s*33-4,30,9,56,4,gold,ink,3)
      if(packed===3)return
      const [x,y]=stacks[packed],place=ease(send)
      const bx=mix(312,x,place),by=mix(225,y,place)-(motion?arc(send)*117:0)
      parcel(c,bx,by,1-place*.47,f,angle,packed===2&&turns===3,turns,motion?pop:1)
      if(send===0) {
        const x=guide+(motion?3*Math.sin(t*5):0)
        poly(c,[x-22,50,x-4,50,x-4,38,x+23,59,x-4,80,x-4,68,x-22,68],pulling?'#71f9de':gold,ink,4)
        poly(c,[guide-20,84,guide+23,84,guide+32,139,guide-18,157],ivory,'#83aab7',3)
        line(c,[guide-11,98,guide-5,143],'#c4e4ee',4)
        ring(c,guide,59,48,t,motion)
        if(motion&&flick)glitter(c,guide,103,1-flick/.44)
      }else if(motion)glitter(c,bx,by,send)
    }
  }
}

export function hayGame(id:'mow'|'rake'|'bale'|'wrap'):StoryGame {
  return {mow,rake,bale,wrap}[id]()
}
