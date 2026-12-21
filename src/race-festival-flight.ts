import { fastNormals } from './fast-normals'
import * as T from 'three'
import { featureAnchor } from './course-cards'
import { RunwaySalute } from './runway-salute'
import { blue, coral, Craft, gold, ink, pivot, rose, sea, snow, tau, wood, type Festival } from './race-festival-kit'

function pennants(p:Craft,x:number,y:number,length:number,colors:number[]) {
  colors.forEach((color,i)=>{
    const lane=i-(colors.length-1)*.5
    p.shine(color,.23)
    p.cloth(color,24,(t,side)=>[
      x-length*t,
      y+lane*(.61+1.2*t)+side*(.3-.12*t)-t*2+Math.sin(t*10-i*.57)*t*1.45,
      (1-side*side)*.18+.84*t*Math.cos(t*7+i),
    ],1+.09*lane)
  })
  p.shine()
}

export function sheep(fair:Festival) {
  // A ewe and two lambs with curly wool, hooves, ear linings and a brass
  // bell. The flapping ends of their scarves trail back over the meadow.
  const kites=featureAnchor('brekka.kites','sheep.kites')
  for(const [i,[station,x,h,size]] of [[kites,-23,15,1.17],[kites+24,26,18,.7],[kites+80,-18,17,.85]].entries()){
    const tether=fair.place('Brekka · sheep kite',station,x,h,size)
    fair.anchor(tether)
    const kite=pivot(tether,'Sail')
    const p=new Craft(),scarf=[coral,sea,rose][i]
    pennants(p,-3.9,.5,14,[scarf,gold,sea])
    for(const s of [-1,1])for(const z of [-1,1]){
      const a=s*2.66,b=z*1.48
      p.bar(ink,.44,[a,-1,b],[a-.7,-3.8,b],8,.34)
      p.puff(ink,[a-.79,-3.85,b],[.71,.53,.53],.32)
    }
    p.puff(snow,[0,0,0],[5.31,3.54,3.72],0,16)
    for(let j=0;j<11;j++){
      const a=j*tau/11
      p.puff(snow,[4.36*Math.cos(a),2.74*Math.sin(a),.63],[1.69,1.56,2.59],a)
    }
    for(const s of [-1,1])p.puff(snow,[s*1.88,1.36,2.38],[2.14,1.81,1.7])
    p.shine(scarf,.21)
    p.puff(scarf,[3.51,-.53,2.36],[2.98,.92,2.24],.04)
    p.shine(0xffb03d,.48)
    p.bar(gold,.68,[3.96,-2.08,4],[3.96,-1.03,4],10,.34)
    p.shine(0xffdc8b,1.34)
    p.add(gold,new T.TorusGeometry(.66,.088,5,14).rotateX(Math.PI/2).translate(3.96,-2.06,4))
    p.shine()
    p.puff(ink,[3.96,-2.16,4],[.26,.25,.26])
    // Brass clasps and fine wool curls catch the light on the dark side.
    for(let j=0;j<6;j++){
      const a=j*tau/6
      p.puff(j%2?snow:gold,[2.24+.32*Math.cos(a),-.9+.32*Math.sin(a),4.34],[.21,.21,.14],0,6)
    }
    for(let j=0;j<5;j++){
      const x=-4.18+1.2*j
      p.puff(0xffedce,[x,-1.04+.32*Math.sin(2*j),3.45-.09*x*x],[.85,.74,.64],0,8)
    }
    p.puff(ink,[3.92,1.3,3.12],[2.27,2.51,1.84],-.19,14)
    for(const s of [-1,1]){
      p.puff(ink,[3.71+s*2.49,2.54,3.26],[1.4,.71,.55],s*.42)
      p.puff(rose,[3.71+s*2.69,2.6,3.65],[.81,.36,.21],s*.42)
      p.puff(snow,[4+s*.96,1.52,4.71],[.52,.62,.37])
      p.puff(ink,[4.1+s*.96,1.5,5.01],[.28,.38,.18])
      p.puff(snow,[4.04+s*.96,1.67,5.18],[.101,.12,.11],0,6)
    }
    p.puff(0xf8b89e,[4.24,.14,4.55],[1.21,.88,.65])
    for(const s of [-1,1])p.puff(ink,[4.24+s*.41,.26,5.16],[.14,.24,.08],.25*s,6)
    for(let j=0;j<3;j++)p.puff(snow,[2.63+j*1.07,3.3+.38*Math.sin(j*2),3.68],[.96,.94,.91])
    fair.mount(kite,p,'Wool, bell and ribbons')
    fair.animate(station,(t,near)=>{
      kite.position.y=1.06*Math.sin(1.2*t+i)+1.21*near
      kite.rotation.set(.03*Math.cos(t),.26+.13*Math.sin(.71*t+i),.11*Math.sin(t+i)+.24*near)
    })
  }
}

