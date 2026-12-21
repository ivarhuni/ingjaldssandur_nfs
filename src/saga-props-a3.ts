import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Glows, Puffs } from './cutscenes/night-lights'
import { hash } from './cutscenes/hall-day-set'
import { Parts, pivot, tau } from './story-machinery-parts'

const smooth=T.MathUtils.smoothstep

export function hotPot(){
  const root=new T.Group(),tub=new Parts(),duck=pivot(root,'Baðönd'),bird=new Parts()
  root.name='Heiti potturinn'
  const w=2.55,d=1.68
  tub.box(0x14549a,[w,.8,d],[0,.35,0],.09)
  for(const side of [-1,1]){
    tub.box(0x3399cb,[w+.18,.095,.12],[0,.795,side*(d/2-.02)],.03)
    tub.box(0x3399cb,[.12,.095,d],[side*(w/2+.02),.795,0],.03)
    tub.box(0x153d6f,[.24,.09,d],[side,0,0],.02)
    for(let i=-4;i<=4;i++)tub.box(0x176aac,[.063,.55,.074],[i*.283,.41,side*.85],.02)
    for(const y of [.18,.67])tub.box(0x2895cb,[w,.064,.058],[0,y,side*.87],.02)
    tub.box(0x124580,[.35,.1,.08],[side*1.01,.75,.89],.018)
  }
  tub.finish(root,'Fiskikar')
  const water=new T.Mesh(new T.PlaneGeometry(w-.01,d-.01,30,22),new T.MeshPhysicalMaterial({
    color:0x38bcca,roughness:.18,metalness:.06,clearcoat:.96,side:T.DoubleSide,
  }))
  water.rotation.x=-Math.PI/2
  water.position.y=.819
  root.add(water)
  const verts=water.geometry.attributes.position,steam=new Puffs(52,0xebffff,'Heiti potturinn · gufa')
  root.add(steam.mesh)
  bird.oval(0xffc300,[.133,.091,.17],[0,0,0])
  bird.oval(0xffdf1c,[.104,.106,.11],[0,.127,.078])
  bird.oval(0xff8017,[.085,.032,.084],[0,.096,.184])
  bird.oval(0xee6b19,[.062,.022,.063],[0,.076,.181])
  bird.oval(0xffce17,[.069,.045,.1],[0,.062,-.128],.8)
  for(const side of [-1,1]){
    bird.oval(0x201728,[.019,.024,.018],[side*.058,.158,.161])
    bird.oval(0xffffff,[.006,.008,.006],[side*.058,.167,.177])
    bird.oval(0xffdf25,[.028,.058,.103],[side*.111,.017,-.018],.3)
  }
  bird.finish(duck,'Öndin')
  const ripple=new Parts()
  for(let i=0;i<25;i++)ripple.oval(0x9defff,[.015+.023*hash(i),.012,.014],[(hash(i+.17)-.5)*2.3,.823,(hash(i+.4)-.5)*1.46])
  ripple.finish(root,'Loftbólur')
  return {root,frame(t:number,end:boolean){
    const turn=end?smooth(t,10.55,11.83):0
    duck.position.set(-.11+.11*turn,.856+.011*Math.sin(t*3),.49+.04*Math.sin(t*1.7))
    duck.rotation.set(.035*Math.sin(t*3),1.72*(1-turn)+.14*Math.sin(2*t)*(1-turn),.08*Math.sin(3.6*t))
    for(let i=0;i<verts.count;i++)verts.setZ(i,.008*Math.sin(t*3.6+verts.getX(i)*11+verts.getY(i)*4))
    verts.needsUpdate=true
    fastNormals(water.geometry)
    for(let i=0;i<steam.capacity;i++){
      const a=(t*.41+hash(i))%1,x=(hash(i+.21)-.5)*2.36+.15*a*Math.sin(t+i)
      steam.set(i,x,.81+a*.86,.85*(hash(i+.4)-.51),.128+.31*a,.21*Math.sin(a*Math.PI))
    }
    steam.commit(steam.capacity)
  }}
}

