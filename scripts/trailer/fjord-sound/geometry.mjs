// Pure geometry and gain staging. No new engine samples. Every emitter
// follows a world-space point on its own simulated chassis.
export const hz=48000,block=800,invC=hz/343
export const clamp=v=>Math.max(0,Math.min(1,v))
export const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)}
export const sub=(x,y)=>x.map((s,i)=>s-y[i])
export const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)
export const dist=x=>Math.hypot(...x)
export const range=v=>[Math.min(...v),Math.max(...v)]
const pan=(v,q)=>dot(v,q.right)/Math.max(.5,dist(v))
const exp=x=>Math.exp(-x*x)
export const color={
// Target gain, exhaust lows, upper harmonics, stray mechanical noise,
// exhaust low crossover, intake crossover. Pitch comes only from the motor.
 cx30:[1,.025,.11,1.32,203,840],cx3:[1.02,-.04,.21,1.56,214,930],
 volvo:[1.09,.21,.04,1.06,253,780],lancer:[1.08,.006,.27,1.25,209,1145],
 legacy01:[1.05,.18,.08,1.26,175,720],legacy03:[1.04,.15,.15,1.24,210,745],
 corolla:[1.08,-.025,.24,1.48,180,1080],massey:[1.04,.23,.13,1.33,155,705],
 'massey-rally':[1.19,.145,.27,1.55,177,845],'massey-rod':[1.06,.24,.31,1.43,175,735],
 'massey-super':[1.01,.11,.31,1.41,187,910],'massey-max':[1.06,.19,.22,1.19,202,803]
}
export function actorRows(v,s,scene,poses,j){
 const rt=v.layout,river=s.camera==='river',hairpin=s.camera==='hairpin',rail=s.camera==='rail',low=rail||s.camera==='wheel',trackside=river||hairpin
 const tractor=scene[0].cars[j].id.startsWith('massey')
 const rows=scene.map((r,k)=>{
   const q=poses[s.firstFrame+k],car=r.cars[j],loc=sub(car.xyz,q.eye),d=dist(loc)
   const dir=t=>pan(loc.map((p,i)=>p+t*car.axis[i]),q)
   const front=dir(tractor?1.20:1.14),rear=dir(tractor?-.96:-1.52)
   const az=dot(car.axis,loc)/d,view=clamp(.5-.5*az)
   const roadSide=dot(car.right,q.right)
   let tight=0,side=0,pulse=0,depth=4
   if(j===0){
     if(rt.stage){
       const m=Math.abs(r.distance-rt.bridge)
       tight=smooth((6-m)/2.7)
       side=roadSide*.51
       depth=Math.max(.6,rt.edge-r.lateral)
       for(const p of rt.poles){
         const u=Math.abs(r.distance-p.distance)
         if(u<5)pulse+=.46*exp(.65*u)
       }
     }else{
       for(const p of rt.rails){
         const u=Math.abs(r.distance-p.distance)
         if(u>5)continue
         const f=smooth((5-u)/3)
         if(f>tight){
           tight=f
           side=p.side*roadSide
           depth=Math.abs(p.side*rt.edge-r.lateral)
         }
         pulse+=exp(u*1.02)
       }
     }
   }
   const slip=clamp(Math.abs(car.ss-car.speed*Math.sin(car.yaw))/6)
   return {d,front,rear,view,side,depth,tight,pulse,throttle:r.throttle,speed:car.speed,
     boost:car.boost,slip,brake:car.brake,countdown:r.countdown,clear:q.clearance,runway:r.runway,spin:car.ss,roadSide}
 })
 const dd=rows.map(r=>r.d),near=Math.min(...dd)
 const close=dd.indexOf(near)
 const stats={id:scene[0].cars[j].id,range:range(dd),closest:s.firstFrame+close,pan:range(rows.map(r=>r.front)),reflect:range(rows.map(r=>r.tight))}
 const moving=trackside||stats.range[1]-stats.range[0]>8
 const response=tractor?.85:1.02
 for(const [i,r] of rows.entries()){
   const prev=Math.max(0,i-3),next=Math.min(i+3,rows.length-1)
   const radial=(dd[next]-dd[prev])*60/(next-prev)
   const wet=v.sky==='rain',nearRoad=1-smooth((r.clear-.35)/3)
   const pace=clamp(r.speed/72),grip=1-clamp(r.slip+.12*r.brake)
   const direct=.24+.57*r.view
   r.direct=direct
   r.pace=pace
   r.motion=Math.abs(radial)
   // Reflect from the source side of the road and bank the near ear.
   // The delay is continuous at a fixed post pitch while the texture pulses.
   r.delay=j||moving?invC*300*Math.tanh((r.d-near)/300):0
   r.filter=1-Math.exp(-Math.PI*2*15100/(hz*(1+.038*Math.max(0,r.d-7))))
   if(j){
     r.amp=(tractor?.63:.39)*(14/(11+r.d))**1.09
     r.amp*=1+.29*smooth((11-r.d)/7)
   }else{
     r.amp=river?1.48*((near+13)/(r.d+13))**1.05:hairpin?1.01*((near+14)/(r.d+14))**1.11:
       (23/(16+r.d))**.85*(rail?1.15:s.camera==='gorge'?1.16:s.camera==='snow'?1.22:s.camera==='grid'?.98:1)
   }
   const speed=clamp((r.speed-1)/40)
   r.wind=(trackside?1.34:1)*(.98-.26*pace+.18*nearRoad)
   r.grit=(low?1.72:1.23)*(1+.16*nearRoad-.24*r.runway)
   r.vocal=(1+.24*(1-r.throttle)+.085*r.boost)*(r.countdown>0?1.045:1)
   r.air=(1+.19*r.view)*(r.countdown>0?.76:1)*response
   r.rush=speed**.69*(.11+.39*pace+.23*(1-grip)+.14*nearRoad)*(wet?1.52:1)
   // A short pressure wave when another car runs close and changes sides.
   r.wake=clamp((Math.abs(radial)-1.4)/27)*smooth((29-r.d)/23)*(.52+.48*pace)
 }
 stats.velocity=range(rows.map(r=>r.motion))
 return {rows,stats}
}
