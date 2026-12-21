'use strict'

// One private, short-lived TCP room. The host owns the roster and simulation.
// Clients submit only their own controls. No discovery daemon or relay.
const net = require('node:net')
const os = require('node:os')
const { randomInt } = require('node:crypto')

// v5 added the expanded circuit prize pool and rearward item presses, v6 the
// course fingerprint in the hand-shake.
// v8 sends each driver's Tailwind step (src/handicap.ts).
const { version, capacity, handicap: steps } = require('./lan-rules.json')
const roomPort = 50624
const maxState = 24 * 1024
const validMode = mode => mode === 'circuit' || mode === 'arena'
const validId = value => typeof value === 'string' && /^[a-z0-9-]{1,30}$/.test(value)
// The renderer's course fingerprint (src/course-fingerprint.ts). Host and guest
// must hold the same circuits, even when a layout change missed the version.
const validCourse = value => typeof value === 'string' && /^[0-9a-f]{8}$/.test(value)
// A step outside the shared list drives the plain car.
const handicap = value => steps.includes(value) ? value : 0
const text = value => typeof value === 'string' ? value.normalize('NFC')
  .replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 16) : ''
// The renderer also checks the exact plate rules before painting a vehicle.
const plate = value => typeof value === 'string' && value.length<=48 ? value.normalize('NFC') : undefined

function privateAddress(value) {
  if (!net.isIPv4(value)) return false
  const [a, b, , d] = value.split('.').map(Number)
  if (d === 0 || d === 255) return false
  return value === '127.0.0.1' || a === 10 || (a === 192 && b === 168) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)
}

function addresses(details = false, network = os.networkInterfaces()) {
  const ipv4 = Object.values(network).flat().filter(i => i && !i.internal && net.isIPv4(i.address))
  const available = [...new Set([...ipv4.map(i => i.address).filter(privateAddress), '127.0.0.1'])]
  if (!details) return available
  // macOS often exposes IPv6-only side interfaces. They cannot route the
  // game's IPv4 invitations and do not make a single /24 ambiguous.
  const only = ipv4.length === 1 && ipv4[0]
  const prefix = only && only.netmask === '255.255.255.0' && privateAddress(only.address)
    ? only.address.slice(0, only.address.lastIndexOf('.') + 1) : ''
  return { addresses: available, prefix }
}

const invitation = (host, port, code) => host + (port === roomPort ? '' : ':' + port) + ' / ' + code

function parseInvite(value) {
  if (typeof value !== 'string' || value.length > 64) return
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{4,5}))?[ /-]+(\d{6})$/.exec(value.trim())
  if (!match || !privateAddress(match[1])) return
  const port = match[2] ? +match[2] : roomPort
  if (port < 1024 || port > 65535) return
  return { host: match[1], port, code: match[3] }
}

// Undefined means the join screen, null means already racing or in a guest
// lobby. Never let the renderer submit arbitrary text or read unrelated data.
function inviteClipboard(clipboard, action, hosted) {
  if (action === 'copy' && parseInvite(hosted)) {
    clipboard.writeText(hosted)
    return true
  }
  if (action === 'paste' && hosted === undefined) {
    const target = parseInvite(clipboard.readText())
    if (target) return invitation(target.host, target.port, target.code)
  }
  return false
}

function controls(raw) {
  if (!raw || typeof raw !== 'object') return
  const axis = (value, min = 0) => Number.isFinite(value) ? Math.max(min, Math.min(1, value)) : 0
  return {
    steer: axis(raw.steer, -1), throttle: axis(raw.throttle), brake: axis(raw.brake), clutch: axis(raw.clutch),
    handbrake: raw.handbrake === true, boost: raw.boost === true, item: raw.item === true,
    itemBack: raw.item === true && raw.itemBack === true,
    itemNext: raw.itemNext === true, itemHold: raw.itemHold === true, itemAuto: raw.itemAuto === true,
    shiftUp: raw.shiftUp === true, shiftDown: raw.shiftDown === true, reset: raw.reset === true,
  }
}

// Keep packets plain, finite and shallow before crossing the context bridge.
function validState(value, depth = 0) {
  if (depth > 10) return false
  if (value === null || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value === 'string') return value.length <= 128
  if (Array.isArray(value)) return value.length <= 2048 && value.every(v => validState(v, depth + 1))
  return typeof value === 'object' && Object.keys(value).every(key =>
    /^[A-Za-z0-9_-]{1,40}$/.test(key) && !['__proto__','constructor','prototype'].includes(key) &&
      validState(value[key], depth + 1))
}

