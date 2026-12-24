import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surfaceTexture } from './terrain-material'
import { FarmKit } from './farm-kit'
import { parkedTractor } from './saebol-tractor'
import { barnArt } from './hlada-art'
import { barnSurface, bulbHalos } from './hlada-surfaces'

// The silhouette, door leaves and eave height follow brekka-barn.ts.
// This is a staged portion of Hlaða, widened for the 360° camera and tools.
const halfWidth=5.6, halfLength=9
const roof=3.87, rise=1.22
const rotation = Math.PI + .57
const halfPi = Math.PI/2

// Project the overhead tubes and door headers onto the rough slab. All light
// reflections share one pass, with no planar render targets or second camera.
function serviceFloor(grain:T.Texture) {
  const material = new T.ShaderMaterial({
    uniforms: {
      grain: { value: grain },
      room: { value: new T.Vector2(Math.cos(rotation),Math.sin(rotation)) }
    },
    vertexShader: /* glsl */`
      varying vec2 p;
      void main() {
        p = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 p;
      uniform sampler2D grain;
      uniform vec2 room;

      float strip(float distanceToLine, float r) {
        float aa = max(.001, .7*fwidth(distanceToLine));
        return 1. - smoothstep(r-aa,r+aa,abs(distanceToLine));
      }
      float bloom(float v) {
        return 1. / (1. + v*v);
      }
      void main() {
        vec2 q = abs(p);
        mat2 wall = mat2(room.x,room.y,-room.y,room.x);
        vec4 pores = texture2D(grain,p/1.44);
        vec4 stain = texture2D(grain,p/7.6);
        vec4 polish = texture2D(grain,p/3.85+.21*stain.rg);
        float wear = clamp((stain.g+polish.g)*1.55-.85,0.,1.);
        float finish = .35+.72*wear;
        float grainScale = .36+.52*stain.r+.61*pores.g+.23*pores.b;
        float pool = exp(-.041*dot(p,p));
        vec3 concrete = vec3(.027,.033,.041)*(.33+1.25*pool)*grainScale;

        // Saw cuts in the slab, scuffed tires approaching the pit, and
        // faded markings around the flat service bay.
        vec2 seam = abs(mod(p,2.4)-1.2);
        concrete *= 1.-.47*strip(min(seam.x,seam.y),.007);
        float tracks = strip(q.x-.845-.047*sin(p.y*.9),.124);
        concrete *= 1.-tracks*wear*.37;
        float paint = clamp(.58+pores.r+polish.r-stain.g*1.19,0.,1.);
        float lines = strip(q.x-1.86,.031)*step(q.y,3.28)
                    + strip(q.y-3.28,.03)*step(1.13,q.x)*step(q.x,1.86);
        float ticks = strip(q.x-1.996,.067)*strip(mod(p.y+.032,.47)-.235,.029)*step(q.y,3.23);
        concrete = mix(concrete, vec3(.24,.225,.173),paint*min(1.,lines*.41+ticks*.26));
        float corner = strip(q.x-1.787,.041)*step(2.61,q.y)*step(q.y,3.221)
                     + strip(q.y-3.204,.04)*step(1.157,q.x)*step(q.x,1.788);
        concrete = mix(concrete,vec3(.45,.189,.035),paint*min(corner,.71));
        // Oil-dark channel drain and its narrow steel grate.
        float drain = strip(q.x-2.43,.129)*step(q.y,4.25);
        float slots = strip(mod(p.y,.078)-.039,.012);
        concrete *= 1.-drain*(.75-.41*slots);

        // Intersect the reflected ray with the lights at their respective
        // heights. Grain breaks up the highlight where concrete is drier.
        vec2 slope = (p-cameraPosition.xz)/max(.1,cameraPosition.y);
        vec2 warp = (polish.rg + pores.rg - 1.) * (.17+.24*(1.-wear));
        vec2 ceiling = abs(wall*(p+slope*3.74+warp));
        vec2 gate = wall*(p+slope*2.14+warp);
        vec2 lamp = abs(wall*(p+slope*2.82+warp));
        float hood = bloom((ceiling.x-2.78)*2.24)*bloom(ceiling.y*.26);
        float door = bloom((gate.y+8.91)*2.15)*bloom(gate.x*.71);
        float warm = bloom((lamp.x-5.06)*1.49)*bloom((lamp.y-3.6)*1.1)
                   + bloom((lamp.y-8.47)*1.54)*bloom((lamp.x-3.6)*.97);
        float bulbs = bloom((ceiling.y-3.6)*1.74)*bloom((mod(ceiling.x+.33,.66)-.33)*6.8);
        vec3 highlights = vec3(.091,.127,.159)*hood + vec3(.079,.166,.28)*door
                        + vec3(.32,.134,.031)*(warm+.24*bulbs);
        vec2 border = abs(wall*p)/vec2(5.6,9.);
        // Each vehicle's addGround map already shades the slab under its
        // own chassis and tyres. Only permanent scuff marks belong here.
        vec3 color = concrete + highlights*finish;
        color *= 1.-.91*smoothstep(.51,.89,max(border.x,border.y));
        gl_FragColor = vec4(color+vec3(.002,.004,.008),1.);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(54,54).rotateX(-halfPi),material)
  mesh.name = 'Power-floated concrete'
  return mesh
}

type P = [number,number,number]
const beam=0x353535, steel=0x737a7a, black=0x101720, red=0x9b2d1d
const ice=0xd6f3fd, cyan=0x82bfd6, fir=0x845432, pine=0xa97a4d, brass=0xc8914f

// Build the four elevations in local coordinates, with +Z into the room.
// Each finish is a single draw per wall, even across dozens of small props.
class Elevation {
  private batches=new Map<T.Material,T.BufferGeometry[]>()
  constructor(private materials:ReturnType<typeof finishes>) {}
  add(material:T.Material,color:number,g:T.BufferGeometry) {
    if(!this.batches.has(material)) this.batches.set(material,[])
    const tint=new T.Color(color)
    const a=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<a.length;i+=3) tint.toArray(a,i)
    g.setAttribute('color',new T.BufferAttribute(a,3))
    this.batches.get(material)!.push(g)
  }
  // Lamp cores and painted signs share the atlas and one opaque draw.
  light(color:number,g:T.BufferGeometry) {
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,.875,.054)
    this.add(this.materials.art,color,g)
  }
  box(color:number,size:P,at:P,lit=false,rotationZ=0) {
    const g=new T.BoxGeometry(...size).rotateZ(rotationZ).translate(...at)
    if(lit) this.light(color,g)
    else this.add(this.materials.metal,color,g)
  }
  wood(color:number,size:P,at:P,angle=0) {
    const [x,y,z]=size
    const g=new T.BoxGeometry(x,y,z)
    const uv=g.attributes.uv
    for(let i=0;i<uv.count;i++) {
      const u=uv.getX(i),v=uv.getY(i)
      uv.setXY(i,(x>y?v*y:u*x)*2.21+at[0],(x>y?u*x:v*y)*.19+at[1])
    }
    g.setAttribute('wood',new T.Float32BufferAttribute(new Float32Array(uv.count).fill(1),1))
    this.add(this.materials.wall,color,g.rotateZ(angle).translate(...at))
  }
  concrete(color:number,size:P,at:P) {
    const g=new T.BoxGeometry(...size).translate(...at)
    g.setAttribute('wood',new T.Float32BufferAttribute(new Float32Array(g.attributes.uv.count),1))
    this.add(this.materials.wall,color,g)
  }
  bulb(at:P) {
    this.light(0xffde92,new T.SphereGeometry(.043,8,5).scale(1,1.17,1).translate(...at))
    const halo=new T.PlaneGeometry()
    for(let i=0;i<4;i++) halo.attributes.position.setXYZ(i,...at)
    halo.setAttribute('filament',new T.Float32BufferAttribute([1,1,1,1],1))
    this.add(this.materials.halos,0xff881d,halo)
  }
  pennant(color:number,at:P,angle:number) {
    const g=new T.PlaneGeometry(.244,.333).translate(0,-.1665,0)
    g.attributes.position.setX(2,.006)
    g.attributes.position.setX(3,.006)
    this.light(color,g.rotateZ(angle).translate(...at))
  }
  addShade(x:number) {
    this.add(this.materials.metal,0x465a46,new T.CylinderGeometry(.066,.248,.148,16).translate(x,2.938,.55))
  }
  cylinder(color:number,r:number,h:number,at:P,flat=false) {
    this.add(this.materials.metal,color,new T.CylinderGeometry(r,r,h,16).rotateX(flat ? halfPi : 0).translate(...at))
  }
  ring(color:number,r:number,t:number,at:P) {
    this.add(this.materials.metal,color,new T.TorusGeometry(r,t,7,24).translate(...at))
  }
  sign(at:P,w:number,h:number,crop:[number,number,number,number],color=0xffffff) {
    const g=new T.PlaneGeometry(w,h).translate(...at)
    const uv=g.attributes.uv
    const [left,top,width,height]=crop
    for(let i=0;i<uv.count;i++) {
      uv.setXY(i,(left+2+uv.getX(i)*(width-4))/1536,1-(top+2+(1-uv.getY(i))*(height-4))/1024)
    }
    this.add(this.materials.art,color,g)
  }
  glow(at:P,w:number,h:number,color:number) {
    const g=new T.PlaneGeometry(w,h).translate(...at)
    g.setAttribute('filament',new T.Float32BufferAttribute([0,0,0,0],1))
    this.add(this.materials.halos,color,g)
  }
  attach(group:T.Group,yaw:number,radius:number) {
    const ceiling=radius===0
    const normal = ceiling ? new T.Vector3(0,1,0) : new T.Vector3(0,0,-1).applyAxisAngle(new T.Vector3(0,1,0),yaw)
    const cutoff = ceiling ? roof-.65 : radius-2.54
    for (const [material,parts] of this.batches) {
      const geometry = mergeGeometries(parts)
      const mesh = new T.Mesh(geometry,material)
      mesh.name = (ceiling ? 'Rafters ' : 'Barn wall ') + material.name
      mesh.rotation.y=yaw
      if (!ceiling) mesh.position.copy(normal).multiplyScalar(radius)
      // A portrait viewport can put the orbit outside the shed. Cut away
      // only the face the camera has crossed, including its tools and trim.
      mesh.onBeforeRender=(_renderer,_scene,camera)=>{
        geometry.setDrawRange(0,camera.position.dot(normal)>cutoff ? 0 : Infinity)
      }
      group.add(mesh)
    }
  }
}

function finishes(grain:T.Texture) {
  return {
    wall:barnSurface(grain),halos:bulbHalos(),
    metal:new T.MeshStandardMaterial({name:'steel',color:0x92857a,vertexColors:true,roughness:.69,metalness:.34,fog:false,envMapIntensity:.24}),
    art:new T.MeshBasicMaterial({name:'panels',map:barnArt(),vertexColors:true,fog:false,toneMapped:false}),
  }
}

// Drawer banks, shelf lighting, hand tools on hooks, cans and a hose reel.
function bench(w:Elevation,x:number) {
  w.box(black,[4.61,.89,.71],[x,.495,.61])
  w.box(steel,[4.75,.079,.86],[x,.99,.62])
  w.box(beam,[4.52,1.07,.08],[x,1.55,.328])
  for (let i=-2;i<=2;i++) {
    const cx=x+i*.92
    w.box(i===1 ? beam : red,[.872,.794,.044],[cx,.53,.979])
    for(let j=0;j<5;j++) {
      w.box(black,[.863,.023,.027],[cx,.234+j*.152,1.012])
      w.box(steel,[.679,.02,.045],[cx,.33+j*.152,1.023])
    }
  }
  for(let i=0;i<10;i++) {
    const cx=x-1.95+i*.156, length=.362-.016*i
    w.box(steel,[.036,length,.05],[cx,1.763-length*.5,.425],false,.061)
    w.ring(steel,.038,.016,[cx-.01,1.771,.425])
    w.box(steel,[.07,.044,.054],[cx+.011,1.763-length,.425])
  }
  for(let i=0;i<6;i++) {
    const cx=x+.93+i*.196,h=i%3 ? .304 : .245
    w.cylinder(i%2 ? red : steel,.071,h,[cx,1.026+h*.5,.627])
    w.cylinder(black,.057,.042,[cx,1.043+h,.627])
  }
  for(const r of [.224,.265,.31]) w.ring(black,r,.033,[x+.197,1.575,.452])
  w.box(beam,[4.765,.12,.643],[x,2.097,.49])
  w.box(ice,[3.914,.042,.053],[x,2.029,.772],true)
  w.glow([x,2.011,.812],5.14,.93,cyan)
  w.wood(pine,[4.83,.092,.87],[x,1.005,.62])
  w.wood(fir,[3.04,.755,.124],[x,2.651,.264])
  w.sign([x,2.651,.333],2.92,.676,[0,577,1024,345],0xacb3b8)
  for(const u of [-1,1]) w.wood(pine,[.044,.745,.051],[x+u*.491,2.651,.349])
}

function partsRack(w:Elevation,x:number) {
  // Rack supports, boxed spares and two shelves of rims and winter tires.
  for(let i=-1;i<=1;i++) w.box(steel,[.096,3.164,.7],[x+i*1.677,1.582,.51])
  for(let i=0;i<4;i++) {
    const y=.175+i*.917
    w.box(beam,[3.499,.087,.876],[x,y,.521])
    w.box(i===1 ? red : steel,[3.49,.047,.043],[x,y,.971])
    if (i===3) break
    for(let j=0;j<4;j++) {
      const u=x-1.238+j*.831
      if(i===0) {
        w.box(j%2 ? beam : 0x463d32,[.722,.581,.553],[u,y+.338,.604])
        w.box(steel,[.213,.087,.012],[u-.177,y+.453,.888])
      } else {
        w.ring(black,.279,.114,[u,y+.439,.707])
        w.cylinder(black,.303,.255,[u,y+.439,.602],true)
        if((i+j)%3!==1) {
          w.ring(steel,.197,.021,[u,y+.439,.803])
          for(let k=0;k<3;k++) w.box(steel,[.36,.045,.041],[u,y+.439,.781],false,k*Math.PI/3)
          w.cylinder(beam,.063,.069,[u,y+.439,.813],true)
        }
      }
    }
  }
  const signX=x>0 ? x-2.368 : x+2.368
  for(let i=0;i<4;i++) w.ring(i===3 ? red : black,.279+i*.041,.025,[signX,1.916,.331])
  w.wood(pine,[.089,.089,.507],[signX,2.221,.238])
  for(let i=0;i<2;i++) {
    const bx=signX+(i===1 ? .354 : -.249), z=i===1 ? .581 : .997
    w.cylinder(i===1 ? beam : red,.283,.88,[bx,.442,z])
    for(const y of [.041,.337,.621,.875]) w.cylinder(steel,.292,.027,[bx,y,z])
    w.cylinder(black,.054,.036,[bx-.18,.898,z])
  }
}

// Dipped cables between two eyelets. Keep the centre above a tractor cab.
function stringLights(w:Elevation,x:number,y:number,z:number,span:number,sag:number,count:number) {
  const drop=(t:number)=>y-4*t*(1-t)*sag
  const dx=span/count
  for(let i=0;i<count;i++) {
    const a=drop(i/count), b=drop((i+1)/count), u=x-span/2+dx*(i+.5)
    w.box(black,[Math.hypot(dx,b-a)+.01,.019,.019],[u,(a+b)/2,z],false,Math.atan2(b-a,dx))
    const tail=.09+.042*Math.sin(i*13.34)
    w.box(black,[.022,tail,.022],[u,(a+b-tail)/2,z])
    w.cylinder(brass,.031,.056,[u,(a+b)/2-tail,z])
    w.bulb([u,(a+b)/2-tail-.065,z])
  }
}

function shade(w:Elevation,x:number) {
  w.box(black,[.038,.48,.038],[x,3.29,.55])
  w.box(black,[.042,.042,.52],[x,3.53,.31])
  w.cylinder(beam,.074,.18,[x,3.032,.55])
  w.addShade(x)
  w.cylinder(brass,.249,.029,[x,2.86,.55])
  w.bulb([x,2.793,.55])
  w.glow([x,2.7,.62],1.28,.98,0xffbd61)
}

function party(w:Elevation,x:number) {
  // A trestle table with thermoses, mugs, an old amp and a speaker stack.
  w.wood(pine,[3.24,.093,.78],[x,.78,.71])
  for(const side of [-1,1]) {
    for(const k of [-1,1]) w.wood(fir,[.085,.83,.57],[x+side*1.16+k*.15,.407,.71],k*.33)
    const u=x+side*1.987
    w.box(black,[.565,1.295,.56],[u,.672,.66])
    w.box(steel,[.53,1.25,.032],[u,.68,.961])
    w.box(black,[.496,1.203,.038],[u,.68,.978])
    for(const [r,h] of [[.194,.365],[.136,.857],[.064,1.129]]) {
      w.ring(beam,r,.022,[u,h,1.008])
      w.cylinder(black,r,.047,[u,h,1.011],true)
      w.cylinder(steel,r*.36,.057,[u,h,1.016],true)
    }
  }
  w.box(beam,[.84,.32,.434],[x,1,.72])
  w.box(black,[.81,.293,.014],[x,1,.948])
  for(let i=0;i<6;i++) {
    w.cylinder(steel,.037,.047,[x-.324+i*.128,.954,.972],true)
    w.box(i===0?0xff6632:0xe9b756,[.039,.015,.018],[x-.324+i*.128,1.07,.975],true)
  }
  for(const u of [x-1.35,x-1.14]) {
    w.cylinder(u<x-1.2 ? red : steel,.085,.343,[u,.998,.663])
    w.cylinder(black,.073,.098,[u,1.196,.663])
    w.cylinder(brass,.088,.025,[u,1.129,.663])
  }
  for(let i=0;i<5;i++) {
    const u=x+.57+.198*i
    w.cylinder(i%2 ? red : 0xf5e7c1,.055,.107,[u,.887,.818])
    w.ring(steel,.033,.011,[u+.06,.89,.818])
  }
  w.box(black,[1.704,.019,.023],[x,2.04,.34],false,-.07)
  for(let i=0;i<3;i++) {
    const u=(i-1)*.52,h=2.04-.07*u
    w.sign([x+u,h-.211,.343],.342,.435,[1024+i*168,689,165,210],0xbcab92)
    w.wood(pine,[.034,.106,.043],[x+u,h,.362],.06*i)
  }
  w.sign([x,2.637,.292],1.047,.572,[1024,379,512,288],0xeeca96)
  // Leftover red, white and blue pennants over the speakers.
  for(const side of [-1,1]) {
    const start=x+side*.65
    w.box(black,[2.398,.014,.018],[start+side*1.168,2.878,.498],false,side*.2)
    for(let i=0;i<8;i++) {
      const u=.135+.291*i
      w.pennant([0xa23227,0xe7dabc,0x315c80][i%3],[start+side*u,2.638+u*.201,.497],side*.201)
    }
  }
}

function slidingDoors(w:Elevation) {
  // A crack between the road-facing grey hay doors lets in the blue hour.
  w.box(black,[5.81,3.547,.072],[0,1.77,.061])
  w.sign([0,1.759,.101],5.71,3.46,[0,512,1024,512],0xa7c5d7)
  for(const side of [-1,1]) {
    const x=side*1.821
    for(let j=0;j<14;j++) {
      const u=side*(.873+j*.146)
      w.wood(j%3===0 ? 0x888980:0x777e7b,[.141,3.447,.078],[u,1.76,.167])
      if(j%2===0) w.wood(0x7c8383,[.043,3.412,.052],[u+.07,1.76,.235])
    }
    for(const y of [.26,1.69,3.237]) {
      w.wood(0x797f77,[2.02,.138,.064],[x,y,.286])
      for(const dx of [-.841,.841]) w.cylinder(black,.021,.039,[x+dx,y,.326],true)
    }
    for(const k of [-1,1]) w.wood(0x797f77,[2.239,.105,.05],[x,1.716+.75*k,.283],k*side*.649)
    w.box(steel,[.053,3.473,.088],[side*.817,1.766,.238])
    w.box(black,[.047,.364,.107],[side*.973,1.202,.315])
    w.box(0x80b4cc,[.014,3.436,.011],[side*.794,1.78,.298],true)
    w.glow([side*.817,1.777,.346],.534,3.52,0x5797c9)
  }
  w.box(beam,[6.23,.084,.27],[0,3.516,.231])
  w.wood(fir,[6.44,.213,.3],[0,3.718,.216])
  w.wood(fir,[2.719,.669,.063],[0,3.208,.364])
  w.sign([0,3.208,.402],2.676,.635,[0,0,1024,256],0xb6a184)
}

function wall(w:Elevation,index:number) {
  const side=index%2!==0, extent=side ? halfLength : halfWidth
  w.concrete(0x8d8d82,[extent*2,roof,.19],[0,roof/2,-.105])
  w.concrete(0x515353,[extent*2,.681,.072],[0,.341,.034])
  if(index!==0) w.wood(fir,[2*extent,.131,.172],[0,.713,.067])
  else for(const k of [-1,1]) w.wood(fir,[2.577,.131,.172],[k*4.31,.713,.067])
  w.wood(fir,[2*extent,.246,.246],[0,roof-.179,.12])
  const positions=side ? [-7.2,-3.6,0,3.6,7.2] : [-5.43,-3.125,3.125,5.43]
  for(const x of positions) {
    w.wood(fir,[.222,roof,.231],[x,roof/2,.137])
    w.box(beam,[.243,.412,.252],[x,.206,.145])
    for(const k of [-1,1]) {
      if(Math.abs(x+k)>extent) continue
      w.wood(pine,[.167,1.26,.135],[x+k*.439,3.19,.168],-k*.792)
    }
    for(const y of [.184,.365,3.019,3.576]) w.cylinder(steel,.031,.031,[x,y,.26],true)
  }
  if(!side) {
    w.wood(0x483328,[extent*2,1.27,.101],[0,roof+.616,-.071])
    for(let i=-17;i<=17;i++) w.wood(fir,[.031,1.237,.057],[i*.312,roof+.615,.026])
  }
  if(!side) {
    stringLights(w,0,3.611,1.86,10.91,index===0 ? .934 : .379,19)
    stringLights(w,0,3.611,5.46,10.91,.117,19)
  }
  if(index===0) {
    slidingDoors(w)
    for(const x of [-3.6,3.6]) shade(w,x)
    w.sign([4.374,2.175,.203],1.439,1.037,[1024,0,512,369],0x9d968d)
    for(let i=0;i<3;i++) {
      const x=3.45+.633*i
      w.cylinder(i%2?beam:red,.297,.892,[x,.452,.68])
      for(const y of [.018,.323,.592,.891]) w.cylinder(steel,.304,.028,[x,y,.68])
    }
  } else if(index===2) {
    party(w,0)
    for(const x of [-3.6,3.6]) {
      shade(w,x)
      for(let i=0;i<3;i++) {
        w.wood(pine,[.886,.08,.628],[x,.186+i*.51,.513])
        w.wood(fir,[.777,.401,.587],[x,.431+i*.51,.513])
        w.wood(pine,[.831,.081,.041],[x,.43+i*.51,.823],.32)
      }
    }
    for(const u of [-4.968,-4.448]) w.wood(pine,[.093,3.861,.093],[u,1.941,.407])
    for(let i=0;i<11;i++) w.wood(pine,[.563,.057,.068],[-4.705,.28+i*.327,.411])
    w.wood(fir,[10.87,.189,1.2],[0,3.67,.65])
  } else {
    if(index===1) {
      bench(w,0)
      partsRack(w,5.38)
    } else {
      // Painted service door towards the longer uphill wing.
      w.wood(0x396960,[2.11,2.792,.148],[0,1.39,.225])
      for(const x of [-1.036,1.036]) w.wood(fir,[.139,2.891,.18],[x,1.446,.336])
      w.wood(fir,[2.21,.17,.194],[0,2.834,.331])
      w.wood(0x497465,[2.896,.11,.071],[0,1.422,.366],.89)
      w.box(steel,[.279,.067,.142],[.813,1.099,.399])
      w.sign([0,2.125,.42],1.062,.75,[1024,0,512,369],0x919b9e)
      partsRack(w,-5.38)
    }
    for(const x of [-3.6,3.6]) shade(w,x)
    stringLights(w,0,3.671,.74,7.2,.411,14)
    for(const s of [-1,1]) stringLights(w,5.39*s,3.671,.64,3.6,.462,7)
  }
  const x=side ? -3.6 : -3.124
  w.wood(beam,[.568,.568,.083],[x,2.477,.309])
  w.sign([x,2.477,.357],.551,.551,[index*256,256,256,256],0xb5ad95)
}

function trusses(w:Elevation) {
  const pitch=Math.atan2(rise,halfWidth)
  for(const side of [-1,1]) {
    const x=side*halfWidth/2
    w.wood(0x69432f,[Math.hypot(halfWidth,rise)+.08,.16,18.21],[x,roof+rise/2+.05,0],-side*pitch)
    for(let i=0;i<8;i++) {
      w.wood(fir,[.129,.132,18.1],[side*(i+.25)*.705,roof+rise-(i+.25)*rise/8-.087,0])
    }
    for(const z of [-1.81,1.81]) {
      w.box(beam,[.259,.12,3.33],[side*2.78,3.821,z])
      w.box(ice,[.151,.045,3.22],[side*2.78,3.745,z],true)
    }
  }
  for(const z of [-7.2,-3.6,0,3.6,7.2]) {
    w.wood(fir,[11.19,.213,.23],[0,3.712,z])
    w.wood(pine,[.195,1.268,.183],[0,4.315,z])
    for(const side of [-1,1]) {
      w.wood(pine,[Math.hypot(halfWidth,rise),.213,.214],[side*halfWidth/2,roof+rise/2-.13,z],-side*pitch)
      w.wood(fir,[2.368,.134,.17],[side*1.133,4.17,z],side*.35)
      w.box(beam,[.233,.24,.257],[side*2.391,3.717,z])
    }
  }
}

function storedTractor(group:T.Group) {
  const kit=new FarmKit(()=>0,'day')
  parkedTractor(kit.world.at(-3.45,0,-6.364,.716),true)
  const storage=kit.finish()
  storage.rotation.y=rotation
  storage.name='Hlaða · Massey Ferguson'
  const gaze=new T.Vector3(-3.45,0,-6.364).applyAxisAngle(new T.Vector3(0,1,0),rotation).normalize()
  storage.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh)) return
    if(mesh.material instanceof T.MeshLambertMaterial) {
      mesh.name='Brekka · stored tractor'
      mesh.material.color.set(0xc3b6b3)
    }
    mesh.onBeforeRender=(_renderer,_scene,camera)=>{
      mesh.geometry.setDrawRange(0,camera.position.dot(gaze)>4.24 ? 0 : Infinity)
    }
  })
  group.add(storage)
}

export function makeWorkshop(fill:T.PointLight):T.Group {
  const group=new T.Group(), grain=surfaceTexture(), materials=finishes(grain)
  group.name='Brekka · Hlaða'
  group.add(serviceFloor(grain))
  for(let index=0;index<4;index++) {
    const panel=new Elevation(materials)
    wall(panel,index)
    panel.attach(group,rotation+index*halfPi,index%2===0 ? halfLength : halfWidth)
  }
  const beams=new Elevation(materials)
  trusses(beams)
  beams.attach(group,rotation,0)
  storedTractor(group)
  const amber=new T.PointLight(0xff9854,33,11)
  amber.position.set(2,2.63,4)
  group.add(amber,fill)
  return group
}
