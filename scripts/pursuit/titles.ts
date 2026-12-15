// Two diagonal stripes pick up the cut of the garage lettering. The rider
// captions sit on the same baseline as the farm names throughout the film.
import { paintLogo } from '../../src/wordmark'

type Ink=CanvasRenderingContext2D
const ivory='#fffaf1', ember='#ff522a', night='#02060c'
const cut=72
const labels:Record<string,string>={
  brekka:'Ingjaldssandur   /   Vestfirðir',
  saebol:'Ingjaldssandur   /   Vestfirðir',
  formation:'Við sólsetur',
  light:'Jói Afi',
  joi:'Mazda CX-30', gudni:'Massey Ferguson 135', kristjan:'Eldur Surtur 900'
}
function ease(t:number,from:number,to:number) {
  const x=Math.max(0,Math.min(1,(t-from)/(to-from)))
  return x*x*(3-2*x)
}

function stripe(g:Ink,x:number,y:number,width:number,height:number,t:number) {
  g.save()
  g.translate(x,y)
  g.transform(1,0,-.21,1,0,0)
  g.fillStyle=ember
  g.fillRect(0,-height*t,width,height*t)
  g.fillStyle=ivory
  g.fillRect(width+7,-height*t,4,height*t)
  g.restore()
}

function lowerThird(g:Ink,id:string,caption:string,t:number,duration:number) {
  const actor=labels[id]
  const final=id==='dash'
  if(!actor&&!final) return
  const land=id==='brekka'||id==='saebol'||id==='formation'
  const inTime=final?1:ease(t,.08,.41), outTime=ease(t,duration-.35,duration-.035)
  const opacity=inTime*(1-outTime)
  if(!opacity)return
  g.save()
  g.globalAlpha=opacity
  const shade=g.createRadialGradient(236,949,50,236,949,785)
  shade.addColorStop(0,'#040e18db')
  shade.addColorStop(.52,'#02091192')
  shade.addColorStop(1,'#02091100')
  g.fillStyle=shade
  g.fillRect(0,110,1080,905)
  const offset=land?12:42
  g.translate(126-offset*(1-inTime)+7*outTime,902)
  if(!land)stripe(g,-19,5,12,final?68:114,final?1:ease(t,.06,.42))
  g.translate(land?0:18,0)
  g.shadowColor='#020911ad'
  g.shadowBlur=8
  g.fillStyle=ivory
  g.font='italic 800 '+(land?102:86)+'px "Barlow Condensed"'
  g.letterSpacing=land?'1px':'.4px'
  g.fillText(caption.toUpperCase(),0,0,690)
  if(final){g.restore();return}
  g.globalAlpha*=ease(t,.15,.51)
  g.font=id==='formation'||id==='light'?'italic 800 62px "Barlow Condensed"':'600 29px Barlow'
  g.letterSpacing='3.4px'
  g.fillText(actor.toUpperCase(),land?9:14,-(land?99:86))
  g.restore()
}

function lastLight(g:Ink,caption:string,t:number) {
  const lit=ease(t,0,.63), roll=ease(t,.06,.82)
  g.save()
  const shade=g.createLinearGradient(0,0,1590,0)
  shade.addColorStop(0,'#02101def')
  shade.addColorStop(.62,'#06102087')
  shade.addColorStop(1,'#08132700')
  g.globalAlpha=lit
  g.fillStyle=shade
  g.fillRect(0,0,1620,1080)
  g.save()
  g.translate(119-47*(1-roll),339)
  g.beginPath()
  g.moveTo(-8,-10)
  g.lineTo(1100*roll+54,-10)
  g.lineTo(1100*roll-23,324)
  g.lineTo(-8,324)
  g.clip()
  paintLogo(g,0,0,1028,311)
  g.restore()
  const rise=ease(t,.52,1.08)
  g.globalAlpha=rise
  g.translate(149,758+10*(1-rise))
  g.letterSpacing='7px'
  g.font='italic 800 72px "Barlow Condensed"'
  g.fillStyle=ivory
  g.fillText(caption.toUpperCase(),117,0)
  g.transform(1,0,-.21,1,0,0)
  g.fillStyle=ember
  g.fillRect(0,-20,83*rise,7)
  g.fillRect(91,-20,8*rise,7)
  g.restore()
}

export function graphics(g:Ink,id:string,caption:string,start:number,t:number,duration:number):void {
  const time=start+t
  g.save()
  const falloff=g.createRadialGradient(960,528,501,960,528,1160)
  falloff.addColorStop(0,'#06111c00')
  falloff.addColorStop(1,'#01081358')
  g.fillStyle=falloff
  g.fillRect(0,0,1920,1080)
  if(id==='kristjan'){
    // Last glints from the rider's wet lens anticipate the dry sunset grid.
    const glow=g.createRadialGradient(1730,327,0,1730,327,1320)
    glow.addColorStop(0,'#ff8849')
    glow.addColorStop(.42,'#f9764526')
    glow.addColorStop(1,'#f9764500')
    g.save()
    g.globalCompositeOperation='screen'
    g.globalAlpha=.4*ease(t,1.92,duration)
    g.fillStyle=glow
    g.fillRect(0,0,1920,1080)
    g.restore()
  }
  if(id==='title')lastLight(g,caption,t)
  else if(caption)lowerThird(g,id,caption,t,duration)
  g.fillStyle=night
  g.fillRect(0,0,1920,74)
  g.fillRect(0,1006,1920,74)
  g.fillStyle='black'
  g.globalAlpha=Math.max(1-ease(time,0,.66),ease(time,cut-.83,cut-.04))
  if(g.globalAlpha>0)g.fillRect(0,0,1920,1080)
  g.restore()
}
