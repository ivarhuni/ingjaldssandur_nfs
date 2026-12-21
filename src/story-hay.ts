import { fastNormals } from './fast-normals'
import * as T from 'three'

// One shape from the mouth of the baler to the field and the wrapping table.
// Wide bundles run around the roll, so the grain stays readable as it turns.
export function storyHay() {
  const vertices:number[]=[],colours:number[]=[],indices:number[]=[]
  const n=18,straw=new T.Color(0xe5cb78),cord=new T.Color(0xfffcec)
  let previous=-1,previousRadius=0
  function ring(x:number,radius:number,light:number,thread=false) {
    const start=vertices.length/3
    const shoulder=1-T.MathUtils.smoothstep(Math.abs(x),.54,.68)
    const wave=shoulder*T.MathUtils.smoothstep(Math.abs(x),.06,.19)
    const coil=T.MathUtils.smoothstep(radius,0,.06)*(1-T.MathUtils.smoothstep(radius,.51,.61))
    const c=thread?cord:straw
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n
      const drift=(.017*Math.sin(a+x*6)+.012*Math.sin(2*a-x*3))*wave
      const spiral=a+radius*42+.32*Math.sin(3*a+radius*18)
      const ridge=Math.cos(spiral)*coil
      const r=radius*(1+.012*Math.cos(3*a+2*x)+.006*Math.sin(5*a-5*x))
      vertices.push(x+drift+.009*Math.sign(x)*ridge,r*Math.cos(a),r*Math.sin(a))
      // Stagger the darker ends of the stalks in adjacent bundles.
      const shade=thread?light:light*(.94+.13*Math.cos(3*a+43*x)+.08*Math.sin(a-8*x)+.38*ridge)
      colours.push(c.r*shade,c.g*shade,c.b*shade*(thread?1:.81+.18*Math.sin(2*a+26*x)))
      if(previous>=0) {
        const j=(i+1)%n
        // At each centre only one triangle of the quad has area.
        if(previousRadius>0)indices.push(previous+i,previous+j,start+i)
        if(radius>0)indices.push(previous+j,start+j,start+i)
      }
    }
    previous=start
    previousRadius=radius
  }
  // Fine radial samples let the tight coil on each cut end spiral into
  // the shoulder without a seam where the first and last vertices meet.
  const end=Array.from({length:16},(_,i)=>[.704,.037*i,.94])
  end.push([.69,.61,.68],[.655,.675,1.09])
  for(const [x,r,k] of end)ring(-x,r,k)
  const edges=[-.6,-.535,-.39,-.256,-.185,-.045,.045,.19,.31,.39,.54,.6]
  for(let i=0;i<edges.length;i++) {
    const x=edges[i]
    ring(x,.696,.74)
    if(i+1<edges.length)ring((x+edges[i+1])*.5,.705,1.07+.21*Math.sin(i*2.4))
  }
  for(const [x,r,k] of end.reverse())ring(x,r,k)
  // The strings are the last indices. The press can tie the full roll
  // without adding a second draw or rebuilding the straw every frame.
  const loose=indices.length
  for(const sign of [-1,1]) {
    previous=-1
    for(const [offset,k] of [[-.047,.30],[-.024,.98],[.024,1.1],[.047,.29]])
      ring(sign*.39+offset,.722,k,true)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  shape.setIndex(indices)
  fastNormals(shape)
  return {shape,loose}
}
