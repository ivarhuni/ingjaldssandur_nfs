import type { Car, Tune } from './types'
import { boltFlank, boltRoof } from './bolt-livery'
import { hasBolt } from './cars'
import { volvoDoor, volvoFlank, volvoName, volvoTop } from './volvo-livery'

// Developed panels in the livery atlas. The wheel centres are near x=310
// and 1220. Keep the competition number clear of the handles and arches.
const ink='#0b1019', cream='#fff2ce', ice='#f7f9fb'
type Canvas = CanvasRenderingContext2D

export function racingPanels(c:Canvas,car:Car,tune:Tune,number:string,accent:string) {
  const id=car.id, bolt=!!tune.bolt && hasBolt(car)
  // White enamel is not as bright as paper: with a little less it keeps its shape in the sun.
  if(id==='corolla')accent='#'+[1,3,5].map(i=>Math.round(parseInt(accent.slice(i,i+2),16)*.95).toString(16).padStart(2,'0')).join('')
  const fill=(tint:string,x:number,y:number,w:number,h:number)=>{
    c.fillStyle=tint
    c.fillRect(x,y,w,h)
  }
  const poly=(tint:string,...pts:number[])=>{
    c.beginPath()
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
    c.closePath()
    c.fillStyle=tint
    c.fill()
  }
  const ribbon=(tint:string,data:string)=>{
    c.fillStyle=tint
    c.fill(new Path2D(data))
  }
  function type(text:string,x:number,y:number,width:number,size:number,color:string,italic=false) {
    c.fillStyle=color
    c.textAlign='center'
    c.textBaseline='middle'
    c.font=(italic?'italic ':'')+'900 '+size+'px Arial, sans-serif'
    c.fillText(text,x,y,width)
  }
  function flank() {
    if(bolt){
      boltFlank(c,tune.paint,tune.accent)
    } else if(id==='cx30'){
      // One long brush stroke below the shoulder. The parallel cuts
      // pull the silver around the rear wheel without masking the red.
      ribbon(ink,'M0 320 Q615 334 890 212 T1536 15 L1536 60 Q1228 80 925 348 L0 384 Z')
      ribbon(accent,'M321 331 C849 290 811 78 1539 34 C883 110 1039 300 321 331')
      ribbon(tune.paint,'M607 309 Q1084 142 1182 128 Q888 264 607 309')
      ribbon(ink,'M0 373 L587 313 Q952 318 1166 167 L1536 139 L1536 390 L0 390 Z')
      ribbon(tune.accent,'M777 304 C1094 219 997 118 1536 96 C1103 127 1127 206 777 304')
      ribbon(ice,'M869 242 Q1013 143 1111 133 Q1013 160 869 242')
      for(let j=0;j<4;j++) {
        const k=22*j
        poly(j===0?ice:accent,904+k,293-k*.43,945+k,236-k*.5,954+k,230-k*.5,916+k,289-k*.43)
      }
    } else if(id==='volvo'){
      volvoFlank(c,accent)
    } else if(id==='lancer'){
      // Red climbs from the sills over the doors and runs into the tail lamps, where
      // the panel across the lid carries it round the car. Behind a white line the
      // corner is dark, for stones and for the names. Level lines only where the side turns.
      const climb=(lift:number)=>`M440 ${302-lift} C690 ${294-lift} 846 ${238-lift} 990 ${160-lift} C1116 ${94-lift} 1262 ${40-lift} 1400 ${28-lift} L1536 ${27-lift} L1536 392 L${440-lift*2} 392 Z`
      ribbon(ink,climb(15))
      ribbon(tune.paint,climb(9))
      ribbon(accent,climb(0))
      ribbon(ice,'M930 392 C960 330 1008 232 1092 176 C1178 120 1290 94 1400 92 L1536 91 L1536 392 Z')
      ribbon(ink,'M946 392 C976 334 1022 242 1102 187 C1186 131 1292 104 1400 102 L1536 101 L1536 392 Z')
      // Two cuts behind the lamps answer the ones at the back.
      for(const [x,w,tint] of [[122,26,ink],[160,13,accent],[184,6,ink]] as const)
        poly(tint,x+84,10,x+84+w,10,x+w-18,190,x-18,190)
    } else if(id==='legacy01'){
      // The ridge above the farm runs along the red wagon: dark rock with a
      // gold skyline and snow on its three summits. It rises from the front
      // wheel, stays below the handles and ends in slashes on the bumper.
      const rock=[439,300,560,290,676,236,742,247,850,118,898,166,943,129,1000,196,1112,48,1168,121,1213,88,1293,176,1356,140,1421,30]
      poly(accent,...rock.map((v,i)=>i%2?v-15:v),1452,30,1398,212,1340,330,439,330)
      poly(ink,...rock,1436,30,1382,212,1326,330,439,330)
      poly(ice,850,118,898,166,884,190,862,170,848,205,829,178,800,189)
      poly(ice,1112,48,1168,121,1155,166,1131,128,1112,186,1086,137,1060,170,1048,133)
      poly(ice,1213,88,1262,142,1246,166,1222,140,1203,170,1188,108)
      // Light catches the western side of every shoulder.
      for(const [x,y,w,h] of [[850,205,92,112],[1112,186,128,150],[1213,170,88,120]] as const)
        poly('#26303e',x,y,x+w*.42,y+h*.45,x+w*.30,y+h*.62,x+w,y+h,x-w*.18,y+h,x+w*.10,y+h*.52)
      for(let j=0;j<3;j++) {
        const x=1456+j*27
        poly(j===1?ice:accent,x,30,x+13,30,x-41,212,x-99,330,x-112,330,x-54,212)
      }
      fill(ink,439,300,640,84)
      fill(accent,439,297,470,4)
      // The same slashes in front of the first wheel.
      for(let j=0;j<3;j++) {
        const x=118+j*24
        poly(j===1?ice:accent,x,196,x+12,196,x-10,276,x-22,276)
      }
    } else if(id==='legacy03'){
      // A comet for the green saloon: its tail starts thin behind the number,
      // climbs over the rear wheel and fans out towards the lamps.
      ribbon(ink,'M439 330 C740 326 930 270 1050 160 C1124 92 1240 34 1536 2 L1536 176 C1452 196 1400 246 1372 330 Z')
      const strand=(tint:string,y:number,w:number,lag:number)=>
        ribbon(tint,`M${470+lag} 330 C${748+lag} ${322} ${922+lag} ${262} ${1042+lag*.7} ${150+lag*.2} C${1118+lag*.4} ${84+lag*.4} 1240 ${y+26} 1536 ${y} L1536 ${y+w} C1244 ${y+w+24} ${1128+lag*.4} ${94+lag*.4} ${1052+lag*.7} ${161+lag*.2} C${934+lag} ${272} ${756+lag} ${330} ${470+lag} 330 Z`)
      strand(accent,2,17,0)
      strand(ice,38,8,46)
      strand(accent,70,20,84)
      strand(accent,112,6,120)
      for(const [x,y,r] of [[966,110,34],[1014,66,17],[914,150,12]] as const)
        poly(ice,x-r,y,x-r*.2,y-r*.24,x,y-r*1.25,x+r*.2,y-r*.24,x+r,y,x+r*.2,y+r*.24,x,y+r*1.25,x-r*.2,y+r*.24)
      // Three strokes on the corner of the front bumper, cut the other way than the wagon's.
      for(const [j,tint] of [accent,ice,accent].entries())
        poly(tint,104,228+j*25,206,176+j*25,206,188+j*25,104,242+j*25)
      fill(ink,439,300,640,84)
      fill(accent,439,297,470,4)
    } else if(id==='corolla'){
      // White below the rubbing strip. The sun bands rise out of the sill
      // behind the front door and stream back over the wheel to the lamp.
      fill(accent,0,250,1536,140)
      const metre=[354,502], bend=[[800,396],[1015,392],[1000,68],[1296,66]]
      const path=Array.from({length:65},(_,i)=>{
        const t=Math.min(1,i/48), u=1-t, tail=Math.max(0,i-48)*17
        const at=(k:number)=>u**3*bend[0][k]+3*u*u*t*bend[1][k]+3*u*t*t*bend[2][k]+t**3*bend[3][k]
        return [at(0)+tail,at(1)]
      })
      // Bands keep their width in metres: the sheet is stretched upwards.
      const edge=(off:number)=>path.map(([x,y],i)=>{
        const [a,b]=[path[Math.max(0,i-1)],path[Math.min(64,i+1)]]
        const dx=(b[0]-a[0])/metre[0], dy=(b[1]-a[1])/metre[1], n=Math.hypot(dx,dy)
        return [x-dy/n*off*metre[0],y+dx/n*off*metre[1]]
      })
      const band=(tint:string,from:number,to:number)=>poly(tint,...edge(from).flat(),...edge(to).reverse().flat())
      band(accent,-.0885,.0885)
      for(const [j,tint] of [ink,accent,'#ffb53d','#ff6122',ink].entries())band(tint,-.0785+j*.0314,-.0467+j*.0314)
    } else if(id==='cx3'){
      // Ink below the pressed line that falls from the lamp. A blade in the
      // accent runs along it, kicks up over the rear wheel and meets the
      // strip across the tail (art/blender/fleet/cx3.py, band).
      ribbon(ink,'M424 42 C562 56 660 110 767 150 C850 181 905 197 958 187 C1038 171 1118 129 1203 106 C1290 89 1366 94 1440 95 L1440 99 C1404 101 1376 118 1350 156 L1350 384 L440 384 L466 205 Z')
      ribbon(accent,'M412 35 C562 49 662 103 770 142 C850 171 905 187 955 177 C1035 162 1115 120 1200 98 C1290 78 1370 84 1440 84 L1440 93 C1360 94 1290 95 1205 113 C1120 137 1040 181 960 195 C905 204 850 188 766 157 C660 117 560 60 412 35 Z')
      c.lineWidth=2.6
      c.strokeStyle=ice
      c.stroke(new Path2D('M470 34 C566 47 668 96 774 134 C852 162 905 176 950 167 C1030 151 1110 110 1196 89 C1270 72 1340 74 1420 75'))
      for(let j=0;j<3;j++)poly(j?accent:ice,1018+j*21,236-j*9,1052+j*21,176-j*9,1062+j*21,172-j*9,1028+j*21,232-j*9)
      // Colours for cloth and tape. The wheels stand in front of them.
      fill('#c4161f',288,250,80,80)
      fill(ice,1207,258,80,80)
    } else {
      // Faceted ice insets on the grey CX-3.
      poly(ink,0,289,628,188,1204,3,1027,155,1536,56,1536,384,0,384)
      poly(accent,552,249,1002,63,860,201,1097,153,702,263)
      poly(ice,731,130,1290,12,998,114,1035,66)
      poly(accent,1147,111,1439,24,1369,102,1234,177)
      for(let j=0;j<7;j++){
        const x=782+j*34
        poly(j%3?accent:ice,x,307-j*7,x+65,254-j*8,x+80,254-j*9,x+17,307-j*7)
      }
    }
  }

  function doorNumber() {
    if(id==='volvo') {
      for(const [r,tint] of [[63,ink],[60,accent],[54.5,ink],[52,cream]] as const){
        c.fillStyle=tint
        c.beginPath()
        c.ellipse(0,0,r,r*1.58,0,0,Math.PI*2)
        c.fill()
      }
      type(number,0,8,88,112,ink)
      type('6 2 4',0,-54,56,15,ink)
    } else if(id==='corolla') {
      for(const [r,tint] of [[81,ink],[77,ice],[69,ink],[66,ice]] as const){
        c.fillStyle=tint
        c.beginPath()
        c.ellipse(0,0,r,r*1.45,0,0,Math.PI*2)
        c.fill()
      }
      type(number,0,7,120,129,ink)
      type('6 2 4',0,-59,83,17,ink)
    } else if(id==='cx30'){
      c.transform(1,0,-.135,1,0,0)
      fill(ink,-88,-89,175,179)
      fill(accent,-88,-89,13,179)
      fill(ice,-74,-88,161,5)
      fill(tune.accent,31,82,56,7)
      type('6 2 4',6,-62,123,21,ice)
      type(number,4,22,138,140,ice)
    } else if(id==='lancer'){
      fill(ink,-94,-118,188,236)
      fill(ice,-88,-82,176,194)
      fill(accent,-88,-88,176,6)
      type('6 2 4',0,-101,120,27,ice)
      type(number,-3,22,160,188,ink,true)
    } else if(id==='legacy01'){
      // A white panel as the old rally cars wore it, leaning with the door.
      c.transform(1,0,-.12,1,0,0)
      fill(ink,-101,-95,202,192)
      fill(ice,-95,-89,190,180)
      fill(accent,-95,79,190,12)
      type('6 2 4',0,-71,120,20,ink)
      type(number,-2,14,166,156,ink)
    } else if(id==='legacy03'){
      // White again, but with cut corners.
      c.transform(1,0,-.12,1,0,0)
      poly(ink,-104,-96,82,-96,104,-70,104,98,-82,98,-104,72)
      poly(ice,-97,-89,79,-89,97,-67,97,91,-79,91,-97,69)
      poly(accent,-97,58,-97,69,-79,91,97,91,97,80,-74,80)
      type('6 2 4',0,-71,120,20,ink)
      type(number,-1,8,164,146,ink)
    } else if(id==='cx3'){
      // The tailgate shows this same panel (NUMBER in art/blender/fleet/cx3.py).
      c.transform(1,0,-.19,1,0,0)
      fill(ink,-90,-78,180,156)
      fill(ice,-84,-72,168,144)
      type(number,-2,8,148,160,ink)
    } else {
      c.transform(1,0,-.19,1,0,0)
      poly(ink,-105,-82,83,-82,97,-61,97,94,-86,94,-105,69)
      fill(accent,-105,-82,186,8)
      fill(ice,-83,85,152,5)
      type(number,-5,14,171,153,ice)
    }
  }
  for (const right of [false,true]) {
    c.save()
    c.translate(0,right?384:0)
    c.beginPath()
    c.rect(0,0,1536,384)
    c.clip()
    flank()
    c.save()
    // Clear of the front edge of the door, too.
    if(id==='corolla')c.translate(676,137)
    else if(id==='volvo')c.translate(...volvoDoor)
    else if(id==='cx3')c.translate(655,219)
    else c.translate(id==='cx30'?641:id==='lancer'?692:id==='legacy01'||id==='legacy03'?676:606,id==='lancer'?166:174)
    // The lightning needs the lower half of the door: the number moves up and gets smaller.
    if(bolt)c.translate(-9,-82)
    if(right)c.scale(-1,1)
    if(bolt)c.scale(.76,.76)
    if(id==='corolla')c.scale(.88,.88)
    doorNumber()
    c.restore()
    if(id==='lancer'){
      // The farms of the valley ride along on the wing, behind the wheel.
      for(const [i,name] of ['BREKKA','SÆBÓL','HRAUN'].entries()){
        c.save()
        c.translate(494,150+i*37)
        if(right)c.scale(-1,1)
        fill(i===1?accent:ink,-41,-15,82,30)
        type(name,0,2,68,23,ice,true)
        c.restore()
      }
      c.translate(776,309)
      if(right)c.scale(-1,1)
      type('INGJALDSSANDUR',0,0,320,23,ice,true)
      c.restore()
      continue
    }
    if(id==='corolla'){
      c.translate(634,298)
      if(right)c.scale(-1,1)
      type('INGJALDSSANDUR',0,0,212,45,ink,true)
      c.restore()
      continue
    }
    if(id==='cx3'){
      c.translate(908,284)
      if(right)c.scale(-1,1)
      type('I N G J A L D S S A N D U R',0,2,214,19,ice,true)
      c.restore()
      continue
    }
    if(id==='volvo')c.translate(...volvoName)
    else c.translate(740,316)
    if(right)c.scale(-1,1)
    if(id==='volvo')c.scale(.9,.95)
    else fill(ink,-183,-13,366,29)
    type('I N G J A L D S S A N D U R',0,2,332,23,ice,true)
    c.restore()
  }

  c.save()
  c.translate(1536,0)
  c.beginPath()
  c.rect(0,0,512,1024)
  c.clip()
  const band=(x:number,w:number,tint:string)=>fill(tint,x,0,w,1024)
  if(id==='volvo'){
    volvoTop(c,accent,number)
  }else if(bolt){
    boltRoof(c,tune.paint,tune.accent)
  }else if(id==='cx30'){
    band(144,7,accent)
    poly(ink,162,0,224,0,213,319,199,641,209,1024,146,1024)
    poly(accent,169,0,198,0,169,303)
    band(231,3,ice)
    for(let j=0;j<3;j++){
      const x=262+j*27
      poly(j===2?accent:ink,x,578,x+52,505,x+72,505,x+20,578)
    }
  }else if(id==='corolla'){
    // No panel shows the rows behind the two screens. A modelled body takes its
    // white bumpers and the number of its tail from there.
    fill(accent,0,346,512,102)
    fill(accent,0,732,512,112)
    type(number,350,790,146,122,ink)
    for(const [i,tint] of [ink,accent,'#ffb53d','#ff6122',ink].entries())band(94+i*21,21,tint)
  }else if(id==='lancer'){
    // The bonnet is dark between its two folds against the glare, with a
    // chequered brow. The number on the roof reads from the car behind.
    poly(ink,162,0,350,0,392,282,120,282)
    for(const s of [-1,1]){
      poly(accent,256+s*101,0,256+s*113,0,256+s*155,282,256+s*143,282)
      poly(ink,256+s*118,0,256+s*121,0,256+s*163,282,256+s*160,282)
    }
    for(let j=0;j<4;j++)for(let i=-4;i<4;i++)if((i+j)%2===0)
      poly(accent,256+i*(23+j*.9),6+j*25,256+(i+1)*(23+j*.9)+.5,6+j*25,256+(i+1)*(23.9+j*.9)+.5,31.5+j*25,256+i*(23.9+j*.9),31.5+j*25)
    // Paint again behind the screen, so she is known from above and behind:
    // two bands run on over the roof and the lid on either side of the number.
    for(const s of [-1,1]){
      const at=(x:number,w:number)=>s>0?256+x:256-x-w
      fill(ink,at(128,34),428,34,596)
      fill(accent,at(132,26),428,26,596)
      fill(ink,at(168,5),428,5,596)
    }
    fill(ink,150,462,212,228)
    fill(ice,156,490,200,194)
    fill(accent,156,484,200,6)
    type('6 2 4',256,474,120,20,ice)
    type(number,252,592,184,190,ink,true)
  }else if(id==='legacy03'){
    // Twin stripes beside the scoop, over the roof and down the boot, the number between them.
    for(const s of [-1,1]){
      // They end under the lip of the boot: its face keeps the plate and the gold band to itself.
      const line=(at:number,w:number,tint:string)=>fill(tint,s>0?256+at:256-at-w,0,w,988)
      line(96,48,ink)
      line(102,28,accent)
      line(134,5,ice)
    }
    fill(ink,162,536,188,146)
    fill(ice,168,542,176,134)
    c.save()
    c.translate(256,612)
    c.scale(1.36,1)
    type(number,0,4,120,122,ink)
    c.restore()
    for(const [x,y,r] of [[256,930,26],[300,906,13],[218,956,10]] as const)
      poly(accent,x-r,y,x-r*.2,y-r*.2,x,y-r,x+r*.2,y-r*.2,x+r,y,x+r*.2,y+r*.2,x,y+r,x-r*.2,y+r*.2)
  }else if(id==='legacy01'){
    // One broad band from the grille over the scoop to the tail, and a number the camera behind reads.
    band(184,144,ink)
    for(const x of [170,334])band(x,8,accent)
    for(const x of [163,346])band(x,3,ice)
    c.save()
    c.translate(256,668)
    fill(ink,-108,-78,216,156)
    fill(ice,-102,-72,204,144)
    c.scale(1.36,1)
    type(number,0,6,138,128,ink)
    c.restore()
  }else if(id==='cx3'){
    // Two prongs lie inside the raised edges of the bonnet and run on over
    // the roof, on either side of the number the sky and the camera see.
    for(const s of [-1,1]){
      const strip=(tint:string,...p:number[])=>poly(tint,...p.map((v,i)=>i%2?v:256+s*v))
      strip(ink,94,16,96,85,109,156,127,227,136,298,137,330,120,338,76,322,64,262,60,190,74,110,84,16)
      strip(accent,79,16,68,110,54,190,58,264,70,326,64,322,50,264,46,190,61,110,72,16)
      strip(ink,106,462,98,905,136,905,148,462)
      strip(accent,153,462,141,905,150,905,163,462)
    }
    poly(ink,170,590,342,590,336,784,176,784)
    poly(ice,175,595,337,595,331,779,181,779)
    type(number,256,692,146,172,ink)
  }else{
    band(257,117,ink)
    band(372,14,accent)
    for(let i=0;i<4;i++){
      const y=19+i*66
      poly(i===0?ice:accent,232,y+91,365,y,365,y+43,244,y+108)
    }
  }
  c.restore()
}
