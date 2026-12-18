import * as T from 'three'
import { featureAnchor } from './course-cards'
import { gardenPeaks } from './pinwheel-garden'
import { hayWagon } from './race-festival-wagon'
import { tossMitten } from './race-festival-mitten'
import { garden, mobile } from './race-festival-light'
import { coral, Craft, gold, ink, pivot, rose, snow, tau, wood, type Festival, type Point } from './race-festival-kit'

export function pinwheels(fair:Festival) {
  // Ástún's cut fields, interpreted as alternating lengths of dyed
  // linen. Keep the saturated reds and cyan for the cars and signs.
  const cloth=[[0xcf8529,0xffefcc],[0x60763f,0xeec779],[0x425b46,0xf9e7b8],[0x554753,0xe9ad51]]
  const shine=fair.light==='aurora'?1:fair.light==='rain'?.38:0
  // Peak before each wheel leaves the chase view around the bend.
  const first=gardenPeaks[0]
  const gardenPlots=[[first+55,29,9,.61,.4,.16],[first+99,-30,11,.96,2.9,-.33],[first+150,31,12,1.13,2.4,.13],[first+177,-26,8,.69,1.8,-.22]]
  for(const [i,[station,x,h,size,rise,lean]] of gardenPlots.entries()){
    const peak=gardenPeaks[i],side=Math.sign(x)
    const mast=fair.place('Ástún · pinwheel garden',station,x)
    const p=new Craft()
    p.bar(wood,.41,[0,-1,0],[0,h,0],10,.25)
    p.bar(gold,.45,[0,h,0],[0,h,1.33])
    for(const s of [-1,1])p.puff(s>0?0x8a9c47:0x456631,[1.43*s,h*.38+1.04*s,0],[2.74,.91,.48],.58*s)
    const stem=fair.mount(mast,p,'Stem')
    for(let j=0;j<8;j++){
      const a=j*tau/8
      const color=cloth[i][j%2]
      p.shine(color,.14*shine)
      const blade=(t:number,side:number):Point=>{
        const fold=Math.sin(t*Math.PI)
        const r=1+6.97*t-side*(1.35*fold+.61*t)
        const b=a+t*.63+side*(.36-.086*t)
        return [r*Math.sin(b),r*Math.cos(b),side*(.38+1.38*t)+1.29*fold+.71*(1-side*side)]
      }
      const paper=p.cloth(color,10,blade).getAttribute('color')
      for(let k=0;k<paper.count;k++){
        const shade=[.41,1.23,.86][k%3]
        paper.setXYZ(k,shade*paper.getX(k),shade*paper.getY(k),shade*paper.getZ(k))
      }
      p.shine(0xffcd75,.87*shine)
      p.puff(snow,[1.48*Math.sin(a),1.48*Math.cos(a),.6],[.35,.8,.47],-a)
      // A narrow return fold exposes the pale underside of the paper.
      for(const side of [-1,1]){
        p.bar(snow,.079,blade(1,side),blade(1,0),5)
      }
      for(let k=0;k<4;k++)p.puff(snow,blade(.91-.098*k,0),[.136,.136,.136],0,6)
    }
    p.shine(gold,.24*shine)
    p.puff(gold,[0,0,.8],[1.39,1.39,.9])
    p.shine(0xffe5ac,1.6*shine)
    p.puff(snow,[0,0,1.56],[.63,.63,.33])
    const petals=fair.mount(mast,p,'Eight folded petals')
    petals.position.set(0,h,1.64)
    fair.animate(station,(t,near,distance)=>{
      // The two taller wheels catch the second lap's gust. On the last
      // lap it reaches all four. A half turn returns the same cloth pattern.
      const gust=fair.gustLap===3 || (fair.gustLap===2 && (i===1 || i===2))
      const u=gust ? T.MathUtils.clamp((distance-peak+30)/60,0,1) : 0
      const turn=Math.PI*T.MathUtils.smootherstep(u,0,1)
      const billow=Math.sin(Math.PI*u)**2
      // A steering nudge bows the stalks. Stretch the stem along its
      // own axis so each wheel stays on the spindle as the cup opens.
      const garden=fair.garden
      // Travel takes the flowers to the edge of the view. Ease back
      // to their resting bounds before the original meshes are culled.
      const pass=garden ? 1-T.MathUtils.smoothstep(garden.at,station-45,station-27) : 0
      const open=pass*(garden && (garden.opened & 1<<i) ? 1 :
        garden?.side===side && fair.gustLap ? T.MathUtils.smoothstep(distance,peak-16,peak) : 0)
      const bend=garden && fair.gustLap ? Math.max(open,pass*garden.lean*side,0) : 0
      mast.rotation.z=lean*bend
      petals.position.y=h+open*rise
      stem.scale.y=petals.position.y/h
      const width=.88*size*(1+.14*billow*(1-open)+.45*open)
      petals.scale.set(width,width,width*(1-.76*open))
      petals.rotation.set(.045*Math.sin(2.2*t+i),0,i*1.42-t*(1.65-.21*i)-1.7*near-turn)
    })
  }
}

