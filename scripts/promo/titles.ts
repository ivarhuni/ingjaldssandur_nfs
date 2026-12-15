import { MathUtils } from 'three'
import { paintLogo } from '../../src/wordmark'
import cuts from './cuts.json'

type Ink = CanvasRenderingContext2D
const ramp = MathUtils.smoothstep
const white='#fffaf1', red='#ff522a'
const end=Number(cuts.at(-1)![0])
const captions:Record<string,string>={
  homestead:'Ingjaldssandur  /  Vestfirðir', meeting:'Vorblóm',
  whiteout:'Vegur 624', headland:'Vestfirðir', runway:'Drift', ring:'Flugvöllur', line:'Massey Ferguson',
  'sea-drift':'Drift', grid:'Þrjár brautir', roof:'Ingjaldssandur',
}
const lineup=['heritage','fell','low','pull','red']
function title(g:Ink,id:string,caption:string,t:number,seconds:number) {
  const index=lineup.indexOf(id)
  const over=index<0?captions[id]:'Massey Ferguson    /    0'+(index+1)
  const enter=ramp(t,.03,.30),exit=ramp(t,seconds-.34,seconds-.04)
  const w=enter*(1-exit)
  const haze=g.createRadialGradient(190,890,0,190,890,750)
  haze.addColorStop(0,'#031122d9')
  haze.addColorStop(1,'#03112200')
  g.save()
  g.globalAlpha=w
  g.fillStyle=haze
  g.fillRect(0,120,950,890)
  g.translate(123-34*(1-enter)+9*exit,909)
  g.shadowColor='#02070d94'
  g.shadowBlur=8
  g.fillStyle=white
  if(over) {
    g.letterSpacing='4px'
    g.font='600 22px Barlow'
    g.fillText(over.toUpperCase(),6,-85)
  }
  g.letterSpacing='.8px'
  g.font='italic 800 76px "Barlow Condensed"'
  g.fillText(caption.toUpperCase(),0,0)
  g.transform(1,0,-.2,1,0,0)
  g.fillStyle=red
  g.fillRect(2,20,91*enter,6)
  g.fillRect(99,20,13*enter,6)
  g.restore()
}

function logo(g:Ink,t:number) {
  const fade=ramp(t,0,1.1), slide=ramp(t,.18,1.28)
  const shade=g.createLinearGradient(0,0,1550,0)
  shade.addColorStop(0,'#020916ed')
  shade.addColorStop(1,'#04091400')
  g.globalAlpha=fade
  g.fillStyle=shade
  g.fillRect(0,0,1920,1080)
  g.save()
  g.translate(115-38*(1-slide),346)
  g.beginPath()
  g.rect(-4,0,1110*slide,337)
  g.clip()
  paintLogo(g,0,0,1090,329)
  g.restore()
  g.globalAlpha=ramp(t,1.12,1.9)
  g.fillStyle=red
  g.fillRect(137,707,92*ramp(t,.8,1.9),5)
  g.font='600 28px Barlow'
  g.letterSpacing='7px'
  g.fillStyle=white
  g.fillText('VESTFIRÐIR   /   ÍSLAND',254,719)
  g.globalAlpha=1
}

export function graphics(g:Ink,id:string,caption:string,start:number,t:number,duration:number) {
  const time=start+t
  const vignette=g.createRadialGradient(960,535,415,960,535,1130)
  vignette.addColorStop(0,'#05132400')
  vignette.addColorStop(1,'#00050950')
  g.fillStyle=vignette
  g.fillRect(0,0,1920,1080)
  if(id==='last-light')logo(g,t)
  else if(caption)title(g,id,caption,t,duration)
  g.fillStyle='#010305'
  g.fillRect(0,0,1920,76)
  g.fillRect(0,1004,1920,76)
  const darkness=Math.max(1-ramp(time,0,.46),ramp(time,end-1.14,end-.04))
  if(darkness>0){
    g.globalAlpha=darkness
    g.fillStyle='#000'
    g.fillRect(0,0,1920,1080)
  }
}
