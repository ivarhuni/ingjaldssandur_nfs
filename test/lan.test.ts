import { strict as assert } from 'node:assert'
import { EventEmitter, once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createConnection, createServer } from 'node:net'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { runInNewContext } from 'node:vm'
import { cars } from '../src/cars'
import { CircuitHost, CircuitPlayback, snapshotTicks, tickRate } from '../src/network-circuit-sim'
import { racingTracks as tracks } from '../src/tracks'
import { courseFingerprint } from '../src/course-fingerprint'
import rules from '../desktop/lan-rules.json'
import { onTodaysDeck } from './item-roster'
const require = createRequire(import.meta.url)
const { createLan, parseInvite, controls, inviteClipboard, channel, addresses } = require('../desktop/lan.cjs')

type Packet = {type:string,players?:{slot:number,name:string,plate?:string,assisted?:boolean,handicap?:number,car:string}[],slot?:number,round?:number,
  invite?:string,reason?:string,input?:Record<string,unknown>,state?:unknown,trackId?:string,mode?:string}
function client(index:number, loadTimeout?:number) {
  const queue:Packet[]=[]
  const link = createLan((data:Packet)=>queue.push(data),loadTimeout)
  const info = { address:'127.0.0.1', name:'Guest '+index, car:cars[index % cars.length].id,
    cars:cars.map(c=>c.id), trackId:tracks[0].id, tracks:tracks.map(t=>t.id), course:courseFingerprint() }
  async function next(type:string, ok=(p:Packet)=>!!p) {
    // Only a reply that never comes runs into this: on a Mac that films at the same time twelve drivers took 15 s.
    const deadline = Date.now()+20000
    while(Date.now()<deadline) {
      const i = queue.findIndex(p=>p.type===type && ok(p))
      if(i>=0) return queue.splice(i,1)[0]
      await wait(4)
    }
    throw new Error('No '+type+' for driver '+index+': '+JSON.stringify(queue.slice(-3)))
  }
  return {next,queue,info,command:link.command,close:link.close}
}

test('LAN invitations use private numeric endpoints and bounded controls',()=>{
  assert.deepEqual(parseInvite('192.168.1.2:45510 / 458985'),{host:'192.168.1.2',port:45510,code:'458985'})
  assert.deepEqual(parseInvite('192.168.1.2 / 458985'),{host:'192.168.1.2',port:50624,code:'458985'})
  for(const sample of ['example.org:8443 / 123456','123.4.5.6:1234 / 123456','127.0.0.1:42 / 112233',
    '10.0.0.4:99999 / 123456','172.32.1.3:4500 / 123456','192.168.999.1:4500 / 123456','10.0.0.1:2000 / 1',
    '192.168.1.255 / 123456','10.4.2.0 / 123456','255.255.255.255 / 123456','23 / 123456','10.1.1.1 / 12345']) {
    assert.equal(parseInvite(sample),undefined)
  }
  assert.deepEqual(controls({steer:-4, throttle:8, brake:-2, clutch:NaN, boost:'yes', reset:true, camera:true}),
    {steer:-1,throttle:1,brake:0,clutch:0,boost:false,item:false,itemBack:false,itemNext:false,itemAuto:false,itemHold:false,shiftUp:false,shiftDown:false,handbrake:false,reset:true})
  assert.equal(controls({item:'yes'}).item,false)
  assert.equal(controls({item:true,itemBack:'yes'}).itemBack,false)
  assert.equal(controls({itemBack:true}).itemBack,false)
})

