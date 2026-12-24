import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import { standIns } from './creatures/standin'
import type { StoryPlay } from './story-play'
import { penRun } from './story-pen'
import { heard, inEarshot, type Honk } from './story-horn'
import { ring } from './ear'
import { feedRack, kollaThanks } from './story-racks'
import { flockCrowd } from './story-flock-crowd'
import type { StoryScene, StorySite } from './story-world'

// The farm's grazing skin has individual ears, eyes and jaw animation.
// Animate the same four hooves in both lighting and shadow passes.
// Stride comes from ground distance so sheep never run on the spot.
export function trot(skin:T.Material,attention=new T.Uniform(0),feeding=false,pen=false) {
  const compile=skin.onBeforeCompile
  skin.customProgramCacheKey=()=> (feeding?'heim-feed-':pen?'heim-pen-':'heim-flock-')+skin.type
  skin.onBeforeCompile=function(shader,renderer) {
    compile.call(this,shader,renderer)
    shader.uniforms.attention=attention
    // At a rack, keep each ewe's nod but shorten the dip before Kolla's
    // answering gesture. The muzzle normally reaches .51 up and .96
    // forward in this pose. Kolla reaches deeper into her hollow in
    // the hay. Let the front fleece follow the smaller ewes' necks.
    const nod=feeding?'down *= mix(1.0, .16, stride.z);':''
    const reach=feeding?`
        vec2 bite = mix(vec2(.70,.92), vec2(.65,1.065), coat.z);
        float neck = part.y == 1.0
          ? .48 * smoothstep(.21,.62,position.z) * smoothstep(.32,.65,position.y)
          : part.x;
        sheep.yz += neck * stride.z * (bite * stride.w - vec2(.51,.96));`:''
    shader.vertexShader=`attribute ${feeding||pen?'vec4':'vec2'} stride; uniform float attention;\n`+shader.vertexShader
      .replace('float yaw =',`${nod}
        down = mix(down, -.24, coat.z * attention) * (1.0 - stride.y);
        float yaw =`)
      .replace('vec3 transformed = sheep;',`
        ${reach}
        float pace = stride.x + (position.x*position.z < 0. ? 3.14159265 : 0.);
        float foot = (1. - smoothstep(.025,.44,position.y)) * stride.y;
        sheep.z += .19 * sin(pace) * foot;
        sheep.y += .075 * max(0., cos(pace)) * foot;
        sheep.y += .033 * stride.y * abs(sin(stride.x)) * smoothstep(.03,.44,position.y);
        vec3 transformed = sheep;
      `)
  }
}

