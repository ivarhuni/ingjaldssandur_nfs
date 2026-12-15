import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import { glyph } from '../../src/wordmark'
import { cars } from '../../src/cars'
import { tracks } from '../../src/tracks'
import { road624 } from '../../src/road-624'
import times from './chapters.json'

type Ink = CanvasRenderingContext2D
const hot='#ff5028', white='#fbfdff', ink='#010c19'
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const eased=(v:number)=>{v=clamp(v);return v*v*(3-2*v)}
const fast=(v:number)=>1-(1-clamp(v))**4
const body='700 28px Barlow'
const face='italic 800 88px "Barlow Condensed"'
const paths=Object.fromEntries(Object.entries(glyph).map(([k,d])=>[k,new Path2D(d)]))
const chapters=(times as [number,number,string,string,string,string][]).map(([start,end,id,name,car,sky],index)=>{
  const course=id===road624.id?road624:tracks.find(t=>t.id===id)!
  const ride=cars.find(c=>c.id===car)!
  if(!course||!ride)throw Error('Unknown course or vehicle')
  const points=Array.from({length:481},(_,i)=>{
    const p=course.at(i*course.length/480).position
    return [p.x,p.z]
  })
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
  const [x0,x1,y0,y1]=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]
  const scale=132/Math.max(x1-x0,y1-y0)
  const trace=points.map(([x,y])=>[(x-(x0+x1)/2)*scale,(y-(y0+y1)/2)*scale])
  const model=(ride.make+' '+ride.model).toUpperCase()+(ride.id.startsWith('massey')?'':'   /   '+ride.year)
  return {start,end,id,name:name.toUpperCase(),sky,car,model,trace,index}
})
export async function init(ctx:Ink,plan:any) {
  if(plan.frames!==undefined && plan.frames!==224*60)throw Error('Check trailer clock')
  const results=await Promise.all([document.fonts.load(body,'ÍÐÞÁÆ'),document.fonts.load(face,'SÆBÓL')])
  if(results.some(a=>!a.length))throw Error('Missing title fonts')
  await document.fonts.ready
}

function shade(g:Ink,amount:number) {
  g.save()
  g.globalAlpha*=amount
  g.fillStyle=ink
  g.fillRect(0,0,1920,1080)
  g.restore()
}
function lettering(g:Ink,text:string,x:number,y:number,sx:number,sy:number,colour:string,t:number,offset=0) {
  g.save()
  g.translate(x,y);g.scale(sx,sy)
  g.fillStyle=colour
  for(const c of text) {
    const p=fast((t-offset)/.39)
    if(p>0){
      g.save();g.globalAlpha*=p
      g.translate(-53*(1-p),0)
      g.fill(paths[c],'evenodd');g.restore()
    }
    g.translate(c==='E'||c==='F'?57:64,0)
    offset+=.033
  }
  g.restore()
}

