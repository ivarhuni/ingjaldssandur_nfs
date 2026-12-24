import * as T from 'three'
import type { FieldContext } from './field'
import { pourWater, subLight, type Water } from './sub-light'

// Places of a mission's own: a room, a heath, the bottom of a fjord. They stand
// beside the valley, under its clouds, and all on the same spot, one shown at a time. While one
// is shown the valley is hidden, but its lights stay in the scene, so no
// program changes. The sky may stay: it goes along with the lens.

/** The clouds of the night begin at 1300 metres (src/sky-mood.ts): whoever stands among them sees no sky. */
export const home=new T.Vector3(2400,240,0)
export interface PlaceLook {
  readonly sky?:boolean
  /** Fog per metre. The valley's own when left out. Always 0 under water. */
  readonly fog?:number
  readonly fogTint?:number
  /** The sun or moon, the light from behind and the sky, times what the valley has. */
  readonly key?:number, readonly edge?:number, readonly fill?:number, readonly mirror?:number
  readonly keyTint?:number, readonly fillTint?:number, readonly groundTint?:number
  readonly water?:Water
}
interface Lamp {readonly light:T.DirectionalLight|T.HemisphereLight, readonly power:number, readonly colour:T.Color, readonly ground?:T.Color}

export class Places {
  private readonly scene:T.Object3D
  private readonly rooms=new Map<string,{root:T.Group,look:PlaceLook,ground?:(x:number,z:number)=>number}>()
  private readonly hidden=new Map<T.Object3D,boolean>()
  private readonly lamps:Lamp[]=[]
  private readonly land:FieldContext['ground']
  private readonly was:{density:number,fog:T.Color,mirror:number}
  now?:string
  constructor(private readonly ctx:FieldContext) {
    const scene=this.scene=ctx.root.parent??ctx.root
    this.land=ctx.ground
    // The kit, the people and the celebration ask for the ground late, so it can be this place's.
    ctx.ground=(x,z)=>{const room=this.now?this.rooms.get(this.now):undefined;return room?.ground?room.ground(x-home.x,z-home.z)+home.y:this.land(x,z)}
    for(const o of scene.children) {
      if(o instanceof T.DirectionalLight)this.lamps.push({light:o,power:o.intensity,colour:o.color.clone()})
      else if(o instanceof T.HemisphereLight)this.lamps.push({light:o,power:o.intensity,colour:o.color.clone(),ground:o.groundColor.clone()})
    }
    const fog=(scene as T.Scene).fog
    this.was={density:fog instanceof T.FogExp2?fog.density:0,fog:fog?.color.clone()??new T.Color(),mirror:(scene as T.Scene).environmentIntensity??1}
    subLight.subHome.value.copy(home)
    subLight.subSea.value.set(0,0,home.y,0)
  }
  /** A new place. Its root stands at home; ground is in its own metres. */
  add(name:string,look:PlaceLook={},ground?:(x:number,z:number)=>number) {
    const root=new T.Group()
    root.name='Place · '+name
    root.position.copy(home)
    root.visible=false
    this.ctx.root.add(root)
    this.rooms.set(name,{root,look,ground})
    return root
  }
  /** To a place, or back to the valley. */
  go(name?:string) {
    this.now=name
    for(const [id,{root}] of this.rooms)root.visible=id===name
    // What the place before this one hid comes back first: the sky is over the shore again after the water.
    for(const [o,seen] of this.hidden)o.visible=seen
    this.hidden.clear()
    this.light()
    this.hold()
  }
  private light() {
    const look=this.now?this.rooms.get(this.now)!.look:{}, scene=this.scene as T.Scene, {water}=look
    const [key,edge]=[look.key??1,look.edge??1]
    let k=0
    for(const {light,power,colour,ground} of this.lamps) {
      if(light instanceof T.HemisphereLight) {
        light.intensity=power*(look.fill??1)
        light.color.set(look.fillTint??colour);light.groundColor.set(look.groundTint??ground!)
      } else {
        light.intensity=power*(k++?edge:key)
        light.color.set(k===1&&look.keyTint!==undefined?look.keyTint:colour)
      }
    }
    if(scene.fog instanceof T.FogExp2) {
      scene.fog.density=water?0:look.fog??this.was.density
      scene.fog.color.set(look.fogTint??this.was.fog)
    }
    if(scene.environmentIntensity!==undefined)scene.environmentIntensity=this.was.mirror*(look.mirror??1)
    subLight.subSea.value.x=water?1:0
    if(water)pourWater(water)
  }
  /** Every frame: what the stage shows by itself stays hidden too. */
  hold() {
    if(!this.now)return
    const {look}=this.rooms.get(this.now)!, {root}=this.ctx
    for(const o of this.scene.children) {
      if(o===root||o instanceof T.Light||o.type==='Object3D'&&!o.children.length)continue
      if(look.sky&&(o.userData.sky||/sky|aurora|daylight|sunset/i.test(o.name)))continue
      if(o.visible) {this.hidden.set(o,true);o.visible=false}
    }
  }
  root(name:string) {return this.rooms.get(name)!.root}
  dispose() {
    this.go(undefined)
    this.ctx.ground=this.land
    subLight.subSea.value.set(0,0,0,0)
  }
}
