// Álfadalur at Bolaflöt. The store's survival is documented. The shape of
// the entrance, stonework, turf and ventilation are art direction. See
// docs/farm-reference.md. Local +Z faces east down the slope.
import { fastNormals } from './fast-normals'
import * as T from 'three'
import { ranged } from './descent-scenery'
import type { Frame } from './farm-kit'
import type { terrainFor } from './terrain-height'
import { surfaceTexture } from './terrain-material'

type Land = ReturnType<typeof terrainFor>
type XYZ = [number,number,number]
const { smoothstep } = T.MathUtils
const edge = 4.58

function bank(p:Frame, grain?:T.Texture) {
  let seed = 8432
  const rand = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const positions:number[] = [], colors:number[] = [], uv:number[] = [], indices:number[] = []
  const tint = new T.Color()
  function point([x,y,z]:XYZ, hex:number, value:number, u=x+.27*z, v=y-.57*z) {
    const i = positions.length/3
    positions.push(x,y,z)
    colors.push(...tint.setHex(hex).multiplyScalar(value).toArray())
    uv.push(u,v)
    return i
  }
  function quad(a:number,b:number,c:number,d:number) {
    indices.push(a,b,c,c,d,a)
  }
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  const ground = (x:number,z:number) => p.kit.height(p.origin.x+c*x+s*z,p.origin.z-s*x+c*z)-p.origin.y
  // Loft the turf from the cut at the portal into the pasture behind.
  // Variable section lengths round the ends and leave the uphill edge buried.
  const toe = (x:number) => 2.61 - 1.63 * smoothstep(Math.abs(x),1.41,4.6) + .047*Math.sin(x*7.1)
  const heel = (x:number) => -5.17 + .098*x*x + .13*Math.sin(x*3.2)
  function surface(x:number,z:number) {
    const a = Math.abs(x+.16*Math.sin(1.27*z)*smoothstep(2-z,0,3))
    const soil = ground(x,z)-.16
    const ridge = 2.74+.14*Math.cos(z*1.23)
    const front = 2.84-.371*a
    const y = T.MathUtils.lerp(ridge,front,smoothstep(z,-1.86,2.33))
    const rough = .038*Math.sin(5*x+z)*Math.cos(z*4.14)+.025*Math.cos(2*x-7.4*z)
    const slope = 1-smoothstep(a,1.28+.8*smoothstep(z,-.87,2),edge-.22)
    return soil+(y+rough-soil)*slope*smoothstep(z-heel(x),0,3.95)
  }
  const nx=grain?48:12, nz=grain?34:9, stride=nx+1
  for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++) {
    const x=(2*i/nx-1)*edge, z=T.MathUtils.lerp(heel(x),toe(x),j/nz)
    const y=surface(x,z)
    const ochre = Math.sin(x*2.17+z)*Math.cos(z*3.72)+.51*Math.sin(z-x*4.42)
    const shade=ochre>.3?0x9b954e:ochre<-.46?0x6a783d:0x8a9049
    const foot=1-smoothstep(y-ground(x,z),.04,.62)
    const k=point([x,y,z],foot>.4?0x788145:shade,(.76+.32*rand())*(1-.39*foot),x,z-.53*y)
    if(j&&i) quad(k-stride-1,k-1,k,k-stride)
  }
  // Rolled lip, dark cut soil underneath. Recess the face behind the lime
  // render so that the door and reveals sit below an actual overhang.
  for(let i=0;i<=nx;i++) {
    const x=(2*i/nx-1)*edge, z=toe(x), y=surface(x,z)
    const drop=.14+.09*rand(), wall=z-.34
    const k=point([x,y-.036,z+.018],0x868448,.73+rand()*.28)
    point([x,y-drop,z-.041],0x524432,.76)
    point([x,y-drop-.08,wall],0x3b3328,.57)
    point([x,Math.min(ground(x,z)-.3,y-.51),wall-.06],0x3b3929,.74)
    if(!i) continue
    const a=nz*stride+i
    quad(a-1,k-4,k,a)
    for(let row=k;row<k+3;row++) quad(row-4,row-3,row+1,row)
  }

  let stoneStart=0
  if(grain) {
    // Front of the old render, dark under the turf and mottled at its foot.
    for(let j=0;j<=14;j++) for(let i=0;i<=24;i++) {
      const x=3.46*(i/24-.5), y=T.MathUtils.lerp(-.54,2.61-.385*Math.abs(x),j/14)
      const surround=smoothstep(Math.abs(x),.56,.94)*smoothstep(2.14-y,0,.35)
      const shade=(.48+.52*smoothstep(y,-.17,1.24))*(j===14?.34:j===13?.74:1)
        *(.92-.39*surround*(1-smoothstep(Math.abs(x),.74,1.05)))
      const k=point([x,y,2.427],0xbab3a2,shade*(.86+.23*rand()))
      if(i&&j) quad(k-26,k-25,k,k-1)
    }
    // Weathered plank fronts. A single UV transform stretches the grain
    // along each board while keeping knots from lining up across the joints.
    for(let i=0;i<7;i++){
      const x=(i-3)*.154, z=2.558+rand()*.006
      const bottom=-.19+rand()*.014, top=1.713
      const hex=[0x996a42,0x956843,0x936946,0xb07e4f][i%4]
      const left=rand()*37
      for(let j=0;j<5;j++) {
        const y=T.MathUtils.lerp(bottom,top,j/4)
        const shade=[.35,.92,1,.98,.65][j]
        const k=point([x-.073,y,z],hex,shade,left,y*.34)
        point([x+.073,y,z],hex,shade,left+.86,y*.34)
        if(j) quad(k-2,k-1,k+1,k)
      }
    }

    // Offset courses of dry-laid, bevelled stones and a few smaller chips.
    // The backs run into the soil and the first course follows the incline.
    stoneStart=positions.length/3
    function stone(x:number,base:number,z:number,w:number,h:number,depth:number) {
      const hex=[0x68635c,0x787568,0x5b5b55,0x726954,0x555552][Math.floor(rand()*5)]
      const tilt=(rand()-.5)*.39, lean=(rand()-.5)*.18
      const rim=[[-.92,-.46],[-.49,-.94],[.65,-.88],[1,-.41],[.9,.47],[.53,.96],[-.67,.94],[-1,.49]]
      const first=positions.length/3
      for(const [u,v] of rim) {
        const a=u*w*(.44+rand()*.15), b=v*h*(.41+rand()*.21)
        const y=base+.49*h+b+a*tilt
        const tone=.68+.39*v+.23*rand(), cover=v>.33&&rand()<.34?0x838054:hex
        point([x+a*.54,y-.32*b,z-depth*.87],hex,tone*.38)
        point([x+a,y,z+a*lean],cover,tone*.78)
        point([x+a*.84,y-.19*b,z+depth*(.14+.085*rand())+a*lean],cover,tone)
      }
      const centre=point([x,base+h*.54,z+depth*.215],hex,1.11)
      const back=point([x,base+h*.47,z-depth],hex,.54)
      for(let i=0;i<8;i++) {
        const a=first+i*3,b=first+((i+1)%8)*3
        quad(a,b,b+1,a+1)
        quad(a+1,b+1,b+2,a+2)
        indices.push(a+2,b+2,centre,b,a,back)
      }
    }
    for(const side of [-1,1]) {
      for(let row=0;row<5;row++) {
        const end=[4.05,3.88,3.53,3.23,2.82][row]
        let u=[.76,.83,.94,1.38,1.83][row]
        while(u<end-.12) {
          const w=Math.min(end-u,.43+rand()*.65)
          const x=(u+w*.5)*side,z=toe(x)+.39-row*.119+.12*(rand()-.5)
          const y=ground(x,z)+row*.277-.134
          stone(x,y,z,w*1.13,.35+rand()*.07,Math.abs(x)>2.97?.44:.64)
          u+=w
        }
      }
      for(let i=0;i<26;i++) {
        const x=(.86+rand()*3.38)*side, z=toe(x)+.64+rand()**2*1.9
        const h=.048+rand()**4*.19
        stone(x,ground(x,z)-h*.32,z,h*(1.17+rand()),h,h*1.12)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  fastNormals(geometry)
  const material=new T.MeshLambertMaterial({vertexColors:true,toneMapped:false,map:grain??null})
  if(p.kit.light==='rain' || p.kit.light==='aurora') material.color.multiplyScalar(.59)
  if(grain) {
    const chipped=new Uint8Array(positions.length/3)
    chipped.fill(1,stoneStart)
    geometry.setAttribute('chipped',new T.BufferAttribute(chipped,1))
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float chipped; varying vec4 place;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nplace=vec4(position,chipped);')
      shader.uniforms.fill={value:p.kit.light==='day'?.129:p.kit.light==='sunset'?.075:.035}
      shader.fragmentShader='uniform float fill; varying vec4 place;\n'+shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        vec4 rock=texture2D(map,vMapUv*.32);
        vec4 sod=texture2D(map,vMapUv*.113);
        float value=1.+1.48*(rock.r-.49)+.74*(rock.a-.5)+.98*(sod.g-.47)+.6*(rock.b-.5);
        diffuseColor.rgb*=clamp(value,.29,1.8);
      `).replace('#include <normal_fragment_maps>', /* glsl */`
        // Retain a broken face on the basalt. Keep smooth normals on the sod.
        vec3 face=cross(dFdx(vViewPosition),dFdy(vViewPosition));
        normal=normalize(mix(normal,face*inversesqrt(max(1e-14,dot(face,face))),.61*place.w));
        // Project mineral grain from the side as well on the end stones.
        float sideGrain=texture2D(map,place.zy*.43).g;
        diffuseColor.rgb*=1.+place.w*1.24*(sideGrain-.465);
        float lichen=smoothstep(.62,.74,sod.r+.22*(rock.a-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.21,.073),.73*place.w*lichen);
        float wall=(1.-step(.002,abs(place.z-2.427)))*(1.-place.w);
        float drip=texture2D(map,place.xy*vec2(.46,.043)).r;
        float shadow=1.-smoothstep(.0,.21,length(max(abs(place.xy-vec2(0.,1.19))-vec2(.666,.71),0.)));
        float wetFoot=1.-smoothstep(.0,.97,place.y+.68*drip-.34);
        diffuseColor.rgb*=1.-wall*clamp(.43*shadow+.43*wetFoot+.74*(drip-.5),-.11,.74);
      `).replace('#include <opaque_fragment>', /* glsl */`
        outgoingLight+=diffuseColor.rgb*fill;
        #include <opaque_fragment>
      `)
    }
  }
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Álfadalur | '+(grain?'turf and stonework':'bank')
  const group=new T.Group()
  group.add(mesh)
  if(!grain) return group

  // Uneven clumps on the crest and over the lip. Only tips bend in wind.
  const blades:number[]=[], shades:number[]=[]
  for(let i=0;i<870;i++) {
    const x=(2*rand()-1)*(edge-.24)
    const z=T.MathUtils.lerp(heel(x)+.48,toe(x),i<200?.994:rand())
    const y=surface(x,z)
    if(y<ground(x,z)-.04) continue
    const length=.066+.165*rand()**2
    const tone=(.67+rand()*.74)*(p.kit.light==='day'?1:p.kit.light==='sunset'?.68:.37)
    const tip=tint.setHex(rand()<.36?0xb2b364:0xd5bd71).multiplyScalar(tone)
    for(let k=0;k<7;k++) {
      const u=(rand()-.5)*.18,v=(rand()-.5)*.17, w=.008+.018*rand()
      const h=length*(.46+.73*rand()), dx=w*Math.sin(k*2.3),dz=w*Math.cos(k*2.3)
      // Each side of the fan can sit on a different triangle, particularly
      // on the flank. Bury each root below the rolled edge, even in gusts.
      const rx=x+u, rz=Math.min(z+v,toe(rx)-.065)
      const base=surface(rx,rz)
      blades.push(rx-dx,base-.091,rz-dz,0,rx+dx,base-.091,rz+dz,0,rx+u*.28+h*.32,base+h,rz+v*.5,h)
      shades.push(.019,.021,.009,.019,.021,.009,...tip.toArray())
    }
  }
  const turf=new T.BufferGeometry(), buffer=new T.InterleavedBuffer(new Float32Array(blades),4)
  turf.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0))
  turf.setAttribute('tip',new T.InterleavedBufferAttribute(buffer,1,3))
  turf.setAttribute('color',new T.Float32BufferAttribute(shades,3))
  const grass=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,toneMapped:false})
  grass.onBeforeCompile=shader=>{
    shader.uniforms.phase=p.kit.time
    shader.vertexShader='uniform float phase; attribute float tip;\n'+shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      vec3 transformed=position;
      float sway=sin(dot(position.xz,vec2(.9,1.8))+phase*3.45);
      transformed.z+=tip*.32*sway;
      transformed.y-=tip*1.7*smoothstep(45.,75.,length((modelViewMatrix*vec4(position,1.)).xyz));
    `)
  }
  const fringe=new T.Mesh(turf,grass)
  fringe.name='Álfadalur | bent grass'
  group.add(ranged(fringe,76))
  return group
}

// Keep the clearing on exactly the same two-metre triangles as the grass.
// A narrow pair of wheel marks, broken by tussocks, trails away to the east.
function clearing(p:Frame,land:Land,grain:T.Texture) {
  const points:number[]=[],uv:number[]=[],indices:number[]=[]
  const x0=2*Math.floor(p.origin.x/2)-8, z0=2*Math.floor(p.origin.z/2)-8, stride=13
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  for(let j=0;j<=9;j++) for(let i=0;i<stride;i++){
    const x=x0+2*i, z=z0+2*j, k=points.length/3
    points.push(x,land.height(x,z),z)
    const dx=x-p.origin.x,dz=z-p.origin.z
    uv.push(c*dx-s*dz,s*dx+c*dz)
    if(!i || !j || land.distance(x-1,z-1)<land.track.width/2+4) continue
    indices.push(k-stride-1,k-1,k-stride,k-1,k,k-stride)
  }
  const pad=new T.BufferGeometry()
  pad.setAttribute('position',new T.Float32BufferAttribute(points,3))
  pad.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  pad.setIndex(indices)
  const light=p.kit.light
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    toneMapped:false,fog:true,
    uniforms:{
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      grain:{value:grain},
      gravel:{value:new T.Color(light==='day'?0xb7ac90:light==='sunset'?0x99785d:light==='rain'?0x6a6962:0x66696a)},
    },
    vertexShader:/* glsl */`
      varying vec2 site;
      varying float d;
      #include <fog_pars_vertex>
      void main(){
        site=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        d=length(mvPosition.xyz);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:/* glsl */`
      varying vec2 site;
      varying float d;
      uniform sampler2D grain;
      uniform vec3 gravel;
      #include <fog_pars_fragment>
      void main(){
        vec4 g=texture2D(grain,site*.32), n=texture2D(grain,site*.083);
        float broken=(n.r-.48)*.77+(g.g-.48)*.45+(g.a-.5)*.35;
        float r=length((site-vec2(.12,3.13))*vec2(.69,1.02));
        float worn=1.-smoothstep(1.23,3.95,r+broken*4.1);
        float x=abs(site.x-.058*site.y-.18*sin(site.y*.81));
        float wheels=1.-smoothstep(.054,.41,abs(x-.77)+broken*.83);
        wheels*=smoothstep(2.,5.,site.y)*(1.-smoothstep(8.,13.6,site.y));
        worn=max(worn*.86,.66*wheels);
        float path=length(vec2(site.x,site.y-2.86));
        worn=max(worn,.97*(1.-smoothstep(.93,2.26,path+broken)));
        float lip=length(max(abs(site-vec2(0.,2.7))-vec2(.81,.32),0.));
        float ao=1.-smoothstep(.0,.46,lip);
        float wall=abs(site.y-2.95+1.57*smoothstep(1.4,4.6,abs(site.x)));
        ao=max(ao,(1.-smoothstep(.07,.71,wall))*(1.-smoothstep(3.98,4.49,abs(site.x))));
        float foot=length((site+vec2(0.,.94))*vec2(.94,1.06));
        ao=max(ao,1.-smoothstep(3.33,4.59,foot+broken*.64));
        float alpha=max(worn,.68*ao)*(1.-smoothstep(72.,120.,d));
        float value=clamp(.87+broken*1.36+(g.b-.5)*.78+(g.r-.5)*.87,.19,1.55);
        gl_FragColor=vec4(gravel*value*(1.-ao*.92),alpha);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  })
  const gravel=new T.Mesh(pad,material)
  gravel.name='Álfadalur | field track'
  gravel.renderOrder=-2
  return ranged(gravel,121)
}

