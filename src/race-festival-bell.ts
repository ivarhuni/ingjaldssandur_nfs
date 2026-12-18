import * as T from 'three'
import { featureAnchor, featureLink } from './course-cards'
import { makeTrackFrame } from './tracks'
import { makeJumpPose, sampleJump } from './race-jumps'
import { coral, Craft, gold, ink, pivot, sea, snow, tau, type Festival } from './race-festival-kit'

const smooth=T.MathUtils.smoothstep

// Two wool streamers carry the same cog and chevrons as the fork.
// Each has one brass hook. A caught bell stays with its own streamer.
function streamer(fair:Festival,root:T.Group,side:number) {
  const p=new Craft(),dye=side<0?coral:sea
  function pennant(tint:number,s:number,z:number) {
    p.cut(tint,[[-2.16,-1.67],[1.08,-1.67],[3.15,0],[1.08,1.67],[-2.16,1.67]]
      .map(([x,y])=>[x*s*side,y*s]),z,.12)
  }
  p.shine()
  pennant(ink,1.1,0)
  p.shine(snow,.38)
  pennant(snow,1,.1)
  p.shine(dye,.42)
  pennant(dye,.91,.2)
  p.shine()
  if(side<0){
    const teeth:[number,number][]=[]
    for(let i=0;i<8;i++)for(const a of [-.5,-.23,.23,.5]){
      const r=Math.abs(a)>.3?.86:1.26,t=(i+a)*tau/8
      teeth.push([Math.cos(t)*r,Math.sin(t)*r])
    }
    p.cut(ink,teeth,.34)
    p.shine(gold,.71)
    p.add(gold,new T.TorusGeometry(.59,.22,5,16).translate(0,0,.47))
    p.shine()
  } else {
    for(const x of [-.91,.22]){
      p.cut(ink,[[x-.5,-1.13],[x+.4,-1.13],[x+1.18,0],[x+.4,1.13],[x-.5,1.13],[x+.27,0]],.37)
      p.shine(snow,.66)
      p.cut(snow,[[x-.24,-.96],[x+.32,-.96],[x+.99,0],[x+.32,.96],[x-.24,.96],[x+.44,0]],.48)
      p.shine()
    }
  }
  p.shine(0xffbd59,.47)
  p.add(gold,new T.TorusGeometry(.52,.13,6,14,5.1).rotateZ(1.54).translate(0,-2.25,0))
  p.shine(dye,.34)
  for(const s of [-1,1])p.cloth(dye,9,(t,k)=>[
    -side*(1.76+1.9*t),.65*s+.32*k+.34*Math.sin(3.6*t)-t*t,-t*3,
  ],.28)
  return fair.mount(root,p,side<0?'Cog pennant':'Boost pennant')
}

function bells(fair:Festival,root:T.Group) {
  const p=new Craft()
  p.shine(0xffab45,.62)
  p.bar(0xffc253,.078,[0,.1,0],[0,1.46,0],6)
  p.add(gold,new T.TorusGeometry(.19,.078,5,10).translate(0,.24,0))
  p.bar(0xff9818,.92,[0,-1.26,0],[0,-.19,0],14,.51)
  p.puff(gold,[0,-.26,0],[.56,.51,.56])
  p.shine(0xffd876,1.1)
  p.bar(gold,1.13,[0,-1.48,0],[0,-1.12,0],14,.91)
  p.bar(snow,1.13,[0,-1.49,0],[0,-1.38,0],14)
  p.shine()
  p.bar(ink,1.04,[0,-1.56,0],[0,-1.5,0],14)
  p.puff(ink,[0,-1.66,0],[.33,.37,.33],0,8)
  p.shine(snow,.78)
  p.puff(snow,[-.33,-.66,.62],[.11,.33,.11],-.28,6)
  const source=fair.mount(root,p,'Brass and ivory')
  root.remove(source)
  const mesh=new T.InstancedMesh(source.geometry,source.material,3)
  mesh.name='Brekka bells'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(mesh)
  return mesh
}

// The relay arrives with the call, dips under the first ramp and leaves
// after the fork gate.
const call=featureAnchor('brekka.bell','bell.call'),gate=featureAnchor('brekka.bell','bell.gate')
const ramp=featureLink('brekka.bell','bell.ramp')?.start ?? NaN

export function bellFlight(fair:Festival) {
  const root=pivot(fair.root,'Brekka · bell relay',0,300)
  const flags=[streamer(fair,root,-1),streamer(fair,root,1)]
  const brass=bells(fair,root),hanger=new T.Object3D()
  const frame=makeTrackFrame(),jump=makeJumpPose()
  function hang(flag:T.Mesh,x:number,y:number,size:number,angle:number) {
    hanger.position.set(x,y,.38)
    hanger.scale.setScalar(size)
    hanger.rotation.z=angle
    hanger.updateMatrix()
    brass.setMatrixAt(brass.count++,hanger.matrix.premultiply(flag.matrix))
  }

  fair.bells=(pose,station,seconds,motion)=>{
    root.visible=false
    if(!pose?.side)return
    const d=motion?station:pose.at
    if(d<call-1||d>=gate+105)return
    const arrive=motion?smooth(d,call-1,call+9):1
    const depart=motion?smooth(d,gate+61,gate+105):0
    const {position,forward,right}=fair.track.at(d,frame)
    sampleJump(fair.track,d,0,jump)
    root.position.copy(position).addScaledVector(forward,26)
    root.position.y+=jump.lift+7.25+depart*26
    root.rotation.y=Math.atan2(-right.z,right.x)
    root.visible=true
    brass.count=0
    for(let i=0;i<2;i++){
      const side=i?1:-1,flag=flags[i]
      const chosen=pose.side===side
      const caught=!!(pose.mask & 1<<i)
      const invite=pose.invited===side
      const wave=motion?Math.sin(seconds*3+i):0
      const landing=pose.result?motion?smooth(pose.resultAge,0,.38):1:0
      const success=chosen&&pose.result==='caught'
      const ring=motion&&success?Math.sin(landing*Math.PI):0
      const open=motion?smooth(pose.choiceAge,0,.15):1
      const small=invite?.7:.49
      const scale=chosen?.76+.24*open+.15*ring:small+(.76-small)*(1-open)
      flag.scale.setScalar(scale*arrive)
      const dip=1.75*smooth(d,ramp,ramp+28)*(1-smooth(d,ramp+57,ramp+88))
      flag.position.set(side*12+(side<0?3.4*smooth(d,ramp-22,ramp+45):0),.36*wave+.6*ring-dip,0)
      flag.rotation.set(0,-side*.26,side*.04+wave*(invite?.18:.062))
      flag.updateMatrix()
      if(caught&&!success)hang(flag,chosen?-side*1.16*(1-landing):0,-2.48,1,.15*wave)
      if(!chosen)continue
      const fly=motion&&pose.locked?smooth(pose.elapsed,0,.47):0
      const miss=pose.result&&!success?landing:0
      const swing=motion?.44*Math.sin(seconds*6)*fly:0
      const out=1-landing
      const x=side*(1.4+.8*fly)*out
      if(miss<1)hang(flag,x,-2.48+(.28+.35*wave)*out-4*miss*miss,1.18-.18*landing-miss,swing*out+ring*side*.41)
    }
    brass.visible=brass.count>0
    brass.instanceMatrix.needsUpdate=true
    brass.computeBoundingSphere()
  }
}
