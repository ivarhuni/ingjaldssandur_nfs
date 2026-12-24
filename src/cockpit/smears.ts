import * as T from 'three'

// What sticks to a windscreen, drawn once on one sheet that every car shares.
// Red holds what hands and a dry cloth have left inside, green the film of
// dust with its dried drops, blue the ice that grows in from the rim.

const wide=1024, high=512
let sheet:T.Texture|undefined

function dice(seed:number) { return ()=>(seed=(seed*16807)%2147483647)/2147483647 }

export function smears():T.Texture {
  if (sheet) return sheet
  if (typeof document==='undefined') { sheet=new T.DataTexture(new Uint8Array([40,110,60,255]),1,1); sheet.needsUpdate=true; return sheet }
  const canvas=document.createElement('canvas')
  canvas.width=wide; canvas.height=high
  const g=canvas.getContext('2d')!, r=dice(4711)
  g.fillStyle='#000'; g.fillRect(0,0,wide,high)
  g.globalCompositeOperation='lighter'
  // Dust: soft clouds, laid over the borders so that the sheet repeats.
  const everywhere=(x:number,y:number,reach:number,draw:(x:number,y:number)=>void)=>{ for (const dx of [0,-wide,wide]) for (const dy of [0,-high,high]) if (x+dx>-reach && x+dx<wide+reach && y+dy>-reach && y+dy<high+reach) draw(x+dx,y+dy) }
  for (let i=0;i<260;i++) {
    const s=18+r()*r()*150, a=.05+.08*r()
    everywhere(r()*wide,r()*high,s,(x,y)=>{ const w=g.createRadialGradient(x,y,0,x,y,s); w.addColorStop(0,`rgba(0,255,0,${a.toFixed(3)})`); w.addColorStop(1,'rgba(0,255,0,0)'); g.fillStyle=w; g.fillRect(x-s,y-s,2*s,2*s) })
  }
  // Specks, and the rims that dried drops leave.
  for (let i=0;i<5200;i++) { g.fillStyle=`rgba(0,255,0,${(.10+.55*r()*r()).toFixed(3)})`; const s=.5+r()*r()*1.9; g.beginPath(); g.arc(r()*wide,r()*high,s,0,7); g.fill() }
  for (let i=0;i<420;i++) { g.strokeStyle=`rgba(0,255,0,${(.10+.22*r()).toFixed(3)})`; g.lineWidth=.7+r(); g.beginPath(); g.ellipse(r()*wide,r()*high,2+r()*7,2+r()*6,r()*3,0,7); g.stroke() }
  // Long soft arcs of a cloth, and four fingers and a palm that somebody small has left low on the glass.
  g.lineCap='round'
  for (let i=0;i<46;i++) { const x=r()*wide, y=r()*high, s=60+r()*170, a=r()*6; g.strokeStyle=`rgba(255,0,0,${(.03+.05*r()).toFixed(3)})`; g.lineWidth=6+r()*26; g.beginPath(); g.arc(x,y,s,a,a+.5+r()); g.stroke() }
  const print=(x:number,y:number,s:number,turn:number,deep:number)=>{
    g.save(); g.translate(x,y); g.rotate(turn); g.scale(s,s*1.35)
    const w=g.createRadialGradient(0,0,0,0,0,1); w.addColorStop(0,`rgba(255,0,0,${deep})`); w.addColorStop(.8,`rgba(255,0,0,${deep*.8})`); w.addColorStop(1,'rgba(255,0,0,0)')
    g.strokeStyle=w; g.lineWidth=.085
    for (let k=.12;k<1;k+=.17) { g.beginPath(); g.ellipse(0,.18*k,k,k,0,0,7); g.stroke() }
    g.restore()
  }
  for (const [x,y,s] of [[690,372,1],[250,400,.8]] as const) {
    for (const [i,[dx,dy]] of ([[-26,-30],[-9,-41],[10,-39],[27,-26]] as const).entries()) print(x+dx*s,y+dy*s,7.4*s,(i-1.5)*.13,.55)
    print(x-39*s,y+4*s,8*s,-.8,.5)
    const palm=g.createRadialGradient(x,y,4,x,y,27*s); palm.addColorStop(0,'rgba(255,0,0,.05)'); palm.addColorStop(.7,'rgba(255,0,0,.26)'); palm.addColorStop(1,'rgba(255,0,0,0)'); g.fillStyle=palm; g.beginPath(); g.ellipse(x,y+4*s,25*s,21*s,0,0,7); g.fill()
  }
  // Ice: ferns that branch and branch again. The sheet repeats, so they may start anywhere.
  const fern=(x:number,y:number,a:number,long:number,wide_:number,deep:number)=>{
    const steps=Math.max(3,Math.round(long/9)), curl=(r()-.5)*.10
    for (let i=0;i<steps;i++) {
      const x1=x+Math.cos(a)*long/steps, y1=y+Math.sin(a)*long/steps, thin=1-i/steps
      g.strokeStyle=`rgba(0,0,255,${(.20+.42*thin).toFixed(3)})`; g.lineWidth=Math.max(.5,wide_*thin)
      g.beginPath(); g.moveTo(x,y); g.lineTo(x1,y1); g.stroke()
      if (deep>0) for (const s of [-1,1]) fern(x1,y1,a+s*(.95+.12*r()),long*.40*thin*(.7+.5*r())+3,wide_*.55,deep-1)
      x=x1; y=y1; a+=curl
    }
  }
  for (let i=0;i<54;i++) fern(r()*wide,r()*high,r()*6.283,40+r()*70,2.2,2)
  for (let i=0;i<150;i++) { const x=r()*wide, y=r()*high, s=12+r()*46; everywhere(x,y,s,(px,py)=>{ const w=g.createRadialGradient(px,py,0,px,py,s); w.addColorStop(0,'rgba(0,0,255,.16)'); w.addColorStop(1,'rgba(0,0,255,0)'); g.fillStyle=w; g.fillRect(px-s,py-s,2*s,2*s) }) }
  sheet=new T.CanvasTexture(canvas)
  sheet.wrapS=sheet.wrapT=T.RepeatWrapping
  sheet.anisotropy=8
  sheet.name='What sticks to a windscreen'
  return sheet
}
