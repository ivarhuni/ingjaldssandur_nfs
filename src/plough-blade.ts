import * as T from 'three'
import { bolts } from './machine-details'
import { Machined as Parts, settle } from './machine-parts'
import { tau, type Point } from './story-machinery-parts'

// Ljósin á Sæbóli. Steel and red enamel keep the yellow tape exclusive to
// things the player can break. Dimensions are metres from the front axle.
export const bladeSteel=0x8a939c
const iron=0x303e4d, black=0x141c26, red=0xc4142d, bright=0xdce8ef, zinc=0xa9bac4
// The 135's nine sprung weights reach 878 mm ahead of the axle at rest.
// Even the back face of the tightest bend sits 914 mm ahead of it.
const scoop=(y:number)=>-.94-.98*(y-.685)**2

// A rolled mouldboard. The toe and the upper return both lead the belly,
// so snow climbs the face and curls over instead of sliding underneath.
function mouldboard(steel:Parts,frame:Parts) {
  for(const front of [true,false]) {
    const sheet=new T.PlaneGeometry(2.66,.73,front?48:1,22).translate(0,.71,0)
    if(front)sheet.rotateY(Math.PI)
    const p=sheet.attributes.position,n=sheet.attributes.normal
    for(let i=0;i<p.count;i++) {
      const y=p.getY(i), slope=-1.96*(y-.685), k=(front?1:-1)/Math.hypot(1,slope)
      p.setZ(i,scoop(y)+(front?0:.026))
      n.setXYZ(i,0,slope*k,-k)
    }
    // The lower sweep is scoured bright by the gravel. Higher up the steel keeps its skin,
    // and against the end plates and under the rolled rim it never shines.
    const wear=new Float32Array(p.count)
    for(let i=0;i<p.count;i++) {
      const x=p.getX(i),y=p.getY(i)
      wear[i]=front?.95*(1-T.MathUtils.smoothstep(y+.045*Math.sin(5*x)+.02*Math.sin(17*x),.30,.80))*(1-T.MathUtils.smoothstep(Math.abs(x),1.20,1.31)):.1
    }
    sheet.setAttribute('wear',new T.BufferAttribute(wear,1))
    steel.add(front?bladeSteel:iron,sheet)
  }
  // Three ribs rolled into the back, and the folded lip.
  for(const y of [.46,.93])frame.box(iron,[2.60,.055,.040],[0,y,scoop(y)+.044],.010)
  // The middle one stops at the inner gussets: the weights rock forward to within a hand of the sheet there.
  for(const s of [-1,1])frame.box(iron,[.79,.055,.040],[s*.905,.70,scoop(.70)+.044],.010)
  steel.bar(0xb3c6d3,.042,[-1.337,1.079,-1.063],[1.337,1.079,-1.063],28)
  frame.box(iron,[2.6,.065,.072],[0,1.037,-1.014])

  // Three replaceable cutting sections with a polished bevel and recessed
  // washers. A steeper rake keeps the toe at its original snow contact.
  for(const x of [-.916,0,.916]) {
    steel.profile(0x43525f,.908,x,[[-1.091,.185],[-1.064,.357],[-.997,.352],[-1.03,.185]],0)
    steel.profile(bright,.908,x,[[-1.094,.185],[-1.089,.221],[-1.079,.221],[-1.07,.185]],0,.0006)
    for(const dx of [-.351,-.12,.12,.351]) {
      const at=(d:number):Point=>[x+dx,.277+.155*d,-1.077-.988*d]
      frame.bar(black,.034,at(-.008),at(.007),10)
      steel.bar(bright,.022,at(.005),at(.024),6)
    }
  }
}

