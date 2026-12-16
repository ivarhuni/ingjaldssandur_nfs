import * as T from 'three'
import { Parts } from './story-machinery-parts'

// Gauja's flag passes from the snow track to the rally start. A stitched
// edge stays fixed to the pole while the far end bends in the valley wind.
export function startingFlag() {
  const root=new T.Group(), frame=new Parts()
  root.name='Heim · starting flag'
  frame.bar(0x305067,.026,[0,-.1,0],[0,1.78,0])
  frame.oval(0xffb52a,[.06,.06,.06],[0,1.8,0])
  frame.bar(0xe74721,.14,[0,-.09,0],[0,.08,0],12,.08)
  frame.finish(root,'Flagstaff')
  const cloth=new T.PlaneGeometry(.9,.6,18,8).translate(.46,1.42,0).toNonIndexed()
  const p=cloth.getAttribute('position'),color=new T.Color(),colors=[]
  for(let i=0;i<p.count;i+=3) {
    const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3
    const y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3
    color.setHex((Math.floor((x-.01)/.15)+Math.floor((y-1.12)/.15))%2?0xfff8dd:0x0e223c)
    for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b)
  }
  cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const flag=new T.Mesh(cloth,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
  root.add(flag)
  const rest=p.clone()
  if(p instanceof T.BufferAttribute)p.setUsage(T.DynamicDrawUsage)
  return {root,pose(t:number) {
    for(let i=0;i<p.count;i++) {
      const x=rest.getX(i),a=x*10.9-t*4.9
      p.setXYZ(i,x-.041*x*(1+Math.sin(a)),rest.getY(i)+x*(.042*Math.sin(a*.5)-.037),
        x*(.118*Math.sin(a)+.032*Math.sin(2*a)))
    }
    p.needsUpdate=true
    cloth.computeVertexNormals()
  }}
}

// Crayon marks in the physical logbook. The same sheep returns opposite
// the last drawing. Keep the drawings wordless in either language.
function paint(c:CanvasRenderingContext2D,finale:boolean) {
  const ink='#122843', blue='#197fc3', red='#db3827', gold='#ffb426'
  c.fillStyle='#fff5d6'
  c.fillRect(0,0,1024,560)
  c.lineCap=c.lineJoin='round'
  function line(color:string,width:number,...points:number[]) {
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke()
  }
  function dot(x:number,y:number,r:number,color:string) {
    c.beginPath()
    c.arc(x,y,r,0,Math.PI*2)
    c.fillStyle=color
    c.fill()
  }
  for(const x of [0,512]) {
    for(let i=0;i<5;i++)line('#91c359',6,x+46,439+6*i,x+136,420+6*i,x+274,431+5*i,x+455,416+7*i)
    line('#80cbee',8,x+38,173,x+137,77,x+220,153,x+319,60,x+471,188)
  }
  dot(78,71,31,gold)
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5
    line(gold,7,78+41*Math.sin(a),71+41*Math.cos(a),78+56*Math.sin(a),71+56*Math.cos(a))
  }
  for(const x of [136,181,282,315])line(ink,15,x,318,x+5,411,x-11,412)
  for(let i=0;i<13;i++) {
    const a=i*Math.PI*2/13
    dot(222+91*Math.sin(a),271+57*Math.cos(a),45,ink)
    dot(222+91*Math.sin(a),271+57*Math.cos(a),39,'#524246')
  }
  dot(218,269,68,'#524246')
  dot(349,236,69,ink)
  line(ink,28,295,218,260,202)
  line(ink,28,392,212,432,194)
  for(const x of [328,370]) {dot(x,223,14,'white');dot(x+4,224,8,ink)}
  line('#fff2d0',6,329,261,347,272,371,258)
  if(finale) {
    const face=(x:number,y:number,r:number)=>{
      dot(x,y,r+6,ink)
      dot(x,y,r,'#ffc293')
    }
    line(ink,19,673,320,650,413)
    line(ink,19,696,322,725,416)
    line(red,26,676,218,619,258,579,193)
    line(red,26,686,220,739,263,775,296)
    line(red,92,684,224,684,288)
    line('#fff6dd',9,645,249,721,244)
    face(683,149,63)
    for(const x of [662,704])dot(x,149,6,ink)
    line(ink,5,663,169,683,179,702,167)
    // Afi's brushed-up brown wave in Aron's crayon.
    line('#8b6547',15,630,143,631,122,642,103,722,103,735,121,736,141)
    line('#593923',24,635,113,647,97,672,85,696,88,722,76,730,96,725,105,703,100,676,98,656,104)
    line('#b5895e',7,643,106,662,92,692,95,718,85)
    line('#cb8059',3,665,119,685,121,704,119)
    for(const x of [662,704])line('#674026',7,x-11,136,x,132,x+10,135)
    line('#b16a49',4,639,153,647,158,655,159)
    line('#b16a49',4,710,159,717,158,725,153)
    line(ink,16,831,350,811,415)
    line(ink,16,854,351,870,417)
    line(blue,19,838,289,779,295)
    line(blue,19,845,286,902,253,919,220)
    line(blue,67,840,288,844,329)
    line(gold,8,842,293,832,310,850,306,840,327)
    face(840,219,49)
    // Two little white strokes leave a gap in the grin.
    line('#f4c56f',20,800,208,805,188,824,176,850,173,871,182,880,207,873,192,852,196,845,193,824,198,807,195)
    line('#ffe8a4',14,807,195,818,183,840,178,862,184,873,192,851,193,841,191,822,196,814,194,842,186)
    for(const x of [821,839,855])line('#f4c56f',3,x-3,186,x+2,201)
    for(const x of [823,857]){
      dot(x,219,8,'#4f9bd3')
      dot(x,219,4,ink)
    }
    line(ink,8,824,234,830,241,840,245,850,241,856,234,842,236,824,234)
    for(const x of [829,844.72])line('#fffaf1',7,x,236,x+6.27,236)
    line(ink,8,917,246,911,103)
    for(let i=0;i<4;i++)for(let j=0;j<3;j++) {
      c.fillStyle=(i+j)%2?ink:'#fff'
      c.fillRect(912+17*i,106+17*j,17,17)
    }
    c.beginPath()
    c.moveTo(796,124)
    c.bezierCurveTo(734,85,781,62,796,87)
    c.bezierCurveTo(812,62,855,85,796,124)
    c.fillStyle=red
    c.fill()
  }
  const shade=c.createLinearGradient(478,0,546,0)
  shade.addColorStop(0,'#77250000')
  shade.addColorStop(.48,'#60230035')
  shade.addColorStop(.52,'#60230055')
  shade.addColorStop(1,'#77250000')
  c.fillStyle=shade
  c.fillRect(478,0,68,560)
}

