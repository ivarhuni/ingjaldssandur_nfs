import { activeGraphics } from './graphics'
import * as T from 'three'
import type { CloudDeck } from './cloud-deck'
import { featherRoadShadow } from './shadow-edge'
import { valleyLight } from './valley-light'
import type { Profile } from './profile'
import type { Track } from './types'

// A moving orthographic volume keeps enough resolution for a wing mirror's
// shadow on a door. Snap the light-space centre to whole texels as the car moves.
export class Shadows {
  private direction
  private across
  private rise
  private light
  private readonly valley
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
    renderer.shadowMap.type=T.PCFSoftShadowMap
    this.configure()
    this.prepare(scene)
  }
  prepare(root:T.Object3D) {
    Shadows.prepare(root,this.valley)
  }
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
        }
        m.addEventListener('dispose', () => depth.dispose())
      }
    })
  }
  configure() {
    const enabled=this.settings.quality!=='performance'
    this.renderer.shadowMap.enabled=this.light.castShadow=enabled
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
  follow(point:T.Vector3, radius=34) {
    if(!this.light.castShadow) return
    const {camera,mapSize}=this.light.shadow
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
