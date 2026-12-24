import { kollaBow } from './story-bow'
import { tr } from './i18n'
import { FeedHand, sheepAt, sheepCentres as centres } from './story-feed-hand'
import { box, ink, line, oval, poly, ring, star, type GameInput, type Pen, type StoryGame } from './story-game-kit'

type Paint = string | CanvasGradient
const { sin, cos, PI, abs } = Math
const sides = [-1,1]
const clamp = (v:number) => Math.max(0,Math.min(1,v))
const ease = (value:number) => {
  const v=clamp(value)
  return v*v*(3-2*v)
}
const gold = '#ffcb42'
const cream = '#fff7df'

// The puppets share a few ink drawings, including Kolla's face in both seasons.
// Construct the paths lazily so the game rules can also run without a DOM.
const drawings = new Map<string,Path2D>()
function paint(c:Pen,d:string,fill:Paint,stroke=ink,width=3) {
  let p=drawings.get(d)
  if(!p){p=new Path2D(d);drawings.set(d,p)}
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
}
function tint(c:Pen,y:number,y2:number,...colors:string[]){
  const gradient=c.createLinearGradient(0,y,0,y2)
  colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color))
  return gradient
}
function place(c:Pen,x:number,y:number,scale=1,angle=0){
  c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale)
}
function glint(c:Pen,x:number,y:number,r:number,color=cream){
  place(c,x,y,r)
  paint(c,'M0 -1 Q.10 -.16 .75 0 Q.10 .16 0 1 Q-.10 .16 -.75 0 Q-.10 -.16 0 -1',color,'')
  c.restore()
}
function heart(c:Pen,x:number,y:number,r:number,angle=0) {
  place(c,x,y,r/24,angle)
  paint(c,'M0 -10 C-10 -28 -34 -11 -19 6 L0 23 L19 6 C34 -11 10 -28 0 -10Z','#f14e47','#fff9dc',3)
  oval(c,-12,-8,4,3,'#ffccb0','')
  c.restore()
}

const fleece=[
  ['#465071','#303653','#242741','#171c31','#675e76'],
  ['#fffdf2','#fff5d9','#ecc99c','#7d412c','#f8bc87'],
  ['#fffdfa','#f5f4ee','#c5d6de','#334364','#667495'],
]
function wool(c:Pen,i:number) {
  const [light,mid,shadow]=fleece[i]
  paint(c,'M-58 0 Q-68 -15 -48 -22 Q-47 -38 -25 -37 Q-16 -52 3 -41 Q22 -50 32 -34 Q50 -36 52 -20 Q70 -12 59 5 Q65 25 45 26 Q36 43 19 35 Q4 46 -13 36 Q-28 43 -39 31 Q-59 32 -55 16 Q-67 10 -58 0Z',
    tint(c,-42,35,light,mid,shadow),ink,4)
  paint(c,'M-47 -7 Q-41 -19 -31 -15 M35 -19 Q47 -18 46 -8 M-44 17 Q-36 23 -29 19 M28 23 Q35 25 39 20','',light,4)
}
function face(c:Pen,i:number,t:number,look:number,happy:boolean,bite=0,ears=0){
  const [light,mid,shadow,mask,snout]=fleece[i]
  const chin=i===1?'#ffcf9d':i===2?'#d6deed':'#8b7583'
  for(const s of sides){
    place(c,26*s,-9,1,s*(.17-ears*.63+.06*sin(t*4+i*3)))
    c.scale(s,1)
    paint(c,'M-3 -6 Q15 -15 31 -1 Q34 4 23 9 Q8 16 -3 4Z',mid)
    paint(c,'M2 0 Q14 -6 25 2 Q14 9 2 4Z','#ff9a8e','')
    c.restore()
  }
  paint(c,'M-32 -7 Q-32 -34 0 -32 Q32 -34 32 -7 C32 11 26 34 0 34 C-26 34 -32 11 -32 -7Z',mask,ink,3.6)
  if(i===2)paint(c,'M-8 -21 Q-4 -4 -12 16 L14 16 Q7 -3 10 -21Z',light,'')
  const blink=(t+1.13*i)%3.9>3.76
  for(const s of sides){
    const x=14*s
    if(happy||blink) {
      place(c,x,0)
      paint(c,'M-6 1 Q0 -7 6 1','',cream,3.2);c.restore()
    } else {
      oval(c,x,-1,8.6,10.9,'#fffcf4',ink,1.6)
      oval(c,x+2.4*look,0,5.7,7.9,'#131b32','')
      oval(c,x-1.3+2.4*look,-3.6,2.4,2.6,'white','')
      oval(c,x+2+2.4*look,3.1,.95,.95,'#a8e7fa','')
    }
    oval(c,s*23,10,5,2.7,'#ff9386','')
  }
  place(c,look*2,17+bite*2)
  oval(c,0,1,17,12+bite*2,chin,'')
  paint(c,'M-5 -4 Q0 -7 5 -4 Q5 -1 0 2 Q-5 -1 -5 -4Z',ink,'')
  if(bite>.05||happy) {
    oval(c,0,6,6,3+bite*4,'#46223a','')
    oval(c,0,7.8+bite*2,3.9,1.7+bite,'#fa7f85','')
  }else paint(c,'M0 1 L0 4 Q5 9 8 4 M0 4 Q-5 9 -8 4','',ink,1.8)
  c.restore()
  paint(c,'M-31 -14 Q-38 -26 -26 -31 Q-26 -41 -11 -39 Q1 -49 11 -39 Q26 -41 26 -31 Q40 -26 31 -14 Q25 -8 16 -14 Q10 -8 0 -14 Q-10 -7 -18 -14 Q-25 -9 -31 -14Z',
    tint(c,-41,-12,light,mid,shadow))
  paint(c,'M-20 -26 Q-20 -31 -14 -31 M-6 -27 Q-2 -33 3 -29 M13 -26 Q19 -26 20 -21','',light,3)
}
// Match the flowers on the near bank. The two hops can each earn a daisy,
// one over each ear. They stay with that sheep when another takes a turn.
function daisy(c:Pen,x:number,y:number,size:number,turn:number) {
  place(c,x,y,size,turn)
  paint(c,'M-8 -12 C-8 -27 8 -27 8 -12 C23 -20 29 -4 15 1 C29 10 18 22 7 14 C6 28 -9 27 -8 13 C-21 22 -29 8 -15 0 C-29 -7 -20 -20 -8 -12Z',cream,ink,3)
  oval(c,0,1,10,10,gold,'#bf541f',2)
  oval(c,-3,-3,3,2,'#fffcd8','')
  c.restore()
}
function crown(c:Pen,flowers:number,t:number,lift:number,home:number) {
  // The breeze brings any missing flowers up from the meadow on the last
  // landing. Swing wide of the eyes, then settle right beside each ear.
  for(const s of sides){
    const earned=flowers&(s>0?1:2)
    if(!earned&&home<0)continue
    const u=earned?1:ease((home-(s>0?.05:0))/.36)
    if(!u)continue
    const arc=sin(PI*u)
    const x=s*(23+51*(1-u)+26*arc),y=-30+118*(1-u)-36*arc
    const sway=s>0?sin(t*4):cos(t*4)
    daisy(c,x,y,.76*u+.34*arc,.18*sway+s*(lift+u*PI*2))
    if(u<1)glint(c,x+s*11,y+23,10*arc,gold)
  }
}
export function sheep(c:Pen,i:number,t:number,leap:number,look:number,done:boolean,cue=0,flowers=0,home=-1,answer=0) {
  const lift=sin(PI*leap)
  for(const s of sides)for(let front=0; front<2; front++){
    place(c,s*(front?17:40),front?20:13,1,-s*lift*(front?.8:.48))
    box(c,-6,0,12,30,6,fleece[i][3],ink,3)
    box(c,-7,19,14,11,5,'#273046',ink,2)
    c.restore()
  }
  wool(c,i)
  // A bell and coloured wool collars let a child recognise the same three
  // sheep even when all the faces are turned towards the next stone.
  paint(c,'M-29 8 Q0 32 29 8 L27 20 Q0 41 -27 20Z',['#ff5b43','#229d98','#6c64c2'][i],ink,2)
  place(c,0,28,.85+.38*answer,.23*sin(PI*2*leap)+.45*answer*sin(t*24))
  oval(c,0,3,3.8,3.8,ink,'')
  paint(c,'M-10 2 Q-5 -1 -6 -6 Q-6 -13 0 -13 Q6 -13 6 -6 Q5 -1 10 2Z',gold,ink,2)
  if(answer>0)for(const side of sides){
    place(c,0,0,1)
    c.scale(side,1)
    paint(c,'M14 -9 Q19 -4 16 2 M19 -14 Q27 -6 22 5','',ink,5*answer)
    paint(c,'M14 -9 Q19 -4 16 2 M19 -14 Q27 -6 22 5','',gold,2.5*answer)
    c.restore()
  }
  c.restore()
  place(c,look*4,-17-4*lift+1.4*sin(2.9*t+i*1.4),.97,.08*sin(t*2.5+i)+look*.1)
  face(c,i,t,look,done||lift>.7,0,Math.max(lift,cue,answer))
  if(flowers||home>=0)crown(c,flowers,t+i*.25,lift,home-.02*i)
  c.restore()
}

