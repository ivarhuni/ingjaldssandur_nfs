import { fastNormals } from './fast-normals'
import * as T from 'three'
import { indexedCoachwork } from './tractor'
import { tractorMotion, rollingTractors } from './tractor-rims'
import { tractorIndices } from './wheel'
import { isTractor, makeTune } from './cars'
import { activeGraphics } from './graphics'
import { drain, type Steps } from './steps'
import { installCabin } from './cabin-glass'
import { cabinFor } from './vehicle-finish'
import { panelGrids } from './body-mesh'
import { plainCopies, type Sheet } from './coachwork'
import { plainWheel } from './forged-wheel'
import { caliper, rimCell, rivalWheelUniforms, rollingRivals, samplePanels } from './rival-panels'
import { shortOf } from './paint-short'
import { reflective } from './valley-reflections'
import { FieldLights } from './field-lights'
import { plateNames, plateOptions, platedSteps, withPlate, type PlateStyle } from './plates'
import type { SceneState } from './replay'
import type { DriverId } from './driver-roster'
import { markOf, nameOf } from './race-cast'
import type { Car, VehicleModel } from './types'
import { vehicleSteps } from './vehicle'
import { repaint } from './plate-repaint'
import { stockRivals, type Shape, type StockRival } from './rival-store'
import { ReflectedRivals } from './reflected-rivals'
import { RivalGlow } from './rival-glow'

// Keep the rolled tailpipes, tow ring, stacks and narrow lamp surrounds.
// Ten bits per axis cover all five Masseys. Include the local resolution
// in the key so a fine cell can never weld to a distant coarse one.
function tractorCell(p:T.Vector3,scale:number,driverRed:number|undefined,metal:boolean,fascia:boolean) {
  let part=0
  if(driverRed!==undefined) {
    // The reflective visor is just a few millimetres above the red helmet.
    part=4+Math.round(255*driverRed)
    scale=19
  } else if(metal && p.z>1.95 && Math.abs(p.x)<.66) {
    part=1
    scale=76
  } else if(metal && p.z<-.23 && Math.abs(p.x)>.52) {
    part=2
    scale=36
  } else if((metal || fascia) && Math.abs(p.x)>.6 && p.z>1.82) {
    part=3
    scale=72
  }
  return Math.round(p.x*scale)+1024*(Math.round(p.y*scale)+1024*(Math.round(p.z*scale)+1024*part))
}

