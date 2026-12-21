import { fastNormals } from './fast-normals'
import { mowPath } from './story-mow-path'
import * as T from 'three'
import { storyHay } from './story-hay'
import { activeGraphics } from './graphics'
import { storyBarn, storyRoute, type StoryPlay } from './story-play'
import { hayRoll } from './track-machinery'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { StoryScene, StorySite } from './story-world'
import { mowerClippings, type Lane } from './story-clippings'
import type { Baler } from './story-machinery'
import { baleTumble, pressRolls } from './story-bale-release'

type Stages={cut:T.Vector3,raked:T.Vector3,rolled:T.Vector3}

// All tufts share one draw. Each stores its sampled foot height
// and its height on the windrow. Only the three cutter positions change.
function tufts(ground:StorySite['ground'],lanes:Lane[],density:number,random:()=>number,
  stages:Stages,clock:T.Uniform<number>) {
  const vertices:number[]=[], colors:number[]=[], normals:number[]=[]
  // A splayed fan with a few pale, bent seed heads, darker at the crown.
  for(let i=0;i<6;i++) {
    const angle=i*2.4, x=Math.cos(angle),z=Math.sin(angle)
    const h=.46+.28*random(), w=.031+.021*random(), lean=.08+.21*random()
    for(const [u,v,tone] of [[-w,0,.39],[w,0,.48],[w*.62,.7,.94],[-w,0,.39],[w*.62,.7,.94],[-w*.62,.7,.89],[-w*.62,.7,.89],[w*.62,.7,.94],[0,1,1.21]]) {
      vertices.push(x*lean*v*v-z*u,v*h,z*lean*v*v+x*u)
      colors.push(tone,tone,tone)
      normals.push(x*.33,.94,z*.33)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  material.userData.castShadow=false
  material.customProgramCacheKey=()=> 'heim-hayfield'
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock
    for(const [name,value] of Object.entries(stages))shader.uniforms[name]={value}
    shader.vertexShader=`
      attribute vec4 row;
      attribute vec3 seed;
      uniform vec3 cut, raked, rolled;
      uniform float breeze;
    `+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      int lane=int(row.x);
      float mown=smoothstep(row.y-.32,row.y+.32,cut[lane]);
      float gathered=smoothstep(row.y-.55,row.y+.55,raked[lane]);
      float bare=smoothstep(row.y-.4,row.y+.4,rolled[lane]);
      vec3 fresh=mix(vec3(.136,.241,.042),vec3(.48,.51,.098),seed.y);
      vec3 straw=mix(vec3(.39,.31,.057),vec3(.775,.628,.21),seed.y);
      vColor *= mix(fresh,straw,mown) * (1.0 + gathered*.28);
    `).replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float tip=position.y;
      transformed.xz = mat2(cos(seed.z),sin(seed.z),-sin(seed.z),cos(seed.z)) * transformed.xz;
      float wave=.10*sin(breeze*1.86+row.y*.9+row.w*.4)+.042*sin(breeze*2.7+row.y*.39);
      transformed.x += tip * (wave + .51*mown);
      transformed.z += gathered*row.w + mown*position.z*.42;
      float crest=max(0.0,1. - abs(seed.x));
      transformed.y = mix(tip*(.76+.46*seed.y), .021+.129*tip, mown);
      transformed.y += gathered*(row.z+.28*crest+.25*tip*crest);
      transformed.y -= bare*1.35;
    `)
    // Thin grass transmits light from both sides.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  const count=lanes.length*density, meadow=new T.InstancedMesh(g,material,count)
  meadow.name='Heim · hay meadow'
  const row=new T.InstancedBufferAttribute(new Float32Array(count*4),4)
  const seedData=new T.InstancedBufferAttribute(new Float32Array(count*3),3)
  g.setAttribute('row',row)
  g.setAttribute('seed',seedData)
  const matrix=new T.Matrix4()
  lanes.forEach(({x,z,length,sign},i)=>{
    for(let j=0;j<density;j++) {
      const index=i*density+j
      const u=random()*(length+6)-3,v=random()*2-1
      const px=x+u*sign,pz=z+v*2.12
      const ridge=z+v*.65+.094*Math.sin(u*.83)
      const y=ground(px,pz)
      // Only rotate the blades, keeping the rake offset in world space.
      matrix.makeTranslation(px,y,pz)
      meadow.setMatrixAt(index,matrix)
      row.setXYZW(index,i,u,ground(px,ridge)-y,ridge-pz)
      seedData.setXYZ(index,v,random(),random()*6.28)
    }
  })
  return meadow
}

function meadow(site:StorySite,story:StoryPlay):StoryScene {
  const {root,ground}=site
  const goals=storyRoute(story.chapter.id==='rake'?'rake':'mow')[0]
  const rows=storyRoute('bale')[0].length
  const perRow=goals.length/rows
  const lanes=Array.from({length:rows},(_,i)=>{
    const start=goals[perRow*i],end=goals[perRow*(i+1)-1]
    return {x:start.x,z:start.z,sign:Math.sign(end.x-start.x),length:Math.abs(end.x-start.x)}
  })
  let seed=57
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const stages={cut:new T.Vector3(-10,-10,-10),raked:new T.Vector3(-10,-10,-10),rolled:new T.Vector3(-10,-10,-10)}
  const clock=new T.Uniform(0)
  const density={low:860,medium:1420,high:2230}[activeGraphics().model]
  const id=story.chapter.id
  const meadow=id==='wrap'?undefined:tufts(ground,lanes,density,random,stages,clock)
  if(meadow)root.add(meadow)
  else {
    // The wrapping chapter has only stubble. Preserve the exact field pattern
    // by skipping three seed values per blade and four per tuft.
    for(let i=0;i<6*3+lanes.length*density*4;i++)random()
  }
  // A low bed of stubble closes gaps between clumps at the low preset.
  // These strips use the same deformers as the seed heads above them.
  const bedGeometry=new T.BufferGeometry()
  const positions:number[]=[], tones:number[]=[], laneData:number[]=[], indices:number[]=[]
  lanes.forEach(({x,z,length,sign},i)=>{
    for(let u=-3;u<=length+3;u++)for(let k=-4;k<=4;k++) {
      const px=x+sign*u, pz=z+k*.51+.12*(random()-.5)
      const index=positions.length/3, shade=.69+random()*.31
      positions.push(px,ground(px,pz)+.025,pz)
      tones.push(shade,shade,shade)
      laneData.push(i,u,k)
      if(k>-4&&u>-3)indices.push(index-10,index-9,index,index,index-1,index-10)
    }
  })
  bedGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  bedGeometry.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  bedGeometry.setAttribute('bed',new T.Float32BufferAttribute(laneData,3))
  bedGeometry.setIndex(indices)
  fastNormals(bedGeometry)
  const bedMaterial=new T.MeshLambertMaterial({
    vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  })
  bedMaterial.forceSinglePass=true
  bedMaterial.onBeforeCompile=shader=>{
    for(const [name,value] of Object.entries(stages))shader.uniforms[name]={value}
    shader.vertexShader='attribute vec3 bed; uniform vec3 cut,raked; varying float cover;\n'+
      shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        int lane=int(bed.x);
        float mown=smoothstep(bed.y-.6,bed.y+.6,cut[lane]);
        float gathered=smoothstep(bed.y-.6,bed.y+.6,raked[lane]);
        vColor*=mix(vec3(.115,.181,.026),vec3(.38,.256,.054),mown);
        cover=(1.0-smoothstep(3.0,4.0,abs(bed.z)))*(.77-.51*gathered);
      `)
    shader.fragmentShader='varying float cover;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.a*=cover;
    `)
  }
  const bed=new T.Mesh(bedGeometry,bedMaterial)
  bed.name='Heim · stubble'
  root.add(bed)
  const stripe=id==='mow' && meadow?mowPath(lanes,ground,meadow,bed):undefined
  const clippings=id==='mow' && site.motion!==false ? mowerClippings(site,random) : undefined
  return (run,dt,time)=>{
    clock.value=time
    bed.visible=Math.hypot(run.x-lanes[1].x,run.z-lanes[1].z)<190
    if(meadow)meadow.visible=bed.visible&&!(id==='bale'&&story.step)
    const reach=id==='mow'?2.85:3.18
    const tx=run.x-Math.sin(run.yaw)*reach,tz=run.z+Math.cos(run.yaw)*reach
    let cutting:Lane|undefined,gain=0
    for(let i=0;i<rows;i++) {
      const lane=lanes[i]
      if(id==='mow'||id==='rake') {
        const target=story.target-i*perRow, spacing=lane.length/(perRow-1)
        const projection=(tx-lane.x)*lane.sign
        const reached=story.step>0||target>=perRow
        const pending=target<0||Math.abs(tz-lane.z)>4
        // Only clear the active section, even when a player circles
        // around the far end of a field before reaching the first marker.
        const min=(target-1)*spacing-4
        const trail=reached?100:pending?min:T.MathUtils.clamp(projection,min,target*spacing+4)
        const edge=id==='mow'?stages.cut:stages.raked
        const before=edge.getComponent(i)
        const underDeck=!reached && !pending && trail===projection
        if(clippings && !reached && !pending) {
          cutting=lane
          if(underDeck)gain=trail-before
        }
        if(stripe && trail>before) {
          const follows=underDeck && dt>0 && !run.recovered &&
            trail-before<=Math.min(1,run.speed*dt*1.5) && Math.sin(run.yaw)*lane.sign>.7
          stripe(i,before,trail,follows?tz-lane.z:0)
        }
        edge.setComponent(i,Math.max(before,trail))
      }
      if(id!=='mow')stages.cut.setComponent(i,100)
      if(id==='bale'||id==='wrap')stages.raked.setComponent(i,100)
      if(id==='bale'||id==='wrap')stages.rolled.setComponent(i,
        id==='wrap'||story.step||story.target>i?100:story.target===i?story.progress*(lane.length+8)-4:-10)
    }
    clippings?.(run,dt,tx,tz,cutting,gain,bed.visible && story.phase==='drive' && !story.game)
  }
}

