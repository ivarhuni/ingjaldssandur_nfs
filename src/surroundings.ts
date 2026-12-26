import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { activeGraphics } from './graphics'
import { transferGLSL } from './hdr'
import { halves, worldDrawing } from './light-formats'
import { dispose } from './scene-assets'
import { drawOnly } from './frame-list'
import { paintsFor } from './paint-ground'
import { PaintList } from './paint-list'

// What stands round a car, for its lacquer to mirror (lacquer.ts). The world
// is drawn into a small cube with the programs of the main picture, so it
// links nothing new: all six sides at once in the garage and wherever a car
// has just been put, then one side a frame while it drives. At speed nobody
// can tell that a door shows the road of five frames ago. Outdoors only what
// a door can show goes into it (paint-list.ts).

// One side at a time is drawn on a plate made like the main picture, with its
// samples and its depth, and then laid into the cube. Drawn straight into the
// cube, which can have no samples, every material in the valley would need a
// second Metal pipeline: 8 of the 20 seconds a first race waited for them.
// The flag selects the display's own transfer curve, as in multisample.ts.
class Plate extends T.WebGLRenderTarget {
  readonly isXRRenderTarget = true
}
const layIn = () => new FullScreenQuad(new T.ShaderMaterial({ name:'A side of the surroundings', depthTest:false, depthWrite:false, toneMapped:false, blending:T.NoBlending,
  uniforms:{ plate:{value:null} },
  vertexShader:'void main() { gl_Position = vec4(position.xy,0.,1.); }',
  fragmentShader:'uniform sampler2D plate; void main() { gl_FragColor = texelFetch(plate,ivec2(gl_FragCoord.xy),0); }' }))

// Shared by all lacquer. A car a little further off mirrors the same road.
export const surround = {
  surround:{value:null as T.CubeTexture|null},
  /** The eye of the cube, and the height of the ground below it. */
  surroundAt:{value:new T.Vector4()},
  /** Half the width and length of the room it stands in, its height and its turn. All 0 outdoors. */
  surroundRoom:{value:new T.Vector4()},
  /** 1 while there is a cube to look at. */
  surroundOn:{value:0},
}
export const surroundImage = /* glsl */`
  uniform samplerCube surround;
  uniform vec4 surroundAt, surroundRoom;
  uniform float surroundOn;
  // The light that comes from ray, for a place on the car.
  vec3 surroundLight(vec3 point, vec3 ray, float blur) {
    vec3 from = point - surroundAt.xyz;
    if (surroundRoom.x > 0.) {
      // Indoors: the spot where it meets a wall, the ceiling or the floor.
      float c = cos(surroundRoom.w), s = sin(surroundRoom.w);
      mat2 turn = mat2(c,s,-s,c);
      vec2 p = turn * point.xz, r = turn * ray.xz;
      vec2 walls = (surroundRoom.xy - sign(r) * p) / max(abs(r),vec2(.0001));
      float level = (ray.y > 0. ? surroundRoom.z - point.y : point.y) / max(abs(ray.y),.0001);
      ray = from + ray * max(.05,min(level,min(walls.x,walls.y)));
    } else if (ray.y < 0.) {
      // Outdoors only the road is near.
      ray = from + ray * clamp((point.y - surroundAt.w) / max(-ray.y,.0001),.1,400.);
    }
    // The cube holds the picture as the display would show it (src/hdr.ts).
    vec3 seen = max(textureCube(surround,ray,blur).rgb,0.);
    seen = mix(pow(seen * .9478672986 + .0521327014,vec3(2.4)),seen * .0773993808,vec3(lessThanEqual(seen,vec3(.04045))));
    return min(seen,24.) / toneMappingExposure;
  }
`
/** A room to stand in: half its width and length, its height and its turn, where its image is taken, and lamps that only its image sees. */
export interface Room { box:T.Vector4, eye:T.Vector3, lamps:()=>T.Object3D, unseen?:readonly T.Object3D[] }
// The walls of workshop.ts.
const hall = new T.Vector4(4.88,7.14,3.745,.57), centre = new T.Vector3(0,1.05,0), workshop:Room = { box:hall, eye:centre, lamps:()=>softboxes() }