const earsUp=(time:number)=>.54+.4*sin(time*4)
const flowerOpen=(cue:number)=>cue>=.4
const flowerSide=(step:number)=>step===0?1:-1
const flowerX=(i:number,step:number)=>centres[i]+flowerSide(step)*95
const flowerY=(step:number)=>step===0?260:372

function brookFlower(c:Pen,i:number,step:number,cue:number,t:number,flight:number,x:number,y:number,scale:number){
  const side=flowerSide(step),sx=flowerX(i,step),sy=flowerY(step)
  const open=ease((cue-.18)/.43)
  const u=ease(flight)
  const arc=sin(u*PI)
  // The butterfly leaves room for the bloom as the sheep pricks up its ears.
  butterfly(c,sx+side*(6+24*open+12*arc),sy-35-17*open+6*sin(t*3),t)
  if(!flowerOpen(cue)){
    place(c,sx,sy,.9,.14*sin(t*4))
    paint(c,'M0 21 Q-7 10 -9 0 Q-14 -12 -7 -19 L-2 -16 L3 -22 Q16 -16 9 0Z',cream)
    paint(c,'M0 9 Q-8 -5 -18 -7 Q-17 14 0 21 Q16 15 18 -8 Q7 -3 0 9Z','#4fce78')
    c.restore()
    return
  }
  daisy(c,sx+(x+side*23*scale-sx)*u+side*22*arc,
    sy+(y-47*scale-sy)*u-36*arc,(.48+.65*open)*(1-u)+.76*scale*u,
    side*(.22*sin(t*4)+u*PI*2))
}
function steppingStones(c:Pen,t:number){
  // A shallow meadow brook and the stepping stones are a storybook invention.
  paint(c,'M0 250 C274 194 562 281 960 221 L960 354 C595 353 457 409 0 355Z','#688845','')
  paint(c,'M0 257 C274 201 562 288 960 228 L960 347 C595 346 457 402 0 348Z',tint(c,234,370,'#218394','#46bbba','#95e6cd'),'#eff2b6',4)
  for(let i=0;i<49;i++){
    const x=(i*117+18*sin(i+t*.65))%960,y=265+i*23%76
    line(c,[x,y,x+5+i*5%26,y],i%3?'#e1fff684':'#207f925e',i%2?2:4)
    if(i%8===0)glint(c,x+8,y-8,5+3*sin(t*3+i))
  }
  for(const x of centres){
    oval(c,x,308,97,19,'#1e828ca8','')
    oval(c,x,304,99+4*sin(t*3),19,'','#e3fff4',2)
    place(c,x,292)
    paint(c,'M-79 8 L-76 -4 L-52 -16 L49 -17 L77 -5 L83 8 L67 18 L-41 21 L-72 17Z','#617882','#3e6769',3)
    paint(c,'M-76 -4 L-52 -16 L49 -17 L77 -5 L44 5 L-49 7Z','#c9c6ae','')
    line(c,[-52,-10,-23,-12,6,-11],'#fff8d9',4)
    c.restore()
  }
  for(const x of [35,915]){
    for(const s of sides)for(let j=0;j<3;j++){
      const y=366+j*15
      line(c,[x+s*j*7,y,x+s*(9+11*j),y-35-j*6],'#2c764f',4)
      oval(c,x+s*(9+11*j),y-35-j*6,4,11,'#9b5530','#613f3a',2)
    }
  }
}
function petals(c:Pen,x:number,y:number,phase:number) {
  if(phase<0||phase>=1)return
  for(let i=0;i<10;i++){
    const side=i%2?1:-1
    place(c,x+side*(30+phase*(61+i*4)),y-(65+i%3*28)*sin(PI*phase)+phase*20,1-phase*.8,i+phase*PI*2)
    oval(c,0,0,4,8,[cream,'#ffbe36','#fa8379'][i%3],'')
    c.restore()
  }
}
function butterfly(c:Pen,x:number,y:number,t:number){
  place(c,x,y,1+.08*sin(t*4),.16*sin(3*t))
  for(const s of sides){
    c.save();c.scale(s*(.85+.15*sin(9*t)),1)
    paint(c,'M0 1 C-1 -10 19 -28 22 -16 Q25 -7 13 0 Q22 11 10 13 Q3 14 0 1Z',gold)
    oval(c,14,-10,4,4,'#fffadc','');oval(c,10,5,3,3,'#fb7449','')
    c.restore()
  }
  line(c,[0,-5,0,8],ink,5);c.restore()
}

