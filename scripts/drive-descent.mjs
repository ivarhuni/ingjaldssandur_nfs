// Reproducible benchmark driver for the stock CX-30. Read only the onscreen
// instruments, locate the car on the route and issue ordinary keyboard events.
// Neither vehicle state nor the simulation clock can be set from this harness.
import { tsImport } from 'tsx/esm/api'

export async function driveDescent(page) {
  const {road624} = await tsImport('../src/road-624.ts',import.meta.url)
  const map = Array.from({length:road624.length+1},(_,i)=>{
    const {position:p,right:r,curvature:k} = road624.at(i)
    return [p.x,p.z,r.x,r.z,k]
  })
  await page.evaluate(samples=>{
    const trail=document.querySelector('[data-trail]')
    const route=document.querySelector('[data-route]')
    const speed=document.querySelector('[data-speed]')
    const held=new Set()
    function press(code,down) {
      if(held.has(code)===down) return
      if(down) held.add(code)
      else held.delete(code)
      const key=code==='ShiftLeft'?'Shift':code.slice(-1).toLowerCase()
      window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key,code}))
    }
    let last=-Infinity,prevX=0
    function drive(now) {
      if(!route.isConnected||document.body.dataset.screen!=='race'){
        for(const code of held)press(code,false)
        return
      }
      requestAnimationFrame(drive)
      if(now-last<96) return
      const d=Math.round(parseFloat(trail.getAttribute('stroke-dasharray'))*(samples.length-1))
      const matrix=route.transform.baseVal
      const v=Number(speed.textContent)/3.6
      if(!Number.isFinite(d)||matrix.numberOfItems<3||!Number.isFinite(v))return
      const {e,f}=matrix.getItem(2).matrix
      const [x,z,rx,rz]=samples[d]
      const side=(-e/.44-x)*rx+(-f/.44-z)*rz
      const drift=(side-prevX)*1000/(now-last)
      prevX=side
      last=now
      const bend=samples[Math.round(d+v*.13)]?.[4]??0
      const line=Math.min(.8,Math.max(-.8,bend*72))
      const turn=20.6
      const demand=.56*bend*v*v/Math.max(.2,turn*Math.min(1,v/16))
      const steer=demand+.36*(line-side)-.16*drift
      let safe=100
      for(let ahead=0;ahead<240;ahead+=3){
        const k=Math.abs(samples[Math.round(d+ahead+.21*v)]?.[4]??0)
        if(!k)continue
        const squared=turn/(.56*k)
        const apex=.94*Math.min(Math.sqrt(squared),squared/16)
        safe=Math.min(safe,Math.sqrt(apex*apex+22*ahead))
      }
      press('KeyA',steer<-.34)
      press('KeyD',steer>.34)
      press('KeyW',v<=safe)
      press('KeyS',v>safe)
      press('ShiftLeft',v>18&&safe>v+6)
    }
    requestAnimationFrame(drive)
  },map)
}