// Identical five-petal print on the line and caught in the brass latch.
export function flowers(){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas'),g=c.getContext('2d')
  if(!g)return
  c.width=c.height=512
  g.fillStyle='#fffdeb';g.fillRect(0,0,512,512)
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    g.save()
    g.translate(x*128+64,y*128+64);g.rotate((y*4+x)*2.39)
    g.fillStyle=(x+y)%2?'#1162b1':'#2682c4'
    for(let i=0;i<5;i++){
      g.rotate(tau/5);g.beginPath();g.ellipse(0,21,10,18,0,0,tau);g.fill()
    }
    g.fillStyle='#ffb22e';g.beginPath();g.arc(0,0,11,0,tau);g.fill();g.restore()
  }
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  return map
}

export function washLine(bare:boolean){
  const root=new T.Group(),p=new Parts()
  root.name='Snúran'
  for(const side of [-1,1]){
    p.bar(0x73504a,.055,[side*2.4,-.27,0],[side*2.4,2.68,0])
    p.box(0xf8ead1,[.15,.095,.15],[side*2.4,2.69,0],.015)
  }
  p.pipe(0xece0c8,.012,[[-2.4,2.55,0],[0,2.36,0],[2.4,2.55,0]])
  p.finish(root,'Staurar')
  const pins=[-1,1].map(side=>{
    const pin=pivot(root,'Klemma',side*1.165,2.411,0),wood=new Parts()
    for(const s of [-1,1])wood.box(0xffb166,[.06,.215,.033],[0,.046,s*.025],.008,s*.133)
    wood.bar(0x414f67,.022,[-.044,.056,0],[.044,.056,0])
    wood.finish(pin,'Viður')
    return pin
  })
  const cloth=bare?undefined:new T.Mesh(new T.PlaneGeometry(2.45,1.79,37,20),
    new T.MeshStandardMaterial({map:flowers()??null,side:T.DoubleSide,roughness:.96}))
  if(cloth){cloth.castShadow=true;root.add(cloth)}
  return {root,frame(t:number){
    pins.forEach((p,i)=>p.rotation.z=.16*Math.cos(t*4+i*.6))
    if(!cloth)return
    const {position:v,uv}=cloth.geometry.attributes
    for(let i=0;i<v.count;i++){
      const x=(uv.getX(i)-.5)*2.45,k=1-uv.getY(i),wind=5*x-5.6*t+4*k
      const flap=Math.sin(wind)+.37*Math.sin(2.4*wind+3.3*t)
      v.setXYZ(i,x+.11*k*Math.sin(wind*.54),2.36+.04*x*x-1.79*k+.14*k*k*flap,
        .023*Math.sin(x*16)+(.46+.23*flap)*k)
    }
    v.needsUpdate=true;fastNormals(cloth.geometry)
  }}
}

export function paleShape(){
  // No eyes or hooves. A bell beneath a moving hem is the only hard edge.
  const root=new T.Group(),cloth=new T.SphereGeometry(1,30,18,0,tau,0,Math.PI*.54)
  const mesh=new T.Mesh(cloth,new T.MeshStandardMaterial({color:0xf1f5ff,side:T.DoubleSide,emissive:0x7883ae,emissiveIntensity:.3}))
  root.add(mesh)
  const light=new Glows(14,'Ljósaröð'),bulbs=Array.from({length:14},(_,i)=>light.add(i%3?0xffebad:0xb7eaff,.38,.005))
  root.add(light.mesh)
  const b=new Parts()
  b.bar(0xffb738,.075,[.68,.14,0],[.68,.27,0],12,.032)
  b.oval(0xffcc76,[.024,.024,.024],[.68,.13,0])
  b.finish(root,'Bjalla')
  const pos=cloth.attributes.position,uv=cloth.attributes.uv
  return {root,frame(t:number){
    root.rotation.z=.04*Math.sin(t*9)
    for(let i=0;i<pos.count;i++){
      const a=uv.getX(i)*tau,k=1-uv.getY(i),u=Math.sin(k*Math.PI*.54)
      const r=u*(1+.073*k*Math.sin(9*a-t*7))
      pos.setXYZ(i,-.85*Math.cos(a)*r,.25+.82*Math.cos(k*1.67)+.06*k*Math.sin(6*a+t*9),.48*Math.sin(a)*r)
    }
    pos.needsUpdate=true;fastNormals(cloth)
    bulbs.forEach((l,i)=>{
      const a=i*tau/bulbs.length
      light.move(l,{x:.9*Math.cos(a),y:.48+.142*Math.sin(3*a+t*1.7),z:.53*Math.sin(a)})
      light.dim(l,.91+.27*Math.sin(t*6+i*.96))
    })
  }}
}

