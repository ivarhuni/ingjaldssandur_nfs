import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { activateGraphics, type Tier } from '../src/graphics'
import { onAirfieldRoad } from '../src/airfield-fields'
import { saebolVergeMask } from '../src/saebol-lanes'
import { road624 } from '../src/road-624'
import { roadside } from '../src/roadside'
import { applySeason } from '../src/season'
import { terrainFor } from '../src/terrain-height'
import { verge } from '../src/terrain-verge'
import { racingTracks, tracks } from '../src/tracks'
import { sedgeTexture } from '../src/verge-sedge'
import { wildMaterial } from '../src/wild-verge-plants'

test.afterEach(() => activateGraphics({quality:'low'}))

const brekka = tracks.find(t => t.id === 'brekka')!

test('the outer coastal stands reach beyond the grass verge and keep the runway and waterways clear', () => {
  activateGraphics({quality:'high'})
  const track = tracks.find(t=>t.id==='airport')!
  const land = terrainFor(track)
  const group = new T.Group().add(...verge(land,land.time,'sunset'))
  let outer = 0
  group.traverse(mesh=>{
    if (!(mesh instanceof T.InstancedMesh) || mesh.name!=='Sedge and meadow grasses') return
    const positions = mesh.instanceMatrix.array
    for (let i=0; i<mesh.count; i++) {
      const x=positions[16*i+12], z=positions[16*i+14]
      // The shorter verge fans never extend past 41 m from the road edge.
      if (land.nearbyRoad(x,z) < track.width/2+43) continue
      if (land.distance(x,z) < track.width/2+43) continue
      assert.ok(land.stripOffset(x,z)>8.99 && land.nearbyRiver(x,z)>10.99)
      assert.ok(!land.wet(x,z) && !land.inYard(x,z))
      outer++
    }
  })
  assert.ok(outer>50)
})

test('the meadow reaches past the Brekka verge in the existing sectors without disturbing the stones', () => {
  const land=terrainFor(brekka)
  function inspect(quality: Tier) {
    activateGraphics({quality})
    const group = new T.Group().add(...verge(land,land.time,'day'))
    let count=0,sectors=0,outer=0
    const stoneMatrices:T.InstancedBufferAttribute['array'][]=[]
    group.traverse(mesh=>{
      if (!(mesh instanceof T.InstancedMesh)) return
      if (mesh.name==='Shingle and talus') stoneMatrices.push(mesh.instanceMatrix.array)
      if (mesh.name!=='Sedge and meadow grasses') return
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      const positions = mesh.instanceMatrix.array
      for (let i=0; i<mesh.count; i++) {
        const x=positions[16*i+12], y=positions[16*i+13], z=positions[16*i+14]
        const fromRoad=land.nearbyRoad(x,z) - brekka.width/2
        assert.ok(fromRoad >= 3)
        if (fromRoad < 30) continue
        outer++
        assert.ok(!land.inYard(x,z) && !land.wet(x,z))
        assert.ok(Math.abs(y + .06 - land.height(x,z)) < .001)
      }
      count+=mesh.count
      sectors++
    })
    return {stoneMatrices,count,sectors,outer}
  }
  const medium=inspect('medium'),high=inspect('high')
  assert.ok(medium.stoneMatrices.length>0 && high.count>medium.count*1.4)
  assert.equal(medium.outer,0)
  assert.ok(high.outer>100 && high.count < medium.count*2.3)
  assert.equal(high.sectors,medium.sectors)
  assert.deepEqual(high.stoneMatrices,medium.stoneMatrices)
})

test('a retry rebuilds the same High meadow, including the angle and tint of each seed head', () => {
  activateGraphics({quality:'high'})
  const land=terrainFor(brekka)
  function meadow() {
    const result:T.InstancedBufferAttribute['array'][]=[]
    const root = new T.Group().add(...verge(land,land.time,'day'))
    root.traverse(mesh=>{
      if (!(mesh instanceof T.InstancedMesh) || mesh.name!=='Sedge and meadow grasses' || !mesh.count) return
      assert.ok(mesh.instanceColor)
      result.push(mesh.instanceMatrix.array.subarray(0,16*mesh.count),mesh.instanceColor.array.subarray(0,3*mesh.count))
    })
    return result
  }
  const first=meadow()
  assert.ok(first.length>0)
  assert.deepEqual(meadow(),first)
})