// Keep the peg, rope and whale in their original two draws. Paying out
// the upper end of the rope puts it inside the rising belly throughout.
function whaleShape(mesh:T.Mesh, ropeLift:number) {
  const g=mesh.geometry
  const {position,silk}=g.attributes
  const delta=new T.BufferAttribute(new Float32Array(3*position.count),3)
  for(let j=0;j<position.count;j++){
    const y=position.getY(j)
    if(ropeLift){
      if(y>-.5)delta.setY(j,ropeLift)
    }else if(position.getX(j)>-4 && y>3 && silk.getX(j)>0){
      // Only the two jets and their drops carry light above the eyes.
      // Fan out from the blowhole. The drops trail the crown of spray.
      const x=position.getX(j)-2.61
      const spray=silk.getW(j)>0 ? 1-.95*silk.getW(j) : T.MathUtils.smoothstep(y,4.2,7)
      delta.setXYZ(j,.54*x*spray,5.3*spray,0)
    }
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=[delta]
  mesh.updateMorphTargets()
  g.computeBoundingSphere()
  g.boundingSphere!.radius+=1.2
  return mesh.morphTargetInfluences!
}

function crest(t:number,start:number,peak:number,end:number) {
  return T.MathUtils.smoothstep(t,start,peak)*(1-T.MathUtils.smoothstep(t,peak,end))
}

export function whale(fair:Festival) {
  // Present the pair broadside to the fork exit, across the open field.
  // From the driver's seat the parent is left of the calf, clear of the
  // item rack and the strip's rising chevrons throughout their answer.
  const balloons=featureAnchor('saebol.whales','whale.balloons'),surface=featureAnchor('saebol.whales','whale.surface')
  for(const [i,[station,x,h,size]] of [[balloons,90,15,1.28],[balloons-40,137,16,1.02]].entries()){
    const float=fair.place('Sæbólsvík · whale balloon',station,x,h,size)
    float.rotation.y+=Math.atan2(x,66)-Math.atan2(x,220)
    const rise=7/size
    const rope=whaleShape(fair.anchor(float),rise)
    const body=pivot(float,'Surfacing')
    const p=new Craft(),coat=i?sea:blue
    p.puff(coat,[1,0,0],[8.53,4.7,4.67],0,24)
    p.puff(snow,[1.36,-1.52,0],[7.84,3.66,4.46],.08,24)
    p.puff(coat,[-6,.61,0],[5.54,2.27,2.44],-.35,14)
    p.puff(coat,[-10.39,3.19,0],[2.03,1.38,1.34],-.87)
    for(const s of [-1,1]){
      p.puff(coat,[-10.93+s*2.1,5.24,0],[3.53,1.23,1.74],s*.49)
      p.puff(ink,[5.39,.54,s*3.98],[.82,.87,.5])
      p.puff(snow,[5.56,.87,s*4.42],[.24,.25,.14])
      p.puff(rose,[3.85,-.53,s*4.28],[.83,.42,.29])
      p.puff(coat,[-1.7,-2.54,s*4.03],[3.79,1.32,.95],.52)
      p.pipe(ink,.1,[[6.18,-.45,s*3.69],[6.78,-1.03,s*3.3],[8.5,-.9,s*2.24],[9.41,-.45,0]])
      p.shine(0xaffbff,.72)
      for(let j=0;j<4;j++)p.puff(sea,[.2-j*1.35,2.11-.24*j,s*(4.12-.11*j)],[.47,.39,.28],0,8)
      p.shine(0x49dcec,.37)
      p.pipe(sea,.33,[[2.6,4,0],[2.61+s*.34,6.18,0],[2.61+s*1.53,7.34,0],[2.61+s*3,7.1,0]])
      p.puff(sea,[2.61+s*3.51,6.85,0],[1.02,.68,.68],-s*.59)
      p.shine(0xa2f7ff,.83)
      for(let j=0;j<4;j++){
        const x=2.61+s*(4.31+j*.39),y=5.96-.66*j
        const r=.29-j*.037
        const drop=p.puff(snow,[x,y,.07],[r,1.46*r,r],s*.33,7)
        for(let k=0;k<drop.count;k++)drop.setW(k,.22+.1*j)
      }
      p.shine()
    }
    const fountain=whaleShape(fair.mount(body,p,'Baleen, flukes and fountain'),0)
    fair.animate(station,(t,near,distance)=>{
      const phase=fair.whales?.phase(i?1:-1)??0
      // Nose first, then a fan of water and a last flick of the flukes.
      // Leave the speed strip and shell jump to the driver.
      const room=1-T.MathUtils.smoothstep(distance,surface-40,surface)
      const lift=room*crest(phase,0,.63,1.61)
      const nod=room*(.52*crest(phase,0,.42,.96)-.26*crest(phase,.79,1.19,1.67))
      rope[0]=lift
      fountain[0]=room*crest(phase,.31,.82,1.52)
      body.position.y=1.49*Math.sin(.95*t+i)+near*1.63+rise*lift
      body.rotation.x=-.27*lift
      body.rotation.z=.045+.13*Math.cos(.95*t+i)+near*.27+nod
      body.rotation.y=-.08+.15*Math.sin(.61*t+i)
    })
  }
}

export function windsocks(fair:Festival) {
  const socks=featureAnchor('saebol-1.windsocks','windsocks')
  for(const [i,[station,x,h,length]] of [[socks,34,13,1],[socks+44,22,20,.86],[socks+90,36,15,1.12]].entries()){
    const post=fair.place('Sæból 1 · cod windsock',station,x)
    const p=new Craft(),color=[coral,sea,gold][i],trim=[gold,blue,coral][i]
    p.bar(wood,.19,[0,-1,0],[0,h,0],8,.11)
    p.shine(0xffcf74,1.4)
    p.puff(gold,[0,h+.2,0],[.38,.38,.38])
    p.shine()
    for(const s of [-1,1])p.bar(snow,.048,[0,h,0],[-2,h+s*1.9*length,0],5)
    fair.mount(post,p,'Pole and bridle')
    const sock=pivot(post,'Swimming in the wind',-2,h,0)
    sock.scale.setScalar(length)
    p.bar(color,1.96,[0,0,0],[-3,0,0],16,2.72)
    p.bar(color,2.72,[-3,0,0],[-12,0,0],16,.91)
    p.shine(0xffcc82,.46)
    p.add(snow,new T.TorusGeometry(2,.21,6,20).rotateY(Math.PI/2))
    p.shine()
    p.bar(ink,1.81,[.02,0,0],[.1,0,0],16)
    p.cut(trim,[[-11,0],[-16.5,2.71],[-15,0],[-16.5,-2.71]],0,.52)
    for(const s of [-1,1]){
      p.cut(trim,[[-4,s],[-8.71,3.5*s],[-7.91,1.2*s]],0,.33)
      p.puff(snow,[-2.57,.34,2.47*s],[1.51,1.51,.54])
      p.puff(ink,[-2.23,.31,2.91*s],[.85,.85,.29])
      p.puff(snow,[-1.98,.61,3.17*s],[.24,.24,.18],0,7)
      for(let j=0;j<4;j++){
        const r=2.37-.36*j,xc=-4.8-1.76*j
        p.shine(j%2?trim:0xffd796,.35)
        p.pipe(j%2?trim:snow,.17,Array.from({length:9},(_,k)=>{
          const a=(k-4)*.28
          return [xc+.72*(1-Math.cos(3*a)),r*Math.sin(a),s*r*Math.cos(a)]
        }),12)
      }
      p.shine()
      for(let j=0;j<3;j++)for(const side of [-1,1]){
        const y=s*(.45+.82*j)
        p.bar(j===1?snow:color,.11,[-11.85,.22*s,side*.27],[-15.48-.34*j,y,side*.27],5,.068)
      }
    }
    // Give the bellows, scales and trailing fork a single travelling wave.
    // Keep the lip and bridle fixed at the upwind end.
    const skin=fair.mount(sock,p,'Scalloped silk and forked tail').geometry.attributes
    for(let j=0;j<skin.silk.count;j++)skin.silk.setW(j,T.MathUtils.smoothstep(-skin.position.getX(j),3,17))
    fair.animate(station,(t,near)=>{
      sock.rotation.z=.29-.2*near+.105*Math.sin(t*2.1+i)
      sock.rotation.y=.17*Math.cos(t*1.2+i)+.2
    })
  }
}

export function terns(fair:Festival) {
  const mobiles=featureAnchor('villingadalur.mobiles','terns.mobiles')
  for(const [i,[station,x,h,size]] of [[mobiles,-27,15,1.1],[mobiles+34,25,16,.87],[mobiles+86,-27,17,.72]].entries()){
    const float=fair.place('Villingadalur · tern mobile',station,x,h,size)
    const bird=pivot(float,'Glide')
    const p=new Craft()
    p.puff(snow,[0,-.31,0],[1.95,1.84,4.41],0,14)
    p.puff(snow,[0,.49,3.42],[1.8,1.8,1.78])
    p.puff(ink,[0,1.12,3.56],[1.86,1.44,1.84])
    p.shine(coral,.36)
    p.bar(coral,.78,[0,.33,4.91],[0,-.27,8.4],9,.08)
    p.shine()
    for(const s of [-1,1]){
      p.puff(snow,[s*1.27,1.04,4.85],[.39,.43,.37])
      p.puff(ink,[s*1.27,1.04,4.96],[.32,.35,.35])
      p.bar(snow,.77,[s*.63,-.18,-2.06],[s*2.37,1.63,-9.05],5,.07)
    }
    fair.mount(bird,p,'Black cap and forked tail')
    for(const s of [-1,1]){
      const wing=pivot(bird,'Wing',s*1.14,.31,.83)
      wing.scale.x=s
      p.cloth(snow,15,(t,side)=>[12*t,3*Math.sin(Math.PI*t)-t+(1-side*side)*.59,side*(1-t)*3-3*t*t])
      for(let j=0;j<7;j++){
        const t=.36+j*.085,y=3*Math.sin(Math.PI*t)-t
        p.bar(j>2?ink:0xcfe8f6,.58,[12*t,y,-3*t*t],[12*t+1.39,y-.43,-3.3],6,.12)
      }
      p.shine(0xffdf96,.64)
      for(let j=1;j<7;j++){
        const t=j/8
        p.puff(gold,[12*t,3*Math.sin(Math.PI*t)-t,3*(1-t)-3*t*t],[.23,.18,.19],0,6)
      }
      p.shine()
      const skin=fair.mount(wing,p,'Paper feathers').geometry.attributes
      for(let j=0;j<skin.silk.count;j++)skin.silk.setW(j,.28*T.MathUtils.smoothstep(skin.position.getX(j),0,12))
      fair.animate(station,(t,near)=>wing.rotation.z=s*(.04+(.11+.32*near)*Math.sin(t*2+i)))
    }
    fair.animate(station,(t,near)=>{
      bird.position.y=Math.cos(t*2+i)+1.4*near
      bird.rotation.set(.12,.54+.18*Math.sin(.88*t+i),.19*Math.sin(.94*t+i))
    })
  }
}

// The centre of each gore's diamond rises above its two seams. The paired
// rows put crisp edges on the weave without splitting the surface normals.
// [height on seam, extra height in middle of panel, fabric swatch]
const envelope=[
  [9.13,0,2],[8.96,0,2],[8.88,0,0],[8.18,0,0],[7.1,0,0],[5.38,0,0],
  [2.36,1.52,0],[2.25,1.52,2],[1.86,1.52,2],[1.74,1.52,3],
  [1.46,.65,3],[1.34,.65,1],[1.16,-.65,1],[1.04,-.65,3],
  [.76,-1.52,3],[.64,-1.52,2],[.25,-1.52,2],[.14,-1.52,0],
  [-2.38,0,0],[-4.43,0,0],[-6.4,0,0],[-7.98,0,0],[-8.07,0,2],[-8.82,0,2],
]
const silks=[
  [0x096a82,0x154677,0x132847],
  [0xc4213d,0xf54331,0x4d2146],
  [0xa8296b,0xe74780,0x492466],
]
const peaks=[-1.04,-.48,.71,1.74,1.49,1.63,.55,-.71,-1.04]
const bands=[2.31,2.21,1.88,1.78,1.14,1.05,.19,.09,-.19,-.29,-.82,-.92]

// Three original festival patterns. The cool one echoes the uneven snowy
// ledges of Þorsteinshornið. The far rose one follows a bend of Áin.
// See docs/landmarks.md for the geographic references.
function panelHeight(balloon:number,row:number,j:number,u:number) {
  const [base,rise]=envelope[row]
  if(row<6||row>17||balloon===1)return base+rise*(1-Math.abs(2*u-1))
  if(balloon===2){
    const a=(j+u)*tau/8
    const bend=.68*Math.sin(a)+.31*Math.cos(a*2)
    return 1.3+bend+(base-1.25)*.86
  }
  const ridge=T.MathUtils.lerp(peaks[j%8],peaks[j%8+1],u)
  return bands[row-6]+ridge*(row<10?1:row<12?.8:.21)
}

function gore(p:Craft,balloon:number,j:number,night:boolean) {
  const palette=silks[balloon]
  const across=[0,.052,.26,.5,.74,.948,1]
  const cloth=new T.PlaneGeometry(1,1,across.length-1,envelope.length-1)
  const pos=cloth.getAttribute('position')
  const dye=[palette[j%2],palette[1-j%2],palette[2],0xffedc1].map(hex=>new T.Color(hex))
  const shadow=new T.Color(0x241950)
  for(let i=0;i<pos.count;i++){
    const u=across[i%across.length]
    const y=panelHeight(balloon,Math.floor(i/across.length),j,u)
    // Ellipsoidal crown, parabolic taper and sixteen softly inflated lobes.
    const r=y>0?7.54*Math.sqrt(1-((y-1.28)/7.9)**2):7.44+.16*y-.047*y*y
    const radius=r*(1+.036*Math.sin(u*Math.PI))
    const a=(j+u)*tau/16
    pos.setXYZ(i,Math.sin(a)*radius,y,Math.cos(a)*radius)
  }
  fastNormals(cloth)
  const lamp=p.add(snow,cloth),paint=cloth.getAttribute('color')
  const base=new T.Color()
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),row=Math.floor(i/across.length)
    const panel=dye[balloon===2&&row>=10&&row<=13?3:envelope[row][2]]
    const seam=[.39,.83,.98,1,.98,.83,.39][i%across.length]
    const throat=T.MathUtils.smoothstep(-y,1,9)
    const shade=night?.43*T.MathUtils.smoothstep(y,3,9):.34*throat
    base.copy(panel).lerp(shadow,shade).multiplyScalar(seam*(.96-.23*throat))
    paint.setXYZ(i,base.r,base.g,base.b)
    // Warm light travels furthest up pale dye. Reinforced tape at each
    // seam casts a shadow even when the burner is at full pressure.
    const heat=seam*(.026+1.74*Math.exp(-.23*(y+9)))*(balloon===0?.37+.63*throat:1)
    lamp.setXYZ(i,heat*(.25+panel.r+.51*throat*(1-panel.r)),heat*(.052+.33*throat+.62*panel.g),heat*(.013+.11*panel.b))
  }
}