export function farmer(fair:Festival) {
  const greeter=featureAnchor('hraun.mitten','mitten.farmer')
  const frame=fair.place('Hraun · straw greeter',greeter,24)
  const p=new Craft(), straw=0xf9b738, cut=0xc97723
  function roll(x:number,y:number,z:number,r:number,d:number) {
    p.bar(straw,r,[x,y,z-d],[x,y,z+d],20)
    for(const s of [-1,1]){
      p.add(ink,new T.TorusGeometry(r,.049*r,5,24).translate(x,y,z+.62*d*s))
      p.bar(cut,r*.89,[x,y,z+d*s],[x,y,z+(d+.08)*s],18)
      p.pipe(gold,.06*r,Array.from({length:42},(_,i)=>{
        const a=i*tau/12
        return [x+Math.cos(a)*r*i*.02,y+Math.sin(a)*r*i*.02,z+s*(d+.1)]
      }),42)
    }
    for(let i=0;i<18;i++){
      const a=i*tau/18
      const u=x+Math.cos(a)*r,v=y+Math.sin(a)*r
      p.bar(i%3===0?cut:gold,.088,[u,v,z-d],[u,v,z+d],5)
    }
  }
  for(const s of [-1,1])roll(2.29*s,1.42,0,2.13,2.54)
  roll(0,6.29,0,4.06,2.85)
  roll(0,12.36,0,3.32,2.46)
  for(const s of [-1,1]){
    p.puff(snow,[s*1.29,12.75,2.85],[.88,1.1,.47])
    p.puff(ink,[s*1.29,12.64,3.21],[.47,.7,.22])
    p.puff(rose,[s*2.24,11.76,2.8],[.51,.37,.23])
  }
  p.pipe(ink,.19,[[-1.28,11.51,2.9],[0,10.92,2.9],[1.28,11.51,2.9]])
  p.shine(coral,.21)
  p.puff(coral,[0,9.36,0],[3.71,1.15,3.35])
  for(const side of [-1,1])p.cloth(coral,16,(t,s)=>[
    1.8+6*t,9.5+Math.sin(7*t)*.72+.88*side*t+s*.48,.42*(1-s*s)+.55*Math.sin(t*4),
  ],.89)
  p.shine()
  p.puff(coral,[0,14.58,0],[4.18,.46,3.93])
  p.puff(coral,[0,14.72,0],[3.23,2.53,2.79])
  p.puff(snow,[0,17.26,0],[.81,.72,.74])
  p.bar(snow,3.25,[0,15.03,0],[0,15.61,0],20,3.05)
  p.shine(0xffbf4b,.51)
  for(let i=0;i<20;i++){
    const a=tau*(i+.5)/20
    p.puff(i%2?gold:coral,[3.1*Math.sin(a),15.32,3.1*Math.cos(a)],[.21,.32,.21],.42,6)
  }
  p.shine()
  p.bar(straw,1.27,[3,7,0],[6.61,4.74,0],10)
  roll(6.53,4.77,0,1.17,1.29)
  fair.mount(frame,p,'Rolled hay and knitted cap')
  p.bar(straw,1.26,[0,0,0],[-3.52,4.49,0],9)
  roll(-3.52,4.49,0,1.68,1.2)
  p.bar(coral,1.87,[-3.88,4.42,0],[-5.81,8.22,0],12)
  p.puff(coral,[-5.91,8.22,0],[1.88,2.12,1.95],.39)
  p.puff(coral,[-3.66,7.87,0],[.76,1.6,.74],-.49)
  p.bar(snow,2,[-4.18,5.01,0],[-4.52,5.71,0],12)
  const arm=fair.mount(frame,p,'Waving mitten')
  arm.position.set(-2.87,7.68,0)
  const toss=tossMitten(fair,arm)
  fair.animate(greeter,(t,near,distance)=>{
    arm.rotation.z=-.18+(.035+.36*near)*Math.sin(2.86*t)
    toss(distance)
  })
}