// Bake a distant rival from the actual assembled vehicle in its rest pose.
// Collapse adjacent vertices within each finish separately. In particular,
// preserve thin Massey roof pillars and keep decals separate from sheet metal.
function* silhouette(root:T.Group,detailed:boolean,field:boolean,high:boolean):Steps<{distant:T.BufferGeometry, near?:T.BufferGeometry}> {
  const positions:number[]=[], colors:number[]=[], uv:number[]=[], lamp:number[]=[], indices:number[]=[]
  const vertex=new T.Vector3(), normal=new T.Vector3(), transform=new T.Matrix3()
  const normals:number[]=[]
  root.updateMatrixWorld()
  const shown:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial|T.MeshBasicMaterial>[]=[]
  root.traverseVisible(node=>{
    // Modelled wheels are too fine for this. The simple one they took the place of stands in.
    const plain=plainWheel(node)
    if(plain) {
      node.matrixWorld.decompose(plain.position,plain.quaternion,plain.scale)
      plain.updateMatrixWorld()
      for(const part of plain.children) shown.push(part as typeof shown[number])
    }
    if(node instanceof T.Mesh && !node.userData.forged) shown.push(node)
  })
  // Cells of nine centimetres leave shards of a rim. Below High the wheels are
  // made twice: those for far away, and round ones for a car the lens stands beside.
  const turning=({parent}:T.Object3D)=>/ (wheel|slick)$/.test(parent?.name ?? '') && !/^(Front|Rear) /.test(parent!.name)
  const again=high ? [] : shown.filter(node=>turning(node) && !plainCopies.has(node.geometry))
  const starts:number[]=[]
  for(const [n,node] of [...shown,...again].entries()) {
    const round=n>=shown.length
    starts.push(indices.length)
    const m=node.material
    if(!(m instanceof T.MeshStandardMaterial || m instanceof T.MeshBasicMaterial)) continue
    // The distant draw is opaque. A transparent cab pane here would
    // completely cover the driver and the bars on the opposite side.
    if(m.transparent && (field || m.name!=='Polarized glass')) continue
    yield
    const {position,color,uv:coords}=node.geometry.attributes
    const index=node.geometry.index
    const wrap=m.map && (m.name==='Motorsport wrap' || m.name==='Lettering' || m.name==='Enamel lettering')
    const enamel=field && m.name==='Coach enamel'
    const stripe=field && (m.name==='Pinstripes' || node.name==='Accent')
    const guard=field && m.name==='Rolled guards'
    const fabric=m.map && (m.name==='Rolled guards' || m.name==='Graphite leathers')
    const signal=m.name==='Brake lights' || m.name==='Stop lamps' || m.name==='Running lamps'
    // Keep the original unlit plate, maker badge and race number on High.
    const lit=m instanceof T.MeshBasicMaterial && (detailed || field || !wrap)
    const running=detailed && m.name==='Running lamps'
    const rear=node.matrixWorld.elements[14]>0
    const sectors=field && tractorIndices(node.geometry,rear)
    const lug=sectors && node.name==='Tire' && node.parent?.name==='Chevron wheel'
    const lensAtlas=field && m.map && (signal || m.name==='Headlights' || m.name==='Markers')
    // The lens atlas uses the live brake colour only for the red lamps.
    // Negative codes leave the fabric and two independently rolling axles separate.
    // A quarter more marks a white lamp, which can be turned down (ridge-fog.ts).
    const white=m.name==='Headlights' || m.name==='Projectors' ? .25 : 0
    const kind=sectors ? (rear ? -3 : -2) : lensAtlas ? (signal ? 4 : 3+white)
      : fabric ? -1 : running ? 3 : signal ? 2 : lit ? 1+white : 0
    // A modelled body brings a plain copy of itself along.
    const copy=plainCopies.get(node.geometry)
    let plain:Sheet|undefined
    const grids=detailed && (panelGrids.get(node.geometry) ?? (copy && []))
    const glass=m.name.endsWith('glass')
    const lens=grids && m.map && (signal || m.name==='Red lens' || m.name==='Turn signals' || m.name==='Projectors')
    const finish=lens ? 3 : glass ? 2 : reflective.has(m.name) ? 1 : 0
    const roughness=m instanceof T.MeshStandardMaterial ? m.roughness : .49
    const metalness=m instanceof T.MeshStandardMaterial ? m.metalness : .18
    const source=node.geometry.attributes.normal
    const wheel=detailed && node.parent?.name.endsWith(' wheel')
    const rim=wheel && node.name==='Wheel and hub'
    const mirrored=(detailed || field) && node.matrixWorld.determinant()<0
    if((detailed || field || copy) && source) transform.getNormalMatrix(node.matrixWorld)

    function add(i:number) {
      positions.push(vertex.x,vertex.y,vertex.z)
      const c=m.color
      // The live lens uniform already includes the tint.
      if((detailed || field) && signal) colors.push(1,1,1)
      else if(color && m.vertexColors) colors.push(c.r*color.getX(i),c.g*color.getY(i),c.b*color.getZ(i))
      else {
        const shade=plain ? .22+.78*plain.bake[i] : 1, tint=plain && copy?.tint
        if(tint) colors.push(tint[3*i]*shade,tint[3*i+1]*shade,tint[3*i+2]*shade)
        else colors.push(c.r*shade,c.g*shade,c.b*shade)
      }
      if(sectors) {
        // Keep decal UVs negative. Mark complete strips with a negative
        // radius so only the lugs, spokes and fasteners turn in the shader.
        const r=Math.hypot(position.getY(i),position.getZ(i))
        const print=sectors.fixed[i]===2
        const u=stripe ? -roughness : print ? -4+.25*coords.getY(i) : -2+(lug ? coords.getX(i) : 0)
        uv.push(u,sectors.fixed[i] ? -r : r)
      }
      else if(rim) uv.push(position.getY(i),position.getZ(i))
      else if((wrap || fabric || lens || lensAtlas || detailed && glass) && coords) {
        if(plain) uv.push(plain.uv[2*i],plain.uv[2*i+1])
        else uv.push(coords.getX(i),coords.getY(i))
      }
      // Untextured panels carry their paint response in the spare UV.
      // X encodes roughness in −8…−7 for dark glass and −6…−5 for metal.
      // Bright pinstripes and the tow ring use the spare (−1,0) range.
      // Negative metalness tags enamel for the same sky coat as the close model.
      // A polished road-car rim on the body catches more sky than paint.
      else if(detailed && m.name==='Polished alloy') uv.push(-2,0)
      else if(stripe) uv.push(-roughness,metalness)
      else if(field && kind===0) uv.push((glass ? -7 : -5)-roughness,enamel ? -metalness : metalness)
      else uv.push(-1,-1)
      if(detailed) {
        // The same four bytes as one float. Keep the lens atlas, paint,
        // glass and stamped metal in one opaque draw for the whole car.
        // Mark fixed wheel parts (including the caliper) separately from
        // the sprung body without needing another vertex attribute.
        lamp.push(white&&kind>1 ? 6 : kind+1+(wheel?8:0),Math.round(roughness*255),Math.round(metalness*255),rim ? (coords.getX(i)>.5 ? 5 : 4) : finish)
      } else lamp.push(kind)
      if(detailed || field) normals.push(normal.x,normal.y,normal.z)
    }
    const panels=copy ? panelGrids.get(node.geometry) : grids
    if(copy?.far) {
      plain=copy.far
      const first=positions.length/3
      for(let i=0;i<plain.bake.length;i++) {
        vertex.fromArray(plain.position,3*i)
        vertex.y+=copy.rise
        vertex.applyMatrix4(node.matrixWorld)
        normal.fromArray(plain.normal,3*i).applyNormalMatrix(transform)
        add(i)
      }
      for(const i of plain.index) indices.push(first+i)
      plain=undefined
    }
    if(panels && source) {
      samplePanels(panels,m.name,positions.length/3,indices,i=>{
        vertex.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld)
        normal.fromBufferAttribute(source,i).applyNormalMatrix(transform)
        add(i)
      })
    }
    if(copy || panels && source) continue
    if(sectors) {
      const selected=new Uint32Array(position.count)
      for(let j=0;j<sectors.indices.length;j+=3) {
        for(let k=0;k<3;k++) {
          const i=sectors.indices[j+(mirrored ? 2-k : k)]
          if(!selected[i]) {
            selected[i]=positions.length/3+1
            vertex.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld)
            normal.fromBufferAttribute(source,i).applyNormalMatrix(transform)
            add(i)
          }
          indices.push(selected[i]-1)
        }
      }
      continue
    }
    const driver=field && node.name==='Driver and steering wheel'
    const metal=field && (m.name==='Polished steel' || m.name==='Pinstripes')
    const fascia=field && (m.name==='Graphite' || m.name==='Coach enamel')
    const scale=lensAtlas ? 70 : enamel ? 27
      : signal || m.name==='Cast iron' || m.name==='Graphite' ? 24 : wrap || fabric ? 15 : 11
    const folded=field && (enamel || m.name==='Ivory' || m.name==='Polished steel')
    const cells=new Map<number,number>()
    const ids=new Uint32Array(position.count)
    normal.setScalar(0)
    // Coachwork used to be a triangle list. Visit each shared corner in
    // face order so the first colour and the accumulated normals still match.
    const order=index && indexedCoachwork.has(node.geometry) ? index : null
    const samples=order?.count ?? position.count
    for(let j=0;j<samples;j++) {
      const i=order ? order.getX(j) : j
      vertex.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld)
      let key=wheel ? rimCell(position,i,rim && coords.getX(i)>.5)
        : round ? rimCell(position,i,node.name==='Wheel and hub' && coords?.getX(i)>.5)
        : field ? tractorCell(vertex,scale,driver ? color.getX(i) : undefined,metal,fascia)
        : Math.round(vertex.x*scale)+256*Math.round(vertex.y*scale)+65536*Math.round(vertex.z*scale)
      if(field && glass) {
        // A cab has just a few flat faces. Keep their normals at the corners.
        key=i
      } else if(guard && color.getX(i)>.3) {
        // The rolled edge doubles back at the same UV. Keep the dark
        // return separate from the painted crown to retain its highlight.
        const row=2*Math.round(24*coords.getY(i))+(color.getX(i)<.5 ? 1 : 0)
        key=2**40+Math.round(1024*coords.getX(i))+2048*row
      } else if(field && source && !driver && !lit) {
        // Separate the faces of a mirror, lamp bezel or pressed lip even
        // when both sides of the sheet fit in one cell. Smooth curves can
        // still collapse along the same normal.
        if(folded && vertex.y>2 && vertex.z>0 && vertex.z<1.8) {
          key=2**36+tractorCell(vertex,84,undefined,false,false)
        }
        key=key*32+Math.round(source.getX(i))+3*Math.round(source.getY(i))+9*Math.round(source.getZ(i))
      }
      let id=cells.get(key)
      if(id===undefined) {
        id=positions.length/3
        cells.set(key,id)
        normal.setScalar(0)
        add(i)
      }
      if((detailed || field) && source) {
        normal.fromBufferAttribute(source,i).applyNormalMatrix(transform)
        normals[3*id]+=normal.x
        normals[3*id+1]+=normal.y
        normals[3*id+2]+=normal.z
      }
      ids[i]=id
    }
    const count=index?.count ?? position.count
    for(let i=0;i<count;i+=3) {
      const a=ids[index?index.getX(i):i], b=ids[index?index.getX(i+1):i+1], c=ids[index?index.getX(i+2):i+2]
      if(a!==b && b!==c && c!==a) indices.push(a,mirrored?c:b,mirrored?b:c)
    }
    if(rim) {
      caliper(node.matrixWorld,positions.length/3,indices,(pos,n)=>{
        positions.push(pos.x,pos.y,pos.z)
        normals.push(n.x,n.y,n.z)
        colors.push(.84,.178,.011)
        uv.push(-1,-1)
        lamp.push(9,92,40,0)
      })
    }
  }
  yield
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setAttribute('lamp',detailed ? new T.Uint8BufferAttribute(lamp,4) : new T.Float32BufferAttribute(lamp,1))
  mesh.setIndex(indices)
  if(detailed || field) {
    mesh.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    mesh.normalizeNormals()
  } else fastNormals(mesh)
  if(!again.length) return {distant:mesh}
  // One set of corners, two lists of faces.
  const far=starts[shown.length], twice=new Set(again), near=new T.BufferGeometry()
  for(const [name,attribute] of Object.entries(mesh.attributes)) near.setAttribute(name,attribute)
  near.setIndex([...shown.flatMap((node,n)=>twice.has(node) ? [] : indices.slice(starts[n],starts[n+1])),...indices.slice(far)])
  mesh.setIndex(indices.slice(0,far))
  mesh.addEventListener('dispose',()=>near.dispose())
  return {distant:mesh,near}
}

