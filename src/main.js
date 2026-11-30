// DOUBLE SPEND: a late-90s console-style spy shooter that lives on Bitcoin.
// Original maps, agents, weapons and music; multiplayer over Lumamesh.
//
//   ?map=foundry|vault|exchange|relay   ?mode=ffa|tdm|ctk   ?nick=alice
//   ?room=code (private room)   ?bots=0-7   ?go (skip the menu)   ?mesh=local (test in two tabs)

import fontUrl from 'ord-url:font-press-start-2p'
import { ord } from './stack/index.js'
import { GAME, MODES } from './config.js'
import { MAPS } from './game/maps.js'
import { startGame } from './game/game.js'
import { initAudio, setMusic, play } from './game/audio.js'
import { AGENT_NAMES } from './game/util.js'
import { loadAvatarKit } from './game/avatar.js'
import { runIntro } from './intro.js'

document.title = GAME.title
const params = new URLSearchParams(location.search)
const pick = (v, list, d) => (list.includes(v) ? v : d)
const flag = (k, d) => (params.has(k) ? params.get(k) !== '0' : d)

const settings = {
  map: pick(params.get('map'), Object.keys(MAPS), 'foundry'),
  mode: pick(params.get('mode'), Object.keys(MODES), 'ffa'),
  nick: (params.get('nick') || 'AGENT ' + AGENT_NAMES[Math.floor(Math.random() * AGENT_NAMES.length)]).toUpperCase().slice(0, 14),
  room: (params.get('room') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16),
  bots: Math.max(0, Math.min(7, Number(params.get('bots') ?? 3) || 0)),
  skill: Math.max(0.1, Math.min(1, Number(params.get('skill') ?? 0.55) || 0.55)),
  lowres: flag('lowres', false),
  wobble: flag('wobble', false),
  r43: flag('r43', false),
  aimAssist: flag('assist', true),
  invert: flag('invert', false),
  music: flag('music', true),
  avatars: flag('avatars', true),
  controls: params.get('controls') === 'modern' ? 'modern' : 'classic',
  sens: Math.max(0.2, Math.min(4, Number(params.get('sens') ?? 1) || 1)),
  mesh: params.get('mesh') === 'local' ? 'local' : undefined,
}

// the pixel font is inscribed on chain; fall back to monospace if it cannot load
try {
  const face = new FontFace('DS Pixel', `url(${fontUrl})`)
  face.load().then((f) => document.fonts.add(f)).catch(() => {})
} catch {}

const menu = document.getElementById('menu')
const load = document.getElementById('load')
let game = null
let height = null
ord.blockheight().then((h) => ((height = h), renderMenu())).catch(() => {})

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const tog = (k, label) => `<button class="tog${settings[k] ? ' on' : ''}" data-tog="${k}">${label}</button>`

function renderMenu() {
  const m = MAPS[settings.map]
  menu.innerHTML = `
    <h1>${GAME.title}</h1>
    <div class="tag">${esc(GAME.tagline.toUpperCase())}${height ? ` · BLOCK ${height.toLocaleString('en-GB')}` : ''}</div>
    <div class="sec"><div class="lbl">MISSION</div><div class="cards">${Object.values(MAPS)
      .map((x) => `<button class="card${x.id === settings.map ? ' sel' : ''}" data-map="${x.id}"><b>${x.name}</b><small>${esc(x.blurb)}</small></button>`)
      .join('')}</div></div>
    <div class="sec"><div class="brief">${esc(m.briefing)}</div></div>
    <div class="sec"><div class="lbl">MODE</div><div class="cards">${Object.values(MODES)
      .map((x) => `<button class="card${x.id === settings.mode ? ' sel' : ''}" data-mode="${x.id}"><b>${x.name}</b><small>${esc(x.blurb)}</small></button>`)
      .join('')}</div></div>
    <div class="sec"><div class="lbl">AGENT</div><div class="row">
      <input type="text" id="nick" maxlength="14" value="${esc(settings.nick)}" aria-label="Your name">
      <input type="text" id="room" maxlength="16" value="${esc(settings.room)}" placeholder="PRIVATE ROOM CODE (OPTIONAL)" aria-label="Private room code">
    </div></div>
    <div class="sec"><div class="lbl">OPTIONS</div><div class="row">
      ${tog('lowres', 'RETRO 240P')} ${tog('wobble', 'VERTEX WOBBLE')} ${tog('r43', '4:3 SCREEN')} ${tog('aimAssist', 'AUTO-AIM')} ${tog('invert', 'INVERT LOOK')} ${tog('music', 'MUSIC')} ${tog('avatars', 'SATOSHI AVATARS')}
      <button class="tog on" data-ctl>CONTROLS: ${settings.controls.toUpperCase()}</button>
      <button class="tog" data-bots>BOTS WHEN ALONE: ${settings.bots}</button>
      <button class="tog" data-sens>LOOK SPEED: ${settings.sens.toFixed(1)}</button>
    </div></div>
    <button id="go">DEPLOY</button>
    <div class="row"><button class="tog resume" id="resume">RESUME</button> <button class="tog resume" id="change">CHANGE MISSION</button></div>
    <div class="foot"><div class="rot">TIP: TURN YOUR PHONE SIDEWAYS FOR THE WIDEST VIEW</div>${
      settings.controls === 'classic'
        ? 'CLASSIC: W/S WALK · A/D TURN · Q/E STRAFE · MOUSE LOOKS · CLICK FIRES · HOLD RIGHT CLICK TO AIM · R RELOAD · X / WHEEL / 1-5 WEAPONS · TAB SCORES · ESC PAUSE<br>PHONE: LEFT STICK WALKS + TURNS · RIGHT THUMB LOOKS · HOLD AIM FOR A FREE CROSSHAIR<br>GAMEPAD: LEFT STICK WALKS + TURNS · RIGHT STICK STRAFES + LOOKS · RT FIRE · HOLD LT AIM · A WEAPON<br>'
        : 'MODERN: MOUSE + WASD · CLICK FIRE · RIGHT CLICK / E ZOOM · SPACE JUMP · R RELOAD · Q / WHEEL / 1-5 WEAPONS · TAB SCORES · ESC PAUSE<br>'
    }
    BUILT ON THE NEXUS STACK · PLAYERS MEET OVER LUMAMESH · NO SERVER</div>`
}