// A single anchored cable carries either paper lanterns or silver stars.
// The height function also positions the pivots, so the hooks stay put.
function festoon(fair:Festival,row:T.Group,span:number,low:number) {
  const p=new Craft()
  const height=(x:number)=>low+4.7*(x/span)**2
  for(const s of [-1,1]){
    const x=s*span,h=height(x)
    p.bar(wood,.28,[x,fair.foot(row,x)-.6,0],[x,h+.27,0],8,.16)
    p.bar(ink,.22,[x,h-.72,0],[x,h+.23,0],8)
    p.shine(0xffd897,1.65)
    p.puff(gold,[x,h+.42,0],[.46,.46,.46])
    p.shine()
  }
  p.pipe(ink,.075,Array.from({length:13},(_,i)=>{
    const x=(i-6)*span/6
    return [x,height(x),0]
  }),36)
  p.shine(0xffd490,2.3)
  for(let i=-15;i<=15;i++){
    const x=i*span/16
    p.puff(snow,[x,height(x),0],[.16,.19,.16],0,6)
  }
  fair.mount(row,p,'Festoons')
  return height
}

function pleatedPaper(p:Craft,drop:number,hex:number) {
  // The bulb sits just behind the thin middle of the sheet. Its light
  // falls away quickly under the lacquered caps and the doubled hems.
  const profile=Array.from({length:25},(_,i)=>{
    const y=(i-12)*.27
    const r=3.56*Math.pow(1-(y/3.46)**2,.39)
    return new T.Vector2(r+(i%2?.062:-.048),y)
  })
  const g=new T.LatheGeometry(profile,24).translate(0,drop,0)
  const silk=p.add(hex,g),paint=g.getAttribute('color')
  const pigment=new T.Color(hex),tint=new T.Color(hex).lerp(new T.Color(0xffab49),.24)
  for(let i=0;i<silk.count;i++){
    const row=i%profile.length
    const h=(row-12)/12
    const shade=(1-.83*h*h)*(row%2?.76:.51)
    paint.setXYZ(i,pigment.r*shade,pigment.g*shade,pigment.b*shade)
    const wick=3.15*(1-h*h)**2*(row%2?1:.66)
    const core=1.42*Math.max(0,1-4*h*h)**2
    silk.setXYZ(i,tint.r*wick+core,tint.g*wick+.69*core,tint.b*wick+.22*core)
  }
  // Fine bamboo hoops and four outside ribs silhouette against the bulb.
  for(let j=-3;j<=3;j++){
    const {x:r,y}=profile[12+3*j]
    p.add(0x6c321e,new T.TorusGeometry(r+.035,.051,3,24).rotateX(Math.PI/2).translate(0,drop+y,0))
  }
  for(let j=0;j<4;j++){
    const a=tau*(j+.5)/4
    p.pipe(0x642618,.065,profile.filter((_,k)=>k%3===0).map(({x:r,y})=>
      [(r+.11)*Math.sin(a),drop+y,(r+.11)*Math.cos(a)]),12)
  }
  for(const s of [-1,1]){
    p.bar(0x431f21,1.89,[0,drop+s*3.13,0],[0,drop+s*3.73,0],16,1.47)
    p.bar(0xc78640,1.63,[0,drop+s*3.57,0],[0,drop+s*3.66,0],16)
  }
  p.shine(0xffbf62,.59)
  p.puff(gold,[0,drop-4,0],[.45,.54,.45])
  for(let j=-2;j<=2;j++){
    p.shine(j===0?gold:hex,.22)
    p.cloth(j===0?gold:hex,6,(t,side)=>[
      j*(.13+.26*t)+side*.145,drop-4.25-t*(2.39-.18*Math.abs(j)),.32*Math.sin(t*3+j),
    ],.31)
  }
  p.shine()
}

