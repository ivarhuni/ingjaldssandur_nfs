// Headless contact sheets of how Aron Máni and Jói afi act, in the game's own light:
//   node scripts/acting-stills.mjs <folder> [aron] [joi] [pair] [car] [faces] [props] [all]
// No sheet names means every one. A row is one gesture and its columns are times on its
// clock. 'all' is the short sheet: each gesture once, at its best moment. It opens no window
// (scripts/test-browser.mjs). On the shared machine run it under the GPU lock.
import {mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {chromium} from 'playwright-core'
import {createServer, normalizePath} from 'vite'
import {testBrowser} from './test-browser.mjs'

const all=['aron','joi','pair','car','faces','props','all']
const [folder,...wanted]=process.argv.slice(2)
if(!folder||wanted.some(job=>!all.includes(job.split(':')[0])))throw new Error('node scripts/acting-stills.mjs <folder> ['+all.join('] [')+']')
const jobs=wanted.length?wanted:all
const root=resolve(import.meta.dirname,'..'), out=resolve(folder)
await mkdir(out,{recursive:true})

// The page and its entry exist only here, so nothing of this ships with the game.
const entry=normalizePath(join(root,'src/acting-stills-entry.ts'))
const code=`
import * as T from 'three'
import {activateGraphics} from './graphics'
import {makeSky,applySkyLighting} from './sky'
import {Multisample} from './multisample'
import {setGrade} from './grade'
import {sceneToneMapping} from './hdr'
import {tracks} from './tracks'
import {makeHeroes} from './story-acting-rig'
import {chalkDrawn,heroGestures,heroPose,heroStage} from './story-acting'
Object.assign(window,{game:{T,activateGraphics,makeSky,applySkyLighting,Multisample,setGrade,tracks,makeHeroes,chalkDrawn,heroGestures,heroPose,heroStage}})
`
const page='<!doctype html><html lang="is"><meta charset="utf-8"><title>Acting</title><link rel="icon" href="data:,">'+
  '<body style="margin:0"><script type="module" src="/src/acting-stills-entry.ts"></script>'

function studio() {
  const {T,activateGraphics,makeSky,applySkyLighting,Multisample,setGrade,tracks,makeHeroes,chalkDrawn,heroPose,heroStage}=window.game
  activateGraphics({quality:'high'})
  const renderer=new T.WebGLRenderer({alpha:false,preserveDrawingBuffer:true})
  renderer.toneMapping=sceneToneMapping
  const resolve=new Multisample(renderer), camera=new T.PerspectiveCamera(20,1,.04,6500), place=tracks.find(t=>t.id==='airport')
  const worlds=Object.fromEntries(['day','aurora'].map(light=>{
    const scene=new T.Scene(), sky=makeSky(place,light,false)
    scene.add(sky.root)
    scene.fog=new T.FogExp2(sky.fog,sky.density)
    applySkyLighting(scene,place,light,false)
    const grass=new T.Mesh(new T.PlaneGeometry(3200,2800).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x587449}))
    grass.position.set(0,-.01,-900)
    scene.add(grass)
    return [light,{scene,sky}]
  }))
  const paint=hex=>new T.MeshStandardMaterial({color:hex,roughness:.8})
  const hay=paint(0xd9b65a), dark=paint(0x23262d), steel=paint(0x9aa3ab), wood=paint(0x8a5f38), slate=paint(0x1f3a33), water=paint(0x4fb3c4), shell=paint(0xb8202c)
  const pairs=new Map()
  const heroes=suit=>{
    if(!pairs.has(suit)){pairs.set(suit,makeHeroes(suit))}
    for(const p of pairs.values())p.root.visible=false
    const p=pairs.get(suit)
    p.root.visible=true
    return p
  }
  // What the stage says is there, as plain blocks, in the actor's own centimetres.
  const set=new T.Group()
  const block=(parent,geometry,material,x,y,z)=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m}
  const furnish=(rig,who,props,stage,pose)=>{
    const g=new T.Group(), s=heroStage(who,stage)
    g.scale.setScalar(.01)
    rig.add(g)
    set.userData.made.push([rig,g])
    for(const prop of props) {
      if(prop==='bale')block(g,new T.BoxGeometry(95,s.seat,62),hay,0,s.seat/2,(who==='aron'?11:18)-31)
      if(prop==='seat') {
        const hip=who==='aron'?51:81
        block(g,new T.BoxGeometry(46,12,44),dark,0,hip-11,2)
        block(g,new T.BoxGeometry(46,who==='aron'?52:62,10),dark,0,hip+20,-19)
      }
      if(prop==='wheel') {
        const m=block(g,new T.TorusGeometry(s.wheel.r,1.35,10,40),dark,...s.wheel.at)
        m.rotation.x=s.wheel.tilt
        block(m,new T.BoxGeometry(s.wheel.r*2,3,2),dark,0,0,0)
      }
      if(prop==='door') {
        const side=-s.beside
        block(g,new T.BoxGeometry(3,34,70),shell,side*(s.sill[0]+2),s.sill[1]-18,s.sill[2]+4)
        block(g,new T.BoxGeometry(3,3,70),shell,side*(s.sill[0]-14),s.sill[1]+(who==='aron'?51:44),s.sill[2]+4)
      }
      if(prop==='dash')block(g,new T.CylinderGeometry(2,2,2,16).rotateX(Math.PI/2),steel,s.key[0],s.key[1],s.key[2]+6)
      if(prop==='handle') {
        const {at:[x,y,z],kind}=s.handle, back=s.handle.give*pose.pulled
        if(kind==='bar') {
          block(g,new T.CylinderGeometry(1.5,1.5,26,12).rotateZ(Math.PI/2),steel,x,y,z-back)
          for(const side of [-1,1])block(g,new T.BoxGeometry(2.4,3,15),steel,x+side*13,y,z+6.5-back)
          block(g,new T.BoxGeometry(60,50,4),wood,x,y,z+15-back)
        } else if(kind==='cord')block(g,new T.CylinderGeometry(.9,.9,90,8),steel,x,y+20-back,z-.35*back)
        else block(g,new T.CylinderGeometry(1.4,1.4,120,10).rotateX(Math.PI/2),steel,x,y,z+45-back)
      }
      if(prop==='board') {
        const c=document.createElement('canvas'), b=c.getContext('2d'), w=s.board.width*1.7, h=s.board.width*1.4
        c.width=680
        c.height=560
        b.fillStyle='#1f3a33'
        b.fillRect(0,0,680,560)
        b.strokeStyle='#f6f3e6'
        b.lineWidth=7
        b.lineCap=b.lineJoin='round'
        for(const line of chalkDrawn(pose.drawn)) {
          b.beginPath()
          // From behind him the board's +x is on his left.
          line.forEach(([x,y],i)=>b[i?'lineTo':'moveTo'](340-(x-.5)*400,280-(y-.4)*400))
          b.stroke()
        }
        const map=new T.CanvasTexture(c)
        map.colorSpace=T.SRGBColorSpace
        const m=block(g,new T.PlaneGeometry(w,h).rotateY(Math.PI),new T.MeshStandardMaterial({map,side:T.DoubleSide}),...s.board.at)
        m.castShadow=false
      }
      if(prop==='pot') {
        const [x,y,z]=s.pot
        block(g,new T.CylinderGeometry(19,15,18,24,1,true),wood,-x,y-7,z)
        block(g,new T.CylinderGeometry(18.5,18.5,1,24),water,-x,y-.5,z)
      }
    }
  }
  const still=({suit='rally',who='aron',acts=[],stage={},props=[],t=0,yaw=0,lift=.06,range=4.4,fov=17.5,w=250,h=420,aim,look,apart=.62,light='day'})=>{
    const pair=heroes(suit), both=who==='both', {scene,sky}=worlds[light]
    scene.add(pair.root)
    setGrade(light,false)
    for(const [parent,g] of set.userData.made??[]) {
      parent.remove(g)
      g.traverse(n=>{if(n.isMesh){n.geometry.dispose();if(n.material.map){n.material.map.dispose();n.material.dispose()}}})
    }
    set.userData.made=[]
    pair.aron.rig.visible=both||who==='aron'
    pair.joi.rig.visible=both||who==='joi'
    // The other one stands where the stage says he is.
    pair.aron.rig.position.set(both?-apart/2:0,both&&stage.aron?.raised||0,0)
    pair.joi.rig.position.set(both?apart/2:0,0,0)
    pair.aron.rig.rotation.y=pair.joi.rig.rotation.y=0
    const of=id=>both?stage[id]??{}:stage
    const toward=id=>act=>Array.isArray(act.way)?{yaw:act.way[0],pitch:act.way[1]}:undefined
    const poses={aron:heroPose('aron',acts,t,toward('aron'),Infinity,of('aron')),joi:heroPose('joi',acts,t,toward('joi'),Infinity,of('joi'))}
    for(const id of ['aron','joi'])pair[id].bust(poses[id].seat==='car')
    pair.apply(poses)
    for(const id of ['aron','joi'])if(both||who===id)furnish(pair[id].rig,id,both?props[id]??[]:props,of(id),poses[id])
    scene.updateMatrixWorld(true)
    const child=who==='aron', head=pair[child?'aron':'joi'].rig.getObjectByName('Head')
    const target=look==='face'?head.localToWorld(new T.Vector3(0,13.5,0)):new T.Vector3(...(aim??(both?[0,.95,0]:[0,child?.62:.92,0])))
    camera.position.set(target.x+Math.sin(yaw)*range,target.y+lift,target.z+Math.cos(yaw)*range)
    camera.fov=fov
    camera.aspect=w/h
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    sky.update(0,camera,false)
    resolve.draw(scene,camera,4)
    return renderer.domElement
  }
  window.sheet=rows=>{
    const wide=c=>c.w??250, high=c=>c.h??420
    const pad=6, bar=22, width=Math.max(...rows.map(r=>r.reduce((s,c)=>s+wide(c)+pad,pad)))
    const heights=rows.map(r=>Math.max(...r.map(high))), canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=heights.reduce((s,h)=>s+h+bar+pad,pad)
    const g=canvas.getContext('2d')
    g.fillStyle='#0e1624'
    g.fillRect(0,0,canvas.width,canvas.height)
    let y=pad
    rows.forEach((row,i)=>{
      let x=pad
      for(const cell of row) {
        g.drawImage(still(cell),x,y+bar)
        g.fillStyle='#dce4f0'
        g.font='600 15px sans-serif'
        g.fillText(cell.name,x+2,y+16)
        x+=wide(cell)+pad
      }
      y+=heights[i]+bar+pad
    })
    return canvas.toDataURL()
  }
}