function channel(socket, limit, receive, gone, now = Date.now) {
  let tail = '', last = now(), allowance = 240
  let latest
  socket.setNoDelay(true)
  socket.setEncoding('utf8')
  // Only an incoming packet proves the other machine is still there.
  // Outgoing heartbeat writes also reset Node's built-in socket timeout.
  const timeout = setTimeout(() => socket.destroy(), 6500)
  socket.once('error', () => socket.destroy())
  socket.once('close', () => {
    clearTimeout(timeout)
    gone()
  })
  // A slow guest needs the newest race position, not a backlog of expired
  // frames. Flush even if that was the finish and there is no next update.
  socket.on('drain', () => {
    if (latest && socket.writable && !socket.destroyed) socket.write(latest)
    latest = undefined
  })
  socket.on('data', chunk => {
    const messages = (tail + chunk).split('\n')
    tail = messages.pop()
    if (tail.length > limit) return socket.destroy()
    // TCP can deliver several seconds of perfectly valid steering at once
    // after Wi-Fi recovers. Bank up to four seconds at 240 messages/second.
    const at = now()
    allowance = Math.min(960, allowance + Math.max(0, at - last) * .24)
    last = at
    for (const line of messages) {
      if (socket.destroyed || socket.writableEnded) return
      if (--allowance < 0 || Buffer.byteLength(line) > limit) return socket.destroy()
      let data
      try { data = JSON.parse(line) } catch { return socket.destroy() }
      if (!data || typeof data.type !== 'string') return socket.destroy()
      timeout.refresh()
      if (data.type !== 'ping') receive(data)
    }
  })
  return (data, encoded) => {
    if (!socket.writable || socket.destroyed) return
    if (data.type === 'room' || data.type === 'start' || data.type === 'closed') latest = undefined
    const line = encoded ?? JSON.stringify(data) + '\n'
    if (data.type === 'state' && (socket.writableNeedDrain || latest)) {
      latest = line
      return
    }
    // Don't let one sleeping computer retain an ever-growing queue of frames.
    if (socket.writableLength > maxState * 8) return socket.destroy()
    socket.write(line)
  }
}

