import * as T from 'three'
import type { Parts } from './story-machinery-parts'
import { noteColors, type SongDisplay } from './story-song'

const notes=8, links=notes-1+4, starSize=11
const vertices=4*links+notes*starSize
const normal=new T.Vector3(0,.585,.811)
const palette=noteColors.map(hex=>new T.Color(hex))

// Append one short string and eight five-point lights to the same indexed
// frame as the rear rail. Its last indices can be hidden as a single range.
export function songFrame(parent:T.Group,parts:Parts):SongDisplay {
  const tail=new T.BufferGeometry()
  const indices:number[]=[]
  for(let i=0;i<links;i++) {
    const j=i*4
    indices.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  for(let i=0;i<notes;i++) {
    const j=links*4+i*starSize
    for(let k=0;k<10;k++)indices.push(j,j+1+(k+1)%10,j+1+k)
  }
  tail.setIndex(indices)
  tail.setAttribute('uv',new T.BufferAttribute(new Float32Array(vertices*2),2))
  const p=new T.BufferAttribute(new Float32Array(vertices*3),3)
  const n=new T.BufferAttribute(new Float32Array(vertices*3),3)
  for(let i=0;i<vertices;i++) {
    p.setXYZ(i,0,.75,2)
    n.setXYZ(i,normal.x,normal.y,normal.z)
  }
  tail.setAttribute('position',p)
  tail.setAttribute('normal',n)
  parts.add(0xffcf74,tail)
  const {geometry:g,material}=parts.finish(parent,'Equipment frame')
  const pos=g.getAttribute('position') as T.BufferAttribute
  const tint=g.getAttribute('color') as T.BufferAttribute
  // Keep the deck and cord on their ordinary lighting. The glass carries
  // its own fret colour through shadow with just a little reflected light.
  const glow=new T.Uint8BufferAttribute(pos.count,1,true)
  g.setAttribute('glow',glow)
  material.customProgramCacheKey=()=>'wood-song-lights'
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float glow; varying float vSongGlow;\n'+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\nvSongGlow=glow;')
    shader.fragmentShader='varying float vSongGlow;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>',/* glsl */`
        #include <emissivemap_fragment>
        if(vSongGlow>0.) {
          totalEmissiveRadiance+=vColor.rgb*vSongGlow;
          diffuseColor.rgb*=.18;
        }
      `)
  }
  const first=pos.count-vertices
  const stars=first+links*4
  const count=g.index!.count
  g.setDrawRange(0,count-indices.length)
  const centres=Array.from({length:notes},()=>new T.Vector3())
  const width=new T.Vector3()
  function link(i:number,a:T.Vector3,b:T.Vector3) {
    width.subVectors(b,a).cross(normal).setLength(.014)
    const j=first+i*4
    // The cord sits just behind the coloured glass.
    pos.setXYZ(j,a.x+width.x,a.y+width.y,a.z+width.z-.034)
    pos.setXYZ(j+1,b.x+width.x,b.y+width.y,b.z+width.z-.034)
    pos.setXYZ(j+2,a.x-width.x,a.y-width.y,a.z-width.z-.034)
    pos.setXYZ(j+3,b.x-width.x,b.y-width.y,b.z-width.z-.034)
  }

  function hang(keys:readonly number[]) {
    for(let i=0;i<notes;i++) {
      const u=(i-3.5)/3.5,k=keys[i]
      centres[i].set(.35*(i-3.5),.605+.30*k+.04*u*u,3.475+.09*(1-u*u)+.145*(3-k))
      if(i)link(i-1,centres[i-1],centres[i])
    }
    for(const side of [-1,1]) {
      const rail=new T.Vector3(side*.92,1.06,3.12)
      const end=new T.Vector3(side*1.225,1.06,3.39)
      const i=side<0?7:9
      link(i,rail,end)
      link(i+1,end,centres[side<0?0:7])
    }
  }

  function star(i:number,key:number,active:number) {
    const j=stars+i*starSize
    const {x,y,z}=centres[i],c=palette[key]
    const radius=i===active?.20:.071
    const light=i===active?1:i<active?.65:.2
    pos.setXYZ(j,x,y,z)
    tint.setXYZ(j,c.r,c.g,c.b)
    glow.setX(j,light)
    for(let k=0;k<10;k++) {
      const angle=k*Math.PI/5,r=k%2?radius*.49:radius
      const h=Math.cos(angle)*r,edge=k%2?.52:.9
      pos.setXYZ(j+1+k,x+Math.sin(angle)*r,y+.811*h,z-.585*h)
      tint.setXYZ(j+1+k,c.r*edge,c.g*edge,c.b*edge)
      glow.setX(j+1+k,light)
    }
  }

  let song:readonly number[]|undefined,last=-1
  return (keys,active)=>{
    if(!keys) {
      song=undefined
      g.setDrawRange(0,count-indices.length)
      return
    }
    if(keys===song && active===last)return
    const fresh=keys!==song
    if(fresh) {
      hang(keys)
      g.setDrawRange(0,count)
    }
    // A normal beat changes just the old light and the new one. A
    // recovery can settle every remaining note in a single update.
    const from=fresh?0:Math.max(0,Math.min(last,active))
    const through=fresh?notes-1:Math.min(notes-1,Math.max(last,active))
    for(let i=from;i<=through;i++)star(i,keys[i],active)
    const start=stars+from*starSize
    const end=stars+(through+1)*starSize
    const changed=fresh?first:start
    pos.addUpdateRange(3*changed,3*(end-changed))
    glow.addUpdateRange(start,end-start)
    pos.needsUpdate=glow.needsUpdate=true
    if(fresh) {
      tint.addUpdateRange(3*start,3*(end-start))
      tint.needsUpdate=true
      // Leave room for any of the small lights to grow on its beat.
      g.computeBoundingSphere()
      g.boundingSphere!.radius+=.13
      g.computeBoundingBox()
      g.boundingBox!.expandByScalar(.13)
    }
    song=keys
    last=active
  }
}
