// DOUBLE SPEND: a late-90s console-style spy shooter that lives on Bitcoin.
// Original maps, agents, weapons and music; multiplayer over Lumamesh.
//
//   ?map=foundry|vault|exchange|relay   ?mode=ffa|tdm|ctk   ?nick=alice
//   ?room=code (private room)   ?bots=0-7   ?agent=satoshi|miner|cypher|whale|runner|guard|courier|dev
//   ?go (skip the menu)   ?intro=0 (skip the opening)   ?mesh=local (test in two tabs)

import fontUrl from 'ord-url:font-press-start-2p'
import { ord } from './stack/index.js'
import { GAME, MODES, parseRoomCode } from './config.js'
import { MAPS } from './game/maps.js'
import { startGame } from './game/game.js'
import { initAudio, setMusic, play } from './game/audio.js'
import { AGENT_NAMES } from './game/util.js'
import { loadAvatarKit } from './game/avatar.js'
import { runIntro } from './intro.js'
import { createMenu } from './menu.js'
import { rosterIds } from './game/characters.js'

document.title = GAME.title
// how good the bots are, and how hard they hit
const DIFFICULTY = { easy: { skill: 0.2, damage: 0.45 }, normal: { skill: 0.4, damage: 0.65 }, hard: { skill: 0.75, damage: 1 } }
const params = new URLSearchParams(location.search)
const pick = (v, list, d) => (list.includes(v) ? v : d)
const flag = (k, d) => (params.has(k) ? params.get(k) !== '0' : d)

const settings = {
  map: pick(params.get('map'), Object.keys(MAPS), 'foundry'),
  mode: pick(params.get('mode'), Object.keys(MODES), 'ffa'),
  nick: (params.get('nick') || 'AGENT ' + AGENT_NAMES[Math.floor(Math.random() * AGENT_NAMES.length)]).toUpperCase().slice(0, 14),
  room: (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16),
  bots: Math.max(0, Math.min(7, Number(params.get('bots') ?? 3) || 0)),
  difficulty: pick(params.get('difficulty'), ['easy', 'normal', 'hard'], 'normal'),
  lowres: flag('lowres', false),
  wobble: flag('wobble', false),
  r43: flag('r43', false),
  aimAssist: flag('assist', true),
  aimToggle: flag('aimtoggle', false),
  invert: flag('invert', false),
  music: flag('music', true),
  avatars: flag('avatars', true),
  controls: params.get('controls') === 'modern' ? 'modern' : 'classic',
  character: pick(params.get('agent'), rosterIds, 'satoshi'),
  sens: Math.max(0.2, Math.min(4, Number(params.get('sens') ?? 1) || 1)),
  mesh: params.get('mesh') === 'local' ? 'local' : undefined,
}

// a friend's room code carries the map and mode
const invited = parseRoomCode(settings.room)
if (invited) Object.assign(settings, invited)

// the pixel font is inscribed on chain; fall back to monospace if it cannot load
try {
  const face = new FontFace('DS Pixel', `url(${fontUrl})`)
  face.load().then((f) => document.fonts.add(f)).catch(() => {})
} catch {}

const menu = document.getElementById('menu')
const load = document.getElementById('load')
let game = null
let height = null
const ledger = createMenu({ root: menu, settings, height: () => height, onDeploy: () => deploy() })
const renderMenu = () => ledger.show()
ord.blockheight().then((h) => ((height = h), ledger.shown && ledger.render())).catch(() => {})

/** Race a promise against a timeout and a "play offline" button. */
function waitFor(promise) {
  load.classList.remove('hidden')
  const where = settings.room ? `<div class="small">ROOM ${settings.room.replace(/[^A-Z0-9_-]/g, '')}</div>` : ''
  load.innerHTML = `<div>LINKING TO LUMAMESH…</div>${where}<button>PLAY OFFLINE</button>`
  return new Promise((resolve, reject) => {
    const done = (fn, v) => {
      clearTimeout(timer)
      load.classList.add('hidden')
      fn(v)
    }
    const timer = setTimeout(() => done(reject, new Error('timed out')), 15000)
    load.querySelector('button').onclick = () => done(reject, new Error('offline by choice'))
    promise.then((v) => done(resolve, v), (e) => done(reject, e))
  })
}

async function deploy() {
  if (game) return
  initAudio()
  setMusic(settings.music)
  if (ledger.shown) ledger.hide()
  else menu.classList.add('hidden')
  game = {}
  const d = DIFFICULTY[settings.difficulty] || DIFFICULTY.normal
  const g = await startGame({ ...settings, skill: d.skill, botDamage: d.damage, waitFor })
  game = g
  window.__ds = g
  if (!matchMedia('(pointer: coarse)').matches) g.controls.lock()
}

// start reading the avatar from chain straight away: the intro and the match both use it
if (settings.avatars) loadAvatarKit().catch(() => {})

if (params.has('go')) deploy()
else if (params.get('intro') === '0') renderMenu()
else {
  menu.classList.add('hidden')
  runIntro({ avatars: settings.avatars, height: () => height }).then(() => {
    menu.classList.remove('hidden')
    renderMenu()
    setMusic(settings.music)
  })
}
