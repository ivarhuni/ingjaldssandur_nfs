import * as T from 'three'
import type { SagaMission } from './saga-chapters'
import { dark, steel, Parts, type Point } from './story-machinery-parts'

// The lenses keep their neighbour's colour and mould even when earned out
// of order. Bar of straw, wing diamond, round hoof, star, nut and a drop.
export const lampSets=[
  [0xf2c24b,['mow','rake','bale','wrap']],
  [0x5fc4ff,['heli','plane','haywing','shepherd']],
  [0x59c96b,['sheep','feed','birds','fishing']],
  [0x9d7cff,['christmas','plough','sled','snowmobile']],
  [0xffa31a,['roadworks','rubbish','six','quad']],
  [0xe8452f,['bakery','kubb','bonfire','rally']],
] as const satisfies readonly (readonly [number,readonly SagaMission[]])[]

// Two rows of twelve the driver can count. A repeater along either sill
// gives the garage lens the full chase whichever way the car is facing.
// Real ferrules catch sunlight. Lens, glint and local penumbra share one
// draw. The quad faces out of its socket, never through a panel.
export function lampRails(root:T.Group,parts:Parts,order:readonly SagaMission[],gold:boolean,lift:number) {
  const metal=gold?0xffba39:steel
  const vertices:number[]=[],uv:number[]=[],ids:number[]=[],tints:number[]=[],index:number[]=[]
  const anchors:T.Vector3[]=[]
  function lens(at:Point,side:number,i:number) {
    const [x,y,z]=at, r=side?.044:.049
    const set=lampSets.findIndex(([,jobs])=>(jobs as readonly SagaMission[]).includes(order[i]))
    const c=new T.Color(lampSets[set][0])
    const behind=(d:number):Point=>[x-side*d,y,z-(side?0:d)]
    parts.bar(metal,r*1.15,behind(.025),behind(.009),12)
    parts.bar(0x081021,r*.99,behind(.01),behind(.001),12)
    const off=vertices.length/3
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const w=2.6*r
      vertices.push(x+(side?0:u*w),y+v*w,z-u*w*side)
      uv.push(u*2.6,v*2.6)
      ids.push(i,set)
      tints.push(c.r,c.g,c.b)
    }
    index.push(off,off+1,off+2,off,off+2,off+3)
  }
  for(const s of [-1,1]) {
    parts.box(dark,[.07,.26,1.78],[s*.921,.273,.025],.027)
    parts.bar(metal,.012,[s*.957,.395,-.82],[s*.957,.395,.87])
    parts.bar(metal,.012,[s*.957,.151,-.82],[s*.957,.151,.87])
    // These feet land on the gutters and the outer hatch pillars, clear
    // of the rear wiper. The GT wing has a second blade above the first.
    parts.bar(dark,.038,[s*.53,1.36,1.18],[s*.53,1.67+lift,1.286])
    parts.bar(dark,.034,[s*.606,1.224,1.77],[s*.606,1.282,1.996])
  }
  for(let row=0;row<2;row++) {
    const y=row?1.282:1.662+lift,z=row?2.065:1.34
    parts.box(dark,[1.51,.154,.097],[0,y,z-.069],.034)
    for(const s of [-1,1])parts.box(metal,[1.42,.012,.037],[0,y+s*.071,z-.04],.006)
    for(let j=0;j<12;j++) {
      const i=12*row+j
      const x=(j-5.5)*.12+Math.sign(j-5.5)*.014
      anchors.push(new T.Vector3(x,y,z))
      lens([x,y,z],0,i)
      for(const s of [-1,1])lens([s*.978,.329-row*.112,.025+(j-5.5)*.143],s,i)
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('lamp',new T.Float32BufferAttribute(ids,2))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(tints,3))

  const uniforms={time:{value:0},power:{value:1},count:{value:0}}
  const material=new T.ShaderMaterial({
    name:'Blown glass · six moulds',uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      attribute vec2 lamp;
      attribute vec3 tint;
      varying vec2 face,slot;
      varying vec3 glass;
      void main(){
        face=uv;
        slot=lamp;
        glass=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float time,power,count;
      varying vec2 face,slot;
      varying vec3 glass;
      float mould(vec2 p,float shape){
        vec2 a=abs(p);
        if(shape<.5)return length(vec2(max(a.x-.4,0.),a.y))+.39;
        if(shape<1.5)return a.x+a.y;
        if(shape<2.5)return length(a)*1.12;
        if(shape<3.5)return length(p)+.22-.22*cos(5.*atan(p.x,p.y));
        if(shape<4.5)return max(a.x,a.y)*1.28;
        return length(vec2(p.x*(1.25+.5*p.y),p.y));
      }
      void main(){
        if(slot.x>=count || power<=0.)discard;
        float r=length(face);
        float aa=min(.56,.5*fwidth(r));
        float lens=1.-smoothstep(.81-aa,.88+aa,r);
        float mark=1.-smoothstep(.62-aa,.70+aa,mould(face,slot.y));
        float run=fract(.43*time-slot.x/26.);
        float wake=exp(-10.*run);
        float wave=sin(3.4*time-slot.x*.39);
        vec3 silk=mix(vec3(.07,1.,.5),vec3(.46,.14,1.),.5+.5*wave);
        vec3 dye=mix(glass,silk,.48*step(23.5,count)*(.5+.5*wave));
        float flare=exp(-1.05*r*r)*(.54+.55*wake);
        float spark=exp(-32.*dot(face-vec2(-.2,.38),face-vec2(-.2,.38)));
        vec3 colour=dye*(.77+mark*.58+wake*.56+flare)+vec3(.16*mark+.76*spark+.12*wake);
        float alpha=power*max(lens,flare*(1.-smoothstep(1.6,2.6,r)));
        gl_FragColor=vec4(colour,alpha);
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Sögubíllinn · 24 lamps and sill repeaters'
  mesh.renderOrder=4
  root.add(mesh)
  return {anchors,uniforms}
}