// Use the first part of the goal burst so pausing also freezes the release.
const releaseFraction=.44

// The drawbar pitches independently of the tractor. Follow its rollers
// for the first half of the release, then settle at the actual field spot.
function tipOff(root:T.Group,table:T.Group) {
  const anchor=new T.Matrix4(),spin=new T.Matrix4()
  const origin=new T.Vector3(),position=new T.Vector3(),scale=new T.Vector3()
  const rotation=new T.Quaternion()
  const rest=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2)
  const reverse=rest.clone().invert()
  let landing=rest
  return (pose:T.Matrix4,t:number,x:number,y:number,z:number)=>{
    root.updateWorldMatrix(true,false)
    table.updateWorldMatrix(true,false)
    anchor.copy(root.matrixWorld).invert().multiply(table.matrixWorld).decompose(origin,rotation,scale)
    // An early helper pickup or reversing can finish well away from the
    // marker. Leave the bale at its spot instead of flinging it across the field.
    if(t===0) {
      if(Math.hypot(origin.x-x,origin.z-z)>6.8)return false
      // Both ends match. Choose once so a tight turn cannot swap them mid-flight.
      landing=Math.abs(rotation.dot(rest))<Math.abs(rotation.dot(reverse))?reverse:rest
    }
    const roll=T.MathUtils.smoothstep(t,0,.68)
    const land=T.MathUtils.smoothstep(t,.49,1)
    position.set(0,.08*Math.sin(t*Math.PI),1.49*roll).applyQuaternion(rotation).add(origin)
    position.x+=(x-position.x)*land
    position.y+=(y-position.y)*land
    position.z+=(z-position.z)*land
    rotation.slerp(landing,land)
    pose.compose(position,rotation,scale.set(1,.86,.86)).multiply(spin.makeRotationX((roll-1)*2.4))
    return true
  }
}