function wicker(p:Craft) {
  // A dark open mouth leaves room for the flame. Split each suspension
  // cable at the burner frame and pick out the inside edge in firelight.
  p.add(ink,new T.CylinderGeometry(2.47,2.12,.59,24,1,true).translate(0,-8.95,0))
  p.shine(0xff9d49,.73)
  p.add(0x7e462b,new T.TorusGeometry(2.11,.12,5,24).rotateX(Math.PI/2).translate(0,-9.23,0))
  p.shine(0xffbb52,.32)
  for(const s of [-1,1])for(const z of [-1,1]){
    p.bar(ink,.071,[1.5*s,-9.22,1.5*z],[.89*s,-10.82,.89*z],5)
    p.bar(wood,.093,[.89*s,-10.82,.89*z],[1.22*s,-11.9,1.22*z],5)
  }
  for(const s of [-1,1]){
    p.box(ink,[1.95,.14,.13],[0,-10.83,s*.89])
    p.box(ink,[.13,.14,1.95],[s*.89,-10.83,0])
  }
  p.box(ink,[1.79,.14,.49],[0,-10.83,0])
  p.bar(ink,.39,[0,-10.8,0],[0,-10.51,0],10,.57)
  const flame=new T.CylinderGeometry(.9,.47,.84,12,3).translate(0,-10.12,0)
  const silk=p.add(0xff922f,flame),pos=flame.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const rise=Math.max(0,pos.getY(i)+10.54)
    silk.setXYZW(i,5.6-4*rise,3.25-3.52*rise,1.09-1.23*rise,-1.47*rise)
  }
  p.shine()
  p.box(0x64311f,[2.62,1.73,2.62],[0,-12.58,0])
  for(let j=0;j<7;j++){
    p.shine(0xff9a35,.24*(1-j/7)**2)
    p.box(j%2?0xb36b32:0xd58d47,[2.7-j*.01,.15,2.7-j*.01],[0,-11.96-j*.22,0])
  }
  p.shine()
  for(const s of [-1,1])for(const x of [-1,0,1]){
    p.box(wood,[.13,1.74,.11],[1.11*x,-12.58,1.34*s])
    p.box(wood,[.11,1.74,.13],[1.34*s,-12.58,1.11*x])
  }
  p.shine(0xffc268,.48)
  p.box(0xc58950,[2.93,.23,2.93],[0,-11.75,0])
}

