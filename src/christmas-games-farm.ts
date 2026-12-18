import { tr } from './i18n'
import { christmasRounds, type ChristmasActivity } from './christmas-games'

type Brush=CanvasRenderingContext2D
type Paint=string|CanvasGradient
const midnight='#0c213f',ice='#b6eafa',snow='#fffdf1',gold='#ffcc52'
const hues=['#ff5445','#49edb7','#ffcc42','#ff83ca','#5bcaff','#b890ff','#ff873b','#65ffeb']
const tau=2*Math.PI
const clamp=(x:number)=>Math.max(0,Math.min(x,1))

function path(c:Brush,color:Paint,d:string,edge?:string,w=3) {
  const p=new Path2D(d)
  c.fillStyle=color;c.fill(p)
  if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(p)}
}
function stroke(c:Brush,color:string,w:number,d:string) {
  c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(d))
}
function oval(c:Brush,x:number,y:number,rx:number,ry:number,color:Paint) {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=color;c.fill()
}
function box(c:Brush,x:number,y:number,w:number,h:number,r:number,color:Paint) {
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()
}
function glow(c:Brush,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+'df');g.addColorStop(.36,color+'69');g.addColorStop(1,color+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function star(c:Brush,x:number,y:number,r:number,color:string) {
  c.beginPath()
  for(let i=0;i<8;i++) {
    const a=i*tau/8,d=i%2?r*.27:r
    c.lineTo(x+d*Math.cos(a),y+d*Math.sin(a))
  }
  c.closePath();c.fillStyle=color;c.fill()
}
function flakes(c:Brush,t:number,seed:number) {
  for(let i=0;i<70;i++) {
    const y=(i*127+t*(9+i%5*6))%610-5
    const x=(i*317+seed%100+Math.sin(i+t*.75)*14+1000)%1000
    oval(c,x,y,1+i%3,1+i%3,i%3?'#fafdffb0':'#ffffff57')
  }
}
function sky(c:Brush,t:number,pink:boolean) {
  c.lineJoin=c.lineCap='round'
  const g=c.createLinearGradient(0,0,0,470)
  g.addColorStop(0,pink?'#230f48':'#071941')
  g.addColorStop(.43,pink?'#883770':'#176398')
  g.addColorStop(.81,pink?'#ffc674':'#5ce9d2')
  g.addColorStop(1,'#d7fbef')
  c.fillStyle=g;c.fillRect(0,0,1000,600)
  // Broad, slowly moving winter light behind the ridges.
  const ribbon=c.createLinearGradient(0,35,0,256)
  ribbon.addColorStop(0,'#73ffbc00');ribbon.addColorStop(.62,pink?'#ff93432f':'#59f8a97a');ribbon.addColorStop(1,'#80fff900')
  c.save();c.translate(0,Math.sin(t*.3)*11)
  path(c,ribbon,'M0 10H1000V100C755 265 723 81 488 154S123 290 0 236Z')
  path(c,ribbon,'M0 0H1000V68C810 180 773 66 537 115S225 254 0 130Z')
  c.restore()
  glow(c,815,142,97,pink?'#ffba53':'#89d8ff')
  oval(c,815,142,39,39,'#fff6ce')
  for(let i=0;i<33;i++)star(c,(i*431)%1000,35+i*197%173,1+(i%4)*1.4+Math.sin(i+t*2),'#fff8d8')
  path(c,pink?'#816692':'#6497ce','M0 294 177 201 255 261 305 209 396 256 529 190 714 279 810 205 1000 274V460H0Z')
  path(c,'#cee1ff','M120 231 177 201 255 261 178 221 170 241 158 228ZM411 249 529 190 626 236 533 206 481 241 492 219Z')
  path(c,pink?'#523e74':'#214f82','M0 165 101 198 163 275 269 306 395 380 648 359 744 298 797 281 913 179 1000 146V505H0Z')
  path(c,pink?'#bc9acd':'#97c8ea','M0 165 101 198 163 275 101 225 114 252 62 211 0 188ZM1000 146 913 179 797 281 907 207 887 243 942 194 1000 168Z')
  path(c,pink?'#3e3564':'#18406a','M0 280 107 334 460 423 926 289 1000 253V507H0Z')
  path(c,ice,'M0 333Q157 394 364 354T754 372Q897 394 1000 321V600H0Z')
  path(c,'#f1fbff','M0 366Q344 412 538 386T1000 358V600H0Z')
  path(c,pink?'#c3bfe3':'#a3c9ec','M0 429Q234 392 500 441T1000 396V600H0Z')
  path(c,'#e1f3ff','M0 488Q192 440 531 464T1000 444V600H0Z')
}

function windowLight(c:Brush,x:number,y:number,w:number,h:number,lit:boolean) {
  if(lit)glow(c,x+w/2,y+h/2,w*1.65,'#ffbd5b')
  box(c,x-4,y-4,w+8,h+8,3,midnight)
  box(c,x,y,w,h,1,lit?'#ffe67b':'#375484')
  box(c,x,y,w,h*.33,1,lit?'#ff9e3d':'#2a4167')
  box(c,x+w*.46,y,3,h,0,'#5a4561')
  box(c,x,y+h*.38,w,3,0,'#5a4561')
  box(c,x-6,y+h+1,w+12,5,2,snow)
}

// These are invented Christmas card views. The long, red-roofed hall has
// its row of eight tall windows. Hraun has a pale wall and a high foundation.
function house(c:Brush,t:number,lit:number,hall=false,order?:number[]) {
  c.save()
  if(hall){c.translate(-60,95);c.scale(.53,.61)}
  oval(c,504,442,352,27,'#779dcc93')
  for(let i=0;i<5;i++) {
    const f=(i*.2+t*.12)%1
    oval(c,677+38*f+8*Math.sin(t+f*5),253-105*f,9+19*f,11+8*f,'#eafaff37')
  }
  box(c,658,233,34,80,2,'#724e69')
  box(c,652,230,45,10,4,snow)
  box(c,224,315,552,122,1,'#b9c9de')
  box(c,224,332,552,82,1,'#faf2da')
  box(c,224,337,552,11,0,'#b9b8c4')
  path(c,'#bc3c42','M201 337 256 254H744L799 337Z','#421d41',5)
  for(let i=0;i<18;i++)stroke(c,'#ee6957',3,`M${264+i*27} 260l${i*4-33} 68`)
  path(c,'#ffe1ee','M194 338 246 250Q261 239 289 247H713Q748 242 757 253L801 334 741 283 688 274 670 282 617 272 468 277 362 268 266 281Z')
  path(c,snow,'M191 334 249 247H745L792 316 731 262Q617 273 563 260L264 271Z')
  box(c,194,332,611,10,5,'#6b354b')
  if(!hall) {
    path(c,'#f1e5d8','M432 332 500 269 568 332V434H432Z',midnight,3)
    stroke(c,'#c43b41',12,'M423 333 500 261 577 333')
    stroke(c,snow,9,'M417 326 500 252 582 326')
    windowLight(c,486,300,28,25,lit===8)
    box(c,469,347,62,86,3,'#105364')
    box(c,477,355,46,68,2,'#187782')
    oval(c,515,399,4,4,gold)
    oval(c,500,371,15,15,'#0e5447')
    oval(c,500,371,8,8,'#217c7f')
    path(c,'#ee3d43','M488 352 500 359 512 352 511 366 500 362 489 366Z')
    box(c,454,428,92,12,3,'#779abe')
    box(c,443,437,114,9,3,'#93bbd7')
  }
  for(let i=0;i<8;i++){
    const x=hall?250+i*65:243+i*45+(i>=4?151:0)
    windowLight(c,x,357,hall?41:29,hall?62:43,(order?order.indexOf(i):i)<lit)
  }
  c.restore()
}
function burst(c:Brush,x:number,y:number,hit:number,hue:string) {
  if(hit<=0||hit>.87)return
  const f=hit/.87
  for(let i=0;i<14;i++) {
    const angle=tau*i/14,d=(40+i%3*22)*(1.8*f-f*f+.55)
    star(c,x+Math.cos(angle)*d,y+Math.sin(angle)*d+f*f*30,(1-f)*(8+i%3*4),i%2?snow:hue)
  }
}
function ring(c:Brush,x:number,y:number,r:number,time:number,ready:boolean) {
  const color=ready?'#ffdc57':snow
  if(ready)glow(c,x,y,r*1.9,'#ffbc4c')
  c.save();c.beginPath();c.arc(x,y,r+2*Math.sin(time*4),0,tau)
  c.lineWidth=6;c.strokeStyle=ready?'#854917':midnight;c.stroke()
  c.setLineDash(ready?[]:[10,9]);c.lineDashOffset=-time*22
  c.lineWidth=4;c.strokeStyle=color;c.stroke();c.restore()
}
function bulb(c:Brush,x:number,y:number,r:number,hue:string,lit:boolean) {
  c.save();c.translate(x,y);c.scale(r/28,r/28)
  if(lit)glow(c,0,0,79,hue)
  box(c,-11,-37,22,25,6,midnight)
  box(c,-8,-33,16,4,2,gold)
  oval(c,0,0,29,30,midnight)
  oval(c,0,0,26,27,hue)
  if(lit)oval(c,-1,-4,23,21,'#ffffce97')
  oval(c,-11,-14,7,5,snow)
  oval(c,-10,0,2.8,4.5,midnight);oval(c,10,0,2.8,4.5,midnight)
  stroke(c,midnight,2.8,'M-5 6Q0 13 5 6')
  c.restore()
}
const wireY=(x:number)=>90+78*Math.sin(x*Math.PI/1000)
// The lights run one way along the roof line, every time.
const leftToRight=[0,1,2,3,4,5,6,7]

// The dog's ears follow the passing lamp. Each new light earns a hop,
// with two extra tail wags when the whole farmhouse is awake.
function sheepdog(c:Brush,time:number,phase:number,hit:number,round:number) {
  const fur='#e2863b',cream='#fff0cd',scarf='#00a9a9'
  const jump=Math.max(0,Math.sin(hit*tau*(round===7?3:1.5)))
  const wag=Math.sin(time*(round===7?13:8))*.24
  c.save();c.translate(122,438)
  oval(c,0,2,79,12,'#5082b982')
  c.translate(0,-jump*20)
  c.save();c.translate(-25,-24);c.rotate(wag)
  path(c,fur,'M5-25C-35-27-39-3-54-44C-74-89-104-33-64-7Q-27 17 0-3Z',midnight,4)
  path(c,cream,'M-56-44C-71-80-94-44-69-15L-72-28-60-22Z')
  c.restore()
  path(c,fur,'M-21-78Q-45-65-44-24Q-68-1-46 1H48Q60-6 42-18L26-71Z',midnight,4)
  path(c,cream,'M-20-56Q-26-25 2-13Q21-16 25-60Z')
  for(const x of [-18,23]){
    oval(c,x,-6,16,9,midnight);oval(c,x,-6,13,6,cream)
  }
  c.save();c.translate(0,-70);c.rotate(.1*Math.sin(phase*tau)+wag*.23)
  path(c,scarf,'M-35-2Q-73-2-75 31L-39 19Q-44 37-64 42L-35 46-16 4Z',midnight,4)
  box(c,-44,-9,86,20,10,midnight);box(c,-41,-7,80,16,8,scarf)
  stroke(c,ice,3,'M-34 2Q-4 10 29 3')
  path(c,fur,'M-49-31-51-82Q-50-96-19-63Q0-70 19-62Q46-94 47-77L45-35Q65-10 38-5Q1 8-36-6Q-57-14-49-31Z',midnight,4.8)
  path(c,'#a24535','M-42-49-45-76-26-59ZM25-59 41-75 38-49Z')
  path(c,cream,'M-43-23Q-19-14-4-52Q-1-65 4-62Q6-25 43-32Q61-16 35-8Q-10 7-43-23Z')
  for(const sign of [-1,1]) {
    const x=sign*23+4
    oval(c,x,-37,10,12,snow)
    oval(c,x+2,-38,8,10,midnight)
    oval(c,x+3,-43,3,3,snow)
    oval(c,x,-23,7,3.6,'#fa8d77')
  }
  path(c,midnight,'M-5-33Q3-39 14-35Q19-28 5-24Q-1-25-5-33Z')
  path(c,'#fe7973','M0-18Q4 1 14-20Z',midnight,2.6)
  stroke(c,midnight,3,'M-7-21Q-1-14 5-24Q12-15 19-24')
  c.restore();c.restore()
}

function lights(c:Brush,time:number,round:number,phase:number,hit:number,seed:number) {
  const order=leftToRight
  const xAt=(i:number)=>94+116*order[i]
  const color=(i:number)=>hues[(i+Math.abs(seed%8))%8]
  sky(c,time,false)
  house(c,time,round+Number(hit>.18),false,order)
  sheepdog(c,time,phase,hit,round)
  c.beginPath()
  for(let x=0;x<=1000;x+=5)c.lineTo(x,wireY(x))
  c.strokeStyle=midnight;c.lineWidth=7;c.stroke()
  c.strokeStyle='#93b4cd';c.lineWidth=2;c.stroke()
  for(let i=0;i<8;i++){
    const x=xAt(i),y=wireY(x)
    box(c,x-3,y-2,6,22,3,midnight)
    box(c,x-12,y+12,24,16,5,'#132c48')
    box(c,x-9,y+23,18,4,2,i<=round?gold:'#6a9bb4')
    if(i<round)bulb(c,x,y+51,27,color(i),true)
  }
  const x=xAt(round),y=wireY(x)+51,hue=color(round)
  const travel=clamp((Math.abs(phase-.5)-.12)/.38)
  const gap=hit?0:(1-Math.cos(travel*Math.PI))*.5
  const approach=1-gap
  const px=x+(500-x)*gap, py=y+(439-y)*gap
  if(!hit) {
    c.save();c.setLineDash([2,13]);c.lineDashOffset=time*17
    stroke(c,'#ffffffdf',5,`M500 439 L${x} ${y}`);c.restore()
    ring(c,x,y,42,time,Math.abs(phase-.5)<=.12)
  }
  bulb(c,px,py,40-13*approach+Math.sin(hit*Math.PI)*10,hue,!!hit)
  burst(c,x,y,hit,hue)
  // The mitten opens as the bulb leaves the child's hand.
  c.save();c.translate(500,474+Math.min(1,approach*3)*154);c.rotate(-.21*gap)
  path(c,'#df3041','M-32 55Q-46 31-47 2Q-48-18-32-11L-17 5Q43-26 52-2Q65 22 29 52Z',midnight,5)
  stroke(c,gold,5,'M-20 31l9-8 9 8 9-8 9 8 9-8')
  box(c,-38,42,76,23,7,snow)
  c.restore()
  flakes(c,time,seed)
  if(round===7&&hit>.22)for(let i=0;i<8;i++)star(c,xAt(i),wireY(xAt(i))+43,16*Math.sin(Math.PI*hit),snow)
}

function present(c:Brush,x:number,y:number,scale:number,hue:string,tilt=0) {
  c.save();c.translate(x,y);c.rotate(tilt);c.scale(scale,scale)
  const ribbon=hue==='#ffcc42'||hue==='#ff873b'?'#c9335b':gold
  box(c,-38,-24,76,57,6,midnight);box(c,-34,-20,68,49,4,hue)
  box(c,-34,-19,68,13,2,'#6323435c')
  for(const side of [-1,1]) {
    c.save();c.scale(side,1)
    path(c,ribbon,'M0-29Q-1-52 18-54Q43-49 24-31L4-25Z',midnight,4)
    stroke(c,'#8f3053',3,'M6-33Q16-46 20-43')
    c.restore()
  }
  for(const i of [-1,1])for(const j of [0,1])star(c,i*22,3+j*17,6,snow)
  box(c,-42,-32,84,19,5,midnight);box(c,-38,-28,76,11,2,hue)
  box(c,-8,-29,16,58,1,ribbon)
  box(c,-1,-25,5,48,2,'#fff3d478')
  c.restore()
}
function sled(c:Brush,x:number,y:number,tilt:number,round:number,seed:number) {
  c.save();c.translate(x,y);c.rotate(tilt)
  oval(c,0,67,208,11,'#4876a54f')
  const runner='M-173 43Q-177 62-150 62H150Q199 63 199 23Q199 5 181 17'
  stroke(c,midnight,15,runner);stroke(c,gold,8,runner)
  stroke(c,midnight,14,'M-97 24l-11 36M91 24l10 36')
  stroke(c,'#dd8235',8,'M-97 24l-11 36M91 24l10 36')
  box(c,-150,-60,300,68,4,'#5c183a')
  for(let i=0;i<round;i++)present(c,-102+i%4*68,-58-(i>=4?60:0),.78,hues[(i+seed)%8])
  // A single curled runner and the candy cane stripe stay recognisable
  // when the sled is full. The presents settle behind the front board.
  path(c,'#cc2443','M-150-30Q-153-72-180-71Q-194-65-192-79Q-178-101-143-85L-107-40H119Q162-38 160-61Q153-76 144-65Q132-77 149-86Q183-93 187-55Q198-1 146 30H-139Z',midnight,6)
  path(c,'#fa4343','M-145-35H124Q162-36 167-50Q168-6 132 12H-137Z')
  stroke(c,gold,7,'M-177-82Q-155-84-147-61L-112-33H119Q162-30 171-61')
  stroke(c,'#ffaaa0',4,'M-137 17H133')
  for(let i=-3;i<=3;i++)star(c,42*i,-7,i%2?10:16,snow)
  c.restore()
}
function snowman(c:Brush,time:number,hit:number) {
  c.save();c.translate(879,371)
  oval(c,0,-4,79,13,'#5684a482')
  for(const side of [-1,1]){
    c.save();c.scale(side,1);c.translate(41,-66)
    c.rotate(Math.sin(time*3)*.12-Math.sin(hit*Math.PI)*.7)
    stroke(c,midnight,8,'M0 0 45-22 62-46M47-24l24-5')
    path(c,'#ed384d','M39-19Q24-28 27-45Q30-59 37-41Q48-75 65-57Q79-40 50-19Z',midnight,4)
    stroke(c,snow,7,'M33-26 48-11')
    c.restore()
  }
  oval(c,0,-50,61,57,midnight);oval(c,0,-50,57,54,ice)
  oval(c,-8,-56,47,46,snow)
  for(const y of [-56,-31])oval(c,-8,y,6,6,midnight)
  path(c,'#f4454e','M14-92Q37-76 25-35L51-31Q59-87 27-99Z',midnight,4)
  stroke(c,gold,6,'M32-45l19 3M35-57l15 3')
  box(c,-49,-106,100,29,14,midnight);box(c,-45,-102,92,21,11,'#ee3957')
  c.translate(0,-132);c.rotate(-.1+Math.sin(time*2)*.06+.13*Math.sin(hit*tau))
  oval(c,0,0,51,47,midnight);oval(c,0,0,47,43,ice);oval(c,-6,-2,40,40,snow)
  for(const side of [-1,1]) {
    oval(c,side*18-7,-3,5,7,midnight)
    oval(c,side*28-4,13,8,4,'#ffa099')
  }
  stroke(c,midnight,3,'M-16 20Q-5 29 9 17')
  path(c,'#ff912e','M-7-2-49 9-8 13Q1 9-7-2Z',midnight,3)
  path(c,'#218997','M-48-21Q-35-84 5-68L45-34 45-17Z',midnight,4)
  stroke(c,ice,5,'M-26-47l6 5 9-6 9 6 9-5 8 6')
  oval(c,13,-65,16,16,midnight);oval(c,13,-65,12,12,snow)
  box(c,-52,-33,103,20,9,midnight);box(c,-48,-30,95,13,8,gold)
  c.restore()
}

function parcelRun(c:Brush,time:number,round:number,phase:number,hit:number,seed:number) {
  sky(c,time,true)
  house(c,time,8,true)
  snowman(c,time,hit)
  const hue=hues[(round+seed)%8]
  // The receiving slot is different for each present. Keep that slot,
  // rather than the whole sleigh, under the ribbon at the middle beat.
  const ribbonX=(i:number)=>500+((i*5+seed)%3-1)*48
  const sleighX=(i:number)=>ribbonX(i)+102-68*(i%4)
  const x=ribbonX(round)
  const side=(round+seed)%2?1:-1
  const travel=clamp((Math.abs(phase-.5)-.12)/.38)
  const offset=Math.sign(phase-.5)*side*275*(1-Math.cos(travel*Math.PI))*.5
  const away=round<7?.5-.5*Math.cos(Math.PI*clamp((hit-.67)/.33)):0
  const departure=(sleighX(round+1)-side*275-sleighX(round))*away
  const sx=sleighX(round)+offset+departure
  const bounce=hit>.46&&hit<.85?9*Math.sin((hit-.46)/.39*Math.PI):0
  const sy=394+bounce+Math.sin(phase*tau)*2
  const top=sy-58-(round>=4?60:0)
  for(const i of [0,1])stroke(c,i?'#f8feff':'#96b4df',i?4:9,`M0 ${462+i*5}H1000`)
  for(let i=0;i<8;i++){
    const a=(time*.97+i/8)%1
    oval(c,sx-side*(146+82*a),447-a*21,4+a*10,5+a*3,'#ffffffc0')
  }
  sled(c,sx,sy,bounce*.0025,round,seed)
  if(!hit) {
    c.save();c.setLineDash([6,13]);c.lineDashOffset=-time*32
    stroke(c,'#fffad5e3',5,`M${x} 158V${top-13}`);c.restore()
    ring(c,x+offset,top,43,time,Math.abs(phase-.5)<=.12)
    star(c,x+offset,top,26,gold)
  }
  const fall=clamp(hit/.5)
  const arrival=round>0&&hit===0?Math.max(0,1-phase*9)**2*238:0
  const py=169+(top-169)*fall*fall-arrival
  const rise=clamp(hit*4)*120+arrival
  // Red and white delivery cord. A wave travels along it on release.
  stroke(c,midnight,18,`M${x} 0v${121-rise}`)
  stroke(c,snow,12,`M${x} 0v${121-rise}`)
  c.save();c.setLineDash([8,9])
  stroke(c,'#e73a50',12,`M${x} 0v${121-rise}`);c.restore()
  const tilt=Math.sin(time*2.9)*.08*(1-fall)
  present(c,x+departure,py,1.4-.62*fall,hue,tilt)
  burst(c,x,top,Math.max(0,(hit-.47)*1.9),hue)
  if(round===7&&hit>.5)for(let i=0;i<10;i++) {
    const a=(hit-.5)*2
    star(c,70+i*95,311-Math.sin(a*Math.PI)*148-i%3*38,22*Math.sin(a*Math.PI),i%2?snow:gold)
  }
  flakes(c,time,seed)
}

export function farmGame(stop:0|1):ChristmasActivity {
  if(stop===0)return {
    title:tr('Light the house','Kveiktu á ljósunum'),
    helper:tr('Press for a light','Ýttu fyrir peru'),
    job:'press',total:christmasRounds,draw:lights,
  }
  return {
    title:tr('The present sleigh','Pakkasleðinn'),
    helper:tr('Drop the presents','Slepptu pökkunum'),
    job:'catch',total:christmasRounds,draw:parcelRun,
  }
}
