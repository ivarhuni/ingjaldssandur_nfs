import type { Car, Tune } from './types'

// Developed panels in the livery atlas. The wheel centres are near x=310
// and 1220. Keep the competition number clear of the handles and arches.
const ink='#0b1019', cream='#fff2ce', ice='#f7f9fb'
type Canvas = CanvasRenderingContext2D

export function racingPanels(c:Canvas,car:Car,tune:Tune,number:string,accent:string) {
  const id=car.id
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
  function checker(x:number,y:number,w:number,h:number,cols:number,rows:number,tint:string) {
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)
      if((i+j)%2===0)fill(tint,x+i*w,y+j*h,w+.5,h+.5)
  }
  function type(text:string,x:number,y:number,width:number,size:number,color:string,italic=false) {
    c.fillStyle=color
    c.textAlign='center'
    c.textBaseline='middle'
    c.font=(italic?'italic ':'')+'900 '+size+'px Arial, sans-serif'
    c.fillText(text,x,y,width)
  }
  function flank() {
    if(id==='cx30'){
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
      // A long touring-car belt and a narrow cream keyline. The chequer
      // pattern rises just behind the rear door of the family wagon.
      fill(ink,0,279,1536,105)
      fill(cream,0,251,1536,12)
      fill(accent,0,265,1536,28)
      fill(accent,0,301,1536,4)
      poly(ink,740,291,944,115,1536,115,1536,307)
      poly(accent,674,282,906,91,1536,91,1536,134,920,134,734,285)
      poly(cream,660,272,899,71,1536,71,1536,79,903,79,683,272)
      c.save()
      c.translate(949,141)
      c.transform(1,0,-.76,1,0,0)
      checker(0,0,33,38,13,3,accent)
      c.restore()
      fill(accent,0,91,436,5)
    } else if(id==='lancer'){
      // Black interrupted shafts and a hot offset edge, like the vents.
      poly(ink,0,344,826,253,1110,-12,1526,-12,1053,381,0,381)
      poly(accent,626,304,1034,-10,1097,-10,898,165,1255,2,1135,112)
      for(let j=0;j<6;j++){
        const x=776+j*55
        poly(j%3?ink:ice,x,309,x+342,15,x+377,15,x+36,309)
      }
      poly(ink,0,365,412,321,1206,291,1275,384,0,384)
      poly(ink,0,37,245,47,108,99,0,111)
      poly(accent,0,127,194,88,66,143,0,157)
      fill(ice,472,302,383,5)
    } else if(id==='legacy01'){
      // High peaks and broken snow lines for the red wagon.
      poly(ink,0,314,354,299,751,202,918,49,901,144,1158,14,1123,92,1425,0,1536,0,1536,385,0,385)
      poly(accent,381,251,911,21,872,138,1193,-10,1148,64,1536,2,1003,143,1088,71,786,223,852,113)
      poly(ice,750,270,1154,117,1010,206,1127,191)
      poly(accent,0,293,532,292,802,239,413,321,0,310)
      for(let j=0;j<4;j++) {
        const x=869+j*42
        poly(j%2?accent:ice,x,302,x+136,228,x+162,228,x+24,302)
      }
    } else if(id==='legacy03'){
      // The green saloon shares the wagon's gold but carries a comet tail.
      ribbon(ink,'M0 349 Q844 300 1536 -2 L1536 384 L0 384 Z')
      for(let j=0;j<3;j++){
        c.save()
        c.translate(0,j*30)
        ribbon(j===1?ice:accent,'M251 278 Q986 198 1511 -49 Q1069 225 251 278')
        c.restore()
      }
      for(const [x,y,r] of [[889,123,79],[1050,69,36],[952,27,17]]){
        poly(ink,x-100,y,x-21,y-22,x+12,y-r,x+21,y-21,x+103,y,x+21,y+19,x-12,y+r,x-19,y+19)
        poly(cream,x-r,y,x-10,y-10,x+9,y-r*.72,x+11,y-10,x+r,y,x+9,y+9,x-8,y+r*.72,x-11,y+9)
      }
    } else if(id==='corolla'){
      // Stepped red and ivory sun bands, carried over the bonnet.
      fill(ink,0,292,1536,92)
      fill(accent,0,238,1536,55)
      fill(ink,0,227,1536,7)
      for(const [j,tint] of [ink,accent,'#ffb53d','#ff6122',ink].entries()){
        const x=651+j*51
        poly(tint,x,295,x+237,3,x+291,3,x+54,295)
      }
      fill(ink,499,292,434,101)
      fill(accent,1032,3,504,24)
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
    if(id==='volvo'||id==='corolla') {
      const light=id==='volvo'?cream:ice
      for(const [r,tint] of [[81,ink],[77,id==='volvo'?accent:ice],[69,ink],[66,light]] as const){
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
      fill(ink,-100,-97,200,194)
      fill(ice,-94,-69,188,160)
      type('6 2 4',0,-80,139,22,ice)
      type(number,-4,24,168,164,ink,true)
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
    c.translate(606,174)
    if(right)c.scale(-1,1)
    doorNumber()
    c.restore()
    c.translate(740,316)
    if(right)c.scale(-1,1)
    fill(ink,-183,-13,366,29)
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
    for(const x of [89,411]){
      band(x-6,23,ink)
      band(x-4,18,accent)
      band(x,4,cream)
    }
    checker(208,594,23,20,4,4,accent)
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
    for(const [i,tint] of [ink,accent,'#ffb53d','#ff6122',ink].entries())band(94+i*21,21,tint)
  }else if(id==='lancer'){
    band(141,230,ink)
    for(const x of [116,378])band(x,16,accent)
    checker(142,0,38,39,6,4,accent)
    checker(142,906,38,39,6,3,accent)
  }else if(id==='legacy03'){
    for(const x of [111,356]){
      band(x,45,ink)
      band(x+7,26,accent)
      band(x+38,5,ice)
    }
  }else if(id==='legacy01'){
    poly(ink,119,0,288,0,254,171,298,132,196,543,106,543)
    poly(accent,177,0,254,0,201,154,242,127,136,370,187,193,131,214)
    band(307,7,ice)
    band(319,16,accent)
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