menu.addEventListener('click', (e) => {
  const t = e.target.closest('button')
  if (!t) return
  play('click')
  if (t.dataset.map && !game) (settings.map = t.dataset.map), renderMenu()
  else if (t.dataset.mode && !game) (settings.mode = t.dataset.mode), renderMenu()
  else if (t.dataset.tog) {
    if (game && ['lowres', 'wobble', 'r43', 'avatars'].includes(t.dataset.tog)) return
    settings[t.dataset.tog] = !settings[t.dataset.tog]
    if (t.dataset.tog === 'music') setMusic(settings.music)
    renderMenu()
    if (game) menu.classList.add('paused')
  } else if (t.hasAttribute('data-ctl')) (settings.controls = settings.controls === 'classic' ? 'modern' : 'classic'), renderMenu()
  else if (t.hasAttribute('data-bots') && !game) (settings.bots = (settings.bots + 1) % 8), renderMenu()
  else if (t.hasAttribute('data-sens')) (settings.sens = settings.sens >= 3 ? 0.4 : Math.round((settings.sens + 0.2) * 10) / 10), renderMenu()
  else if (t.id === 'go') deploy()
  else if (t.id === 'resume') resume()
  else if (t.id === 'change') {
    const q = new URLSearchParams({ map: settings.map, mode: settings.mode, nick: settings.nick, bots: settings.bots })
    if (settings.room) q.set('room', settings.room)
    location.search = q.toString()
  }
})
menu.addEventListener('input', (e) => {
  if (e.target.id === 'nick') settings.nick = e.target.value.toUpperCase().slice(0, 14)
  if (e.target.id === 'room') settings.room = e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16)
})

/** Race a promise against a timeout and a "play offline" button. */
function waitFor(promise) {
  load.classList.remove('hidden')
  load.innerHTML = `<div>LINKING TO LUMAMESH…</div><button>PLAY OFFLINE</button>`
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
  menu.classList.add('hidden')
  menu.classList.remove('paused')
  game = {}
  const g = await startGame({
    ...settings,
    waitFor,
    onMenu: () => {
      if (menu.classList.contains('hidden')) {
        menu.classList.remove('hidden')
        menu.classList.add('paused')
        renderMenu()
      }
    },
  })
  game = g
  window.__ds = g
  if (!matchMedia('(pointer: coarse)').matches) g.controls.lock()
}

function resume() {
  menu.classList.add('hidden')
  initAudio()
  game?.controls?.lock()
}

// start reading the avatar from chain straight away: the intro and the match both use it
if (settings.avatars) loadAvatarKit().catch(() => {})

if (params.has('go')) {
  renderMenu()
  deploy()
} else if (params.get('intro') === '0') renderMenu()
else {
  menu.classList.add('hidden')
  runIntro({ avatars: settings.avatars, height: () => height }).then(() => {
    menu.classList.remove('hidden')
    renderMenu()
    setMusic(settings.music)
  })
}