// Both visits use this case. The dancing glint that catches Kristján's eye
// stops at the bent handle. Only that reflection is absent on the return.
export function trophyCase(empty:boolean){
  const root=new T.Group(),stand=new Parts(),metal=new Parts(),cup=pivot(root,'Vorblóms Bikarinn',0,.817,0)
  root.name='Bikarskápur'
  const brass=0xefaa34,wood=0x7c3b2e,honey=0xe19649,cream=0xffedaa
  for(const side of [-1,1]){
    for(const z of [-.23,.23]){
      stand.box(wood,[.07,1.7,.07],[side*.474,.85,z],.012)
      stand.box(honey,[.082,.052,.086],[side*.474,.18,z],.009)
    }
    stand.box(0xbb6331,[.046,.62,.46],[side*.47,.46,0])
    stand.box(wood,[.419,.556,.052],[side*.223,.445,.204],.016)
    stand.box(0x985339,[.352,.47,.038],[side*.223,.443,.22],.018)
    stand.oval(brass,[.026,.026,.023],[side*.067,.5,.246])
  }
  stand.box(0x27314b,[.934,.971,.041],[0,1.23,-.232])
  for(const y of [.125,.771,1.69]){
    stand.box(wood,[1.07,.081,.6],[0,y,0],.015)
    stand.box(honey,[1.043,.018,.606],[0,y+.014,0])
  }
  stand.finish(root,'Mahóní')
  const door=pivot(root,'Glerhurð',.473,1.224,.279),edge=new Parts()
  for(const side of [-1,1]){
    edge.box(wood,[.94,.038,.052],[-.47,.416*side,0])
    edge.box(honey,[.025,.842,.042],[-.47+side*.449,0,0])
    const glass=new T.Mesh(new T.PlaneGeometry(.433,.82),new T.MeshPhongMaterial({
      color:0xafdbdf,opacity:.145,transparent:true,depthWrite:false,side:T.DoubleSide,shininess:95,
    }))
    glass.position.set(.47*side,1.246,0);glass.rotation.y=Math.PI/2;root.add(glass)
  }
  edge.finish(door,'Hurð')
  const pane=new T.Mesh(new T.PlaneGeometry(.879,.79),new T.MeshPhongMaterial({color:0x91b8cc,opacity:.116,transparent:true,depthWrite:false,side:T.DoubleSide,shininess:142}))
  pane.position.x=-.469
  door.add(pane)
  const latch=new Parts()
  latch.box(brass,[.149,.098,.03],[-.4,.878,.301],.012)
  latch.box(cream,[.126,.032,.042],[-.4,.89,.338],.01)
  for(const x of [-.45,-.35])latch.oval(0x78513c,[.009,.009,.007],[x,.856,.325])
  latch.finish(root,'Messing')
  metal.bar(0x271829,.169,[0,0,0],[0,.056,0],36,.156)
  metal.bar(brass,.156,[0,.052,0],[0,.073,0],36,.148)
  metal.bar(0xffbe42,.138,[0,.072,0],[0,.135,0],36,.057)
  metal.bar(honey,.045,[0,.13,0],[0,.241,0],32)
  metal.oval(brass,[.079,.048,.079],[0,.17,0])
  metal.add(0xffc936,new T.LatheGeometry([[.038,.224],[.111,.238],[.171,.28],[.221,.389],[.235,.51],[.25,.57],[.244,.59],[.225,.59],[.215,.5],[.202,.393],[.16,.29],[.046,.25]].map(([x,y])=>new T.Vector2(x,y)),40))
  for(const [h,r] of [[.249,.134],[.288,.184],[.526,.243],[.58,.25]])
    metal.add(cream,new T.TorusGeometry(r,.012,8,36).rotateX(Math.PI/2).translate(0,h,0))
  for(const s of [-1,1]){
    const tilt=s===1?-.065:0
    metal.pipe(0xffc340,.022,[[s*.216,.49,0],[s*.306,.545+tilt,0],[s*.385,.526+tilt,0],[s*.392,.438+tilt,0],[s*.304,.355,0],[s*.179,.309,0]])
    metal.oval(cream,[.028,.027,.03],[s*.377,.52+tilt,0])
  }
  metal.add(0xffe089,new T.CircleGeometry(.072,8).translate(0,.448,.237))
  metal.finish(cup,'Gull',new T.MeshStandardMaterial({vertexColors:true,metalness:.56,roughness:.24,emissive:0x4d2403,emissiveIntensity:.6,side:T.DoubleSide}))
  cup.visible=!empty
  const glint=new Glows(3)
  glint.add(0xffbf60,.51,0,0,1.3,.22,.39,0)
  glint.add(0xffefab,.32,0,.378,1.283,.073)
  glint.add(0xffedbf,.25,0,-.247,1.395,.04)
  root.add(glint.mesh)
  const dust=new Parts()
  dust.add(0xb59b86,new T.PlaneGeometry(.906,.494).rotateX(-Math.PI/2).translate(0,.813,0))
  dust.add(0x72392d,new T.CircleGeometry(.17,48).rotateX(-Math.PI/2).translate(0,.815,0))
  dust.add(0xdfaf7a,new T.RingGeometry(.166,.174,48).rotateX(-Math.PI/2).translate(0,.816,0))
  for(let i=0;i<120;i++){
    const x=hash(i)*.9-.45,z=hash(i+.84)*.45-.225
    if(x*x+z*z>.034)dust.add(i%3?0x765748:0xead2a6,new T.CircleGeometry(.002+hash(i+.45)*.004,4).rotateX(-Math.PI/2).translate(x,.814,z))
  }
  if(empty){
    dust.pipe(0xffeed8,.005,[[-.39,.914,.361],[-.35,.947,.366],[-.307,.926,.324],[-.329,.864,.29],[-.251,.838,.249],[-.224,.818,.14],[-.174,.823,.18]])
    const shred=new T.Mesh(new T.PlaneGeometry(.117,.123),new T.MeshStandardMaterial({map:flowers()??null,side:T.DoubleSide}))
    const uv=shred.geometry.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.25,uv.getY(i)*.25)
    shred.position.set(-.274,.887,.305);shred.rotation.set(-.82,.23,.25)
    root.add(shred)
  }
  dust.finish(root,'Hringur í rykinu')
  return {root,frame(t:number){
    pane.material.opacity=empty?.116+.78*(1-smooth(t,4.28,5.32)):.116
    door.rotation.y=empty?smooth(t,4.28,5.52)*1.62:0
    glint.mesh.visible=!empty
    glint.dim(1,2.5*Math.exp(-((t-14.63)**2)/.043))
    glint.dim(2,1.3*Math.exp(-((t-12.41)**2)/.064))
  }}
}

