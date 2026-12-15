import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js'
import { groundTrail } from '../src/ground-trail'
import { ringUpload } from '../src/ring-upload'

// Run Three's actual range merging and upload callbacks against a CPU copy.
function mirror(attribute:T.BufferAttribute|T.InterleavedBufferAttribute) {
  let bytes=0
  const copy=new Uint8Array(attribute.array.byteLength)
  const gl={
    createBuffer:()=>({}), bindBuffer(){},
    bufferData(_:number,array:T.TypedArray) {
      copy.set(new Uint8Array(array.buffer,array.byteOffset,array.byteLength))
      bytes+=array.byteLength
    },
    bufferSubData(_:number,offset:number,array:T.TypedArray,start=0,count=array.length) {
      const n=array.BYTES_PER_ELEMENT
      copy.set(new Uint8Array(array.buffer,array.byteOffset+start*n,count*n),offset)
      bytes+=count*n
    },
  }
  const renderer=new WebGLAttributes(gl as unknown as WebGLRenderingContext)
  return ()=>{
    bytes=0
    renderer.update(attribute,0)
    const a=attribute.array
    assert.deepEqual(copy,new Uint8Array(a.buffer,a.byteOffset,a.byteLength))
    return bytes
  }
}

test('particle writes accumulate across missed draws, wrap, then reuse their spans',()=>{
  const buffer=new T.InstancedInterleavedBuffer(new Float32Array(16*16),16)
  const upload=ringUpload(buffer,16)
  const draw=mirror(new T.InterleavedBufferAttribute(buffer,4,0))
  let cursor=0,value=0
  function write(n:number) {
    for(let i=0;i<n;i++) {
      buffer.array.fill(++value,cursor*16,(cursor+1)*16)
      cursor=(cursor+1)%16
    }
    upload(cursor,n)
  }
  write(9)
  const span=buffer.updateRanges[0]
  assert.equal(draw(),16*64) // First allocation always copies the entire array.
  assert.equal(buffer.updateRanges.length,0)
  for(let i=0;i<6;i++)write(1)
  assert.equal(buffer.updateRanges[0],span)
  assert.equal(draw(),6*64)
  write(2)
  write(3)
  assert.equal(buffer.updateRanges.length,2)
  assert.equal(draw(),5*64)
  write(33)
  assert.equal(draw(),16*64)
  write(1)
  cursor=0 // Reset before the next draw.
  write(2)
  draw()
  assert.equal(draw(),0)
})

test('trail uploads cover both copies of the preceding index row across a wrap',()=>{
  const ring=groundTrail(new T.Group(),'test',new T.ShaderMaterial(),5,2)
  const draw=[ring.pos,ring.stamp,ring.mesh.geometry.index!].map(mirror)
  let step=0
  function commit(n:number) {
    for(let i=0;i<n;i++) {
      step++
      for(let v=ring.start;v<ring.start+4;v++) {
        ring.pos.setXYZ(v,step,v,1)
        ring.stamp.setXYZW(v,step,v,step%3,0)
      }
      ring.commit()
    }
  }
  commit(3)
  ring.upload()
  draw.forEach(render=>render())
  commit(1)
  ring.upload()
  commit(3)
  ring.upload()
  assert.deepEqual(draw.map(render=>render()),[4*48,4*64,4*48])
  commit(1)
  ring.upload()
  assert.deepEqual(draw.map(render=>render()),[48,64,48])
  ring.clear()
  commit(8)
  ring.upload()
  draw.forEach(render=>render())
})