// A folded Samkomuhúsið. Turn the long bank of windows towards the
// approach. The paper is opaque at the seams and thin in the panes.
function hallLantern(p:Craft,y:number) {
  const frame=0x492619,iron=0x9a201b
  p.shine(0xffd894,.085)
  p.cut(0xfff2d2,[[-3.26,y-2.6],[3.26,y-2.6],[3.26,y+.96],[0,y+3.32],[-3.26,y+.96]],0,9.88,.04)
  p.shine()
  p.box(0x632e1a,[7.14,.38,10.45],[0,y-2.77,0])
  p.box(0x943222,[.36,.34,10.94],[0,y+3.42,0])
  for(const s of [-1,1]){
    // Two visible gold cords cradle the roof ridge below the festoon.
    p.bar(ink,.116,[0,0,0],[0,y+3.44,s*4.45],6)
    p.shine(0xffc450,.37)
    p.bar(gold,.066,[-.087,0,.067],[-.087,y+3.44,s*4.45+.067],6)
    p.shine()
    p.add(iron,new T.BoxGeometry(4.78,.32,10.83).rotateZ(-s*.625).translate(s*1.88,y+2.12,0))
    for(let z=-5;z<=5;z++){
      p.bar(0xdb4932,.068,[0,y+3.67,z],[s*3.86,y+.89,z],4)
    }
    p.box(frame,[.22,.22,10.84],[s*3.72,y+.71,0])
    p.box(0xb1a387,[.14,3.55,9.88],[s*3.28,y-.82,0])
    for(const z of [-4.93,4.93])p.box(frame,[.22,3.58,.22],[s*3.22,y-.81,z])
  }
  // The dark returns and projecting sills catch the window light.
  for(let j=0;j<8;j++){
    const z=(j-3.5)*1.19
    p.box(frame,[.19,1.86,1.01],[-3.39,y-.53,z])
    p.shine(0xffac3d,j===1||j===6?.42:6.6)
    p.box(snow,[.21,1.55,.77],[-3.42,y-.53,z])
    p.shine(0xffb44e,.54)
    p.box(wood,[.4,.13,1.11],[-3.46,y-1.46,z])
    p.shine()
    p.box(frame,[.24,.105,.9],[-3.44,y-.31,z])
  }
  for(const x of [-2.06,2.06,0]){
    const h=y+(x?-.54:1.67)
    p.box(frame,[1.49,1.72,.18],[x,h,5.03])
    p.shine(0xffb542,5.12)
    p.box(snow,[1.21,1.43,.19],[x,h,5.09])
    p.shine()
    p.box(frame,[.095,1.63,.21],[x,h,5.14])
    p.box(frame,[1.36,.095,.21],[x,h+.18,5.14])
  }
  p.box(frame,[1.63,2.61,.19],[0,y-1.29,5.05])
  p.shine(0xff6918,.36)
  p.box(0xe56e22,[1.3,2.42,.23],[0,y-1.39,5.1])
  p.shine(0xffcd64,4)
  p.box(snow,[.42,.83,.29],[.19,y-.82,5.14])
  p.shine()
  for(let i=0;i<3;i++)p.box(0x876444,[2.08,.23,.42],[0,y-2.37-.22*i,5.34+.4*i])
}

