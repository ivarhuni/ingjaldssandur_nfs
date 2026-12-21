import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tubeLetters, type Stroke } from './tube-letters'

// The colours of the ten signs of Neonnóttin (story.md 2.3).
export const neon={brekka:0x29ff94,astun:0xffbd39,bales:0xffe49c,saebol:0x5fefff,hall:0xff1741,
  strip:0x5fc4ff,alfadalur:0xffd54a,hraun:0x9d7cff,gudnabud:0xffa31a,warm:0xffd9a0,tail:0xff2418} as const

// Points of light that keep a size on screen, so a farm two kilometres up the
// valley is still a light. One draw; every lamp can move and dim on its own.
export class Glows {
  private readonly centre:T.InstancedBufferAttribute
  private readonly tint:T.InstancedBufferAttribute
  private readonly lamp:T.InstancedBufferAttribute
  readonly mesh:T.Mesh
  private count=0

  constructor(readonly capacity:number,name='Cutscene · glows') {
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,1,2,2,3,0])
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    const dynamic=(size:number)=>new T.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('centre',this.centre=dynamic(3) as T.InstancedBufferAttribute)
    geometry.setAttribute('tint',this.tint=dynamic(3) as T.InstancedBufferAttribute)
    geometry.setAttribute('lamp',this.lamp=dynamic(4) as T.InstancedBufferAttribute)
    geometry.instanceCount=capacity
    this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      vertexShader:`
        attribute vec3 centre,tint;
        attribute vec4 lamp;
        varying vec3 hue;
        varying vec2 corner;
        varying float level,white;
        void main(){
          vec4 p=modelViewMatrix*vec4(centre,1.);
          float depth=max(0.,-p.z);
          float radius=max(lamp.x,depth*lamp.y);
          p.xy+=position.xy*radius;
          p.z+=min(.1,radius*.2);
          gl_Position=projectionMatrix*p;
          hue=tint;
          corner=position.xy;
          level=lamp.z;
          white=lamp.w;
        }`,
      fragmentShader:`
        varying vec3 hue;
        varying vec2 corner;
        varying float level,white;
        void main(){
          float r=length(corner);
          if(r>1.||level<=0.)discard;
          float core=(1.-smoothstep(.05,.17,r))*white;
          float halo=pow(1.-r,3.2);
          gl_FragColor=vec4(mix(hue,vec3(1.),.62*core),(core*.9+halo*(.46+.3*(1.-white)))*level);
          #include <colorspace_fragment>
        }`,
      blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
    }))
    this.mesh.name=name
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=4
  }

  /** size in metres; far is the smallest radius as a share of the distance;
   *  white is how hot the middle burns: 1 a lamp, 0 only colour in the air. */
  add(hex:number,size:number,far=0,x=0,y=0,z=0,power=1,white=1) {
    const i=this.count++
    if(i>=this.capacity)throw new Error('Glows are full')
    const c=new T.Color(hex)
    this.tint.setXYZ(i,c.r,c.g,c.b)
    this.lamp.setXYZW(i,size,far,power,white)
    this.centre.setXYZ(i,x,y,z)
    return i
  }
  move(i:number,p:{x:number,y:number,z:number}) {this.centre.setXYZ(i,p.x,p.y,p.z);this.centre.needsUpdate=true}
  dim(i:number,power:number) {this.lamp.setZ(i,power);this.lamp.needsUpdate=true}
}

