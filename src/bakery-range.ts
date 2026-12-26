import type { Look, Make, P3 } from './bakery-make'

// The grill in the corner behind the table: black, run on gas, with a flat plate
// of iron and its lid thrown back. Beside it a counter of planks, where the basin
// is put down, and over it a shelf where plates are kept warm.

/** Its middle, half its width and depth, and the top of the plate. */
export const range={x:1.96,z:-2.32,half:.68,deep:.34,top:.86} as const
/** The shelf over it: how high, and how far it comes out. */
export const warm={x:1.70,y:1.42,z:-2.59,half:.38} as const
/** The low counter beside it, where the basin is put down. */
export const bench={x:.94,z:-2.36,half:.315,deep:.31,top:.80} as const
/** The bulb of the lamp over the grill. */
export const hobLamp=[1.74,1.95,-2.02,.07] as const
/** The slots in its front, where the light of the flames comes out. */
export const fireDoor=[1.64,.655,-1.90] as const

export function rangeInside(m:Make) {
  const {x,z,half,deep,top}=range,front=z+deep
  const black:Look={tone:0x2a2c31,stuff:'enamel',rough:.24},iron:Look={tone:0x232428,stuff:'iron',rough:.5},steel:Look={tone:0xaab0b4,stuff:'iron',rough:.30,metal:.9}
  // A sheet of zinc keeps the heat from the boards.
  m.box([x,1.36,-2.690],[1.40,1.06,.010],{tone:0xc4c9cb,stuff:'zinc',rough:.42,metal:.45},.002)
  for(const s of [-1,1])for(const y of [.90,1.84])m.turned([x+s*.66,y,-2.684],[[0,0],[.009,0],[.006,.005],[0,.006]],{...steel,turn:[Math.PI/2,0,0]},10)
  // Four legs, a shelf of slats, wheels on the left.
  for(const s of [-1,1])for(const q of [-1,1])m.box([x+s*(half-.05),.32,z+q*(deep-.05)],[.042,.60,.042],iron,.006)
  for(let i=0;i<6;i++)m.board([x,.185,z-deep+.09+i*.10],[2*half-.10,.022,.085],0x8a6540,{seed:.13*i})
  for(const q of [-1,1])m.bar([x-half+.03,.165,z+q*(deep-.05)],[x+half-.03,.165,z+q*(deep-.05)],.011,iron)
  for(const q of [-1,1])m.turned([x-half-.01,.075,z+q*(deep-.05)],[[0,-.018],[.050,-.018],[.074,-.014],[.076,0],[.074,.014],[.050,.018],[0,.018]],{tone:0x1c1b1c,stuff:'plain',rough:.85,turn:[0,0,Math.PI/2]},26)
  // The box with the burners in it, and the slots under its edge.
  m.box([x,.715,z],[2*half-.03,.21,2*deep-.03],black,.024);m.box([x,.605,z],[2*half-.22,.05,2*deep-.16],iron,.02)
  m.box([x,.715,front-.006],[2*half-.07,.17,.020],{tone:0x26272b,stuff:'enamel',rough:.2},.010)
  for(let i=0;i<9;i++)m.box([1.44+.050*i,.655,front+.0055],[.030,.016,.004],{tone:i%2?0xff9a3c:0xff7f2a,stuff:'glow',rough:2.7},.0018)
  // Three knobs with a white mark.
  for(const [i,k] of [1.44,1.64,1.84].entries()){m.turned([k,.738,front+.002],[[0,0],[.032,0],[.034,.004],[.028,.008],[.026,.026],[.022,.031],[0,.032]],{...steel,turn:[Math.PI/2,0,0]},26);m.box([k+.008*(i-1),.752,front+.034],[.005,.018,.003],{tone:0xf3efe4,stuff:'plain'},.001)}
  m.box([2.34,.722,front+.0055],[.20,.040,.004],steel,.002)
  // The plate: flat, with a low edge at the back and the sides. On its left the bars of the grate.
  m.box([x,top-.025,z],[2*half,.05,2*deep],iron,.014)
  for(let i=0;i<15;i++)m.box([1.37+.044*i,top+.0008,z+.02],[.013,.003,.52],{tone:0x36383d,stuff:'iron',rough:.36},.0012)
  m.box([x,top+.014,z-deep+.010],[2*half,.030,.014],iron,.005);for(const s of [-1,1])m.box([x+s*(half-.007),top+.010,z-.03],[.014,.022,2*deep-.10],iron,.005)
  // The lid is open and leans on the wall: one bent sheet with its handle on top.
  const bend=[[-2.622,.885],[-2.648,.99],[-2.655,1.10],[-2.640,1.21],[-2.598,1.305],[-2.535,1.365]] as const
  for(let i=0;i+1<bend.length;i++){const [a,b]=bend[i],[c,d]=bend[i+1];m.box([x,(b+d)/2,(a+c)/2],[2*half-.05,Math.hypot(c-a,d-b)+.012,.016],{...black,rough:.3,turn:[Math.atan2(c-a,d-b),0,0]},.005)}
  for(const s of [-1,1])for(let i=0;i+1<bend.length;i++){const [a,b]=bend[i],[c,d]=bend[i+1],w=.10-.012*Math.abs(i-2);m.box([x+s*(half-.032),(b+d)/2,(a+c)/2+w/2-.006],[.014,Math.abs(d-b)+.016,w],black,.004)}
  // The rail with a towel, and tongs on a hook.
  m.bar([x-half+.03,top-.045,front+.062],[x+half-.03,top-.045,front+.062],.0095,steel)
  for(const s of [-1,1])m.bar([x+s*(half-.06),top-.045,front-.01],[x+s*(half-.06),top-.045,front+.062],.008,steel)
  m.box([2.42,.690,front+.075],[.20,.26,.008],{tone:0xb43a2c,stuff:'check'},.0035);m.box([2.42,.735,front+.049],[.20,.17,.008],{tone:0xb43a2c,stuff:'check'},.0035);m.box([2.42,.8265,front+.062],[.20,.008,.034],{tone:0xb43a2c,stuff:'check'},.0035)
  for(const s of [-1,1])m.pipe([[2.17+s*.004,.800,front+.075],[2.17+s*.014,.70,front+.078],[2.17+s*.020,.58,front+.078],[2.17+s*.008,.50,front+.078]],.0045,steel,false,14,8);m.turned([2.17,.795,front+.075],[[0,0],[.010,0],[.010,.02],[0,.022]],steel,12)
  // The gas: a yellow bottle, its valve and its hose.
  const gas:P3=[2.94,0,-2.34],yellow:Look={tone:0xd79f22,stuff:'enamel',rough:.34}
  m.turned(gas,[[0,.02],[.120,.02],[.135,.026],[.152,.075],[.155,.12],[.155,.44],[.148,.50],[.115,.555],[.060,.580],[.034,.586],[.034,.62],[0,.625]],yellow,40)
  m.turned(gas,[[.112,0],[.124,0],[.124,.055],[.112,.055]],{tone:0x8b8f92,stuff:'rust',metal:.6},36)
  for(const a of [.4,1.97,3.54,5.11])m.bar([gas[0]+.095*Math.cos(a),.545,gas[2]+.095*Math.sin(a)],[gas[0]+.095*Math.cos(a),.690,gas[2]+.095*Math.sin(a)],.010,yellow);m.pipe(Array.from({length:14},(_,i):P3=>[gas[0]+.095*Math.cos(i/14*6.283),.695,gas[2]+.095*Math.sin(i/14*6.283)]),.011,yellow,true,40,8)
  m.turned([gas[0],.622,gas[2]],[[0,0],[.018,0],[.018,.030],[.030,.034],[.030,.050],[0,.052]],{tone:0xc79a4a,stuff:'copper'},18)
  m.pipe([[gas[0]-.018,.640,gas[2]],[gas[0]-.10,.63,gas[2]+.03],[gas[0]-.18,.50,gas[2]+.05],[gas[0]-.24,.46,gas[2]+.02],[2.61,.60,gas[2]]],.011,{tone:0xc4541e,stuff:'plain',rough:.6},false,30,9)
  // The shelf that keeps plates warm.
  m.board([warm.x,warm.y-.013,warm.z],[2*warm.half,.026,.22],0x9a7044,{seed:.31},.006)
  for(const s of [-1,1])m.pipe([[warm.x+s*(warm.half-.08),warm.y-.02,warm.z+.09],[warm.x+s*(warm.half-.08),warm.y-.03,warm.z+.02],[warm.x+s*(warm.half-.08),warm.y-.04,-2.68]],.008,iron)
  m.bar([warm.x-warm.half+.01,warm.y+.035,warm.z+.10],[warm.x+warm.half-.01,warm.y+.035,warm.z+.10],.005,steel)
  for(const s of [-1,0,1])m.bar([warm.x+s*(warm.half-.02),warm.y,warm.z+.10],[warm.x+s*(warm.half-.02),warm.y+.035,warm.z+.10],.005,steel)
  // The counter: planks on four posts, a crate and a pail below.
  const b=bench
  for(let i=0;i<4;i++)m.board([b.x,b.top-.0175,b.z-b.deep+(i+.5)*b.deep/2],[2*b.half,.035,b.deep/2-.002],[0xb98e5a,0xad8250,0xc29a66,0xb38854][i],{seed:.21*i+.1})
  for(const s of [-1,1])for(const q of [-1,1])m.board([b.x+s*(b.half-.045),(b.top-.035)/2,b.z+q*(b.deep-.045)],[.065,b.top-.035,.065],0x81603e,{seed:.17+.2*s+.1*q})
  for(const q of [-1,1])m.board([b.x,b.top-.085,b.z+q*(b.deep-.030)],[2*b.half-.10,.095,.026],0x936d45,{seed:.5+q*.1});m.board([b.x,.20,b.z],[2*b.half-.06,.026,2*b.deep-.06],0x8c6741,{seed:.9})
  for(let i=0;i<3;i++)for(const q of [-1,1])m.board([b.x-.10,.265+.082*i,b.z+.06+q*.16],[.32,.070,.014],0xb08a58,{seed:.11*i+.2});for(const s of [-1,1])for(let i=0;i<3;i++)m.board([b.x-.10+s*.153,.265+.082*i,b.z+.06],[.014,.070,.31],0xa67f4e,{seed:.13*i+.4})
  for(let i=0;i<5;i++)m.turned([b.x-.20+.05*i,.232,b.z+.03+.07*(i%2)],[[0,0],[.026,0],[.028,.01],[.028,.17],[.012,.215],[.012,.245],[.015,.247],[.015,.262],[0,.264]],{tone:[0x9ec4c0,0x86b0a6,0xb9d3cf][i%3],stuff:'enamel',rough:.08},18,(_x,y)=>y>.247?0xb0402e:undefined)
  m.turned([b.x+.19,.214,b.z+.08],[[0,0],[.066,0],[.070,.006],[.086,.19],[.091,.194],[.086,.198],[.080,.19],[.066,.012],[0,.010]],{tone:0xf0ede4,stuff:'enamel'},30,(_x,y)=>y>.188?0x23467c:undefined)
  // A small enamel lamp over the plate, on an arm from the rail.
  const [lx,ly,lz]=hobLamp
  m.pipe([[lx,2.19,-2.60],[lx,2.25,-2.46],[lx,2.23,lz-.10],[lx,2.13,lz]],.011,iron)
  m.turned([lx,ly-.03,lz],[[.024,.19],[.028,.165],[.050,.145],[.108,.075],[.150,.012],[.157,0],[.152,-.003],[.104,.066],[.044,.134],[.022,.150]],{tone:0x2f5f63,stuff:'enamel'},40)
  m.turned([lx,ly-.02,lz],[[0,0],[.018,.006],[.029,.024],[.030,.040],[.022,.060],[0,.066]],{tone:0xffd9a0,stuff:'glow',rough:5},20)
}
