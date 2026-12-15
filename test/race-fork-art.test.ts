import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshLambertMaterial, MultiplyBlending, ShaderMaterial, Vector3 } from 'three'
import { makeForkArt } from '../src/race-fork-art'
import { forkApproach, forkMedian } from '../src/race-forks'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

test('both fork signs and reflectors clear the driving lines through all graded curves',()=>{
  for(const track of racingTracks){
    const {forks}=raceStunts(track)
    const root=makeForkArt(track)
    assert.equal(root.children.length,forks.length*2,track.id)
    const textures=new Set()
    for(const [j,fork] of forks.entries()){
      const solid=root.children[2*j],surface=root.children[2*j+1]
      assert(solid instanceof Mesh && solid.material instanceof MeshLambertMaterial)
      assert(surface instanceof Mesh && surface.material instanceof ShaderMaterial)
      assert(solid.geometry.index.count/3<9500)
      assert.equal(surface.material.depthWrite,false)
      assert.equal(surface.material.blending,MultiplyBlending)
      assert.equal(surface.material.premultipliedAlpha,true)
      assert(surface.renderOrder < -1,'wheel paths must be under the boost pads')
      assert.equal(surface.material.uniforms.gravel.value,+(track.id!=='airport'))
      textures.add(surface.material.uniforms.aggregate.value)
      const {position:pos,silk}=solid.geometry.attributes
      assert(pos.array.every(Number.isFinite))
      assert(silk.array.every(Number.isFinite))
      const gate=track.at(fork.start+3)
      const point=new Vector3()
      let speed=false,prize=false,earlySpeed=false,earlyPrize=false
      const pitch=track.length/Math.ceil(track.length/4)
      const approach=Array.from({length:Math.ceil(30/pitch)},(_,i)=>{
        const post=Math.ceil((fork.start-30)/pitch)+i,d=(post+.5)*pitch
        return {...track.at(d),d,post}
      })
      const posts=new Set<number>(), glints=new Set<string>()
      const stunts=raceStunts(track)
      const prior=[...stunts.jumps,...stunts.fords,...stunts.loops]
        .map(s=>s.end<=fork.start?s.end:s.end-track.length)
      const last=Math.max(...prior)
      const lights=[32,24,16,8].map(offset=>track.at(fork.start-offset))
      const from=fork.start+forkApproach,to=fork.end-forkApproach
      const samples=Array.from({length:Math.ceil(to-from)+1},(_,i)=>track.at(from+i))
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).sub(gate.position)
        if(Math.abs(point.dot(gate.forward))<4) {
          const x=point.dot(gate.right)
          if(Math.abs(x)<track.width/2+1.2)assert(point.y>6,track.id)
          if(point.y>7 && Math.abs(x)<7 && Math.abs(x)>2){
            if(silk.getX(i)>.46 && silk.getZ(i)<.16) {
              assert(x*fork.fastSide<0,track.id)
              prize=true
            }
            if(silk.getX(i)<.22 && silk.getZ(i)>.5) {
              assert(x*fork.fastSide>0,track.id)
              speed=true
            }
          }
          continue
        }
        if(point.dot(gate.forward)<-4){
          // All parts of both repeaters must be off the shoulder, even
          // at the inside of a bend. Compare with the closest post site.
          point.fromBufferAttribute(pos,i)
          const lamp=lights.findIndex(site=>point.distanceToSquared(site.position)<5.5**2)
          if(lamp>=0){
            const site=lights[lamp]
            point.sub(site.position)
            const x=point.dot(site.right)
            assert(Math.abs(Math.abs(x)-4.8)<.48 && Math.abs(point.dot(site.forward))<.15,track.id)
            assert(Math.abs(point.y)<.105,track.id)
            assert(x*fork.fastSide>0?silk.getZ(i)>.85:silk.getX(i)>.85,track.id)
            glints.add(lamp+'/'+Math.sign(x))
            continue
          }
          let nearest=approach[0]
          for(const site of approach)if(point.distanceToSquared(site.position)<
            point.distanceToSquared(nearest.position))nearest=site
          point.sub(nearest.position)
          const x=point.dot(nearest.right)
          assert(Math.abs(x)>track.width/2+1.2 && point.y<3.4,track.id)
          assert(Math.abs(point.dot(nearest.forward))<.85,track.id)
          assert(nearest.d>=last+8 && nearest.d>=fork.start-30 && nearest.d<=fork.start-11,track.id)
          const period=track.id==='airport'?5:10
          assert(nearest.post%period!==0 && (nearest.post+1)%period!==0,track.id)
          posts.add(nearest.post)
          if(silk.getX(i)>.46 && silk.getZ(i)<.16){
            assert(x*fork.fastSide<0,track.id)
            earlyPrize=true
          }
          if(silk.getX(i)<.22 && silk.getZ(i)>.5){
            assert(x*fork.fastSide>0,track.id)
            earlySpeed=true
          }
          continue
        }
        // Nearest road section in plan. Invert one metre of arc with
        // its own tangent to test the taper without averaging a bend.
        point.fromBufferAttribute(pos,i)
        let best=Infinity,at=0
        for(let k=0;k<samples.length;k++){
          const {position:v}=samples[k]
          const distance=(v.x-point.x)**2+(v.z-point.z)**2
          if(distance<best){best=distance;at=k}
        }
        const {position:v,forward:f,right:r}=samples[at]
        point.sub(v)
        const d=from+at+(point.x*f.x+point.z*f.z)/(1-f.y*f.y)
        assert(Math.abs(point.dot(r))<=forkMedian(fork,d)+.012,track.id)
        assert(point.y<1.35,track.id)
      }
      assert(speed && prize,track.id)
      assert(earlySpeed && earlyPrize,track.id+' needs both early signals')
      assert.equal(posts.size,1,track.id)
      assert.equal(glints.size,8,track.id)
      const {position:road,lane}=surface.geometry.attributes
      const lead=surface.material.uniforms.lead.value
      assert(lead>=30 && lane.getY(0)<=-lead)
      assert(last<=fork.start-lead,track.id)
      let fullWidth=false
      for(let i=0;i<road.count;i++){
        const d=fork.start+lane.getY(i)
        const {position:v,right:r}=track.at(d)
        point.fromBufferAttribute(road,i).sub(v)
        assert(Math.abs(point.y-.013)<.0002,track.id)
        assert(Math.abs(point.dot(r)*fork.fastSide-lane.getX(i))<.0002,track.id)
        assert(Math.abs(lane.getZ(i)-forkMedian(fork,d))<.0002,track.id)
        if(lane.getZ(i)>.84)fullWidth=true
      }
      assert(fullWidth)
    }
    assert.equal(textures.size,1,'share the disposable aggregate print across the race')
  }
})

test('timed laps replace the cog with an open line and tourist roads stay undivided',()=>{
  for(const track of [...tracks,road624])assert.equal(makeForkArt(track).children.length,0)
  const track={...racingTracks[0],laps:1}
  const race=makeForkArt(track),turn=makeForkArt(track,false)
  assert(turn.children.length>0)
  assert.equal(turn.children.length,race.children.length)
  for(let i=0;i<race.children.length;i+=2) {
    const a=race.children[i] as Mesh,b=turn.children[i] as Mesh
    assert(b.geometry.index!.count<a.geometry.index!.count,'the toothed sign is only used for random prizes')
    const c=race.children[i+1] as Mesh,d=turn.children[i+1] as Mesh
    assert(c.material instanceof ShaderMaterial && d.material instanceof ShaderMaterial)
    const warm=c.material.uniforms.prize.value,free=d.material.uniforms.prize.value
    assert(warm.x>warm.z && free.z>free.x,'no amber prize lane on timed laps')
    assert.deepEqual(c.geometry.attributes.position.array,d.geometry.attributes.position.array)
  }
})
