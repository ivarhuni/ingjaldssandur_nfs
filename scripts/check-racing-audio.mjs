// Exercise the actual audio graph, including the local AudioWorklet, without
// speaker output or a live player profile. Use --portable for Chrome and
// --rain to stress priority cues against sustained wet gravel drift. --sweep
// tests three deterministic noise seeds for both conditions. --drift tests
// the three stage bells and release on both gravel and the runway.
// --transients checks the countdown, hop, touchdown and lap fanfare.
// --assists exercises the rising assisted save on both road surfaces.
// --nitro checks delayed, interrupted and withheld manual nitrous requests.
// --shifts meters each gear cue separately from the motor cut, plus the
// tractor's compressor kick and vent separately from the bottle attack.
// --room=tunnel (or barn, harbour, cab) drives the whole run inside that room,
// where the engine rings on behind every alert.
// The default run also rings each incoming-item warning 0.2 s after a boom
// at 5, 12, 25 and 40 m (tagged afterboom:<metres>): the warning must cut
// through an impact that is already sounding (items decision §2.8).
// The circuits' weapons are tagged circuit; an untagged prize is the
// Training Ground's.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { _electron, chromium } from 'playwright-core'
import { testBrowser } from './test-browser.mjs'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const portable = process.argv.includes('--portable')
mkdirSync(join(root,'.studio'), {recursive:true})
const temp = mkdtempSync(join(root,'.studio','audio-check-'))

async function bundle() {
  // Expose the mixer to this build only. Keep private test knobs and the
  // offline sample clock out of the shipping game.
  const {output} = await build({
    root, configFile:false, publicDir:false, base:'./', logLevel:'error',
    plugins:[{
      name:'audio-bench', enforce:'pre',
      transform(code,id) {
        if (id.endsWith('/src/audio.ts')) return code + `
          import {Race as BenchRace} from './race'
          import {cars as fleet, makeTune as tune} from './cars'
          import {tracks as courses} from './tracks'
          import {limiterTap,over3dB} from '../scripts/sound-lab/reduction'
          window.bench={limiterTap,over3dB,Studio,Soundtrack,Race:BenchRace,cars:fleet,makeTune:tune,tracks:courses}
        `
      },
    }],
    build:{
      target:'es2022', outDir:join(temp,'web'),
      ...(portable ? {assetsInlineLimit:()=>true} : {}),
      rollupOptions:{input:join(root,'src/audio.ts'),output:{inlineDynamicImports:true}},
    },
  })
  const entry = output.find(o=>o.type==='chunk' && o.isEntry)
  if (portable) assert.equal(output.length,1,'standalone HTML must contain the worklet')
  const html = portable ? '<script type="module">'+entry.code+'</script>'
    : '<script type="module" src="./'+entry.fileName+'"></script>'
  writeFileSync(join(temp,'web','index.html'),html)
}