function winterBarn(c:Pen,t:number){
  // Keep the snow outside the open stalls and light the manger with two
  // brass lamps. The beam cuts across the mountains of the shared backdrop.
  for(let i=0;i<63;i++){
    const x=(i*217+17*sin(i+t*.72))%960,y=(i*61+24*t)%235
    oval(c,x,y,1+i%3,1+i%3,'#ffffffc5','')
  }
  const timber='#653e37',oak='#c58048'
  box(c,-5,209,970,278,1,tint(c,209,480,'#8b5838','#503142'),ink,4)
  for(let j=0;j<10;j++){
    const x=j*117-55
    line(c,[x,374,x+(x-480)*.15,480],'#472e38',3)
  }
  for(let j=0;j<31;j++){
    const x=(j*193)%960,y=411+(j*97)%67
    line(c,[x,y,x+11+j%5,y+6*sin(j*9)],'#e8a25285',2)
  }
  for(let j=0;j<7;j++){
    const x=37+j*148
    if(j%2!==0)continue
    for(const s of sides){
      line(c,[x,107,x+s*89,16],timber,24)
      line(c,[x,100,x+s*89,9],oak,14)
    }
    box(c,x-23,12,46,365,7,tint(c,30,250,'#89513a',oak,'#975b3c'),timber,4)
    line(c,[x-16,23,x-16,211],'#ffbd72',4)
    oval(c,x+7,150,6,16,'#ba7643','#a46238',2)
    for(const y of [45,190])oval(c,x,y,5,5,'#627384',ink,2)
  }
  box(c,-8,-20,980,55,4,oak,timber,5)
  line(c,[0,27,960,27],'#ffb962',5)
  for(const x of [332,628]){
    place(c,x,77)
    const glow=c.createRadialGradient(0,0,2,0,0,98)
    glow.addColorStop(0,'#fff7a9');glow.addColorStop(.42,'#ffbe4966');glow.addColorStop(1,'#ffc26000')
    oval(c,0,0,98,98,glow,'')
    line(c,[0,-78,0,-19],ink,6)
    oval(c,0,5,16,22,'#fff4bc','#673738',3)
    oval(c,0,8,9,13,'white','')
    paint(c,'M-28 0 L-14 -18 H-6 V-26 H6 V-18 H14 L28 0Z',gold)
    line(c,[-28,-1,28,-1],'#ad5831',4)
    box(c,-14,20,28,7,3,oak,ink,2)
    c.restore()
  }
}
function hay(c:Pen,x:number,y:number,size:number,turn=0) {
  place(c,x,y,size,turn)
  paint(c,'M-11 3 L-40 -27 L-31 -24 L-39 -43 L-21 -32 L-24 -58 L-9 -42 L-6 -65 L5 -44 L19 -62 L16 -39 L36 -53 L30 -29 L42 -33 L28 -12 L13 3Z',
    tint(c,-60,0,'#fff4a2','#f5c135','#c67c1c'),'#804321',3)
  for(let j=-2;j<=2;j++)line(c,[j*5,-5,j*10,-28,j*14,-34-6*(j%2)],j%2?'#fff498':'#df8f27',3)
  c.restore()
}
function mitten(c:Pen,x:number,y:number,bite:number,t:number){
  place(c,x,y,1,.05*sin(t*3))
  box(c,-31,36,62,215,12,'#247a96',ink,5)
  hay(c,0,4,1.25-.4*bite)
  paint(c,'M-26 34 Q-46 -1 -32 -9 Q-8 -25 18 -11 Q25 -25 36 -16 Q47 -4 36 16 L27 35Z','#15537b',ink,5)
  box(c,-37,25,74,29,8,gold,ink,4)
  for(let i=-2;i<=2;i++)line(c,[i*12,34,i*12,45],'#db8632',4)
  kollaBow(c,-2,7,.4)
  c.restore()
}
function rack(c:Pen,x:number,bites:number,promised:number){
  place(c,x,348)
  oval(c,0,84,114,10,'#37233377','')
  for(const s of sides)line(c,[s*88,-1,s*89,87],'#402f38',20)
  paint(c,'M-135 -45 H135 L108 27 H-108Z','#4c3030','#382737',5)
  for(let b=0;b<bites;b++)hay(c,(b-1)*61,7,1.38,(b-1)*.31)
  paint(c,'M-132 -20 H132 L106 34 H-106Z',tint(c,-20,34,'#e7a264','#b96230'),'#422835',5)
  line(c,[-122,-8,122,-8],'#ffcb83',4)
  for(let i=0;i<3;i++){
    const x=(i-1)*37
    poly(c,[x-12,12,x,1,x+12,12,x,23],i<bites?gold:'#aa593b','#803e29',2)
    if(i<bites)glint(c,x,12,9)
    else if(i<bites+promised)poly(c,[x-14,10,x,-3,x+14,10,x,23],'',cream,4)
  }
  for(const s of sides){
    oval(c,s*99,14,5,5,'#71808b','#392838',2)
    line(c,[s*118,-22,s*96,35],'#633934',6)
  }
  c.restore()
}

