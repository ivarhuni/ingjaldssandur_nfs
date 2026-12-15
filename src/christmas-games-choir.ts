import type { ChristmasActivity } from './christmas-games'

type Paint=string|CanvasGradient
const ink='#172036', cream='#fffbde', gold='#ffc35b'
const tau=Math.PI*2
const paths=new Map<string,Path2D>()

// The two finales share a small set of printing primitives. Only the fixed
// cut-paper silhouettes are cached. Moving ribbons and faces use live paths.
export function christmasInk(c:CanvasRenderingContext2D) {
  const shape=(d:string)=>{
    let p=paths.get(d)
    if(!p){p=new Path2D(d);paths.set(d,p)}
    return p
  }
  function cut(paint:Paint,d:string,width=0,edge:Paint=ink) {
    const p=shape(d)
    c.fillStyle=paint
    c.fill(p)
    if(width){c.lineWidth=width;c.strokeStyle=edge;c.stroke(p)}
  }
  function line(paint:Paint,width:number,d:string) {
    c.strokeStyle=paint
    c.lineWidth=width
    c.stroke(shape(d))
  }
  function oval(paint:Paint,x:number,y:number,w:number,h=w,rotation=0) {
    c.fillStyle=paint
    c.beginPath()
    c.ellipse(x,y,w,h,rotation,0,tau)
    c.fill()
  }
  function gradient(y:number,end:number,...colors:string[]) {
    const paint=c.createLinearGradient(0,y,0,end)
    colors.forEach((color,i)=>paint.addColorStop(i/(colors.length-1),color))
    return paint
  }
  function glow(color:string,x:number,y:number,radius:number) {
    const paint=c.createRadialGradient(x,y,0,x,y,radius)
    paint.addColorStop(0,color)
    paint.addColorStop(1,color.slice(0,7)+'00')
    oval(paint,x,y,radius)
  }
  function star(paint:Paint,x:number,y:number,r:number,rotation=0,n=4,ratio=.32) {
    c.fillStyle=paint
    c.beginPath()
    for(let i=0;i<n*2;i++){
      const a=rotation+i*Math.PI/n,rad=i%2?r*ratio:r
      c.lineTo(x+Math.sin(a)*rad,y-Math.cos(a)*rad)
    }
    c.closePath()
    c.fill()
  }
  return {c,shape,cut,line,oval,gradient,glow,star}
}

type Art=ReturnType<typeof christmasInk>
const voices=[
  {wool:'#fff5d8',edge:'#d29868',face:'#935140',muzzle:'#f9c78e',scarf:'#3fd8d6',shade:'#147e98'},
  {wool:'#41526a',edge:'#243149',face:'#263047',muzzle:'#768097',scarf:'#ff6249',shade:'#ac2744'},
  {wool:'#fff9e9',edge:'#cbad9b',face:'#eee1bb',muzzle:'#e79f84',scarf:'#ffc044',shade:'#d56b30'},
  {wool:'#da9663',edge:'#885041',face:'#5b3841',muzzle:'#dc8064',scarf:'#c09bff',shade:'#8051b2'},
]
const singers=[0,1,2,3,1,0,2,3]
const pitches=[0,2,4,7,6,5,4,7]
const place=(slot:number)=>151+slot*233