async function measure({id,fallback,rain,seed,drift,course,transients,nitro,shifts,assists,room}) {
  const {Studio,Soundtrack,Race,cars,makeTune,tracks} = window.bench
  const gearCues=['upshift','downshift']
  // The boom distances and incoming items of the afterboom cases.
  const boomDistances=[5,12,25,40], warnedItems=['homing','bale','bazooka']
  const weapons=['bazooka','homing','gatling','mine','shockwave','shield','turbo','ride','firework','balebomb','wave','jet']
  const events = assists ? ['block:tyre','block:oil','block:bale']
    : shifts ? gearCues.concat(id==='massey'?['kick','vent']:[])
    : nitro ? ['nitro']
    : transients ? ['three','two','one','go','hop','landing','lap']
    : drift ? ['charge:1','charge:2','charge:3','release'] : [
    'pickup:bale','use:bale','warning:bale','hit:bale','use:tyre','hit:tyre',
    'use:shield','block:bale','use:magnet','pad','mud','use:turbo','use:oil','hit:oil',
    'hit:bale:rival','block:bale:rival','reveal:bale',
    // Controls for the boom cases below: the same warnings with no boom.
    'warning:homing','warning:bazooka',
    ...weapons.map(item=>'use:'+item+':circuit'),'blast:shockwave:circuit','hit:homing:circuit','block:homing:circuit',
    ...boomDistances.flatMap(far=>warnedItems.map(item=>'warning:'+item+':afterboom:'+far)),
  ]
  let booms=0
  const rate=48000, length=(events.length+3)*rate
  async function render() {
    let t=0
    const random=Math.random
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    try {
      // One render. 0/1 are the actual speaker output.
      // 2/3 carry the uncompressed mix. 4/5 and 6/7 alternate direct cues,
      // keeping the preceding event's tail out of each new measurement.
      // 8/9 isolate the physical motor before any foreground ducking.
      // Last two channels are the limiter input. A matching high pass isolates
      // gain reduction from the phase shift at 20 Hz.
      const channels=shifts?12:10
      const ac=new OfflineAudioContext(channels,length,rate)
      ac.destination.channelInterpretation='discrete'
      Object.defineProperty(ac,'currentTime',{get:()=>t})
      const car=cars.find(c=>c.id===id)
      const race=new Race(tracks.find(track=>track.id===course),car,makeTune(car),false,'club')
      const game=new Soundtrack()
      game.mode('race')
      const s=game.studio=new Studio(ac)
      const meter=ac.createChannelMerger(channels)
      meter.connect(ac.destination)
      function tap(node,index) {
        const split=ac.createChannelSplitter(2)
        node.connect(split)
        for (let side=0;side<2;side++) split.connect(meter,side,index+side)
      }
      tap(s.master,2)
      window.bench.limiterTap(s.master,meter,channels-2)
      if (!await s.limiter) throw Error("master limiter did not load")
      // Every frame is scheduled before rendering starts. A late worklet
      // would miss all its speed and slip events, silently easing the test.
      if (fallback) s.combustion=s.ground=Promise.resolve(false)
      else if (!await s.combustion || !await s.ground) throw Error('AudioWorklet did not load')
      game.settings(.8,.65,.85)
      // Booms play only once the impact kit has baked.
      if (!await s.impacts.ready) throw Error('impact kit did not bake')
      // The item strips, as the loading screen finishes them.
      s.items.finish()
      if (rain) game.weather(true)
      // The rooms are baked by now in a real race, also for the first car.
      await game.world.space.prepare(['valley','tunnel','barn','harbour','cab'])
      if (room) game.world.room(room)
      if (rain || drift) {
        race.drifting=true
        race.driftCharge=.67
        race.player.steer=.72
      }
      if (game.score) clearInterval(game.score.timer)
      race.countdown=transients?4:0
      let circuit=false
      Object.defineProperty(race.items,'legacyDeck',{get:()=>!circuit})
      race.gear=5
      race.rpm=6110
      race.throttle=1
      let stems
      let bottleStarted=false, waitingAt
      for (let frame=0; frame<(events.length+2)*60; frame++) {
        t=frame/60
        race.time=t+1
        const p=race.player
        p.distance=50*t
        p.speed=50
        for (const [i,other] of race.racers.entries()) if (other!==p) {
          other.distance=p.distance+(i-2.1)*3.4
          other.lateral=-3.4+i*1.62
          other.speed=p.speed
        }
        race.items.events.length=0
        const eventFrame=frame%60===0 && events[t-1]
        if (shifts) {
          // Hold revs and pedal constant to separate the torque interruption
          // from both the change of pitch and the lever sound.
          race.gear=t>=1 && t<2 ? 6 : 5
          p.boost=id==='massey' && t>=3 && t<4
          race.boostRequested=p.boost
        } else if (nitro) {
          // Assistance delays delivery, then briefly cuts power while the
          // same button is held. A second press never receives any power.
          const withheld=t>=2.1 && t<2.75
          race.boostRequested=(t>=.85 && t<1.9) || withheld
          race.throttle=withheld ? .04 : 1
          p.boost=t>=1 && t<1.9 && (t<1.25 || t>=1.55)
        } else if (transients) {
          // Stress short effects over the same sustained mix as the items.
          race.countdown=Math.max(0,4-t)
          race.time=t-4
          race.hop=t>=5&&t<6?.5:0
          if(t===7)race.lapTimes.push(94)
        } else if (drift) {
          race.driftCharge=t<4?Math.min(1,t/3):0
          race.driftTier=t<4?Math.floor(t):0
          race.drifting=t<4
          race.miniTurbo=Math.max(0,t>=4?5-t:0)
          race.miniTurboTier=3
          p.boost=race.miniTurbo>0
        } else if (eventFrame) {
          const [kind,item=null,tag]=events[t-1].split(':'), rival=tag==='rival'
          const racer=rival?1:race.items.playerIndex
          circuit=tag==='circuit'
          const owner=rival?race.items.playerIndex:undefined
          race.items.events.push({id:t,racer,owner,kind,item,age:0,deflected:assists,
            distance:p.distance+(rival?4:0),lateral:p.lateral+(rival?3.5:0)})
          if (kind==='warning') race.items.shots.push({id:-1-t,target:racer,owner:1,kind:item,distance:p.distance-20,lateral:p.lateral+1.4,speed:0,life:1})
        }
        // A local L boom (the impacts bus's call for a mine) 0.2 s before an
        // afterboom warning, so the boom is at its loudest when the bell rings.
        const next=events[(frame+12)/60-1]?.split(':')
        if (frame%60===48 && next?.[2]==='afterboom') {
          if (!game.playImpact('boom',1,{pan:0,distance:Number(next[3])})) throw Error('boom did not play')
          booms++
        }
        game.score?.schedule()
        if ((drift || transients || nitro || shifts) && eventFrame) {
          const road=game.road,cues=road.cues,out=cues.out,bus=road.bus
          // The diesel schedules its lever, kick and vent directly on the
          // road bus. In --shifts the simultaneous bottle stays in the mix.
          // In --nitro the two layers are measured as one player signal.
          if (!shifts || !road.induction) cues.out=stems[t%2]
          if (nitro || (shifts && road.induction)) road.bus=stems[t%2]
          game.update(1/60,race)
          cues.out=out
          road.bus=bus
          if (eventFrame==='kick' && !road.induction?.kick) throw Error('Missing intake kick')
          if (eventFrame==='vent' && !road.induction?.vent) throw Error('Missing pressure release')
        } else game.update(1/60,race)
        if (nitro && id==='massey' && game.road.induction?.kick !== (t===1))
          throw Error('Expected a single diesel kick on power delivery')
        if (!frame) {
          await Promise.resolve()
          if (!!game.road.dsp===fallback || !!game.road.backup!==fallback) throw Error('Wrong engine path')
          if (!!game.road.ground.node===fallback || !!game.road.ground.backup!==fallback) throw Error('Wrong tyre path')
          if (shifts) tap(game.road.physical,8)
          const cues=game.road.cues, original=cues.item.bind(cues), out=cues.out
          stems=[s.bus(out),s.bus(out)]
          stems.forEach((node,i)=>{
            node.channelCountMode='explicit'
            tap(node,4+2*i)
          })
          if (nitro) {
            const start=cues.nitrous.bind(cues)
            cues.nitrous=at=>{
              if (at!==1 || bottleStarted) throw Error('Mistimed or repeated bottle attack')
              bottleStarted=true
              start(at)
            }
            const waiting=cues.waiting.bind(cues)
            cues.waiting=at=>{
              // Allow one frame of quantization around a 190 ms hold.
              if (waitingAt!==undefined || Math.abs(at-2.29)>1/60)
                throw Error('Unexpected waiting detent at '+at)
              waitingAt=at
              // Separate the detent from the earlier bottle's release tail.
              cues.out=stems[0]
              waiting(at)
              cues.out=out
            }
          }
          cues.item=(at,event)=>{
            cues.out=stems[event.id%2]
            original(at,event)
            cues.out=out
          }
        }
      }
      if (nitro && !bottleStarted) throw Error('No bottle attack')
      if (nitro && waitingAt===undefined) throw Error('Held request was never acknowledged')
      game.mode('pause')
      // Paused music normally continues. Isolate the road's pause tail
      // without invoking music cleanup timers on a wall clock.
      s.music.gain.setTargetAtTime(0,t,.02)
      const output=await ac.startRendering()
      return {mix:Array.from({length:channels},(_,i)=>output.getChannelData(i)),waitingAt}
    } finally { Math.random=random }
  }

  const {mix,waitingAt}=await render()
  const cue=[new Float32Array(length),new Float32Array(length)]
  const over3dB=Number(window.bench.over3dB(mix,rate).toFixed(4))
  let peak=0, quiet=0, energy=0, baseline=0, detentPeak=0
  for (let c=0;c<2;c++) for (let i=0;i<length;i++) {
    const v=mix[c][i]
    if (i<rate) baseline=Math.max(baseline,Math.abs(mix[4+c][i]),Math.abs(mix[6+c][i]))
    // Music, environmental tails, the previous event and engine ducking all
    // remain in the background. The mixer is at 80% master and 85% effects
    // for the whole event sequence, starting one second after fade-in.
    const pair=4+2*(Math.floor(i/rate)%2)
    cue[c][i]=mix[pair+c][i]*.8*.85
    if (nitro && i>=2*rate && i<2.75*rate)
      detentPeak=Math.max(detentPeak,Math.abs(cue[c][i]))
    if (i>=length-rate/4) quiet=Math.max(quiet,Math.abs(v))
    peak=Math.max(peak,Math.abs(v))
    energy+=v*v
  }

  // Best 100 ms octave-band power margin. Catch the gear latch during
  // the actual shift, rather than counting later exhaust noise as a hit.
  const span=rate/10
  const margin=events.map(()=>-Infinity)
  const windows=events.map(()=>0)
  for (const f of [125,250,500,1000,2000,4000]) {
    const w=2*Math.PI*f/rate, a=Math.sin(w)/(2*Math.SQRT2)
    const b=a/(1+a), r=2*Math.cos(w)/(1+a), s=-(1-a)/(1+a)
    const power=[new Float64Array(length/span),new Float64Array(length/span)]
    for (let c=0;c<2;c++) for (let k=0;k<2;k++) {
      let x1=0,x2=0,y1=0,y2=0
      for (let j=0;j<length;j++) {
        const x=k?cue[c][j]:mix[2+c][j]-cue[c][j]
        const y=b*(x-x2)+r*y1+s*y2
        power[k][Math.floor(j/span)]+=y*y
        x2=x1; x1=x; y2=y1; y1=y
      }
    }
    events.forEach((event,i)=>{
      const start=(i+1)*10
      const count=gearCues.includes(event)?1:shifts?4:8
      for(let j=start;j<start+count;j++) {
        const level=10*Math.log10(power[1][j]/power[0][j])
        if (level>0) windows[i]++
        margin[i]=Math.max(margin[i],level)
      }
    })
  }
  function motorPower(start) {
    const first=Math.round(start*rate)
    let sum=0
    for(let i=first;i<first+.06*rate;i++) sum+=mix[8][i]**2+mix[9][i]**2
    return sum
  }
  const torqueCut=shifts ? Object.fromEntries(gearCues.map((name,i)=>{
    const t=i+1
    const adjacent=Math.min(motorPower(t-.08),motorPower(t+.18))
    return [name,Number((10*Math.log10(adjacent/motorPower(t+.018))).toFixed(3))]
  })) : undefined
  if (booms!==events.filter(e=>e.includes(':afterboom:')).length) throw Error('missed a boom')
  return {peak,quiet,baseline,over3dB,rms:Math.sqrt(energy/(length*2)),torqueCut,
    ...(nitro?{waitingAt,detentPeak}:{}),
    windows:Object.fromEntries(events.map((e,i)=>[e,windows[i]])),
    contrast:Object.fromEntries(events.map((e,i)=>[e,Number(margin[i].toFixed(3))]))}
}

