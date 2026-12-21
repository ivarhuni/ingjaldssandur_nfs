import { fastNormals } from './fast-normals'
import * as T from 'three'
import { Parts, dark, ivory, pivot, red, rubber, steel } from './story-machinery-parts'

export const trackLength=30
type Ground=(x:number,z:number)=>number
// Packed snow with a chevron tread and little, broken shoulders of powder.
// One ribbon per tyre, indexed together in distance order so the Corolla
// can reveal both ruts as the rear wheels pass. No lead-in or fade-out.
export function tracks(ground:Ground,at:(s:number)=>{x:number,z:number,yaw:number},length=trackLength) {
  const n=Math.ceil(length*12),mesh=new T.BufferGeometry()
  const xyz:number[]=[],rgb:number[]=[],indices:number[]=[]
  const rim=[-.2,-.13,-.105,-.086,0,.086,.105,.13,.2]
  const tint=new T.Color()
  for(let i=0;i<=n;i++){
    for(const side of [-1,1]){
      const seed=i*83+side*7
      for(let j=0;j<rim.length;j++){
        const d=rim[j],edge=Math.abs(d)>.1
        const snow=.5+.3*Math.sin(seed+j*3.14)+.2*Math.cos(i*.67+j)
        const tooth=i%3===0&&!edge
        const along=i*length/n+(i&&i<n?.06*(1-Math.min(1,Math.abs(d)/.086)):0)
        const {x,z,yaw}=at(along)
        const offset=side*.74+d*(edge?.94+.53*snow:1)
        const a=x+offset*Math.cos(yaw),b=z+offset*Math.sin(yaw)
        const raised=Math.abs(d)===.13
        const h=raised?.025+.046*snow:Math.abs(d)===.2?-.004:tooth?.009:.016
        xyz.push(a,ground(a,b)+h,b)
        tint.setHex(raised?0xf4fbff:edge?0xc4dce9:tooth?0x526982:0x8da6b6).multiplyScalar(.86+snow*.24)
        rgb.push(tint.r,tint.g,tint.b)
        if(i&&j){
          const k=xyz.length/3-1,a=k-2*rim.length
          indices.push(a-1,a,k,k,k-1,a-1)
        }
      }
    }
  }
  mesh.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  mesh.setIndex(indices)
  fastNormals(mesh)
  const root=new T.Group(),ruts=new T.Mesh(mesh,new T.MeshLambertMaterial({vertexColors:true}))
  ruts.name='Hraun · för'
  root.add(ruts)
  return {root,draw(fraction:number){mesh.setDrawRange(0,Math.floor(T.MathUtils.clamp(fraction,0,1)*n)*12*(rim.length-1))}}
}

// Langafi's little open racer. Its right front hub stays bare on the
// trestles. On the test run the same pin carries one bent wooden ski.
export function threeWheels(ski=false) {
  const root=new T.Group(),p=new Parts(),metal=0x67b9ba,gold=0xffb93f
  root.name='Kollubíllinn'
  p.box(dark,[2,.11,.84],[0,.32,0],.042)
  p.box(metal,[.68,.36,.86],[.62,.53,0],.115)
  p.box(ivory,[.59,.05,.19],[.62,.697,0],.028)
  p.box(red,[.39,.42,.89],[-.82,.54,0],.093)
  for(const side of [-1,1]){
    p.box(metal,[1.76,.29,.088],[-.08,.475,side*.426],.04)
    p.box(ivory,[1.71,.048,.092],[-.08,.54,side*.426])
    p.bar(ivory,.105,[.98,.59,side*.29],[1.04,.59,side*.29],16)
    p.bar(gold,.072,[1.04,.59,side*.29],[1.065,.59,side*.29],16)
    p.bar(steel,.033,[-.6,.54,side*.36],[-.72,1.18,side*.36])
    p.bar(red,.04,[-1.03,.7,side*.31],[-1.09,.97,side*.31])
  }
  p.bar(steel,.034,[-.72,1.18,-.36],[-.72,1.18,.36])
  p.box(red,[.26,.064,1.14],[-1.08,.97,0],.023)
  p.box(dark,[.07,.16,.64],[.96,.39,0],.013)
  for(let i=-3;i<=3;i++)p.box(steel,[.08,.12,.025],[.96,.4,i*.08])
  for(const x of [-.69,.67]){
    p.bar(steel,.049,[x,.27,-.64],[x,.27,.64])
    for(const s of [-1,1]){
      if(x>0&&s>0){
        p.bar(gold,.065,[x,.27,.53],[x,.27,.67],14)
        p.bar(dark,.021,[x,.17,.61],[x,.36,.61])
        continue
      }
      const wheel=new Parts()
      wheel.add(rubber,new T.TorusGeometry(.181,.084,10,24))
      wheel.bar(ivory,.148,[0,0,-.075],[0,0,.075],20)
      wheel.bar(red,.094,[0,0,-.081],[0,0,.081],16)
      for(let j=0;j<6;j++)wheel.oval(steel,[.017,.017,.027],[Math.cos(j*Math.PI/3)*.067,Math.sin(j*Math.PI/3)*.067,s*.079])
      wheel.finish(root,'Hjól').position.set(x,.27,s*.529)
    }
  }
  if(ski){
    p.bar(steel,.032,[.67,.27,.55],[.67,.1,.55])
    p.box(gold,[.78,.086,.171],[.7,.064,.55],.04)
    p.pipe(gold,.06,[[1,.066,.55],[1.14,.09,.55],[1.25,.21,.55]])
  } else {
    const trestles=pivot(root,'Trébukkar')
    for(const x of [-.65,.64]){
      const frame=new Parts()
      for(const s of [-1,1])frame.bar(0xc28340,.07,[x,-.55,s*.48],[x,.25,s*.25])
      frame.box(0xdeaa66,[.2,.09,.85],[x,.22,0])
      frame.finish(trestles,'Bukki')
    }
  }
  p.finish(root,'Kollubíllinn · grind')
  return root
}