export function cellar(p: Frame, land: Land) {
  const close=land.track.id==='alfadalur'
  if(!close) p.at(0,0,-.6).shade(8.84,8.29,.62)
  const site=new T.Group()
  site.position.copy(p.origin)
  site.rotation.y=p.yaw
  site.name='Álfadalur | Bolaflöt'
  const far=bank(p)
  if(close) {
    const grain=surfaceTexture()
    site.add(ranged(bank(p,grain),142,far))
    p.kit.add(clearing(p,land,grain))
  } else site.add(far)
  p.kit.add(site)
  p.box(0x928c7f,0,.59,1.88,3.45,2.73,1.05)
  p.shape('gable',0x928c7f,0,1.935,1.88,3.46,.664,1.06)
  p.box(0x342f2a,0,.73,2.464,1.28,2.15,.16)
  p.box(0x67533b,0,.73,2.54,1.071,1.926,.018)
  p.box(0xab9f87,0,1.878,2.533,1.7,.16,.33)
  p.shape('drum',0x798180,.62,2.69,-.69,.194,1.12,.194)
  p.shape('drum',0x383d35,.62,3.20,-.69,.365,.09,.365)
  if(!close) return

  for(const side of [-1,1]) {
    p.box(0x907959,.59*side,.723,2.536,.086,2.064,.18)
    p.box(0x47423b,.625*side,.715,2.615,.022,2.055,.042)
    const y=.86+.55*side
    p.box(0x30302c,-.06,y,2.58,.945,.071,.026)
    p.box(0x39372d,-.535,y,2.614,.065,.146,.066)
    for(const x of [-.421,-.19,.166,.339]) p.box(0x93846a,x,y,2.598,.026,.026,.014)
  }
  p.box(0x4d4232,0,1.753,2.535,1.24,.098,.178)
  p.box(0x837c6f,0,1.972,2.54,1.77,.033,.369)
  p.box(0x454538,0,1.806,2.562,1.692,.023,.279)
  p.box(0x252622,.444,.83,2.593,.18,.12,.062)
  p.box(0xa49c83,.389,.83,2.651,.154,.027,.048)
  p.box(0x88847a,0,-.324,2.796,1.574,.356,.571)
  p.shape('drum',0x494538,.62,2.865,-.69,.284,.166,.284)
  p.shape('drum',0x27231e,.62,3.112,-.69,.155,.123,.155)
}