function stage(a:Art,time:number,round:number,seed:number) {
  const {c,cut,line,oval,gradient,glow,star}=a
  c.fillStyle=gradient(0,470,'#171835','#572b42','#9a473b')
  c.fillRect(0,0,1000,600)
  // The farm shed becomes a stage. Frost in each arch picks up a different
  // part of the ridge, with drifting snow on the far side of the glass.
  for(let i=0;i<4;i++) {
    c.save()
    c.translate(place(i),0)
    const arch='M-104 413V230C-104 85 104 85 104 230V413Z'
    cut(gradient(135,390,'#1a244c','#286482','#81cbcd'),arch,12,'#311f37')
    c.save()
    c.clip(a.shape(arch))
    for(let k=0;k<24;k++)oval('#d2f8ffb0',((k*47+7*i+seed)%225)-110,124+(k*61+19*i+time*(10+k%4))%245,1+k%3*.36)
    c.translate(0,(i%2)*26)
    cut('#a1dbe2','M-118 254L-70 216L-35 208L-22 193L10 195L60 228L98 221L118 205V357H-118Z')
    cut('#386186','M-118 261L-68 221L-39 214L-58 245L-5 202L26 231L21 210L78 252L116 218V408H-116Z')
    cut('#234365','M-112 251Q-29 307 113 246V412H-112Z')
    c.restore()
    line('#132443',7,'M0 124V398M-105 228H105M-97 227Q0 54 97 227')
    c.restore()
  }
  cut(gradient(0,130,'#2b1732','#6d2137','#361e37'),'M0 0H1000V105Q862 150 754 89Q638 156 500 101Q364 156 246 89Q116 150 0 105Z')
  line('#cf8444',4,'M0 95Q114 140 246 79Q364 146 500 91Q638 146 754 79Q862 140 1000 95')
  for(let i=0;i<24;i++) {
    const x=17+i*42,y=86+24*Math.abs(Math.sin(x*Math.PI/249))
    const lit=i<round*3
    const tint=lit?voices[(i+seed)%4].scarf:gold
    glow(tint+(lit?'98':'41'),x,y,lit?32:19)
    oval(tint,x,y,6,8)
    oval(cream,x-1,y-2,2,3)
  }
  for(const s of [1,-1]) {
    c.save()
    c.translate(s===1?0:1000,0)
    c.scale(s,1)
    cut('#8e2341','M0 0H112Q87 176 31 261Q55 323 75 452H0Z',5,'#532239')
    cut('#c94445','M0 4H78Q57 174 22 254Q39 138 0 119ZM6 284Q43 332 44 438L4 395Z')
    line(gold,10,'M0 258L34 249M5 271L34 263')
    star(gold,27,263,18,0,5,.52)
    c.restore()
  }
  c.fillStyle=gradient(391,556,'#b75e46','#723442','#381e3a')
  c.fillRect(0,391,1000,209)
  line('#ef9b5e',5,'M0 392H1000M0 484H1000')
  for(let x=-5;x<=5;x++){
    c.save()
    c.translate(500+x*110,391)
    c.transform(1,0,.082*x,1,0,0)
    line('#5f30418c',3,'M0 0V94')
    c.restore()
  }
}