const act=(who,what,more={})=>({who,t:0,do:what,...(more.way?{toward:'there'}:{}),...more})
/** One gesture at several times. */
const strip=(name,cell,times)=>times.map((t,i)=>({...cell,t,name:(i?'':name+' ')+t.toFixed(2)}))
const one=(who,what,times,more={},cell={})=>strip(what,{who,acts:[act(who,what,more)],...cell},times)
const body={aron:{range:4.8,aim:[0,.66,0]},joi:{range:6.8,h:440,aim:[0,.96,0]}}
const heldHigh=child=>({aim:[0,child?.74:1.05,0],range:child?5.4:7.5})
const bust={aron:{look:'face',range:1.6,w:250,h:280},joi:{look:'face',range:1.6,w:250,h:280}}
const solo=who=>{
  const child=who==='aron', b=body[who], f=bust[who], s=child?1:-1, up=child?-.45:.4
  const g=(what,times,more,cell)=>one(who,what,times,more,{...b,...cell})
  const close=(what,times,more,cell)=>one(who,what,times,more,{...f,...cell})
  const bale={stage:{seat:child?52:60},props:['bale'],yaw:s*.5}
  const keyhole=child?{stage:{key:[-12,74,27]}}:{}
  const seated=(what,times,more={},cell={})=>strip('sit + '+what,{who,...b,...bale,...cell,acts:[{who,t:-9,do:'sit'},act(who,what,more)]},times)
  return {
    look:[
      close('glance',[0,.1,.2,.4,.9,1.3],{way:[s*.9,up]}),
      close('lookUp',[0,.15,.35,.7,1.4,1.9]),
      close('sideEye',[0,.1,.4,.8,.95]),
      close('wink',[0,.05,.15,.32,.4,.7]),
      close('brows',[0,.1,.3,.6,.9]),
      close('nod',[0,.1,.2,.35,.55,.8]),
    ],
    body:[
      [...g('hero',[0,.15,.3,.7,1.8]),...g('hero',[1],{},{yaw:.7})],
      g('hop',[.1,.16,.25,.33,.4,.5],{},{yaw:.35,w:290}),
      g('bounce',[.1,.19,.28,.37,.6],{},{yaw:.35}),
      g('lean',[0,.3,.8],{way:[s*.7,0]}),
      [...strip('sit',{who,...b,...bale,acts:[act(who,'sit',{face:child?'smile':undefined})]},[0,.4,.8]),...strip('sit side',{who,...b,...bale,yaw:Math.PI/2,acts:[act(who,'sit')]},[.5]),...strip('sit back',{who,...b,...bale,yaw:2.6,acts:[act(who,'sit')]},[.5])],
      seated('stand',[0,.15,.3,.45,.6,.7],{},{yaw:s*.9,props:[]}),
    ],
    hands:[
      g('point',[.2,.35,.6,1,1.7],{way:[-s*.5,-.1]},{yaw:.3,w:300}),
      g('reach',[.2,.4,.7,1.4,1.7],{way:[0,.1]},{yaw:.7}),
      g('wave',[.15,.4,.55,.7,.85,1.6],{},{w:290}),
      g('raise',[.2,.5,1,1.8,2.1],{},heldHigh(child)),
      g('greet',[.1,.2,.35,.5,.9,1.3],{},{w:290}),
    ],
    slow:[
      g('accuse',[.2,.5,.8,1,1.6,2.8],{way:[s*1.05,up]}),
      g('accuse',[.5,1,1.6],{way:[s*1.05,up]},{yaw:s*.9}),
      g('pull',[.15,.3,.5,.8,1.4,1.9],{},{yaw:1.1,props:['handle']}),
      g('pull',[.3,1.2],{},{yaw:.6,props:['handle'],stage:{handle:{at:child?[0,92,22]:[0,132,32],kind:'cord',give:12}}}).concat(
        g('pull',[.3,1.2],{},{yaw:.9,props:['handle'],stage:{handle:{at:child?[0,66,26]:[0,104,40],kind:'rope',give:12}}})),
    ],
    things:[
      g('torch',[0,.2,.45,.6,1.5,2.2],{way:[-s*.35,-.05]},{yaw:.5,aim:[-.08*s,b.aim[1],0]}),
      [...g('torch',[.5],{dur:3},{yaw:.4}),...seated('torch',[.5],{dur:3}),...seated('torch',[.5],{dur:3},{yaw:-s*.5}),...seated('torch',[.5],{dur:3},{yaw:s*1.5})],
      g('torch',[.45,.6,1.5],{way:[-s*.35,-.05]},{yaw:s*.9,light:'aurora',w:420,aim:[-s*.35,child?.7:1,.2],range:child?5:6.4}),
      g('chalk',[.2,.5,1.2,2,2.9],{},{yaw:2.6,props:['board']}),
      g('chalk',[.5,1.2,2],{},{yaw:1.75,props:['board']}),
      g('hatOn',[.1,.3,.45,.58,.75,.9,1.5],{},{w:220,...heldHigh(child)}),
    ],
    more:[
      g('pat',[.15,.3,.42,.6,.8,1.2],{},{yaw:.5}),
      g('dip',[.2,.45,.62,.78,.9,1.2,1.7],{},{yaw:-.6,props:['pot'],w:210}),
      g('key',[.15,.3,.4,.55,.9],{},{yaw:-.6,props:['dash'],...keyhole}),
      close('hatOn',[.3,.5,.66,.8,.9,1.4],{},{range:2}),
      close('hatOn',[.5,.8,.9,1.4],{},{yaw:1,range:2}),
    ],
  }
}
const duo={who:'both',w:400,h:480,range:6,fov:19}
// The cabin is staged relative to Jói's feet. The actors sit on different
// cushions. The driver's eyes are 13.5 cm higher than the passenger's.
const car={aron:{raised:.445},joi:{}}
const pairs=[
  strip('tuckHair',{...duo,acts:[act('joi','tuckHair')],yaw:-.15},[0,.3,.55]),
  strip('tuckHair',{...duo,acts:[act('joi','tuckHair')],yaw:-.15},[.9,1.6,2.1]),
  strip('tuckHair close',{...duo,acts:[act('joi','tuckHair')],look:undefined,aim:[-.28,1.08,.05],range:1.9,yaw:-.1},[.5,.7,.95]),
  strip('tuckHair close',{...duo,acts:[act('joi','tuckHair')],look:undefined,aim:[-.28,1.08,.05],range:1.9,yaw:-.1},[1.7,2.05,2.2]),
  strip('handOnShoulder',{...duo,acts:[act('joi','handOnShoulder')],yaw:0},[.2,.4,1]),
  strip('handOnShoulder close',{...duo,acts:[act('joi','handOnShoulder')],aim:[-.2,.95,.0],range:2.2},[.55,1]).concat(
    strip('from behind',{...duo,acts:[act('joi','handOnShoulder')],aim:[-.2,.95,.0],range:2.4,yaw:2.8},[1])),
  strip('two greetings',{...duo,acts:[act('joi','greet'),act('aron','greet',{t:.25})]},[.4,1]).concat(
    strip('both accuse',{...duo,acts:[act('joi','accuse'),act('aron','accuse')]},[1.4])),
]
const seats={stage:car,props:{aron:['seat'],joi:['seat','wheel','dash']},apart:.72,aim:[0,1.2,0],range:4,fov:19,w:430,h:380}
// Both open windows and both heads need to fit when the two lean out.
const outWindows={...seats,aim:[0,1.45,0],range:6.3}
const ride=[act('joi','sit',{t:-9}),act('aron','sit',{t:-9})]
const cars=[
  strip('hands on the wheel',{...duo,...seats,acts:ride},[0]).concat(strip('from afi\'s side',{...duo,...seats,acts:ride,yaw:.9},[0]),strip('from Aron\'s side',{...duo,...seats,acts:ride,yaw:-.9},[0])),
  strip('Massey, ten to two',{who:'aron',w:430,h:380,range:2.6,fov:19,aim:[0,.88,0],yaw:.7,acts:[act('aron','sit',{t:-9,face:'set'}),act('aron','nod')],stage:{drives:true},props:['seat','wheel']},[0,.15,.5]),
  strip('greet off the wheel',{...duo,...seats,acts:[...ride,act('joi','greet')]},[.15,.3,.8]),
  strip('greet close',{...duo,...seats,acts:[...ride,act('joi','greet')],aim:[.4,1.4,0],range:2,yaw:.2},[.15,.4,1.2]),
  strip('accuse',{...duo,...seats,acts:[...ride,act('aron','accuse',{do:'accuse'}),act('joi','accuse',{t:1})]},[.6,1.2,2.2]),
  strip('tuckHair',{...duo,...seats,acts:[...ride,act('joi','tuckHair')]},[.5,.8,2.06]),
  strip('key',{...duo,...seats,acts:[...ride,act('joi','key')],yaw:-.5},[.2,.5]).concat(strip('handOnShoulder',{...duo,...seats,acts:[...ride,act('joi','handOnShoulder')]},[1])),
  strip('leanOut',{...duo,...outWindows,props:{aron:['seat','door'],joi:['seat','wheel','door']},acts:[...ride,act('joi','leanOut'),act('aron','leanOut')]},[.2,.4,1]),
  strip('leanOut, torches',{...duo,...outWindows,props:{aron:['seat','door'],joi:['seat','wheel','door']},yaw:.6,acts:[...ride,act('joi','leanOut'),act('aron','leanOut'),act('aron','torch',{t:.6,way:[-.2,.05]}),act('joi','torch',{t:.6,way:[.2,.05]})]},[1,1.4]).concat(
    strip('sit + torch',{...duo,...seats,acts:[...ride,act('joi','torch',{dur:2}),act('aron','torch',{dur:2})]},[1])),
]
const mouths=['closed','smile','grin','set','oh']
const faces=[
  mouths.map(face=>({name:face,who:'aron',...bust.aron,acts:[act('aron','blink',{face,t:-3})],w:330,h:380,range:1.35})),
  mouths.map(face=>({name:face+', three-quarter',who:'aron',...bust.aron,yaw:.6,acts:[act('aron','blink',{face,t:-3})],w:330,h:380,range:1.35})),
  [['wink',.2],['sideEye',.4],['brows',.4],['blink',.08],['still',.5]].map(([what,t])=>({name:'joi '+what,who:'joi',...bust.joi,acts:[act('joi',what)],t,w:330,h:380,range:1.5})),
]
const props=[
  [['rally',.3],['sheep',.3],['bonfire',.3]].map(([suit,yaw])=>({name:'hat, '+suit,suit,who:'aron',...bust.aron,yaw,stage:{hat:true},w:330,h:380,range:1.6})).concat(
    {name:'hat, behind',who:'aron',...bust.aron,yaw:2.7,stage:{hat:true},w:330,h:380,range:1.6},{name:'hat, side',who:'aron',...bust.aron,yaw:1.57,stage:{hat:true},w:330,h:380,range:1.6}),
  [.3,1.57,3.14,-1].map(yaw=>({name:'afi\'s hat',who:'joi',...bust.joi,yaw,stage:{hat:true},w:330,h:380,range:1.95})),
  [{name:'greet, Aron',who:'aron',acts:[act('aron','greet')],t:.8,aim:[.25,.95,.1],range:1.5,w:330,h:380},{name:'greet, afi',who:'joi',acts:[act('joi','greet')],t:.8,aim:[-.33,1.45,.1],range:1.6,w:330,h:380},
    {name:'torch, Aron',who:'aron',acts:[act('aron','torch',{way:[-.35,-.05]})],t:.46,aim:[-.2,.8,.2],range:1.4,yaw:.9,w:330,h:380},{name:'chalk, Aron',who:'aron',acts:[act('aron','chalk')],t:1,aim:[.12,.88,.25],range:1.3,yaw:1.4,w:330,h:380,props:['board']},
    {name:'key, afi',who:'joi',acts:[act('joi','key')],t:.3,aim:[-.17,1.16,.4],range:1.2,yaw:-1,w:330,h:380}],
  [0,.65,1.2,Math.PI/2,-1.15].map(yaw=>({name:'jacket, afi',who:'joi',aim:[0,1.23,.04],w:330,h:380,range:2.75,yaw})),
  [{name:'point, afi',who:'joi',acts:[act('joi','point',{way:[-.5,0]})],t:1,aim:[-.4,1.24,.4],range:1.5,yaw:-.6,w:330,h:380},{name:'rest, Aron',who:'aron',aim:[.2,.5,0],range:1.4,yaw:.5,w:330,h:380},{name:'rest, afi',who:'joi',aim:[.28,.75,0],range:1.5,yaw:.5,w:330,h:380},
    {name:'hero, Aron',who:'aron',acts:[act('aron','hero')],t:1,aim:[.2,.6,0],range:1.4,yaw:.4,w:330,h:380},{name:'pat, afi',who:'joi',acts:[act('joi','pat')],t:.8,aim:[0,1,0],range:1.6,yaw:.4,w:330,h:380}],
]