// She is hungry at first, and the last mouthful takes the longest.
const chew=[.62,.74,.98]
// An action is two hops out of the field or three mouthfuls from the mitten.
// A fresh press while one is under way can give the next sheep its turn.
class Flock implements StoryGame {
  readonly total=3
  score=0
  note?:number
  private count=[0,0,0]
  private flowers=[0,0,0]
  private landed=[-10,-10,-10]
  private active=-1
  private selected=0
  private elapsed=0
  private phase=0
  private queue:{sheep:number,step:number,flower:boolean}[]=[]
  private called=[-10,-10,-10]
  private pressed=0
  private flourish=false
  private flowerChime=false
  private asked=false
  private previousSteer=0
  private hand=centres[0]
  private readonly needed:number
  constructor(private readonly feeding?:FeedHand){
    this.needed=feeding?3:2
    if(feeding)this.count=feeding.bites
  }
  get title(){return this.feeding?tr('Dinner for Kolla','Matur handa Kollu'):tr('Across the brook','Yfir lækinn')}
  get hint(){return this.feeding?tr('Feed each sheep three bites','Gefðu hverri kind þrjá bita'):tr('Tap as flowers open or hold','Ýttu þegar blómin opnast eða haltu inni')}
  private next(start:number,direction=1){
    for(let j=0;j<3;j++){
      const i=(start+direction*j+3)%3
      if(this.count[i]<this.needed)return i
    }
    return start
  }
  private call(open:boolean,pointer:GameInput['pointer']){
    if(this.queue.length>=2)return
    // Judge the call against the flower the child could see. The next
    // landing can be on the opposite bank or even in another column.
    const chosen=this.selected,shown=this.count[chosen]
    const touched=pointer && abs(pointer.x-flowerX(chosen,shown))<54 && abs(pointer.y-flowerY(shown))<54
    const flower=open||!!touched||chosen===this.active
    // A third quick call to Kolla already belongs to her neighbour.
    // Resolve it now, while the child can still see who answers.
    for(let j=0;j<3;j++){
      const sheep=(this.selected+j)%3
      let step=this.count[sheep]+Number(sheep===this.active)
      for(const pending of this.queue)if(pending.sheep===sheep)step++
      if(step>=this.needed)continue
      this.queue.push({sheep,step,flower})
      this.called[sheep]=this.elapsed
      break
    }
  }
  update(dt:number,input:GameInput){
    if(this.score===this.total)return
    this.elapsed+=dt
    this.pressed=Math.max(0,this.pressed-dt*3.5)
    const feed=this.feeding
    if(feed)this.selected=feed.selected
    const dir=abs(input.steer)>.4?Math.sign(input.steer):0
    if(dir&&dir!==this.previousSteer)this.selected=this.next((this.selected+dir+3)%3,dir)
    this.previousSteer=dir
    if(input.pointer&&(!feed||input.tap&&!feed.fresh&&!feed.down)){
      const i=sheepAt(input.pointer.x)
      if(this.count[i]<this.needed)this.selected=i
    }
    if(feed){
      feed.selected=this.selected
      if(input.tap||feed.fresh)this.pressed=1
      const tap=input.tap&&!feed.fresh, held=!tap&&input.held&&!feed.line.length
      if(tap||held)feed.tap()
      feed.fresh=false
      if(this.active<0&&feed.line.length){
        this.active=feed.line[0]
        this.phase=0
        this.flourish=false
        // Who offers a mouthful hears it eaten. Under a pedal that only stays down each sheep is heard once, with her full share.
        this.asked=!held
      }
    }
    // Keep the cue with the call, even if the previous sheep is midair.
    // A direct touch works on a closed flower too. Holding needs no timing.
    const open=!this.feeding&&(!input.motion||flowerOpen(earsUp(this.elapsed)))
    if(!feed&&input.tap)this.call(open,input.pointer)
    // A sustained hold takes off on the bloom. A tap always acts now.
    if(!feed&&this.active<0&&(this.queue.length||input.held&&open)){
      const call=this.queue.shift()
      this.active=call?.sheep??this.next(this.selected)
      this.phase=0
      this.flourish=call?.flower??open
      this.flowerChime=!!call?.flower
      this.asked=!!call
      if(call)this.pressed=1
    }
    const target=centres[this.active<0?this.selected:this.active]
    this.hand=feed?.dragX??(input.motion?this.hand+(target-this.hand)*(1-Math.exp(-dt*15)):target)
    if(this.active<0)return
    if(this.feeding&&input.pointer&&abs(input.pointer.x-target)<106&&abs(input.pointer.y-213)<81)this.flourish=true
    const previous=this.phase
    this.phase+=dt*(1+this.pressed*.68+(this.flourish?.22:0))/(this.feeding?chew[this.count[this.active]]:1.11)
    if(this.flowerChime&&previous<.38&&this.phase>=.38)this.note=2
    if(this.phase>=1){
      const i=this.active
      this.landed[i]=this.elapsed
      if(!this.feeding&&this.flourish)this.flowers[i]|=1<<this.count[i]
      if(++this.count[i]===this.needed)this.score++
      else if(this.asked&&!this.flowerChime)this.note=2
      this.selected=this.next(this.selected)
      if(feed){feed.line.shift();feed.selected=this.selected}
      this.active=-1
      this.phase=0
    }
  }
  draw(c:Pen,time:number,motion:boolean){
    const t=motion?time:0
    if(this.feeding)winterBarn(c,t)
    else steppingStones(c,t)
    const action=motion?this.phase:Number(this.phase>=.5)
    const reach=motion?sin(PI*ease(this.phase*1.13)):Number(this.phase>0&&this.phase<.65)
    for(let i=0;i<3;i++){
      const x=centres[i],doing=i===this.active,selected=i===this.selected
      const step=this.count[i],done=step===this.needed
      const since=time-this.landed[i]
      const look=done?0:Math.sign(this.selected-i)
      const cue=selected&&!done?earsUp(t):0
      if(this.feeding){
        const promised=this.feeding.promised(i)
        const bite=doing?reach:0
        place(c,x,231,2.15)
        wool(c,i);c.restore()
        const head=183+3*sin(t*2+i)+26*bite+(done?23:0)-cue*9
        place(c,x,head,2.03,.07*look+.057*sin(t*2+i))
        face(c,i,t,look,done||since<.25,bite,promised?1:Math.max(cue,bite));c.restore()
        if(done)hay(c,x+17,head+48,.46,2.0)
        rack(c,x,step,promised)
        if(motion&&since<.44){
          for(let j=0;j<7;j++){
            const q=since/.44
            const dx=(j-3)*(7+q*19),dy=250+40*q-54*sin(PI*q+j*.14)
            line(c,[x+dx,dy,x+dx+6*(1-q),dy+9*(1-q)],gold,3)
          }
        }
        if(doing&&this.flourish&&motion)for(const s of sides)glint(c,x+s*79,245+17*s,21*bite)
      }else{
        const p=doing?action:0
        // Bend the knees before launching. Even a quick tap shows the
        // little wind-up before the bell and hooves swing forward.
        const leap=clamp((p-.1)/.9),distance=step+ease(leap),jump=sin(PI*leap)
        const scale=1.02+.24*distance
        const feet=222+78*distance+17*distance*Math.max(0,distance-1)
        const caught=doing&&this.flourish
        const squash=motion?.15*sin(PI*clamp(p/.2))+.13*sin(PI*clamp(since/.23)):0
        const y=feet-50*scale*(1-squash)-jump*(caught?104:88)
        oval(c,x,feet,61*scale-22*jump,10*scale,'#18424455','')
        const age=this.elapsed-this.called[i]
        const answer=motion?1-ease((age-.1)/.42):Number(age<.5)
        let reserved=0
        for(const call of this.queue)if(call.sheep===i)reserved|=1<<call.step
        for(let landing=step;landing<this.needed;landing++){
          const active=doing&&landing===step
          const booked=reserved&(1<<landing)
          if(!active&&!booked&&!(selected&&landing===step))continue
          const to=landing===0?300:412
          const radius=67+4*cue
          oval(c,x,to,radius,11,booked?'#ffca48a6':'','#fff8de',8)
          oval(c,x,to,radius,11,'',active?'#1eb7b6':'#f8ab23',3)
        }
        const side=flowerSide(step)
        place(c,x,y,scale,side*.105*sin(leap*PI*2))
        c.scale(1+squash,1-squash)
        const home=this.score===this.total?(motion?time-this.elapsed:1):-1
        sheep(c,i,t,leap,(selected||doing)&&!done?side*.7:look,done,cue,this.flowers[i],home,answer)
        c.restore()
        if((selected||doing)&&!done){
          brookFlower(c,i,step,caught?1:cue,t,caught?(p-.27)/.73:0,x,y,scale)
        }
        if(caught&&motion){
          for(const s of sides)for(let j=0;j<4;j++){
            glint(c,x+s*(78+23*jump+9*sin(j*3)),y+16+j*29,16*jump*(1-j*.17),j%2?cream:gold)
          }
        }
        if(motion&&step===1&&since<.48){
          const q=since/.48
          for(const s of sides)for(let j=0;j<4;j++){
            const dx=68+j*7+q*41,dy=311+q*14-(41+j*8)*sin(PI*q)
            oval(c,x+s*dx,dy,5*(1-q),10*(1-q),'#b9fffa','#287d95',2)
          }
        }else if(motion&&done)petals(c,x,feet,since/.64)
      }
      if(done)heart(c,x+(this.feeding?87:0),(this.feeding?99:214)+4*sin(t*2+i),24+3*sin(t*3+i),.08*sin(t*2))
    }
    if(this.feeding&&this.score<this.total){
      const y=406-(this.feeding.dragX===undefined?110*reach:55)-7*sin(t*3)
      if(this.active<0)ring(c,this.hand,y-18,67,t,motion)
      mitten(c,this.hand,y,reach,t)
    }
  }
}