function sheep(a:Art,id:number,time:number,active:boolean,hit:number,joined:boolean,finale:boolean){
  const {c,cut,oval,line,star,glow}=a
  const {wool,edge,face,muzzle,scarf,shade}=voices[id]
  const pulse=Math.sin(time*3.9+id*1.71)
  const song=hit>0 && (active||finale)
  const lift=song&&time?Math.sin(Math.PI*hit)**2:0
  const open=!song?0:!time?.82:Math.min(1,5*hit,5*(1-hit))*(.83+.17*Math.cos(hit*18))
  const dance=joined?pulse*4:0
  const wink=Math.sin(time*2.42+id*2.6)>.981
  const jump=lift*(active?47:31)
  oval('#301b345f',0,461,83-jump*.36,11-jump*.09)
  c.save()
  c.translate(0,396-jump)
  for(const s of [-1,1]){
    c.save()
    c.translate(s*41,31)
    c.rotate(s*lift*-.54)
    oval(face,0,14,14,23)
    oval(ink,0,27,17,10)
    oval('#ffffff51',-4,24,5,2)
    c.restore()
  }
  const fluff='M-72 6C-96-15-79-41-55-41C-51-62-18-66-3-55C21-70 47-58 51-43C86-43 93-12 74 3C92 26 64 54 44 44C35 65 7 63-4 54C-25 67-48 58-51 44C-77 52-92 24-72 6Z'
  cut(edge,fluff,5)
  c.save()
  c.translate(0,-8+dance*.35)
  cut(wool,fluff)
  c.restore()
  for(const s of [-1,1]) {
    c.save()
    c.translate(s*60,-14)
    c.rotate(-s*(.12+.45*lift+.14*pulse))
    oval(edge,s*11,10,16,24,-s*.55)
    oval(face,s*24,23,15,21,-s*.72)
    oval(ink,s*33,31,13,11)
    c.restore()
  }
  c.save()
  c.translate(dance,-64+pulse*(active?4:2))
  c.rotate((active?.05:.024)*pulse+lift*(id%2?.12:-.12))
  // A swinging knitted tail, finished with a tiny fringe.
  c.save()
  c.translate(29,34)
  c.rotate(-.26-.16*pulse-lift*.62)
  cut(shade,'M-13 0H15L21 65H-9Z',4)
  cut(scarf,'M-11 1H12L16 61H-7Z')
  line(cream,4,'M-6 38L15 36M-5 48L16 46M-6 66L-6 73M3 66L3 74M13 66L14 72')
  c.restore()
  cut(shade,'M-66 16Q-10 38 64 15L64 47Q-3 78-65 47Z',5)
  cut(scarf,'M-65 17Q0 41 63 14L62 38Q0 62-64 40Z')
  for(let i=-2;i<=2;i++)star(cream,i*22,46-i*i*1.61,6,0,4,.52)
  if(joined||song){
    glow('#ffcf6d94',0,59,34)
    oval('#6e3d35',0,58,13)
    oval(gold,0,57,11)
    star(cream,0,56,8)
  }
  for(const s of [-1,1]){
    c.save()
    c.scale(s,1)
    c.translate(45,-10)
    c.rotate(.2+pulse*.11-lift*.67)
    cut(face,'M0-9Q27-25 56-6Q49 23 15 19Q4 19-3 4Z',5)
    cut('#f58f82','M9 1Q29-10 48-3Q31 15 13 11Z')
    c.restore()
  }
  cut(face,'M-62-28C-79 5-52 48 0 48C48 48 83 5 62-29C54-50-52-56-62-28Z',5)
  if(id===2)cut('#9f5a42','M-55-29Q-33-46-14-31Q-4-1-22 14Q-44 20-53-1Z')
  if(id===3)cut('#f4ce9f','M-12-37Q-4-4-16 12H12Q2-6 17-32Z')
  for(const s of [-1,1]){
    oval('#f5907c',s*45,11,10,6)
    if(song||wink) {
      c.save()
      c.translate(29*s,-4)
      line(id===1?cream:ink,5,'M-9 3Q-1-10 9 3')
      c.restore()
    } else {
      oval(ink,s*29,-4,12,15)
      oval(cream,s*29,-5,10,12)
      oval(ink,s*29+Math.sin(time+id)*2,-7,7.5,10)
      oval('#ffffff',s*29-1,-11,2.9)
    }
  }
  oval(muzzle,0,24,34,20)
  cut(ink,'M-10 14Q-9 9-1 11Q12 8 10 14Q7 21 0 22Q-9 20-10 14Z')
  if(song){
    oval('#3f1933',0,30+open*5,7+open*5,4+open*12)
    oval('#ff8881',0,32+open*13,4+open*3,1+open*3)
  } else line(ink,3,'M0 21V27Q-8 34-15 27M0 27Q8 34 15 27')
  cut(edge,'M-65-22Q-82-40-57-50Q-56-70-27-65Q-6-88 17-69Q43-79 53-54Q87-48 65-22Q48-10 33-20Q14-11 0-22Q-25-9-39-20Q-50-12-65-22Z',5)
  cut(wool,'M-65-29Q-78-43-54-50Q-51-71-27-62Q-5-85 15-66Q41-76 51-51Q87-42 61-26Q41-20 34-29Q12-15 1-28Q-24-16-41-29Q-50-21-65-29Z')
  line(edge,3,'M-20-42Q-13-58 3-49Q13-37 0-36Q-6-35-6-40')
  if(id===1||id===3){
    c.save()
    c.translate(0,-47)
    c.rotate(.12*pulse)
    cut(shade,'M-53-3Q-39-57 0-52Q48-51 52-4Z',5)
    cut(scarf,'M-49-5Q-38-53 0-50Q25-47 35-3Z')
    line(cream,4,'M-41-23L-26-32L-10-22L6-33L22-22L34-30L44-23')
    cut(cream,'M-55-13Q-6-20 52-14L56 4Q5-2-58 5Z',4)
    oval(ink,4*pulse,-52,14)
    oval(cream,4*pulse,-54,12)
    c.restore()
  } else {
    c.save()
    c.translate(id===0?-43:42,-48)
    c.rotate(pulse*.15)
    cut(scarf,'M-2 0Q-28-28-27-3Q-30 19-1 7Q31 22 26-6Q24-24-2 0',4)
    oval(gold,0,3,8)
    c.restore()
  }
  c.restore()
  c.restore()
}

