// The mission ledger: an open accounting ledger on a desk. Missions and modes
// are ledger entries (the chosen one gets a highlighter stroke), a photo of the
// chosen map is taped to the facing page with its briefing, the agent stands on
// a turntable, and a red SIGN & DEPLOY stamp starts the mission.

import * as THREE from 'three'
import { createEngine } from './stack/index.js'
import { GAME, MODES, makeRoomCode, parseRoomCode, ROOM_MAPS, ROOM_MODES } from './config.js'
import { shareInvite } from './invite.js'
import { MAPS } from './game/maps.js'
import { buildLevel } from './game/level.js'
import { makeSky } from './game/game.js'
import { ROSTER, characterOf, makeCharacter } from './game/characters.js'
import { loadAvatarKit, makeVrmAgent } from './game/avatar.js'
import { play, setMusic } from './game/audio.js'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function createMenu({ root, settings, height, onDeploy }) {
  const photos = new Map()
  let preview = null
  let shown = false

  const mapIds = Object.keys(MAPS)
  const modeIds = Object.keys(MODES)
  const check = (k, label) => `<button class="lg-note" data-tog="${k}">[${settings[k] ? 'X' : '&nbsp;'}] ${label}</button>`

  let inviteNote = ''
  function roomNote() {
    if (inviteNote) return inviteNote
    if (!settings.room) return 'PUBLIC ROOM · ANYONE ON THIS MAP + MODE'
    return parseRoomCode(settings.room) ? 'CODE SETS MAP + MODE' : 'SAME CODE · SAME MAP + MODE'
  }
  // a room code ends in the map and mode letters: keep it in step with the ledger
  function syncCode() {
    if (!parseRoomCode(settings.room)) return
    const m = Object.keys(ROOM_MAPS).find((k) => ROOM_MAPS[k] === settings.map)
    const d = Object.keys(ROOM_MODES).find((k) => ROOM_MODES[k] === settings.mode)
    settings.room = settings.room.slice(0, 4) + m + d
  }

  function render() {
    const m = MAPS[settings.map]
    const ch = characterOf(settings.character)
    const h = height()
    root.innerHTML = `
      <div class="lg-desk">
        <div class="lg-book">
          <section class="lg-page lg-left">
            <header class="lg-head"><span>MISSION LEDGER</span><span class="lg-block">${h ? `BLOCK ${h.toLocaleString('en-GB')}` : 'BLOCK ———'}</span></header>
            <div class="lg-cols"><span>No.</span><span>MISSION</span><span>CONF.</span></div>
            ${mapIds
              .map(
                (id, i) =>
                  `<button class="lg-entry${id === settings.map ? ' on' : ''}" data-map="${id}"><span>M-0${i + 1}</span><span>${esc(MAPS[id].name)}</span><span>${id === settings.map ? '✓' : ''}</span></button>`,
              )
              .join('')}
            <div class="lg-cols lg-gap"><span>No.</span><span>MODE</span><span></span></div>
            ${modeIds
              .map(
                (id, i) =>
                  `<button class="lg-entry${id === settings.mode ? ' on' : ''}" data-mode="${id}"><span>R-0${i + 1}</span><span>${esc(MODES[id].name)}</span><span>${id === settings.mode ? '✓' : ''}</span></button>`,
              )
              .join('')}
            <div class="lg-mode-note">${esc(MODES[settings.mode].blurb)}</div>
            <div class="lg-cols lg-gap"><span></span><span>NOTES</span><span></span></div>
            <div class="lg-notes">
              <button class="lg-note" data-ctl>CONTROLS: ${settings.controls.toUpperCase()}</button>
              <button class="lg-note" data-bots>BOTS WHEN ALONE: ${settings.bots}</button>
              <button class="lg-note" data-diff>BOTS: ${settings.difficulty.toUpperCase()}</button>
              <button class="lg-note" data-sens>LOOK SPEED: ${settings.sens.toFixed(1)}</button>
              ${check('aimAssist', 'AUTO-AIM')} ${check('aimToggle', 'AIM TOGGLES')} ${check('invert', 'INVERT LOOK')} ${check('music', 'MUSIC')}
              ${check('avatars', 'SATOSHI VRM')} ${check('lowres', 'RETRO 240P')} ${check('wobble', 'VERTEX WOBBLE')} ${check('r43', '4:3 SCREEN')}
            </div>
          </section>
          <section class="lg-page lg-right">
            <figure class="lg-photo"><i class="tape a"></i><i class="tape b"></i>
              <div class="lg-img">${photos.has(settings.map) ? `<img alt="" src="${photos.get(settings.map)}">` : '<span>DEVELOPING…</span>'}</div>
              <figcaption>${esc(m.name)}</figcaption>
            </figure>
            <p class="lg-brief">${esc(m.briefing)}</p>
            <div class="lg-agent">
              <div class="lg-turn"></div>
              <div class="lg-agent-info">
                <div class="lg-label">AGENT</div>
                <div class="lg-pick"><button data-ch="-1" aria-label="Previous agent">◀</button><b>${esc(ch.name)}</b><button data-ch="1" aria-label="Next agent">▶</button></div>
                <div class="lg-role">${esc(ch.role)}</div>
                <label class="lg-line">CODE NAME <input id="nick" maxlength="14" value="${esc(settings.nick)}"></label>
                <label class="lg-line">PRIVATE ROOM <input id="room" maxlength="16" placeholder="OPTIONAL" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(settings.room)}"></label>
                <div class="lg-room"><button data-newcode>NEW CODE</button><button data-invite>INVITE A FRIEND</button><span class="lg-room-note">${esc(roomNote())}</span></div>
              </div>
            </div>
            <button class="lg-stamp" id="go"><span>SIGN &amp; DEPLOY</span></button>
          </section>
        </div>
        <div class="lg-foot"><div class="rot">TIP: TURN YOUR PHONE SIDEWAYS FOR THE WIDEST VIEW</div>${
          settings.controls === 'classic'
            ? 'CLASSIC: W/S WALK · A/D SIDE-STEP · MOUSE, ARROWS OR Q/E TURN · CLICK OR SPACE FIRES · HOLD RIGHT CLICK OR F TO AIM (ARROWS STEER IT) · R RELOAD · X / WHEEL / 1-6 WEAPONS · 6 DUST MINES · TAB SCORES · ESC PAUSE<br>PHONE: LEFT STICK WALKS + SIDE-STEPS · RIGHT THUMB TURNS + LOOKS · HOLD AIM FOR A FREE CROSSHAIR<br>GAMEPAD: LEFT STICK WALKS + SIDE-STEPS · RIGHT STICK TURNS + LOOKS · RT FIRE · HOLD LT AIM · A WEAPON'
            : 'MODERN: MOUSE + WASD · ARROWS LOOK · CLICK FIRE · RIGHT CLICK / E ZOOM · SPACE JUMP · R RELOAD · Q / WHEEL / 1-6 WEAPONS · TAB SCORES · ESC PAUSE'
        }<br>${esc(GAME.title)} · BUILT ON THE NEXUS STACK · PLAYERS MEET OVER LUMAMESH · NO SERVER</div>
      </div>`
    mountTurntable()
  }

  // ---------------------------------------------------------------- input
  root.addEventListener('click', (e) => {
    const t = e.target.closest('button')
    if (!t || !shown) return
    play('click')
    if (t.dataset.map) (settings.map = t.dataset.map), syncCode()
    else if (t.dataset.mode) (settings.mode = t.dataset.mode), syncCode()
    else if (t.hasAttribute('data-newcode')) {
      settings.room = makeRoomCode(settings.map, settings.mode)
      inviteNote = ''
    } else if (t.hasAttribute('data-invite')) {
      if (!parseRoomCode(settings.room) && !settings.room) settings.room = makeRoomCode(settings.map, settings.mode)
      render()
      shareInvite(settings.room, settings.map, settings.mode).then((note) => {
        inviteNote = note
        const el = root.querySelector('.lg-room-note')
        if (el) el.textContent = roomNote()
        setTimeout(() => {
          inviteNote = ''
          const el = root.querySelector('.lg-room-note')
          if (el) el.textContent = roomNote()
        }, 4000)
      })
      return
    }
    else if (t.dataset.tog) {
      settings[t.dataset.tog] = !settings[t.dataset.tog]
      if (t.dataset.tog === 'music') setMusic(settings.music)
    } else if (t.hasAttribute('data-ctl')) settings.controls = settings.controls === 'classic' ? 'modern' : 'classic'
    else if (t.hasAttribute('data-bots')) settings.bots = (settings.bots + 1) % 8
    else if (t.hasAttribute('data-diff')) settings.difficulty = { easy: 'normal', normal: 'hard', hard: 'easy' }[settings.difficulty]
    else if (t.hasAttribute('data-sens')) settings.sens = settings.sens >= 3 ? 0.4 : Math.round((settings.sens + 0.2) * 10) / 10
    else if (t.dataset.ch) {
      const i = ROSTER.findIndex((c) => c.id === settings.character)
      settings.character = ROSTER[(i + Number(t.dataset.ch) + ROSTER.length) % ROSTER.length].id
    } else if (t.id === 'go') return deploy(t)
    else return
    render()
  })
  root.addEventListener('input', (e) => {
    if (e.target.id === 'nick') settings.nick = e.target.value.toUpperCase().slice(0, 14)
    if (e.target.id === 'room') {
      settings.room = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16)
      const code = parseRoomCode(settings.room)
      if (code && (code.map !== settings.map || code.mode !== settings.mode)) {
        // a friend's code: jump the ledger to their map and mode
        settings.map = code.map
        settings.mode = code.mode
        render()
        const input = root.querySelector('#room')
        input?.focus()
        input?.setSelectionRange(input.value.length, input.value.length)
      } else {
        const el = root.querySelector('.lg-room-note')
        if (el) el.textContent = roomNote()
      }
    }
  })

  function deploy(stamp) {
    stamp.classList.add('down')
    play('slam')
    setTimeout(() => {
      hide()
      onDeploy()
    }, 520)
  }

  // ---------------------------------------------------------------- the turntable
  let turnAgent = null
  let turnFor = null
  let turnToken = 0
  function mountTurntable() {
    const host = root.querySelector('.lg-turn')
    if (!host) return
    if (!preview) {
      preview = createEngine({ parent: host, antialias: true, background: 0xd9ceb0, fov: 32, maxDpr: 2 })
      const { scene, camera } = preview
      scene.add(new THREE.HemisphereLight(0xfff6e6, 0x6b5a40, 2.2))
      const sun = new THREE.DirectionalLight(0xffffff, 1.6)
      sun.position.set(2, 3, 4)
      scene.add(sun)
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.08, 32), new THREE.MeshBasicMaterial({ color: 0x2b2520 }))
      disc.position.y = -0.04
      scene.add(disc)
      camera.position.set(0, 1.05, 4.1)
      camera.lookAt(0, 0.9, 0)
      let spin = 0
      preview.add({
        frame(_, dt) {
          spin += dt * 0.7
          if (turnAgent) {
            turnAgent.root.rotation.y = Math.PI + Math.sin(spin) * 0.9
            turnAgent.pose({ speed: 0, phase: 0, pitch: 0, weapon: 'signer', dt })
            turnAgent.setLight?.(WHITE)
          }
        },
      })
      preview.start()
    } else if (preview.renderer.domElement.parentElement !== host) {
      host.appendChild(preview.renderer.domElement)
      dispatchEvent(new Event('resize'))
    }
    if (turnFor !== settings.character) setTurnAgent(settings.character)
  }
  function setTurnAgent(id) {
    turnFor = id
    const token = ++turnToken
    const swap = (a) => {
      if (token !== turnToken || !preview) return a.dispose?.()
      if (turnAgent) (preview.scene.remove(turnAgent.root), turnAgent.dispose?.())
      turnAgent = a
      preview.scene.add(a.root)
    }
    swap(makeCharacter(id, -1))
    if (characterOf(id).vrm && settings.avatars)
      loadAvatarKit()
        .then((kit) => makeVrmAgent(kit, -1))
        .then(swap)
        .catch(() => {})
  }

  // ---------------------------------------------------------------- photos of the maps
  // Each map is built and shot once from its photo spot, then printed in grey
  // with a little grain, like a surveillance photo pasted into the ledger.
  async function developPhotos() {
    for (const id of mapIds) {
      if (photos.has(id)) continue
      await new Promise((r) => setTimeout(r, 30))
      if (!preview) return
      try {
        photos.set(id, shoot(preview.renderer, MAPS[id]))
        if (id === settings.map && shown) {
          const box = root.querySelector('.lg-img')
          if (box) box.innerHTML = `<img alt="" src="${photos.get(id)}">`
        }
      } catch (err) {
        console.warn('[menu] photo', id, err)
      }
    }
  }

  function show() {
    shown = true
    root.classList.remove('hidden')
    render()
    developPhotos()
  }
  function hide() {
    shown = false
    root.classList.add('hidden')
    if (preview) {
      preview.dispose()
      preview = null
      turnAgent = null
      turnFor = null
    }
  }
  return { show, hide, render, get shown() { return shown } }
}

