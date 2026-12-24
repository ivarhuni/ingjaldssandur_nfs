import * as T from 'three'
import { cabinFor } from '../vehicle-finish'
import type { Car, Vehicle } from '../types'
import { Arms, suitOf } from './arms'
import { Bench, silvered } from './bench'
import { sideOf } from './daylight'
import { patch, Windscreen } from './glass'
import { SideGlass } from './side-glass'
import { cabinZone, panesOf, plainHouse, slimmed } from './house'
import { Dials, revBand, type Instruments } from './dials'
import { bottleStand, Holder, mapScreen, slideBand, stalk } from './fittings'
import { Cluster } from './instruments'
import { Body, toySheep, type Interior } from './interior'
import { dialsOf, lookOf } from './looks'
import { liveMirrors, RearView, type Side } from './mirror'
import { column, dashboard, doors, hoodLip, seatIn, seats, type Room } from './road'
import { dressCabin, dressDash, lively, wheelOf, type Place } from './characters'
import { Nodder, type Alive } from './motion'
import { trinket } from './trinkets'
import { doorMirror, mirrorArm, shellwork } from './shellwork'
import { mix, Trim, type P } from './trim'

// The inside of the ten road cars.

/** The measured room of a car: its cabin numbers and the span of its side glass. */
export function roomOf(vehicle:Vehicle):Room|undefined {
  const shell=vehicle.lamps.frame, cabin=cabinFor.get(shell)
  if (!cabin) return
  let sill=0, rail=0
  const p=new T.Vector3(), n=new T.Vector3()
  shell.updateMatrixWorld(true)
  const inside=new T.Matrix4().copy(shell.matrixWorld).invert(), local=new T.Matrix4()
  shell.traverse(o=>{
    if (cabin.house || !(o instanceof T.Mesh) || (o.material as T.Material).name!=='Privacy glass') return
    const {position,normal}=o.geometry.attributes
    local.multiplyMatrices(inside,o.matrixWorld)
    for (let i=0;i<position.count;i++) {
      if (Math.abs(n.fromBufferAttribute(normal,i).x)<.45) continue
      p.fromBufferAttribute(position,i).applyMatrix4(local)
      if (Math.abs(p.y-cabin.belt)<.06) sill=Math.max(sill,Math.abs(p.x))
      if (p.y>cabin.height-.13) rail=Math.max(rail,Math.abs(p.x))
    }
  })
  const wide=cabin.house ? Math.abs(cabin.house.side(1,.35,0)[0]) : sill || cabin.gutter+.12, over=Math.min(rail || cabin.gutter,cabin.gutter)
  const plain=cabin.height-.040, lift=T.MathUtils.clamp(.235-(plain-cabin.belt-.300),0,.06)
  const house=slimmed(cabin.house ?? plainHouse(cabin,wide,over),lift)
  return { belt:cabin.belt, roof:plain+lift, cowl:cabin.cowl, header:cabin.roofF, post:cabin.pillar, rear:cabin.roofR, deck:cabin.deck,
    wide:wide-.03, rail:over-.012, house }
}