function note(a:Art,x:number,y:number,size:number,color:string) {
  const {c,cut,oval}=a
  c.save()
  c.translate(x,y)
  c.scale(size,size)
  cut(color,'M2-19H8C8-12 22-14 17 1Q13-6 8-6V11H2Z',2)
  oval(ink,-2,10,12,8,-.45)
  oval(color,-2,10,10,6,-.45)
  c.restore()
}

export const christmasChoir:ChristmasActivity['draw']=(ctx,time,round,phase,hit,seed=0)=>{
  const a=christmasInk(ctx)
  const {c,oval,cut,star,glow,gradient}=a
  c.save()
  c.lineJoin=c.lineCap='round'
  const shift=(seed>>>0)%4
  const success=hit>0
  stage(a,time,round+Number(success),shift)
  const singer=singers[round],slot=(singer+shift)%4
  const x=place(slot),y=170-4*pitches[round]
  const ready=phase>=.38&&phase<=.62
  c.save()
  c.translate(x,y)
  cut(gradient(0,290,'#ffedaa27','#ffce6e62'),'M-17 0L-115 300Q0 333 115 300L17 0Z')
  c.restore()
  oval('#ffcb694d',x,454,114,20)
  for(let i=0;i<4;i++) {
    const id=(i+4-shift)%4
    c.save()
    c.translate(place(i),0)
    sheep(a,id,time,id===singer,hit,singers.indexOf(id)<round,round===7)
    c.restore()
  }
  // One note drops into the conductor's ring. At the downbeat it hangs
  // there for exactly the same interval that the input handler accepts.
  if(!success){
    const t=Math.max(0,Math.abs(phase-.5)-.12)/.38
    const nx=x+Math.sign(phase-.5)*t*105,ny=y-(y-137)*t*t
    glow(ready?'#fff0a3e6':'#ffbc6780',x,y,72)
    oval(ink,x,y,38)
    oval(ready?cream:gold,x,y,34)
    oval(ready?'#a13339':'#2f3657',x,y,28)
    c.save()
    c.translate(x,y+42)
    cut(gold,'M-13-9L0 4L13-9Z',3)
    c.restore()
    if(ready)for(let i=0;i<6;i++){
      const turn=i*tau/6+.15*Math.sin(time*2)
      star(cream,x+Math.cos(turn)*49,y+Math.sin(turn)*48,5+2*Math.sin(time*5+i))
    }
    note(a,nx,ny,ready?1.21:1.04,ready?cream:gold)
  } else {
    // A stopped scene clock swaps jumping and flying notes for a held pose.
    const beat=time?hit:.5
    for(let i=0;i<(round===7?4:1);i++) {
      const center=round===7?place(i):x
      const arc=Math.sin(beat*Math.PI)
      for(let j=-2;j<=2;j++) {
        const px=center+j*(17+29*beat),py=224-beat*(132-j*j*15)-arc*37
        if(j%2)note(a,px,py,arc*.89,cream)
        else star(gold,px,py,arc*(j?13:27),beat*2,5,.49)
      }
    }
  }
  c.restore()
}