const heights=[104,142,119,154,126]
const span=688, sledX=221, surface=382, headlamp=sledX+119
const trickEnd=.72, trickWindow=(p:number)=>p>=.16&&p<=trickEnd
const lightX=(i:number)=>416+76*i,lightY=(i:number)=>i%2?58:35
const ribbons=['#7cffdfbc','#a0e4ffac','#bea6ffbb']
type Point=NonNullable<GameInput['pointer']>
function flakeAt(index:number,p:number,lean:number):Point {
  // Wait beside the headlamp for little fingers that arrive just after the crest.
  return {x:headlamp+Math.max(0,.5-p)*span,y:surface-heights[index]-80-20*ease((p-.34)/.16)*lean}
}
// With motion off, show three distinct poses, including an airborne one.
const jumpPose=(p:number,motion:boolean)=>motion?p:trickWindow(p) ? .5 : Number(p>trickEnd)
function crossesFlake(from:Point,to:Point,flake:Point){
  // Test the whole swipe, even if a frame skips over the ring.
  const dx=to.x-from.x,dy=to.y-from.y
  const f=clamp(((flake.x-from.x)*dx+(flake.y-from.y)*dy)/(dx*dx+dy*dy))
  return Math.hypot(from.x+f*dx-flake.x,from.y+f*dy-flake.y)<108
}
function snowTap(c:Pen,x:number,y:number,t:number){
  const press=.5+.5*cos(t*10)
  place(c,x+102,y-14,.9,-.22)
  oval(c,0,2,31,26,ink,cream,4)
  oval(c,0,-10+8*press,27,21,press>.63?gold:'#f84935',ink,4)
  line(c,[-11,-17+8*press,9,-17+8*press],cream,4)
  c.translate(5,15-12*press)
  paint(c,'M-18 52 L-35 24 Q-36 10 -24 14 L-14 22 V-6 Q-14 -20 0 -14 L4 -2 V10 Q13 6 19 13 Q29 11 30 21 Q40 21 36 35 L27 52Z',cream,ink,5)
  line(c,[4,10,4,21],ink,3)
  line(c,[19,13,18,24],ink,3)
  box(c,-21,48,53,19,6,'#277ad4',ink,4)
  c.restore()
}

function skyStar(c:Pen,x:number,y:number,r:number){
  star(c,x,y,r,gold,ink,5)
  star(c,x,y,r*.66,'#ffe573',cream,2)
  glint(c,x-3,y-3,r*.37,'white')
}