// A gold thread draws the same crooked handle on the title as in the case.
export function cupCard(missing:boolean){
  const root=new T.Group()
  const ground=new T.Mesh(new T.PlaneGeometry(28,14),new T.MeshBasicMaterial({color:0x040711,toneMapped:false}))
  ground.position.z=-.1
  root.add(ground)
  const path=[[-.44,-.77],[-.39,-.67],[-.16,-.61],[-.09,-.44],[-.12,-.28],[-.42,-.16],[-.55,.045],[-.81,.166],[-.92,.43],[-.86,.58],[-.65,.55],[-.57,.27],[-.53,.68],[.53,.68],[.57,.29],[.71,.52],[.9,.42],[.88,.19],[.68,.071],[.55,.02],[.42,-.16],[.12,-.28],[.09,-.44],[.16,-.61],[.39,-.67],[.44,-.77],[-.44,-.77]]
  const curve=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3(x,y,0)))
  const group=pivot(root,'Gullþráður',missing?-.67:0,0,0)
  const tube=new T.TubeGeometry(curve,192,.024,8),line=new T.MeshBasicMaterial({color:0xffcd52,toneMapped:false})
  group.add(new T.Mesh(tube,line))
  const light=new Glows(2)
  light.add(0xffaf2f,.62,0,0,0,0,1.2,0);light.add(0xfff2bf,.18)
  group.add(light.mesh)
  if(missing){
    const question=new T.CatmullRomCurve3([[-.37,.32],[-.29,.64],[.16,.71],[.372,.5],[.238,.166],[.02,-.07],[0,-.35]].map(([x,y])=>new T.Vector3(1+x,y,0)))
    root.add(new T.Mesh(new T.TubeGeometry(question,45,.054,9),line),new T.Mesh(new T.SphereGeometry(.078).translate(1,-.68,0),line))
  }
  return {root,frame(t:number){
    const u=missing?1:Math.min(1,t/1.6),at=curve.getPointAt(Math.min(1,t/1.6))
    tube.setDrawRange(0,Math.ceil(u*192)*48)
    light.move(0,at);light.move(1,at)
    light.mesh.visible=!missing&&t<1.84
  }}
}

