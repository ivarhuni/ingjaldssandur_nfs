import { MathUtils } from 'three'
import { featureAnchor } from './course-cards'
import { coral, Craft, gold, ink, snow, wood, type Festival } from './race-festival-kit'

// A puppet booth on a hay wagon. The wool and collar colours follow
// the three sheep from the family's story book.
export function hayWagon(fair:Festival) {
  const row=fair.place('Sæból 3 · puppet wagon',featureAnchor('saebol-3.parade','parade.wagon'),138,0,1.57)
  const eye=fair.track.at(featureAnchor('saebol-3.parade','parade.view')).position
  row.rotation.y=Math.atan2(eye.x-row.position.x,eye.z-row.position.z)
  const p=new Craft(),straw=0xffc854,red=0xd3232c
  for(const s of [-1,1]){
    const x=8.8*s
    const y=fair.foot(row,x)+2.36
    p.bar(ink,2.53,[x,y,2.7],[x,y,4.8],20)
    p.bar(red,1.99,[x,y,4.72],[x,y,4.97],20)
    p.bar(gold,.7,[x,y,4.86],[x,y,5.13],10)
    p.box(wood,[1.2,4,1.2],[x,y+.76,2.68])
  }
  p.box(red,[26,3.2,8],[0,4.71,0])
  p.box(wood,[26.6,.55,8.57],[0,3.18,0])
  p.box(gold,[26.6,.43,8.4],[0,6.23,0])
  for(let i=0;i<10;i++){
    const x=2.6*i-11.7
    p.facet(i%2?gold:snow,[x-1.28,6,4.1],[x,3.67,4.28],[x+1.28,6,4.1])
    p.puff(i%2?straw:0xe49b31,[x,6.49,.18],[1.87,1.08,3.84],.12,7)
  }
  fair.mount(row,p,'Hay and parade wheels')

  function puppet(name:string,wool:number,mask:number,collar:number) {
    p.shine(wool,.42)
    p.puff(wool,[0,-1,0],[5.06,4.9,3.1],0,12)
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5
      p.puff(wool,[4.13*Math.cos(a),4.53*Math.sin(a)-.48,.78],[1.64,1.45,1.91],a,8)
    }
    p.shine(collar,.53)
    p.puff(collar,[0,-3.2,2],[4.52,1.06,1.82])
    p.shine(mask,.28)
    p.puff(mask,[0,.53,2.91],[3.76,3.69,2.11],0,12)
    for(const s of [-1,1]){
      p.puff(mask,[s*4.5,1.76,2.71],[2.23,1.1,1.04],s*.24)
      p.puff(0xff9d91,[s*4.82,1.68,3.52],[1.38,.54,.31],s*.24,8)
    }
    p.shine(wool,.56)
    for(let i=-1;i<=1;i++)p.puff(wool,[i*1.95,4.57-.46*i*i,3.06],[1.68,1.34,1.56],-.28*i)
    for(const s of [-1,1]){
      const x=s*1.48
      p.shine(snow,.78)
      p.puff(snow,[x,1.01,4.76],[1.08,1.27,.54])
      p.shine()
      p.puff(0x101429,[x,.93,5.22],[.62,.83,.27],0,8)
      p.shine(snow,.98)
      p.puff(snow,[x-.2,1.26,5.45],[.21,.25,.1],0,6)
    }
    p.shine(0xffa199,.29)
    p.puff(0xffb59a,[0,-1.19,4.49],[2.21,1.32,.85])
    p.shine()
    p.puff(ink,[0,-.79,5.31],[.48,.33,.14],0,7)
    p.pipe(ink,.13,[[-1,-1.39,5.29],[0,-1.81,5.29],[1,-1.39,5.29]],6)
    return fair.mount(row,p,name)
  }
  const kolla=puppet('Kolla',0x343955,0x181c30,coral)
  const cream=puppet('Cream fleece',0xfff2ce,0x803f22,0x229d98)
  const white=puppet('White fleece',0xfffefa,0x334364,0x7559da)
  p.shine(gold,1.3)
  p.bar(gold,1.45,[0,-2.23,0],[0,-.4,0],12,.75)
  p.puff(gold,[0,-.49,0],[.72,.71,.73])
  p.shine(snow,.71)
  p.bar(snow,1.59,[0,-2.37,0],[0,-2.08,0],12)
  p.shine()
  p.puff(ink,[0,-2.5,0],[.41,.48,.43],0,7)
  const bell=fair.mount(row,p,'Kolla’s bell')
  kolla.add(bell)
  bell.position.set(0,-2.51,4.12)
  // Spring out together. A single swing or alternating bows give the
  // two routes distinct rhythms even at a distance.
  fair.puppets=(act,time)=>{
    kolla.visible=act===1
    cream.visible=white.visible=act===2
    if(!act)return
    const t=time??2
    const rise=MathUtils.smoothstep(t,0,.12)
    const wave=time===undefined?0:Math.sin(8.7*t)*Math.sin(Math.PI*Math.min(1,t/1.9))
    if(act===1){
      kolla.position.set(0,6+rise*7.5+.58*wave,0)
      kolla.scale.setScalar(1.18*rise)
      kolla.rotation.z=.14*wave
      bell.rotation.z=.69*wave
    } else {
      const y=6+rise*6.5
      cream.position.set(-6.82,y+1.12*wave,0)
      white.position.set(6.82,y-1.12*wave,0)
      cream.scale.setScalar(.88*rise)
      white.scale.setScalar(.88*rise)
      cream.rotation.z=.1+.16*wave
      white.rotation.z=-.1+.16*wave
    }
  }
}
