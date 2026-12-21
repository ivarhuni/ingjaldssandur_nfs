import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { CabCrew, crewHeights, foreman } from '../src/roadworks-crew'
import { makeRoadMachine } from '../src/roadworks-machines'
import { roadMachines } from '../src/roadworks-play'

const box=(o:T.Object3D)=>{o.updateWorldMatrix(true,true);return new T.Box3().setFromObject(o,true)}

test('T15: both heroes ride inside every cab, the chosen driver at the controls',()=>{
  for(const driver of ['aron','joi'] as const) {
    const crew=new CabCrew(()=>driver)
    for(const {kind} of roadMachines) {
      const m=makeRoadMachine(kind)
      crew.board(m.cab)
      crew.update(1/30,.4)
      const cab=m.cab
      m.root.updateMatrixWorld(true)
      const inside=new T.Box3(new T.Vector3(cab.x-cab.width/2,cab.base,cab.z-cab.length/2),
        new T.Vector3(cab.x+cab.width/2,cab.base+cab.height+.05,cab.z+cab.length/2))
      for(const hero of [crew.aron,crew.joi]) {
        const head=new T.Vector3()
        hero.neck.getWorldPosition(head)
        cab.parent.worldToLocal(head)
        assert.ok(inside.containsPoint(head),kind+' '+hero.hero+' head '+head.toArray().map(v=>v.toFixed(2)))
        const face=hero.neck.children[0].getWorldDirection(new T.Vector3())
        face.transformDirection(cab.parent.matrixWorld.clone().invert())
        assert.ok(face.z<-.9,kind+' '+hero.hero+' faces the controls')
      }
      const atWheel=driver==='aron'?crew.aron:crew.joi
      assert.ok(atWheel.root.position.x<0,'the driver sits on the left at the controls')
    }
  }
})

for(const hero of ['aron','joi'] as const)test(hero+' has no hair or skin outside the hard hat above its brim',()=>{
  const mesh=new CabCrew(()=>'aron')[hero].neck.children[0] as T.Mesh, p=mesh.geometry.attributes.position, c=mesh.geometry.attributes.color
  const tint=new T.Color(), shell=new T.Color(0xffc21a)
  const isHat=(i:number)=>{tint.setRGB(c.getX(i),c.getY(i),c.getZ(i));return Math.hypot(tint.r-shell.r,tint.g-shell.g,tint.b-shell.b)<.001}
  // The dome is a sphere of 14 by 10 flat facets (Figure.oval's default steps), stretched to an ellipsoid.
  // The middle of a facet lies nearer the centre than its corners, so the head must stay inside that.
  const centre=[0,26.5,-.5], half=[16,9.5,15.6], facet=Math.cos(Math.PI/14)*Math.cos(Math.PI/20), brim=24.8
  let under=0, dome=0
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<brim)continue
    if(isHat(i)){dome++;continue}
    under++
    const out=Math.hypot(...[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>(v-centre[k])/half[k]))
    assert.ok(out<facet,'pokes out at '+[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(1))+', '+(out/facet).toFixed(3))
  }
  assert.ok(dome>40&&under>40,'hat '+dome+', head under it '+under)
})

test('T15: heights, hats and vests',()=>{
  assert.ok(crewHeights.aron<=1.2)
  assert.equal(crewHeights.joi,1.75)
  const crew=new CabCrew(()=>'aron')
  // Seated, the hard hat sits about 0.55 to 0.65 of standing height above the seat.
  for(const hero of [crew.aron,crew.joi]) {
    const top=box(hero.root).max.y-hero.root.getWorldPosition(new T.Vector3()).y
    assert.ok(top<.66*crewHeights[hero.hero],hero.hero+' '+top.toFixed(2))
    assert.ok(top>.4*crewHeights[hero.hero],hero.hero+' '+top.toFixed(2))
  }
  for(const name of ['Hi-vis and hard hat'])assert.ok(crew.aron.root.getObjectByName(name)&&crew.joi.root.getObjectByName(name))
  for(const who of ['gummi','mummi'] as const) {
    const f=foreman(who)
    const h=box(f.root).max.y
    assert.ok(Math.abs(h-crewHeights[who])<.15,who+' '+h.toFixed(2))
  }
})