function createLan(emit, loadTimeout = 30000) {
  let room
  function close(reason, deliberate = false) {
    const old = room
    room = undefined
    if (!old) return
    clearInterval(old.timer)
    clearTimeout(old.deadline)
    old.server?.close()
    for (const socket of old.sockets) {
      if (deliberate && old.server && socket.writable && !socket.destroyed) {
        socket.end(JSON.stringify({ type:'closed', reason:reason || 'The host closed the room.' }) + '\n')
        const timer = setTimeout(() => socket.destroy(), 1200)
        timer.unref()
        socket.once('close', () => clearTimeout(timer))
      } else socket.destroy()
    }
    if (reason) emit({ type: 'closed', reason })
  }

  function host(data, r) {
    const address = data.address
    if (!addresses().includes(address)) return close('Choose this computer’s Wi-Fi or Ethernet address.')
    const code = String(randomInt(100000, 1000000))
    const people = [{ name: text(data.name) || 'Host', plate:plate(data.plate), car: data.car, slot: 0, assisted: true, handicap: handicap(data.handicap), ready: false }]
    let mode = 'circuit', trackId = data.trackId, round = 0, playing = false, go = false, invite
    const broadcast = event => {
      for (const p of people.slice(1)) p.send?.(event)
      emit(event)
    }
    const roster = type => {
      // Reassign anonymous labels when rematches compact the grid.
      const players = people.map(({ name, plate, car, slot, assisted, handicap }) => ({
        name: name || 'Driver ' + (slot + 1), plate, car, slot, assisted, handicap,
      }))
      // Arena always runs on the airstrip. Preserve the previous circuit
      // selection for the lobby when everybody returns after the battle.
      const course = type === 'start' && mode === 'arena' ? 'airport' : trackId
      for (const person of people) {
        const event = { type, version, course: r.course, players, mode, trackId: course, slot: person.slot, round, invite }
        if (person.slot === 0) emit(event)
        else person.send?.(event)
      }
    }
    const changeDriver = (person, msg) => {
      if (playing) return
      if (r.cars.includes(msg.car) && person.car !== msg.car) person.car = msg.car
      else if (typeof msg.assisted === 'boolean' && person.assisted !== msg.assisted) person.assisted = msg.assisted
      else if (steps.includes(msg.handicap) && person.handicap !== msg.handicap) person.handicap = msg.handicap
      else return
      roster('room')
    }
    const clearDeadline = () => {
      clearTimeout(r.deadline)
      r.deadline = undefined
    }
    const checkReady = () => {
      if (!playing || go || !people[0].ready || !people.every(p => p.ready || p.gone)) return
      clearDeadline()
      go = true
      broadcast({ type: 'go', round })
    }
    const stateTooLarge = () => close('Could not share race data. Please host a new room.', true)
    // Count a driver out once, whether the socket closed or loading timed out.
    const drop = person => {
      if (person.gone) return
      person.gone = true
      broadcast({ type:'left', slot:person.slot, round })
      checkReady()
    }
    const server = r.server = net.createServer(socket => {
      if (room !== r || !privateAddress(socket.remoteAddress)) return socket.destroy()
      r.sockets.add(socket)
      let person
      const deadline = setTimeout(() => socket.destroy(), 4000)
      const reject = message => {
        send({ type: 'closed', reason: message })
        socket.end()
      }
      const send = channel(socket, 1024, msg => {
        if (room !== r) return
        if (!person) {
          if (msg.type !== 'join' || msg.code !== code) return reject('Check the room code with the host.')
          if (msg.version !== version || msg.course !== r.course || !r.cars.includes(msg.car)) {
            return reject('All drivers need the same game version.')
          }
          if (playing) return reject('Round running. Join once everyone is back in the lobby.')
          if (people.length >= capacity[mode]) return reject(mode === 'arena'
            ? 'This room has eight drivers already.' : 'This room has twelve drivers already.')
          clearTimeout(deadline)
          person = { slot: people.length, name: text(msg.name),
            car: msg.car, plate:plate(msg.plate), assisted: true, handicap: handicap(msg.handicap), send, socket }
          people.push(person)
          roster('room')
          return
        }
        if (msg.round !== round) return
        if (msg.type === 'driver') return changeDriver(person, msg)
        if (!playing) return
        if (msg.type === 'ready') { person.ready = true; checkReady() }
        if (msg.type === 'input' && go) {
          const input = controls(msg.input)
          if (input) emit({ type: 'input', slot: person.slot, input, round })
        }
      }, () => {
        clearTimeout(deadline)
        r.sockets.delete(socket)
        if (!person || room !== r || !people.includes(person)) return
        if (playing) drop(person)
        else {
          people.splice(people.indexOf(person), 1)
          people.forEach((p, i) => { p.slot = i })
          roster('room')
        }
      })
    })
    server.maxConnections = 16
    // A repeat visit normally needs only the fresh six digits. Another
    // room on this computer can still host on its own OS-assigned port.
    let preferred = true
    server.on('error', error => {
      if (room !== r) return
      if (preferred && !server.listening && ['EADDRINUSE','EACCES'].includes(error.code)) {
        preferred = false
        server.listen({ host: address, port: 0 })
      } else close('Could not host here. Check your local network permissions.')
    })
    server.once('listening', () => {
      if (room !== r) { server.close(); return }
      invite = invitation(address, server.address().port, code)
      roster('room')
    })
    server.listen({ host: address, port: roomPort })
    r.timer = setInterval(() => people.slice(1).forEach(p => p.send({type:'ping'})), 1800)
    r.action = msg => {
      if (msg.type === 'driver' && msg.round === round) changeDriver(people[0], msg)
      else if (!playing && msg.type === 'configure' && r.tracks.includes(msg.trackId) &&
               validMode(msg.mode) && people.length <= capacity[msg.mode]) {
        trackId = msg.trackId
        mode = msg.mode
        roster('room')
      } else if (!playing && msg.type === 'start' && people.length >= 2) {
        round++
        playing = true
        go = false
        for (const p of people) p.ready = false
        r.deadline = setTimeout(() => {
          // A client that never loads must not freeze the remaining field.
          if (!people[0].ready) return close('Could not load the event in time. Please host a new room.')
          for (const p of people.slice(1)) if (!p.ready && !p.gone) {
            p.send({ type:'closed', reason:'Loading took too long. Rejoin in the next round.' })
            p.socket.end()
            // A peer that never answers keeps its half-closed socket until the
            // channel timeout. Don't make the loaded drivers wait for that.
            drop(p)
          }
          checkReady()
        }, loadTimeout)
        roster('start')
      } else if (playing && msg.round === round) {
        if (msg.type === 'ready') { people[0].ready = true; checkReady() }
        if (msg.type === 'state' && go && validState(msg.state)) {
          const packet = { type:'state', round, state:msg.state }
          // Encode the shared frame once. Each socket retains its own latest
          // buffer while blocked. The newline is outside the receiver's limit.
          const line = Buffer.from(JSON.stringify(packet) + '\n')
          const bytes = line.length - 1
          if (bytes > maxState) {
            console.warn('Skipped oversized LAN update', { round, bytes, limit:maxState })
            // A single missed frame can be superseded. Never leave the other
            // drivers waiting for a finish or a stream that cannot recover.
            if (msg.state?.done === true) return stateTooLarge()
            r.deadline ??= setTimeout(stateTooLarge, 1000)
            return
          }
          if (r.deadline) clearDeadline()
          for (let i = 1; i < people.length; i++) people[i].send(packet, line)
        } else if (msg.type === 'rematch') {
          clearDeadline()
          playing = false
          for (let i = people.length-1; i>0; i--) if (people[i].gone) people.splice(i, 1)
          people.forEach((p, i) => { p.slot = i })
          roster('room')
        }
      }
    }
  }

  function join(data, r) {
    const target = parseInvite(data.invite)
    if (!target) return close('Enter the host’s address and six-digit room code.')
    let round = 0, connected = false, seats = 0
    const socket = net.createConnection({ host:target.host, port:target.port })
    r.sockets.add(socket)
    const send = channel(socket, maxState, msg => {
      if (room !== r) return
      if (msg.type === 'closed') return close(text(msg.reason) ? String(msg.reason).slice(0,120) : 'Room closed.')
      if (msg.type === 'room' || msg.type === 'start') {
        const players = msg.players
        if (msg.version !== version || msg.course !== r.course || !validMode(msg.mode) ||
          !Array.isArray(players) || players.length < 2 || players.length > capacity[msg.mode] ||
          players.some((p,i) => !p || p.slot !== i || !r.cars.includes(p.car)) ||
          !Number.isInteger(msg.slot) || msg.slot < 1 || msg.slot >= players.length ||
          !r.tracks.includes(msg.trackId) || (msg.type === 'start' && msg.mode === 'arena' && msg.trackId !== 'airport') ||
          !Number.isSafeInteger(msg.round) || msg.round < round) {
          return close('This room is using another game version.')
        }
        clearTimeout(r.deadline)
        connected = true
        seats = players.length
        round = msg.round
        emit({ type:msg.type, mode:msg.mode, trackId:msg.trackId, round,
          invite:data.invite, slot:msg.slot,
          players: players.map(p => ({ name:text(p.name), plate:plate(p.plate), car:p.car, slot:p.slot, assisted:p.assisted !== false, handicap:handicap(p.handicap) })) })
      } else if (connected && msg.round === round) {
        if (msg.type === 'state' && validState(msg.state)) emit({type:'state', round, state:msg.state})
        if (msg.type === 'go') emit({ type:'go', round })
        if (msg.type === 'left' && Number.isInteger(msg.slot) && msg.slot > 0 && msg.slot < seats)
          emit({ type:'left', slot:msg.slot, round })
      }
    }, () => {
      if (room === r) close(connected ? 'Lost connection to the host.' : 'Could not reach the host. Check the address and network.')
    })
    socket.once('connect', () => {
      if (room !== r) return socket.destroy()
      send({ type:'join', version, course:r.course, code:target.code, name:text(data.name), plate:plate(data.plate), car:data.car, handicap:handicap(data.handicap) })
      r.timer = setInterval(() => send({type:'ping'}), 1800)
    })
    r.deadline = setTimeout(() => close('No response. Check the network and address.'), 6000)
    r.action = msg => {
      if (!connected || msg.round !== round) return
      if (msg.type === 'driver') send({type:'driver', round, car:msg.car, assisted:msg.assisted, handicap:msg.handicap})
      if (msg.type === 'ready') send({type:'ready', round})
      if (msg.type === 'input' && msg.input) send({type:'input', round, input:controls(msg.input)})
    }
  }

  function command(msg) {
    if (!msg || typeof msg.type !== 'string') return
    if (msg.type === 'leave') return close(undefined, true)
    if (msg.type !== 'host' && msg.type !== 'join') return room?.action?.(msg)
    close()
    if (!Array.isArray(msg.cars) || !Array.isArray(msg.tracks) ||
        !msg.cars.every(validId) || !msg.tracks.every(validId) || !msg.cars.includes(msg.car) ||
        !msg.tracks.includes(msg.trackId)) return emit({type:'closed',reason:'Choose a vehicle and track first.'})
    if (!validCourse(msg.course)) return emit({type:'closed',reason:'All drivers need the same game version.'})
    room = { sockets:new Set(), cars:msg.cars, tracks:msg.tracks, course:msg.course }
    if (msg.type === 'host') host(msg, room)
    else join(msg, room)
  }
  return { command, close }
}

module.exports = { createLan, addresses, parseInvite, controls, inviteClipboard, channel }
