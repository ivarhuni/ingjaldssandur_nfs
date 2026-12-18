// Signalling acceptance for Kassabíla Karmageddon (decision section 2):
// in the chase camera at 1280x720 a breakable 40 m away is at least 35%
// tape yellow and shows more tape than wood, in day, sunset, aurora, rain
// and winter; a greyscale capture still separates breakable from solid by
// stripe and crack mark. The Saga's kinds (story decision Y15) pass the
// same measure on the same deck: tape on white snow, on a straw bale and on
// paper, placed where the crate town has its crates, fish crates and
// parcels. Uses the real Stage, sky and deck with the prop kit placed on
// it, the highlight off. Layout check, not a timing run.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { testBrowser } from './test-browser.mjs'

const out=process.env.SIGNAL_SHOTS || '.studio/arena-signal'
const minimumTape=Number(process.env.SIGNAL_MIN_TAPE ?? .35)
await mkdir(out,{recursive:true})
const vite=await createServer({cacheDir:join(out,'vite'),server:{host:'127.0.0.1',port:0,hmr:false},
  plugins:[{name:'arena-signal', configureServer(server){
    server.middlewares.use('/arena-signal',(_,res)=>{
      res.setHeader('Content-Type','text/html; charset=utf-8')
      res.end(`<!doctype html><html><head><link rel="icon" href="data:,"></head>
        <body data-screen="field" style="margin:0"><div id="scene"></div><div id="telemetry"></div>
        <script type="module">
          import '/src/style.css'
          import { arenaTrack } from '/src/arena.ts'
          import { arenaFloor } from '/src/arena-floor.ts'
          import { Stage } from '/src/stage.ts'
          import { readProfile } from '/src/profile.ts'
          import { terrainFor } from '/src/terrain-height.ts'
          import { Breakables } from '/src/arena-breakables.ts'
          import { TownProps } from '/src/arena-props.ts'
          import { ArenaWorld } from '/src/arena-world.ts'
          import { townPlan } from '/src/arena-town-plan.ts'
          import { pixelClass } from '/src/arena-signal.ts'
          import * as T from '/node_modules/three/build/three.module.js'
          const world=new ArenaWorld()
          const swap={crate:'snow',fishCrate:'hay',parcel:'paper'}
          const sagaPlan={...townPlan,sites:townPlan.sites.map(s=>({...s,kind:swap[s.kind]??s.kind}))}
          let probe=new Breakables()
          const inside=(x,z,m)=>world.free(x,z,m)
          // Chase camera of src/arena.ts: boom 8.65 m at 5.25 m, aimed 4 m ahead.
          function pose(unit,distance) {
            const u=probe.units[unit]
            for(let k=0;k<72;k++) {
              const a=k*Math.PI/36, dx=Math.sin(a), dz=-Math.cos(a)
              const car={x:u.x+dx*distance,z:u.z+dz*distance}, fx=-dx, fz=-dz
              const eye={x:car.x-fx*8.65,z:car.z-fz*8.65}
              if(!inside(car.x,car.z,2) || !inside(eye.x,eye.z,.5)) continue
              const span=Math.hypot(u.x-eye.x,u.z-eye.z), hit=world.ray(eye.x,eye.z,fx,fz,span)
              if(hit) continue
              const blocked=probe.units.some((v,i)=>{
                if(i===unit || v.site===u.site) return false
                const t=((v.x-eye.x)*fx+(v.z-eye.z)*fz)
                if(t<0 || t>span) return false
                return Math.abs((v.x-eye.x)*fz-(v.z-eye.z)*fx)<Math.max(v.w,v.d)/2+.8
              })
              if(!blocked) return {unit,car,fx,fz,yaw:Math.atan2(fx,-fz)}
            }
          }
          function find(kind,distance) {
            for(let i=0;i<probe.units.length;i++) {
              const u=probe.units[i]
              if(u.level===0 && probe.sites[u.site].kind===kind) { const p=pose(i,distance); if(p) return p }
            }
          }
          function findSolid(id,distance) {
            const s=townPlan.solids.find(s=>s.id===id).shape
            for(let k=0;k<72;k++) {
              const a=k*Math.PI/36, dx=Math.sin(a), dz=-Math.cos(a)
              const car={x:s.x+dx*distance,z:s.z+dz*distance}, fx=-dx, fz=-dz
              const eye={x:car.x-fx*8.65,z:car.z-fz*8.65}
              if(!inside(car.x,car.z,2) || !inside(eye.x,eye.z,.5)) continue
              const hit=world.ray(eye.x,eye.z,fx,fz,80)
              if(hit?.solid===id) return {solid:id,car,fx,fz}
            }
          }
          function corners(box) {
            const out=[]
            for(const x of [-1,1]) for(const y of [0,1]) for(const z of [-1,1]) out.push(box(x,y,z))
            return out
          }
          function hull(points) {
            points=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1])
            const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
            const lower=[],upper=[]
            for(const p of points){while(lower.length>=2&&cross(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p)}
            for(const p of points.reverse()){while(upper.length>=2&&cross(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p)}
            return lower.slice(0,-1).concat(upper.slice(0,-1))
          }
          // Inside the convex silhouette by at least one pixel.
          function within(poly,x,y) {
            for(let i=0;i<poly.length;i++) {
              const a=poly[i], b=poly[(i+1)%poly.length]
              const ex=b[0]-a[0], ey=b[1]-a[1], len=Math.hypot(ex,ey)||1
              if(((x-a[0])*ey-(y-a[1])*ex)/len>-1) return false
            }
            return true
          }
          let stage,deck,props,town
          window.prepare=({light,winter,saga=false})=>{
            const profile=readProfile(JSON.stringify({winter,light}))
            stage??=new Stage(document.querySelector('#scene'),profile)
            stage.p.winter=winter
            const root=stage.field(arenaTrack,light,true,winter)
            deck=arenaFloor({root,light,winter,track:arenaTrack,ground:terrainFor(arenaTrack).height,motion:false},6)
            const plan=saga?sagaPlan:townPlan
            probe=town=new Breakables(plan)
            props=new TownProps(town,false,plan)
            deck.add(props.root)
            props.update(0)
            stage.prepareField(root)
          }
          window.capture=({kind,solid,distance,name,highlight=false})=>{
            const p=solid?findSolid(solid,distance):find(kind,distance)
            if(!p) return {error:'no clear line to '+(solid??kind)+' at '+distance+' m'}
            // A4: rim the measured unit exactly as the forward-cone highlight
            // does (signal y = 1), or nothing.
            props.highlight(1e6,1e6,0)
            if(highlight && !p.solid) {
              const signal=props.signal(p.unit)
              signal.setY(props.slot[p.unit].index,1)
              signal.needsUpdate=true
            }
            const lit=!p.solid && !!props.signal(p.unit).getY(props.slot[p.unit].index)
            const eye=new T.Vector3(p.car.x-p.fx*8.65,5.25,p.car.z-p.fz*8.65).add(deck.position)
            const target=new T.Vector3(p.car.x+p.fx*4,.62,p.car.z+p.fz*4).add(deck.position)
            for(let i=0;i<4;i++) stage.drawField(eye,target,55,1/30)
            const renderer=stage.canvas, gl=renderer.getContext()
            const W=gl.drawingBufferWidth, H=gl.drawingBufferHeight
            const rgba=new Uint8Array(W*H*4)
            gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
            const camera=stage.view
            camera.updateMatrixWorld()
            const project=(x,y,z)=>{
              const v=new T.Vector3(x,y,z).add(deck.position).project(camera)
              return [(v.x+1)/2*W,(v.y+1)/2*H]
            }
            let box
            if(p.solid) {
              const s=townPlan.solids.find(s=>s.id===p.solid).shape
              const c=Math.cos(s.yaw), sn=Math.sin(s.yaw)
              box=(x,y,z)=>project(s.x+x*s.hx*c+z*s.hz*sn,y*s.height,s.z-x*s.hx*sn+z*s.hz*c)
            } else {
              const u=town.units[p.unit]
              box=(x,y,z)=>project(u.x+x*u.w/2,u.y+y*u.h,u.z+z*u.d/2)
            }
            const poly=hull(corners(box))
            const xs=poly.map(q=>q[0]), ys=poly.map(q=>q[1])
            const counts={tape:0,wood:0,ink:0,other:0}, lum=[]
            let edges=0, rows=0
            const x0=Math.max(0,Math.floor(Math.min(...xs))), x1=Math.min(W-1,Math.ceil(Math.max(...xs)))
            const y0=Math.max(0,Math.floor(Math.min(...ys))), y1=Math.min(H-1,Math.ceil(Math.max(...ys)))
            for(let y=y0;y<=y1;y++) {
              let last=-1, row=0
              for(let x=x0;x<=x1;x++) {
                if(!within(poly,x+.5,y+.5)) { last=-1; continue }
                const i=(y*W+x)*4, r=rgba[i], g=rgba[i+1], b=rgba[i+2]
                counts[pixelClass(r,g,b)]++
                const l=(.2126*r+.7152*g+.0722*b)/255
                lum.push(l)
                if(last>=0 && Math.abs(l-last)>.22) edges++
                last=l; row++
              }
              if(row) rows+=row
            }
            const total=lum.length
            // Evidence: the full frame and a greyscale copy.
            const c=document.createElement('canvas'); c.width=W; c.height=H
            const g=c.getContext('2d')
            g.drawImage(renderer.domElement,0,0)
            g.strokeStyle='#00e5ff'; g.lineWidth=2
            g.beginPath(); poly.forEach(([x,y],i)=>i?g.lineTo(x,H-y):g.moveTo(x,H-y)); g.closePath(); g.stroke()
            const colour=c.toDataURL('image/png')
            g.filter='grayscale(1)'; g.drawImage(renderer.domElement,0,0); g.filter='none'
            const grey=c.toDataURL('image/png')
            return {name,lit,kind:p.solid?'solid':town.sites[town.units[p.unit].site].kind,distance,pixels:total,
              counts,tape:counts.tape/Math.max(1,total),wood:counts.wood/Math.max(1,total),
              dark:lum.filter(l=>l<.25).length/Math.max(1,total),bright:lum.filter(l=>l>.55).length/Math.max(1,total),
              edgeDensity:edges/Math.max(1,rows),size:[W,H],colour,grey}
          }
          window.release=()=>{ props.dispose(); deck.removeFromParent() }
        </script></body></html>`)
    })
  }}]})
