import { farmFinish } from './farm-finish'
import type { Frame } from './farm-kit'

type Bay = [center: number, width: number, upstairs: number, downstairs: number]
const plaster = 0xe9e8df, timber = 0x735344, frame = 0x98765f, slate = 0x203242, honey = 0xffd391
const sides = [-1, 1]

// Sæból 3. Local +Z looks SSE. Fitted by eye to the owner's photos
// IMG_9868 (deck), IMG_9147 (east side) and IMG_9232 (stairs).
// The parcel fixes the plan. Heights, joinery and deck spans are estimates.
export function saebolSouth(p: Frame, w: number, d: number) {
  const { quad, glass, step, finish } = farmFinish(p)
  const h = 5.06, rise = 1.28, a = w/2, b = d/2
  const reveal = .17
  p.shade(w+5,d+5)
  p.box(plaster,0,h/2-1,0,w-2*reveal,h+2,d-2*reveal)
  const west = p.at(-a,0,0,-Math.PI/2), east = p.at(a,0,0,Math.PI/2)
  const south = p.at(0,0,b), north = p.at(0,0,-b,Math.PI)

  function sash(f: Frame, width: number, height: number, light: number, upper: boolean, side: number) {
    // Keep the glass behind the rendered face. Only the sill projects.
    f.box(timber,0,0,-.143,width,height,.066)
    const pane = f.at(0,0,-.092)
    pane.shape(light ? 'pane' : 'box',light || slate,0,0,0,width-.123,height-.12,.034)
    glass(pane.at(0,0,.023),width-.123,height-.12,light,'curtains')
    if (light) pane.shape('halo',0xffae65,0,0,.14,width*1.64,height*1.8,1)
    if (width>1.46) {
      pane.box(timber,side*width*.255,0,.044,.054,height,.052)
      if (height>1) pane.box(frame,side*width*.378,height*.216,.044,width*.24,.044,.05)
    } else if (upper) pane.box(frame,0,height*.22,.044,width,.052,.052)
    f.box(0xcac9be,0,-height/2-.033,-.039,width+.095,.066,.26)
  }

  // Split the plaster into horizontal bands around the real window voids.
  // Only the fully photographed sides get paired rows.
  function wall(f: Frame, span: number, bays: Bay[], low: number) {
    const edge = span/2
    for (const upper of [false,true]) {
      const height = upper ? 1.51 : low, bottom = upper ? 3.11 : .48
      const y = bottom+height/2, top = bottom+height
      const lo = upper ? 2.26 : -.85, hi = upper ? h : 2.26
      function block(l: number, r: number, base: number, end: number) {
        f.box(plaster,(l+r)/2,(base+end)/2,-reveal/2,r-l,end-base,reveal)
      }
      block(-edge,edge,lo,bottom)
      block(-edge,edge,top,hi)
      let start = -edge
      bays.forEach(([x,width,up,down],i) => {
        const left = i ? (bays[i-1][0]+x)/2 : -edge
        const right = i+1<bays.length ? (bays[i+1][0]+x)/2 : edge
        function render(l: number, r: number, base: number, end: number) {
          quad(f,plaster,[4,y-h,width/2,height/2],
            [l,base,.012,l-x,base-h],[r,base,.012,r-x,base-h],
            [r,end,.012,r-x,end-h],[l,end,.012,l-x,end-h])
        }
        const l = x-width/2, r = x+width/2
        block(start,l,bottom,top)
        render(left,right,lo,bottom)
        render(left,right,top,hi)
        render(left,l,bottom,top)
        render(r,right,bottom,top)
        sash(f.at(x,y,0),width,height,upper ? up : down,upper,i ? 1 : -1)
        start = r
      })
      block(start,edge,bottom,top)
    }
    quad(f,0xaaa99d,[3,0,0,0],[-edge,-.8,.018,-edge,-.8],[edge,-.8,.018,edge,-.8],
      [edge,.37,.018,edge,.37],[-edge,.37,.018,-edge,.37])
  }
  wall(west,d,[[-.377*d,1.1,0,honey],[-.195*d,1.14,honey,0],[.041*d,1.88,honey,honey]],.85)
  wall(south,w,[[-.255*w,1.97,honey,0],[.277*w,1.97,honey,honey]],1.4)
  wall(east,d,[[-.34*d,1.79,honey,honey],[0,1.79,honey,honey],[.34*d,1.79,0,honey]],1.4)

  // The entrance photo shows a raised door, a single high window and a
  // small pane in the stair cheek. Leave the hidden part of that wall plain.
  const landing = 2.32, porch = north.at(-.86,0,0)
  north.box(plaster,0,h/2-.5,-reveal/2,w,h+1,reveal)
  quad(north,plaster,[4,3.865-h,.59,.75],[-a,-1,.012,3.84-a,-1-h],[a,-1,.012,3.84+a,-1-h],
    [a,h,.012,3.84+a,0],[-a,h,.012,3.84-a,0])
  sash(north.at(-3.84,3.865,.19),1.18,1.51,0,true,1)
  porch.box(timber,0,landing+1.105,.06,1.21,2.21,.13)
  porch.box(0xa58d72,0,landing+1.06,.125,1.02,2.12,.053)
  glass(porch.at(0,landing+1.48,.161),.77,.95,honey,true)
  porch.box(slate,-.47,landing+1,.185,.055,.21,.068)
  porch.box(slate,-.79,landing+1.59,.079,.105,.18,.14)
  const n = 13, run = .29, lead = 1.58, end = lead+(n-1)*run
  for (let i=0; i<n; i++) {
    const depth = i ? run : lead, z = i ? lead+(i-.5)*run : lead/2
    const y = landing*(1-i/n)
    porch.box(0xb1b3aa,0,y/2-.23,z,1.59,y+.46,depth)
    step(porch,y,z,1.58,depth)
  }
  for (const s of sides) {
    const x = s*.86
    porch.box(plaster,x,1.33,lead/2,.165,3.85,lead)
    // The landing and wall hide the return half of this triangular prism.
    // Its slope ends flush with the last step, even in silhouette.
    porch.box(plaster,x,.19,(lead+end)/2,.161,1.46,end-lead)
    porch.at(x,0,lead,Math.PI/2).shape('gable',plaster,0,.92,0,2*(end-lead),landing,.161)
    porch.beam(0xd5d4c8,[x,3.24,lead],[x,3.24-landing,end],.165)
  }
  sash(porch.at(-1.101,1.14,lead/2,-Math.PI/2),.85,.77,0,false,1)
  porch.at(0,0,end/2).shade(3.5,end+2)

  // A pair of low unrailed platforms meet one board height apart.
  // Keep individual boards and weathering on the near-only finish layer.
  function deck(f: Frame, length: number, depth: number) {
    const x = length/2, z = depth/2, count = Math.round(depth/.142)
    f.shade(length+2,depth+1.7,.61)
    f.box(0x62503b,0,-.04,0,length,.07,depth)
    f.box(0x876a4e,0,-.167,z-.2,length,.173,.14)
    const bays = Math.ceil(length/1.38)
    for (let i=0; i<=bays; i++) {
      const u = (length-.14)*(i/bays-.5)
      f.box(0x997659,u,-.127,0,.087,.127,depth)
      if (i%2===0 || i===bays) f.box(0x66503b,u,-.44,z-.2,.115,.5,.13)
    }
    const wood = [0xb89a76,0xbb9d78,0xb39774,0xc0a27d,0xbca07d]
    for (let i=0; i<count; i++) {
      const far = z-depth*i/count, near = far-depth/count+.006
      quad(f,wood[(i+Math.floor(i*i/7))%wood.length],[3,1,0,0],[-x,0,far,far,1],[x,0,far,far,length+1],
        [x,0,near,near,length+1],[-x,0,near,near,1])
    }
  }
  deck(west.at(1.33,.36,1.42),d+2.66,2.84)
  deck(south.at(0,.24,1.33),w,2.66)
  deck(north.at(-(a+1.81)/2,.25,2.48),a-1.81,4.96)

  // The small windbreak and bench seen across the entrance platform.
  const corner = north.at(-a+.073,.25,1.81,Math.PI/2)
  for (const i of [-1,0,1]) corner.box(0xa98a63,1.59*i,.67,0,.086,1.4,.086)
  for (let i=0; i<6; i++) {
    const y = .135+i*.15, wood = i%2 ? 0xb9966d : 0xbf9f77
    corner.box(wood,0,y,.061,3.24,.143,.047)
    corner.box(wood,1.59,y,.75,.048,.143,1.36)
  }
  corner.box(0xc3a57f,0,.75,.63,1.94,.083,.66)
  corner.box(0xc3a57f,0,.45,1.24,2.09,.073,.33)
  for (const s of sides) {
    corner.box(0x93765a,.73*s,.37,.65,.095,.74,.44)
    corner.box(0x93765a,.73*s,.22,1.24,.09,.44,.28)
  }

  // Thin rolled eave and shallow hipped roof. The folded seams follow the
  // same slope as the instanced hip when its near finish drops out.
  const red = 0xb66156, x = a+.24, z = b+.24
  p.box(0xc1bdb0,0,h-.102,0,w+.38,.182,d+.38)
  p.box(0x665d58,0,h-.022,0,w+.47,.067,d+.47)
  p.shape('hip',red,0,h+rise/2,0,2*x,rise,2*z)
  p.box(red,0,h+rise,0,.161,.116,.86*z)
  for (const s of sides) {
    for (const t of sides) p.beam(red,[0,h+rise,s*z*.43],[t*x,h,s*z],.109)
    for (const long of [false,true]) {
      const f = p.at(0,0,0,long ? s*Math.PI/2 : s>0 ? 0 : Math.PI)
      const [l,r,u,v] = long ? [z,x,z*.43,x*.01] : [x,z,x*.01,z*.43]
      const y = h+.015
      quad(f,red,[1,.43,0,0],[-l,y,r,-l,0],[l,y,r,l,0],
        [u,y+rise,v,u,5],[-u,y+rise,v,-u,5])
    }
  }
  p.box(0xd2d0c4,1.31,h+1.42,-2.67,.227,1.4,.25)
  p.box(0x686363,1.31,h+2.09,-2.67,.267,.1,.29)
  finish('Sæból 3 · deck and plaster')
}