export function lanterns(fair:Festival) {
  const row=fair.place('Vorblóm · lantern garden',garden.station,0)
  const height=festoon(fair,row,32,24)
  // Daylight paper transmits only a fifth of the night-time emission.
  const lit=fair.light==='day'?22:fair.light==='aurora'?10:8
  // Leave the sky above the racing line clear, with the model hall
  // balancing an extra paper lantern at the opposite end of the row.
  for(const [i,[x,drop]] of garden.lamps.entries()){
    const rig=pivot(row,'Suspension',x,height(x),0)
    const p=new Craft(),hall=i===4,tall=i===0||i===3
    if(hall)hallLantern(p,drop)
    else{
      p.bar(ink,.074,[0,0,0],[0,drop,0],5)
      pleatedPaper(p,drop,tall?0xa01e21:0xe57920)
      rig.scale.set(tall?.85:1.01,tall?1.09:.91,tall?.85:1.01)
    }
    const wick=new T.Uniform(1)
    fair.mount(rig,p,hall?'Samkomuhúsið · paper hall':'Blossom lantern',wick)
    fair.animate(garden.station,(t,near)=>{
      const ambient=.89+.12*Math.sin(t*1.26+i*1.37)+.16*near
      wick.value=T.MathUtils.lerp(ambient,lit,fair.lanterns?.glow(i)??0)
      const swing=(.046+.14*near)*Math.sin(1.42*t+i)
      if(hall)rig.rotation.set(.031+.021*Math.sin(.73*t),.54+.064*Math.sin(.79*t),swing*.23,'YXZ')
      else rig.rotation.set(.067*Math.sin(.73*t+i),.13*Math.sin(.79*t+i),swing)
    })
  }
}

// Jewellery for the Álfadalur bend. The long silver pendants are a
// playful echo of Álfadalsfoss (docs/farm-reference.md), with alternating
// short and long points, folded brass stars and cut glass drops.
export function waterfallStars(fair:Festival) {
  const sky=fair.place('Álfadalur · starlight mobile',mobile.station,0,15)
  const height=festoon(fair,sky,35,11.32)
  for(const [i,[x,y,r,points]] of mobile.stars.entries()){
    const star=pivot(sky,'Star',x,height(x),0)
    const p=new Craft(),drop=y-height(x)
    const ice=points===8||points===6
    const edge=ice?0x427894:0xb9571d
    const key=ice?0xc1efff:0xffbd55
    const tip=(j:number,scale=1,z=0):Point=>{
      const a=j*Math.PI/points
      const reach=j%2?(points===4?.29:.41):points===8&&j%4?.76:1
      return [r*reach*scale*Math.sin(a),drop+r*reach*scale*Math.cos(a),z]
    }
    p.bar(0x74543d,.064,[0,0,0],tip(0),5)
    p.puff(gold,tip(0),[.21,.25,.21],0,6)
    for(const s of [-1,1])for(let j=0;j<points*2;j++){
      const a=tip(j,.86,r*s*.057),b=tip(j+1,.86,r*s*.057)
      p.shine(edge,.27)
      p.facet(edge,tip(j),tip(j+1),a)
      p.facet(ice?0xacd6ed:gold,a,tip(j+1),b)
      p.shine(key,j%2?.27:1.52)
      p.facet(j%2?(ice?0x34647b:0xd17e27):snow,a,b,[0,drop,s*r*.34])
      if(j%2===0){
        p.shine(0xffdf99,2.71)
        p.puff(snow,tip(j,.51,s*r*.18),[.048*r,.048*r,.048*r],0,6)
      }
    }
    p.shine(0xffc258,2.31)
    p.puff(gold,[0,drop,0],[.168*r,.168*r,.4*r],0,8)
    p.shine()
    if(points===8){
      for(const j of [-2,-1,0,1,2]){
        const u=j*.23*r
        const low=drop-r*(1.63-.26*Math.abs(j))
        p.bar(0xd4e4e5,.041,[u,drop,0],[u,low,0],5)
        for(let k=0;k<3;k++){
          const h=low+k*.19*r
          p.shine(0x99e9ff,k===0?1.82:.74)
          p.add(0xc1f4ff,new T.OctahedronGeometry(1).scale(.046*r,(k?.063:.141)*r,.05*r).translate(u,h,0))
        }
        p.shine()
      }
    }
    const pearl=new T.Uniform(1)
    fair.mount(star,p,'Folded star',pearl)
    fair.animate(mobile.station,(t,near)=>{
      pearl.value=.81+.19*Math.sin(t*1.85+i)+near*.37
      star.rotation.set(.067*Math.cos(.8*t+i),.41*Math.sin(t*.92+i),(.058+.11*near)*Math.sin(t*1.37+i))
    })
  }
}

