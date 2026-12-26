import * as T from 'three'
import { activeGraphics, type Graphics } from './graphics'
import { materialsOf, pristine } from './pristine'
import type { Car, VehicleModel } from './types'

// The stock rivals are the same cars in every race. Keep the built models when
// a race ends: geometry, textures, distant shape and, through the model's
// root, the sticker map. A kept car is one whole car with its own wipers,
// lamps, paint and suspension. It takes one seat at a time, never two.

/** The baked distant copy, the same with round wheels for a car the lens stands beside, and the static parts two cars of one model share. */
export type Shape = {distant:T.BufferGeometry, near?:T.BufferGeometry, parts:{geometry:T.BufferGeometry, map?:T.Texture}[]}
export interface StockRival {
  id: Car['id']
  car: VehicleModel
  close: T.Group
  distant: T.Mesh
  detailed: boolean
  shape: Shape
  label: string
  style: string
  /** Paints the registration again, for a seat with another name or enamel. */
  repaint(label:string, style:string): void
}
type Kept = {rival:StockRival, tier:string, assets:Set<Asset>, bytes:number, reset:()=>T.Object3D[]}
type Asset = T.BufferGeometry | T.Texture

// How many kept cars use an asset. The stage asks before it frees one.
const owners = new WeakMap<object,number>()
export const isKept = (asset:object) => owners.has(asset)

function assetsOf(root:T.Object3D) {
  const assets=new Set<Asset>()
  const add=(value:unknown)=>{ if(value instanceof T.Texture && !value.isRenderTargetTexture) assets.add(value) }
  root.traverse(node=>{ if(node instanceof T.Mesh || node instanceof T.Line || node instanceof T.Points) assets.add(node.geometry) })
  for(const material of materialsOf(root)) {
    Object.values(material).forEach(add)
    if(material instanceof T.ShaderMaterial) for(const {value} of Object.values(material.uniforms)) add(value)
  }
  return assets
}
function size(asset:Asset) {
  if(asset instanceof T.Texture) {
    const {width=0,height=0}=(asset.image ?? {}) as {width?:number, height?:number}
    return width*height*4*(asset.generateMipmaps ? 4/3 : 1)
  }
  let bytes=asset.index?.array.byteLength ?? 0
  for(const attribute of Object.values(asset.attributes)) bytes+=(attribute as T.BufferAttribute).array.byteLength
  return bytes
}

const tierOf=({model,shader,particles}:Readonly<Graphics>)=>model+'/'+shader+'/'+particles

export class RivalStore {
  /** Cars built, handed out again and dropped. */
  readonly counts = {built:0, reused:0, dropped:0}
  private readonly free:Kept[] = []
  private readonly lent = new Map<StockRival,Kept>()

  constructor(readonly limit:number) {}

  get bytes() {
    const assets=new Set<Asset>()
    let bytes=0
    for(const kept of [...this.free,...this.lent.values()]) for(const asset of kept.assets) {
      if(!assets.has(asset)) bytes+=size(asset)
      assets.add(asset)
    }
    return bytes
  }
  get size() { return this.free.length }
  /** Those that wait for the next race. */
  get waiting() { return this.free.map(({rival})=>rival.car.root) }
  private get tier() { return tierOf(activeGraphics()) }

  // A race returns its cars before the next preset takes effect. Retire
  // those free cars now. A car still being drawn is owned until giveBack.
  keepFor(options:Readonly<Graphics>) {
    const tier=tierOf(options)
    for(let i=this.free.length-1;i>=0;i--) {
      if(this.free[i].tier!==tier) this.drop(this.free.splice(i,1)[0])
    }
  }

  /** Whether a car of this model waits here for the active preset. */
  has(id:Car['id']) {
    const tier=this.tier
    return this.free.some(kept=>kept.tier===tier && kept.rival.id===id)
  }

  /** Whether one is in the books at all. The race on the screen gives its cars back. */
  knows(id:Car['id']) {
    const tier=this.tier
    return [...this.free,...this.lent.values()].some(kept=>kept.tier===tier && kept.rival.id===id)
  }

  /** A waiting car with this seat's plate on it, or nothing. */
  take(id:Car['id'], label:string, style:string) {
    const tier=this.tier
    const fits=(kept:Kept)=>kept.tier===tier && kept.rival.id===id
    let at=this.free.findIndex(kept=>fits(kept) && kept.rival.label===label && kept.rival.style===style)
    if(at<0) at=this.free.findIndex(fits)
    if(at<0) return
    const [kept]=this.free.splice(at,1), {rival}=kept
    if(rival.label!==label || rival.style!==style) {
      rival.repaint(label,style)
      rival.label=label
      rival.style=style
    }
    this.lent.set(rival,kept)
    this.counts.reused++
    return rival
  }

  /** Takes a new car into the books, before any scene has touched it. */
  add(rival:StockRival) {
    const {root}=rival.car, assets=assetsOf(root)
    for(const asset of assets) owners.set(asset,(owners.get(asset) ?? 0)+1)
    this.lent.set(rival,{rival,assets,tier:this.tier,reset:pristine(root),
      bytes:[...assets].reduce((sum,asset)=>sum+size(asset),0)})
    this.counts.built++
    return rival
  }

  /** The race is over. Returns what the scene had hung on the car. */
  giveBack(rival:StockRival) {
    const kept=this.lent.get(rival)
    if(!kept) return []
    this.lent.delete(rival)
    const {root}=rival.car
    root.removeFromParent()
    // The programs and the wrapped shaders belong to the scene that ends.
    const materials=[...materialsOf(root)] as (T.Material&{_listeners?:object})[]
    for(const material of materials) material.dispose()
    // A custom shader may still wait for the next scene (kept-programs.ts). The one who frees it then listens on.
    const heard=materials.map(m=>(m as T.Material) instanceof T.ShaderMaterial ? m._listeners : undefined)
    rival.car.renew?.()
    const added=kept.reset()
    for(const [i,material] of materials.entries()) if(heard[i]) material._listeners=heard[i]
    if(kept.tier!==this.tier) this.drop(kept)
    else {
      this.free.push(kept)
      while(this.free.length>1 && this.bytes>this.limit) this.drop(this.free.shift()!)
    }
    return added
  }

  /** Gives a car up to the scene it is in, which then frees it like any other. */
  abandon(rival:StockRival) {
    const kept=this.lent.get(rival)
    if(!kept) return
    this.lent.delete(rival)
    this.disown(kept)
    this.counts.dropped++
  }

  clear() { for(const kept of this.free.splice(0)) this.drop(kept) }

  private disown({assets}:Kept) {
    return [...assets].filter(asset=>{
      const left=(owners.get(asset) ?? 1)-1
      if(left) owners.set(asset,left)
      else owners.delete(asset)
      return !left
    })
  }
  private drop(kept:Kept) {
    for(const asset of this.disown(kept)) asset.dispose()
    this.counts.dropped++
  }
}

// Room for one of each stock car on High, about 370 MB with mipmaps and most of
// it painted sheets. The eleven of a race are in memory while it runs anyway.
export const stockRivals = new RivalStore(384*2**20)
