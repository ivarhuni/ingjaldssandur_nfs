import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'

const paint = 0xe4e9e9, white = 0xf7f6ed, zinc = 0xcbd4d9, base = 0x515c61
const oxide = 0xb95851, reveal = 0x65747a, night = 0x182c3e, amber = 0xffce87
const sides = [-1,1]

// Church-side Sæból. The short end (+Z) faces the church. From the ridge
// the white roof runs all the way over the glazed seaward room (+X).
// See docs/saebol.md for the measured outline and uncertain south wall.
export function saebolHouse(p: Frame, w: number, d: number) {
  const a=w/2, b=d/2, h=3.05, rise=1.43, top=h+rise
  const east=.52, west=-7.43, length=east-west, middle=(east+west)/2
  const deep=3.53, outer=a+deep
  const {quad,glass,step,finish}=farmFinish(p)
  p.shade(w+4,d+4)
  p.at(a+deep/2,0,middle).shade(deep+3,length+3)
  p.box(base,0,-.61,0,w+.093,1.61,d+.093)
  p.box(paint,0,(h+.192)/2,0,w,h-.192,d)
  p.shape('gable',paint,0,h,0,w,rise,d)
  const porch=p.at(a+deep/2,0,middle)
  porch.box(base,0,-.423,0,deep+.09,1.21,length+.083)
  porch.box(white,0,.358,0,deep,.386,length)
  porch.box(night,0,1.256,0,deep-.045,1.416,length-.045)
  const lo=top-outer*rise/a
  porch.box(night,-deep/2+.05,(lo+h)/2,0,.154,h-lo,length-.077)

  function window(f:Frame, width:number, height:number, tint:number, divided=false) {
    f.box(reveal,0,0,.036,width+.235,height+.215,.083)
    f.box(white,0,0,.078,width+.152,height+.146,.086)
    f.shape(tint?'pane':'box',tint||night,0,0,.129,width,height,.028)
    glass(f.at(0,0,.157),width,height,tint,'curtains')
    if(tint)f.shape('halo',0xffa547,0,0,.206,width*1.91,height*1.85,1)
    if(divided)f.box(white,0,0,.18,.063,height,.055)
    f.box(zinc,0,-height/2-.091,.108,width+.26,.052,.273)
    f.box(white,0,-height/2-.072,.128,width+.275,.041,.283)
  }

  // The gables have no loft lights. A small dark projection is visible
  // on the east, with a pair of panes offset toward the south on the west.
  for(const s of sides) {
    const end=p.at(0,0,b*s,s>0?0:Math.PI)
    const wall=p.at(s*a,0,0,s*Math.PI/2)
    for(const [f,half] of [[end,a],[wall,b]] as const){
      quad(f,paint,[6,h,0,0],[-half,.196,.019,-half,.196],[half,.196,.019,half,.196],
        [half,h,.019,half,h],[-half,h,.019,-half,h])
      f.box(0xbfcacb,0,.223,.061,half*2,.068,.103)
    }
    quad(end,paint,[6,top+.6,0,0],[-a,h,.019,-a,h],[a,h,.019,a,h],
      [.004,top,.019,.004,top],[-.004,top,.019,-.004,top])
    if(s===1) {
      const hood=end.at(-.36,1.89,0)
      window(hood,1.11,.455,0)
      hood.shape('box',0x354754,0,.21,.381,1.29,.064,.51,0,.12)
      for(const sign of sides)hood.beam(0x475860,[sign*.576,-.19,.153],[sign*.576,.19,.54],.032)
    } else window(end.at(1.81,1.73,0),1.41,1.03,0,true)
    for(const j of sides) {
      wall.box(white,j*(b-.032),1.562,.035,.159,2.901,.135)
      const pipe=wall.at(j*(b-.263),0,.113)
      pipe.box(zinc,0,1.545,0,.089,2.71,.094)
      pipe.beam(zinc,[0,2.89,0],[0,h-.099,.15],.089)
      pipe.beam(reveal,[0,.212,0],[0,.118,.23],.091)
    }
  }
  const north=p.at(a,0,0,Math.PI/2)
  for(const x of [2.04,4.28,6.56,8.77])window(north.at(-x,1.758,0),.94,1.39,x<5?amber:0)
  // Retain the earlier ground-floor spacing on the unverified garden side.
  const south=p.at(-a,0,0,-Math.PI/2)
  for(let i=0;i<6;i++) {
    const f=south.at((i-2.5)*d/6,0,0)
    if(i!==1) {
      window(f.at(0,1.64,0),1.77,1.26,i===3?0:i%2?0xffbb78:amber,true)
    } else {
      f.box(reveal,0,1.34,.057,1.278,2.309,.11)
      f.box(white,0,1.34,.122,1.204,2.25,.078)
      f.box(0x526771,0,1.31,.177,1.056,2.08,.086)
      glass(f.at(0,1.783,.222),.808,.852,amber,true)
      f.box(white,0,1.824,.243,.803,.053,.053)
      f.box(0xc1b8a7,.365,1.244,.252,.154,.042,.093)
      f.box(base,0,-.21,.59,1.69,.89,1.182)
      step(f,.235,.59,1.69,1.182)
    }
  }

  // The ends of the porch have three lights. Each pane follows the
  // underside of the low sloping roof, above the horizontal transom.
  for(const s of sides){
    const end=p.at(a+deep/2,0,s>0?east:west,s>0?0:Math.PI)
    const cap=(x:number)=>h-.067-rise*(s*x+deep/2)/a
    for(let i=0;i<3;i++){
      const x=(i-1)*deep/3, l=x-deep/6, r=x+deep/6
      const hue=s>0 && i!==0?amber:0
      quad(end,hue||night,[2,hue?1:0,i*.39,1],[l,.564,.027,0,0],[r,.564,.027,1,0],
        [r,cap(r),.027,1,1],[l,cap(l),.027,0,1])
      if(i===1)end.box(white,x,1.046,.071,r-l,.068,.094)
    }
    for(let i=0;i<=3;i++){
      const x=(i/3-.5)*deep, roof=cap(x)
      end.box(white,x,(roof+.199)/2,.066,.117,roof-.199,.139)
    }
    for(const y of [.566,1.677])end.box(white,0,y,.058,deep,.087,.118)
  }
  const sea=p.at(outer,0,middle,Math.PI/2)
  const bays=7
  for(let i=0;i<bays;i++) {
    const x=((i+.5)/bays-.5)*length
    glass(sea.at(x,1.24,.031),length/bays,1.37,i===4 || i===5?0:amber,true)
    if(i)sea.box(white,x-length/(2*bays),1.245,.056,.092,1.451,.113)
  }
  for(const y of [.566,1.677])sea.box(white,0,y,.055,length,.094,.143)
  sea.box(zinc,0,lo-.1,.046,length,.181,.146)

  function sheet(s:number, start:number, end:number, run:number, color:number){
    const span=end-start, centre=(end+start)/2
    const face=p.at(0,0,centre,s*Math.PI/2)
    const angle=Math.atan2(rise,a), fall=run*rise/a, breadth=Math.hypot(run,fall)
    const y=top+.078
    p.box(color,s*run/2,y-fall/2,centre,breadth,.137,span,-s*angle)
    const z=span/2
    quad(face,color,[7,.158,0,0],[-z,y+.09-fall,run,-z,0],[z,y+.09-fall,run,z,0],
      [z,y+.09,0,z,breadth],[-z,y+.09,0,-z,breadth])
    face.box(reveal,0,y-.081-fall,run-.12,span,.149,.14)
    face.box(white,0,y-fall,run,span,.179,.103)
    for(const t of sides)p.beam(white,[0,y,centre+t*z],[s*run,y-fall,centre+t*z],.176,.071)
  }
  sheet(-1,-b-.235,b+.235,a+.27,oxide)
  sheet(1,-b-.235,west-.166,a+.27,oxide)
  sheet(1,west-.166,east+.166,outer+.27,0xdde2de)
  sheet(1,east+.166,b+.235,a+.27,oxide)
  p.box(0xbf665f,0,top+.171,0,.188,.082,d+.511)
  finish('Sæból · church-side house')
}
