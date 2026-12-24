import * as T from 'three'
import type { FieldContext } from './field'
import type { RoamDrive } from './roam-drive'

// A shallow, terrain-following pool keeps the field ahead legible in the
// dark. It also conforms to the graded road and bridge. One draw, no lights.
export function dippedBeams(ctx:FieldContext){
  if(ctx.light==='day')return ()=>{}
  const n=17, m=12
  const g=new T.BufferGeometry()
  const vertices=new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3)
  const colors:number[]=[],indices:number[]=[],points:number[]=[]
  for(let row=0;row<=n;row++){
    const u=row/n
    const front=1.8+36*u
    const spread=.45+u*4.32
    for(let col=0;col<=m;col++){
      const side=(col/m*2-1)*(1.7+u*8.8)
      points.push(front,side)
      const left=Math.exp(-.5*((side+.7)/spread)**2)
      const right=Math.exp(-.5*((side-.7)/spread)**2)
      const falloff=Math.sin(Math.PI*u**.62)**.8*(1-u)**1.8
      const alpha=Math.min(1,(left+right)*.73)*falloff*(1-(col/m*2-1)**4)
      colors.push(1,.93,.76,alpha)
      if(col && row) {
        const a=row*(m+1)+col
        indices.push(a-1,a-m-2,a,a-m-2,a-m-1,a)
      }
    }
  }
  g.setAttribute('position',vertices)
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  g.setIndex(indices)
  const pool=new T.Mesh(g,new T.MeshBasicMaterial({
    side:T.DoubleSide,vertexColors:true,transparent:true,blending:T.AdditiveBlending,
    toneMapped:false,depthWrite:false,opacity:ctx.light==='aurora'?.54:ctx.light==='rain'?.27:.14
  }))
  pool.material.forceSinglePass=true
  // The grid is coarser than the snow: where a bank rises between two of its points the
  // light would sink into it and leave a ragged dark hole. It keeps its place in the
  // picture and is only tested a little nearer to the lens.
  pool.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  gl_Position=projectionMatrix*vec4(mvPosition.xyz*.95,1.);')
  }
  pool.name='Free Roam · dipped beams'
  pool.frustumCulled=false
  ctx.root.add(pool)
  let x=Infinity,z=Infinity,a=Infinity
  return (run:Pick<RoamDrive,'x'|'z'|'yaw'>)=>{
    if(Math.abs(run.x-x)+Math.abs(run.z-z)<.06 && Math.abs(a-run.yaw)<.003)return
    x=run.x
    z=run.z
    a=run.yaw
    const c=Math.cos(a),s=Math.sin(a)
    for(let i=0;i<vertices.count;i++) {
      const d=points[i*2],side=points[i*2+1]
      const px=x+d*s+side*c,pz=z-d*c+side*s
      vertices.setXYZ(i,px,ctx.ground(px,pz)+.063,pz)
    }
    vertices.needsUpdate=true
  }
}