test('the shortcut is offered only for a single unambiguous private /24 interface',()=>{
  const wifi={address:'192.168.1.45',netmask:'255.255.255.0',internal:false}
  const v6={address:'fe80::42',internal:false}
  const lo={address:'127.0.0.1',internal:true}
  assert.deepEqual(addresses(true,{wifi:[wifi,v6],lo:[lo]}),{
    addresses:['192.168.1.45','127.0.0.1'],prefix:'192.168.1.'
  })
  assert.equal(addresses(true,{wifi:[wifi],awdl0:[v6],utun0:[v6]}).prefix,'192.168.1.')
  for(const scenario of [
    {wifi:[wifi],wired:[wifi]},{wifi:[wifi,wifi]},{wifi:[{...wifi,netmask:'255.255.0.0'}]},
    {wifi:[{...wifi,address:'8.8.8.8'}]},{lo:[lo]},{}
  ]) assert.equal(addresses(true,scenario).prefix,'')
})

test('guests can distinguish a host closing the room from losing connectivity',async t=>{
  for(const deliberate of [false,true]) {
    const host=client(0), guest=client(1)
    t.after(()=>{host.close();guest.close()})
    host.command({...host.info,type:'host'})
    const invite=(await host.next('room')).invite!
    guest.command({...guest.info,type:'join',invite})
    await guest.next('room')
    if(deliberate)host.command({type:'leave'})
    else host.close()
    assert.equal((await guest.next('closed')).reason,
      deliberate?'The host closed the room.':'Lost connection to the host.')
  }
})

test('a delayed 4-second 125 Hz input burst is accepted, but sustained flooding is bounded',t=>{
  let now=0, count=0, dropped=false
  const socket=Object.assign(new EventEmitter(),{
    setNoDelay(){},setEncoding(){},destroyed:false,destroy(){dropped=true;this.destroyed=true},
  })
  channel(socket,1024,()=>{count++},()=>{},()=>now)
  t.after(()=>{socket.emit('close')})
  const input=JSON.stringify({type:'input',round:1,input:{steer:1}})+'\n'
  socket.emit('data',input)
  now=4000
  socket.emit('data',input.repeat(500))
  assert.equal(count,501)
  assert.equal(dropped,false)
  socket.emit('data',input.repeat(500))
  assert.equal(dropped,true)
  assert.ok(count<=961)
})

test('only the host invitation can be copied and only private invitations can be pasted',()=>{
  let content='other clipboard content', reads=0, writes=0
  const clip={readText(){reads++;return content},writeText(s:string){writes++;content=s}}
  const code='192.168.1.2:45510 / 458985'
  assert.equal(inviteClipboard(clip,'copy','anything'),false)
  assert.equal(inviteClipboard(clip,'paste',null),false)
  assert.equal(inviteClipboard(clip,'paste',code),false)
  assert.equal(inviteClipboard(clip,'read'),false)
  assert.equal(reads+writes,0)
  assert.equal(inviteClipboard(clip,'paste'),false)
  content='8.8.8.8:5000 / 123456'
  assert.equal(inviteClipboard(clip,'paste'),false)
  assert.equal(inviteClipboard(clip,'copy',code),true)
  assert.equal(writes,1)
  assert.equal(inviteClipboard(clip,'paste'),code)
})

test('the second room on the same computer uses a separate port',async t=>{
  const first=client(0), second=client(1)
  t.after(()=>{first.close();second.close()})
  first.command({...first.info,type:'host'})
  const a=parseInvite((await first.next('room')).invite!)
  second.command({...second.info,type:'host'})
  const b=parseInvite((await second.next('room')).invite!)
  assert.notEqual(a.port,b.port)
  assert.notEqual(b.port,50624)
})