// Each jump adds a light to the sky. A timed trick turns that light to gold.
function snowLights(c:Pen,score:number,stars:boolean[],t:number){
  for(let i=1;i<score;i++){
    line(c,[lightX(i-1),lightY(i-1),lightX(i),lightY(i)],'#b7fffe',4)
  }
  for(let i=0;i<score;i++){
    const x=lightX(i),y=lightY(i)
    if(stars[i])skyStar(c,x,y,26+2*sin(t*4+i))
    else {
      star(c,x,y,20,'#72e6f4',ink,4)
      glint(c,x,y,12,'#fff')
    }
  }
}
class SnowRide implements StoryGame {
  readonly total=heights.length
  score=0
  note?:number
  private phase=0
  private running=false
  private kick=0
  private lean=0
  private aim=0
  private ready=false
  private grip?:Point
  private stars:boolean[]=[]
  private caught?:Point & {phase:number}
  get title(){return tr('Jump through five gates','Stökktu gegnum fimm hlið')}
  get hint(){return tr('Press to jump. Tap in midair!','Ýttu til að hoppa. Ýttu aftur í loftinu!')}
  update(dt:number,input:GameInput){
    if(this.score>=this.total)return
    // One player can keep hopping while the other lights the sky. A stick
    // held on approach or through a landing never earns another star.
    if(abs(input.steer)<.28)this.ready=true
    const flick=this.ready&&abs(input.steer)>.55
    if(flick)this.ready=false
    const touch=input.held?input.pointer:undefined
    if(input.tap||!touch||!this.grip)this.grip=touch
    const from=this.grip
    const moving=touch&&from&&Math.hypot(touch.x-from.x,touch.y-from.y)>24
    if(moving)this.grip=touch
    const before=this.phase
    const target=!this.caught&&trickWindow(before)?flakeAt(this.score,jumpPose(before,input.motion),input.motion?this.lean:0):undefined
    const caught=target&&(input.tap||flick||(moving&&crossesFlake(from,touch,target)))
    if(input.tap){
      this.kick=1
      this.aim=input.pointer?1-2*clamp(input.pointer.y/480):0
    }
    this.lean+=(Math.max(-1,Math.min(1,input.steer+this.aim))-this.lean)*(1-Math.exp(-dt*8))
    // A helper's midair taps belong to this gate only. A sustained hold
    // still starts the next jump automatically after landing.
    if(input.tap||input.held)this.running=true
    if(!this.running)return
    // A higher gate is a longer jump. The landing is the one sound of it.
    this.phase+=dt*(1+.82*this.kick+.2*this.lean)*82/heights[this.score]
    if(caught){
      this.stars[this.score]=true
      this.caught={...target,phase:before}
      this.note=5
    }
    this.kick=Math.max(0,this.kick-dt*2)
    if(this.phase>=1){
      this.score++;this.running=false;this.phase=0;this.aim=0;this.kick=0
      this.caught=undefined;this.grip=undefined
    }
  }
  draw(c:Pen,time:number,motion:boolean){
    const t=motion?time:0,p=jumpPose(this.phase,motion),lean=motion?this.lean:0
    const distance=span*(this.score+p)
    const height=heights[this.score]??0
    const peak=(height+lean*20)*4*p*(1-p)
    const y=surface-peak
    nightRide(c,distance,t)
    snowLights(c,this.score+Number(!!this.caught),this.stars,t)
    if(this.caught){
      const {x,y:from,phase}=this.caught
      const f=motion?ease((p-phase)/(1-phase)):1
      const tx=x+(lightX(this.score)-x)*f,ty=from+(lightY(this.score)-from)*f
      // The ribbons fan back from the rising star, behind both riders.
      c.save()
      if(motion)c.globalAlpha=1-ease((f-.8)*5)
      for(let i=0;i<ribbons.length;i++){
        c.beginPath()
        c.moveTo(tx,ty)
        c.bezierCurveTo(tx-120,ty+5,245,y-90+i*22,0,y-20+i*15+13*sin(t*6))
        c.strokeStyle=ribbons[i]
        c.lineWidth=14-i*2;c.stroke()
      }
      c.restore()
      if(f<1){
        skyStar(c,tx,ty,26+15*(1-f))
        for(const side of sides)glint(c,tx+side*44,ty-13,17*(1-f))
      }
    }
    if(this.score<this.total){
      const {x,y:starY}=flakeAt(this.score,p,lean)
      if(!this.caught&&this.phase<=trickEnd){
        for(let i=1;i<=8;i++){
          const u=i/18
          if(u>p)oval(c,headlamp+(u-p)*span,surface-80-height*4*u*(1-u),5,5,cream,'#37659e',2)
        }
        snowflake(c,x,starY,t)
        if(trickWindow(this.phase)){
          ring(c,x,starY,56,t,motion)
          skyStar(c,x,starY,22)
          snowTap(c,x,starY,t)
        }
      }
      if(this.phase>=.5&&motion){
        for(let i=0;i<15;i++){
          const a=i*2.4,q=(this.phase-.5)*2
          glint(c,headlamp+cos(a)*q*210-q*105,starY+sin(a)*q*133+q*100,19*(1-q),i%3?'#fffdb2':'#78ffdf')
        }
      }else if(this.phase>=.5)glint(c,sledX+135,225,40,gold)
    }
    oval(c,sledX,surface,140-peak*.33,15-peak*.035,'#49629966','')
    const flash=motion?Math.max(this.kick,clamp(1-abs(.52-p)*8)):Number(this.running)
    const cheer=!!this.caught||this.score===this.total
    sled(c,sledX,y,distance,this.running&&motion,(-.21+.42*p-.08*lean)*sin(PI*p),flash,cheer)
    if(flash>0)glint(c,headlamp,y-78,24*flash,'#fff9da')
  }
}

export function flockGame(id:'sheep'|'feed'|'snowmobile',hand?:FeedHand):StoryGame{
  return id==='snowmobile'?new SnowRide():new Flock(id==='feed'?hand??new FeedHand():undefined)
}