// Match the Massey's trailer. Unwrapped rolls show the straw and binding
// cord before a band of cream film travels across each cylinder.
function rolls(site:StorySite,story:StoryPlay,table?:T.Group,baler?:Baler):StoryScene {
  const {root,ground,motion}=site
  const wrapping=story.chapter.id==='wrap'
  const goals=story.route[0]
  const {shape:forms}=storyHay()
  // The release starts at this angle. Match the straw in the machine
  // at the instant it hands the roll to the ramp.
  if(baler)forms.rotateX(-baleTumble)
  const film=new T.InstancedBufferAttribute(new Float32Array(goals.length),1)
  forms.setAttribute('film',film)
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.85})
  if(wrapping)mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float film;\n'+shader.vertexShader.replace('#include <color_vertex>',`
      #include <color_vertex>
      float x = abs(position.x);
      float wrapped=smoothstep(position.x-.04,position.x+.04,film*1.64-.82);
      vec3 cover=x<.025?vec3(.007,.34,.41):vec3(.97,.98,.90);
      if(x<.68)vColor=mix(vColor,cover,wrapped);
    `)
  }
  const bales=new T.InstancedMesh(forms,mat,goals.length)
  bales.frustumCulled=false
  bales.name='Heim · hay rolls'
  root.add(bales)
  if(baler)return pressRolls(site,story,baler,bales)
  const pose=new T.Matrix4(), size=new T.Vector3()
  const stack=wrapping?baleStack({root,ground}):undefined
  const heights=goals.map(({x,z})=>ground(x,z))
  const tip=table && motion!==false ? tipOff(root,table) : undefined
  let lastTarget=-1,lastProgress=-1,lastStacked=-1,lastLoad=-1,dropping=-1,lastSpark=0
  return (run,dt)=>{
    bales.visible=Math.hypot(run.x-goals[0].x,run.z-goals[0].z)<200
    const complete=story.phase==='outro'||story.phase==='done'
    const stacked=complete?3:story.step?Math.round(story.progress*3):0
    stack?.(stacked)
    const target=complete||story.step?goals.length:story.target
    const working=story.phase==='drive' && !story.step && !story.game
    const load=table && working && story.progress>0 ? target : -1
    if(table) {
      // The parked introduction demonstrates a full straw roll even at zero film.
      table.visible=story.phase==='intro'||load>=0
      const radius=load>=0 && motion!==false ? T.MathUtils.smoothstep(story.progress,0,.16) : 1
      table.scale.set(1,radius,radius)
    }
    // Pack only the rolls still in the field. While the table is occupied
    // its own spool shows progress, so neither field buffer needs updating.
    const progress=target===goals.length||load>=0?0:story.progress
    const repack=stacked!==lastStacked || load!==lastLoad
    const changed=repack || target!==lastTarget || progress!==lastProgress
    const previous=dropping
    if(!working || run.recovered || load>=0 || story.spark<=1-releaseFraction)dropping=-1
    else if(tip && dt>0 && lastLoad>=0 && target===lastLoad+1 && story.spark===1)dropping=lastLoad
    else if(target!==lastTarget)dropping=-1
    const moving=dropping!==previous || (dropping>=0 && story.spark!==lastSpark)
    if(!changed && !moving)return
    const reposition=!wrapping || repack || moving
    lastSpark=story.spark
    lastLoad=load
    lastTarget=target
    lastProgress=progress
    lastStacked=stacked
    bales.count=0
    for(let i=0;i<goals.length;i++) {
      const {x,z}=goals[i]
      const p=i<target?1:i===target?progress:0
      if(!wrapping&&p<=0||wrapping&&(i<stacked||i===load))continue
      if(reposition) {
        const r=wrapping?1:Math.sqrt(p)
        pose.makeRotationY(Math.PI*.5).scale(size.set(r,.86*r,.86*r)).setPosition(x,heights[i]+.61*r,z)
        if(i===dropping && tip && !tip(pose,(1-story.spark)/releaseFraction,x,heights[i]+.61,z))dropping=-1
        bales.setMatrixAt(bales.count,pose)
      }
      if(wrapping && changed)film.setX(bales.count,p)
      bales.count++
    }
    if(reposition)bales.instanceMatrix.needsUpdate=true
    if(wrapping && changed)film.needsUpdate=true
  }
}

export function baleStack({root,ground}:Pick<StorySite,'root'|'ground'>) {
  const stack=new T.InstancedMesh(hayRoll(),new T.MeshLambertMaterial({vertexColors:true}),3)
  stack.name='Heim · winter stores'
  const pose=new T.Matrix4(),size=new T.Vector3(1,.86,.86)
  for(let i=0;i<3;i++) {
    const x=storyBarn.x-7+(i===2?0:i===0?-.72:.72),z=storyBarn.z-6
    stack.setMatrixAt(i,pose.makeRotationY(Math.PI*.5).scale(size).setPosition(x,ground(x,z)+(i===2?1.66:.61),z))
  }
  stack.computeBoundingSphere()
  // Aron's drawing becomes a real ribbon on the top bale, still there
  // when the family comes back for Kolla's dinner in winter.
  const ribbon=new T.Mesh(mergeGeometries([-1,1].flatMap(s=>[
    new T.TorusGeometry(.215,.048,5,18).scale(1.24,.72,.8).rotateZ(s*.37).translate(s*.246,.077,0),
    new T.BoxGeometry(.107,.37,.032).rotateZ(s*.51).translate(s*.125,-.13,.05),
  ])),new T.MeshLambertMaterial({color:0xea2519}))
  ribbon.name='Heim · bow'
  ribbon.position.set(storyBarn.x-7,ground(storyBarn.x-7,storyBarn.z-6)+2.34,storyBarn.z-6)
  ribbon.rotation.y=1.2
  root.add(stack,ribbon)
  return (count:number)=>{
    stack.count=count
    ribbon.visible=count===3
  }
}

export function pasture(site:StorySite,story:StoryPlay,wrappingTable?:T.Group,baler?:Baler):StoryScene {
  const grass=meadow(site,story)
  const hay=story.chapter.id==='bale'||story.chapter.id==='wrap'?rolls(site,story,wrappingTable,baler):undefined
  return (run,dt,time)=>{
    grass(run,dt,time)
    hay?.(run,dt,time)
  }
}