// A harbour built round the show deck. Everything on the far side of the
// tyres is scenery. The only things to hit are the posts and fish crates.
export function wharf(deck:T.Group){
  const dock=pivot(deck,'Höfnin'),parts=new Parts(),slate=0x243e59,ivory=0xfff2ce,red=0xcc3637
  const water=new T.Mesh(new T.RingGeometry(26.2,55,80).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x216583,roughness:.26,metalness:.48}))
  water.position.y=.012
  dock.add(water)
  // Long corrugated sides, locking bars on the ends. No target yellow.
  for(const side of [-1,1]){
    parts.box(slate,[11,1.3,34],[side*34,-.44,0])
    for(const z of [-10,-1,8])for(let row=0;row<(z*side<=1?2:1);row++){
      const x=31.8*side,y=1.74+row*3
      const colour=[0x186795,0xc44236,0x20776b,0x8b3341][(row*2+(z+10)/9+(side+1)/2)%4]
      parts.box(colour,[3,2.9,8.75],[x,y,z])
      for(let n=-7;n<=7;n++)parts.box(colour,[3.16,2.57,.11],[x,y,z+n*.53])
      for(const end of [-1,1]){
        parts.box(slate,[3.18,.12,8.78],[x,y+1.42*end,z])
        for(const bar of [-1,1])parts.box(0xb9c6ca,[.056,2.85,.08],[x+.77*bar,y,z+4.41*end])
      }
    }
    // A trussed dock crane, with a chain and hook hanging over the water.
    const x=side*33,z=-side*19,paint=0xde6230
    for(const edge of [-1,1])parts.bar(paint,.28,[x+edge*2,.1,z],[x+edge,9.5,z],6)
    parts.box(paint,[5,.45,3],[x,9.4,z])
    parts.box(ivory,[2.68,2.45,2.4],[x,10.71,z])
    parts.box(slate,[2.71,1.02,2.56],[x,11,z])
    const boom=(u:number,v:number):[number,number,number]=>[x-side*u,12.08+u*.37+v,z]
    for(const edge of [0,1.1])parts.bar(paint,.13,boom(-3,edge),boom(17,edge),6)
    for(let n=-3;n<17;n++)parts.bar(paint,.08,boom(n,n%2?1.1:0),boom(n+1,n%2?0:1.1),5)
    parts.bar(slate,.05,boom(16,0),[x-side*16,10,z],6)
    parts.box(red,[.71,1,.7],[x-side*16,9.9,z])
    parts.add(slate,new T.TorusGeometry(.43,.1,6,14,4.8).rotateZ(1.13).translate(x-side*16,9.11,z))
  }
  parts.finish(dock,'Kranar og gámar')
  const boats=[-1,1].map(side=>{
    const trawler=pivot(dock,'Fiskibátur',side*2,0,side*34),p=new Parts(),hull=side<0?0x0f4b7a:0x9a2d31
    trawler.rotation.y=side*Math.PI*.48
    p.profile(hull,5.1,0,[[-10,3.6],[-7,-.2],[7.4,-.2],[8.3,2.55],[-4,2.55]],.1)
    p.box(ivory,[5.18,.36,15],[0,2.45,.71])
    p.box(0xeee5ca,[4.42,3.25,5.4],[0,4.1,-1.4])
    p.box(red,[4.8,.27,5.85],[0,5.84,-1.4])
    for(const s of [-1,1]){
      for(let i=0;i<4;i++)p.box(slate,[.11,1.14,1.05],[s*2.21,4.79,-3.19+i*1.23])
      for(let i=0;i<4;i++)p.add(0x17242c,new T.TorusGeometry(.4,.16,6,14).rotateY(Math.PI/2).translate(s*2.58,1.72,-5+i*3.4))
      p.bar(ivory,.05,[s*2,2.51,6],[0,10,-.2],6)
      p.bar(ivory,.05,[s*2,3,-7],[0,10,-.2],6)
    }
    p.bar(ivory,.11,[0,5.8,-.2],[0,10.5,-.2])
    p.box(slate,[3.2,.18,.2],[0,8.7,-.2])
    for(const s of [-1,1])p.oval(s<0?0xdd4639:0x32eac9,[.22,.2,.22],[1.52*s,8.81,-.2])
    p.finish(trawler,'Stýrishús og dekk')
    return trawler
  })
  return (t:number)=>boats.forEach((boat,i)=>{
    boat.rotation.z=.019*Math.sin(t*1.9+i)
    boat.position.y=.12*Math.sin(t*2.1+i)
  })
}

