import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { elevation } from '../src/elevation'
import { activateGraphics } from '../src/graphics'
import { road624 } from '../src/road-624'
import { roadSurface } from '../src/road-surface'
import { RoadLights } from '../src/road-reflections'
import { applySeason } from '../src/season'
import { featherRoadShadow } from '../src/shadow-edge'
import { makeSky, skyDirection } from '../src/sky'
import { settingSun } from '../src/sky-clouds'
import { tracks } from '../src/tracks'
import { viewpoints } from '../src/viewpoints'
import { makeWorld, rewindSun, updateWorld } from '../src/world'

const beach = tracks.find(t => t.id === 'saebol')!
function compile(material: T.Material) {
  const base = material instanceof T.ShaderMaterial ? material :
    material instanceof T.MeshStandardMaterial ? T.ShaderLib.standard : T.ShaderLib.basic
  const shader = {vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
    uniforms: {...base.uniforms}} as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  return shader
}

test('the season reaches a stream and its banks alike, with clear air before both', t => {
  activateGraphics({quality:'high'})
  t.after(() => activateGraphics({quality:'low'}))
  const world = makeWorld(beach,'day')
  const materials = ['ÍslandsDEM | valley floor and basalt plateaus','Áin, tributaries and Önundarfjörður']
    .map(name => (world.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material)
  for (const winter of [false,true]) {
    applySeason(world,'day',winter)
    for (const material of materials) {
      const shader = compile(material)
      assert.equal(material.defines.DAY,1)
      // Only rain hangs cloud before the mountains. On a clear day they stand clean.
      assert.doesNotMatch(shader.fragmentShader,/lowCloud|mistOrigin/)
      assert.equal(shader.defines?.WINTER,winter ? 1 : undefined)
    }
  }
})

test('the season decides what snow lies on the hills, and no quality adds any in summer', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['high','medium','low'] as const) {
    activateGraphics({quality})
    const world = makeWorld(beach,'day')
    const { material } = world.getObjectByName('ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    for (const winter of [false,true]) {
      applySeason(world,'day',winter)
      assert.equal(compile(material).defines?.WINTER,winter ? 1 : undefined,quality)
    }
    const { fragmentShader } = compile(material)
    // The finest ground has no old snow of its own here; the painted one keeps, in summer, only what lies in the gullies.
    if (quality === 'high') assert.match(fragmentShader,/float snow = 0\.;/)
    else assert.match(fragmentShader,/float snow = smoothstep[^#]*#ifndef WINTER[^#]*snow \*= [^;#]*gully\.r[^;#]*n\.y[^;#]*n\.xz[^;#]*;\s*#endif/,quality)
    // And where the pass has thawed there is moss, not bare autumn stone.
    if (quality !== 'high') assert.match(fragmentShader,/#if defined\(DESCENT\) && !defined\(WINTER\)[^#]*float cushions/,quality)
  }
})

test('the beach is yellow sand in every light, also where the ground is painted', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['medium','low'] as const) {
    activateGraphics({quality})
    const { material } = makeWorld(beach,'day').getObjectByName('ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    const sands = [...material.fragmentShader.matchAll(/(?:dry|wet)Sand = vec3\(([\d.]+),([\d.]+),([\d.]+)\)/g)].map(m => m.slice(1).map(Number))
    assert.equal(sands.length,8)
    for (const [r,g,b] of sands) assert.ok(r > g && g > b && b < .85 * r,[r,g,b].join())
    // The first pair is the night's: at most a quarter of the light of the sand by day, or it looks like snow.
    const bright = (sand:number[]) => sand.reduce((sum,v,i) => sum + v ** 2.2 * [.21,.72,.07][i],0)
    assert.ok(bright(sands[0]) < .25 * bright(sands[2]),'the beach is white at night')
  }
})

test('the fields have a share of the northern lights on the painted ground, and snow does not', t => {
  t.after(() => activateGraphics({quality:'low'}))
  for (const quality of ['medium','low'] as const) {
    activateGraphics({quality})
    const { material } = makeWorld(beach,'aurora').getObjectByName('ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    assert.match(material.fragmentShader,/#if defined\(AURORA\) && !defined\(WINTER\)[^#]*gl_FragColor\.rgb \+= painted[^;]*\(1\. - snow\)[^;]*;\s*#endif/,quality)
    assert.ok(material.defines.AURORA && material.defines.LAMPS)
  }
})

test('winter reuses the world geometry and maps, and leaves vehicle and building paint alone', () => {
  const world = makeWorld(beach,'day')
  const terrain = world.getObjectByName('ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  const grass = world.getObjectByName('Sedge and meadow grasses') as T.Mesh<T.InstancedBufferGeometry,T.MeshBasicMaterial>
  const far = world.getObjectByName('Sauðanes | Önundarfjörður') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  const paint = new T.MeshPhysicalMaterial({ color:0x861c22 })
  const roof = new T.MeshStandardMaterial({ color:0x437746 })
  world.add(new T.Mesh(new T.BoxGeometry(),[paint,roof]))
  const before = [paint,roof,terrain.material,grass.material].map(mat => mat.onBeforeCompile)
  const surfaces = world.children.length
  const original = compile(terrain.material)
  for (const light of ['day','aurora','rain'] as const) applySeason(world,light,false)
  assert.deepEqual([paint,roof,terrain.material,grass.material].map(mat => mat.onBeforeCompile),before)
  applySeason(world,'day',true)
  const count = terrain.material.version
  applySeason(world,'day',true)
  assert.equal(terrain.material.version,count)
  assert.equal(world.children.length,surfaces)
  assert.equal(paint.onBeforeCompile,before[0])
  assert.equal(roof.onBeforeCompile,before[1])
  const snowy = compile(terrain.material)
  assert.deepEqual(Object.keys(snowy.uniforms),Object.keys(original.uniforms))
  assert.equal(snowy.vertexShader,original.vertexShader)
  assert.equal(snowy.fragmentShader.match(/float blanket =/g)?.length,1)
  assert.match(snowy.fragmentShader,/blanket \*= wetEdge/)
  assert.equal(snowy.fragmentShader.match(/texture\w*\(/g)?.length,original.fragmentShader.match(/texture\w*\(/g)?.length)
  assert.equal(compile(grass.material).defines?.WINTER,1)
  assert.match(compile((world.getObjectByName('Fescue on cut banks') as T.Mesh).material as T.Material).fragmentShader,/float straw =/)
  assert.match(compile(far.material).fragmentShader,/snow = max\(snow/)
})

test('ruts stay below the paint and compose with headlights and road shadows in either order', () => {
  for (const track of [tracks[0],tracks.find(t => t.id === 'airport')!,tracks.find(t => t.id === 'hals')!,road624]) {
    for (const seasonFirst of [true,false]) {
      const lamps = new RoadLights()
      const clock = new T.Uniform(0)
      const road = roadSurface(track,new T.Uniform(0),'rain',lamps,clock)
      const {material} = road
      const key = material.customProgramCacheKey()
      if (seasonFirst) applySeason(road,'rain',true)
      featherRoadShadow(material)
      applySeason(road,'rain',true)
      const variant = material.customProgramCacheKey()
      assert.ok(variant.startsWith(key))
      assert.match(variant,/-road-shadow-edge/)
      assert.equal(variant.match(/-season-road/g)?.length,1)
      const {fragmentShader,uniforms} = compile(material)
      assert.equal(uniforms.carFront.value,lamps.front)
      assert.equal(uniforms.rainTime,clock)
      assert.match(fragmentShader,/float trackBed =[\s\S]*float paint =/)
      assert.equal(fragmentShader.match(/float trackBed =/g)?.length,1)
      assert.match(fragmentShader,/directionalLightShadow.shadowIntensity \* /)
      road.geometry.dispose()
      material.map!.dispose()
      material.dispose()
    }
  }
})

test('sunset keeps a clear path to the water from the beach with the same disk in the sky and glints', () => {
  const ray = skyDirection(beach,'sunset').setY(0).normalize()
  const views = viewpoints(beach)
  for (const name of ['At the waterline','Sæbólsvík','Sauðanes']) {
    const {x,y,z} = views.find(view => view.name === name)!.position
    for (let d=0; d<=6500; d+=10) {
      const lat = beach.lat - (z+d*ray.z)/111500
      const lon = beach.lon + (x+d*ray.x)/45400
      assert.ok(elevation(lat,lon)<y, name+' horizon blocked at '+d+' m')
    }
  }
  const sky = makeSky(beach,'sunset')
  const dome = sky.root.children[0] as T.Mesh<T.BoxGeometry,T.ShaderMaterial>
  assert.ok(dome.material.fragmentShader.includes(settingSun))
  assert.equal(dome.material.defines.SUNSET,1)
  const world = makeWorld(beach,'sunset',new T.CubeTexture())
  const water = world.getObjectByName('Áin, tributaries and Önundarfjörður') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  const ground = world.getObjectByName('ÍslandsDEM | valley floor and basalt plateaus') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
  applySeason(world,'sunset',false)
  const camera = new T.PerspectiveCamera()
  for (const dt of [.03,.025,0,.38,.04]) {
    sky.update(dt,camera)
    updateWorld(world,dt)
    assert.equal(dome.material.uniforms.sunAge.value,water.material.uniforms.time.value)
  }
  assert.equal(compile(ground.material).fragmentShader,ground.material.fragmentShader)
  const glints = compile(water.material).fragmentShader
  assert.ok(glints.includes(settingSun))
  assert.match(glints,/dot\(bounce,settingSun\(moon,time\)\)/)
  assert.match(glints,/float facet =/)
})

test('Retry rewinds the setting sun with its glints and leaves the other lights running', () => {
  const camera = new T.PerspectiveCamera()
  for (const light of ['sunset','day'] as const) {
    const sky = makeSky(beach,light)
    const dome = sky.root.children[0] as T.Mesh<T.BoxGeometry,T.ShaderMaterial>
    const world = makeWorld(beach,light,new T.CubeTexture())
    const water = world.getObjectByName('Áin, tributaries and Önundarfjörður') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    const {sunAge,time:clouds} = dome.material.uniforms
    const {time} = water.material.uniforms
    // After 160 s the sunset disk rests on the horizon.
    for (let i = 0; i < 2000; i++) {
      sky.update(.1,camera)
      updateWorld(world,.1)
    }
    const drift = clouds.value, waves = time.value
    assert.ok(waves > 160)
    assert.equal(sunAge.value,light === 'sunset' ? waves : 0)
    sky.rewindSun()
    rewindSun(world)
    assert.equal(clouds.value,drift)
    assert.equal(sunAge.value,0)
    if (light === 'sunset') {
      assert.equal(time.value,0)
      for (const dt of [.03,.38,.025]) {
        sky.update(dt,camera)
        updateWorld(world,dt)
        assert.equal(sunAge.value,time.value)
      }
    } else assert.equal(time.value,waves)
  }
})
