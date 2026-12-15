import { CanvasTexture, SRGBColorSpace } from 'three'

// One offline atlas. The view through the hay doors and the snapshots on the
// line are small original illustrations of an imagined gathering.
export function barnArt() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1024
  const c = canvas.getContext('2d')!
  const ink = '#202e34', cream = '#f5e4bc', oxblood = '#95291e'
  function rect(paint:string,x:number,y:number,w:number,h:number) {
    c.fillStyle = paint
    c.fillRect(x,y,w,h)
  }
  function print(label:string,paint:string,x:number,y:number,size:number,width:number) {
    c.fillStyle = paint
    c.font = '900 '+size+'px "Barlow Condensed", Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText(label,x,y,width)
  }
  let seed = 624
  const random = () => ((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  // Painted timber fascia and numbered enamel plates.
  rect(ink,0,0,1536,1024)
  rect(cream,8,8,1008,240)
  rect(oxblood,15,15,994,226)
  rect(cream,24,24,976,208)
  print('B R E K K A',ink,512,162,146,895)
  print('I N G J A L D S S A N D U R',oxblood,512,216,44,835)
  for (let i=0;i<4;i++) {
    const x=i*256
    rect(cream,x+9,265,238,238)
    rect(i%2===0 ? '#285258' : oxblood,x+15,271,226,226)
    print('0'+(i+1),cream,x+128,451,190,217)
  }
  for (let i=0;i<5900;i++) {
    const x = random()*1024, y = random()*512
    const edge = Math.min(x,1024-x,y,Math.abs(256-y),512-y)
    c.globalAlpha = (.07+.46*random())*(edge<28 ? 1 : .42)
    rect(random()<.8 ? ink : cream,x,y,random()*13,random()*5)
  }
  c.globalAlpha = 1
  // Cotton flag and the old road number in the party corner.
  rect('#17467a',1024,0,512,369)
  for (const w of [84,42]) {
    const paint=w===84 ? '#fff7e5' : '#c92237'
    rect(paint,1024+184-w/2,0,w,369)
    rect(paint,1024,184-w/2,512,w)
  }
  rect('#f4cf73',1036,391,488,264)
  rect(ink,1046,401,468,244)
  rect('#edb64f',1058,413,444,220)
  print('624',ink,1280,602,215,404)

  // Sky and a glint of water between long, terraced ridges.
  const sky=c.createLinearGradient(0,512,0,1024)
  sky.addColorStop(0,'#173961')
  sky.addColorStop(.38,'#71aac8')
  sky.addColorStop(.57,'#ffd4a5')
  sky.addColorStop(.585,'#84bfd5')
  sky.addColorStop(1,'#21435a')
  c.fillStyle=sky
  c.fillRect(0,512,1024,512)
  for (let i=0;i<105;i++) {
    c.globalAlpha = random()*.13
    rect('#d6e8ec',random()*960,571+random()*330,random()*64,random()*2.2)
  }
  c.globalAlpha = 1
  for (let i=0;i<3;i++) {
    c.fillStyle = ['#547995','#32556e','#1b3444'][i]
    c.beginPath()
    c.moveTo(0,1024)
    for (let x=0;x<=1024;x++) {
      const t = i%2 ? 1024-x : x
      const h = Math.max(0,Math.min(163,(600-t)*.48+18*Math.cos(.023*t)+9*Math.sin(.061*t)))
      c.lineTo(x,824+52*i-h+random()*2)
    }
    c.lineTo(1024,1024)
    c.fill()
  }

  // A little white farmhouse under its green hipped roof, a red tractor
  // and the flock. Leave a deeper white border for the bottom of each print.
  for (let i=0;i<3;i++) {
    const x=1024+i*168
    rect('#ffeed2',x,689,165,210)
    c.drawImage(canvas,276+i*128,567,365,408,x+10,699,145,160)
    rect('#737d44',x+10,804,145,55)
    if (i===0) {
      rect('#fcebd1',x+28,751,105,66)
      c.fillStyle='#174e3d'
      c.beginPath()
      c.moveTo(x+20,752); c.lineTo(x+45,724); c.lineTo(x+114,724); c.lineTo(x+140,752); c.fill()
      for (let j=0;j<4;j++) for (const y of [760,788]) rect(ink,x+37+j*25,y,11,18)
    } else if (i===1) {
      rect(oxblood,x+26,765,107,42)
      rect(ink,x+76,721,49,52)
      rect('#89acb0',x+81,726,39,38)
      rect(oxblood,x+70,716,59,10)
      for (const [u,r] of [[43,18],[109,29]]) {
        c.fillStyle=ink
        c.beginPath(); c.arc(x+u,810,r,0,Math.PI*2); c.fill()
      }
    } else {
      for (const [u,v] of [[20,815],[98,803],[65,830]]) {
        rect(ink,x+u+6,v+9,20,19)
        rect(cream,x+u,v,36,19)
        rect(ink,x+u+26,v-4,13,15)
      }
    }
  }
  // Untextured lights sample the centre of this patch.
  rect('#fff',1024,912,512,112)
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  return map
}