test('the widest High tufts follow the soil and clear driveways and farmyards across the entire fan', () => {
  activateGraphics({quality:'high'})
  for (const id of ['brekka','saebol-1','airport']) {
    const track = racingTracks.find(t=>t.id===id)!
    const land = terrainFor(track), lane = saebolVergeMask(track)
    const group = new T.Group().add(...verge(land,land.time,'day'))
    let stands=0
    group.traverse(mesh=>{
      if (!(mesh instanceof T.InstancedMesh) || mesh.name!=='Sedge and meadow grasses') return
      const a=mesh.instanceMatrix.array
      assert.ok(mesh.count<=mesh.instanceMatrix.count)
      for (let i=0; i<mesh.count*16; i+=16) {
        // These broad fans are wider than the other verges at full
        // detail. Check both sides of the crown at full flare.
        const width=Math.hypot(a[i],a[i+2])
        assert.ok(width<=3.301)
        if (width<3.04) continue
        const x=a[i+12], y=a[i+13], z=a[i+14]
        assert.ok(Math.abs(y+.06-land.height(x,z))<.001)
        assert.ok(land.roadEdge(x,z)>10 && !land.inYard(x,z,3.4))
        for (let k=-10; k<=10; ++k) {
          const u=x+a[i]*k/18, v=z+a[i+2]*k/18
          assert.ok(!land.inYard(u,v) && !land.wet(u,v))
          assert.ok(land.stripOffset(u,v)>7 && !lane?.(u,v) && !onAirfieldRoad(land.runway,u,v))
        }
        stands++
      }
    })
    assert.ok(stands>250 && stands<1200,`${id} ${stands}`)
  }
})

test('High winter bends the meadow and its shadow together and keeps gravel out of the straw tint', () => {
  activateGraphics({quality:'high'})
  const land = terrainFor(brekka)
  const group = new T.Group().add(...verge(land,land.time,'day'))
  const meadow = group.getObjectByName('Sedge and meadow grasses')
  const shoulder = group.getObjectByName('Roadside | seed heads and gravel')
  assert.ok(meadow instanceof T.InstancedMesh && shoulder instanceof T.Mesh)
  assert.ok(meadow.customDepthMaterial instanceof T.MeshDepthMaterial)
  function compiled(material: T.Material) {
    const lib = material instanceof T.MeshDepthMaterial ? T.ShaderLib.depth : T.ShaderLib.basic
    const shader = {...lib,uniforms:{}} as T.WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    return shader
  }
  const materials = [meadow.material,meadow.customDepthMaterial,shoulder.material]
  for (const material of materials) assert.equal(compiled(material).defines?.WINTER,undefined)
  applySeason(group,'day',true)
  for (const material of materials) {
    const shader = compiled(material)
    assert.equal(shader.defines?.WINTER,1)
    assert.equal(shader.defines?.SUNLIT_SEDGE,1)
    if (material !== shoulder.material) assert.match(shader.vertexShader,/float exposed =/)
  }
  assert.doesNotMatch(compiled(shoulder.material).fragmentShader,/float straw =/)
  assert.ok(shoulder.material.alphaToCoverage && meadow.material.alphaToCoverage)
  activateGraphics({quality:'high',graphics:{msaa:0}})
  const single = roadside(land,'day').getObjectByName('Roadside | seed heads and gravel')
  assert.ok(single instanceof T.Mesh && !single.material.alphaToCoverage && single.material.alphaTest>0)
})

test('the folded leaves and feathered ears share a filtered print with clean, padded edges', () => {
  const land = terrainFor(brekka)
  const map = wildMaterial(brekka,land.time,'day').map
  assert.ok(map instanceof T.DataTexture && map.generateMipmaps)
  const {data,width,height} = map.image
  const split = width*7/8
  let partial=0,heads=0
  for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    const k=4*(y*width+x),a=data[k+3]
    assert.ok(Math.max(data[k],data[k+1],data[k+2])<=a)
    if (Math.abs(x-split)<4) assert.equal(a,0)
    if (a>0 && a<255) partial++
    if (x>split && a>160) heads++
  }
  assert.ok(heads>700 && partial>2000)
})