/** Lamps far behind a close-up: the discs a fast lens makes of them. */
export function bokeh(points:readonly {x:number,y:number,z:number,size:number,hex:number}[]) {
  const geometry=new T.InstancedBufferGeometry()
  geometry.setIndex([0,1,2,2,3,0])
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  const c=new T.Color()
  geometry.setAttribute('centre',new T.InstancedBufferAttribute(new Float32Array(points.flatMap(p=>[p.x,p.y,p.z,p.size])),4))
  geometry.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(points.flatMap(p=>c.setHex(p.hex).toArray())),3))
  geometry.instanceCount=points.length
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`
      attribute vec4 centre;attribute vec3 tint;uniform float time;varying vec3 hue;varying vec2 corner;varying float level;
      void main(){
        vec4 p=modelViewMatrix*vec4(centre.xyz,1.);
        p.xy+=position.xy*centre.w;
        gl_Position=projectionMatrix*p;
        hue=tint;corner=position.xy;
        level=.82+.18*sin(time*(1.3+fract(centre.x*7.))+centre.z*9.);
      }`,
    fragmentShader:`
      varying vec3 hue;varying vec2 corner;varying float level;
      void main(){
        float r=length(corner);
        float disc=1.-smoothstep(.86,1.,r);
        float rim=smoothstep(.62,.92,r)*disc;
        gl_FragColor=vec4(hue,(disc*.26+rim*.2)*level);
        #include <colorspace_fragment>
      }`,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
  }))
  mesh.name='Cutscene · far lamps'
  mesh.frustumCulled=false
  mesh.renderOrder=2
  return {mesh,frame(t:number){(mesh.material as T.ShaderMaterial).uniforms.time.value=t}}
}

// Soft round puffs: exhaust in the cold, snow off the rear wheels, falling
// flakes. Positions are set from the scene clock, never integrated.
export class Puffs {
  private readonly centre:T.InstancedBufferAttribute
  private readonly look:T.InstancedBufferAttribute
  readonly mesh:T.Mesh
  constructor(readonly capacity:number,hex:number,name:string) {
    const geometry=new T.InstancedBufferGeometry()
    geometry.setIndex([0,1,2,2,3,0])
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
    const dynamic=(size:number)=>new T.InstancedBufferAttribute(new Float32Array(capacity*size),size).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('centre',this.centre=dynamic(3) as T.InstancedBufferAttribute)
    geometry.setAttribute('look',this.look=dynamic(3) as T.InstancedBufferAttribute)
    geometry.instanceCount=capacity
    this.mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(hex)}},
      vertexShader:`
        attribute vec3 centre;
        attribute vec3 look;
        varying vec2 corner;
        varying float level,ice;
        void main(){
          vec4 p=modelViewMatrix*vec4(centre,1.);
          p.xy+=position.xy*look.x;
          gl_Position=projectionMatrix*p;
          corner=position.xy;
          ice=look.z;
          level=look.y*smoothstep(.25,1.2,-p.z);
        }`,
      fragmentShader:`
        uniform vec3 tint;
        varying vec2 corner;
        varying float level,ice;
        void main(){
          float r=dot(corner,corner);
          if(r>1.||level<=0.)discard;
          float edge=mix((1.-r)*(1.-r),1.-smoothstep(.25,1.,r),ice);
          gl_FragColor=vec4(mix(tint,vec3(1.),ice),level*edge);
          #include <colorspace_fragment>
        }`,
      transparent:true,depthWrite:false,toneMapped:false,
    }))
    this.mesh.name=name
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=3
  }
  set(i:number,x:number,y:number,z:number,size:number,level:number,ice=0) {
    this.centre.setXYZ(i,x,y,z)
    this.look.setXYZ(i,size,level,ice)
  }
  commit(count=this.capacity) {
    ;(this.mesh.geometry as T.InstancedBufferGeometry).instanceCount=count
    if(count)this.centre.needsUpdate=this.look.needsUpdate=true
  }
}