let browser
const results=[]
try {
  await vite.listen()
  browser=await chromium.launch(testBrowser(['--enable-unsafe-swiftshader','--mute-audio']))
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message)})
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500))}})
  await page.goto(vite.resolvedUrls.local[0]+'arena-signal')
  await page.waitForFunction(()=>window.prepare)
  const save=async(r)=>{
    for(const [key,suffix] of [['colour',''],['grey','-grey']]) {
      await writeFile(join(out,r.name+suffix+'.png'),Buffer.from(r[key].split(',')[1],'base64'))
      delete r[key]
    }
    results.push(r)
    console.log(JSON.stringify(r))
    return r
  }
  const conditions=[
    {name:'day',light:'day',winter:false},{name:'sunset',light:'sunset',winter:false},
    {name:'aurora',light:'aurora',winter:false},{name:'rain',light:'rain',winter:false},
    {name:'winter',light:'day',winter:true},
  ]
  const only=process.env.SIGNAL_LIGHTS?.split(',')
  for(const c of conditions.filter(c=>!only || only.includes(c.name))) {
    await page.evaluate(o=>window.prepare(o),c)
    for(const kind of ['crate','fishCrate','milkCarton','parcel','pallet']) {
      const r=await save(await page.evaluate(o=>window.capture(o),{kind,distance:40,name:'signal-'+c.name+'-'+kind+'-40m'}))
      assert.ok(!r.error,r.error)
      assert.ok(r.pixels>=60,c.name+' '+kind+' covers enough pixels: '+r.pixels)
      assert.ok(r.tape>=minimumTape,c.name+' '+kind+' tape share '+r.tape.toFixed(3))
      assert.ok(r.counts.tape>r.counts.wood,c.name+' '+kind+' more tape than wood')
    }
    if(c.name==='day') {
      // Greyscale: the breakable keeps its stripes and crack; a painted solid does not.
      const crate=await save(await page.evaluate(o=>window.capture(o),{kind:'crate',distance:14,name:'greyscale-day-crate-14m'}))
      const wall=await save(await page.evaluate(o=>window.capture(o),{solid:'harbour-wall',distance:14,name:'greyscale-day-wall-14m'}))
      assert.ok(!crate.error && !wall.error,crate.error??wall.error)
      assert.ok(crate.bright>=.25,'the tape stays bright in greyscale')
      assert.ok(crate.edgeDensity>=3*Math.max(.01,wall.edgeDensity),'stripes separate the crate from the wall: '+
        crate.edgeDensity.toFixed(3)+' vs '+wall.edgeDensity.toFixed(3))
      // A4 on: the highlight rims the crate ahead without bleaching its tape
      // or its stripes.
      const plain=await save(await page.evaluate(o=>window.capture(o),{kind:'crate',distance:10,name:'highlight-day-crate-10m-off'}))
      const lit=await save(await page.evaluate(o=>window.capture(o),{kind:'crate',distance:10,highlight:true,name:'highlight-day-crate-10m-on'}))
      assert.ok(!plain.error && !lit.error,plain.error??lit.error)
      assert.ok(lit.lit && !plain.lit,'the highlight lights the measured crate only when on')
      assert.ok(lit.tape>=minimumTape && lit.tape>=.85*plain.tape,'highlighted tape share '+lit.tape.toFixed(3)+' vs '+plain.tape.toFixed(3))
      assert.ok(lit.counts.tape>lit.counts.wood,'highlighted crate keeps more tape than wood')
      assert.ok(lit.edgeDensity>=.7*plain.edgeDensity,'highlighted stripes '+lit.edgeDensity.toFixed(3)+' vs '+plain.edgeDensity.toFixed(3))
    }
    await page.evaluate(()=>window.release())
    await page.evaluate(o=>window.prepare(o),{...c,saga:true})
    for(const kind of ['snow','hay','paper']) {
      const r=await save(await page.evaluate(o=>window.capture(o),{kind,distance:40,name:'signal-'+c.name+'-'+kind+'-40m'}))
      assert.ok(!r.error,r.error)
      assert.ok(r.pixels>=60,c.name+' '+kind+' covers enough pixels: '+r.pixels)
      assert.ok(r.tape>=minimumTape,c.name+' '+kind+' tape share '+r.tape.toFixed(3))
      assert.ok(r.counts.tape>r.counts.wood,c.name+' '+kind+' more tape than wood')
    }
    if(c.name==='day') {
      const snow=await save(await page.evaluate(o=>window.capture(o),{kind:'snow',distance:14,name:'greyscale-day-snow-14m'}))
      const wall=await save(await page.evaluate(o=>window.capture(o),{solid:'harbour-wall',distance:14,name:'greyscale-day-wall-14m-saga'}))
      assert.ok(!snow.error && !wall.error,snow.error??wall.error)
      assert.ok(snow.edgeDensity>=3*Math.max(.01,wall.edgeDensity),'stripes separate the snow block from the wall: '+
        snow.edgeDensity.toFixed(3)+' vs '+wall.edgeDensity.toFixed(3))
    }
    await page.evaluate(()=>window.release())
  }
  assert.deepEqual(errors,[])
  await writeFile(join(out,'signal-results.json'),JSON.stringify(results,null,1))
  console.log('Signalling acceptance passed in',only?.length ?? conditions.length,'lights; shots in',out)
} finally {
  await browser?.close()
  await vite.close()
}