export function roadInterior(car:Car, vehicle:Vehicle, alone:boolean):Interior|undefined {
  const room=roomOf(vehicle)
  if (!room) return
  const look=lookOf(car), seat=seatIn(room,look), shell=vehicle.lamps.frame, cabin=cabinFor.get(shell)!
  const inside=new T.Vector3(0,room.belt+.1,room.header+.4), bench=new Bench(panesOf(room.house),inside), {root,light}=bench
  const glass:{at?:T.Vector3}={}
  const zf=seat.wheel.z-.125, k=room.wide/.75, top=car.topSpeed>240 ? 280 : 240
  // What stands on the dash, from the driver's window to the far door: the cup
  // with the thing one holds, the dials, the map, the sheep, the bottle.
  // How far to the right a thing stands in the picture counts, not how far in the car: 1 is the edge of a wide one.
  const across=(share:number,z:number)=>Math.min(room.wide-.06,seat.eye.x+share*.985*(seat.eye.z-z)), spot=(share:number,z:number):[number,number]=>[across(share,z),z]
  const stand=spot(look.screen ? .845 : .765,seat.wheel.z-.230), cup:[number,number]=[Math.max(-room.wide+.115,seat.eye.x-.240),zf-.060], tank=spot(look.screen ? .945 : .885,zf-.075)
  let rest=(_x:number,_z:number)=>room.belt, mapAt:[number,number,number]=[across(.56,zf-.088),room.belt+.052,zf-.088]
  const place=(t:Trim):Place=>({ t,id:car.id,r:room,look,seat,prints:bench.prints,zf,rest,across })
  bench.add('Dash',t=>{
    rest=dashboard(t,room,look,seat,stand,bench.prints)
    revBand(t,q=>hoodLip(room,look,seat,mix(.24,.76,q)),[0,.12,1])
    // The band of the slide lies where the dash meets the windscreen.
    const half=Math.min(.36,room.wide+seat.eye.x-.02), far=(x:number)=>zf-.205+.05*Math.abs(x-seat.eye.x)
    slideBand(t,q=>{ const x=seat.eye.x+mix(-half,half,q); return [x,rest(x,far(x))+.0075,far(x)] },[0,.25,1])
    bottleStand(t,[tank[0],rest(...tank),tank[1]],.105,-.35)
    if (look.screen) mapAt[1]=Math.max(mapAt[1],rest(mapAt[0],mapAt[2]-.004)+.073)
    else {
      const x=across(.535,zf-.082), foot:P=[x+.015,rest(x+.015,zf-.095),zf-.095]
      mapAt=[x,foot[1]+.076,zf-.082]
      stalk(t,foot,[mapAt[0],mapAt[1]-.012,mapAt[2]-.016])
    }
    dressDash(place(t))
  })
  bench.add('Cabin',t=>{ doors(t,room,look,seat); shellwork(t,room,look,seat); seats(t,room,look,seat); dressCabin(t,place(t)); glass.at=mirrorArm(t,room,seat).at; patch(t,room.house,glass.at.x) })
  // Wheel and column share the rake of the column.
  const rake=new T.Matrix4().makeRotationX(-seat.tilt).setPosition(seat.wheel), post=new T.Group(), wheel=new T.Group()
  rake.decompose(post.position,post.quaternion,post.scale)
  root.add(post)
  bench.add('Column',t=>column(t,look,car.id==='legacy01' || car.id==='lancer'),post)
  post.add(wheel)
  bench.add('Steering wheel',t=>wheelOf(t,car.id,look,seat.rim),wheel,'moving')
  // The faces that glow.
  const hood=new T.Group()
  hood.position.set(seat.eye.x,room.belt-.0245,zf-.070)
  hood.rotation.x=-.24
  root.add(hood)
  const dress=dialsOf(car.id,top)
  let cluster:Instruments
  if (look.dials==='digital') {
    const panel=bench.own(new Cluster(look.accent,light))
    cluster=panel
    bench.face(panel.texture,.328,.123,hood)
    bench.glass(.328,.123,hood).position.z=.006
  } else cluster=new Dials(bench,hood,dress)
  light.lamps.value[0].set(seat.eye.x,room.belt-.015,zf-.055,.024)
  // After dark the faces glow in this car's own colour, and what stands round them with it.
  if (look.dials==='digital') light.tints.value[0].set(look.accent).lerp(new T.Color(1,1,1),.45)
  else light.tints.value[0].copy(light.ink.value.set(dress.dusk))
  const paint=new T.Color(car.paint), rear=alone && liveMirrors() ? bench.own(new RearView(room.belt+.30,room.deck+.10)) : undefined
  const mount=new T.Group()
  mount.position.set(...mapAt)
  mount.rotation.set(-.13,-.14,0,'YXZ')
  root.add(mount)
  const {screen,warn}=mapScreen(bench,mount,look.accent,look.screen ? .282 : .200,rear,look.screen)
  light.lamps.value[1].set(mapAt[0],mapAt[1],mapAt[2]+.01,look.screen ? .022 : .012)
  light.tints.value[1].set(0x9fc4ff)
  const holder=new Holder(bench,[cup[0],rest(...cup)+.004,cup[1]],.108,-1,.30)
  // Three mirrors: one on the windscreen, one on each door in the car's paint.
  const silver=rear ? undefined : bench.silver(), pane=(side:Side)=>rear?.glass(side,paint) ?? silver!
  const middle=new T.Mesh(bench.own(silvered(.117,.027,7)),pane('inside'))
  middle.position.copy(glass.at!).add(new T.Vector3(-.003,0,.0056))
  middle.rotation.set(.06,-.28,0,'YXZ')
  root.add(middle)
  const places:T.Matrix4[]=[]
  bench.add('Door mirrors',t=>{ for (const s of [-1,1]) places.push(doorMirror(t,room,s,paint.getHex())) },root,'free')
  places.forEach((place,i)=>{
    const mirror=new T.Mesh(bench.own(silvered(.100,.059,3.2)),pane(i ? 'right' : 'left'))
    place.decompose(mirror.position,mirror.quaternion,mirror.scale)
    root.add(mirror)
  })
  const windscreen=bench.own(new Windscreen(room.house,bench.trim,glass.at!.x,light,bench.sun,{high:room.belt+.004,edge:zf-.01,half:room.wide-.03,paint:look.top.paint,band:[seat.eye.x,Math.min(.36,room.wide+seat.eye.x-.02),zf-.205],
    things:[[[stand[0],rest(...stand)+.047,stand[1]],[.040,.026,.034],0xf2efe6],[[tank[0],rest(...tank)+.056,tank[1]],[.025,.056,.025],0x1b49c4]],
    screen:{ mount,wide:look.screen ? .282 : .200,high:(look.screen ? .282 : .200)*336/768,picture:screen.texture }}))
  root.add(windscreen.root)
  const sides=windscreen.sides=bench.own(new SideGlass(panesOf(room.house).filter(p=>[1,2].includes(sideOf(p,inside)))))
  bench.own(sides.material)
  root.add(sides.mesh)
  const alive:Alive[]=[new Nodder(toySheep(bench,[stand[0],rest(...stand),stand[1]])),...lively(bench,place(new Trim()),dress)], charm=trinket(bench,car.id,glass.at!.clone().add(new T.Vector3(.004,-.036,-.004)))
  if (charm) alive.push(charm)

  const size=cabin.driver==='aron' ? .84 : 1
  const arms=new Arms(bench.trim,suitOf(cabin.driver,paint.getHex()),{
    shoulders:[new T.Vector3(seat.eye.x-.185*size,seat.eye.y-.27,seat.eye.z+.03),new T.Vector3(seat.eye.x+.185*size,seat.eye.y-.27,seat.eye.z+.03)],
    upper:.30,fore:.262,
  },seat.rim,size)
  const lever=new T.Matrix4().compose(new T.Vector3(.010,room.belt-.150,zf+.205),new T.Quaternion().setFromEuler(new T.Euler(-1.15,-.25,-.35)),new T.Vector3(1,1,1))

  // Under a low brow the driver looks a little higher.
  const [,brow,front]=room.house.screen(-1,...room.house.pane(-1,.25,1),-.03), low=(brow-seat.eye.y)/(seat.eye.z-front)<.40
  // The painted cabin makes room for the lined one. Bonnet, wings and
  // mirrors stay: the driver sees them through the glass.
  const zone=cabinZone(room.house,cabin), body=new Body(shell)
  body.clear(name=>{
    const sheet=name==='Bodywork' || name==='Motorsport wrap'
    // Louvres in the bonnet show the driver nothing but the edges of their blades.
    const vent=!!cabin.house && (name==='Clear-coated carbon' || name==='Recesses')
    return (x,y,z)=>zone(x,y,z,sheet) || (vent && Math.abs(x)<.56 && z<cabin.cowl+.02 && z>cabin.cowl-1.15 && y>cabin.belt-.30 && y<cabin.belt+.12)
  },!cabin.house)
  return { bench, seat, column:rake, wheel, lock:[1.5,.66], arms, lever, cluster, screen, warn, holder, windscreen, rear, alive, pitch:low ? .055 : .080, fov:58, body }
}