test('High grass keeps a single atlas and adds more backlit seed heads without changing the lower tiers', () => {
  activateGraphics({quality:'low'})
  const low = sedgeTexture()
  activateGraphics({quality:'medium'})
  assert.equal(sedgeTexture().image.data, low.image.data)
  activateGraphics({quality:'high'})
  const high = sedgeTexture()
  assert.equal(high.image.data.byteLength,low.image.data.byteLength)
  assert.equal(sedgeTexture().image.data,high.image.data)
  function gold(map: T.DataTexture) {
    const { data } = map.image
    let heads = 0
    for (let i=data.length/2; i<data.length; i+=4) {
      assert.ok(Math.max(data[i],data[i+1],data[i+2]) <= data[i+3])
      if (data[i+1] > 100) heads++
    }
    return heads
  }
  assert.ok(gold(high) > gold(low)*2)
  const land = terrainFor(brekka)
  for (const sky of ['day','sunset','rain','aurora'] as const) {
    activateGraphics({quality:'high'})
    const group = new T.Group().add(...verge(land,land.time,sky))
    // Changing the panel before compile must not affect this scene's materials.
    activateGraphics({quality:'low'})
    for (const name of ['Roadside | seed heads and gravel','Sedge and meadow grasses']) {
      const mesh = group.getObjectByName(name)
      assert.ok(mesh instanceof T.Mesh && mesh.material instanceof T.MeshBasicMaterial)
      assert.equal(mesh.material.map!.image.data,high.image.data)
      const shader = {...T.ShaderLib.basic,uniforms:{}} as T.WebGLProgramParametersWithUniforms
      mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
      assert.equal(shader.defines?.SUNLIT_SEDGE,1)
      assert.equal(shader.uniforms.directSun.value,sky === 'day' || sky === 'sunset' ? 1 : 0)
      assert.match(shader.vertexShader,/vColor\.rgb = sunlitBlade/)
    }
  }
})

for (const track of [brekka, tracks.find(t=>t.id==='airport')!, road624]) {
  test(track.name+' High fills the verge in place and leaves the gravel untouched', () => {
    const land = terrainFor(track)
    function inspect(quality: Tier) {
      activateGraphics({quality})
      const group = roadside(land,'day')
      const stones:number[] = [], blades:number[] = []
      let low = 0, tall = 0
      for (const patch of group.children) {
        const mesh = patch.children[0]
        assert.ok(mesh instanceof T.Mesh && mesh.geometry instanceof T.InstancedBufferGeometry)
        const {anchor,basis,scatter,position} = mesh.geometry.attributes
        assert.ok(anchor.count * position.count / 3 < 9000)
        for (let i=0; i<anchor.count; ++i) {
          const x=anchor.getX(i), y=anchor.getY(i), z=anchor.getZ(i), h=anchor.getW(i)
          const out = h > 0 ? blades : stones
          out.push(x,y,z,h,basis.getX(i),basis.getY(i),basis.getZ(i),basis.getW(i),
            scatter.getX(i),scatter.getY(i),scatter.getZ(i),scatter.getW(i))
          if (h <= 0) continue
          if (h < .28) low++
          if (h > .62) tall++
          if (quality !== 'high') continue
          assert.ok(h <= .741 && Math.abs(y-land.height(x,z)) < .001)
          assert.ok(!land.wet(x,z) && !land.inYard(x,z))
          // Bound the full radial width and the tallest blade in a maximum gust.
          const reach = .43*Math.max(scatter.getX(i),scatter.getY(i)) + .41*h*1.1
          assert.ok(land.roadEdge(x,z)-reach > 1.6)
        }
      }
      return {stones,blades,low,tall,batches:group.children.length}
    }
    const low = inspect('low'), high = inspect('high')
    assert.deepEqual(inspect('medium'),low)
    assert.deepEqual(high.stones,low.stones)
    assert.equal(high.batches,low.batches)
    assert.ok(high.blades.length > low.blades.length*1.5)
    assert.ok(high.low > low.low && high.tall > low.tall)
  })
}
