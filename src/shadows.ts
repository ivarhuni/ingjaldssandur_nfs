import { activeGraphics, type Tier } from './graphics'
import * as T from 'three'
import type { CloudDeck } from './cloud-deck'
import { materialsOf } from './pristine'
import { featherRoadShadow } from './shadow-edge'
import { undress, valleyLight } from './valley-light'
import type { Profile } from './profile'
import type { Track } from './types'

// The race window around a point ahead of the car. High spends its larger
// map on reach, because at speed the close window's edge shows on every
// straight and buildings ahead pop into shadow. Its 2.73 cm texels need a
// little more bias than the close window's 1.66 cm on the same map.
const closeWindow = Object.freeze({ahead:11, radius:34, normalBias:.04})
const reachWindow = Object.freeze({ahead:20, radius:56, normalBias:.058})

// Only the map-clearing hook installed here is equivalent to the default
// depth pass. A model can supply its own vertex animation or shadow hook.
const opaqueDepth = new WeakMap<T.Material, T.Object3D['onBeforeShadow']>()
export function plainDepth(mesh:T.Mesh) {
  if(mesh.customDistanceMaterial || mesh.onAfterShadow!==T.Object3D.prototype.onAfterShadow) return false
  const depth=mesh.customDepthMaterial
  if(!depth) return mesh.onBeforeShadow===T.Object3D.prototype.onBeforeShadow
  return opaqueDepth.get(depth)===mesh.onBeforeShadow && depth.onBeforeCompile===T.Material.prototype.onBeforeCompile
}

// A moving orthographic volume keeps enough resolution for a wing mirror's
// shadow on a door. Snap the light-space centre to whole texels as the car moves.
export class Shadows {
  private direction
  private across
  private rise
  private light
  private readonly valley
  static raceWindow(tier:Tier) {
    return tier==='high' ? reachWindow : closeWindow
  }
  constructor(private renderer:T.WebGLRenderer, scene:T.Scene, private settings:Profile, sky=settings.light,
              track?:Track, clouds?:CloudDeck) {
    this.valley=track && valleyLight(track, sky, clouds)
    const light=this.light=scene.children.find(o=>o instanceof T.DirectionalLight)!
    this.direction=light.position.clone().normalize()
    this.across=this.direction.clone().cross(new T.Vector3(0,1,0)).normalize()
    this.rise=this.across.clone().cross(this.direction).normalize()
    scene.add(light.target)
    const shadows=light.shadow
    shadows.bias=-.000125
    shadows.normalBias=.04
    shadows.intensity=sky==='rain'?.46:sky==='aurora'?.62:.96
    this.configure()
    this.prepare(scene)
  }
  prepare(root:T.Object3D) {
    Shadows.prepare(root,this.valley)
    // Rain and the northern lights have no sun to screen. A paint every scene
    // shares must not go on wearing the last valley's.
    if(!this.valley) for(const material of materialsOf(root)) undress(material)
  }
  /** The race is over and takes these along. They may return for the next one. With polled, the driver is still linking them. */
  release(root:T.Object3D, polled=false) { this.valley?.forget(materialsOf(root),polled) }
  /** The scene itself is gone. */
  dispose() { this.valley?.dispose() }
  // A scene can arrive in stages. Configure a receiving surface before
  // its first compile, then pick up remaining casters once assembled.
  static prepare(root:T.Object3D, valley?:ReturnType<typeof valleyLight>) {
    root.traverse(node=>{
      if(!(node instanceof T.Mesh) || Array.isArray(node.material)) return
      const m=node.material
      if(m.transparent) return
      // Custom ground shaders sample the light directly. Do not redraw the DEM
      // or the entire ribbon of tarmac into the shadow map.
      if(m instanceof T.MeshStandardMaterial || m instanceof T.MeshLambertMaterial) {
        node.receiveShadow=true
        const road = node.geometry.hasAttribute('road')
        node.castShadow=!road
        if (road) featherRoadShadow(m)
      }
      valley?.fit(m)
      if(m instanceof T.MeshBasicMaterial && m.side===T.DoubleSide && m.map) node.castShadow=true
      // Surface-mounted detailing shares the silhouette of the shell. Keep
      // the visible material and lighting without repeating its draw here.
      if(m.userData.castShadow===false) node.castShadow=false
      // Keep the shared depth pass free of retired colour maps. Three
      // copies even an opaque caster’s map to its depth material, whose
      // sampler can survive a cut to a new tour stop with no texture.
      if(node.castShadow && m.map && !m.alphaTest && !node.customDepthMaterial) {
        const depth = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
        node.customDepthMaterial = depth
        // Three copies the colour map just before each shadow draw. Opaque
        // faces can share the plain depth program even with textured paint.
        if(!m.alphaToCoverage && node.onBeforeShadow===T.Object3D.prototype.onBeforeShadow) {
          node.onBeforeShadow=()=>{ if(!depth.alphaTest) depth.map=null }
          opaqueDepth.set(depth,node.onBeforeShadow)
        }
        m.addEventListener('dispose', () => depth.dispose())
      }
    })
  }
  configure() {
    const enabled=this.settings.quality!=='performance'
    this.renderer.shadowMap.enabled=this.light.castShadow=enabled
    // Part of every program's text. Set here, because a landscape built ahead
    // leaves the renderer as it found it.
    this.renderer.shadowMap.type=T.PCFSoftShadowMap
    const s=this.light.shadow
    // Like water and gravel, take the shader detail from the event's snapshot.
    // A change while paused waits for the next event instead of a new map.
    const tier = activeGraphics().shader
    const size = Math.min(this.renderer.capabilities?.maxTextureSize ?? 4096,
      tier==='high' ? 4096 : tier==='medium' ? 2048 : 1024)
    if(s.map && size!==s.mapSize.x) {
      s.dispose()
      s.map=null
    }
    s.mapSize.set(size,size)
  }
  follow(point:T.Vector3, radius=34, normalBias=.04) {
    if(!this.light.castShadow) return
    const shadow=this.light.shadow, {camera,mapSize}=shadow
    // Set every call, so a view that shares the race radius never keeps its bias.
    shadow.normalBias=normalBias
    if(camera.right!==radius) {
      Object.assign(camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.5,far:380})
      camera.updateProjectionMatrix()
    }
    const grid=radius*2/mapSize.x
    const aim=this.light.target.position.copy(point)
    for(const axis of [this.across,this.rise]) {
      const height=point.dot(axis)
      aim.addScaledVector(axis,Math.round(height/grid)*grid-height)
    }
    this.light.position.copy(aim).addScaledVector(this.direction,190)
  }
}
