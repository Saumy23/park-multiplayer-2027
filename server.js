import { slide, inside, atSofa, house, updateShow } from './gallery.js'
import express from 'express'
import { createServer } from 'node:http'
import { randomInt, randomUUID } from 'node:crypto'
import { Server } from 'socket.io'
import { actions, styles, floor, near, dist } from './shared.js'
const app = express(),
  http = createServer(app),
  rooms = new Map()
const io = new Server(http, {
  cors: { origin: process.env.CLIENT_ORIGIN?.split(',') || true },
  maxHttpBufferSize: 350000,
})
app.get('/gallery-version', (_, res) => res.json({ version: 1 }))
app.get('/health', (_, res) => res.send('ok'))
if (process.argv.includes('--dev')) {
  const vite = await import('vite')
  app.use(
    (
      await vite.createServer({
        server: { middlewareMode: true, hmr: { server: http } },
      })
    ).middlewares,
  )
} else app.use(express.static('dist'))
const code = () =>
  Array.from({ length: 6 }, () => String.fromCharCode(65 + randomInt(26))).join(
    '',
  )
const str = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
const photo = (s) =>
  typeof s === 'string' &&
  s.length < 300000 &&
  /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s)
    ? s
    : ''
const color = (s) =>
  typeof s === 'string' && /^#[a-f0-9]{6}$/i.test(s) ? s : '#ffaaaa'
const online = (r) =>
  r.users.length === 2 && r.users.every((u) => u.id && u.avatar)