let browser
try {
  await bundle()
  let page
  if (portable) {
    browser=await chromium.launch(testBrowser(['--mute-audio','--disable-gpu']))
    page=await browser.newPage({offline:true})
    await page.goto(pathToFileURL(join(temp,'web','index.html')).href)
  } else {
    const runner=join(temp,'bench.cjs')
    writeFileSync(runner,`
      const {app,BrowserWindow,protocol}=require('electron')
      const {gameAssets}=require(${JSON.stringify(join(root,'desktop/assets.cjs'))})
      protocol.registerSchemesAsPrivileged([{scheme:'sandur',privileges:{
        standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}])
      app.dock?.hide()
      app.whenReady().then(()=>{
        protocol.handle('sandur',gameAssets(require('node:path').join(__dirname,'web')))
        const win=new BrowserWindow({show:false,webPreferences:{backgroundThrottling:false,contextIsolation:true,sandbox:true}})
        win.loadURL('sandur://game/index.html')
      })
    `)
    browser=await _electron.launch({args:[runner,'--user-data-dir='+join(temp,'profile'),'--mute-audio','--disable-gpu']})
    page=await browser.firstWindow()
  }
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.waitForFunction(()=>!!window.bench,undefined,{timeout:6000})
  const sweep=process.argv.includes('--sweep')
  const drift=process.argv.includes('--drift')
  const transients=process.argv.includes('--transients')
  const nitro=process.argv.includes('--nitro')
  const shifts=process.argv.includes('--shifts')
  const assists=process.argv.includes('--assists')
  const room=process.argv.find(a=>a.startsWith('--room='))?.slice(7)
  const suites=[drift,transients,nitro,shifts,assists].filter(Boolean).length
  assert.ok(suites<=1,'Run --nitro, --shifts, --drift, --transients and --assists separately')
  const seeds=sweep?[562481,87937,420301]:[562481]
  const weather=sweep?[false,true]:[process.argv.includes('--rain')]
  // A sweep renders up to 72 races, each with its own audio clock and
  // seeded Math.random. Isolate the three seeds in separate offline pages
  // so they can render concurrently without sharing either state or caches.
  const pages=[page]
  if (portable && sweep) for (let i=1; i<seeds.length; i++) {
    const lane=await browser.newPage({offline:true})
    lane.on('pageerror',e=>errors.push(e.message))
    await lane.goto(page.url())
    await lane.waitForFunction(()=>!!window.bench,undefined,{timeout:6000})
    pages.push(lane)
  }
  async function runSeed(seed,lane) {
    for (const course of suites?['airport','brekka']:['brekka'])
    for (const rain of weather) for (const fallback of [false,true])
    for (const id of ['cx30','massey','motorbike']) {
      const metrics=await lane.evaluate(measure,{id,fallback,rain,seed,drift,course,transients,nitro,shifts,assists,room})
      const label=[id,rain?'rain':'dry',fallback?'bank':'worklet',seed]
      if (suites) label.push(course)
      if (room) label.push(room)
      check(label.join('/'),metrics)
    }
  }
  function check(label,metrics) {
    console.log(label,JSON.stringify(metrics))
    assert.ok(metrics.peak>.08 && metrics.peak<.98 && metrics.rms>.025,'mix volume')
    assert.ok(metrics.quiet<.001,'paused road still audible')
    assert.ok(metrics.baseline<.0001,'cue tap contains non-cue audio')
    if (nitro) assert.ok(metrics.detentPeak>.001,'held request scheduled no audible samples')
    for (const [event,drop] of Object.entries(metrics.torqueCut??{})) {
      if (!Number.isFinite(drop) || drop<2) errors.push(label+' '+event+' motor dip '+drop+' dB')
    }
    for (const [event,margin] of Object.entries(metrics.contrast)) {
      // Supporting mechanical details do not need to compete with alerts.
      // Gear cues accompany a separately verified cut in engine power.
      if (shifts) {
        const min=event in metrics.torqueCut ? 0 : 3
        if (!(Number.isFinite(margin) && margin>=min && metrics.windows[event]>0))
          errors.push(label+' '+event+' masked, '+margin+' dB')
        continue
      }
      // Require both a clear attack and enough time/band coverage to avoid
      // passing on a single lucky spike of gravel or random impact noise.
      if (!(margin>=5 && metrics.windows[event]>=4))
        errors.push(label+' '+event+' masked, '+margin+' dB over '+metrics.windows[event]+' time/band pairs')
    }
  }
  if (pages.length>1) await Promise.all(seeds.map((seed,i)=>runSeed(seed,pages[i])))
  else for (const seed of seeds) await runSeed(seed,page)
  assert.deepEqual(errors,[])
} finally {
  await browser?.close()
  rmSync(temp,{recursive:true,force:true,maxRetries:3})
}