const sheets={pair:pairs,car:cars,faces,props}
for(const who of ['aron','joi'])for(const [name,rows] of Object.entries(solo(who)))sheets[who+':'+name]=rows
// Each gesture once, at the moment it reads best.
const best=who=>{
  const child=who==='aron', s=child?1:-1, up=child?-.45:.4, cell={who,...body[who],w:228,h:380}, f={...cell,...bust[who],w:228,h:380,range:1.6}
  const g=(name,what,t,more={},c=cell,x={})=>({...c,...x,name,t,acts:[...(x.before??[]),act(who,what,more)]})
  const bale={stage:{seat:child?52:60},props:['bale'],yaw:s*.5,before:[{who,t:-9,do:'sit'}]}
  return [[
    g('glance','glance',.5,{way:[s*.9,up]},f),g('look up','lookUp',.9,{},f),g('wink','wink',.2,{},f),g('side-eye','sideEye',.4,{},f),g('brows','brows',.4,{},f),g('nod','nod',.17,{},f),g('hat on','hatOn',1,{},f,{range:child?1.65:1.95}),
  ],[
    g('hero stance','hero',1),g('hop','hop',.25,{},cell,{yaw:.35}),g('bounce','bounce',.28,{},cell,{yaw:.35}),g('sit','sit',.4,{face:child?'smile':undefined},cell,bale),g('sit, torch down','torch',1,{dur:2},cell,bale),g('lean','lean',.5,{way:[s*.7,0]}),g('raise','raise',1,{},cell,heldHigh(child)),
  ],[
    g('point','point',1,{way:[-s*.5,-.1]},cell,{yaw:.3,aim:[-.08*s,cell.aim[1],0]}),g('accuse','accuse',1.4,{way:[s*1.05,up]}),g('pull','pull',1.2,{},cell,{yaw:1.1,props:['handle']}),g('torch','torch',1,{way:[-s*.35,-.05]},cell,{yaw:.5,aim:[-.08*s,cell.aim[1],0]}),g('chalk','chalk',2,{},cell,{yaw:2.6,props:['board']}),g('greet','greet',.7),g('wave','wave',.7,{},cell,{aim:[s*.06,cell.aim[1],0]}),
  ],[
    g('reach','reach',.8,{},cell,{yaw:.7}),g('pat','pat',.8,{},cell,{yaw:.5}),g('dip','dip',.62,{},cell,{yaw:-.6,props:['pot']}),g('dip, ow','dip',1,{},cell,{yaw:-.6,props:['pot']}),g('key','key',.5,{},cell,{yaw:-.6,props:['dash'],...(child?{stage:{key:[-12,74,27]}}:{})}),g('put hat on','hatOn',.4),g('still','still',.5),
  ]]
}
const twos={...duo,w:392,h:400,range:6.2}
sheets.all=[...best('aron'),...best('joi'),[
  {...twos,name:'hand on shoulder',acts:[act('joi','handOnShoulder')],t:1},{...twos,name:'hair tuck',acts:[act('joi','tuckHair')],t:.8},
  {...twos,name:'lean out',...outWindows,w:392,h:400,range:7,props:{aron:['seat','door'],joi:['seat','wheel','door']},acts:[...ride,act('joi','leanOut'),act('aron','leanOut')],t:1},
  {...twos,name:'two fingers off the wheel',...seats,w:392,h:400,acts:[...ride,act('joi','greet')],t:.7},
],['aron','joi'].flatMap(who=>[
  {...bust[who],who,name:who+' blink',w:392,h:400,acts:[act(who,'blink')],t:.08},
  {...body[who],who,name:who+' stand',w:392,h:400,acts:[act(who,'sit',{t:-3}),act(who,'stand')],stage:{seat:who==='aron'?52:60},t:.8},
]),mouths.map(face=>({name:'mouth: '+face,who:'aron',...bust.aron,acts:[act('aron','blink',{face,t:-3})],w:314,h:340,range:1.35}))]