function state(r) {
  return {
    code: r.code,
    show: r.show,
    people: r.users.map((u) => ({
      ...u.avatar,
      online: !!u.id,
      talking: !!u.talking,
      seated: !!u.seated,
      ready: !!u.avatar,
    })),
    mode: r.mode,
    ask: r.ask,
    end: r.end,
    count: r.count,
    time: Date.now(),
  }
}
function sync(r) {
  io.to(r.code).emit('state', state(r))
}
function release(r) {
  r.mode = ''
  r.ask = -1
  r.end = 0
  r.users.forEach((u) => (u.v = null))
  sync(r)
}
io.on('connection', (s) => {
  let r,
    u,
    i,
    quota = 120
  const timer = setInterval(() => (quota = 120), 1000)
  s.use((_, next) => {
    if (--quota >= 0) next()
  })
  s.on('enter', (data, ack) => {
    if (r || !data || typeof ack !== 'function') return
    const direct =
      typeof data.park === 'string' && /^[a-f0-9]{64}$/.test(data.park)
    if (data.park && (!direct || ![0, 1].includes(data.seat)))
      return ack({ error: 'Invalid invite.' })
    let key = direct ? 'pair:' + data.park : str(data.code, 6).toUpperCase()
    if (!key || (direct && !rooms.has(key))) {
      if (rooms.size >= 200) return ack({ error: 'Park busy. Try later.' })
      if (!direct) {
        do key = code()
        while (rooms.has(key))
      }
      rooms.set(key, {
        code: key,
        users: direct
          ? [0, 1].map((n) => ({
              token: randomUUID(),
              cool: {},
              p: { x: n * 1.15, z: 15, a: Math.PI, speed: 0 },
            }))
          : [],
        photos: [],
        show: {
          anchor: Date.now(),
          step: 0,
          interval:
            Number.isInteger(data.interval) &&
            data.interval >= 500 &&
            data.interval <= 10000
              ? data.interval
              : 1200,
          paused: false,
          wish: 0,
        },
        mode: '',
        ask: -1,
        end: 0,
        count: 0,
      })
    }
    const room = rooms.get(key)
    if (!room) return ack({ error: 'Room expired or code incorrect.' })
    let user = direct
      ? room.users[data.seat]
      : room.users.find((a) => a.token === data.token)
    if (direct && user.id && user.token !== data.token)
      return ack({
        error: 'That avatar is already here. Pick the other portrait.',
      })
    if (!user) {
      if (room.users.length >= 2)
        return ack({ error: 'This park already has two guests.' })
      user = {
        token: randomUUID(),
        cool: {},
        p: { x: room.users.length ? 1.15 : 0, z: 15, a: Math.PI, speed: 0 },
      }
      room.users.push(user)
    }
    if (user.id) io.sockets.sockets.get(user.id)?.disconnect(true)
    if (direct && user.token !== data.token) user.token = randomUUID()
    r = room
    u = user
    i = r.users.indexOf(u)
    u.id = s.id
    s.join(key)
    ack({ token: u.token, i, ...state(r) })
    s.emit('album', r.photos)
    sync(r)
  })
  s.on('clock', (ack) => {
    if (u && typeof ack === 'function') ack(Date.now())
  })
  s.on('gallery', (action) => {
    if (!u?.avatar || !inside(u.p)) return
    if (action === 'sit') {
      if (
        !online(r) ||
        !r.users.every((b) => atSofa(b.p) && !b.seated) ||
        (r.mode && r.mode !== 'Hold')
      )
        return
      r.mode = 'Sofa'
      r.ask = -1
      r.end = 0
      r.users.forEach((b, n) => {
        b.v = null
        b.p = { x: house.x + (n ? 0.49 : -0.49), z: house.sofa, a: 0, speed: 0 }
      })
      return sync(r)
    }
    if (!['pause', 'play', 'next', 'prev', 'speed', 'wish'].includes(action))
      return
    const t = Date.now()
    if (t < u.cool.gallery) return
    u.cool.gallery = t + 130
    updateShow(r.show, action, t)
    io.to(r.code).emit('gallery', r.show)
  })
  s.on('avatar', (a) => {
    if (!u || !a || !str(a.name, 18) || u.avatar) return
    u.avatar = {
      name: str(a.name, 18),
      girl: !!a.girl,
      skin: color(a.skin),
      outfit: color(a.outfit),
      hair: ['Crop', 'Buns', 'Curls'].includes(a.hair) ? a.hair : 'Crop',
      photo: photo(a.photo),
    }
    sync(r)
  })
  s.on('photo', (a) => {
    if (
      r?.code.startsWith('pair:') ||
      i !== 0 ||
      !a ||
      !Number.isInteger(a.index) ||
      a.index < 0 ||
      a.index >= 12 ||
      !photo(a.url)
    )
      return
    r.photos[a.index] = {
      url: a.url,
      caption: str(a.caption, 60) || 'Our favourite memory',
    }
    io.to(r.code).emit('photo', { index: a.index, ...r.photos[a.index] })
  })
  // Relay only live, short mono buffers between the two opted-in seats.
  s.on('mic', (active) => {
    if (!u?.avatar || !r.code.startsWith('pair:')) return
    u.talking = active === true && online(r)
    sync(r)
  })
  s.on('speech', (packet) => {
    if (!u?.talking || !Buffer.isBuffer(packet) || packet.length !== 1280)
      return
    const partner = r.users[1 - i]
    if (partner?.id && partner.talking)
      s.to(partner.id).volatile.emit('speech', packet)
  })
  s.on('move', (v) => {
    if (u?.seated) return
    if (
      !u?.avatar ||
      !Number.isFinite(v?.x) ||
      !Number.isFinite(v.z) ||
      Math.abs(v.x) > 5 ||
      Math.abs(v.z) > 5
    )
      return
    const k = (v.run ? 5 : 2.8) / Math.max(1, Math.hypot(v.x, v.z))
    u.v = { x: v.x * k, z: v.z * k, t: Date.now() }
  })
  s.on('act', (a, msg) => {
    if (!u?.avatar || typeof a !== 'string') return
    const t = Date.now(),
      other = r.users[1 - i],
      both = online(r)
    if (a === 'Release') {
      if (r.mode === 'Sofa') r.users.forEach((b) => (b.p.z = house.sofa + 1.28))
      if (r.mode || r.ask >= 0) release(r)
      return
    }
    if (a === 'Cinema' && !r.mode && r.code.startsWith('pair:')) {
      u.seated = !u.seated
      u.v = null
      u.p = {
        x: i ? 0.58 : -0.58,
        z: u.seated ? -5.6 : -4.6,
        a: Math.PI,
        speed: 0,
      }
      return sync(r)
    }
    if (
      r.users.some((p) => p.seated) &&
      (a === 'Hold' ||
        a === 'Hug' ||
        a.startsWith('Ride') ||
        styles.includes(a))
    )
      return s.emit('notice', 'Stand up from the cinema first.')
    if (
      r.mode &&
      r.mode !== 'Hold' &&
      !actions.includes(a) &&
      !(styles.includes(a) && styles.includes(r.mode))
    )
      return
    if (a === 'Hold' && both && dist(u.p, other.p) < 2.6) {
      if (r.ask === 1 - i) {
        r.mode = 'Hold'
        r.ask = -1
      } else r.ask = i
      return sync(r)
    }
    if (/^Ride[012]$/.test(a)) {
      const n = +a[4]
      if (!both || !near(u.p, n) || !near(other.p, n))
        return s.emit('notice', 'Pehle apne partner ko paas bulao 💕')
      r.mode = a
      r.ask = -1
      r.end = t + 30000
      return sync(r)
    }
    if (styles.includes(a) && both && r.users.every((b) => floor(b.p))) {
      r.mode = a
      r.ask = -1
      r.end = t + 20000
      return sync(r)
    }
    if ((!actions.includes(a) && a !== 'Memories') || t < u.cool[a]) return
    if (a === 'Hug') {
      if (!both || dist(u.p, other.p) > 3 || (r.mode && r.mode !== 'Hold'))
        return s.emit('notice', 'Come closer for a hug 💕')
      r.mode = a
      r.ask = -1
      r.end = t + 2600
      sync(r)
    }
    if (a === 'Countdown') {
      if (t < r.count + 10000) return
      r.count = t + 10000
      sync(r)
    }
    u.cool[a] = t + (a === 'Chat' ? 800 : 2500)
    io.to(r.code).emit('event', { a, i, msg: str(msg, 100), t })
  })
  s.on('disconnect', () => {
    clearInterval(timer)
    if (!u || u.id !== s.id) return
    u.id = null
    u.seated = false
    r.users.forEach((p) => (p.talking = false))
    r.last = Date.now()
    release(r)
  })
})