test('a congested seat receives the last snapshot on drain, never one from a prior round',t=>{
  const packets:string[]=[]
  const socket=Object.assign(new EventEmitter(),{
    setNoDelay(){},setEncoding(){},writable:true,writableNeedDrain:true,writableLength:256*1024,
    write(packet:string){packets.push(packet)},destroy(){assert.fail('slow guest disconnected')},
  })
  const send=channel(socket,1024,()=>{},()=>{})
  t.after(()=>{socket.emit('close')})
  for(let i=0;i<119;i++)send({type:'state',round:1,state:{tick:i,done:false}})
  const finish={type:'state',round:1,state:{tick:119,done:true}}
  const shared=Buffer.from(JSON.stringify(finish)+'\n')
  send(finish,shared)
  assert.equal(packets.length,0)
  socket.writableNeedDrain=false
  socket.writableLength=0
  socket.emit('drain')
  assert.equal(packets[0],shared)
  socket.writableNeedDrain=true
  send({type:'state',round:1,state:{tick:120}})
  send({type:'room',round:1})
  socket.emit('drain')
  assert.equal(packets.length,2)
  assert.equal(JSON.parse(packets[1]).type,'room')
})

test('oversized updates recover on a good frame or explain a lost finish to the whole room',async t=>{
  const warnings=t.mock.method(console,'warn',()=>{})
  const reason='Could not share race data. Please host a new room.'
  const large={parts:Array(96).fill('Þ'.repeat(128))}
  // Under the limit in characters, over it in bytes.
  assert.ok(JSON.stringify(large).length<24*1024 && Buffer.byteLength(JSON.stringify(large))>24*1024)
  await Promise.all(['recover','finish','timeout'].map(async scenario=>{
    const host=client(0), guest=client(1)
    t.after(()=>{host.close();guest.close()})
    host.command({...host.info,type:'host'})
    const invite=(await host.next('room')).invite
    guest.command({...guest.info,type:'join',invite})
    await guest.next('room')
    host.command({type:'start'})
    for(const peer of [host,guest]) {
      await peer.next('start')
      peer.command({type:'ready',round:1})
    }
    await Promise.all([host.next('go'),guest.next('go')])
    host.command({type:'state',round:1,state:{...large,done:scenario==='finish'}})
    if(scenario==='recover') {
      host.command({type:'state',round:1,state:{tick:2}})
      assert.deepEqual((await guest.next('state')).state,{tick:2})
      await wait(1100)
      host.command({type:'state',round:1,state:{tick:3}})
      assert.deepEqual((await guest.next('state')).state,{tick:3})
      return
    }
    // A lost finish will never be superseded. It must be reported immediately.
    if(scenario==='finish') assert.ok(host.queue.some(p=>p.type==='closed'))
    for(const peer of [host,guest]) assert.equal((await peer.next('closed')).reason,reason)
  }))
  assert.equal(warnings.mock.callCount(),3)
})

test('desktop invitation control requires the active focused LAN button and an explicit gesture',async()=>{
  let bridge:{invite:(a:string)=>Promise<unknown>}|undefined
  let focused=true,button=true,calls=0
  const activation={isActive:true}, dataset={screen:'lan'}
  const window={top:null as unknown}
  window.top=window
  const ipcRenderer={on(){},invoke(){calls++;return Promise.resolve(true)}}
  const contextBridge={exposeInMainWorld(key:string,value:typeof bridge){if(key==='sandurLan')bridge=value}}
  runInNewContext(readFileSync(new URL('../desktop/preload.cjs',import.meta.url),'utf8'),{
    require:()=>({ipcRenderer,contextBridge}),window,navigator:{userActivation:activation},
    document:{body:{dataset},hasFocus:()=>focused,activeElement:{matches:()=>button}}
  })
  assert.ok(bridge)
  assert.equal(await bridge.invite('read'),false)
  activation.isActive=false
  assert.equal(await bridge.invite('paste'),false)
  activation.isActive=true
  focused=false
  assert.equal(await bridge.invite('copy'),false)
  focused=true
  dataset.screen='race'
  assert.equal(await bridge.invite('paste'),false)
  dataset.screen='lan'
  button=false
  assert.equal(await bridge.invite('copy'),false)
  assert.equal(calls,0)
  button=true
  assert.equal(await bridge.invite('copy'),true)
  assert.equal(calls,1)
})