const server=await createServer({root,configFile:false,cacheDir:join(root,'.studio/acting-stills-cache'),logLevel:'error',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true,include:['three']},
  plugins:[{
    name:'acting-stills',
    resolveId:id=>id===entry||id==='/src/acting-stills-entry.ts'?entry:null,
    load:id=>id===entry?code:null,
    configureServer(s) {
      s.middlewares.use((request,response,next)=>{
        if(request.url!=='/acting-stills')return next()
        response.setHeader('content-type','text/html')
        response.end(page)
      })
    },
  }]})
await server.listen()
let browser
const errors=[]
try {
  browser=await chromium.launch(testBrowser(['--mute-audio']))
  const view=await browser.newPage({viewport:{width:640,height:480},deviceScaleFactor:1})
  view.on('pageerror',e=>errors.push(e.message))
  view.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await view.goto(server.resolvedUrls.local[0]+'acting-stills')
  await view.waitForFunction(()=>window.game,undefined,{timeout:90000})
  // A gesture in the registry needs an actual frame on the contact sheet.
  const seen=new Set(sheets.all.flatMap(row=>row.flatMap(cell=>cell.acts.map(a=>a.do))))
  const missing=(await view.evaluate(()=>window.game.heroGestures)).filter(g=>!seen.has(g))
  if(missing.length)throw new Error('Missing gestures on the contact sheet: '+missing.join(', '))
  await view.evaluate(studio)
  for(const [name,rows] of Object.entries(sheets)) {
    if(!jobs.some(job=>job===name||job===name.split(':')[0]))continue
    const data=await view.evaluate(rows=>window.sheet(rows),rows)
    await writeFile(join(out,(name==='all'?'every-gesture':name.replace(':','-'))+'.png'),Buffer.from(data.split(',')[1],'base64'))
    console.log(name,rows.reduce((count,row)=>count+row.length,0),'frames')
  }
} finally {
  await browser?.close()
  await server.close()
}
if(errors.length)throw new Error([...new Set(errors)].join('\n'))
console.log('Stills in '+out)
