import type { StoryId } from './story-book'

// All pages share a 960 × 480 spread, in the same coordinates for drawing
// and pointing. Only the page in view is alive. Timings are in seconds.
export type Pen = CanvasRenderingContext2D
export type GameInput = {
  tap:boolean
  held:boolean
  steer:number
  pointer?:{x:number,y:number}
  motion:boolean
}
export type StoryGame = {
  readonly title:string
  readonly hint:string
  readonly total:number
  score:number
  note?:number
  readonly melody?:readonly number[]
  release?(point:NonNullable<GameInput['pointer']>):void
  update(dt:number,input:GameInput):void
  draw(c:Pen,time:number,motion:boolean):void
}

export const ink='#10283c'
type Paint=string|CanvasGradient

function paint(c:Pen,fill:Paint,stroke:Paint,width:number) {
  if(fill) { c.fillStyle=fill; c.fill() }
  if(stroke && width>0) {
    c.strokeStyle=stroke
    c.lineWidth=width
    c.lineCap=c.lineJoin='round'
    c.stroke()
  }
}
export function box(c:Pen,x:number,y:number,w:number,h:number,r:number,fill:Paint,stroke:Paint=ink,width=4) {
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  paint(c,fill,stroke,width)
}
export function oval(c:Pen,x:number,y:number,rx:number,ry:number,fill:Paint,stroke:Paint=ink,width=4) {
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  paint(c,fill,stroke,width)
}
function path(c:Pen,points:readonly number[]) {
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
}
export function line(c:Pen,points:readonly number[],stroke:Paint=ink,width=4) {
  path(c,points)
  paint(c,'',stroke,width)
}
export function poly(c:Pen,points:readonly number[],fill:Paint,stroke:Paint=ink,width=4) {
  path(c,points)
  c.closePath()
  paint(c,fill,stroke,width)
}
export function star(c:Pen,x:number,y:number,r:number,fill:Paint='#ffd455',stroke:Paint=ink,width=3) {
  c.beginPath()
  for(let i=0;i<10;i++) {
    const angle=Math.PI*i/5, radius=i%2?r*.5:r
    c.lineTo(x+Math.sin(angle)*radius,y-Math.cos(angle)*radius)
  }
  c.closePath()
  paint(c,fill,stroke,width)
}
export function ring(c:Pen,x:number,y:number,r:number,time:number,motion:boolean) {
  const radius=r+(motion?3*Math.sin(time*4):0)
  c.save()
  oval(c,x,y,radius,radius,'','#10283cba',10)
  oval(c,x,y,radius,radius,'','#fffdee',7)
  c.setLineDash([Math.PI*radius/10,Math.PI*radius/15])
  c.lineDashOffset=motion?-16*time:0
  oval(c,x,y,radius,radius,'','#f4aa22',4)
  c.restore()
}

function wash(c:Pen,y:number,end:number,from:string,to:string) {
  const gradient=c.createLinearGradient(0,y,0,end)
  gradient.addColorStop(0,from)
  gradient.addColorStop(1,to)
  c.fillStyle=gradient
  c.fillRect(0,y,960,end-y)
}

// The green hipped roof and white house sit to the left of the old fjárhús
// as in docs/brekka-reference.md. This is a storybook view from the field.
function brekka(c:Pen,dusk:boolean) {
  const rim='#295662',glass=dusk?'#ffcb68':'#74b9c8'
  oval(c,196,183,150,7,'#35553747','')
  box(c,73,130,104,49,1,'#fffef3',rim,2)
  poly(c,[149,130,177,130,177,179,149,179],'#bbd7d9','')
  box(c,92,103,10,21,1,'#fffef3',rim,2)
  poly(c,[67,131,94,111,142,111,182,131],'#208460',rim,3)
  poly(c,[149,129,142,113,177,129],'#136659','')
  line(c,[77,127,96,114,141,114],'#90d790',2)
  for(const y of [137,158])for(const x of [79,96,113,130,154,166]) {
    const side=x>=154
    box(c,x,y,side?7:11,12,1,glass,rim,1.7)
    line(c,[x+1,y+4,x+(side?6:10),y+4],rim,1.2)
  }
  box(c,94,156,14,23,1,'#9fbfcb',rim,2)
  box(c,97,159,8,7,1,glass,rim,1)
  box(c,225,144,52,37,1,'#faf3d7',rim,2)
  poly(c,[222,145,251,130,280,145],'#bb5740',rim,2)
  box(c,234,152,30,29,0,'#387679',rim,1.8)
  for(let x=240;x<264;x+=6)line(c,[x,154,x,180],rim,1)
  box(c,274,164,90,17,0,'#fffbe4',rim,2)
  poly(c,[269,165,283,152,349,152,368,165],'#7cc29d',rim,2)
  for(let x=278;x<362;x+=12)box(c,x,169,7,6,0,glass,rim,1.4)
  line(c,[55,180,186,180,222,183,366,182],rim,2)
}

