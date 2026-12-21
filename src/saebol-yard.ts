import { fastNormals } from './fast-normals'
import * as T from 'three'
import { fence, fenceTimber } from './farm-fence'
import type { Frame } from './farm-kit'

// Sæbólskirkja. See docs/saebol.md for the overhead measurements and
// the head-on view that resolves the gate position. +Z faces the lane.
const lime = 0xf2f4ed, steel = 0xe7efed
const sides = [-1,1]
type Point = [number,number,number]

function pillar(p: Frame) {
  p.box(0xbec4bb,0,.24,0,.354,.81,.354)
  p.box(lime,0,.69,0,.352,.99,.352)
  p.shape('hip',lime,0,1.227,0,.364,.092,.364)
  p.shade(.91,.9,.52)
}

// The two white leaves have radial bars set into concentric arcs. The
// bottom is straight, while the upper rails rise to meet at the latch.
function ironwork(p: Frame) {
  for(const s of sides) {
    const hinge = s*.90, end = s*.022, span = .878, foot = .088
    const low = .996, high = 1.138
    p.beam(steel,[hinge,foot,0],[hinge,low,0],.039)
    p.beam(steel,[end,foot,0],[end,high,0],.036)
    p.beam(steel,[hinge,foot,0],[end,foot,0],.039)
    p.beam(steel,[hinge,low,0],[end,high,0],.039)
    const ray = (angle:number,r:number):Point => [
      hinge-s*r*Math.cos(angle),foot+r*Math.sin(angle),0,
    ]
    for(const radius of [.207,.594]) {
      const segments=radius>.4?10:5
      for(let i=0;i<segments;i++) {
        const a=Math.PI*.5/segments
        p.beam(steel,ray(i*a,radius),ray((i+1)*a,radius),.027)
      }
    }
    for(const degrees of [16,30,42,51,61,74]) {
      const a=degrees*Math.PI/180
      const r=Math.min(span/Math.cos(a),(low-foot)/(Math.sin(a)-(high-low)*Math.cos(a)/span))
      p.beam(steel,ray(a,.207),ray(a,r),.025)
    }
    for(const y of [.24,.85])p.box(0x8e9692,s*.949,y,-.022,.119,.053,.08)
  }
  p.box(0x777b72,0,.763,.029,.174,.047,.062)
}

// One extruded pointed board in local metres. End grain, the two cut
// shoulders and darker feet stay visible from both sides of the fence.
function board() {
  const verts:number[]=[],indices:number[]=[],uv:number[]=[],tints:number[]=[]
  const outline=[[-.052,.052],[.052,.052],[.052,.89],[0,.964],[-.052,.89]]
  function add(i:number,s:number) {
    const [x,y]=outline[i]
    verts.push(x,y,s*.017)
    uv.push(.5+x*2.32,y)
    const f=y<.2?.55:y>.92?1.24:1
    tints.push(f,f,.94*f)
  }
  for(const s of sides){
    const k=verts.length/3
    for(let i=0;i<5;i++)add(s>0?i:4-i,s)
    indices.push(k,k+1,k+2,k,k+2,k+3,k,k+3,k+4)
  }
  for(let i=1;i<5;i++) {
    const k=verts.length/3, next=(i+1)%5
    add(i,1);add(i,-1);add(next,-1);add(next,1)
    indices.push(k,k+1,k+2,k,k+2,k+3)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(tints,3))
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setIndex(indices)
  fastNormals(shape)
  return shape
}

export function churchyard(p: Frame) {
  const front = 10, back = -13, edge = 10
  const gate = p.ground(0,front)
  ironwork(gate)
  const boards:Frame[]=[]
  function rail(x:number,z:number,yaw:number,length:number) {
    const run = p.at(x,0,z,yaw)
    const spans=Math.ceil(length/2.5)
    const local=(u:number)=>run.ground(u,0).origin.y-run.origin.y
    for(let i=0;i<spans;i++){
      const a=length*i/spans, b=length*(i+1)/spans
      const start=local(a),end=local(b)
      if(i) run.shape('post',0x74624d,a,start+.37,-.115,.102,1.05,.103)
      for(const h of [.18,.794])run.beam(0x574d36,[a,start+h,-.047],[b,end+h,-.047],.061,.069)
    }
    const count=Math.round((length-.31)/.176)
    for(let j=0;j<count;j++)boards.push(run.ground(.155+(j+.5)*(length-.31)/count,0))
  }
  for(const s of sides) {
    pillar(p.ground(s*edge,front))
    pillar(p.ground(s*edge,back))
    pillar(p.ground(s*1.12,front))
    rail(s>0?1.12:-edge,front,0,edge-1.12)
    rail(s*edge,s>0?front:back,s*Math.PI/2,front-back)
  }
  rail(edge,back,Math.PI,edge*2)
  const wood=new T.MeshLambertMaterial({map:fenceTimber(),vertexColors:true})
  const row=new T.InstancedMesh(board(),wood,boards.length)
  row.name='Sæbólskirkja | pointed pickets'
  const matrix=new T.Matrix4(),color=new T.Color()
  boards.forEach(({origin,yaw},i)=>{
    matrix.makeRotationY(yaw).setPosition(origin)
    row.setMatrixAt(i,matrix)
    row.setColorAt(i,color.setHex(i%11===7?0x584c37:i%4===3?0x725f47:0x63563a))
  })
  p.kit.add(row)

  // Short wear in the grass between the gate and the two stone steps.
  for(let j=0;j<5;j++) p.ground(.05*Math.sin(j*3),6.52+j*.792).shade(1.34,1.42,.17)
  // Small, unlettered stones in the southeastern part of the enclosure.
  // Their distribution suggests the group in the photographs. Individual
  // memorials and identifying details are intentionally omitted.
  for(const [x,z,w,h,tone] of [
    [5.2,2.5,.52,.54,0xb1b6b0],[6.68,2.6,.49,.47,0x636969],
    [5.25,5.3,.57,.55,0xededdf],[6.56,5.31,.58,.54,0xe3e4d6],
    [7.83,5.25,.6,.56,0xf1efe1],[8.03,2.36,.59,.49,0x454b4d],
  ]){
    const stone=p.ground(x,z)
    stone.box(0x787e73,0,.064,0,w+.09,.18,.24)
    stone.shape('arch',tone,0,.116,0,w,h,.131)
    stone.ground(0,.25).shade(w+.56,1.34,.41)
  }
}

// An open edge towards the barn and an offset corner by the garden.
// The wire is visible from the east in Oberti’s flight at 00:52.
export function gardenFence(p: Frame) {
  let previous: Frame | null = null
  function post(x:number,z:number) {
    const next=p.ground(x,z)
    fence(next,previous,false)
    previous=next
  }
  for(let i=0;i<11;i++)post(-18.7+4.14*i,22-.14*i)
  for(let i=1;i<=4;i++)post(22.7-.34*i,20.6-3.81*i)
}
