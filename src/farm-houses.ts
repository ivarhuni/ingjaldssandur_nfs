import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'
import { chimney, lamp } from './farm-props'

const white = 0xf4f3e9, zinc = 0x869497, iron = 0x384148, slate = 0x233240, amber = 0xffcd89
const sides = [-1, 1]
type Bay = [axis: number, width: number, tint: number, height?: number]

// Coordinates follow the mapped footprint. The front wall is south (+Z).
// The unphotographed openings and colour details are interpretations.
// See docs/farm-reference.md for the camera matches and their limits.
export function homestead(p: Frame, site: 'astun' | 'hraun', w: number, d: number) {
  const astun = site === 'astun'
  const wall = astun ? 0xf0eee4 : 0xe4e7df
  const roof = astun ? 0xb45949 : 0xc15b50
  const trim = astun ? 0x713733 : 0x42545b
  const h = astun ? 3.34 : 4.18
  const floor = astun ? .54 : 1.26
  const { quad, glass, step, finish } = farmFinish(p)

  function block(q: Frame, width: number, length: number) {
    q.shade(width+4,length+4)
    q.box(0x929b99,0,floor-3.22,0,width+.12,6.4,length+.12)
    q.box(wall,0,(h+floor-.05)/2,0,width,h-floor+.05,length)
  }

  function window(f: Frame, width: number, height: number, tint: number, low = false) {
    f.box(low ? iron : trim,0,0,.039,width+.22,height+.2,.09)
    f.box(low ? zinc : white,0,0,.088,width+.124,height+.12,.055)
    const pane = f.at(0,0,.13)
    if (tint) {
      pane.shape('pane',tint,0,0,0,width,height,.03)
      pane.shape('halo',0xff9442,0,0,.07,width*1.61,height*1.72,1)
    } else pane.box(slate,0,0,0,width,height,.03)
    glass(pane.at(0,0,.025),width,height,tint,low || width < 1 ? true : 'curtains')
    const sash = low ? zinc : white
    if (width > 1.17) {
      const stile = width > 2.5 ? .22 : .17
      for (const s of width > 2.5 ? sides : [1]) {
        pane.box(sash,s*stile*width,0,.049,.062,height,.056)
      }
    }
    if (!low) pane.box(sash,0,height*.225,.048,width,.062,.056)
    f.box(low ? iron : zinc,0,-height/2-.113,.108,width+.34,.077,.27)
  }

  // One bay per opening keeps the rain marks under the actual sills,
  // including the irregular spacing on the lane side at Hraun.
  function facade(f: Frame, span: number, bays: Bay[], basement: number[] = [], gable = false) {
    const a = span/2
    quad(f,0x9fa8a6,[3,0,0,0],[-a,-1,.07,-a,-1],[a,-1,.07,a,-1],
      [a,floor-.02,.07,a,floor-.02],[-a,floor-.02,.07,-a,floor-.02])
    f.box(0xc4c8bf,0,floor-.06,.054,span,.115,.11)
    for (const x of basement) window(f.at(x,.63,.071),1.26,.47,0,true)
    const y = floor+1.49
    for (let i=0; i<bays.length; i++) {
      const [x,width,tint,height=1.39] = bays[i]
      const left = i ? (bays[i-1][0]+x)/2 : -a
      const right = i+1 < bays.length ? (bays[i+1][0]+x)/2 : a
      const cy = width ? y : floor+1.09
      const lo = floor-.012
      quad(f,wall,[gable ? 5 : 4,cy-h,width ? width/2+.13 : .66,width ? height/2+.13 : 1.13],
        [left,lo,.014,left-x,lo-h],[right,lo,.014,right-x,lo-h],
        [right,h,.014,right-x,0],[left,h,.014,left-x,0])
      if (width) window(f.at(x,cy,0),width,height,tint)
      else entrance(f.at(x,0,0))
    }
  }

  function entrance(f: Frame) {
    const paint = astun ? 0x8d3e37 : 0x354f54
    const door = f.at(0,floor,0)
    door.box(iron,0,1.07,.052,1.34,2.32,.094)
    door.box(white,0,1.08,.099,1.25,2.22,.078)
    door.box(paint,0,1.044,.145,1.05,2.11,.062)
    door.shape('pane',amber,0,1.43,.184,.765,.91,.023)
    glass(door.at(0,1.43,.205),.765,.91,amber,true)
    door.box(white,0,1.44,.219,.77,.058,.035)
    door.box(0xc5ac73,.394,.9,.235,.16,.055,.1)
    for (const s of sides) door.box(trim,s*.205,.467,.184,.34,.618,.024)
    lamp(door.at(.88,1.99,0))
    door.box(iron,0,2.34,.448,2.3,.118,.97)
    door.box(roof,0,2.416,.445,2.39,.073,1.02)
    const n = astun ? 3 : 7
    const rise = floor/n, run = .32
    for (let j=0; j<n; j++) {
      const deep = j ? run : 1.12
      const z = j ? 1.12+(j-.5)*run : .56
      f.box(0x899293,0,floor-j*rise-.74,z,1.74,1.48,deep)
      step(f,floor-j*rise,z,1.74,deep)
    }
    for (const s of sides) {
      const x = s*.788, end = 1.04+(n-1)*run
      door.beam(iron,[x,1.91,.08],[x,2.3,.77],.067)
      door.box(iron,x,.46,1.04,.059,.93,.059)
      door.box(iron,x,.46,.22,.059,.93,.059)
      door.box(iron,x,.456-(n-1)*rise,end,.059,.93,.059)
      for (const y of [.48,.92]) {
        door.box(iron,x,y,.63,.054,.054,.88)
        door.beam(iron,[x,y,1.04],[x,y-(n-1)*rise,end],.057)
      }
    }
    f.at(0,0,1).shade(3.8,astun ? 3.5 : 5.6,.53)
  }

  function drain(f: Frame) {
    f.box(zinc,0,h/2-.2,.13,.105,h-.42,.11)
    f.beam(zinc,[0,h-.22,.13],[0,h-.05,.24],.108)
    f.beam(zinc,[0,.26,.13],[0,.14,.31],.11)
    for (const y of [.61,h-.57]) f.box(iron,0,y,.127,.138,.044,.133)
  }

  function hip(q: Frame, width: number, depth: number, rise: number) {
    const a = (width+.59)/2, b = (depth+.59)/2
    q.box(iron,0,h-.09,0,width+.43,.205,depth+.43)
    q.shape('hip',roof,0,h+rise/2,0,2*a,rise,2*b)
    q.box(roof,0,h+rise,0,.18,.115,b*.87)
    for (const s of sides) {
      for (const t of sides) q.beam(roof,[0,h+rise,t*b*.43],[s*a,h,t*b],.11)
      for (const side of [false,true]) {
        const f = q.at(0,0,0,side ? s*Math.PI/2 : s>0 ? 0 : Math.PI)
        const [x,z,u,v] = side ? [b,a,b*.43,a*.01] : [a,b,a*.01,b*.43]
        const y = h+.014
        quad(f,roof,[1,.52,0,0],[-x,y,z,-x,0],[x,y,z,x,0],
          [u,y+rise,v,u,4],[-u,y+rise,v,-u,4])
      }
    }
  }

  if (astun) {
    block(p,w,d)
    const rise = 2.63
    p.shape('gable',wall,0,h,0,w,rise,d)
    p.box(roof,0,h+rise+.142,0,.17,.14,d+.62)
    // The long ridge reads above the triangular white south face in the
    // two views from the pass. No photo resolves the opposite end.
    for (const s of sides) {
      const f = p.at(0,0,0,s*Math.PI/2)
      const r = w/2+.296, b = d/2+.26
      const slope = Math.atan2(rise,w/2), y = h+rise+.09
      p.box(roof,s*r/2,y-r*Math.tan(slope)/2,0,r/Math.cos(slope),.146,2*b,-s*slope)
      quad(f,roof,[1,.515,0,0],[-b,y-rise*r*2/w+.098,r,-b,0],[b,y-rise*r*2/w+.098,r,b,0],
        [b,y+.098,0,b,5.2],[-b,y+.098,0,-b,5.2])
      for (const t of sides) p.beam(white,[0,y,t*b],[s*r,h-.087,t*b],.186,.12)
      f.box(iron,0,h-.163,r-.08,d+.48,.165,.197)
      for (const j of sides) drain(f.at(j*(d/2-.225),0,w/2))
      const end = p.at(0,0,s*d/2,s>0 ? 0 : Math.PI)
      facade(end,w,[[-2,2.21,s>0 ? 0 : amber],[1.86,1.92,s>0 ? 0xffe0ac : 0]],[],true)
      quad(end,wall,[5,.911,.65,.66],[-w/2,h,.014,-w/2,0],[w/2,h,.014,w/2,0],
        [.001,h+rise,.014,.001,rise],[-.001,h+rise,.014,-.001,rise])
      window(end.at(0,h+.911,0),1.05,1.08,0xffbb75)
    }
    facade(p.at(-w/2,0,0,-Math.PI/2),d,[[-4.36,1.27,0xffdd9d],[-1.9,0,0],[.77,1.64,amber],[3.74,2.18,0]])
    facade(p.at(w/2,0,0,Math.PI/2),d,[[-3.73,2.13,0xffdca2],[-.38,1.47,0xffbb75],[3.55,2.29,amber]])
    chimney(p.at(-.8,0,-2.67),h+rise-.36,wall)
  } else {
    // OSM way 281094513 has a northwest return. The two blocks meet
    // behind the join to keep the footing and roof watertight on slopes.
    const projection = 2.5, main = w-projection, wing = 5.75
    const q = p.at(projection/2,0,0)
    const z = (wing-d)/2
    block(q,main,d)
    block(p.at((projection-w)/2+.04,0,z+.01),projection+.08,wing-.02)
    hip(q,main,d,1.39)
    hip(p.at(-w/2+2.78,0,z,Math.PI/2),wing,5.56,.92)
    chimney(q.at(1.34,0,-3.58),h+1.12,wall)
    facade(q.at(0,0,d/2),main,[[-2.12,2.92,amber],[2.05,2.77,0xffdea8]],[-2.12,2.05])
    facade(p.at(0,0,-d/2,Math.PI),w,[[-4.25,1.22,0],[-1.92,1.36,amber],[1.5,2.24,amber],[4.14,1.47,0]],[-1.92,4.14])
    facade(p.at(w/2,0,0,Math.PI/2),d,[[-5.37,2.42,0xffd795],[-1.86,1.07,amber,2.04],
      [1.29,2.37,0],[4.31,.92,amber],[5.89,.92,0xffd091]],[-4.86,-1.86,1.29])
    facade(p.at(-w/2,0,z,-Math.PI/2),wing,[[-1.32,1.44,0],[1.255,0,0]])
    facade(p.at(-w/2+projection/2,0,-d/2+wing),projection,[[0,1.05,amber]])
    facade(p.at(-w/2+projection,0,wing/2,-Math.PI/2),d-wing,[[-2.1,2.26,0xffe5ab],[1.95,2.66,0]],[-2.1,1.95])
    for (const s of sides) drain(p.at(w/2,0,s*(d/2-.22),Math.PI/2))
    drain(p.at(-w/2,0,-d/2+.21,-Math.PI/2))
    drain(p.at(-w/2+projection,0,d/2-.21,-Math.PI/2))
  }
  finish(astun ? 'Ástún · pitched roof and south gable' : 'Hraun · hip and northwest return')
}