test('each driver brings a Tailwind step into the room, the host checks it and passes it on',async t=>{
  const host=client(0), guest=client(1)
  t.after(()=>{host.close();guest.close()})
  host.command({...host.info,type:'host',handicap:20})
  const steps=(p:Packet)=>p.players!.map(d=>d.handicap)
  const invite=(await host.next('room')).invite!
  guest.command({...guest.info,type:'join',invite,handicap:15})
  // Not a step on the list: the guest drives the plain car.
  assert.deepEqual(steps(await guest.next('room')),[20,0])
  assert.deepEqual(steps(await host.next('room')),[20,0])
  guest.command({type:'driver',round:0,handicap:50})
  assert.deepEqual(steps(await host.next('room')),[20,50])
  for(const bad of [60,-10,'30',null,{},1e9]) guest.command({type:'driver',round:0,handicap:bad})
  guest.command({type:'driver',round:0,assisted:false})
  const room=await host.next('room')
  assert.deepEqual(steps(room),[20,50])
  assert.equal(room.players![1].assisted,false)
  host.command({type:'driver',round:0,handicap:0})
  assert.deepEqual(steps(await guest.next('room',p=>p.players![0].handicap===0)),[0,50])
  host.queue.length=0
  host.command({type:'start'})
  assert.deepEqual(steps(await guest.next('start')),[0,50])
  // Nobody changes the wind once the round is on.
  guest.command({type:'driver',round:1,handicap:10})
  guest.command({type:'ready',round:1})
  host.command({type:'ready',round:1})
  await guest.next('go')
  assert.equal(host.queue.some(p=>p.type==='room'),false)
})

test('old builds cannot join the new circuit geometry and item layout',async t=>{
  const host=client(0)
  t.after(()=>host.close())
  host.command({...host.info,type:'host'})
  const {host:address,port,code}=parseInvite((await host.next('room')).invite!)
  const old=createConnection({host:address,port})
  t.after(()=>old.destroy())
  old.write(JSON.stringify({type:'join',version:rules.version-1,code,name:'Old',car:cars[2].id})+'\n')
  const [reply]=await once(old,'data')
  assert.match(JSON.parse(reply).reason,/same game version/)
  assert.equal(host.queue.length,0)
})

test('guests refuse old hosts and oversized rosters for either mode',async t=>{
  const guest=client(1)
  t.after(()=>guest.close())
  for(const [version,mode,count] of [[rules.version-1,'circuit',2],[rules.version,'arena',9],[rules.version,'circuit',13]] as const) {
    const players=Array.from({length:count},(_,slot)=>({slot,car:cars[0].id}))
    const server=createServer(socket=>socket.once('data',()=>socket.end(JSON.stringify({
      type:'room',version,mode,players,trackId:tracks[0].id,round:0,slot:1,
    })+'\n')))
    t.after(()=>server.close())
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const address=server.address()
    assert.ok(address && typeof address!=='string')
    guest.command({...guest.info,type:'join',invite:'127.0.0.1:'+address.port+' / 123456'})
    assert.match((await guest.next('closed')).reason!,/another game version/)
    assert.equal(guest.queue.length,0)
  }
})