function shore(c:Pen) {
  wash(c,137,242,'#439cb1','#75d9cd')
  for(let i=0;i<42;i++) {
    const x=(i*193)%970,y=143+(i*27)%68
    line(c,[x,y,x+18+i%29,y-1],'#ffffff6b',2.5)
  }
  c.beginPath()
  c.moveTo(0,202)
  c.bezierCurveTo(210,132,247,252,482,212)
  c.bezierCurveTo(725,156,690,215,960,177)
  c.lineTo(960,480)
  c.lineTo(0,480)
  c.closePath()
  paint(c,'#ffe5af','#fffbe8',10)
  for(let i=0;i<120;i++) {
    const x=(i*357)%953,y=248+(i*111)%230
    oval(c,x,y,1+i%4,1+i%2,i%3?'#f1c585':'#fff9d4','')
  }
}

// Compress the valley into layers of cut paper. The common landscape is
// painted once per chapter so ripples, wool and machinery can move freely.
export function backdrop(c:Pen,id:StoryId) {
  const night=id==='bonfire',dusk=id==='bale'||id==='wrap'||id==='rally'
  const winter=night||id==='feed'||id==='snowmobile',beach=id==='rubbish'
  wash(c,0,225,night?'#15264f':dusk?'#db8273':'#55c8df',night?'#4f98a8':dusk?'#ffebaf':'#fff7cf')
  if(night) {
    for(let i=0;i<58;i++)oval(c,(i*283)%959,(i*119)%159,1+i%2,1+i%2,'#effaf7','')
    for(let i=0;i<120;i++) {
      const x=i*8,y=50+22*Math.sin(i*.08)+12*Math.sin(i*.04)
      line(c,[x-18,y-55,x,y,x+2,y+9],'#7effc52a',9)
    }
  } else {
    const sun=dusk?95:55
    for(const r of [61,47,33])oval(c,634,sun,r,r,r===33?'#fff6c7':'#ffe88d62','')
    for(const [x,y,w] of [[178,39,60],[362,69,42],[776,43,45],[550,77,22]]) {
      const cream=dusk?'#ffd9a4':'#fffbe6'
      oval(c,x-w*.42,y,w*.82,9,cream,'')
      oval(c,x,y-5,w*.45,15,cream,'')
      oval(c,x+w*.4,y,w*.8,8,cream,'')
    }
  }
  const ridge=night?'#25435f':dusk?'#905873':'#497a91'
  const side=night?'#426382':dusk?'#c47771':'#669caa'
  poly(c,[0,33,91,62,154,56,228,98,285,122,393,101,481,125,540,132,658,97,696,97,769,49,813,61,916,27,960,20,960,207,0,207],side,'')
  poly(c,[0,35,75,66,150,62,203,94,121,86,156,98,130,96,262,142,391,166,0,197],ridge,'')
  poly(c,[960,18,909,28,818,66,849,66,771,86,808,85,671,143,584,168,960,192],ridge,'')
  poly(c,[768,49,802,60,760,67,780,58,721,94],winter?'#f3fbff':'#fff3d5b0','')
  poly(c,[0,32,88,60,153,55,182,71,140,65,98,70,62,63,79,62,0,41],winter?'#f3fbff':'#ffeece9e','')
  if(beach) { shore(c);return }
  poly(c,[0,138,152,151,382,152,532,167,652,161,817,124,960,128,960,204,0,206],
    night?'#739dbf':winter?'#bfdfed':dusk?'#b09565':'#74aa78','')
  wash(c,181,480,night?'#a6cce1':winter?'#f9fcf8':dusk?'#f1c259':'#b3d965',
    night?'#5278a1':winter?'#a2d1ed':dusk?'#d9934a':'#6db567')
  if(!winter && id!=='rally')brekka(c,dusk)
  if(winter)return
  for(let i=0;i<83;i++) {
    const x=(i*163)%960,y=196+(i*71)%278
    line(c,[x-5,y-4,x,y,x+4,y-8],dusk?'#cd763560':'#43825660',2.4)
    if(y<420 || i%2)continue
    line(c,[x,y,x+1,y-13],'#448357',2)
    for(let p=0;p<5;p++)oval(c,x+1+4*Math.cos(p*1.257),y-13+4*Math.sin(p*1.257),3,3,'#fff9d5','')
    oval(c,x+1,y-13,3,3,'#f1a533','')
  }
}