// A child's drawing of the ride at Hraun. Each layer follows the distance
// travelled, so releasing the button between jumps leaves a still landscape.
function nightRide(c:Pen,distance:number,t:number){
  c.fillStyle=tint(c,0,285,'#151c49','#195686','#668bb8','#f5aeac');c.fillRect(0,0,960,480)
  for(let i=0;i<98;i++){
    const x=(i*173+.4*i*i)%960,y=(i*61)%185
    if(i%12)oval(c,x,y,.7+i%3*.4,.7+i%3*.4,'#e1ffffcc','')
    else glint(c,x,y,5+2*sin(i+t*2))
  }
  const moon=c.createRadialGradient(813,79,31,813,79,89)
  moon.addColorStop(0,'#fff7be73');moon.addColorStop(1,'#fff7be00')
  oval(c,813,79,89,89,moon,'')
  oval(c,813,79,36,36,tint(c,42,106,'#fffdef','#ffe2a9'),'')
  for(const [x,y,r] of [[832,87,8],[823,98,3],[797,66,6]])oval(c,x,y,r,r,'#f6d49573','')

  // The ribbons are deepest above the riders and taper away by the moon.
  for(const side of sides){
    const light=side===1?'#70ffce':'#9cb5ff'
    const hem=(x:number)=>77+sin(x*.006+t*.32)*24+sin(x*.012+t*.45+side*.6)*17+side*14
    for(let j=0;j<10;j++){
      const lift=j*9
      c.beginPath()
      c.moveTo(-60,-20)
      for(let x=-18;x<=1010;x+=14)c.lineTo(x-lift*.35,hem(x)-lift)
      c.lineTo(990,-20);c.closePath()
      c.fillStyle=tint(c,-12,128,light+'00',light+'0d',light+'33')
      c.fill()
    }
    for(let x=0;x<980;x+=11){
      const y=hem(x),h=50+22*sin(x*2.32)
      line(c,[x-h*.36,y-h,x,y],tint(c,y-h,y,light+'00',light+'28'),2+3*abs(sin(x*.03)))
    }
    c.beginPath()
    for(let x=0;x<=970;x+=10)c.lineTo(x,hem(x))
    c.strokeStyle=light+'5c';c.lineWidth=3;c.stroke()
  }
  for(let copy=0;copy<2;copy++){
    place(c,copy*1050-(distance*.064)%1050,0)
    paint(c,'M0 206 L86 159 L129 151 L160 157 L243 202 L302 187 L347 154 L412 145 L518 195 L549 184 L639 209 L761 136 L844 132 L889 155 L914 153 L1050 206 V313 H0Z','#a8c3e4','')
    paint(c,'M0 206 L108 161 L91 176 L137 171 L119 181 L203 206 L294 207 L349 167 L334 184 L399 157 L372 192 L461 223 L561 205 L650 225 L784 148 L763 168 L825 141 L801 164 L894 190 L870 169 L941 185 L930 171 L1050 206 V320 H0Z','#5d7cac','')
    paint(c,'M0 206 L39 215 L174 182 L245 221 L402 230 L526 206 L662 239 L849 156 L895 194 L914 185 L1002 222 L1050 206 V314 H0Z','#375984','')
    paint(c,'M0 206 L39 215 L174 182 L245 221 L181 197 L207 215 L140 200 L80 218 L39 218Z M662 239 L849 156 L895 194 L851 175 L873 196 L826 175 L761 213 L781 192Z','#c6d9f4','')
    c.restore()
  }
  for(let copy=0;copy<2;copy++){
    place(c,copy*1040-(distance*.23)%1040,0)
    paint(c,'M0 248 Q100 262 310 245 T646 249 Q771 274 875 247 Q927 238 1040 248 V340 H0Z','#90afd6','')
    paint(c,'M0 279 Q120 235 314 275 Q460 306 688 255 Q881 214 1040 279 V379 H0Z','#e6f4fe','')
    paint(c,'M0 279 Q130 247 314 284 L445 297 L239 290 Q143 259 0 279Z M544 286 Q769 206 1037 275 L739 256Z','#c3d5ec','')
    c.restore()
  }
  c.fillStyle=tint(c,309,480,'#e6f4fe','#c8e9ff','#95c7ec');c.fillRect(0,309,960,171)
  for(let i=0;i<34;i++){
    const x=(i*211-distance*.66%1100+1100)%1100-30,y=283+(i*31)%65
    oval(c,x,y,8+i%9*3,2,i%3?'#a3bfdf':'#fff','')
  }
  // Two pennants flank the flake. The short stakes fold into the snow
  // when the runners approach, leaving clear space under the sled.
  for(let i=0;i<heights.length;i++){
    const x=headlamp+span*(i+.5)-distance
    if(x<60||x>1110)continue
    const clear=ease((x-60)/150)
    c.save();c.globalAlpha=clear
    line(c,[x-130,404,x,413,x+130,404],'#649cd2',6)
    for(const side of sides){
      const px=x+side*130
      const h=ease((px-390)/120)
      place(c,px,404)
      c.scale(-side,1)
      oval(c,0,0,28,6,'#7da3cf','')
      c.scale(1,(.45+.55*h)*clear)
      line(c,[0,0,0,-110],ink,9);line(c,[0,-2,0,-109],cream,4)
      oval(c,0,-110,7,7,gold,ink,3)
      if(i===heights.length-1){
        for(let a=0;a<5;a++)for(let b=0;b<3;b++)
          box(c,2+a*13,b*13-100,13,13,0,(a+b)%2?ink:'#fff','')
      }else{
        paint(c,'M2 -100 L62 -90 L49 -76 L62 -60 L2 -66Z',i%2?'#ed3c3d':'#2674ca')
        line(c,[16,-92,30,-81,16,-72],cream,6)
      }
      c.restore()
    }
    c.restore()
  }
  for(const y of [376,387]){
    const end=sledX-distance%span
    line(c,[end-231,y,end+45,y],'#6d97c9',5)
    line(c,[end-231,y+3,end+45,y+3],'#f7fbff',3)
  }
  for(let i=0;i<65;i++){
    const x=(i*167-distance%1160+1160)%1160-120,y=410+(i*47)%72
    if(i%11===0)glint(c,x,y,8+3*sin(t*2+i),'white')
    else line(c,[x,y,x+18+i%4*12,y-1],i%3?'#e7f7ffb0':'#7fb3e588',2+i%4)
  }
}