function spread(finale:boolean) {
  const page=document.createElement('canvas')
  page.width=1024
  page.height=560
  paint(page.getContext('2d')!,finale)
  const map=new T.CanvasTexture(page)
  map.colorSpace=T.SRGBColorSpace
  return map
}

export function logbook(finale:boolean) {
  const root=new T.Group(), wood=new Parts(),cover=new Parts()
  root.name='Heim · driving log'
  for(const x of [-.46,.46])for(const z of [-.23,.23])wood.box(0x724934,[.057,1,.058],[x,.14,z])
  for(const i of [-1,0,1])wood.box(i===0?0xa56538:0xbc7845,[1.19,.063,.22],[0,.65,i*.226],.008)
  wood.finish(root,'Bench')
  const book=new T.Group()
  book.position.set(0,.792,0)
  book.rotation.x=-1.19
  root.add(book)
  cover.box(0xd62a28,[.91,.516,.051],[0,0,-.045],.016)
  cover.box(0xffefc3,[.874,.481,.023],[0,0,-.018],.008)
  cover.box(0xf2aa13,[.04,.1,.008],[.31,-.254,-.013],.002)
  cover.finish(book,'Binding')
  const paper=new T.PlaneGeometry(.87,.478,32)
  const p=paper.getAttribute('position')
  for(let i=0;i<p.count;i++)p.setZ(i,.022*Math.sin(Math.abs(p.getX(i))*Math.PI/.435))
  paper.computeVertexNormals()
  // The finale keeps Kolla's spread open until the cinema turns to the
  // last page. Both spreads are built here, so the warm-up uploads them.
  const pages=(finale?[false,true]:[false]).map(last=>{
    const page=new T.Mesh(paper,new T.MeshBasicMaterial({map:spread(last)}))
    page.name=last?'Last page':'First page'
    book.add(page)
    return page
  })
  function turn(last:boolean) {
    for(const [i,page] of pages.entries())page.visible=i===(last?pages.length-1:0)
  }
  turn(false)
  return {root,turn}
}