test('twelve drivers share a circuit, input, snapshots and disconnects before an eight-seat arena rematch',t=>onTodaysDeck(async ()=>{
  const [host,...guests]=Array.from({length:13},(_,i)=>client(i))
  t.after(()=>{for(const peer of [host,...guests]) peer.close()})
  const spare=guests.pop()!
  t.after(()=>spare.close())
  host.command({...host.info,type:'host',plate:'Jói Afi'})
  const invite = (await host.next('room')).invite!
  const invalid=invite.slice(0,-1)+(invite.endsWith('5')?'4':'5')
  spare.command({...spare.info,type:'join',invite:invalid})
  assert.match((await spare.next('closed')).reason!, /room code/)
  for(const [i,peer] of guests.entries()) {
    peer.command({...peer.info,type:'join',invite,name:i===6 || i===10?'':peer.info.name,
      plate:i===2?'Kristján Guðmunds':'Sæból '+i})
    assert.equal((await peer.next('room')).slot,i+1)
  }
  assert.equal((await host.next('room', p=>p.players?.length===12)).mode,'circuit')
  spare.command({...spare.info,type:'join',invite})
  assert.match((await spare.next('closed')).reason!, /twelve/)
  const trackId=tracks[1].id
  host.command({type:'configure',trackId,mode:'circuit'})
  // A stale host selection must not strand the last four players outside the arena.
  host.command({type:'configure',trackId:tracks[0].id,mode:'arena'})
  host.command({type:'driver',round:0,car:'motorbike'})
  guests[2].command({type:'driver',round:0,slot:5,assisted:false})
  guests[2].command({type:'driver',round:0,slot:5,car:'massey-max'})
  await host.next('room',p=>p.players?.[3]?.car==='massey-max')
  host.command({type:'start'})
  const all=[host,...guests]
  let grid:NonNullable<Packet['players']>=[]
  for(const [index,peer] of all.entries()) {
    const p = await peer.next('start')
    assert.equal(p.mode,'circuit')
    assert.equal(p.trackId,trackId)
    assert.equal(p.players?.length,12)
    assert.equal(p.players?.[0].car,'motorbike')
    assert.equal(p.players?.[0].plate,'Jói Afi')
    assert.equal(p.players?.[3].plate,'Kristján Guðmunds')
    assert.equal(p.players?.[3].car,'massey-max')
    assert.equal(p.players?.[3].assisted,false)
    assert.equal(p.players?.[5].assisted,true)
    assert.equal(p.players?.[11].name,'Driver 12')
    assert.equal(p.slot,index)
    if(index===0) grid=p.players!
    if(index!==11) peer.command({type:'ready',round:1})
  }
  await wait(20)
  assert.ok(!host.queue.some(p=>p.type==='go'))
  guests[10].command({type:'ready', round:1})
  await Promise.all(all.map(p=>p.next('go')))
  guests[2].command({type:'input',round:1,slot:4,input:{steer:48,boost:true,item:true,itemBack:true,itemNext:true,itemHold:true,itemAuto:true,custom:8}})
  const received=await host.next('input')
  assert.equal(received.slot,3)
  assert.equal(received.input?.steer,1)
  assert.equal(received.input?.boost,true)
  assert.equal(received.input?.item,true)
  assert.equal(received.input?.itemBack,true)
  assert.equal(received.input?.itemHold,true)
  assert.equal(received.input?.itemNext,true)
  assert.equal(received.input?.itemAuto,true)
  assert.equal(received.input?.custom,undefined)
  guests[10].command({type:'input',round:1,slot:1,input:{throttle:.6,item:true}})
  const rear=await host.next('input')
  assert.equal(rear.slot,11)
  assert.equal(rear.input?.throttle,.6)
  assert.equal(rear.input?.itemBack,false)
  guests[3].command({type:'state',round:1,state:{bad:true}})
  host.command({type:'state',round:1,state:{bad:Infinity}})
  const models=grid.map(p=>cars.find(c=>c.id===p.car)!)
  const simulation=new CircuitHost(tracks[1],models,grid.map(p=>p.assisted!==false))
  const viewers=all.map((_,i)=>new CircuitPlayback(tracks[1],models,i,grid[i].assisted))
  const online=models.map(()=>true)
  for(let i=0;i<24;i++) simulation.advance(.125,[],online)
  simulation.items.states[3].held='shield'
  simulation.items.states[11].held='magnet'
  const inputs=models.map((_,i)=>controls(i===3?received.input:i===11?rear.input:{throttle:1}))
  for(let frame=0;frame<35;frame++) {
    simulation.advance(snapshotTicks/tickRate,inputs,online)
    inputs[3].item=inputs[11].item=false
    const state=simulation.snapshot()
    host.command({type:'state',round:1,state})
    const snapshots=await Promise.all(guests.map(p=>p.next('state')))
    for(const [i,p] of [{state},...snapshots].entries()) {
      assert.ok(viewers[i].accept(p.state))
      viewers[i].sample(snapshotTicks/tickRate)
      assert.equal(viewers[i].latest?.tick,state.tick)
      assert.equal(viewers[i].items.player.shield>0,i===3)
      assert.equal(viewers[i].items.player.magnet>0,i===11)
      assert.deepEqual(viewers[i].standings,viewers[0].standings)
    }
  }
  // Skip intermediate broadcasts, then send the actual finish through TCP.
  // Every seat must see the same times, lap distance and personal rank.
  inputs[3]=controls({throttle:1})
  while(!simulation.done) simulation.advance(.125,inputs,online)
  const final=simulation.snapshot()
  assert.ok(final.seats.every(seat=>seat.finished!==null))
  const stringify=t.mock.method(JSON,'stringify')
  host.command({type:'state',round:1,state:final})
  stringify.mock.restore()
  assert.equal(stringify.mock.callCount(),1,'one serialization shared by all eleven sockets')
  for(const [slot,peer] of all.entries()) {
    const view=viewers[slot]
    assert.ok(view.accept(slot?(await peer.next('state')).state:final))
    view.sample(snapshotTicks/tickRate)
    assert.deepEqual(view.standings,viewers[0].standings)
    assert.equal(view.position,viewers[0].standings.indexOf(slot)+1)
    assert.equal(view.player.finished,final.seats[slot].finished)
    assert.ok(view.player.distance>=tracks[1].length)
  }
  for(const slot of [11,10,9,8,2]) {
    all[slot].close()
    assert.equal((await host.next('left')).slot,slot)
    assert.equal((await guests[6].next('left')).slot,slot)
  }
  spare.command({...spare.info,type:'join',invite})
  assert.match((await spare.next('closed')).reason!, /running/)
  host.command({type:'rematch',round:1})
  const rematch=await guests[6].next('room',p=>p.round===1)
  assert.equal(rematch.slot,6)
  assert.equal(rematch.players?.[6].name,'Driver 7')
  spare.command({...spare.info,type:'join',invite})
  assert.equal((await spare.next('room')).slot,7)
  host.command({type:'configure',trackId:tracks[0].id,mode:'arena'})
  guests[10].command({...guests[10].info,type:'join',invite})
  assert.match((await guests[10].next('closed')).reason!, /eight/)
  host.command({type:'start'})
  const survivors=[host,...guests.slice(0,7).filter((_,i)=>i!==1),spare]
  for(const peer of survivors) {
    const start=await peer.next('start')
    assert.equal(start.mode,'arena')
    assert.equal(start.players?.length,8)
    assert.equal(start.trackId,'airport')
    assert.equal(start.round,2)
    peer.command({type:'ready',round:2})
  }
  await Promise.all(survivors.map(p=>p.next('go')))
  host.command({type:'state',round:1,state:{stale:true}})
  host.command({type:'state',round:2,state:{fresh:true}})
  assert.deepEqual((await spare.next('state')).state,{fresh:true})
  host.close()
  await Promise.all(survivors.slice(1).map(p=>p.next('closed')))
}))

