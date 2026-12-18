import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { ArenaRound, arenaRate, arenaReady } from '../src/arena-sim'
import { ArenaItems } from '../src/arena-items'
import { ArenaItemsView } from '../src/arena-items-view'
import { miniDocument } from './mini-dom'

function drawn(view:ArenaItemsView, name:string) {
  const mesh=view.root.getObjectByName(name) as T.InstancedMesh|T.Mesh
  const m=new T.Matrix4()
  if(mesh instanceof T.InstancedMesh) {
    assert.ok(mesh.count>0,name+' drawn')
    mesh.getMatrixAt(0,m)
    return new T.Vector3().setFromMatrixPosition(m).y
  }
  assert.ok(mesh.visible,name+' shown')
  return mesh.position.y
}

test('guard, Túrbó flames and the warning ring ride with a raised car; shots sit on the ground under them',t=>{
  const body=miniDocument(t)
  const round=new ArenaRound(['cx30','cx30'],'town')
  round.tick=arenaReady*arenaRate+1
  const items=new ArenaItems(round,{humans:[0],pickups:true})
  const view=new ArenaItemsView(items,round,0,body as unknown as HTMLElement,false)
  const world=round.town!.world
  // A car up on the castle mound with its guard, Túrbó and a warning on.
  let spot={x:0,z:0,height:0}
  for(let x=-60;x<=60 && !spot.height;x+=.5) for(let z=-60;z<=60;z+=.5) {
    const height=world.ground(x,z).height
    if(height>=2.5){spot={x,z,height};break}
  }
  assert.ok(spot.height>=2.5,'found a raised deck')
  const d=round.field[0]
  d.x=spot.x;d.z=spot.z;d.y=spot.height
  const state=items.deck.states[0]
  state.shield=5;state.turbo=2;state.warning=1
  items.deck.shots.push({kind:'bazooka',x:spot.x,z:spot.z,dx:1,dz:0,owner:1} as never)
  view.update(1/60,false,'E')
  const near=(got:number,want:number,what:string)=>assert.ok(Math.abs(got-want)<1e-4,what+' at '+got+', want '+want)
  near(drawn(view,'Arena guard bubbles'),spot.height+1,'guard')
  near(drawn(view,'Arena turbo flames'),spot.height+.75,'flames')
  near(drawn(view,'Arena item warning rings'),spot.height+.06,'warning ring')
  const rocket=(view as unknown as {pool:{rocket:{root:T.Object3D}[]}}).pool.rocket[0].root
  near(rocket.position.y,spot.height+.85,'rocket')
})
