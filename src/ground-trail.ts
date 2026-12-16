import * as T from 'three'
import { ringUpload } from './ring-upload'

// One fixed ring for several parallel contact patches. A row contains two
// edges per contact. A zero in stamp.z breaks just that strip, so a wheel
// can leave the turf while its neighbour stays on it.
export function groundTrail(root:T.Group,name:string,material:T.ShaderMaterial,rows:number,lanes:number) {
  const width=lanes*2,stride=lanes*6
  const geometry=new T.BufferGeometry()
  const pos=new T.BufferAttribute(new Float32Array(rows*width*3),3).setUsage(T.DynamicDrawUsage)
  const stamp=new T.BufferAttribute(new Float32Array(rows*width*4),4).setUsage(T.DynamicDrawUsage)
  // Duplicate the index sequence so a wrapped history stays one draw.
  const triangles=new Uint16Array(rows*stride*2)
  const index=new T.BufferAttribute(triangles,1).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('stamp',stamp)
  geometry.setIndex(index)
  geometry.setDrawRange(0,stride)
  const mesh=new T.Mesh(geometry,material)
  mesh.name=name
  mesh.visible=mesh.frustumCulled=false
  mesh.renderOrder=-3
  root.add(mesh)

  const uploadPos=ringUpload(pos,rows), uploadStamp=ringUpload(stamp,rows)
  const uploadIndex=ringUpload(index,rows,2)
  let row=0,count=0,dirty=0
  return {
    mesh,pos,stamp,
    get start(){return row*width},
    clear() {
      mesh.visible=false
      row=count=dirty=0
    },
    // A landing can start a new row without connecting to the takeoff row.
    commit(connect=true) {
      const prev=(row+rows-1)%rows
      let printed=false
      for(let lane=0;lane<lanes && count;lane++) {
        const u=prev*width+lane*2, v=row*width+lane*2, k=prev*stride+lane*6
        if(connect && stamp.getZ(u) && stamp.getZ(v)) {
          triangles[k]=u
          triangles[k+1]=triangles[k+4]=u+1
          triangles[k+2]=triangles[k+3]=v
          triangles[k+5]=v+1
          printed=true
        } else triangles.fill(0,k,k+6)
      }
      triangles.copyWithin((prev+rows)*stride,prev*stride,(prev+1)*stride)
      row=(row+1)%rows
      count=Math.min(rows,count+1)
      dirty++
      return printed
    },
    upload(refreshStamps=false) {
      geometry.setDrawRange(((row+rows-count)%rows)*stride,(count-1)*stride)
      uploadPos(row,dirty)
      uploadStamp(row,refreshStamps?rows:dirty)
      // Each commit connects the preceding row to the new one.
      uploadIndex((row+rows-1)%rows,dirty)
      dirty=0
    }
  }
}