test('a loading timeout explains the removal and the other drivers get the start signal',async t=>{
  const host=client(0,250), others=[client(1),client(2)]
  t.after(()=>[host,...others].forEach(p=>p.close()))
  host.command({...host.info,type:'host'})
  const invite=(await host.next('room')).invite
  for(const peer of others) {
    peer.command({...peer.info,type:'join',invite})
    await peer.next('room')
  }
  host.command({type:'start'})
  for(const peer of [host,...others]) {
    await peer.next('start')
    if(peer!==others[1]) peer.command({type:'ready',round:1})
  }
  assert.match((await others[1].next('closed')).reason!,/Loading took too long/)
  assert.equal((await host.next('left')).slot,2)
  await Promise.all([host,others[0]].map(peer=>peer.next('go')))
})

test('a removed loader that never answers cannot hold the start for the rest of the field',async t=>{
  const loadTimeout=200
  const host=client(0,loadTimeout), guest=client(1)
  t.after(()=>[host,guest].forEach(p=>p.close()))
  host.command({...host.info,type:'host'})
  const invite=(await host.next('room')).invite!
  guest.command({...guest.info,type:'join',invite})
  await guest.next('room')
  // A peer that joins, never loads, never pings and keeps its side open
  // after the host ends the connection, like a computer that went to sleep.
  const {host:address,port,code}=parseInvite(invite)
  const silent=createConnection({host:address,port,allowHalfOpen:true})
  t.after(()=>silent.destroy())
  silent.resume()
  silent.write(JSON.stringify({type:'join',version:rules.version,course:guest.info.course,code,name:'Silent',car:cars[2].id})+'\n')
  await host.next('room',p=>p.players?.length===3)
  host.command({type:'start'})
  const started=Date.now()
  for(const peer of [host,guest]) {
    await peer.next('start')
    peer.command({type:'ready',round:1})
  }
  assert.equal((await host.next('left')).slot,2)
  assert.equal((await guest.next('left')).slot,2)
  await Promise.all([host,guest].map(peer=>peer.next('go')))
  // The channel timeout is 6.5 s. The start must follow the load timeout.
  assert.ok(Date.now()-started<loadTimeout+1000,'start took '+(Date.now()-started)+' ms')
  // Its socket closing later must not report the same departure twice.
  silent.end()
  await once(silent,'close')
  await wait(100)
  assert.ok(!host.queue.some(p=>p.type==='left'))
  assert.ok(!guest.queue.some(p=>p.type==='left'))
})

