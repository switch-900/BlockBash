// The match: one level, you, bots or other players over Lumamesh, the rules
// of the chosen mode. Peer to peer: everyone simulates themselves, a shooter
// reports its hits, and one player (the host) settles keys and match timing.

import * as THREE from 'three'
import { createEngine, joinRoom } from '../stack/index.js'
import { GAME, MODES, TEAMS } from '../config.js'
import { MAPS } from './maps.js'
import { buildLevel, setWobble, EYE } from './level.js'
import { WEAPONS, PICKUP_WEAPON, PICKUP_RESPAWN, HEADSHOT, MINE, loadout, giveWeapon, giveAmmo, giveMines, bestWeapon } from './weapons.js'
import { weaponGeometry, WEAPON_MODELS, flatMaterial, makeKeyCase, armorGeometry, ammoGeometry, mineGeometry } from './models.js'
import { makeCharacter, rosterIds } from './characters.js'
import { createControls } from './controls.js'
import { createHud, boardHtml } from './hud.js'
import { play, initAudio, setMusic } from './audio.js'
import { createGadget } from './gadget.js'
import { shareInvite } from '../invite.js'
import { localMesh } from './localmesh.js'
import { makeBrain, think } from './bots.js'
import { loadAvatarKit, makeVrmAgent } from './avatar.js'
import { texture, setTextureStyle } from './tex.js'
import { seeded, clamp, lerp, now, angleDiff, forward, dist3, round, AGENT_NAMES } from './util.js'

const RESPAWN_MS = 3000
const WHITE = new THREE.Color(0.95, 0.93, 0.88)
const END_MS = 10000
const KEY_RETURN_MS = 25000