// A car in a picture is lit with things that stay out of the picture. These
// hang in the workshop only while its cube is drawn: two long tubes below the
// real ones, a wide cloth over the car and a soft band of light on each wall.
function softboxes() {
  const group = new T.Group(), material = new T.MeshBasicMaterial({ vertexColors:true, side:T.DoubleSide, transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false })
  group.rotation.y = hall.w
  const panel = (across:number, long:number, light:number, soft:number, place:(o:T.Mesh)=>void) => {
    const geometry = new T.PlaneGeometry(across,long,12,24), {position:p} = geometry.attributes, colours = new Float32Array(p.count*3)
    for(let i=0;i<p.count;i++) {
      const edge = T.MathUtils.smoothstep(1-Math.abs(p.getX(i))*2/across,0,soft)*T.MathUtils.smoothstep(1-Math.abs(p.getY(i))*2/long,0,soft)
      colours.set([light*edge*.90,light*edge*.96,light*edge],i*3)
    }
    geometry.setAttribute('color',new T.BufferAttribute(colours,3))
    const mesh = new T.Mesh(geometry,material)
    place(mesh)
    group.add(mesh)
  }
  const halfPi = Math.PI/2
  for(const s of [-1,1]) panel(.46,7.6,7,.2,o=>{ o.position.set(s*2.78,3.60,0); o.rotation.x = halfPi })
  panel(3.1,8.4,1.05,.8,o=>{ o.position.set(0,3.64,0); o.rotation.x = halfPi })
  for(let i=0;i<4;i++) panel(i%2 ? 13 : 8.8,1.5,2.4,1,o=>{
    const turn = i*halfPi, out = i%2 ? 4.72 : 6.98
    o.position.set(Math.sin(turn)*out,2.05,Math.cos(turn)*out)
    o.rotation.y = turn
  })
  return group
}

