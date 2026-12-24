import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3, type BufferGeometry, type Object3D, type TypedArray } from 'three'
import { makeForkArt } from '../src/race-fork-art'
import { forkApproach, forkMedian } from '../src/race-forks'
import { raceStunts, type ForkSection } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import type { Track } from '../src/types'
import { buildIsland } from '../src/yard-fork'
import { ledLayer } from '../src/yard-kit'

const meshes=(root:Object3D)=>{
  const list:Mesh<BufferGeometry>[]=[]
  root.traverse(o=>{if(o instanceof Mesh)list.push(o)})
  return list
}
// The boards of lights in a mesh: where each corner is, its colour and its picture.
function boards({attributes:{position,skin,tint}}:BufferGeometry) {
  const list:{at:Vector3,warm:boolean,cool:boolean,kind:number}[]=[]
  for(let i=0;i<position.count;i++)if(skin.getX(i)===ledLayer){
    const [r,,b]=[tint.getX(i),tint.getY(i),tint.getZ(i)]
    list.push({at:new Vector3(position.getX(i),position.getY(i),position.getZ(i)),warm:r>b+.3,cool:b>r+.3,kind:skin.getW(i)})
  }
  return list
}
const finite=(g:BufferGeometry)=>Object.values(g.attributes).every(a=>(a.array as TypedArray).every(Number.isFinite))

function insideTheWall(track:Track,fork:ForkSection,geometry:BufferGeometry) {
  // Nearest road section in plan. Invert one metre of arc with its own
  // tangent to test the taper without averaging a bend.
  const from=fork.start+forkApproach,to=fork.end-forkApproach,point=new Vector3(),{position:pos}=geometry.attributes
  const samples=Array.from({length:Math.ceil(to-from)+1},(_,i)=>track.at(from+i))
  let k=0
  for(let i=0;i<pos.count;i++){
    point.set(pos.getX(i),pos.getY(i),pos.getZ(i))
    const away=(j:number)=>samples[j]?(samples[j].position.x-point.x)**2+(samples[j].position.z-point.z)**2:Infinity
    while(away(k+1)<away(k))k++
    while(away(k-1)<away(k))k--
    const {position:v,forward:f,right:r}=samples[k]
    point.sub(v)
    const d=from+k+(point.x*f.x+point.z*f.z)/(1-f.y*f.y)
    assert(Math.abs(point.dot(r))<=forkMedian(fork,d)+.02,track.id+' '+(d-from).toFixed(1)+' '+point.dot(r))
    assert(point.y<1.35,track.id)
  }
}

test('the gantry, the boards on the verge and the wall all clear the driving lines through every graded curve',()=>{
  for(const track of racingTracks){
    const {forks,...others}=raceStunts(track),solids=meshes(makeForkArt(track))
    assert.equal(solids.length,forks.length*2,track.id)
    const pitch=track.length/Math.ceil(track.length/4),period=track.id==='airport'?5:10
    for(const [j,fork] of forks.entries()){
      const [{geometry:gantry},{geometry:wall}]=solids.slice(2*j,2*j+2)
      assert(finite(gantry) && finite(wall))
      const {position:pos}=gantry.attributes,gate=track.at(fork.start+3),point=new Vector3()
      const last=Math.max(...[...others.jumps,...others.fords,...others.loops].map(s=>s.end<=fork.start?s.end:s.end-track.length))
      const sites=Array.from({length:Math.ceil(30/pitch)},(_,i)=>{
        const post=Math.ceil((fork.start-30)/pitch)+i,d=(post+.5)*pitch
        return {...track.at(d),d,post}
      })
      const studs=[32,24,16,8].map(offset=>track.at(fork.start-offset)),glints=new Set<string>(),posts=new Set<number>()
      for(let i=0;i<pos.count;i++){
        const p=new Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)),along=point.copy(p).sub(gate.position).dot(gate.forward)
        if(Math.abs(along)<5){
          if(Math.abs(point.dot(gate.right))<track.width/2+1.2)assert(point.y>6,track.id+' '+point.y)
          continue
        }
        assert(along<-5)
        const stud=studs.findIndex(s=>point.copy(p).sub(s.position).lengthSq()<5.5**2)
        if(stud>=0){
          const x=point.dot(studs[stud].right)
          assert(Math.abs(Math.abs(x)-4.8)<.48 && Math.abs(point.dot(studs[stud].forward))<.15 && Math.abs(point.y)<.105,track.id)
          glints.add(stud+'/'+Math.sign(x))
          continue
        }
        const site=sites.reduce((a,b)=>p.distanceToSquared(b.position)<p.distanceToSquared(a.position)?b:a),x=point.copy(p).sub(site.position).dot(site.right)
        assert(Math.abs(x)>track.width/2+1.2 && point.y<3.4,track.id)
        assert(Math.abs(point.dot(site.forward))<.85,track.id)
        assert(site.d>=last+8 && site.d>=fork.start-30 && site.d<=fork.start-11,track.id)
        assert(site.post%period!==0 && (site.post+1)%period!==0,track.id)
        posts.add(site.post)
      }
      assert.equal(glints.size,8,track.id)
      assert.equal(posts.size,1,track.id)
      // Arrows of light over the fast way and on its verge, a star over the prizes.
      const lit=boards(gantry)
      assert.equal(lit.length,16)
      for(const {at,warm,cool,kind} of lit){
        const fast=at.sub(gate.position).dot(gate.right)*fork.fastSide>0
        assert.deepEqual([warm,cool,kind],fast?[false,true,1]:[true,false,4],track.id)
      }
      insideTheWall(track,fork,wall)
    }
  }
  const [track]=racingTracks,[fork]=raceStunts(track).forks,close=buildIsland(track,fork,true,61)
  insideTheWall(track,fork,close.geometry())
  assert(close.triangles.near<60000 && close.triangles.far<4000,JSON.stringify(close.triangles))
})

test('timed laps show an arrow straight on instead of the star, and tourist roads stay undivided',()=>{
  for(const track of [...tracks,road624])assert.equal(makeForkArt(track).children.length,0)
  const turn=meshes(makeForkArt({...racingTracks[0],laps:1},false))
  assert(turn.length>0)
  for(const {geometry} of turn)for(const {warm,kind} of boards(geometry)){
    assert(!warm,'no amber prize lane on timed laps')
    assert([1,5,6].includes(kind))
  }
})