export function tractor(fair:Festival) {
  const parade=featureAnchor('saebol-3.parade','parade.meadow')
  const meadow=fair.place('Sæból 3 · farm parade',parade,-25)
  const rig=pivot(meadow,'Red tractor on trestles',0,1.66,0)
  rig.rotation.y=.51
  const p=new Craft(),red=0xe31b26,steel=0xd2ded9
  p.box(wood,[18,3.8,9.66],[0,-1.54,0])
  for(const s of [-1,1]){
    for(let i=0;i<12;i++){
      const x=i*1.48-8.15
      p.facet(i%2?snow:coral,[x-.7,.22,4.88*s],[x+.7,.22,4.88*s],[x,-1.07,4.91*s])
    }
    p.box(ink,[11,.38,1.3],[-1,.51,s*3.47])
  }
  for(const y of [-.6,.3])p.box(gold,[18.22,.32,8.2],[0,y,0])
  p.box(ink,[13.5,2,4],[-.63,4.26,0])
  p.box(red,[8.12,4,5.71],[-3.39,7.02,0],.48)
  p.box(ink,[.52,3.16,4.89],[-7.38,6.8,0])
  for(let j=0;j<8;j++)p.box(steel,[.49,.14,4.51],[-7.48,5.52+j*.37,0])
  p.box(red,[7.01,1.3,9.9],[3.12,8.47,0],.46)
  p.box(0x336384,[6.04,5.11,5.65],[3.11,11.77,0])
  for(const s of [-1,1]){
    p.box(steel,[7,.31,.4],[3.08,10.16,3*s])
    p.box(steel,[7.42,.56,.18],[-3.52,8.16,2.84*s])
    p.shine(0xffe4ae,2.4)
    p.puff(snow,[-7.66,7.8,1.52*s],[.47,.78,.71])
    p.shine(0xffad26,1.61)
    p.puff(gold,[.14,14.52,3.65*s],[.37,.28,.16],0,7)
    p.shine()
    for(const x of [0,3.23,6.22])p.box(steel,[.36,5.6,.39],[x,11.58,s*2.98])
    for(let j=0;j<5;j++)p.box(ink,[.24,1.24,.17],[-6.3+j*.53,7.08,2.86*s])
  }
  p.box(red,[7.62,.94,7.31],[3.14,14.62,0],.34)
  p.bar(ink,.44,[-2.42,8,1.8],[-2.42,13.42,1.8])
  p.bar(steel,.52,[-2.42,13.42,1.8],[-2.42,14.54,1.8])
  p.shine(0xff9c21,1.93)
  p.puff(gold,[3,15.53,0],[.72,.71,.72])
  p.shine()
  fair.mount(rig,p,'Cab, frame and grille')
  for(const [x,r] of [[3.62,3.96],[-5.61,2.41]]){
    for(const s of [-1,1]){
      const z=s*3.47
      p.bar(ink,r,[0,0,z-1.22],[0,0,z+1.22],24)
      p.bar(steel,r*.67,[0,0,z+1.2*s],[0,0,z+1.44*s],22)
      p.bar(red,r*.49,[0,0,z+1.35*s],[0,0,z+1.61*s],14)
      for(let j=0;j<18;j++)p.add(0x253349,new T.BoxGeometry(.64,.44,2.75)
        .rotateY(.29).translate(0,r,z).rotateZ(j*tau/18))
      for(let j=0;j<6;j++){
        const a=j*tau/6
        p.puff(steel,[r*.37*Math.cos(a),r*.37*Math.sin(a),z+1.62*s],[.18,.18,.14],0,6)
      }
    }
    const wheels=fair.mount(rig,p,'Turning wheels')
    wheels.position.set(x,r+.78,0)
    fair.animate(parade,(t,near)=>wheels.rotation.z=(t*2.4+near*6.9)/r)
  }
  hayWagon(fair)
}