export function balloons(fair:Festival) {
  const ascent=featureAnchor('hals.balloons','balloons')
  for(const [i,[station,x,h,size]] of [[ascent,30,19.85,.84],[ascent+35,-33,21,.96],[ascent+113,43,29,1.3]].entries()){
    const tether=fair.place('Háls · balloon ascent',station,x,h,size)
    const basket=pivot(tether,'Ascending')
    const p=new Craft(),burner=new T.Uniform(1)
    for(let j=0;j<16;j++)gore(p,i,j,fair.light==='aurora')
    p.bar(silks[i][2],1.03,[0,9.1,0],[0,9.18,0],16,.83)
    wicker(p)
    fair.mount(basket,p,'Stitched envelope and wicker basket',burner)
    fair.animate(station,(t,near)=>{
      const cycle=.91*t+(i-1)*tau/3
      const burn=T.MathUtils.smootherstep(Math.cos(cycle),-.27,.89)
      burner.value=.42+.18*near+burn*(.83+.036*Math.sin(t*8.3))
      // Lift follows the heat, with a small pendulum motion in the sling.
      basket.position.y=1.86*Math.sin(cycle-.49)+3.5*near
      basket.rotation.set(.045*Math.sin(t*.62+i),.047*t,.058*Math.cos(.51*t+i))
    })
  }
}