function endPlate(steel:Parts,frame:Parts,s:number) {
  // A red cheek wraps the side of the steel. Its inner edge also braces
  // the socket for the flexible width marker, visible above the snow.
  const x=1.328*s
  frame.profile(red,.046,x,[[-1.071,.28],[-1.02,.428],[-.966,.63],[-.976,.83],[-1.101,1.086],
    [-1.014,1.094],[-.908,.947],[-.847,.692],[-.857,.498],[-.948,.345],[-.994,.256]],.006)
  for(const [y,z] of [[.399,-.992],[.673,-.905],[.946,-.987]]) {
    steel.bar(bright,.026,[x,y,z],[x+s*.039,y,z],6)
  }
  // Short wear shoes and the captive pins on each end of the rolled lip.
  frame.profile(iron,.096,s*1.275,[[-1.04,.193],[-.88,.193],[-.831,.224],[-.965,.333],[-1.017,.307]],0)
  steel.bar(bright,.03,[x,1.079,-1.063],[s*1.365,1.079,-1.063],8)
  const post=(y:number):Point=>[s*(1.273+.068*(y-.92)),y,-.937]
  frame.bar(iron,.045,post(.92),post(1.082),10)
  steel.bar(bright,.047,post(1.056),post(1.075),10)
  frame.bar(black,.017,post(1.072),post(1.449),12)
  // The marker stands on a spring, so that a snow bank bends it and no more.
  const coil:Point[]=[]
  for(let i=0;i<=48;i++) { const t=i/48,[px,py,pz]=post(1.10+.085*t); coil.push([px+.031*Math.cos(t*tau*6),py,pz+.031*Math.sin(t*tau*6)]) }
  steel.pipe(zinc,.0055,coil,60)
  bolts(frame,[x+s*.028,.52,-.94],[x+s*.028,.84,-.93],3,[s,0,0],.012)
  steel.bar(bright,.027,post(1.359),post(1.405),8)
  frame.bar(0xff1536,.038,post(1.405),post(1.555),10,.033)
}

function linkage(steel:Parts,frame:Parts,s:number) {
  // Gussets tie the folded back of the scoop to the two push beams. Keep
  // the rams inboard of the steering knuckles and below the headlamps.
  const rib:[number,number][]=[.36,.46,.56,.66,.76,.86,.96,1.06].map(y=>[scoop(y)+.012,y])
  rib.push([-.979,1.066],[-.784,.821],[-.764,.503],[-.942,.322],[-1.04,.319])
  for(const x of [.515,1.065])frame.profile(iron,.046,s*x,rib,0)
  // The two braces stop at the inner ribs. A full-width crossmember here
  // would pass through the ballast as the body rocks on the suspension.
  frame.box(iron,[.78,.095,.09],[s*.845,.54,-.846],.014)
  const x=s*.515
  frame.box(iron,[.114,.115,.821],[x,.526,-.463],.016)
  frame.box(black,[.14,.16,.118],[x,.52,-.111],.012)
  frame.box(red,[.145,.17,.149],[x,.527,-.803],.015)
  steel.bar(bright,.035,[x-.088,.525,-.794],[x+.088,.525,-.794],8)
  const rod=(t:number):Point=>[x,.593+t*.292,-.177-t*.691]
  steel.bar(bright,.026,rod(.47),rod(1),10)
  frame.bar(red,.052,rod(0),rod(.55),12)
  frame.bar(black,.056,rod(.52),rod(.61),12)
  steel.bar(bright,.055,rod(.49),rod(.525),12)
  for(const t of [0,1]) {
    const [,y,z]=rod(t)
    frame.bar(iron,.058,[x-.053,y,z],[x+.053,y,z],10)
    steel.bar(bright,.032,[x-.066,y,z],[x+.066,y,z],8)
  }
  // The pin of the ram has a clip, the bracket its gussets.
  for(const d of [-1,1])frame.profile(iron,.014,x+d*.068,[[-.86,.60],[-.78,.94],[-.70,.94],[-.70,.60]],.003)
  frame.pipe(black,.012,[[x,.59,-.12],[x+s*.067,.724,-.233],[x+s*.068,.764,-.407],[x,.74,-.46]],9)
}

export function blade(front:number):T.Group {
  const root=new T.Group(), steel=new Parts(), frame=new Parts()
  root.name='Ljósin · blade'
  root.position.z=front
  mouldboard(steel,frame)
  for(const s of [-1,1]) {
    endPlate(steel,frame,s)
    linkage(steel,frame,s)
  }
  for(const mesh of [
    steel.finish(root,'Ljósin · rolled steel'),
    frame.finish(root,'Ljósin · lift and guides'),
  ])mesh.castShadow=mesh.receiveShadow=true
  settle(root)
  return root
}