// The family home has a plain gable. A flight of timber steps, a lit
// fanlight and pots of summer flowers give Bettý somewhere to see them off.
export function shorePorch(){
  const root=new T.Group(),p=new Parts(),cream=0xffebc2,paint=0x226877,wood=0x995d42
  for(let i=0;i<4;i++){
    const y=.21-.124*i
    p.box(wood,[4.35,.3,.43],[0,y-.39,.21+i*.37])
    p.box(cream,[4.45,.05,.44],[0,y-.21,.21+i*.37])
  }
  for(let i=-4;i<=4;i++)p.box(wood,[.46,.15,2.15],[.47*i,-.1,-.94])
  for(const s of [-1,1]){
    for(const z of [-1.83,-.83,.19,.89]){
      p.box(cream,[.097,1.25,.097],[s*1.99,.36,z])
      p.oval(0xffc675,[.092,.092,.092],[s*1.99,1,z])
    }
    p.bar(paint,.078,[s*1.99,.87,-1.93],[s*1.99,.87,.93])
    p.bar(cream,.043,[s*1.99,.51,-1.93],[s*1.99,.51,.93])
    const x=1.46*s
    p.bar(0x9c4d38,.151,[x,.01,-.28],[x,.41,-.28],9,.265)
    p.bar(cream,.28,[x,.36,-.28],[x,.39,-.28],9)
    for(let i=0;i<19;i++){
      const a=i*2.4,r=.31*hash(i+.17),y=.56+hash(i+.23)*.22
      const xx=x+Math.cos(a)*r,z=-.28+Math.sin(a)*r
      p.bar(0x659353,.037,[x,.41,-.28],[xx,y,z],4)
      p.oval(i%2?0xffb646:0xf95765,[.069,.062,.066],[xx,y,z])
    }
  }
  p.box(cream,[1.89,2.73,.17],[0,1.31,-1.32])
  p.box(paint,[1.64,2.53,.19],[0,1.24,-1.26])
  for(const s of [-1,1]){
    p.box(0x174456,[.586,.648,.075],[s*.347,.58,-1.14])
    for(const y of [1.33,1.97])p.box(0xffd185,[.56,.56,.067],[s*.33,y,-1.14])
    p.box(cream,[.86,.08,2.1],[s*.805,2.53,-.59])
    p.bar(cream,.045,[s*1.02,1.8,-1.22],[s*1.02,2.54,.26])
  }
  p.oval(0xeeb650,[.069,.069,.076],[.65,1.03,-1.065])
  p.box(paint,[2.82,.114,1.91],[0,2.63,-.48])
  p.box(cream,[2.87,.105,.15],[0,2.61,.474])
  p.finish(root,'Tröppurnar')
  const light=new T.PointLight(0xffb779,4.8,5.2)
  light.position.set(.55,2.31,.96)
  root.add(light)
  return root
}