const WHITE = new THREE.Color(1, 1, 1)

function shoot(renderer, def) {
  const W = 480
  const H = 320
  const level = buildLevel(def)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(def.background)
  scene.fog = new THREE.Fog(def.fog[0], def.fog[1], def.fog[2] * 1.3)
  scene.add(level.group)
  if (def.outdoor) scene.add(makeSky(def))
  const cam = new THREE.PerspectiveCamera(58, W / H, 0.05, 260)
  cam.rotation.order = 'YXZ'
  const [x, y, z, yaw, pitch] = def.photo || [0, 2, 10, 0, 0]
  cam.position.set(x, y, z)
  cam.rotation.set(pitch, yaw, 0)
  cam.updateMatrixWorld()
  const rt = new THREE.WebGLRenderTarget(W, H)
  rt.texture.colorSpace = THREE.SRGBColorSpace
  const prev = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  renderer.render(scene, cam)
  const px = new Uint8Array(W * H * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px)
  renderer.setRenderTarget(prev)
  rt.dispose()
  level.group.traverse((o) => o.geometry?.dispose?.())

  // greyscale, stretched to full contrast, with grain and a soft vignette
  const lum = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) lum[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11
  const sorted = Float32Array.from(lum).sort()
  const lo = sorted[Math.floor(sorted.length * 0.02)]
  const hi = Math.max(lo + 1, sorted[Math.floor(sorted.length * 0.985)])
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  const img = g.createImageData(W, H)
  for (let yy = 0; yy < H; yy++)
    for (let xx = 0; xx < W; xx++) {
      const src = (H - 1 - yy) * W + xx // the render target is upside down
      let v = (lum[src] - lo) / (hi - lo)
      v = Math.pow(Math.min(1, Math.max(0, v)), 0.85)
      const dx = xx / W - 0.5
      const dy = yy / H - 0.5
      v *= 1 - (dx * dx + dy * dy) * 0.9
      v = v * 235 + 12 + (Math.random() - 0.5) * 22
      const o = (yy * W + xx) * 4
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.max(0, Math.min(255, v))
      img.data[o + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return c.toDataURL('image/jpeg', 0.82)
}