function mark(g:Ink,t:number,end:boolean) {
  const a=eased(t/.62)*(1-eased((t-(end?5.99:4.15))/.66))
  if(a<=0)return
  g.save()
  const w=(end?962:869)*(1+.008*t)
  const shift=(1-fast(t/.62))*23
  g.translate(960,516+shift)
  g.scale(w/430,w/430)
  g.translate(-215,-69)
  g.translate(45,1)
  g.transform(1,0,-Math.tan(16*Math.PI/180),1,0,0)
  g.globalAlpha*=a
  g.shadowColor='#010612ab'
  g.shadowBlur=22
  g.shadowOffsetY=6
  lettering(g,'NEED',0,0,.89,.87,white,t)
  lettering(g,'FOR',227,14,.65,.65,white,t,.1)
  lettering(g,'SANDUR',0,61,1,1.22,hot,t,.13)
  g.shadowBlur=0
  g.shadowOffsetY=0
  g.fillStyle=hot
  g.globalAlpha*=fast((t-.36)/.3)
  g.fillRect(355,14,9,42)
  g.fillRect(370,14,5,42)
  g.restore()
  g.save()
  g.globalAlpha*=a*eased((t-.43)/.56)
  g.font=body;g.letterSpacing='6px'
  g.textAlign='center';g.fillStyle=white
  g.shadowColor='#000e';g.shadowBlur=12
  const y=end?738:720
  const l='INGJALDSSANDUR',r='VESTFIRÐIR'
  const len=g.measureText(l).width+g.measureText(r).width+70
  g.textAlign='left'
  let x=960-len/2
  g.fillText(l,x,y)
  x+=g.measureText(l).width
  g.fillStyle=hot
  g.beginPath()
  g.moveTo(x+35,y-23);g.lineTo(x+41,y-23);g.lineTo(x+33,y+3);g.lineTo(x+27,y+3)
  g.fill()
  g.fillStyle=white
  g.fillText(r,x+70,y)
  g.restore()
}
function trace(g:Ink,points:number[][],t:number) {
  const cut=fast((t-.021)/1.55)*(points.length-1),last=Math.floor(cut)
  g.lineJoin=g.lineCap='round'
  g.beginPath();g.moveTo(points[0][0],points[0][1])
  for(const [x,y] of points)g.lineTo(x,y)
  g.lineWidth=8;g.strokeStyle='#020a18a1';g.stroke()
  g.lineWidth=4.75;g.strokeStyle='#fcffff50';g.stroke()
  g.beginPath();g.moveTo(points[0][0],points[0][1])
  for(let i=1;i<=last;i++)g.lineTo(points[i][0],points[i][1])
  const p=points[last],q=points[Math.min(last+1,points.length-1)]
  const x=p[0]+(q[0]-p[0])*(cut-last),y=p[1]+(q[1]-p[1])*(cut-last)
  g.lineTo(x,y);g.strokeStyle=white;g.stroke()
  g.beginPath();g.arc(x,y,8.8,0,2*Math.PI)
  g.fillStyle=hot;g.lineWidth=3.7;g.strokeStyle='#091421'
  g.stroke();g.fill()
}
function caption(g:Ink,ch:typeof chapters[number],t:number) {
  const a=eased(t/.32)*(1-eased((t-3.85)/.45))
  if(a<=0)return
  g.save()
  g.globalAlpha*=a
  const grad=g.createRadialGradient(235,983,20,235,983,750)
  grad.addColorStop(0,'#010915dd');grad.addColorStop(.54,'#0311208a');grad.addColorStop(1,'#030d1900')
  g.fillStyle=grad;g.fillRect(0,200,1040,880)
  g.save()
  g.translate(175,905)
  trace(g,ch.trace,t)
  g.restore()
  const reveal=fast(t/.46)
  g.translate(278,0)
  g.fillStyle=hot
  g.save()
  g.translate(1,966)
  g.transform(1,0,-.255,1,0,0)
  g.fillRect(-8,0,7,-120*reveal)
  g.restore()
  g.beginPath()
  g.rect(24,760,970,250);g.clip()
  g.shadowColor='#010817dc';g.shadowBlur=12;g.shadowOffsetY=3
  g.font=face
  g.letterSpacing='-1.7px'
  g.fillStyle=white
  g.fillText(ch.name,52-105*(1-reveal),915)
  const p=fast((t-.152)/.45)
  g.globalAlpha*=p;g.fillStyle=white;g.font='700 31px Barlow';g.letterSpacing='2px'
  g.fillText(ch.model,48-76*(1-p),964)
  g.restore()
}
export function draw(g:Ink,frame:number,shot:any) {
  const time=frame/60
  g.save()
  g.scale(g.canvas.width/1920,g.canvas.height/1080)
  if(time<8) {
    shade(g,.30*eased((time-1.38)/.68)*(1-eased((time-6.29)/.7)))
    mark(g,time-1.98,false)
    shade(g,1-eased(time/.85))
  }
  for(const ch of chapters) {
    const elapsed=time-(ch.start||8)-.60
    if(elapsed>=0 && elapsed<4.31) caption(g,ch,elapsed)
  }
  if(time>216) {
    shade(g,.43*eased((time-216.35)/1.5))
    mark(g,time-217,true)
    shade(g,eased((time-222.9)/1.10))
  }
  g.restore()
}
