import * as T from 'three'

// The photograph from the highest point: what stood on the screen in that very
// moment, on paper. It falls into the picture like a leaf, lies down with its
// corner bent, and the medal of the mission is stuck on it.

/** Width and height of the picture, the paper round it, and more of it below, in the theatre's own metres. */
export const print={w:1.36,h:1.02,rim:.065,foot:.17} as const
const {smoothstep,lerp,clamp}=T.MathUtils
/** Where it lies before the lens: across, of half the width of the picture; up, and its size, in the theatre's metres; and half the height of the picture there. */
export const lay={x:-.565,y:.20,size:.92,half:1.456,turn:-.075} as const
/** The lower edge of the paper over a place of the picture, or nothing where there is no paper: across and up from the middle, -1 to 1. */
export function edge(x:number,aspect:number):number|undefined {
  const size=lay.size*clamp(aspect/1.6,.6,1.05), off=(x-lay.x)*lay.half*aspect
  return Math.abs(off)<(print.w/2+print.rim)*size?(lay.y-(print.h/2+print.foot)*size+off*lay.turn)/lay.half:undefined
}
/** Seconds it falls. */
export const falls=.86

export class Photo {
  readonly root=new T.Group()
  /** Where the medal is stuck: its top right corner. */
  readonly corner=new T.Group()
  private taken?:T.FramebufferTexture
  private readonly paper:T.ShaderMaterial
  private readonly size=new T.Vector2()
  private age=-1
  /** A small picture of it for the album, while there is one. */
  small?:string
  constructor() {
    const w=print.w+2*print.rim, h=print.h+print.rim+print.foot, g=new T.PlaneGeometry(w,h,24,18)
    g.translate(0,(print.rim-print.foot)/2,0)
    this.paper=new T.ShaderMaterial({name:'Photograph',transparent:true,toneMapped:false,side:T.DoubleSide,
      uniforms:{taken:{value:null},crop:{value:new T.Vector4(0,0,1,1)},bend:{value:0},there:{value:0}},
      vertexShader:/* glsl */`uniform float bend; varying vec2 at; varying float lit;
        void main() {
          at = position.xy;
          vec3 p = position;
          // The paper is curled as it falls, and one corner never lies down.
          float c = max(0.,p.x*.55 - p.y*.8 - .62), roll = p.x*1.1 + p.y*.5;
          p.z += bend*.16*sin(roll*2.4 + 1.) + .55*c*c + .02*(1. - bend)*p.x*p.x;
          lit = 1. + .10*bend*cos(roll*2.4 + 1.) - .5*c;
          gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:/* glsl */`uniform sampler2D taken; uniform vec4 crop; uniform float there; varying vec2 at; varying float lit;
        void main() {
          vec2 u = at/vec2(${print.w.toFixed(3)},${print.h.toFixed(3)}) + .5;
          vec3 paper = vec3(.985,.968,.925);
          vec2 e = min(u,1. - u)*vec2(${print.w.toFixed(3)},${print.h.toFixed(3)}), w = fwidth(at);
          float inside = smoothstep(-w.x,w.x,min(e.x,e.y));
          vec3 c = mix(vec3(.72,.80,.86),texture2D(taken,crop.xy + clamp(u,0.,1.)*crop.zw).rgb,there);
          // A thin shade where the picture lies in its frame.
          c *= .90 + .10*smoothstep(0.,.02,min(e.x,e.y));
          c = mix(paper,c,inside)*lit;
          // On the back it is only paper.
          if (!gl_FrontFacing) c = paper*.93*lit;
          gl_FragColor = vec4(c,1.);
        }`})
    const sheet=new T.Mesh(g,this.paper), shade=new T.Mesh(new T.PlaneGeometry(w*1.32,h*1.34),new T.ShaderMaterial({name:'Photograph: shade',transparent:true,depthWrite:false,toneMapped:false,uniforms:{power:{value:0}},
      vertexShader:'varying vec2 at; void main() { at = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:'uniform float power; varying vec2 at; void main() { vec2 d = max(vec2(0.),abs(at) - .60)/.40; gl_FragColor = vec4(0.,0.,0.,power*.42*pow(max(0.,1. - length(d)),2.)); }'}))
    sheet.name='Photograph'
    shade.name='Photograph: shade'
    shade.position.set(.05,-.10,-.10)
    shade.renderOrder=-1
    this.shade=shade.material as T.ShaderMaterial
    this.corner.position.set(print.w/2-.02,print.h/2-.02,.10)
    this.root.add(shade,sheet,this.corner)
    this.root.visible=false
  }
  private readonly shade:T.ShaderMaterial
  /** The canvas as it is now. x and y: the middle of what must be on it, 0 to 1 both ways from the bottom left; part: how much of the height of the screen goes on it. False where nothing was drawn: then there is no picture yet, and it is asked for again. */
  take(r:T.WebGLRenderer,x=.5,y=.5,part=1) {
    r.getDrawingBufferSize(this.size)
    const {x:wide,y:high}=this.size
    // As much of its width as the paper has room for.
    const share=Math.min(1,part*print.w/print.h*high/wide), tall=Math.min(1,share*wide/high*print.h/print.w)
    crop.set(T.MathUtils.clamp(x-share/2,0,1-share),T.MathUtils.clamp(y-tall/2,0,1-tall),share,tall)
    const small=smallOf(r.domElement,crop)
    if(small==='empty')return false
    if(this.taken&&(this.taken.image.width!==wide||this.taken.image.height!==high)) {this.taken.dispose();this.taken=undefined}
    if(!this.taken) {
      this.taken=new T.FramebufferTexture(wide,high)
      this.taken.minFilter=this.taken.magFilter=T.LinearFilter
      this.taken.generateMipmaps=false
    }
    r.copyFramebufferToTexture(this.taken)
    this.crop.copy(crop)
    this.paper.uniforms.taken.value=this.taken
    this.paper.uniforms.there.value=1
    this.small=small
    return true
  }
  /** What of the screen is on it: left, bottom, width and height, 0 to 1. */
  get crop() {return this.paper.uniforms.crop.value as T.Vector4}
  get has() {return this.paper.uniforms.there.value===1}
  /** Let it fall. */
  drop() {this.age=0;this.root.visible=true}
  get lies() {return this.age>=falls}
  /** x, y and size: where it comes to lie, before the lens. */
  frame(dt:number,x:number,y:number,size:number) {
    if(this.age<0)return
    this.age+=dt
    const u=Math.min(1,this.age/falls), left=1-u, sway=Math.sin(u*9.5)*left, e=1-left**2.2, tap=Math.exp(-Math.max(0,this.age-falls)*9)*Math.sin(Math.max(0,this.age-falls)*34)
    this.root.position.set(x+sway*.55,lerp(2.6,y,e),.5*left)
    this.root.rotation.set(-.9*left+.35*Math.cos(u*9.5)*left+.03*tap,.5*sway,lay.turn+.55*sway*left+.02*tap,'YXZ')
    this.root.scale.setScalar(size*(1+.35*left))
    this.paper.uniforms.bend.value=left
    this.shade.uniforms.power.value=smoothstep(u,.55,1)
  }
  /** Away with it, and the next one is another picture. */
  hide() {this.age=-1;this.root.visible=false;this.paper.uniforms.there.value=0}
  dispose() {
    this.taken?.dispose()
    this.root.traverse(o=>{if(o instanceof T.Mesh) {o.geometry.dispose();(o.material as T.Material).dispose()}})
  }
}

const crop=new T.Vector4()
/** Whether nothing at all is on it: the darkest winter night has its stars and two faces, a canvas that nobody has drawn on has one colour. Four bytes a point, red first. */
export function empty(points:ArrayLike<number>) {
  let top=0, most=0
  for(let k=0;k<3;k++) {
    let low=255, high=0
    for(let i=k;i<points.length;i+=4) {const v=points[i];if(v<low)low=v;if(v>high)high=v}
    top=Math.max(top,high)
    most=Math.max(most,high-low)
  }
  return top<20||most<6
}
/** The same picture, no wider than a hand on the shelf: a few kilobytes. Asked for in the frame that drew it, before the canvas is empty again. */
export const albumWide=224
function smallOf(from:HTMLCanvasElement,{x,y,z,w}:T.Vector4):string|undefined|'empty' {
  try {
    const c=document.createElement('canvas'), g=c.getContext('2d')
    c.width=albumWide
    c.height=Math.round(albumWide*print.h/print.w)
    if(!g)return
    g.imageSmoothingQuality='high'
    // Counted from the bottom on the card, from the top here.
    g.drawImage(from,x*from.width,(1-y-w)*from.height,z*from.width,w*from.height,0,0,c.width,c.height)
    if(empty(g.getImageData(0,0,c.width,c.height).data))return 'empty'
    const text=c.toDataURL('image/jpeg',.64)
    return text.startsWith('data:image/jpeg')?text:undefined
  } catch {return}
}