export async function startGame(opts) {
  const def = MAPS[opts.map] || MAPS.foundry
  const mode = MODES[opts.mode] || MODES.ffa
  const teams = mode.teams
  const app = document.getElementById('app')
  const wrap = document.getElementById('wrap')
  wrap.classList.toggle('r43', !!opts.r43)
  wrap.classList.toggle('scan', !!opts.lowres)
  const touchUi = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
  wrap.classList.toggle('touch', touchUi)
  setTextureStyle({ smooth: !opts.lowres })

  // ---------------------------------------------------------------- renderer
  const engine = createEngine({ parent: app, antialias: !opts.lowres, background: def.background, fov: 62, maxDpr: 2 })
  const { scene, camera, renderer } = engine
  camera.near = 0.05
  camera.far = 240
  camera.rotation.order = 'YXZ'
  scene.add(camera)
  scene.fog = new THREE.Fog(def.fog[0], def.fog[1], def.fog[2])
  const fitRes = () => {
    const h = app.clientHeight || innerHeight
    const w = app.clientWidth || innerWidth
    renderer.setPixelRatio(opts.lowres ? clamp(240 / h, 0.2, 1) : Math.min(devicePixelRatio || 1, 2))
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    // HUD unit: one "console pixel", but never so big that text runs off a narrow screen
    wrap.style.setProperty('--u', Math.max(1.4, Math.min(h / 240, w / 230)) + 'px')
    wrap.classList.toggle('portrait', h > w)
    setWobble(opts.wobble ? 60 * (w / h) : 0, opts.wobble ? 60 : 0)
  }
  fitRes()
  addEventListener('resize', fitRes)

  // ---------------------------------------------------------------- level
  const level = buildLevel(def)
  scene.add(level.group)
  if (def.outdoor) scene.add(makeSky(def))
  const rand = seeded('game:' + Math.random())

  const hud = createHud()
  const controls = createControls(renderer.domElement, document.getElementById('touch'))
  controls.scheme = opts.controls || 'classic'
  controls.aimToggle = !!opts.aimToggle
  // classic aim mode: a free crosshair in screen fractions (-1..1), the view pans at the edges
  const aimCH = { x: 0, y: 0 }
  let aimMode = false
  const aimV = new THREE.Vector3()
  document.getElementById('touch').classList.toggle('hidden', !touchUi)

  // ---------------------------------------------------------------- effects
  const fx = makeEffects(scene)

  // ---------------------------------------------------------------- viewmodel
  const vmMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  const vm = new THREE.Group()
  camera.add(vm)
  const vmMeshes = WEAPONS.map((w) => {
    const m = new THREE.Mesh(weaponGeometry(w.id), vmMat)
    m.visible = false
    vm.add(m)
    return m
  })
  const flash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.2),
    new THREE.MeshBasicMaterial({ map: texture('flash'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  )
  flash.visible = false
  vm.add(flash)
  const VM_POS = new THREE.Vector3(0.12, -0.115, -0.36)
  vm.scale.setScalar(0.8)

  // ---------------------------------------------------------------- avatars
  // everyone starts as a blocky agent and becomes the inscribed Satoshi once it has loaded
  let kit = null
  function upgrade(a) {
    if (!kit || !a.agent || a.char !== 'satoshi') return
    const token = (a.agentToken = (a.agentToken || 0) + 1)
    makeVrmAgent(kit, a.team)
      .then((agent) => {
        if (actors.get(a.id) !== a || a.agentToken !== token) return agent.dispose()
        scene.remove(a.agent.root)
        a.agent.dispose()
        a.agent = agent
        a.agent.isVrm = true
        scene.add(agent.root)
      })
      .catch((err) => console.warn('[avatar]', err?.message || err))
  }
  if (opts.avatars !== false) {
    // the level is baked and unlit; these lights only reach the avatars' MToon materials
    const amb = new THREE.Color(def.ambient ?? 0x707070)
    scene.add(new THREE.HemisphereLight(new THREE.Color(0xffffff).lerp(amb, 0.3), amb.clone().multiplyScalar(0.6), 2.2))
    const sun = new THREE.DirectionalLight(0xfff2dc, 1.6)
    sun.position.set(...(def.sun || [0.3, 1, 0.5]))
    scene.add(sun)
  }
  if (opts.avatars !== false)
    loadAvatarKit()
      .then((k) => {
        kit = k
        for (const a of actors.values()) upgrade(a)
      })
      .catch((err) => console.warn('[avatar] using blocky agents:', err?.message || err))

  // ---------------------------------------------------------------- state
  let room = null
  let myId = 'me'
  const actors = new Map()
  const scores = new Map()
  const teamScore = [0, 0]
  const match = { m: 0, phase: 'wait', endsAt: 0, nextAt: 0 }
  let synced = false
  let hadBots = false
  let lastPeerAt = 0
  const lastSyncTo = new Map()
  const bots = []

  const nick = (opts.nick || 'AGENT').toUpperCase().slice(0, 14)
  const me = makeActor('me', nick, 'me', teams ? 0 : -1, rosterIds.includes(opts.character) ? opts.character : 'satoshi')

  const picks = level.pickups.map((p, i) => ({ ...p, i, readyAt: 0, mesh: pickupMesh(p.kind) }))
  for (const p of picks) {
    p.mesh.position.set(p.x, p.y + 0.55, p.z)
    scene.add(p.mesh)
  }
  const keys = [0, 1].map((k) => homeKey(k))
  const keyMeshes = [0, 1].map((k) => {
    const g = makeKeyCase(k)
    if (mode.id === 'ctk') scene.add(g)
    return g
  })
  if (mode.id === 'ctk' || teams) for (const b of level.bases) if (b) scene.add(basePad(b))

  function homeKey(k) {
    const b = level.bases[k] || { x: 0, y: 0, z: 0 }
    return { state: 'home', by: null, x: b.x, y: b.y, z: b.z, at: 0 }
  }

  function makeActor(id, name, kind, team, char = 'satoshi') {
    const a = {
      char,
      id,
      nick: name,
      kind,
      team,
      body: { x: 0, y: 0, z: 0, vy: 0, ground: true },
      prev: { x: 0, y: 0, z: 0 },
      vx: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      hp: 100,
      armor: 0,
      alive: false,
      deadAt: 0,
      wi: 1,
      load: loadout(),
      nextFire: 0,
      reloadUntil: 0,
      swapUntil: 0,
      fireCount: 0,
      lastF: 0,
      spawnCount: 0,
      carrying: -1,
      lastHit: null,
      protectUntil: 0,
      phase: 0,
      speed: 0,
      kick: 0,
      agent: null,
      bot: null,
      keyAt: 0,
    }
    actors.set(id, a)
    if (kind !== 'me') {
      a.agent = makeCharacter(char, team)
      scene.add(a.agent.root)
      upgrade(a)
    }
    return a
  }
  function dropActor(a) {
    if (a.agent) {
      scene.remove(a.agent.root)
      a.agent.dispose()
    }
    actors.delete(a.id)
  }
  function retintAgent(a) {
    if (!a.agent) return
    scene.remove(a.agent.root)
    a.agent.dispose()
    a.agent = makeCharacter(a.char, a.team)
    scene.add(a.agent.root)
    upgrade(a)
  }

  const sc = (id) => {
    if (!scores.has(id)) {
      const a = actors.get(id)
      scores.set(id, { id, nick: a?.nick || String(id).slice(0, 6), team: a?.team ?? -1, k: 0, d: 0, c: 0, bot: a?.kind === 'bot' })
    }
    return scores.get(id)
  }
  const teamOf = (id) => actors.get(id)?.team ?? scores.get(id)?.team ?? -1
  const enemies = (a, b) => a !== b && (!teams || a.team !== b.team)
  const send = (type, data) => {
    try {
      room?.emit(type, data)
    } catch {}
  }

  // ---------------------------------------------------------------- spawning
  function pickSpawn(a) {
    let list = level.spawns
    if (teams) {
      const own = list.filter((s) => s.team === a.team || s.team === -1)
      if (own.length) list = own
    }
    const others = [...actors.values()].filter((o) => o !== a && o.alive)
    const scored = list
      .map((s) => {
        let d = 60
        for (const o of others) {
          const dd = dist3(s, o.body)
          if (dd < 1.5) return { s, score: -1 }
          if (enemies(a, o)) d = Math.min(d, dd)
        }
        return { s, score: d + rand() * 4 }
      })
      .sort((x, y) => y.score - x.score)
    return scored[Math.floor(rand() * Math.min(3, scored.length))].s
  }
  function respawn(a) {
    const s = pickSpawn(a)
    Object.assign(a.body, { x: s.x, y: s.y, z: s.z, vy: 0, ground: true })
    Object.assign(a.prev, { x: s.x, y: s.y, z: s.z })
    a.vx = a.vz = 0
    a.yaw = Math.atan2(s.x, s.z) + (rand() - 0.5) * 0.6
    a.pitch = 0
    a.hp = 100
    a.armor = 0
    a.alive = true
    a.load = loadout()
    a.wi = 1
    a.reloadUntil = a.swapUntil = 0
    a.carrying = -1
    a.lastHit = null
    a.protectUntil = now() + 2000
    a.spawnCount++
    if (a === me) (aimCH.x = aimCH.y = 0), (me.jolt = 0)
    if (a === me) {
      hud.dead(false)
      hud.message('')
    }
  }

  // Joining a match already running: take the smaller side. The host's sync
  // lists every player's team, which is known before their positions arrive.
  function chooseTeam() {
    if (!teams) return -1
    const side = new Map()
    for (const s of scores.values()) if (s.id !== myId && !s.bot && s.team >= 0 && (!room || room.peers.has(s.id))) side.set(s.id, s.team)
    for (const a of actors.values()) if (a !== me && a.team >= 0 && a.kind !== 'bot') side.set(a.id, a.team)
    const count = [0, 0]
    for (const t of side.values()) count[t]++
    if (count[0] !== count[1]) return count[0] < count[1] ? 0 : 1
    return rand() < 0.5 ? 0 : 1
  }
  // A new match: everyone in the room sorts the same ids and takes alternate
  // sides, so two friends never land on the same team by chance.
  function teamBySeat() {
    if (!teams) return -1
    const ids = [myId, ...(room ? room.peers.keys() : [])].sort()
    return ids.indexOf(myId) % 2
  }
  function setMyTeam(t) {
    me.team = t
    sc(myId).team = t
  }

  // ---------------------------------------------------------------- bots
  function spawnBots() {
    const n = clamp(opts.bots ?? 3, 0, 7)
    const names = [...AGENT_NAMES].sort(() => rand() - 0.5)
    const count = [me.team === 0 ? 1 : 0, me.team === 1 ? 1 : 0]
    const others = rosterIds.filter((c) => c !== me.char)
    const castOffset = Math.floor(rand() * others.length)
    for (let i = 0; i < n; i++) {
      const team = teams ? (count[0] <= count[1] ? 0 : 1) : -1
      if (teams) count[team]++
      const b = makeActor('bot:' + i, names[i % names.length], 'bot', team, others[(i + castOffset) % others.length])
      b.bot = makeBrain(b.id, clamp((opts.skill ?? 0.55) + (rand() - 0.5) * 0.3, 0.1, 1))
      b.bot.role = i % 2
      bots.push(b)
      sc(b.id)
      respawn(b)
    }
  }
  function removeBots() {
    for (const b of bots) {
      dropActor(b)
      scores.delete(b.id)
    }
    bots.length = 0
    for (const K of keys) if (K.by?.startsWith?.('bot:')) Object.assign(K, homeKey(keys.indexOf(K)))
  }
  const wantBots = () => (!room || room.peers.size === 0) && (opts.bots ?? 3) > 0

  // ---------------------------------------------------------------- match flow
  function resetMatch(m, leftMs) {
    match.m = m
    match.phase = 'live'
    match.endsAt = now() + leftMs
    match.nextAt = 0
    for (const s of scores.values()) (s.k = 0), (s.d = 0), (s.c = 0)
    teamScore[0] = teamScore[1] = 0
    keys[0] = homeKey(0)
    keys[1] = homeKey(1)
    for (const p of picks) p.readyAt = 0
    for (const a of actors.values()) a.carrying = -1
    clearMines()
    respawn(me)
    for (const b of bots) respawn(b)
    play('start')
    hud.message(`<div>${mode.name}</div><div class="small">${def.name}</div>`, 2600)
  }
  function hostStart(m) {
    const left = mode.minutes * 60000
    setMyTeam(teamBySeat())
    resetMatch(m, left)
    send('start', { m, left })
  }
  function endMatch(winner) {
    if (match.phase !== 'live') return
    match.phase = 'end'
    match.nextAt = now() + END_MS
    match.winner = winner
    hud.message(`<div>MATCH OVER</div><div class="small">${winner}</div>`, END_MS)
    play('capture')
  }
  function winnerText() {
    if (teams) {
      if (teamScore[0] === teamScore[1]) return 'DRAW'
      const t = teamScore[0] > teamScore[1] ? 0 : 1
      return `<span style="color:${TEAMS[t].css}">${TEAMS[t].name} TEAM WINS</span>`
    }
    const top = [...scores.values()].filter((s) => actors.has(s.id)).sort((a, b) => b.k - a.k)[0]
    return top ? `${escapeHtml(top.nick)} WINS` : 'DRAW'
  }
  function hostCheck() {
    if (match.phase === 'live') {
      let over = now() > match.endsAt
      if (teams) over ||= Math.max(...teamScore) >= mode.limit
      else for (const s of scores.values()) if (s.k >= mode.limit) over = true
      if (over) {
        const w = winnerText()
        endMatch(w)
        send('end', { m: match.m, w })
      }
    } else if (match.phase === 'end' && now() > match.nextAt) hostStart(match.m + 1)
    // dropped keys go home on their own
    if (mode.id === 'ctk')
      keys.forEach((K, k) => {
        if (K.state === 'dropped' && now() - K.at > KEY_RETURN_MS) {
          Object.assign(K, homeKey(k))
          broadcastKeys({ a: 'auto', k })
        }
      })
    // bring anyone in a different match (or none) up to date
    if (room)
      for (const p of room.peers.values()) {
        const s = latest(p)
        if (!s || s.m === match.m) continue
        if (now() - (lastSyncTo.get(p.id) || 0) < 2000) continue
        lastSyncTo.set(p.id, now())
        send('sync', syncPayload(p.id))
      }
  }
  function syncPayload(to) {
    return {
      to,
      m: match.m,
      ph: match.phase,
      left: Math.max(0, match.endsAt - now()),
      next: Math.max(0, match.nextAt - now()),
      sc: [...scores.values()].filter((s) => !s.bot).map((s) => [s.id, s.nick, s.team, s.k, s.d, s.c]),
      ts: [...teamScore],
      ks: packKeys(),
      pk: picks.map((p) => Math.max(0, Math.round(p.readyAt - now()))),
    }
  }
  function adopt(d, starting = false) {
    const fresh = !synced || d.m !== match.m
    if (synced && d.m < match.m) return
    if (bots.length) removeBots()
    hadBots = false
    synced = true
    match.m = d.m
    match.phase = d.ph || 'live'
    match.endsAt = now() + (d.left || 0)
    match.nextAt = d.ph === 'end' ? now() + (d.next || END_MS) : 0
    scores.clear()
    for (const [id, n, t, k, de, c] of d.sc || []) scores.set(id, { id, nick: n, team: t, k, d: de, c })
    teamScore[0] = d.ts?.[0] || 0
    teamScore[1] = d.ts?.[1] || 0
    if (d.ks) unpackKeys(d.ks)
    if (d.pk) d.pk.forEach((ms, i) => picks[i] && (picks[i].readyAt = now() + ms))
    if (fresh) {
      setMyTeam(starting ? teamBySeat() : chooseTeam())
      sc(myId).nick = nick
      respawn(me)
      play('start')
      hud.message(`<div>${mode.name}</div><div class="small">${def.name}</div>`, 2600)
    }
  }

  function hostId() {
    if (!room) return myId
    const cands = []
    if (synced) cands.push({ id: myId, m: match.m })
    for (const p of room.peers.values()) {
      const s = latest(p)
      if (s?.m > 0) cands.push({ id: p.id, m: s.m })
    }
    if (!cands.length) return [myId, ...room.peers.keys()].sort()[0]
    cands.sort((a, b) => b.m - a.m || (a.id < b.id ? -1 : 1))
    return cands[0].id
  }
  const isHost = () => hostId() === myId
  const latest = (p) => p.buffer[p.buffer.length - 1]?.s

  // ---------------------------------------------------------------- damage
  function damage(victim, dmg, by, wi, head) {
    if (!victim.alive || match.phase !== 'live' || now() < victim.protectUntil) return
    const absorbed = Math.min(victim.armor, dmg)
    victim.armor -= absorbed
    victim.hp -= dmg - absorbed
    victim.lastHit = { by, at: now(), wi }
    if (victim.bot) victim.bot.hurtBy = by
    if (victim === me) {
      play('hurt')
      me.jolt = Math.min(1, (me.jolt || 0) + dmg / 40)
      hud.activity()
      const src = actors.get(by)
      hud.hurt(src ? angleDiff(me.yaw, Math.atan2(-(src.body.x - me.body.x), -(src.body.z - me.body.z))) * -1 : null)
    }
    if (victim.hp <= 0) kill(victim, by, wi, head)
  }
  function kill(victim, by, wi, head) {
    if (!victim.alive) return
    victim.alive = false
    victim.deadAt = now()
    victim.hp = 0
    const d = { by: by || null, w: wi, hs: head ? 1 : 0, x: round(victim.body.x), y: round(victim.body.y), z: round(victim.body.z) }
    if (victim === me) {
      send('die', d)
      play('die')
      hud.dead(true)
    }
    onDie(victim.id, d)
  }
  function onDie(vid, d) {
    const v = actors.get(vid)
    if (v && v.kind === 'remote') (v.alive = false), (v.deadAt = now())
    const vs = sc(vid)
    vs.d++
    const killer = d.by && d.by !== vid ? d.by : null
    if (match.phase === 'live') {
      if (killer) {
        sc(killer).k++
        if (mode.id === 'tdm' && teamOf(killer) >= 0) teamScore[teamOf(killer)]++
      } else if (mode.id === 'ffa') vs.k--
      else if (mode.id === 'tdm' && teamOf(vid) >= 0) teamScore[teamOf(vid)] = Math.max(0, teamScore[teamOf(vid)] - 1)
    }
    const nameOf = (id) => (id === myId ? 'YOU' : actors.get(id)?.nick || scores.get(id)?.nick || '???')
    const colorOf = (id) => (id === myId ? '#ffe36a' : teams && teamOf(id) >= 0 ? TEAMS[teamOf(id)].css : '#e9e4d6')
    const wname = d.w >= 0 && WEAPONS[d.w] ? WEAPONS[d.w].name : 'FALL'
    hud.kill(killer ? nameOf(killer) : null, nameOf(vid), wname, !!d.hs, { k: colorOf(killer), v: colorOf(vid) })
    if (killer === myId) hud.message(`TOOK OUT ${escapeHtml(nameOf(vid))}${d.hs ? '<div class="small">HEADSHOT</div>' : ''}`, 1600)
    if (vid === myId) controls.dropAim()
    if (vid === myId) hud.message(killer ? `TAKEN OUT BY ${escapeHtml(nameOf(killer))}` : 'YOU FELL', RESPAWN_MS)
    if (v && v !== me) play('die', soundAt(v.body))
    if (mode.id === 'ctk' && isHost())
      keys.forEach((K, k) => {
        if (K.state === 'carried' && K.by === vid) dropKey(k, d)
      })
  }

  // ---------------------------------------------------------------- firing
  const eyeOf = (a) => ({ x: a.body.x, y: a.body.y + EYE, z: a.body.z })
  const tmpDir = { x: 0, y: 0, z: 0 }
  let zoomed = false

  function rayActor(o, d, v) {
    const b = v.body
    let best = null
    for (const [x0, y0, z0, x1, y1, z1, head, legs] of [
      [b.x - 0.26, b.y, b.z - 0.26, b.x + 0.26, b.y + 0.88, b.z + 0.26, false, true],
      [b.x - 0.3, b.y + 0.88, b.z - 0.3, b.x + 0.3, b.y + 1.52, b.z + 0.3, false, false],
      [b.x - 0.17, b.y + 1.52, b.z - 0.17, b.x + 0.17, b.y + 1.88, b.z + 0.17, true, false],
    ]) {
      let tmin = 0
      let tmax = 1e9
      for (const [oo, dd, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) {
        if (Math.abs(dd) < 1e-9) {
          if (oo < lo || oo > hi) tmin = 1e9
          continue
        }
        let t0 = (lo - oo) / dd
        let t1 = (hi - oo) / dd
        if (t0 > t1) [t0, t1] = [t1, t0]
        tmin = Math.max(tmin, t0)
        tmax = Math.min(tmax, t1)
      }
      if (tmin <= tmax && tmin < 1e8 && (!best || tmin < best.t)) best = { t: tmin, head, legs }
    }
    return best
  }

  function shoot(a, eye, dir, range, w) {
    const lh = level.raycast(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, range)
    const tl = lh ? lh.t : range
    let best = null
    let bt = tl
    let head = false
    let legs = false
    for (const v of actors.values()) {
      if (!v.alive || !enemies(a, v)) continue
      const h = rayActor(eye, dir, v)
      if (h && h.t < bt) (best = v), (bt = h.t), (head = h.head), (legs = h.legs)
    }
    // aim assist: the nearest enemy within a small cone of the crosshair
    if (!best && a === me && opts.aimAssist && !zoomed && !aimMode) {
      const thumbs = controls.state.usedTouch || controls.state.usedPad
      const classic = controls.scheme === 'classic'
      const hCone = w.melee ? 0.5 : classic ? (thumbs ? 0.11 : 0.07) : thumbs ? 0.07 : 0.035
      const vCone = w.melee ? 0.5 : classic ? 0.42 : hCone
      const dirYaw = Math.atan2(-dir.x, -dir.z)
      const dirPitch = Math.asin(clamp(dir.y, -1, 1))
      let bs = Infinity
      for (const v of actors.values()) {
        if (!v.alive || !enemies(a, v)) continue
        const c = { x: v.body.x, y: v.body.y + 1.15, z: v.body.z }
        const dx = c.x - eye.x
        const dy = c.y - eye.y
        const dz = c.z - eye.z
        const dd = Math.hypot(dx, dy, dz)
        if (dd > range || dd > tl + 1) continue
        const dh = Math.abs(angleDiff(dirYaw, Math.atan2(-dx, -dz)))
        const dv = Math.abs(Math.atan2(dy, Math.hypot(dx, dz)) - dirPitch)
        if (dh > hCone || dv > vCone) continue
        const score = dh + dv * 0.3
        if (score < bs && level.los(eye, c)) (bs = score), (best = v), (bt = dd), (head = false), (legs = false)
      }
    }
    const hitMine = !w.melee && rayMine(eye, dir, bt)
    if (hitMine) {
      triggerMine(hitMine.id)
      return { x: eye.x + dir.x * hitMine.t, y: eye.y + dir.y * hitMine.t, z: eye.z + dir.z * hitMine.t }
    }
    const end = { x: eye.x + dir.x * bt, y: eye.y + dir.y * bt, z: eye.z + dir.z * bt }
    if (best) {
      const fall = w.falloff && bt > w.falloff ? 0.6 : 1
      const dmg = w.dmg * (head ? HEADSHOT : legs ? 0.6 : 1) * fall * (a.bot ? opts.botDamage ?? 0.65 : 1)
      if (best.kind === 'remote') send('hit', { to: best.id, d: Math.round(dmg), w: a.wi, hs: head ? 1 : 0 })
      else damage(best, dmg, a.id, a.wi, head)
      if (a === me) {
        hud.hit(head)
        play(head ? 'head' : 'hit')
      }
      fx.puff(end)
    } else if (lh && !w.melee) {
      fx.impact(end, lh)
      if (rand() < 0.15) play('ricochet', soundAt(end))
    }
    return end
  }

  function fire(a) {
    const t = now()
    const w = WEAPONS[a.wi]
    const l = a.load
    if (!a.alive || t < a.nextFire || t < a.reloadUntil || t < a.swapUntil) return false
    if (w.throw) return throwMine(a, t)
    if (!w.melee && l.mag[a.wi] <= 0) {
      if (l.reserve[a.wi] > 0) startReload(a)
      else {
        if (a === me) play('empty')
        a.nextFire = t + 300
        setWeapon(a, bestWeapon(l))
      }
      return false
    }
    a.nextFire = t + w.rate * 1000
    if (!w.melee) l.mag[a.wi]--
    a.fireCount++
    a.kick = 1
    a.shotAt = t
    const eye = eyeOf(a)
    let spread = w.spread ?? 0
    if (w.zoom && !(a === me && zoomed)) spread = w.hipSpread
    if (a.speed > 3) spread *= 1.35
    if (!a.body.ground) spread *= 1.6
    const n = w.pellets || 1
    const muzzle = a === me ? vmMuzzleWorld() : gunWorld(a)
    for (let i = 0; i < n; i++) {
      const free = a === me && Math.abs(aimCH.x) + Math.abs(aimCH.y) > 0.002
      const ay = free ? me.aimYaw : a.yaw
      const ap = free ? me.aimPitch : a.pitch
      forward(ay + (rand() - 0.5) * 2 * spread, ap + (rand() - 0.5) * 2 * spread, tmpDir)
      const end = shoot(a, eye, tmpDir, w.melee ? w.range : 160, w)
      if (!w.melee && (a !== me || w.id !== 'hasher' || a.fireCount % 3 === 0)) fx.tracer(muzzle, end, a === me ? 0.04 : 0.07)
    }
    if (a === me) play(w.snd)
    else play(w.snd, soundAt(a.body))
    if (!w.melee && a !== me) fx.flashAt(muzzle)
    if (!w.melee && l.mag[a.wi] === 0 && l.reserve[a.wi] > 0) setTimeout(() => startReload(a), 180)
    return true
  }

  function startReload(a) {
    const w = WEAPONS[a.wi]
    const l = a.load
    if (w.melee || now() < a.reloadUntil || l.reserve[a.wi] <= 0 || l.mag[a.wi] >= w.mag) return
    a.reloadUntil = now() + w.reload * 1000
    a.reloadW = a.wi
    if (a === me) play('reload')
  }
  function finishReload(a) {
    if (!a.reloadUntil || now() < a.reloadUntil) return
    a.reloadUntil = 0
    const i = a.reloadW
    const w = WEAPONS[i]
    const l = a.load
    const take = Math.min(w.mag - l.mag[i], l.reserve[i])
    l.mag[i] += take
    l.reserve[i] -= take
    if (a === me) play('reload')
  }
  function setWeapon(a, i) {
    if (i === a.wi || !a.load.owned[i]) return
    a.wi = i
    a.reloadUntil = 0
    a.swapUntil = now() + 260
    if (a === me) {
      play('swap')
      zoomed = false
      controls.state.aim = false
    }
  }
  function cycleWeapon(a, dir) {
    for (let k = 1; k <= WEAPONS.length; k++) {
      const i = (a.wi + dir * k + WEAPONS.length * 4) % WEAPONS.length
      if (a.load.owned[i] && (i === 0 || a.load.mag[i] + a.load.reserve[i] > 0)) return setWeapon(a, i)
    }
  }

  // ---------------------------------------------------------------- dust mines
  // Thrown, they fly, stick to the first surface, arm after a second and go off
  // when an agent comes close, when shot, or when another mine goes off nearby.
  // Each player checks only their own body (and bots) against mines, and each
  // victim takes its own blast damage, just as with bullets.
  const mines = new Map()
  const flying = []
  let mineSeq = 0
  const mineGeo = mineGeometry()
  const mineMat = flatMaterial()
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffa21a, fog: true })
  const UP = new THREE.Vector3(0, 1, 0)

  function throwMine(a, t) {
    const l = a.load
    const i = MINE.slot
    if (l.mag[i] <= 0) {
      setWeapon(a, bestWeapon(l))
      return false
    }
    a.nextFire = t + WEAPONS[i].rate * 1000
    l.mag[i]--
    a.fireCount++
    a.kick = 1
    a.shotAt = t
    const free = a === me && Math.abs(aimCH.x) + Math.abs(aimCH.y) > 0.002
    forward(free ? me.aimYaw : a.yaw, free ? me.aimPitch : a.pitch, tmpDir)
    const eye = eyeOf(a)
    const mesh = new THREE.Mesh(mineGeo, mineMat)
    scene.add(mesh)
    flying.push({
      by: a.id,
      local: a === me,
      x: eye.x + tmpDir.x * 0.45,
      y: eye.y + tmpDir.y * 0.45 - 0.12,
      z: eye.z + tmpDir.z * 0.45,
      vx: tmpDir.x * MINE.speed + a.vx * 0.5,
      vy: tmpDir.y * MINE.speed + 2.4,
      vz: tmpDir.z * MINE.speed + a.vz * 0.5,
      mesh,
      spin: 0,
    })
    play('throw', a === me ? {} : soundAt(a.body))
    if (l.mag[i] === 0) setTimeout(() => a.wi === i && setWeapon(a, bestWeapon(l)), 450)
    return true
  }

  function updateFlying(dt) {
    for (let k = flying.length - 1; k >= 0; k--) {
      const f = flying[k]
      f.vy -= 16 * dt
      const dx = f.vx * dt
      const dy = f.vy * dt
      const dz = f.vz * dt
      const len = Math.hypot(dx, dy, dz) || 1e-6
      const hit = level.raycast(f.x, f.y, f.z, dx / len, dy / len, dz / len, len + 0.05)
      if (hit) {
        const p = { x: f.x + (dx / len) * Math.max(0, hit.t - 0.02), y: f.y + (dy / len) * Math.max(0, hit.t - 0.02), z: f.z + (dz / len) * Math.max(0, hit.t - 0.02) }
        scene.remove(f.mesh)
        flying.splice(k, 1)
        const id = `${myId}:${mineSeq++}`
        placeMine(id, f.by, p, { x: hit.nx, y: hit.ny, z: hit.nz }, MINE.armMs)
        if (f.local) send('mine', { i: id, x: round(p.x, 1000), y: round(p.y, 1000), z: round(p.z, 1000), nx: hit.nx, ny: hit.ny, nz: hit.nz })
        play('arm', soundAt(p))
        continue
      }
      f.x += dx
      f.y += dy
      f.z += dz
      f.spin += dt * 12
      f.mesh.position.set(f.x, f.y, f.z)
      f.mesh.rotation.set(f.spin, f.spin * 0.7, 0)
      if (f.y < level.killY) (scene.remove(f.mesh), flying.splice(k, 1))
    }
  }

  function placeMine(id, by, p, n, armMs) {
    if (mines.has(id)) return
    const mesh = new THREE.Mesh(mineGeo, mineMat)
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.05), ledMat)
    led.position.y = 0.085
    mesh.add(led)
    mesh.position.set(p.x, p.y, p.z)
    mesh.quaternion.setFromUnitVectors(UP, new THREE.Vector3(n.x, n.y, n.z).normalize())
    scene.add(mesh)
    mines.set(id, { id, by, x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, armedAt: now() + armMs, mesh, led })
    // each owner keeps a limited number down: the oldest fizzles out
    const own = [...mines.values()].filter((m) => m.by === by)
    if (own.length > MINE.perOwner) removeMine(own[0].id)
  }
  function removeMine(id) {
    const m = mines.get(id)
    if (!m) return null
    mines.delete(id)
    scene.remove(m.mesh)
    return m
  }
  function clearMines() {
    for (const id of [...mines.keys()]) removeMine(id)
    for (const f of flying) scene.remove(f.mesh)
    flying.length = 0
  }

  /** Set a mine off here and tell everyone else. */
  function triggerMine(id) {
    if (!mines.has(id)) return
    send('boom', { i: id })
    detonate(id)
  }
  function detonate(id) {
    const m = removeMine(id)
    if (!m) return
    const blast = { x: m.x + m.nx * 0.35, y: m.y + m.ny * 0.35, z: m.z + m.nz * 0.35 }
    fx.explosion(blast, m)
    play('boom', soundAt(blast))
    const d0 = dist3(blast, camPos)
    if (d0 < 14) me.jolt = Math.min(1.4, (me.jolt || 0) + (14 - d0) / 10)
    for (const v of [me, ...bots]) {
      if (!v.alive) continue
      const c = { x: v.body.x, y: v.body.y + 1, z: v.body.z }
      const d = dist3(blast, c)
      if (d > MINE.radius || !level.los(blast, c)) continue
      const k = 1 - d / MINE.radius
      // a shove away from the blast
      const h = Math.hypot(c.x - blast.x, c.z - blast.z) || 1
      v.vx += ((c.x - blast.x) / h) * 9 * k
      v.vz += ((c.z - blast.z) / h) * 9 * k
      v.body.vy = Math.max(v.body.vy, 4 * k)
      v.body.ground = false
      damage(v, MINE.dmg * k, m.by, MINE.slot, false)
    }
    // mines close by go off a moment later
    for (const o of mines.values()) if (Math.hypot(o.x - m.x, o.y - m.y, o.z - m.z) < 2.8) setTimeout(() => triggerMine(o.id), 140)
  }
  function checkMines() {
    const t = now()
    for (const m of mines.values()) {
      if (t < m.armedAt) continue
      for (const v of [me, ...bots]) {
        if (!v.alive) continue
        // your own mines (and your team's) do not go off for you; the blast still hurts
        if (v.id === m.by || (teams && v.team >= 0 && v.team === teamOf(m.by))) continue
        if (Math.hypot(v.body.x - m.x, v.body.y + 0.6 - m.y, v.body.z - m.z) < MINE.trigger) {
          triggerMine(m.id)
          break
        }
      }
    }
  }
  /** Distance along a ray to the nearest mine, for shooting them. */
  function rayMine(o, d, maxT) {
    let best = null
    for (const m of mines.values()) {
      const ox = m.x - o.x
      const oy = m.y - o.y
      const oz = m.z - o.z
      const t = ox * d.x + oy * d.y + oz * d.z
      if (t < 0 || t > maxT) continue
      const px = o.x + d.x * t - m.x
      const py = o.y + d.y * t - m.y
      const pz = o.z + d.z * t - m.z
      if (px * px + py * py + pz * pz < 0.24 * 0.24 && (!best || t < best.t)) best = { t, id: m.id }
    }
    return best
  }

  // ---------------------------------------------------------------- pickups
  function checkPickups(a) {
    for (const p of picks) {
      if (now() < p.readyAt) continue
      if (Math.hypot(a.body.x - p.x, a.body.z - p.z) > 1.1 || Math.abs(a.body.y - p.y) > 1.3) continue
      let took = false
      let label = ''
      if (p.kind in PICKUP_WEAPON) {
        const i = PICKUP_WEAPON[p.kind]
        const had = a.load.owned[i]
        took = giveWeapon(a.load, i)
        label = WEAPONS[i].name
        if (took && !had && (a === me ? !controls.state.fire : true) && i > a.wi) setWeapon(a, i)
      } else if (p.kind === 'armor') {
        if (a.armor < 100) (a.armor = 100), (took = true), (label = 'BODY ARMOUR')
      } else if (p.kind === 'ammo') {
        took = giveAmmo(a.load)
        label = 'AMMO'
      } else if (p.kind === 'mines') {
        took = giveMines(a.load)
        label = 'DUST MINES'
      }
      if (!took) continue
      p.readyAt = now() + PICKUP_RESPAWN[p.kind] * 1000
      send('pick', { i: p.i })
      if (a === me) {
        play(p.kind === 'armor' ? 'armor' : 'pickup')
        hud.message(`<div class="small">${label}</div>`, 1100)
      }
    }
  }

  // ---------------------------------------------------------------- keys
  const KS = ['home', 'carried', 'dropped']
  const packKeys = () => keys.map((K) => [KS.indexOf(K.state), K.by, round(K.x), round(K.y), round(K.z), Math.max(0, Math.round(now() - K.at))])
  function unpackKeys(ks) {
    ks.forEach(([s, by, x, y, z, ago], k) => {
      keys[k] = { state: KS[s] || 'home', by, x, y, z, at: now() - (ago || 0) }
    })
    for (const a of actors.values()) a.carrying = keys.findIndex((K) => K.state === 'carried' && K.by === a.id)
  }
  function broadcastKeys(ev) {
    const p = { ks: packKeys(), ts: [...teamScore], ev, c: ev?.by ? sc(ev.by).c : 0 }
    send('keys', p)
    applyKeys(p, true)
  }
  function applyKeys(p, local) {
    unpackKeys(p.ks)
    teamScore[0] = p.ts[0]
    teamScore[1] = p.ts[1]
    const ev = p.ev
    if (!ev) return
    if (ev.a === 'cap' && !local) sc(ev.by).c = p.c
    const who = ev.by === myId ? 'YOU' : escapeHtml(actors.get(ev.by)?.nick || 'AGENT')
    const kc = `<span style="color:${TEAMS[ev.k].css}">${TEAMS[ev.k].name} KEY</span>`
    const mineKey = ev.k === me.team
    if (ev.a === 'take') {
      play(mineKey ? 'keyLost' : 'key')
      hud.message(ev.by === myId ? `YOU HAVE THE ${kc}<div class="small">BRING IT HOME</div>` : `${who} TOOK THE ${kc}`, 2200)
    } else if (ev.a === 'ret') {
      play('pickup')
      hud.message(`${kc} RETURNED`, 1600)
    } else if (ev.a === 'auto') hud.message(`${kc} RETURNED`, 1600)
    else if (ev.a === 'drop') hud.message(`${kc} DROPPED`, 1600)
    else if (ev.a === 'cap') {
      play('capture')
      const t = 1 - ev.k
      hud.message(`<span style="color:${TEAMS[t].css}">${TEAMS[t].name} CAPTURES</span><div class="small">${who}</div>`, 2600)
    }
  }
  function dropKey(k, at) {
    const K = keys[k]
    const by = K.by
    if (at.y < level.killY + 3) Object.assign(K, homeKey(k))
    else Object.assign(K, { state: 'dropped', by: null, x: at.x, y: at.y, z: at.z, at: now() })
    broadcastKeys({ a: K.state === 'home' ? 'auto' : 'drop', k, by })
  }
  function hostKey(id, act, k) {
    const K = keys[k]
    const team = teamOf(id)
    if (team < 0 || match.phase !== 'live') return
    const carrying = keys.some((X) => X.state === 'carried' && X.by === id)
    if (act === 'take' && K.state !== 'carried' && team !== k && !carrying) Object.assign(K, { state: 'carried', by: id })
    else if (act === 'ret' && K.state === 'dropped' && team === k) Object.assign(K, homeKey(k))
    else if (act === 'cap' && K.state === 'carried' && K.by === id && team !== k && keys[team].state === 'home') {
      Object.assign(K, homeKey(k))
      teamScore[team]++
      sc(id).c++
    } else return
    broadcastKeys({ a: act, by: id, k })
  }
  function keyRequest(a, act, k) {
    if (now() - a.keyAt < 500) return
    a.keyAt = now()
    if (isHost()) hostKey(a.id, act, k)
    else send('kreq', { a: act, k })
  }
  function checkKeys(a) {
    if (mode.id !== 'ctk' || !a.alive || a.team < 0 || match.phase !== 'live') return
    keys.forEach((K, k) => {
      if (K.state === 'carried') return
      if (Math.hypot(a.body.x - K.x, a.body.z - K.z) > 1.3 || Math.abs(a.body.y - K.y) > 1.6) return
      if (k !== a.team && a.carrying < 0) keyRequest(a, 'take', k)
      else if (k === a.team && K.state === 'dropped') keyRequest(a, 'ret', k)
    })
    const base = level.bases[a.team]
    if (a.carrying >= 0 && keys[a.team].state === 'home' && base && Math.hypot(a.body.x - base.x, a.body.z - base.z) < 1.8 && Math.abs(a.body.y - base.y) < 1.6)
      keyRequest(a, 'cap', a.carrying)
  }

  // ---------------------------------------------------------------- network
  const net = { status: 'OFFLINE', offlineByChoice: false }
  const roomId = `${GAME.name}-${def.id}-${mode.id}${opts.room ? '-' + opts.room : ''}`
  const nickOf = (p) => (p?.nick || actors.get(p?.id)?.nick || 'AN AGENT').toUpperCase().slice(0, 14)

  /** Try to join the Lumamesh room. overlay: show the LINKING screen with its PLAY OFFLINE button. */
  async function tryJoin(overlay) {
    const mesh = opts.mesh === 'local' ? localMesh() : undefined
    const joining = joinRoom(roomId, { nick, secret: opts.room || undefined, hz: 20, delayMs: 100, mesh })
    try {
      if (overlay) return await opts.waitFor(joining)
      return await Promise.race([joining, new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 15000))])
    } catch (err) {
      console.warn('[net] not linked:', err?.message || err)
      if (/offline by choice/.test(err?.message)) net.offlineByChoice = true
      // a join that answers after we gave up must not linger in the room as a silent player
      joining.then((late) => late?.leave?.(), () => {})
      return null
    }
  }

  async function connect() {
    const r = await tryJoin(true)
    if (r) attach(r)
    else if (!net.offlineByChoice) retryLater()
  }

  // If the relay was slow or down, keep trying quietly; the match carries on with bots meanwhile.
  function retryLater() {
    setTimeout(async () => {
      if (room) return
      const r = await tryJoin(false)
      if (r) {
        attach(r)
        hud.note('LINKED TO LUMAMESH')
      } else retryLater()
    }, 10000)
  }

  function attach(r) {
    room = r
    const old = myId
    myId = room.id
    // you were 'me' while offline: carry your score and anything you hold over to your network id
    actors.delete(old)
    me.id = myId
    actors.set(myId, me)
    if (scores.has(old)) {
      const s = scores.get(old)
      scores.delete(old)
      s.id = myId
      scores.set(myId, s)
    }
    for (const K of keys) if (K.by === old) K.by = myId
    for (const M of mines.values()) if (M.by === old) M.by = myId
    room.on('hit', (d, from) => d?.to === myId && damage(me, Number(d.d) || 0, from, d.w, !!d.hs))
    room.on('die', (d, from) => d && onDie(from, d))
    room.on('pick', (d) => {
      const p = picks[d?.i]
      if (p) p.readyAt = now() + PICKUP_RESPAWN[p.kind] * 1000
    })
    room.on('sync', (d) => d?.to === myId && adopt(d))
    room.on('start', (d) => d && adopt({ m: d.m, ph: 'live', left: d.left, sc: [], ts: [0, 0], ks: null, pk: picks.map(() => 0) }, true))
    room.on('end', (d) => d?.m === match.m && endMatch(d.w))
    room.on('keys', (d) => d?.ks && applyKeys(d, false))
    room.on('kreq', (d, from) => d && isHost() && hostKey(from, d.a, d.k))
    room.on('mine', (d, from) => d?.i && placeMine(String(d.i), from, { x: +d.x, y: +d.y, z: +d.z }, { x: +d.nx || 0, y: +d.ny || 1, z: +d.nz || 0 }, 600))
    room.on('boom', (d) => d?.i && detonate(String(d.i)))
    room.on('leave', (p) => {
      const a = actors.get(p.id)
      hud.note(`${nickOf(p)} LEFT`)
      if (a) dropActor(a)
      if (mode.id === 'ctk' && isHost())
        keys.forEach((K, k) => {
          if (K.state === 'carried' && K.by === p.id) dropKey(k, a ? a.body : homeKey(k))
        })
      scores.delete(p.id)
    })
    room.on('join', (p) => {
      lastPeerAt = now()
      hud.note(`${nickOf(p)} JOINED`)
      play('pickup')
    })
  }

  function syncRemotes(dt) {
    if (!room) return
    for (const p of room.peers.values()) {
      const raw = latest(p)
      if (!raw) continue
      let a = actors.get(p.id)
      if (!a) {
        a = makeActor(p.id, (p.nick || 'AGENT').toUpperCase().slice(0, 14), 'remote', raw.t ?? -1, rosterIds[raw.c] || 'satoshi')
        a.lastF = raw.f || 0
        a.spawnCount = raw.sp || 0
      }
      const ch = rosterIds[raw.c] || 'satoshi'
      if ((raw.t ?? -1) !== a.team || ch !== a.char) {
        a.team = raw.t ?? -1
        a.char = ch
        retintAgent(a)
        if (scores.has(a.id)) scores.get(a.id).team = a.team
      }
      a.nick = (p.nick || a.nick).toUpperCase().slice(0, 14)
      if (raw.m === match.m && raw.m > 0) sc(a.id).nick = a.nick
      const snap = raw.sp !== a.spawnCount
      if (snap) (a.spawnCount = raw.sp), (a.snapUntil = now() + 250)
      const s = now() < (a.snapUntil || 0) ? raw : p.sample() || raw
      const ox = a.body.x
      const oz = a.body.z
      a.body.x = s.x
      a.body.y = s.y
      a.body.z = s.z
      a.yaw = s.ry
      a.pitch = s.rx
      a.wi = raw.w | 0
      a.reloading = raw.r === 1
      const alive = raw.a === 1
      if (alive && !a.alive) a.deadAt = 0
      if (!alive && a.alive) a.deadAt = now()
      a.alive = alive
      a.speed = raw.s ?? Math.hypot(a.body.x - ox, a.body.z - oz) / Math.max(dt, 1e-3)
      const newShots = Math.min(3, (raw.f | 0) - a.lastF)
      if (newShots > 0 && alive) for (let i = 0; i < newShots; i++) remoteShot(a)
      a.lastF = raw.f | 0
    }
    for (const a of [...actors.values()]) if (a.kind === 'remote' && !room.peers.has(a.id)) dropActor(a)
  }
  function remoteShot(a) {
    const w = WEAPONS[a.wi] || WEAPONS[1]
    a.kick = 1
    a.shotAt = now()
    play(w.snd, soundAt(a.body))
    if (w.throw) return
    if (w.melee) return
    const eye = eyeOf(a)
    const m = gunWorld(a)
    for (let i = 0; i < Math.min(3, w.pellets || 1); i++) {
      forward(a.yaw + (rand() - 0.5) * (w.spread || 0.01) * 2, a.pitch + (rand() - 0.5) * (w.spread || 0.01) * 2, tmpDir)
      const hit = level.raycast(eye.x, eye.y, eye.z, tmpDir.x, tmpDir.y, tmpDir.z, 160)
      const t = hit ? hit.t : 160
      const end = { x: eye.x + tmpDir.x * t, y: eye.y + tmpDir.y * t, z: eye.z + tmpDir.z * t }
      fx.tracer(m, end, 0.07)
      if (hit) fx.impact(end, hit)
    }
    fx.flashAt(m)
  }

  // ---------------------------------------------------------------- helpers
  const camPos = new THREE.Vector3()
  function soundAt(p) {
    const dx = p.x - camPos.x
    const dz = p.z - camPos.z
    const dist = Math.hypot(dx, p.y - camPos.y, dz)
    const ang = angleDiff(me.yaw, Math.atan2(-dx, -dz))
    return { dist, pan: clamp(-Math.sin(ang), -1, 1) * 0.8 }
  }
  const tmpV = new THREE.Vector3()
  function vmMuzzleWorld() {
    const w = WEAPONS[me.wi]
    tmpV.set(...WEAPON_MODELS[w.id].muzzle)
    vmMeshes[me.wi].localToWorld(tmpV)
    return { x: tmpV.x, y: tmpV.y, z: tmpV.z }
  }
  function gunWorld(a) {
    const f = forward(a.yaw, a.pitch)
    const rx = Math.cos(a.yaw) * 0.22
    const rz = -Math.sin(a.yaw) * 0.22
    return { x: a.body.x + f.x * 0.75 + rx, y: a.body.y + 1.42 + f.y * 0.75, z: a.body.z + f.z * 0.75 + rz }
  }

  const G = {
    level,
    modeId: mode.id,
    keys,
    bases: level.bases,
    picks,
    enemiesOf: (a) => [...actors.values()].filter((o) => enemies(a, o)),
    actorById: (id) => actors.get(id),
    teamOf,
    setWeapon,
  }

  // ---------------------------------------------------------------- pause gadget
  let pausedAt = 0
  const solo = () => !room || room.peers.size === 0
  const gadget = createGadget(wrap, {
    data() {
      const left = match.phase === 'live' ? Math.max(0, match.endsAt - (pausedAt || now())) : 0
      const clock = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`
      const rows = [...scores.values()].filter((r) => actors.has(r.id)).sort((a, b) => b.k - a.k).map((r) => ({ ...r, me: r.id === myId }))
      const mine = scores.get(myId)
      const goal = mode.id === 'ctk' ? `STEAL THE ${me.team >= 0 ? TEAMS[1 - me.team].name : ''} KEY · ${mode.limit} CAPTURES` : mode.id === 'tdm' ? `TEAM TO ${mode.limit} TAKEDOWNS` : `FIRST TO ${mode.limit} TAKEDOWNS`
      const status = teams ? `YOU: ${me.team >= 0 ? TEAMS[me.team].name : '—'} · ${teamScore[0]}-${teamScore[1]}` : `YOU: ${mine?.k ?? 0} TAKEDOWNS`
      const netLine = `${opts.room ? `${opts.room} · ` : ''}${room ? `${room.size} LINKED` : 'OFFLINE'}`
      return { room: opts.room, net: netLine, hp: me.hp, ar: me.armor, clock, live: !solo(), map: def.name, mode: mode.name, goal, status, rows, teams, teamScore, ctk: mode.id === 'ctk', controls: controls.scheme, sens: opts.sens ?? 1, aimAssist: !!opts.aimAssist, aimToggle: !!opts.aimToggle, invert: !!opts.invert, music: opts.music !== false }
    },
    resume() {
      controls.state.gadget = false
      if (pausedAt) {
        // the world was frozen: push every clock forward by the pause
        const d = now() - pausedAt
        pausedAt = 0
        match.endsAt += d
        if (match.nextAt) match.nextAt += d
        for (const p of picks) if (p.readyAt) p.readyAt += d
        for (const K of keys) if (K.at) K.at += d
        for (const a of actors.values()) for (const k of ['deadAt', 'protectUntil', 'nextFire', 'reloadUntil', 'swapUntil']) if (a[k]) a[k] += d
      }
      if (!touchUi) controls.lock()
    },
    invite() {
      shareInvite(opts.room, def.id, mode.id).then((note) => note && hud.message(`${note}<div class="small">ROOM ${escapeHtml(opts.room)}</div>`, 2500))
    },
    abort() {
      const q = new URLSearchParams({ map: def.id, mode: mode.id, nick, bots: opts.bots ?? 3, intro: '0' })
      if (opts.room) q.set('room', opts.room)
      location.search = q.toString()
    },
    set(k, v) {
      opts[k] = v
      if (k === 'controls') controls.scheme = v
      if (k === 'aimToggle') controls.aimToggle = v
      if (k === 'music') setMusic(v)
    },
    sound: (n) => play(n),
  })
  function openGadget() {
    if (gadget.isOpen) return
    controls.state.gadget = true
    controls.state.fire = false
    controls.state.aimHold = false
    if (solo()) pausedAt = now()
    controls.unlock()
    gadget.open()
  }

  // ---------------------------------------------------------------- loop
  let fireHeld = false
  let gadgetT = 0
  let stepT = 0
  let keyRamp = 0
  let hostT = 0
  let targetT = 0
  let bob = 0
  let lastShownBoard = false
  const tint = new THREE.Color()

  function moveLocal(a, wx, wz, dt) {
    a.prev.x = a.body.x
    a.prev.y = a.body.y
    a.prev.z = a.body.z
    const k = Math.min(1, dt * (a.body.ground ? 14 : 2.5))
    a.vx += (wx - a.vx) * k
    a.vz += (wz - a.vz) * k
    const landed = level.move(a.body, a.vx * dt, a.vz * dt, dt)
    a.speed = Math.hypot(a.body.x - a.prev.x, a.body.z - a.prev.z) / dt
    if (a.body.y < level.killY && a.alive) {
      const recent = a.lastHit && now() - a.lastHit.at < 6000 ? a.lastHit.by : null
      kill(a, recent, recent ? a.lastHit.wi : -1, false)
    }
    return landed
  }

  const system = engine.add({
    update(dt) {
      const t = now()
      controls.poll(dt)
      if (pausedAt) return // solo and the gadget is up: the world waits
      // ----- you
      if (me.alive) {
        const classic = controls.scheme === 'classic'
        const wNow = WEAPONS[me.wi]
        aimMode = classic && controls.aiming()
        zoomed = !!(wNow.zoom && (classic ? aimMode : controls.state.aim) && t > me.swapUntil)
        const m = controls.move()
        let fwd = m.y
        let side = m.x
        const arrows = controls.arrows()
        const inv = opts.invert ? -1 : 1
        const slow = zoomed ? 0.3 : 1 // through the scope, keys and sticks turn gently
        // keys are all-or-nothing: they start slow for small corrections and build up when held
        const keyX = clamp(controls.keyTurn() + arrows.x, -1, 1)
        keyRamp = keyX || arrows.y ? Math.min(1, keyRamp + dt * 2.2) : 0
        const kr = 0.35 + 0.65 * keyRamp
        if (classic) {
          // the stick (and W/A/S/D) walks and side-steps; turning is the mouse, the
          // right thumb, the right stick, the arrows or Q/E
          if (aimMode && !zoomed) {
            // aiming on the move: the left stick keeps walking, the right stick or
            // the arrows steer the crosshair (the right thumb and the mouse already do)
            aimCH.x += (controls.pad.rx + arrows.x * kr) * 1.5 * dt
            aimCH.y -= (controls.pad.ry + arrows.y * kr) * 1.5 * dt * inv
            me.yaw -= controls.keyTurn() * 1.2 * dt
          } else {
            me.yaw -= clamp(keyX * kr + controls.pad.rx, -1, 1) * 2.7 * dt * slow
            const ly = controls.pad.ry + arrows.y * kr
            if (ly) me.pitch = clamp(me.pitch - ly * 1.9 * dt * inv * slow, -1.45, 1.45)
          }
          controls.take('jumpQueued')
        } else {
          // modern: the arrows look too, for a laptop without a mouse
          if (arrows.x) me.yaw -= arrows.x * kr * 2.7 * dt * slow
          if (arrows.y) me.pitch = clamp(me.pitch - arrows.y * kr * 1.9 * dt * inv * slow, -1.45, 1.45)
          if (controls.take('jumpQueued') && me.body.ground) (me.body.vy = 6.6), (me.body.ground = false)
        }
        const speed = (controls.walk() ? 3 : 6.2) * (zoomed ? 0.6 : aimMode ? 0.65 : 1)
        const fx_ = -Math.sin(me.yaw)
        const fz = -Math.cos(me.yaw)
        const rx = Math.cos(me.yaw)
        const rz = -Math.sin(me.yaw)
        const landed = moveLocal(me, (fx_ * fwd + rx * side) * speed, (fz * fwd + rz * side) * speed, dt)
        if (landed) play('land')
        if (me.body.ground && me.speed > 1.5 && (stepT += dt * me.speed) > 2.6) (stepT = 0), play('step', { vol: 0.5 })
        // weapons
        const sel = controls.take('select')
        if (sel >= 0) setWeapon(me, sel)
        const sw = controls.take('swap')
        if (sw) cycleWeapon(me, Math.sign(sw))
        if (controls.take('reloadQueued')) startReload(me)
        finishReload(me)
        const w = WEAPONS[me.wi]
        const firing = controls.firing() && match.phase === 'live'
        const repeat = w.auto || controls.state.usedTouch || controls.state.usedPad
        if (firing && (repeat || !fireHeld) && fire(me)) hud.activity()
        fireHeld = controls.firing()
        checkPickups(me)
        checkKeys(me)
      } else {
        controls.take('jumpQueued')
        zoomed = false
        aimMode = false
        if (synced && t - me.deadAt > RESPAWN_MS && match.phase !== 'wait') respawn(me)
      }
      // ----- mines
      updateFlying(dt)
      if (match.phase === 'live') checkMines()
      // ----- bots
      for (const b of bots) {
        if (!b.alive) {
          if (t - b.deadAt > RESPAWN_MS) respawn(b)
          continue
        }
        think(G, b, dt)
        moveLocal(b, b.wish.x, b.wish.z, dt)
        finishReload(b)
        if (b.wantFire && match.phase === 'live') fire(b)
        checkPickups(b)
        checkKeys(b)
      }
      // ----- room membership and bots
      if (room && room.peers.size) lastPeerAt = t
      if (synced && wantBots() && !bots.length && t - lastPeerAt > 2500) {
        spawnBots()
        hadBots = true
      }
      if (!wantBots() && bots.length) {
        removeBots()
        hadBots = true
      }
      if ((hostT += dt) > 0.5) {
        hostT = 0
        if (synced && isHost()) {
          if (hadBots && room && room.peers.size) {
            hadBots = false
            hostStart(match.m + 1)
          } else hostCheck()
        }
      }
      // ----- tell the others where you are
      room?.setState({
        x: round(me.body.x),
        y: round(me.body.y),
        z: round(me.body.z),
        ry: round(me.aimYaw ?? me.yaw, 1000),
        rx: round(me.aimPitch ?? me.pitch, 1000),
        w: me.wi,
        f: me.fireCount,
        a: me.alive ? 1 : 0,
        t: me.team,
        m: synced ? match.m : 0,
        sp: me.spawnCount,
        s: round(me.speed, 10),
        r: me.reloadUntil > 0 ? 1 : 0,
        c: Math.max(0, rosterIds.indexOf(me.char)),
      })
      for (const a of actors.values()) a.carrying = keys.findIndex((K) => K.state === 'carried' && K.by === a.id)
    },

    frame(alpha, dt) {
      const t = now()
      syncRemotes(dt)
      // ----- look
      const look = controls.look()
      const sens = (opts.sens ?? 1) * 0.0022 * (zoomed ? 0.32 : 1)
      const inv = opts.invert ? -1 : 1
      if (me.alive && aimMode && !zoomed) {
        aimCH.x = clamp(aimCH.x + look.dx * sens * 1.1, -0.85, 0.85)
        aimCH.y = clamp(aimCH.y - look.dy * sens * 1.1 * inv, -0.8, 0.8)
        const ex = Math.abs(aimCH.x) - 0.6
        const ey = Math.abs(aimCH.y) - 0.55
        if (ex > 0) me.yaw -= Math.sign(aimCH.x) * ex * 7 * dt
        if (ey > 0) me.pitch = clamp(me.pitch + Math.sign(aimCH.y) * ey * 6 * dt, -1.45, 1.45)
      } else {
        if (me.alive) {
          me.yaw -= look.dx * sens
          me.pitch = clamp(me.pitch - look.dy * sens * inv, -1.45, 1.45)
        }
        const k = Math.max(0, 1 - dt * 12)
        aimCH.x *= k
        aimCH.y *= k
      }
      // ----- camera
      const b = me.body
      const px = lerp(me.prev.x, b.x, alpha)
      const py = lerp(me.prev.y, b.y, alpha)
      const pz = lerp(me.prev.z, b.z, alpha)
      if (me.alive) {
        bob += dt * me.speed * 1.9 * (me.body.ground ? 1 : 0)
        const bobY = Math.sin(bob * 2) * 0.035 * Math.min(1, me.speed / 6)
        me.jolt = Math.max(0, (me.jolt || 0) - dt * 4)
        camera.position.set(px, py + EYE + bobY, pz)
        camera.rotation.set(me.pitch + me.jolt * 0.05, me.yaw + Math.sin(t / 30) * me.jolt * 0.02, 0)
      } else {
        const k = clamp((t - me.deadAt) / 700, 0, 1)
        const e = 1 - (1 - k) ** 3
        camera.position.set(px, py + lerp(EYE, 0.35, e), pz)
        camera.rotation.set(lerp(me.pitch, -0.25, e), me.yaw, lerp(0, 0.75, e))
      }
      camPos.copy(camera.position)
      if (Math.abs(aimCH.x) + Math.abs(aimCH.y) > 0.002) {
        camera.updateMatrixWorld()
        aimV.set(aimCH.x, aimCH.y, 0.5).unproject(camera).sub(camera.position).normalize()
        me.aimYaw = Math.atan2(-aimV.x, -aimV.z)
        me.aimPitch = Math.asin(clamp(aimV.y, -1, 1))
      } else {
        me.aimYaw = me.yaw
        me.aimPitch = me.pitch
      }
      hud.crosshair(aimCH.x, aimCH.y, aimMode && !zoomed)
      const fov = zoomed ? 62 / WEAPONS[4].zoom : baseFov()
      if (camera.fov !== fov) (camera.fov = fov), camera.updateProjectionMatrix()
      hud.scope(zoomed)

      // ----- the gun in your hands
      const w = WEAPONS[me.wi]
      vmMeshes.forEach((m, i) => (m.visible = i === me.wi && me.alive && !zoomed && !gadget.isOpen))
      me.kick = Math.max(0, me.kick - dt * 9)
      const swapK = clamp((me.swapUntil - t) / 260, 0, 1)
      const relK = me.reloadUntil ? Math.sin(clamp(1 - (me.reloadUntil - t) / (w.reload * 1000 || 1), 0, 1) * Math.PI) : 0
      const sway = Math.sin(bob) * 0.012 * Math.min(1, me.speed / 6)
      vm.position.set(VM_POS.x + sway + aimCH.x * 0.06, VM_POS.y - Math.abs(Math.cos(bob)) * 0.01 - swapK * 0.25 - relK * 0.12 + aimCH.y * 0.05, VM_POS.z + me.kick * 0.05 * (w.kick || 0.5))
      vm.rotation.set(me.kick * 0.08 * (w.kick || 0.5) - relK * 0.6 + aimCH.y * 0.45, -aimCH.x * 0.6, relK * 0.3)
      if (w.melee) vm.position.z -= me.kick * 0.18
      if (me.kick > 0.7 && !w.melee && me.alive && !zoomed) {
        flash.visible = true
        flash.position.set(...WEAPON_MODELS[w.id].muzzle).applyMatrix4(vmMeshes[me.wi].matrix)
        flash.rotation.z = rand() * Math.PI
      } else flash.visible = false
      vmMat.color.copy(level.lightAt(b.x, b.y, b.z, tint)).lerp(WHITE, 0.55)

      // ----- everyone else
      for (const a of actors.values()) {
        if (!a.agent) continue
        const local = a.kind === 'bot'
        const x = local ? lerp(a.prev.x, a.body.x, alpha) : a.body.x
        const y = local ? lerp(a.prev.y, a.body.y, alpha) : a.body.y
        const z = local ? lerp(a.prev.z, a.body.z, alpha) : a.body.z
        const deadT = a.alive ? 0 : (t - (a.deadAt || t)) / 1000
        a.agent.root.visible = a.alive || deadT < 2.6
        a.agent.root.position.set(x, y, z)
        a.agent.root.rotation.y = a.yaw
        a.phase += dt * Math.min(a.speed, 7) * 2.2
        a.kick = Math.max(0, a.kick - dt * 8)
        a.agent.pose({
          speed: a.speed,
          phase: a.phase,
          pitch: a.pitch,
          weapon: WEAPONS[a.wi]?.id || 'signer',
          dead: !a.alive,
          deadT,
          key: a.carrying,
          fireKick: a.kick,
          shotAt: a.shotAt || 0,
          reloading: a.kind === 'remote' ? !!a.reloading : a.reloadUntil > 0,
          dt,
        })
        a.agent.setLight(level.lightAt(x, y, z, tint))
        if (local && a.alive && a.speed > 1.5 && Math.sin(a.phase) * Math.sin(a.phase - dt * a.speed * 2.2) < 0) play('step', { ...soundAt(a.body), vol: 0.35 })
      }

      // ----- pickups, keys, effects
      for (const p of picks) {
        const ready = t >= p.readyAt
        p.mesh.visible = ready
        if (ready) {
          p.mesh.rotation.y = t / 700 + p.i
          p.mesh.position.y = p.y + 0.55 + Math.sin(t / 400 + p.i) * 0.08
        }
      }
      if (mode.id === 'ctk')
        keys.forEach((K, k) => {
          const g = keyMeshes[k]
          g.visible = K.state !== 'carried'
          g.position.set(K.x, K.y + 0.7 + Math.sin(t / 350) * 0.08, K.z)
          g.rotation.y = t / 600
        })
      for (const m of mines.values()) m.led.visible = t < m.armedAt ? t % 200 < 100 : t % 900 < 140
      fx.update(dt, camera)

      // ----- HUD
      hud.vitals(Math.max(0, me.hp), me.armor)
      hud.ammo(w, me.load.mag[me.wi], me.load.reserve[me.wi], me.reloadUntil > 0)
      hud.top(topLine())
      hud.net(room ? `LUMAMESH · ${room.size} IN ROOM${isHost() ? ' · HOST' : ''}` : 'OFFLINE · SOLO')
      if (mode.id === 'ctk') hud.keys(keyLine())
      if ((targetT += dt) > 0.1) {
        targetT = 0
        const tgt = me.alive ? aimedAt() : null
        hud.target(tgt?.nick, tgt && teams && tgt.team >= 0 ? TEAMS[tgt.team].css : '#ff6a5a')
      }
      const showBoard = controls.state.board || match.phase === 'end'
      if (showBoard || lastShownBoard) {
        const title = match.phase === 'end' ? `MATCH OVER · NEXT IN ${Math.ceil(Math.max(0, match.nextAt - t) / 1000)}` : `${mode.name} · ${def.name}`
        const rows = [...scores.values()].filter((s) => actors.has(s.id))
        hud.board(showBoard, boardHtml(title, rows, mode, myId, teamScore))
        lastShownBoard = showBoard
      }
      hud.tick()
      if (controls.take('menuQueued') && !gadget.isOpen && match.phase !== 'wait') openGadget()
      while (controls.state.nav.length) gadget.nav(controls.state.nav.shift())
      if (gadget.isOpen && (gadgetT += dt) > 0.5) (gadgetT = 0), gadget.refresh()
    },
  })

  // browsers stop animation frames in hidden tabs; keep the rules (and host duties) ticking
  setInterval(() => {
    if (!document.hidden) return
    syncRemotes(0.1)
    system.update(0.1)
  }, 100)

  function baseFov() {
    if (camera.aspect >= 1) return 62
    // portrait: widen the vertical view so the sideways view is not a slit
    const h = 2 * Math.atan(Math.tan((66 * Math.PI) / 360) / camera.aspect)
    return Math.min(92, (h * 180) / Math.PI)
  }

  function aimedAt() {
    const eye = eyeOf(me)
    forward(me.aimYaw ?? me.yaw, me.aimPitch ?? me.pitch, tmpDir)
    const lh = level.raycast(eye.x, eye.y, eye.z, tmpDir.x, tmpDir.y, tmpDir.z, 60)
    let best = null
    let bt = lh ? lh.t : 60
    for (const v of actors.values()) {
      if (v === me || !v.alive) continue
      const h = rayActor(eye, tmpDir, v)
      if (h && h.t < bt) (bt = h.t), (best = v)
    }
    return best
  }

  function topLine() {
    const left = match.phase === 'live' ? Math.max(0, match.endsAt - now()) : 0
    const mm = Math.floor(left / 60000)
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0')
    const clock = match.phase === 'wait' ? 'LINKING…' : `${mm}:${ss}`
    const linked = `${opts.room ? ` · ROOM ${escapeHtml(opts.room)}` : ''}${room ? ` · ${room.size} LINKED` : ' · OFFLINE'}`
    if (teams) {
      const unit = mode.id === 'ctk' ? ' / ' + mode.limit : ' / ' + mode.limit
      return `<span style="color:${TEAMS[0].css}">${TEAMS[0].name} ${teamScore[0]}</span> &nbsp;${clock}&nbsp; <span style="color:${TEAMS[1].css}">${teamScore[1]} ${TEAMS[1].name}</span><div class="sub">${mode.short}${unit}${linked}${me.team >= 0 ? ` · YOU: <span style="color:${TEAMS[me.team].css}">${TEAMS[me.team].name}</span>` : ''}</div>`
    }
    const mine = scores.get(myId)?.k ?? 0
    const top = [...scores.values()].filter((s) => actors.has(s.id) && s.id !== myId).sort((a, b) => b.k - a.k)[0]
    return `YOU ${mine} &nbsp;${clock}&nbsp; ${top ? `${escapeHtml(top.nick)} ${top.k}` : '—'}<div class="sub">${mode.short} · FIRST TO ${mode.limit}${linked}</div>`
  }
  function keyLine() {
    return keys
      .map((K, k) => {
        const carrier = K.state === 'carried' ? (K.by === myId ? 'YOU' : escapeHtml(actors.get(K.by)?.nick || 'AGENT')) : ''
        const s = K.state === 'home' ? 'SAFE' : K.state === 'dropped' ? 'DROPPED' : carrier
        return `<div style="color:${TEAMS[k].css}">${TEAMS[k].name} KEY: ${s}</div>`
      })
      .join('')
  }

  // ---------------------------------------------------------------- go
  hud.show(true)
  engine.start()
  me.alive = false
  camera.position.set(0, 6, 14)
  hud.message('<div class="small">LINKING TO LUMAMESH…</div>', 60000)
  await connect()
  hud.message('', 1)
  if (!room || room.peers.size === 0) {
    // give anyone already in the room a moment to be heard before going solo
    if (room) await new Promise((r) => setTimeout(r, 1500))
  }
  if (room && room.peers.size > 0) {
    // wait to be synced by the host; if nobody has a match running, start one
    setTimeout(() => {
      if (!synced && !hostHasMatch()) {
        synced = true
        setMyTeam(teamBySeat())
        sc(myId)
        if (isHost()) hostStart(1)
        else resetMatch(1, mode.minutes * 60000)
      }
    }, 3500)
  } else {
    synced = true
    setMyTeam(teams ? 0 : -1)
    sc(myId)
    resetMatch(1, mode.minutes * 60000)
    if (opts.room) setTimeout(() => hud.message(`ROOM ${escapeHtml(opts.room)}<div class="small">${room ? 'WAITING FOR FRIENDS · BOTS FILL IN' : 'NOT LINKED YET · RETRYING'}</div>`, 5000), 2700)
  }
  function hostHasMatch() {
    for (const p of room.peers.values()) if (latest(p)?.m > 0) return true
    return false
  }

  return {
    controls,
    get room() {
      return room
    },
    get me() {
      return me
    },
    get actors() {
      return actors
    },
    get match() {
      return match
    },
    get scores() {
      return scores
    },
    debug: { level, picks, keys, teamScore, isHost, fire, setWeapon, respawn, bots, mines, flying, openGadget, get kit() { return kit } },
  }
}

// ------------------------------------------------------------------ helpers

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}

function pickupMesh(kind) {
  const mat = flatMaterial()
  const g = new THREE.Group()
  let m
  if (kind === 'armor') m = new THREE.Mesh(armorGeometry(), mat)
  else if (kind === 'ammo') m = new THREE.Mesh(ammoGeometry(), mat)
  else if (kind === 'mines') (m = new THREE.Mesh(mineGeometry(), mat)), m.scale.setScalar(1.6)
  else {
    const id = { smg: 'hasher', shotgun: 'ledger', rifle: 'nonce' }[kind]
    m = new THREE.Mesh(weaponGeometry(id, { hands: false }), mat)
    m.scale.setScalar(2.2)
  }
  g.add(m)
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.42, 16),
    new THREE.MeshBasicMaterial({ color: kind === 'armor' ? 0x6aa8ff : kind === 'ammo' ? 0x8aff7a : 0xffd06a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  glow.rotation.x = -Math.PI / 2
  glow.position.y = -0.5
  g.add(glow)
  return g
}

function basePad(b) {
  const g = new THREE.Group()
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: texture('base' + b.team), transparent: true, depthWrite: false, fog: true }),
  )
  pad.rotation.x = -Math.PI / 2
  pad.position.y = 0.03
  g.add(pad)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 6, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: TEAMS[b.team].color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
  beam.position.y = 3
  g.add(beam)
  g.position.set(b.x, b.y, b.z)
  return g
}

export function makeSky(def) {
  const g = new THREE.Group()
  const sky = new THREE.SphereGeometry(200, 16, 10)
  const top = new THREE.Color(0x02030a)
  const hor = new THREE.Color(0x1c2046)
  const pos = sky.attributes.position
  const col = []
  for (let i = 0; i < pos.count; i++) {
    const k = clamp(pos.getY(i) / 200, -1, 1)
    const c = hor.clone().lerp(top, Math.max(0, k) ** 0.6)
    col.push(c.r, c.g, c.b)
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })))
  const r = seeded('stars')
  const stars = []
  for (let i = 0; i < 380; i++) {
    const a = r() * Math.PI * 2
    const e = 0.15 + r() * 1.3
    stars.push(Math.cos(a) * Math.cos(e) * 190, Math.sin(e) * 190, Math.sin(a) * Math.cos(e) * 190)
  }
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3))
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.6, sizeAttenuation: false, fog: false })))
  const moon = new THREE.Mesh(new THREE.CircleGeometry(7, 20), new THREE.MeshBasicMaterial({ color: 0xf0ecd8, fog: false }))
  moon.position.set(-90, 80, -110)
  moon.lookAt(0, 0, 0)
  g.add(moon)
  // the city around the roofs: one merged mesh of lit-window towers
  const pos2 = []
  const uv = []
  const idx = []
  const sr = seeded('skyline:' + def.id)
  const addBox = (x0, y0, z0, x1, y1, z1) => {
    const faces = [
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], z1 - z0],
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z1 - z0],
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x1 - x0],
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], x1 - x0],
    ]
    for (const [a, b, c, d, w] of faces) {
      const s = pos2.length / 3
      pos2.push(...a, ...b, ...c, ...d)
      const u = w / 6
      const v = (y1 - y0) / 6
      uv.push(0, 0, u, 0, u, v, 0, v)
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3)
    }
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + sr() * 0.05
    const d = 36 + sr() * 60
    const x = Math.cos(a) * d * 1.2
    const z = Math.sin(a) * d
    const w = 6 + sr() * 10
    const h = -6 + sr() * 34
    addBox(x - w / 2, -60, z - w / 2, x + w / 2, h, z + w / 2)
  }
  const cg = new THREE.BufferGeometry()
  cg.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3))
  cg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  cg.setIndex(idx)
  g.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: texture('window'), fog: true, side: THREE.DoubleSide })))
  return g
}

function makeEffects(scene) {
  const tracers = []
  const sparks = []
  const holes = []
  let holeI = 0
  const lineMat = new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, fog: true })
  for (let i = 0; i < 24; i++) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3))
    const l = new THREE.Line(g, lineMat)
    l.visible = false
    l.frustumCulled = false
    scene.add(l)
    tracers.push({ l, ttl: 0 })
  }
  const sparkTex = texture('spark')
  for (let i = 0; i < 32; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sparkTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }))
    m.visible = false
    scene.add(m)
    sparks.push({ m, ttl: 0, life: 0, size: 0 })
  }
  const holeMat = new THREE.MeshBasicMaterial({ map: texture('hole'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, fog: true })
  const holeGeo = new THREE.PlaneGeometry(0.14, 0.14)
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(holeGeo, holeMat)
    m.visible = false
    scene.add(m)
    holes.push(m)
  }
  let si = 0
  let ti = 0
  const booms = []
  const fireTex = texture('flash')
  const smokeTex = texture('spark')
  const boomGeo = new THREE.PlaneGeometry(1, 1)
  const boomMesh = (fire) => {
    const m = new THREE.Mesh(
      boomGeo,
      new THREE.MeshBasicMaterial({ map: fire ? fireTex : smokeTex, color: fire ? 0xffffff : 0x2a2622, transparent: true, depthWrite: false, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true }),
    )
    m.userData.fire = fire
    m.visible = false
    scene.add(m)
    return m
  }
  const spark = (p, size, life, color) => {
    const s = sparks[si++ % sparks.length]
    s.m.position.set(p.x, p.y, p.z)
    s.m.material.color.set(color)
    s.ttl = s.life = life
    s.size = size
    s.m.visible = true
  }
  return {
    tracer(a, b, life) {
      const t = tracers[ti++ % tracers.length]
      const arr = t.l.geometry.attributes.position.array
      arr[0] = a.x
      arr[1] = a.y
      arr[2] = a.z
      arr[3] = b.x
      arr[4] = b.y
      arr[5] = b.z
      t.l.geometry.attributes.position.needsUpdate = true
      t.l.visible = true
      t.ttl = life
    },
    impact(p, n) {
      spark({ x: p.x + n.nx * 0.03, y: p.y + n.ny * 0.03, z: p.z + n.nz * 0.03 }, 0.35, 0.09, 0xffd890)
      const h = holes[holeI++ % holes.length]
      h.scale.setScalar(1)
      h.position.set(p.x + n.nx * 0.012, p.y + n.ny * 0.012, p.z + n.nz * 0.012)
      h.lookAt(p.x + n.nx, p.y + n.ny, p.z + n.nz)
      h.rotation.z = Math.random() * 6
      h.visible = true
    },
    puff(p) {
      spark(p, 0.5, 0.15, 0xff5a40)
    },
    flashAt(p) {
      spark(p, 0.55, 0.05, 0xffe0a0)
    },
    /** A fireball, sparks, smoke and a scorch mark. */
    explosion(p, n) {
      for (let i = 0; i < 7; i++) {
        const r = 0.5 + Math.random() * 0.6
        booms.push({ m: boomMesh(true), x: p.x + (Math.random() - 0.5) * r, y: p.y + (Math.random() - 0.2) * r, z: p.z + (Math.random() - 0.5) * r, t: 0, life: 0.45 + Math.random() * 0.25, size: 1.6 + Math.random() * 1.6, rise: 0.4 })
      }
      for (let i = 0; i < 5; i++) booms.push({ m: boomMesh(false), x: p.x + (Math.random() - 0.5), y: p.y + 0.2, z: p.z + (Math.random() - 0.5), t: -0.15, life: 1.6, size: 1.4 + Math.random(), rise: 1.2 })
      for (let i = 0; i < 6; i++) spark({ x: p.x + (Math.random() - 0.5) * 1.5, y: p.y + Math.random() * 1.2, z: p.z + (Math.random() - 0.5) * 1.5 }, 0.5, 0.25, 0xffd060)
      const h = holes[holeI++ % holes.length]
      h.position.set(p.x - n.nx * 0.33, p.y - n.ny * 0.33, p.z - n.nz * 0.33)
      h.lookAt(h.position.x + n.nx, h.position.y + n.ny, h.position.z + n.nz)
      h.position.addScaledVector(new THREE.Vector3(n.nx, n.ny, n.nz), 0.015)
      h.scale.setScalar(11)
      h.visible = true
    },
    update(dt, camera) {
      for (let i = booms.length - 1; i >= 0; i--) {
        const b = booms[i]
        b.t += dt
        if (b.t >= b.life) {
          scene.remove(b.m)
          booms.splice(i, 1)
          continue
        }
        if (b.t < 0) continue
        const k = b.t / b.life
        b.m.visible = true
        b.m.position.set(b.x, b.y + b.rise * k, b.z)
        b.m.quaternion.copy(camera.quaternion)
        b.m.scale.setScalar(b.size * (0.4 + k * 0.9))
        b.m.material.opacity = (1 - k) * (b.m.userData.fire ? 1 : 0.55)
      }
      for (const t of tracers) if (t.ttl > 0 && (t.ttl -= dt) <= 0) t.l.visible = false
      for (const s of sparks) {
        if (s.ttl <= 0) continue
        s.ttl -= dt
        if (s.ttl <= 0) {
          s.m.visible = false
          continue
        }
        s.m.quaternion.copy(camera.quaternion)
        s.m.scale.setScalar(s.size * (0.6 + 0.4 * (s.ttl / s.life)))
      }
    },
  }
}