function finish(car:VehicleModel,detailed:boolean,tractorWheels:boolean) {
  // Reuse this seat's actual plate and vinyl atlas. Other finishes carry
  // their own vertex colours. Keep the brake signal live at either distance.
  const letters=car.root.getObjectByName('Lettering') ?? car.root.getObjectByName('Enamel lettering')
  const map=letters instanceof T.Mesh ? letters.material.map : null
  const trim=detailed ? car.root.getObjectByName('Running lamps') : car.root.getObjectByName('Rolled guards') ?? car.root.getObjectByName('Graphite leathers')
  const material=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,roughness:.49,metalness:.18})
  material.name='Distant bodywork'
  const cabin=detailed && cabinFor.get(car.lamps.frame)
  const wheels=detailed ? rivalWheelUniforms(car.root) : undefined
  const tractor=tractorWheels && tractorMotion(car.root)
  const key=detailed ? 'rival-panels'+(cabin?'-cabin':'')+(wheels?'-rolling':'') : tractor ? 'rival-tractor-wheels' : 'rival-lamps'
  material.customProgramCacheKey=()=>key
  if(detailed) material.userData.rivalPanels=true
  if(tractor) material.userData.tractorPanels=true
  // 1 is a whole car. Close to the lens it dissolves in fine grain (GridDetail.fade).
  const kept=material.userData.kept={value:1}, white=material.userData.white={value:1}
  material.onBeforeCompile=shader=>{
    shader.uniforms.rivalKept=kept
    shader.uniforms.rivalWhite=white
    if(tractor) {
      const tail=car.root.getObjectByName('Brake lights')
      if(tail instanceof T.Mesh) {
        shader.defines={...shader.defines,FIELD_TRACTOR:1}
        shader.uniforms.rivalFront={value:new T.Vector3(...car.lamps.front)}
        shader.uniforms.rivalRear={value:new T.Vector3(...car.lamps.rear)}
        shader.uniforms.rivalLens={value:tail.material.map}
        shader.uniforms.rivalBrake={value:tail.material.color}
        shader.uniforms.rivalBody={value:car.lamps.frame.matrix}
      }
    }
    if(detailed) {
      shader.defines={...shader.defines,RIVAL_PANELS:1}
      shader.uniforms.rivalBody={value:car.lamps.frame.matrix}
      const brake=car.root.getObjectByName('Stop lamps')
      shader.uniforms.rivalStop={value:brake instanceof T.Mesh ? brake.material.color : material.color}
      shader.uniforms.rivalRunning={value:trim instanceof T.Mesh ? trim.material.color : material.color}
    } else shader.uniforms.rivalLights={value:car.lamps.emission}
    shader.uniforms.rivalTrim={value:trim instanceof T.Mesh ? trim.material.map : map}
    shader.vertexShader=`
      varying float signalKind;
      #ifdef FIELD_TRACTOR
        varying vec4 tractorPanel;
        uniform mat4 rivalBody;
      #endif
      #ifdef RIVAL_PANELS
        attribute vec4 lamp;
        uniform mat4 rivalBody;
        varying vec3 surfaceFinish;
        varying vec2 panelProfile;
      #else
        attribute float lamp;
      #endif
    `+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      #ifdef RIVAL_PANELS
        if(lamp.x<8.) objectNormal=mat3(rivalBody)*objectNormal;
      #elif defined(FIELD_TRACTOR)
        if(lamp > -1.5) objectNormal=mat3(rivalBody)*objectNormal;
      #endif
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      #ifdef RIVAL_PANELS
        panelProfile=vec2(position.y,normal.y);
        if(lamp.x<8.) transformed=(rivalBody*vec4(transformed,1.)).xyz;
        signalKind=lamp.x == 6. ? 1.25 : lamp.x < 8. ? lamp.x - 1. : 0.;
        surfaceFinish=vec3(lamp.yz*(1./255.),lamp.w);
      #else
        #ifdef FIELD_TRACTOR
          // The visible face points towards the camera's positive Z axis.
          tractorPanel=vec4(position,(mat3(modelViewMatrix)*rivalBody[2].xyz).z);
          if(lamp > -1.5) transformed=(rivalBody*vec4(transformed,1.)).xyz;
        #endif
        signalKind=lamp;
      #endif
    `)
    shader.fragmentShader=`
      varying float signalKind;
      uniform float rivalKept, rivalWhite;
      #ifdef RIVAL_PANELS
        uniform vec3 rivalStop, rivalRunning;
      #else
        uniform vec4 rivalLights;
      #endif
      uniform sampler2D rivalTrim;
      #ifdef FIELD_TRACTOR
        varying vec4 tractorPanel;
        uniform vec3 rivalFront, rivalRear;
        uniform sampler2D rivalLens;
        uniform vec3 rivalBrake;
      #endif
      #ifdef RIVAL_PANELS
        varying vec3 surfaceFinish;
        varying vec2 panelProfile;
      #endif
    `+shader.fragmentShader
      .replace('#include <map_fragment>',`
        if(rivalKept<1. && fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>=rivalKept) discard;
        #ifdef RIVAL_PANELS
          if(signalKind>1.5) diffuseColor.rgb=signalKind>2.5 ? rivalRunning : rivalStop;
        #endif
        #ifdef USE_MAP
          #ifdef RIVAL_PANELS
            if(surfaceFinish.z>2.5 && surfaceFinish.z<3.5) diffuseColor *= texture2D(rivalTrim,vMapUv);
            else if(surfaceFinish.z<1.5 && vMapUv.x>=0.) diffuseColor *= texture2D(map,vMapUv);
            if(signalKind>.5 && diffuseColor.a<.45) discard;
          #else
            #ifdef FIELD_TRACTOR
              if(signalKind>2.5) {
                if(signalKind>3.5) diffuseColor.rgb=rivalBrake;
                diffuseColor *= texture2D(rivalLens,vMapUv);
              } else
            #endif
            if(signalKind > -1.5 && signalKind < -.5) diffuseColor *= texture2D(rivalTrim,vMapUv);
            else if(vMapUv.x >= 0.) diffuseColor *= texture2D(map,vMapUv);
          #endif
        #endif
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        #ifdef RIVAL_PANELS
          roughnessFactor=surfaceFinish.x;
          metalnessFactor=surfaceFinish.y;
        #elif defined(FIELD_TRACTOR) && defined(USE_MAP)
          if(signalKind > -1.5 && signalKind < -.5) {
            roughnessFactor=.26;
            metalnessFactor=.24;
          } else if(vMapUv.x<=-5.) {
            roughnessFactor=-vMapUv.x-(vMapUv.x < -6.5 ? 7. : 5.);
            metalnessFactor=abs(vMapUv.y);
          } else if(vMapUv.x<0. && vMapUv.x>-.8) {
            roughnessFactor=-vMapUv.x;
            metalnessFactor=vMapUv.y;
            totalEmissiveRadiance+=(signalKind < -1.5 ? .42 : .4)*diffuseColor.rgb;
          } else if(signalKind < -1.5) {
            // Retain the darker rubber beyond the dish.
            bool rubber=vMapUv.x < -3.4 || length(vMapUv+vec2(2.,0.))>.48;
            roughnessFactor=rubber ? .82 : .38;
            metalnessFactor=rubber ? 0. : .51;
          }
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        if(signalKind>.5) {
          outgoingLight=diffuseColor.rgb;
          if(abs(fract(signalKind)-.25)<.05) outgoingLight*=rivalWhite;
          #if !defined(RIVAL_PANELS) && !defined(FIELD_TRACTOR)
            if(signalKind>1.5) outgoingLight=mix(outgoingLight,vec3(2.,.26,.09),rivalLights.x);
          #endif
        }
        #ifdef FIELD_TRACTOR
          vec3 local=vec3(abs(tractorPanel.x),tractorPanel.yz);
          bool head=local.z<0.;
          vec3 lampDelta=local-(head ? rivalFront : rivalRear);
          lampDelta.z*=.57;
          float facing=smoothstep(.05,.58,head ? -tractorPanel.w : tractorPanel.w);
          float halo=facing*exp(-dot(lampDelta,lampDelta)*67.);
          // Match the additive red sprite as the live brake filament heats.
          outgoingLight+=halo*(head ? rivalWhite*rivalWhite*vec3(.36,.38,.37) : vec3(1.,.0056,.016)*(.095+1.45*rivalLights.x));
        #endif
        #ifdef RIVAL_PANELS
          // Keep the light on the cut alloy as the near rig hands off.
          if(surfaceFinish.z>3.5) outgoingLight+=.31*reflectedLight.indirectSpecular;
        #endif
        #include <opaque_fragment>
      `)
    if(cabin) installCabin(shader,cabin)
    if(wheels) rollingRivals(shader,wheels)
    if(tractor) rollingTractors(shader,tractor)
  }
  return material
}

type Entry={rival:StockRival, car:VehicleModel, close:T.Group, distant:T.Mesh, detailed:[boolean,boolean]}

// A stock rival with its close and distant copies, under one seat's plate.
// A second car of the same model takes the first one's static buffers.
export function* rivalSteps(model:Car,label:string,style:PlateStyle,twin?:Shape):Steps<StockRival> {
  const {model:tier,shader}=activeGraphics()
  const high=tier==='high' && shader==='high'
  const detailed=high && !isTractor(model) && model.id!=='motorbike'
  const field=high && isTractor(model)
  const car=yield* platedSteps(model.id,label,vehicleSteps(model,{...makeTune(model),accent:markOf(model).second}),style)
  const {root}=car
  yield
  const shape:Shape=twin ?? {...yield* silhouette(root,detailed,field,high),parts:[]}
  yield
  // The two copies use the same stock build. Never share the deforming
  // driver or wiper buffers, lamp uniforms, paint atlas or suspension.
  let part=0
  root.traverse(node=>{
    if(!(node instanceof T.Mesh) || node.geometry.attributes.position.usage!==T.StaticDrawUsage) return
    const m=node.material
    if(detailed && m.name==='Privacy glass') m.userData.uprightGlass=true
    if(twin) {
      const shared=twin.parts[part++]
      node.geometry=shared.geometry
      if(shared.map) {
        if(m.emissiveMap===m.map) m.emissiveMap=shared.map
        m.map=shared.map
      }
    } else {
      const map=m.map instanceof T.DataTexture || m.name==='Rolled guards' || m.name==='Graphite leathers'
        ? m.map : undefined
      shape.parts.push({geometry:node.geometry,map})
    }
  })
  // What paint mirrors of it is a shorter one still.
  if(high && !twin) shortOf(shape.distant)
  const distant=new T.Mesh(shape.distant,finish(car,detailed,field))
  distant.name='Distant rival'
  distant.userData.beside=shape.near
  // Pose parts sampled by the distant material while the close group sleeps.
  const poses=[car.lamps.frame,...field ? [root.getObjectByName('Steering knuckle')] : []]
  distant.updateMatrixWorld=force=>{
    for(const node of poses) node?.updateMatrix()
    T.Mesh.prototype.updateMatrixWorld.call(distant,force)
  }
  // A clear screen must blend over the driver. Share the four original
  // panes (eight triangles in one draw) and the body's live suspension.
  const glass=field && car.lamps.frame.getObjectByName('Polarized glass')
  if(glass instanceof T.Mesh && glass.material.transparent) {
    const panes=new T.Mesh(glass.geometry,glass.material)
    panes.name='Distant cab glass'
    panes.matrixAutoUpdate=false
    // The close group updates first, even when hidden. The body shader
    // and panes both read the same sprung frame on this render.
    panes.matrix=car.lamps.frame.matrix
    distant.add(panes)
  }
  const close=new T.Group()
  close.name='Racing detail'
  for(const child of root.children.slice()) if(child.name!=='Tyre shadows and sill light') close.add(child)
  root.add(close,distant)
  return {id:model.id,car,close,distant,detailed,shape,label,style,
    repaint(name,enamel) {
      const letters=root.getObjectByName('Lettering') ?? root.getObjectByName('Enamel lettering')
      const sheet=letters instanceof T.Mesh && letters.material.map
      if(sheet) withPlate(model.id,name,()=>repaint(sheet),enamel as PlateStyle)
    }}
}

/** A plate for every seat, the drivers' own first. Everybody else drives under his own name. */
export function gridPlates(cars:readonly Car[],mine:string,secondPlate?:string,crew?:readonly DriverId[]) {
  // The garage has more models than names. Reserve the first seat for
  // each name before dealing the rest, so an earlier duplicate can't
  // take a later rival's plate. Keep the same cast for a Cup and Retry.
  const players=[mine]
  if(secondPlate)players.push(secondPlate.toLowerCase()===mine.toLowerCase()
    ?plateOptions.find(name=>name.toLowerCase()!==mine.toLowerCase())!
    :secondPlate)
  const free=new Set(plateOptions.filter(name=>!players.some(label=>label.toLowerCase()===name.toLowerCase())))
  const rivals=cars.slice(players.length)
  const cast=rivals.map(car=>'storyPlate' in car && typeof car.storyPlate==='string'?car.storyPlate:undefined)
  // Unmet rivals cannot sneak back in via the garage’s shuffled plate pool.
  const story=cast.some(Boolean)
  const preferred=rivals.map((car,i)=>{
    if(story)return cast[i]??'SANDUR '+String(i+players.length+1).padStart(2,'0')
    const who=crew?.[i+players.length], name=who ? nameOf(who) : plateNames[car.id]
    return free.delete(name) || who && !players.some(label=>label.toLowerCase()===name.toLowerCase()) ? name : undefined
  })
  const spares=[...free]
  return [...players,...preferred.map(name=>name ?? spares.shift()!)]
}
/** Everybody else wears the plain white plate, the one a name is read from best. */
export const rivalPlate:PlateStyle='classic'

export class GridDetail {
  glow?:RivalGlow
  private readonly fleet=new FieldLights()
  private readonly shapes=new Map<Car['id'],Shape>()
  private readonly entries:Entry[]=[]
  readonly plates:readonly string[]
  // Cold exhaust stays attached to the same grid slots until it dies away,
  // even as the nearest headlights change during the launch.
  readonly outlets:VehicleModel[]=[]
  private readonly seats:number[]=[]
  private readonly launch:SceneState

  constructor(race:SceneState,secondPlate?:string) {
    this.plates=gridPlates(race.racers.map(({car})=>car),plateNames[race.player.car.id],secondPlate,race.crew)
    this.launch={track:race.track,player:race.player,racers:[],time:0,countdown:3,impact:0,drifting:false}
  }

  rival(model:Car,seat:number) {
    const label=this.plates[seat] ?? plateNames[model.id]
    const style=rivalPlate
    const rival=stockRivals.take(model.id,label,style) ??
      stockRivals.add(drain(rivalSteps(model,label,style,this.shapes.get(model.id))))
    this.shapes.set(model.id,rival.shape)
    const {car,close,distant}=rival
    if(rival.detailed) (this.glow ??= new RivalGlow()).add(car)
    this.entries.push({rival,car,close,distant,detailed:[true,true]})
    return car
  }

  /** The race is over: the rivals wait for the next one. Returns what the scene had hung on them. */
  release() { return this.entries.splice(0).flatMap(({rival})=>stockRivals.giveBack(rival)) }
  /** The scene still needs its cars for a while, so it keeps and frees them. */
  abandon() { for(const {rival} of this.entries.splice(0)) stockRivals.abandon(rival) }

  get nearby() { return this.fleet.nearby }

  private readonly reflected = new ReflectedRivals()
  reflect(draw:()=>void) { this.reflected.draw(this.entries,draw) }

  follow(vehicles:readonly VehicleModel[], eye?:T.Vector3, prime=false, seat:0|1=0) {
    const player=vehicles[seat]
    this.fleet.follow(player,vehicles)
    for(const {car,close,distant,detailed} of this.entries) {
      const d=car.root.position.distanceToSquared(eye ?? player.root.position)
      // Keep the entire near pack articulated. Hysteresis prevents switching
      // back and forth when following at nearly constant speed.
      detailed[seat]=close.visible=prime || d<=(detailed[seat]?144:100) || (d<400 && this.nearby.includes(car))
      distant.visible=!close.visible
    }
    return this.nearby
  }

  private readonly faded:{entry:Entry,close:boolean}[]=[]
  /** A car that fade() can thin. */
  thins(car:VehicleModel) { return this.entries.some(e=>e.car===car) }
  /** This lens stands almost inside that car: it is drawn as one body that lets the road through. */
  fade(car:VehicleModel,kept:number) {
    const entry=this.entries.find(e=>e.car===car)
    if(!entry)return false
    this.faded.push({entry,close:entry.close.visible})
    entry.close.visible=false
    entry.distant.visible=true
    entry.distant.geometry=entry.rival.shape.near ?? entry.rival.shape.distant
    ;(entry.distant.material as T.Material).userData.kept.value=kept
    return true
  }
  /** After the picture: every car is whole again. */
  whole() {
    for(const {entry,close} of this.faded.splice(0)) {
      entry.close.visible=close
      entry.distant.visible=!close
      entry.distant.geometry=entry.rival.shape.distant
      ;(entry.distant.material as T.Material).userData.kept.value=1
    }
  }

  lineUp(vehicles:readonly VehicleModel[]) {
    this.outlets.length=this.seats.length=this.launch.racers.length=0
    for(const car of this.nearby) {
      this.outlets.push(car)
      this.seats.push(vehicles.indexOf(car))
    }
  }

  vapour(frame:SceneState) {
    const state=this.launch
    state.time=frame.time
    state.countdown=frame.countdown
    state.rpm=frame.rpm
    state.player=frame.player
    for(let i=0;i<this.seats.length;i++) state.racers[i]=frame.racers[this.seats[i]]
    return state
  }
}

/** Metres between the lens and a rival's body: gone, and whole again. */
export const lensGap={gone:1.6,whole:2.6} as const
const inside=new T.Vector3(), turned=new T.Quaternion()
/** How much of a rival is left for a lens this near: 0 to 1. */
export function keptByLens(eye:T.Vector3,root:T.Object3D,halfWidth:number,halfLength:number,tall:boolean) {
  inside.copy(eye).sub(root.position)
  if(inside.lengthSq()>64)return 1
  inside.applyQuaternion(turned.copy(root.quaternion).invert())
  const x=Math.max(0,Math.abs(inside.x)-halfWidth), z=Math.max(0,Math.abs(inside.z)-halfLength)
  const y=Math.max(0,-inside.y,inside.y-(tall?2.7:1.5))
  return T.MathUtils.smoothstep(Math.hypot(x,y,z),lensGap.gone,lensGap.whole)
}

/** Share of the picture a rival may cover, and where he is as thin as he gets: the road shows through, and he is still a car. */
export const lensShare={whole:1/6,thin:.24,least:.38,/** m/s */ driving:[6,14]} as const
const spots=Array.from({length:8},()=>new T.Vector3())
type Spot=[x:number,y:number]
/** How much of this picture the box round a car covers: 0 to 1. */
export function shareOfPicture(cam:T.PerspectiveCamera,root:T.Object3D,halfWidth:number,halfLength:number,tall:boolean) {
  inside.setFromMatrixPosition(cam.matrixWorld)
  if(inside.distanceToSquared(root.position)>144)return 0
  const open=Math.tan(T.MathUtils.degToRad(cam.fov)/2), wide=open*cam.aspect, high=tall?2.7:1.5, seen:Spot[]=[]
  turned.setFromRotationMatrix(cam.matrixWorld).invert()
  spots.forEach((p,i)=>p.set(i&1?halfWidth:-halfWidth,i&2?high:0,i&4?halfLength:-halfLength).applyQuaternion(root.quaternion).add(root.position).sub(inside).applyQuaternion(turned))
  // Its twelve edges, as far as they are in front of the lens.
  spots.forEach((a,i)=>{
    for(const bit of [1,2,4]) if(!(i&bit)) {
      const b=spots[i|bit], into=(-near-a.z)/(b.z-a.z), at=(u:number):Spot=>{
        const z=-(a.z+(b.z-a.z)*u)
        return [(a.x+(b.x-a.x)*u)/z/wide,(a.y+(b.y-a.y)*u)/z/open]
      }
      if(a.z<-near)seen.push(at(0))
      if(b.z<-near)seen.push(at(1))
      if(a.z<-near!==b.z<-near)seen.push(at(into))
    }
  })
  return seen.length>2 ? area(within(round(seen)))/4 : 0
}
const near=.1
const side=(a:Spot,b:Spot,p:Spot)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
/** The line round a handful of points. */
function round(points:Spot[]) {
  points.sort((a,b)=>a[0]-b[0] || a[1]-b[1])
  const half=(list:Spot[])=>{
    const line:Spot[]=[]
    for(const p of list) {
      while(line.length>1 && side(line[line.length-2],line[line.length-1],p)<=0)line.pop()
      line.push(p)
    }
    return line.slice(0,-1)
  }
  return [...half(points),...half([...points].reverse())]
}
/** What of it lies in the picture. */
function within(shape:Spot[]) {
  for(const axis of [0,1] as const) for(const edge of [-1,1]) {
    const cut:Spot[]=[]
    shape.forEach((b,i)=>{
      const a=shape[(i || shape.length)-1], ina=a[axis]*edge<=1, inb=b[axis]*edge<=1
      if(ina!==inb) {
        const u=(edge-a[axis])/(b[axis]-a[axis])
        cut.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u])
      }
      if(inb)cut.push(b)
    })
    shape=cut
  }
  return shape
}
const area=(shape:Spot[])=>Math.abs(shape.reduce((sum,[x,y],i)=>{
  const [u,v]=shape[(i || shape.length)-1]
  return sum+u*y-x*v
},0))/2
/** What is left of a rival that covers so much of the picture. Before the lamps are green and as long as a player hardly moves there is no road to see: everybody is whole. */
export const keptOfShare=(share:number,speed:number)=>1-(1-lensShare.least)*T.MathUtils.smoothstep(share,lensShare.whole,lensShare.thin)*T.MathUtils.smoothstep(speed,...lensShare.driving)

// In the chase view the lens can sit *inside* a car following close
// behind. Test the segment to the player in world space so this also
// works over the crest, across the lap seam and on the narrow bridge.
export function blocksDriver(eye:T.Vector3,driver:T.Vector3,other:T.Vector3,tall:boolean) {
  const x=eye.x-driver.x,z=eye.z-driver.z
  const dx=other.x-driver.x,dz=other.z-driver.z
  const dot=x*dx+z*dz
  const length2=x*x+z*z
  if(dot<=0 || dot>length2+2.3*Math.sqrt(length2))return false
  const width=tall?1.62:1.28
  const cross=x*dz-z*dx
  if(cross*cross>width*width*length2)return false
  // Use the near end of the following vehicle, where the sightline is
  // lowest. Do not remove a car on a different level of a switchback.
  const near=Math.max(0,(dot-2.1*Math.sqrt(length2))/length2)
  const ray=driver.y+.7+(eye.y-driver.y-.7)*near
  return other.y<ray+.72 && other.y+(tall?3.55:2.18)>ray
}
