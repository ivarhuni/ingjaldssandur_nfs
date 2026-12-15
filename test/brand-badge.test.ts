import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { brandBadge, paintBrand } from '../src/brand-badge'
import { cars, isTractor, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'

test('the garage has distinct, self-contained artwork for every make', () => {
  const byMake = new Map<string,string>()
  for (const car of cars) {
    const badge = brandBadge(car)
    assert.match(badge, /<svg class="brand-badge"/)
    assert.match(badge, /<path /)
    assert.doesNotMatch(badge, /undefined|NaN|<image|href=/)
    if (byMake.has(car.make)) assert.equal(badge,byMake.get(car.make))
    byMake.set(car.make,badge)
  }
  assert.equal(new Set(byMake.values()).size,byMake.size)
})

test('both enamel badges face outwards and sit clear of other fittings in every kit', () => {
  for (const car of cars) for (const kit of ['street','rally','turbo'] as const) {
    const { root, lamps } = makeVehicle(car,{...makeTune(car),kit})
    root.updateMatrixWorld(true)
    const tractor = isTractor(car), bike = car.id === 'motorbike'
    const lettering = lamps.frame.children.find(o=>o.name===(tractor ? 'Enamel lettering' : 'Lettering'))
    assert.ok(lettering instanceof Mesh)
    const { position, uv } = lettering.geometry.attributes
    const [w,h,left,top,right,bottom] = tractor ? [1024,512,168,269,336,376]
      : bike ? [1024,512,640,8,808,118] : [2048,1024,811,921,979,1013]
    const solid = lamps.frame.children.filter(o=>o instanceof Mesh && !o.material.transparent)
    for (const end of [-1,1]) {
      const key = car.id+' '+kit+(end < 0 ? ' front' : ' rear')
      const corners:Vector3[] = []
      let centre:Vector3|undefined
      for (let i=0; i<uv.count; i++) {
        if (Math.sign(position.getZ(i))!==end) continue
        const x = uv.getX(i)*w, y = (1-uv.getY(i))*h
        if (x===(left+right)/2 && y===(top+bottom)/2) centre = new Vector3().fromBufferAttribute(position,i)
        if ((x===left || x===right) && (y===top || y===bottom)) {
          corners[(x===right ? 1 : 0)+(y===top ? 2 : 0)] = new Vector3().fromBufferAttribute(position,i)
        }
      }
      const [a,b,c,d] = corners
      assert.ok(a && b && c && d,key)
      assert.ok((b.x-a.x)*end > (bike ? .13 : .19) && c.y > a.y+.09,key)
      const p = centre ?? a.clone().lerp(b,.49).lerp(c.clone().lerp(d,.49),.5)
      lettering.localToWorld(p)
      const eye = p.clone().add(new Vector3(0,.45,2*end))
      const ray = new Raycaster(eye,p.clone().sub(eye).normalize())
      const hit = ray.intersectObjects(solid,false)[0]
      assert.equal(hit?.object.name,lettering.name,key)
      assert.ok(hit.point.distanceTo(p)<.002,key)
    }
  }
})

test('an unrecognised make leaves the badge area clear in the garage and on the vehicle',()=>{
  for(const make of ['Future','constructor','__proto__']) {
    const car={...cars[0],make}
    assert.doesNotMatch(brandBadge(car),/<path/)
    let cleared=false
    const surface={clearRect(){cleared=true}} as unknown as CanvasRenderingContext2D
    paintBrand(surface,car,0,0,168,110)
    assert.ok(cleared)
  }
})