setInterval(() => {
  const t = Date.now()
  for (const r of rooms.values()) {
    if (!r.users.some((u) => u.id)) {
      if (t - r.last > 1800000) rooms.delete(r.code)
      continue
    }
    if (r.end && t >= r.end) release(r)
    const ps = r.users.map((u) => u.p)
    if (r.ask >= 0 && dist(...ps) > 2.6) {
      r.ask = -1
      sync(r)
    }
    const velocities = r.users.map((u) =>
      u.v && t - u.v.t < 300 ? u.v : { x: 0, z: 0 },
    )
    const leader = velocities.findIndex((v) => Math.hypot(v.x, v.z) > 0.05)
    ps.forEach((p, i) => {
      const v = velocities[i]
      p.speed = 0
      if ((r.mode && r.mode !== 'Hold') || (r.mode === 'Hold' && leader !== i))
        return
      p.speed = Math.hypot(v.x, v.z)
      if (p.speed > 0.05) p.a = Math.atan2(v.x, v.z)
      slide(p, p.x + v.x * 0.05, p.z + v.z * 0.05)
    })
    if (r.mode === 'Hold') {
      const j = Math.max(0, leader),
        p = ps[j],
        d = j ? -0.95 : 0.95
      const partner = ps[1 - j]
      slide(partner, p.x + d * Math.cos(p.a), p.z - d * Math.sin(p.a))
      partner.a = p.a
      partner.speed = p.speed
      if (dist(partner, p) > 1.6) release(r)
    }
    io.to(r.code).volatile.emit('positions', ps)
  }
}, 50)
http.listen(process.env.PORT || 5173, '0.0.0.0', () =>
  console.log('Park open on port', http.address().port),
)
