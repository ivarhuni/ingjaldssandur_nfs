import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { plateNames, setPlate, setPlateSeed } from '../src/plates'
import { readProfile } from '../src/profile'
import { makeVehicle } from '../src/vehicle'

const cast = ['Jói Afi','Siggi á Sæbóli','Bettý','Mummi Sigurvins','RAKUR',
  'Þaum','Bræðurnir','Yfirvaldið','Guðni','Mundi','Aron Máni','Kristján Guðmunds']

test('all builds keep a complete, reproducible cast and exact Icelandic spelling', () => {
  setPlateSeed(0)
  const initial = {...plateNames}
  assert.equal(initial.cx30,'Jói Afi')
  assert.equal(initial.volvo,'Siggi á Sæbóli')
  assert.equal(initial.lancer,'Mummi Sigurvins')
  assert.deepEqual(new Set(Object.keys(initial)),new Set(cars.map(c=>c.id)))
  assert.deepEqual(new Set(Object.values(initial)),new Set(cast))
  for(const seed of [1,624,94419,0xffffffff]) {
    setPlateSeed(seed)
    const shuffled = {...plateNames}
    assert.notDeepEqual(shuffled,initial)
    assert.deepEqual(Object.values(shuffled).sort(),Object.values(initial).sort())
    setPlate('rover','Mummi Sigurvins')
    assert.equal(plateNames.rover,'Mummi Sigurvins')
    assert.deepEqual(Object.values(plateNames).sort(),Object.values(initial).sort())
    setPlateSeed(seed)
    assert.deepEqual(plateNames,shuffled)
  }
  setPlateSeed(0)
  assert.deepEqual(plateNames,initial)
})

test('saved profile and tuning fields cannot replace the family plates', () => {
  const overrides = {plate:'custom', plateNames:{cx30:'custom'}, plateSeed:42}
  setPlateSeed(624)
  const before = {...plateNames}
  const profile = readProfile(JSON.stringify({...overrides,tunes:{cx30:overrides,massey:overrides}}))
  assert.deepEqual(profile,readProfile(null))
  assert.deepEqual(plateNames,before)
  setPlateSeed(0)
})

test('both plates read left to right and clear the bumpers, spare wheel and rally lights', () => {
  for(const car of cars.filter(c=>!isTractor(c) && c.id!=='motorbike')) for(const kit of ['street','rally','turbo'] as const) {
    const {root,lamps} = makeVehicle(car,{...makeTune(car),kit})
    root.updateMatrixWorld(true)
    const decals = lamps.frame.getObjectsByProperty('name','Lettering')
    assert.equal(decals.length,1)
    const lettering = decals[0] as Mesh
    assert.equal(lettering.geometry.groups.length,0)
    const {position,uv} = lettering.geometry.attributes
    const solid = lamps.frame.children.filter(o=>o instanceof Mesh && !o.material.transparent)
    for(const end of [-1,1]) {
      const key = car.id+' '+kit+' '+(end<0?'front':'rear')
      const corners = []
      for(let i=0;i<uv.count;i++) {
        const x=uv.getX(i)*2048, y=(1-uv.getY(i))*1024
        if(x>512 || y<776 || y>904 || Math.sign(position.getZ(i))!==end) continue
        corners.push({p:new Vector3().fromBufferAttribute(position,i),u:uv.getX(i),v:uv.getY(i)})
      }
      assert.equal(corners.length,4,key)
      corners.sort((a,b)=>a.v-b.v || a.u-b.u)
      const [a,b,c,d]=corners.map(row=>row.p)
      assert.ok((b.x-a.x)*end>.49 && (d.x-c.x)*end>.49,key+' horizontal orientation')
      assert.ok(c.y-a.y>.1 && d.y-b.y>.1,key+' vertical orientation')
      // Sample either side of the shared triangle seam, away from the
      // exact diagonal where a ray can round outside both triangles.
      for(const x of [.06,.47,.94]) for(const y of [.10,.5,.90]) {
        const p=lettering.localToWorld(a.clone().lerp(b,x).lerp(c.clone().lerp(d,x),y))
        const eye=p.clone().add(new Vector3(0,end>0?.95:.4,2*end))
        const ray=new Raycaster(eye,p.clone().sub(eye).normalize())
        const hit=ray.intersectObjects(solid,false)[0]
        assert.equal(hit?.object.name,'Lettering',key+' at '+x+', '+y)
        assert.ok(hit.point.distanceTo(p)<1e-4,key+' sampled the wrong decal')
      }
    }
  }
})

test('all five tractor backs use the upright registration tile in the shared enamel batch', () => {
  for(const car of cars.filter(isTractor)) {
    const { root } = makeVehicle(car,makeTune(car))
    const corners = []
    for(const obj of root.getObjectsByProperty('name','Enamel lettering')) {
      if(!(obj instanceof Mesh)) continue
      const {position,uv}=obj.geometry.attributes
      // Some other badges share an edge of this tile. Select the two
      // triangles by their interior coordinates, then check their corners.
      const index=obj.geometry.index
      for(let i=0;i<(index?.count??uv.count);i+=3) {
        const a=index?.getX(i)??i,b=index?.getX(i+1)??i+1,c=index?.getX(i+2)??i+2
        const u=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3
        const v=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3
        if(u>=.5 || v<=.5 || v>=.75) continue
        for(const j of [a,b,c]) {
          corners.push({x:position.getX(j),y:position.getY(j),z:position.getZ(j),u:uv.getX(j),v:uv.getY(j)})
        }
      }
    }
    assert.equal(corners.length,6,car.id)
    const ys=corners.map(p=>p.y)
    const middle=(Math.min(...ys)+Math.max(...ys))/2
    for(const p of corners) {
      assert.ok(p.z>1.7,car.id)
      assert.equal(p.x>0,p.u>.25,car.id)
      assert.equal(p.y>middle,p.v>.625,car.id)
    }
  }
})