// The same room for everything on the car that is rougher than a mirror.
function roomLight(renderer:T.WebGLRenderer,cube:T.CubeTexture) {
  const material = new T.ShaderMaterial({ name:'Workshop vehicle lighting', side:T.BackSide, depthWrite:false, depthTest:false, toneMapped:false,
    uniforms:{ seen:{value:cube}, exposure:{value:renderer.toneMappingExposure} },
    vertexShader:`varying vec3 ray;
      void main() { ray = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader:`varying vec3 ray;
      uniform samplerCube seen;
      uniform float exposure;
      ${transferGLSL}
      void main() { gl_FragColor = vec4(min(toLight(textureCube(seen,ray,1.).rgb),24.) / exposure,1.); }` })
  const backdrop = new T.Scene(), generator = new T.PMREMGenerator(renderer)
  backdrop.add(new T.Mesh(new T.BoxGeometry(2,2,2),material))
  try {
    return generator.fromScene(backdrop,0,.1,5,{size:256})
  } finally {
    generator.dispose()
    dispose(backdrop)
  }
}

const all = [0,1,2,3,4,5] as const
// The road underfoot changes least, and the sky only turns.
const turns = [0,1,4,5,2,0,1,4,5,3] as const

export class Surroundings {
  private cube?:T.WebGLCubeRenderTarget
  private plate?:Plate
  private lay?:FullScreenQuad
  private probe?:T.CubeCamera
  private scene?:T.Scene
  private light?:T.WebGLRenderTarget
  private was?:T.Texture
  private lit?:T.Object3D
  private step = 0
  private readonly last = new T.Vector3()
  private readonly at = new T.Vector4()
  private readonly eye = new T.Vector3()
  private readonly room = new T.Vector4()
  private readonly list = new PaintList()

  constructor(private readonly renderer:T.WebGLRenderer) {}

  /** Only High draws the world for its paint, and only where the light of it can be kept. */
  static get live() { return typeof document!=='undefined' && halves && activeGraphics().shader==='high' }

  private open(size:number) {
    if(this.cube?.width===size) return
    this.close()
    this.cube = new T.WebGLCubeRenderTarget(size,{ type:T.HalfFloatType, format:T.RGBAFormat, internalFormat:'RGBA16F', colorSpace:T.SRGBColorSpace,
      depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter })
    this.cube.texture.name = 'What stands round the car'
    this.probe = new T.CubeCamera(.2,2600,this.cube)
    this.probe.coordinateSystem = this.renderer.coordinateSystem
    this.probe.updateCoordinateSystem()
  }

  private like(size:number) {
    const {samples,stencil} = worldDrawing, was = this.plate
    if(was?.width===size && was.samples===samples && was.stencilBuffer===stencil) return was
    was?.dispose()
    const plate = this.plate = new Plate(size,size,{ samples, type:T.HalfFloatType, format:T.RGBAFormat, internalFormat:'RGBA16F', colorSpace:T.SRGBColorSpace,
      stencilBuffer:stencil, resolveDepthBuffer:false, resolveStencilBuffer:false, minFilter:T.NearestFilter, magFilter:T.NearestFilter })
    plate.texture.name = 'A side of what stands round the car'
    return plate
  }

  private draw(scene:T.Scene,sides:readonly number[],hidden:readonly T.Object3D[],short = false,corner = false,spare = .4) {
    const plate = this.like(this.cube!.width), lay = this.lay ??= layIn()
    if(corner) plate.scissor.set(0,0,1,1)
    plate.scissorTest = corner
    ;(lay.material as T.ShaderMaterial).uniforms.plate.value = plate.texture
    const r = this.renderer, {shadowMap} = r, {autoUpdate,needsUpdate} = shadowMap, {autoClear} = r, {autoReset} = r.info
    const before = r.getRenderTarget(), {texture} = this.cube!, shown = hidden.map(o=>o.visible)
    this.probe!.position.set(this.at.x,this.at.y,this.at.z)
    this.probe!.updateMatrixWorld()
    for(const o of hidden) o.visible = false
    shadowMap.autoUpdate = shadowMap.needsUpdate = r.info.autoReset = false
    r.autoClear = true
    // Paint in the picture must not mirror the picture it is being drawn into.
    surround.surround.value = null
    surround.surroundOn.value = 0
    try {
      for(const [i,side] of sides.entries()) {
        // The smaller copies are made once, after the last side.
        texture.generateMipmaps = i===sides.length-1
        r.setRenderTarget(plate)
        const lens = this.probe!.children[side] as T.PerspectiveCamera
        if(short) try {
          drawOnly(scene,this.list.gather(scene,lens,this.eye.copy(this.probe!.position),spare/sides.length),()=>r.render(scene,lens))
        } finally { this.list.done() }
        else r.render(scene,lens)
        r.setRenderTarget(this.cube!,side)
        lay.render(r)
      }
    } finally {
      texture.generateMipmaps = true
      r.setRenderTarget(before)
      r.autoClear = autoClear
      r.info.autoReset = autoReset
      shadowMap.autoUpdate = autoUpdate
      shadowMap.needsUpdate = needsUpdate
      hidden.forEach((o,i)=>{ o.visible = shown[i] })
      this.show()
    }
  }

  /** Behind the loading screen, with the whole grid revealed: one clipped side,
   *  for whatever only the paint's lens is the first to draw. Leave scene and
   *  step alone: the first live reflection still has to fill all six sides. */
  prime(scene:T.Scene,eye:T.Vector3) {
    this.open(256)
    this.at.set(eye.x,eye.y,eye.z,eye.y)
    this.draw(scene,[0],[],false,true)
    // The ground of the short list hangs in no scene: this is its first draw.
    if(scene.children.some(paintsFor)) this.draw(scene,[0],[],true,true)
  }

  /** A car in the workshop. The room is seen once and in full: nothing in it moves but the car. */
  stand(scene:T.Scene,car:T.Object3D,{box,eye,lamps,unseen = []}:Room = workshop) {
    if(this.scene!==scene) {
      this.open(512)
      this.scene = scene
      this.at.set(eye.x,eye.y,eye.z,0)
      this.room.copy(box)
      const boxes = lamps()
      scene.add(boxes)
      try {
        this.draw(scene,all,[car,...unseen])
      } finally {
        dispose(boxes)
      }
      this.was = this.light?.texture
      this.light?.dispose()
      this.light = roomLight(this.renderer,this.cube!.texture)
    }
    if(this.lit===car) return
    this.lit = car
    car.traverse(o=>{
      const m = o instanceof T.Mesh ? o.material : undefined
      if(!(m instanceof T.MeshStandardMaterial) || m.envMap && m.envMap!==this.was) return
      m.envMap = this.light!.texture
      m.needsUpdate = true
    })
  }

  /** The room has changed: look at it again. */
  again() { this.scene = this.lit = undefined }

  /** The road round a car whose wheels stand at. From far off its first look will do. spare: see PaintList.gather, for all the sides of it together. */
  follow(scene:T.Scene,at:T.Vector3,hidden:readonly T.Object3D[],near = true,spare?:number) {
    if(!near && this.scene===scene) return this.show()
    this.open(256)
    const put = this.scene!==scene || this.last.distanceToSquared(at)>400
    this.scene = scene
    this.last.copy(at)
    this.at.set(at.x,at.y+.95,at.z,at.y)
    this.room.setScalar(0)
    this.draw(scene,put ? all : [turns[this.step++%turns.length]],hidden,true,false,spare)
  }

  /** From here on the paint mirrors this cube. */
  show() {
    if(!this.cube || !this.scene) return
    surround.surround.value = this.cube.texture
    surround.surroundOn.value = 1
    surround.surroundAt.value.copy(this.at)
    surround.surroundRoom.value.copy(this.room)
  }

  /** What it shows has gone. */
  close() {
    if(surround.surround.value===this.cube?.texture) {
      surround.surround.value = null
      surround.surroundOn.value = 0
    }
    this.cube?.dispose()
    this.plate?.dispose()
    this.light?.dispose()
    this.list.clear()
    this.cube = this.plate = this.probe = this.scene = this.light = this.lit = undefined
  }
}