test('a different or missing course fingerprint refuses the join on either side',async t=>{
  const host=client(0)
  t.after(()=>host.close())
  host.command({...host.info,type:'host'})
  const room=await host.next('room')
  const {host:address,port,code}=parseInvite(room.invite!)
  const other=courseFingerprint(tracks.map((track,i)=>i ? track : {...track,length:track.length+.001}))
  assert.notEqual(other,host.info.course)
  for(const course of [other,undefined]) {
    const stranger=createConnection({host:address,port})
    t.after(()=>stranger.destroy())
    stranger.write(JSON.stringify({type:'join',version:rules.version,course,code,name:'Other',car:cars[2].id})+'\n')
    const [reply]=await once(stranger,'data')
    assert.match(JSON.parse(reply).reason,/same game version/)
  }
  assert.equal(host.queue.length,0)

  // A guest on other circuits is refused by a host on these.
  const guest=client(1)
  t.after(()=>guest.close())
  guest.command({...guest.info,course:other,type:'join',invite:room.invite})
  assert.match((await guest.next('closed')).reason!,/same game version/)
  assert.equal(host.queue.length,0)

  // A host on other circuits is refused by the guest.
  const server=createServer(socket=>socket.once('data',()=>socket.end(JSON.stringify({
    type:'room',version:rules.version,course:other,mode:'circuit',players:[{slot:0,car:cars[0].id},{slot:1,car:cars[1].id}],
    trackId:tracks[0].id,round:0,slot:1,
  })+'\n')))
  t.after(()=>server.close())
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const local=server.address()
  assert.ok(local && typeof local!=='string')
  guest.command({...guest.info,type:'join',invite:'127.0.0.1:'+local.port+' / 123456'})
  assert.match((await guest.next('closed')).reason!,/another game version/)

  // The renderer must state its circuits before a room opens.
  for(const course of [undefined,'','ABCDEF12','abc']) {
    const lone=client(2)
    t.after(()=>lone.close())
    lone.command({...lone.info,course,type:'host'})
    assert.match((await lone.next('closed')).reason!,/same game version/)
  }
})
