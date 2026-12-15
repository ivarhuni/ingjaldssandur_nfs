import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { InstancedMesh, Matrix4, Texture, TextureLoader, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { Training } from '../src/training'
import { TrainingArt, trainingSigns } from '../src/training-art'
import { trainingGates, trainingTrack } from '../src/training-course'
import { trainingIcon } from '../src/training-icons'

const drive = () => new Training(cars[0],makeTune(cars[0]),false)
function setup(t:TestContext) {
  let sheet = ''
  t.mock.method(TextureLoader.prototype,'load',(url:string)=>{
    sheet = decodeURIComponent(url)
    return new Texture()
  })
  const art = new TrainingArt(trainingTrack,'day')
  const mesh = (name:string) => art.root.getObjectByName(name) as InstancedMesh
  return {art,sheet,stands:mesh('Spruce and enamel'),signs:mesh('Lesson pictures'),
    stars:mesh('Earned stars'),sheep:mesh('Lambs'),flags:mesh('Pennants')}
}

test('every school gate matches the driving lesson and keeps both shoulders clear', t=>{
  const {art,sheet,stands,signs,flags} = setup(t)
  const race = drive()
  const tile = signs.geometry.getAttribute('tile')
  const matrix = new Matrix4(), point = new Vector3()
  const vertices = stands.geometry.getAttribute('position')
  assert.ok(sheet.startsWith('data:image/svg+xml'))
  for(const [i,{lesson,distance}] of trainingGates.entries()) {
    const station = trainingSigns[i]
    assert.equal(station.lesson,lesson)
    assert.ok(station.distance>distance && station.distance<(trainingGates[i+1]?.distance??trainingTrack.length))
    const {position,right,forward} = trainingTrack.at(station.distance)
    // The posts are plumb even on the graded portions of the road.
    forward.setY(0).normalize()
    race.stage = i
    race.player.distance = distance
    art.update(race,false)
    const mark = trainingIcon(lesson,race.direction)
    assert.ok(sheet.includes(mark.slice(mark.indexOf('>')+1)),lesson)
    const sides = []
    let lit = 0
    for(let j=0;j<signs.count;j++) {
      if(tile.getZ(j)>0)lit++
      if(tile.getX(j)+4*(3-tile.getY(j))!==i)continue
      assert.equal(tile.getZ(j),1)
      signs.getMatrixAt(j,matrix)
      const offset = point.setFromMatrixPosition(matrix).sub(position)
      sides.push(Math.sign(offset.dot(right)))
      assert.ok(Math.abs(offset.dot(forward))<.2,lesson)
      assert.ok(point.set(0,0,1).transformDirection(matrix).dot(forward)<-.9,lesson)
      stands.getMatrixAt(j,matrix)
      for(let n=0;n<vertices.count;n++) {
        point.fromBufferAttribute(vertices,n).applyMatrix4(matrix).sub(position)
        if(point.y<=3)assert.ok(Math.abs(point.dot(right))>trainingTrack.width/2+1.19,lesson)
      }
    }
    assert.deepEqual(sides,[-1,1],lesson)
    assert.equal(lit,2,lesson)
  }
  flags.geometry.computeBoundingBox()
  assert.ok(flags.geometry.boundingBox!.min.y>5)
})

test('earned stars last into another lap, reduced motion freezes the mascots and retry clears the awards',t=>{
  const {art,sheep,stars} = setup(t)
  const race = drive()
  race.earned.add('throttle')
  race.player.distance = trainingTrack.length-10
  art.update(race,false)
  assert.equal(stars.count,1)
  const pose = sheep.instanceMatrix.array.slice()
  race.time += 1
  art.update(race,false)
  assert.deepEqual(sheep.instanceMatrix.array,pose)
  art.update(race,true)
  assert.notDeepEqual(sheep.instanceMatrix.array,pose)
  race.player.distance = trainingTrack.length+2
  art.update(race,true)
  assert.equal(stars.count,1)
  art.update(drive(),false)
  assert.equal(stars.count,0)
  assert.ok(!stars.visible)
})