// A sign is bent glass: a bright core and a soft sleeve of colour around it,
// from the same geometry. At most 600 triangles for the core (story.md 7.11).
export function neonSign(strokes:readonly Stroke[],hex:number,radius=.04,sleeve=3.4) {
  const parts:T.BufferGeometry[]=[]
  const up=new T.Vector3(0,1,0)
  for(const stroke of strokes)for(let i=0;i+1<stroke.length;i++) {
    const a=new T.Vector3(stroke[i][0],stroke[i][1],0),b=new T.Vector3(stroke[i+1][0],stroke[i+1][1],0)
    const axis=b.clone().sub(a),length=axis.length()
    parts.push(new T.CylinderGeometry(radius,radius,length+radius,6,1,true)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize())).translate((a.x+b.x)/2,(a.y+b.y)/2,0))
  }
  const geometry=mergeGeometries(parts)
  const root=new T.Group()
  const hue=new T.Color(hex)
  const level={value:1}
  const uniforms={hue:{value:hue},level,radius:{value:radius*(sleeve-1)}}
  const core=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,toneMapped:false,
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 hue;uniform float level;
      void main(){gl_FragColor=vec4(mix(hue*.05+vec3(.02),mix(hue*1.15,vec3(1.),.3),level),1.);
      #include <colorspace_fragment>
      }`,
  }))
  const glow=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms,toneMapped:false,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float radius;varying vec3 n,v;
      void main(){vec4 p=modelViewMatrix*vec4(position+normal*radius,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform vec3 hue;uniform float level;varying vec3 n,v;
      void main(){float f=max(0.,dot(normalize(n),normalize(v)));gl_FragColor=vec4(hue,pow(f,1.7)*.8*level);
      #include <colorspace_fragment>
      }`,
  }))
  glow.renderOrder=3
  root.add(core,glow)
  return {root,set level(v:number){level.value=v},get level(){return level.value}}
}

/** One sign per letter, so a lazy one can blink by itself. */
export function neonWord(text:string,height:number,hex:number,radius:number,gap=1.35) {
  const root=new T.Group(), k=height/6, step=(4+gap)*k
  const signs=[...text].map((letter,i)=>{
    const strokes=tubeLetters[letter]
    if(!strokes)throw new Error('No neon for '+letter)
    const sign=neonSign(strokes.map(s=>s.map(([x,y]):[number,number]=>[(x-2)*k,(y-3)*k])),hex,radius)
    sign.root.position.x=(i-(text.length-1)/2)*step
    root.add(sign.root)
    return sign
  })
  return {root,signs,width:step*text.length}
}

const arc=(cx:number,cy:number,r:number,from:number,to:number,n:number):[number,number][]=>
  Array.from({length:n+1},(_,i)=>{
    const a=(from+(to-from)*i/n)*Math.PI/180
    return [cx+Math.cos(a)*r,cy+Math.sin(a)*r]
  })
// The other nine, one picture each, in a box about two units wide.
export const pictures={
  roof:[[[-1.1,.1],[0,1],[1.1,.1]],[[-.8,.3],[-.8,-.8],[.8,-.8],[.8,.3]],[[-.2,-.8],[-.2,-.2],[.2,-.2],[.2,-.8]]],
  wrench:[arc(.62,.62,.42,10,-260,9),[[.3,.36],[-.7,-.64]],arc(-.8,-.76,.2,0,360,7)],
  bale:[arc(0,0,.95,0,360,14),arc(.05,0,.6,-20,300,10),arc(.1,.05,.28,0,270,6)],
  wave:[[...arc(-.9,-.5,.35,180,0,5),...arc(-.2,-.5,.35,180,0,5),...arc(.5,-.5,.35,180,0,5)],
    [[-.35,-.1],[-.35,.45],[0,.8],[.35,.45],[.35,-.1]],[[0,.8],[0,1.25]],[[-.16,1.08],[.16,1.08]]],
  chevrons:[[[-.9,-.5],[-.3,0],[-.9,.5]],[[-.3,-.5],[.3,0],[-.3,.5]],[[.3,-.5],[.9,0],[.3,.5]]],
  door:[[[-.6,-.9],[-.6,.2],...arc(0,.2,.6,180,0,8),[.6,-.9]],arc(.25,-.25,.09,0,360,5)],
  flake:[0,60,120].map(a=>{
    const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180)
    return [[-c,-s],[c,s]] as [number,number][]
  }).concat([0,60,120,180,240,300].map(a=>{
    const at=(r:number,d:number):[number,number]=>{const b=(a+d)*Math.PI/180;return [Math.cos(b)*r,Math.sin(b)*r]}
    return [at(.85,20),at(.55,0),at(.85,-20)]
  })),
  // A round lamp with eight short rays.
  beacon:[arc(0,0,.46,0,360,10),...[0,1,2,3,4,5,6,7].map(i=>{
    const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a)
    return [[c*.68,s*.68],[c*1.05,s*1.05]] as [number,number][]
  })],
} satisfies Record<string,readonly Stroke[]>