export function airshow(fair:Festival) {
  const mast=featureAnchor('airport.airshow','airshow.mast')
  const runway=fair.place('Flugvöllur · biplane flypast',mast,0,25)
  const plane=pivot(runway,'Banking turn')
  plane.scale.setScalar(1.35)
  const p=new Craft()
  p.puff(coral,[0,0,0],[5.93,1.57,1.49],0,16)
  p.bar(coral,.47,[-8,.59,0],[.61,0,0],14,1.48)
  p.puff(sea,[.04,1.21,0],[2.09,1.35,1.23])
  p.bar(ink,1.56,[3.81,0,0],[4.77,0,0],18)
  p.bar(gold,1.63,[3.66,0,0],[3.94,0,0],18)
  p.cut(coral,[[-8,.39],[-8.6,3.86],[-7.61,4.08],[-4.21,.44]],0,.64)
  p.cut(snow,[[-8.28,1.79],[-8.48,2.83],[-6.36,2.83],[-5.38,1.79]],0,.71)
  p.puff(gold,[-6.31,.4,0],[1.72,.25,3.28])
  for(const s of [-1,1]){
    const y=s*1.81+.85
    p.puff(gold,[.98,y,0],[2.16,.31,10.83],0,18)
    for(const z of [-1,1]){
      p.puff(coral,[.98,y,z*8.76],[1.42,.26,1.39])
      p.bar(snow,.11,[-6.51,.64,z*.49],[3.67,.36,z*1.36],8)
    }
    for(const x of [.29,1.77]){
      p.bar(ink,.13,[x,-.88,s*6.98],[x,2.62,s*6.98])
      p.bar(snow,.052,[x,-.88,s*2.6],[x,2.62,s*6.98],5)
      p.bar(snow,.052,[x,2.62,s*2.6],[x,-.88,s*6.98],5)
    }
    p.shine(s>0?0x65fec0:0xff4026,2.5)
    p.puff(snow,[.99,2.66,s*10.66],[.46,.29,.34],0,8)
    p.shine()
    p.bar(ink,.15,[.84,-.94,s*1.01],[1.66,-2.71,s*1.57])
    p.bar(ink,.91,[1.66,-2.71,s*1.31],[1.66,-2.71,s*1.91],14)
    p.bar(coral,.53,[1.66,-2.71,s*1.2],[1.66,-2.71,s*1.99],12)
  }
  pennants(p,-7.6,.66,29,[sea,snow,coral])
  const pass=new RunwaySalute(plane,fair.track.length)
  fair.mount(plane,p,'Double wings and streaming ribbons',undefined,pass.sweep)
  p.puff(ink,[0,0,0],[.23,3.64,.4])
  p.puff(coral,[.24,0,0],[.89,.61,.61])
  for(const s of [-1,1])p.puff(snow,[0,s*3,0],[.23,.38,.32])
  const prop=fair.mount(plane,p,'Propeller')
  prop.position.x=5.34
  fair.animate(mast,(t,near,distance,formation)=>{
    prop.rotation.x=t*24
    if(formation) return pass.fly(t,distance,formation)
    pass.reset()
    const a=t*.33
    plane.position.set(62*Math.sin(a),3*Math.sin(2*a),41*Math.cos(a))
    const heading=Math.atan2(41*Math.sin(a),62*Math.cos(a))
    plane.rotation.set(-.37+.39*near*Math.sin(t*4),heading,.078*Math.cos(2*a),'YXZ')
  })
}
