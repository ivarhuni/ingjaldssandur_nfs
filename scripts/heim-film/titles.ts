import { driverPortrait } from '../../src/driver-art'
import { powerIcon } from '../../src/hud-powers'
import { itemKinds,itemName,type ItemKind } from '../../src/race-items'
import { paintLogo } from '../../src/wordmark'
import type { Mic } from './director'
import cuts from './cuts.json'

type Ink=CanvasRenderingContext2D
const ivory='#fffaf1',ember='#ff522a',cyan='#5de8ee',navy='#041326'
const end=Number(cuts.at(-1)![0])
const labels:Record<string,string>={
  brekka:'Ingjaldssandur   /   Vestfirðir',aron:'Ofurkappi á Brekku',joi:'Afi Arons Mána',
  hlada:'Brekka',grid:'Brekka',crossing:'Vegur 624',
}
function ease(t:number,from:number,to:number){
  const x=Math.max(0,Math.min(1,(t-from)/(to-from)))
  return x*x*(3-2*x)
}
const art:Record<string,HTMLImageElement>={}
export async function loadTitles() {
  await Promise.all(['aron','joi','cog',...itemKinds].map(async key=>{
    const svg=key==='aron'||key==='joi'?driverPortrait(key):
      powerIcon(key as ItemKind|'cog').replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')
    const img=art[key]=new Image()
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg width="480" height="480" '))
    await img.decode()
  }))
}
function label(g:Ink,id:string,caption:string,t:number,duration:number) {
  const arrive=ease(t,.04,.32)
  g.globalAlpha=arrive*(1-ease(t,duration-.32,duration-.03))
  const shade=g.createRadialGradient(228,910,58,228,910,804)
  shade.addColorStop(0,'#040e18ec')
  shade.addColorStop(.52,'#0209119c')
  shade.addColorStop(1,'#02091100')
  g.fillStyle=shade
  g.fillRect(0,0,1200,1080)
  g.translate(112-24*(1-arrive),901)
  if(art[id]){
    g.drawImage(art[id],-11,-168,176,176)
    g.translate(180,0)
  }
  g.save()
  g.transform(1,0,-.21,1,0,0)
  g.fillStyle=ember
  g.fillRect(-10,-116,10,120)
  g.restore()
  g.shadowColor=navy
  g.shadowBlur=9
  g.fillStyle=ivory
  g.font='italic 800 85px "Barlow Condensed"'
  g.fillText(caption.toUpperCase(),18,0,740)
  g.font='600 28px Barlow'
  g.letterSpacing='3px'
  g.fillText(labels[id].toUpperCase(),35,-94)
}
function ending(g:Ink,caption:string,t:number){
  const shade=g.createLinearGradient(0,0,1630,0)
  shade.addColorStop(0,'#02101def')
  shade.addColorStop(.62,'#06102088')
  shade.addColorStop(1,'#08132700')
  g.globalAlpha=ease(t,0,.41)
  g.fillStyle=shade
  g.fillRect(0,0,1640,1080)
  const roll=ease(t,.03,.66)
  g.save()
  g.translate(119-34*(1-roll),339)
  g.beginPath()
  g.moveTo(-8,-10)
  g.lineTo(1100*roll+54,-10)
  g.lineTo(1100*roll-23,324)
  g.lineTo(-8,324)
  g.clip()
  paintLogo(g,0,0,942,285)
  g.restore()
  const rise=ease(t,.38,.85)
  g.globalAlpha=rise
  g.translate(149,722+10*(1-rise))
  g.letterSpacing='7px'
  g.font='italic 800 72px "Barlow Condensed"'
  g.fillStyle=ivory
  g.fillText(caption.toUpperCase(),117,0)
  g.transform(1,0,-.21,1,0,0)
  g.fillStyle=ember
  g.fillRect(0,-20,83*rise,7)
  g.fillRect(91,-20,8*rise,7)
}
// Isolate just the item's mark from the in-game HUD. Nothing is awarded
// by the edit. Prize, trade, charge and release follow the recorded frame.
function telemetry(g:Ink,id:string,t:number,duration:number,m:Mic){
  if(id==='snow'&&m.success){
    g.fillStyle='#041326d8'
    g.beginPath()
    g.roundRect(113,796,420,102,21)
    g.fill()
    g.fillStyle=cyan
    g.font='italic 800 44px "Barlow Condensed"'
    g.fillText(m.success.toUpperCase(),142,865,350)
    return
  }
  const meter=id==='bend'||id==='release'
  const trade=id==='trade'
  // A lingering magnet can overlap the turbo earned in an item trade.
  // Show the newly activated turbo until the next item arrives.
  const key=m.held??(m.shield?'shield':m.turbo?'turbo':m.magnet?'magnet':m.prize)
  if(!(meter||['lanes','throw','tyre','guard','magnet','trade','combo'].includes(id)))return
  if(!meter&&!key&&!trade)return
  const show=(id==='throw'?1:ease(t,0,.17))*(id==='lanes'?1:ease(t,duration,duration-.17))
  g.globalAlpha=show
  g.translate(114,866)
  g.fillStyle='#041326e6'
  g.beginPath()
  g.roundRect(0,-70,352,104,21)
  g.fill()
  g.fillStyle=cyan
  g.fillRect(0,-46,6,56)
  g.font='italic 800 40px "Barlow Condensed"'
  g.fillStyle=ivory
  if(meter){
    for(let i=0;i<3;i++) {
      const charge=m.drift||m.release
      g.fillStyle=charge>i?['#5de8ee','#ffbf31','#ff61c1'][i]:'#4b5e73'
      g.fillRect(30+i*25,-35-i*8,18,38+i*8)
    }
    g.fillStyle=ivory
    g.fillText(m.release?'SMÁTÚRBÓ':'SKRIÐ',138,-5)
  }else if(trade&&m.traded){
    g.drawImage(art[m.traded],26,-55,72,72)
    g.beginPath();g.moveTo(106,-19);g.lineTo(145,-19);g.moveTo(131,-32);g.lineTo(145,-19);g.lineTo(131,-6);g.strokeStyle=ivory;g.lineWidth=5;g.stroke()
    g.drawImage(art[m.rolling?'cog':key??'cog'],157,-55,72,72)
    g.font='italic 800 30px "Barlow Condensed"'
    g.fillText('SKIPTI',251,-8)
  }else if(key){
    const rolling=!!m.rolling
    const item=rolling?itemKinds[Math.floor((m.rolling??0)*16)%itemKinds.length]:key
    g.drawImage(art[item],26,-55,72,72)
    g.fillText(rolling?'…':itemName(key).toUpperCase(),119,-5,202)
  }
}
export function graphics(g:Ink,id:string,caption:string,start:number,t:number,duration:number,mic?:Mic) {
  const time=start+t
  const shade=g.createRadialGradient(960,528,526,960,528,1190)
  shade.addColorStop(0,'#06111c00')
  shade.addColorStop(1,'#0108134e')
  g.fillStyle=shade
  g.fillRect(0,0,1920,1080)
  g.save()
  if(id==='home'&&t>1.81)ending(g,caption,t-1.81)
  else if(id==='flock'||id==='return'){
    g.globalAlpha=ease(t,.04,.3)*ease(t,duration-.07,duration-.34)
    g.font='italic 800 70px "Barlow Condensed"'
    g.textAlign='center'
    g.shadowColor=navy
    g.shadowBlur=11
    g.strokeStyle='#06101dd9'
    g.lineWidth=8
    g.strokeText(caption,960,930)
    g.fillStyle=ivory
    g.fillText(caption,960,930)
  }
  else if(caption&&id!=='home')label(g,id,caption,t,id==='grid'?2.27:duration)
  else if(mic)telemetry(g,id,t,duration,mic)
  g.restore()
  g.fillStyle='#02060c'
  g.fillRect(0,0,1920,69)
  g.fillRect(0,1011,1920,69)
  g.fillStyle='black'
  g.globalAlpha=Math.max(1-ease(time,0,.58),ease(time,end-.84,end-.04))
  if(g.globalAlpha>0)g.fillRect(0,0,1920,1080)
}