export function flock(site:StorySite,story:StoryPlay):StoryScene {
  const {root,ground,light}=site
  const clock=new T.Uniform(0)
  const kit=new FarmKit(ground,light,clock)
  const feeding=story.chapter.id==='feed'
  const stops=story.route.flat()
  const groups=stops.filter(g=>g.action===(feeding?'feed':'call'))
  const pen=stops.at(-1)!,last=groups.at(-1)!
  const gateYaw=Math.atan2(pen.x-last.x,pen.z-last.z)
  const homeward=feeding?undefined:penRun(site,story,pen,gateYaw)
  const yard=kit.world.ground(pen.x,pen.z,gateYaw)
  if(!feeding) {
    // The fold is open on the driver's side. Its flared ends frame the
    // entrance without putting a barrier across the line of approach.
    for(const side of [-1,1]) {
      for(let i=0;i<5;i++) {
        const x=side*(i===0?6:5),z=3+i*2
        const post=yard.ground(x,z)
        post.box(0x987250,0,.56,0,.16,1.36,.16)
        post.box(0xd3e8db,0,1.17,0,.18,.16,.18)
        if(i===0)post.box(0x1eb7b6,0,1.39,0,.22,.35,.22)
        if(i===0)continue
        const prev=yard.ground(i===1?6*side:x,z-2)
        for(const y of [.35,.85])post.beam(0xd1ac74,[0,y,0],[i===1?side:0,prev.origin.y-post.origin.y+y,-2],.11)
      }
    }
    for(let i=-4;i<=4;i+=2) {
      const post=yard.ground(i,11)
      post.box(0x987250,0,.56,0,.16,1.36,.16)
      for(const y of [.35,.85])post.box(0xd1ac74,0,y,0,2.03,.1,.08)
    }
  }

  const animals=groups.flatMap((goal,g)=>{
    const placement=feeding?feedRack(goal,g):undefined
    const rack=placement?kit.world.ground(placement.x,placement.z,placement.yaw):kit.world
    if(feeding) {
      for(const s of [-1,1]) {
        rack.box(0xb77e44,0,.44,s*.51,4.4,.32,.08)
        rack.box(0x69462f,s*2,.31,0,.14,.89,1.21)
      }
      rack.box(0x78512f,0,.31,0,4.36,.08,1)
      rack.shade(4.8,1.6,.42)
    }
    return (feeding?[-1,0,1]:[0]).map((k,i)=>{
      const home=feeding?rack.ground(k*1.36,2.6+g*.2,Math.PI+k*.24):
        kit.world.ground(goal.x+k*2.1,goal.z+(g%2?-1:1)*(3.4+.5*Math.sin(k*4+g)),g*2+i*1.2)
      const dest=feeding?rack.ground(k*1.28,1.23):yard.ground((1-g)*3.05,6.5+1.3*Math.sin(g*2))
      const {x,z}=home.origin
      return {g,home:home.origin,dest:dest.origin,feedYaw:rack.yaw+Math.PI,p:home,black:g===0&&k===0,
        x,z,yaw:home.yaw,cycle:i+g*5,size:feeding?(i===0?.78:i===1?1.06:.91):1.22-g*.12}
    })
  })
  const scene=kit.finish()
  scene.name='Heim · pasture rails'
  const sheep=makeSheep(animals,light,clock,!feeding) as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>
  sheep.name='Heim · flock'
  // The black ewe looks up from the pasture. Use her existing grazing rig
  // and shadow pass.
  const attention=new T.Uniform(0)
  const thanks=feeding?kollaThanks(groups[0]):undefined
  let fed=false
  const stride=new T.InstancedBufferAttribute(new Float32Array(animals.length*4),4)
  sheep.geometry.setAttribute('stride',stride)
  trot(sheep.material,attention,feeding,!feeding)
  trot(sheep.customDepthMaterial!,attention,feeding,!feeding)
  // Sheep move between the markers. Do not cull them using the
  // cached bound from their starting positions.
  sheep.frustumCulled=false
  sheep.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const shade=new T.InstancedMesh(new T.CircleGeometry(1,12).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({color:0x281b24,transparent:true,opacity:.24,depthWrite:false}),animals.length)
  shade.frustumCulled=false
  shade.name='Heim · hoof shadows'
  const pose=new T.Matrix4(),scale=new T.Vector3()
  // The modelled sheep of the valley walk in their places, Kolla with her bell.
  const kolla=animals.findIndex(a=>a.black)
  const cast=standIns(sheep,ground,{coats:animals.map((a,i)=>a.black?'black':i%2?'clean':'white'),night:light==='aurora',bell:kolla<0?undefined:kolla,
    collars:feeding?undefined:animals.map((_,i)=>[0xff5b42,0x229c98,0x6c64c1][Math.min(i,2)]),mind(i,body) {
      const calls=stride.getZ(i)
      if(feeding) { body.graze=.62*calls; body.chew=1; if(calls>.4)body.look=0 }
      else if(calls>.2) { body.perk=Math.max(body.perk,calls); body.graze=0 }
      if(animals[i].black && (fed||attention.value>.15)) { body.graze=0; body.look=body.perk=1 }
      if(fed&&thanks&&animals[i].black) { body.lookX=thanks.to.x; body.lookZ=thanks.to.z }
    }})
  if(cast)shade.material.visible=false
  const crowd=feeding?undefined:flockCrowd(site,groups,pen,gateYaw)
  root.add(scene,sheep,shade)
  // Start at the saved goal. The illustrated page suspends world updates,
  // so the third ewe gets her turn on the first drive frame after the page.
  let previous=stops.indexOf(story.goal),takeoff=-Infinity
  // Every ewe in earshot of a Kvitta looks up, and one of them bleats back.
  let answered:Honk|undefined
  return (run,dt,time)=>{
    const honk=story.honk
    if(honk!==answered) {
      answered=honk
      if(honk && animals.some(a=>inEarshot(honk,a.x,a.z)))site.horn?.('bleat')
    }
    clock.value=time
    const complete=story.phase==='outro'||story.phase==='done'
    // The drawn page or the road was the last picture: she is simply there in the next one.
    if(complete&&!fed&&thanks&&kolla>=0) {
      const a=animals[kolla]
      a.dest.set(thanks.x,0,thanks.z)
      a.x=thanks.x
      a.z=thanks.z
      a.yaw=a.feedYaw=thanks.yaw
    }
    fed=complete&&!!thanks
    const cue=!feeding&&story.phase==='intro'?time:0
    attention.value=T.MathUtils.smoothstep(cue,2.08,3.1)*(1-T.MathUtils.smoothstep(cue,4.25,5.37))
    const pack=story.phase==='drive' && !story.game && story.goal.action==='pen'?homeward:undefined
    pack?.update(run,dt)
    const forwardX=Math.sin(run.yaw), forwardZ=-Math.cos(run.yaw)
    const active=stops.indexOf(story.goal)
    if(feeding || site.motion===false || story.phase!=='drive' || story.game || run.recovered) {
      takeoff=-Infinity
    } else if(active!==previous) {
      takeoff=dt>0 && active===previous+1 ? time-dt : -Infinity
    }
    if(!story.game)previous=active
    // A 60 cm leap clears the confetti at driving distance. The ewe
    // carries on horizontally at the same pace as her flock.
    const flight=Math.min(.7,time-takeoff)
    const lift=4.9*flight*(.7-flight)
    let visible=false
    for(let i=0;i<animals.length;i++) {
      const a=animals[i]
      const called=complete||stops.indexOf(groups[a.g])<active
      let x=a.home.x,z=a.home.z
      if(called) {
        if(pack) {
          const aim=pack.aim(i,a)
          x=aim.x
          z=aim.z
        } else if(feeding||complete) {
          x=a.dest.x
          z=a.dest.z
        } else {
          const lane=(a.g-1)*2.3+.4*Math.sin(a.g)
          const lead=7.8+1.63*Math.sin(a.g*3.82)+Math.min(5,Math.abs(run.speed)*.38)
          x=run.x+forwardX*lead-forwardZ*lane
          z=run.z+forwardZ*lead+forwardX*lane
        }
      }
      const tx=x-a.x,tz=z-a.z, distance=Math.max(.001,Math.hypot(tx,tz))
      const fraction=pack?Math.min(1,dt*3,dt*Math.min(16.8,Math.abs(run.speed)+6.5)/distance):
        Math.min(1,dt*Math.min(2.6,Math.max(6,Math.abs(run.speed)+4)/distance))
      x=a.x+tx*fraction
      z=a.z+tz*fraction
      // A strict personal space boundary holds even if a reset puts
      // the vehicle at the centre of an animal's previous pose.
      // The feed rig extends well behind the tractor. The closest point
      // on its centreline keeps the animals clear of the trailer too.
      const behind=feeding?T.MathUtils.clamp((run.x-x)*forwardX+(run.z-z)*forwardZ,0,5.9):0
      const cx=run.x-forwardX*behind,cz=run.z-forwardZ*behind
      const dx=x-cx,dz=z-cz,range=Math.hypot(dx,dz)
      if(range<4.45) {
        x=cx+4.45*(range>.001?dx/range:-forwardZ)
        z=cz+4.45*(range>.001?dz/range:forwardX)
      }
      const moved=Math.hypot(x-a.x,z-a.z)
      const resting=feeding?a.feedYaw:complete||(!called&&range<14)?Math.atan2(run.x-x,run.z-z)+.34:a.yaw
      const heading=moved>.015*dt?Math.atan2(x-a.x,z-a.z):resting
      const turn=heading-a.yaw
      a.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*8)
      a.x=x
      a.z=z
      if(site.motion!==false)a.cycle+=moved*4.5
      stride.setXY(i,a.cycle,site.motion===false?0:Math.min(1,moved/Math.max(.001,dt*2)))
      if(feeding) {
        // Use the actual position after the rig has pushed a ewe aside.
        const gap=Math.hypot(x-a.dest.x,z-a.dest.z)
        stride.setZ(i,called&&!(fed&&a.black)?1-T.MathUtils.smoothstep(gap,.42,.94):0)
        stride.setW(i,1/a.size)
      } else {
        stride.setZ(i,Math.max(pack?.perk(i)??0,site.motion===false?0:heard(honk,x,z,story.clock)))
        stride.setW(i,i)
      }
      if(range<175)visible=true
      const y=ground(x,z)
      // Kolla wears a bell. A child can find her by ear.
      if(a.black)ring('kolla',x,y,z,moved/Math.max(.001,dt))
      const c=Math.cos(a.yaw)*.5,s=Math.sin(a.yaw)*.5
      pose.makeRotationY(a.yaw).setPosition(x,y+(a.g===active-1?lift:0),z)
      pose.elements[1]=ground(x+c,z-s)-ground(x-c,z+s)
      pose.elements[9]=ground(x+s,z+c)-ground(x-s,z-c)
      pose.scale(scale.setScalar(a.size))
      sheep.setMatrixAt(i,pose)
      pose.scale(scale.set(.47,1,.76)).setPosition(x,y+.033,z)
      shade.setMatrixAt(i,pose)
    }
    sheep.visible=shade.visible=visible
    sheep.instanceMatrix.needsUpdate=shade.instanceMatrix.needsUpdate=stride.needsUpdate=true
    cast?.follow(dt,run.x,run.z)
    crowd?.(run,dt,complete?groups.length:groups.filter(g=>stops.indexOf(g)<active).length,complete)
  }
}