function snowflake(c:Pen,x:number,y:number,t:number){
  place(c,x,y,1+.06*sin(4*t),.09*sin(3*t))
  const glow=c.createRadialGradient(0,0,20,0,0,85)
  glow.addColorStop(0,'#86fff9dd');glow.addColorStop(1,'#58faff00')
  oval(c,0,0,85,85,glow,'')
  for(const [color,width] of [[ink,12],['#fff',7],['#80f5fb',3]] as const){
    for(let i=0;i<6;i++){
      line(c,[0,0,0,-41],color,width)
      line(c,[-10,-32,0,-23,10,-32],color,width)
      c.rotate(PI/3)
    }
  }
  oval(c,0,0,14,14,gold,ink,3)
  glint(c,0,0,12)
  c.restore()
}
function rider(c:Pen,x:number,y:number,child:boolean,tilt:number,cheer:boolean){
  const jacket=child?'#187baf':'#eb4138',trim=child?gold:cream
  place(c,x,y,child?.81:1,tilt)
  paint(c,'M-33 9 Q-34 -41 -8 -53 Q17 -63 23 -30 L21 4Z',jacket,ink,4)
  paint(c,'M-28 -29 L-10 -15 L-26 -20Z',trim,'')
  line(c,[-8,0,21,4,32,31],'#162b4b',20)
  line(c,[22,31,42,31],ink,13)
  line(c,[28,36,43,36],'#8099b5',3)
  if(child&&cheer){
    line(c,[-17,-33,-52,-46,-59,-76],ink,26)
    line(c,[-17,-33,-52,-46,-59,-76],jacket,17)
    oval(c,-60,-83,13,15,trim,ink,4)
    glint(c,-80,-101,13)
  }
  const handle=child?42:58
  line(c,[-3,-36,18,-14,handle,-29],ink,24)
  line(c,[-3,-36,18,-14,handle,-29],jacket,16)
  line(c,[22,-17,27,-19],trim,15)
  oval(c,handle,-29,9,9,'#253d5a',ink,3)
  place(c,4,-67,1,-tilt*.5)
  oval(c,0,0,34,33,trim,ink,4)
  paint(c,'M-28 -16 Q-14 -35 11 -28 L21 -20 L8 -20 Q-13 -29 -28 -16Z',child?'#fff9b4':'#ef5143','')
  paint(c,'M-25 11 Q-24 -3 -15 -14 Q13 -25 33 -15 Q46 1 35 17 Q5 31 -25 11Z',
    tint(c,-18,19,'#427fa4','#11324e'),ink,4)
  paint(c,'M-5 -8 Q10 -17 29 -10 Q35 -2 30 9 Q10 20 -4 10 Q-9 3 -5 -8Z','#ffca9d',ink,2.5)
  if(child) {
    // Aron's brows and one end of his blond wave show inside the helmet.
    paint(c,'M21 -10 Q27 -13 31 -8 L31 -2 L27 -8Z','#e0b656','')
    for(const a of [6,23])line(c,[a-3.4,-6.2,a+3,-7.2],'#a07030',1.9)
    for(const a of [6,23]){
      oval(c,a,-.4,3.6,3.4,'#3d8fd6',ink,1.3)
      oval(c,a,-.1,1.6,1.8,ink,'')
      oval(c,a-1.1,-1.6,.95,.95,cream,'')
    }
    if(cheer) {
      paint(c,'M7 4 Q15 6 23 4 Q16 22 7 4Z','#942d39',ink,1.2)
      // One neat row of small upper teeth.
      box(c,10.2,5.4,9.6,1.2,.5,'#fffaf1','')
      oval(c,15,11,2.7,1.1,'#fe8082','')
    } else line(c,[9,6.2,12,8,16,8,22,5],'#b8605a',1.7)
  } else {
    // Keep the brows clear of the rim of Afi's helmet.
    paint(c,'M-5 -8 Q10 -17 29 -10 L30 -6 L27 -10 Q20 -8 11 -11 L1 -8 L-2 -1 L-6 0Z','#593923','')
    paint(c,'M-5 -6 L1 -9 L-2 -3 L-2 1 L-6 0Z','#8b6547','')
    for(const a of [6,24])line(c,[a-3,-6.5,a,-7.7,a+3,-6.5],'#674026',1.8)
    line(c,[1,2,3,3,5,3],'#b16a49',1)
    line(c,[25,3,27,3,29,2],'#b16a49',1)
    for(const a of [6,24])oval(c,a,-1,2.7,4.5,ink,'')
    if(cheer)paint(c,'M7 5 Q15 7 23 4 Q17 21 7 5Z','#d83739',ink,2)
    else paint(c,'M10 6 Q14 12 20 5','',ink,2)
  }
  if(!child)oval(c,0,6,4,2.3,'#fc8079','')
  oval(c,-23,-1,8.5,8.5,jacket,ink,3)
  oval(c,-23,-1,3,3,cream,'')
  paint(c,'M-7 -17 L4 -26 Q30 -26 42 -18 L41 -15Z',child?'#ee822b':'#ec4235',ink,3)
  c.restore()
  c.restore()
}

function sled(c:Pen,x:number,y:number,distance:number,running:boolean,tilt:number,kick:number,cheer:boolean){
  place(c,x,y,1.11,tilt)
  const scarlet='#ed3c3d'
  // The track and ski share one contact plane. Rollers turn with distance.
  box(c,-123,-46,148,46,23,'#182540',ink,5)
  for(let j=0;j<5;j++){
    place(c,j*26-100,-22,1,distance/15)
    oval(c,0,0,13,13,'#7694a9',ink,3)
    line(c,[-8,0,8,0],'#aec8d4',4)
    oval(c,0,0,5.7,5.7,scarlet,ink,2)
    c.restore()
  }
  for(let j=0;j<9;j++){
    const x=-105+((j*13-distance%117)+117)%117
    line(c,[x,-3,x+6,-3],'#4d657c',3)
  }
  line(c,[37,-40,79,-8,96,-37],ink,9)
  line(c,[70,-40,83,-8],'#617691',10)
  for(let i=0;i<5;i++)line(c,[65+i*3,-36+i*6,78+i*3,-42+i*6],gold,3)
  paint(c,'M39 -7 H116 Q139 -6 149 -24 Q147 1 114 0 H40Z','#324664',ink,4)
  paint(c,'M93 -9 Q115 -42 142 -19','',scarlet,5)
  box(c,-128,-67,163,22,9,scarlet,ink,5)
  box(c,-120,-88,145,24,12,'#25405a',ink,4)
  box(c,-122,-112,12,40,6,scarlet,ink,4)
  rider(c,-76,-82,true,tilt*.47,cheer)
  rider(c,-12,-78,false,.06+tilt*.3,cheer)
  line(c,[-65,-38,33,-38],ink,12)
  line(c,[-65,-39,33,-39],'#b5d0d7',4)
  paint(c,'M66 -78 L46 -120 Q66 -115 86 -83Z','#4298b8',ink,4)
  paint(c,'M-2 -62 L48 -98 Q87 -100 120 -57 Q118 -41 103 -39 L40 -33 L14 -38Z',tint(c,-93,-35,'#ff6553',scarlet,'#a72039'),ink,5)
  paint(c,'M6 -59 L45 -85 L85 -86 L77 -81 L49 -78 L17 -53Z',cream,'')
  line(c,[19,-47,53,-72,68,-74],gold,3)
  for(let j=0;j<3;j++)line(c,[52+j*9,-53,60+j*9,-63],ink,4)
  paint(c,'M88 -81 Q109 -76 117 -60 L95 -64Z','#ffef93',ink,3)
  glint(c,108,-69,9+5*kick,'#fff9e1')
  if(running){
    for(let j=0;j<24;j++){
      const q=(distance*.003+j*.618)%1
      const drift=165*q*(1+kick)
      oval(c,-122-drift,-13-63*q*sin(j*7.32)-18*sin(q*PI),2+6*(1-q),2+5*(1-q),j%3?'#fff':'#8deafa','')
    }
  }
  c.restore()
}
