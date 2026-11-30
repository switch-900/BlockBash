// The opening. The start screen is the hash tunnel itself, turning slowly
// under the title and PRESS START, with a glowing Bitcoin at the far end.
// Pressing start dives down the tunnel and flies straight through the coin into an open white space, where
// Satoshi stands with his pistol as the title lands. Any tap, key or button skips.

import * as THREE from 'three'
import { createEngine } from './stack/index.js'
import { loadAvatarKit, makeVrmAgent } from './game/avatar.js'
import { makeCharacter } from './game/characters.js'
import { initAudio, play } from './game/audio.js'
import { seeded } from './game/util.js'
import { GAME } from './config.js'

const DIVE_S = 4.2 // down the tunnel and into the light
const TITLE_AT = 1.3 // seconds after arriving in the white
const HOLD_S = 4.6 // how long the white scene plays
const WHITE = 0xf3eee3

export function runIntro({ avatars = true, height = () => null } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div')
    root.id = 'intro'
    root.innerHTML = `
      <div class="i-stage"></div>
      <div class="i-flash"></div>
      <div class="i-title"><div class="i-name">${GAME.title}</div><div class="i-sub"></div></div>
      <div class="i-press"><div class="i-logo">${GAME.title}</div><div class="i-bottom"><div class="i-blink">PRESS START</div><div class="i-small">TAP · CLICK · ANY KEY · START</div></div></div>
      <div class="i-skip hidden">TAP TO SKIP</div>`
    document.getElementById('wrap').appendChild(root)
    const $ = (s) => root.querySelector(s)
    let finished = false
    let started = false
    let startedAt = 0
    let padRaf = 0

    const finish = () => {
      if (finished) return
      finished = true
      cancelAnimationFrame(padRaf)
      removeEventListener('keydown', onKey)
      root.classList.add('out')
      setTimeout(() => {
        engine.dispose()
        root.remove()
        resolve()
      }, 380)
    }
    // the first press starts it; a later one (after a short grace) skips it
    const press = () => (started ? performance.now() - startedAt > 600 && finish() : begin())
    const onKey = (e) => !e.repeat && press()
    addEventListener('keydown', onKey)
    root.addEventListener('pointerdown', press)
    let padWas = true
    const pollPad = () => {
      const gp = navigator.getGamepads?.().find((g) => g && g.connected)
      const down = !!(gp && (gp.buttons[9]?.pressed || gp.buttons[0]?.pressed))
      if (down && !padWas) press()
      padWas = down
      if (!finished) padRaf = requestAnimationFrame(pollPad)
    }
    padRaf = requestAnimationFrame(pollPad)

    // ---------------------------------------------------------------- the tunnel
    const engine = createEngine({ parent: $('.i-stage'), antialias: true, background: 0x000000, fov: 70, maxDpr: 2 })
    const { scene, camera, renderer } = engine
    scene.fog = new THREE.Fog(0x000000, 3, 34)
    const tunnel = new THREE.Group()
    scene.add(tunnel)
    const tex = hashTexture()
    const SEG = 3
    const rings = []
    for (let i = 0; i < 14; i++) {
      const t = tex.clone()
      t.needsUpdate = true
      t.offset.set(Math.random(), Math.random())
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.6, SEG, 28, 1, true),
        new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, depthWrite: false, fog: true }),
      )
      m.rotation.x = Math.PI / 2
      m.position.z = -i * SEG
      tunnel.add(m)
      rings.push(m)
    }
    // a Bitcoin waits at the end of the tunnel, with a glow around it
    const light = new THREE.Group()
    const coin = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ map: coinTexture(), transparent: true, fog: false }))
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    halo.position.z = -0.05
    light.add(halo, coin)
    tunnel.add(light)

    // ---------------------------------------------------------------- the white space
    const white = new THREE.Group()
    white.visible = false
    scene.add(white)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, fog: false }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0.005, -4)
    white.add(floor)
    white.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b4, 2.4))
    const key = new THREE.DirectionalLight(0xfff4e6, 1.6)
    key.position.set(2, 4, 5)
    white.add(key)

    // Satoshi: the low-poly stand-in at once, the inscribed VRM as soon as it is read
    let agent = makeCharacter('satoshi', -1)
    white.add(agent.root)
    const place = () => {
      agent.root.position.set(0, 0, -4)
      agent.root.rotation.y = Math.PI // face the camera
    }
    place()
    let usingVrm = false
    if (avatars)
      loadAvatarKit()
        .then((kit) => makeVrmAgent(kit, -1))
        .then((a) => {
          if (finished) return a.dispose()
          white.remove(agent.root)
          agent.dispose()
          agent = a
          usingVrm = true
          white.add(agent.root)
          place()
        })
        .catch(() => {})

    let inWhite = false
    let titled = false
    let phase = 0
    const lit = new THREE.Color(1, 1, 1)

    function begin() {
      if (started) return
      started = true
      startedAt = performance.now()
      initAudio({ music: false })
      $('.i-press').classList.add('hidden')
      $('.i-skip').classList.remove('hidden')
      play('introRise')
    }

    engine.add({
      frame(_, dt) {
        const now = performance.now()
        phase += dt * 4.4
        const turnRings = (speed) => {
          for (const r of rings) {
            if (r.position.z > camera.position.z + SEG) r.position.z -= rings.length * SEG
            r.material.map.offset.x += dt * 0.08
          }
          tunnel.rotation.z += dt * speed
          light.position.set(0, 0, camera.position.z - 30)
          light.lookAt(camera.position)
          // the coin keeps upright and rocks gently while the tunnel turns around it
          coin.rotation.z = Math.sin(now / 900) * 0.12
          halo.material.opacity = 0.6 + Math.sin(now / 400) * 0.15
        }
        if (!started) {
          // the start screen: drifting slowly down the tunnel
          camera.position.z -= dt * 1.5
          camera.position.x = Math.sin(now / 1700) * 0.2
          camera.position.y = Math.cos(now / 2100) * 0.15
          turnRings(0.18)
          return
        }
        const t = (now - startedAt) / 1000
        if (t < DIVE_S) {
          // faster and faster, the light at the end swelling until it fills the screen
          camera.position.z -= (5 + t * t * 2.8) * dt
          camera.position.x = Math.sin(t * 1.7) * 0.25
          camera.position.y = Math.cos(t * 1.3) * 0.2
          camera.rotation.set(0, 0, t * 0.35)
          turnRings(0.5)
          // the coin swells until it fills the screen and you fly through it
          const g = Math.max(0, (t - 2.2) / (DIVE_S - 2.2))
          light.scale.setScalar(0.5 + g * g * 12)
          return
        }
        if (!inWhite) {
          // through the light: the tunnel is gone, the world is white
          inWhite = true
          tunnel.visible = false
          white.visible = true
          scene.fog = null
          scene.background = new THREE.Color(WHITE)
          renderer.setClearColor(WHITE)
          root.classList.add('light')
          $('.i-flash').classList.add('on')
          setTimeout(() => $('.i-flash').classList.remove('on'), 80)
          play('whoosh')
        }
        const w = t - DIVE_S
        agent.pose({ speed: 0, phase, pitch: 0.05, weapon: 'signer', dt })
        agent.setLight?.(lit)
        // a slow push in toward him
        const k = Math.min(1, w / HOLD_S)
        camera.rotation.set(0, 0, 0)
        camera.position.set(Math.sin(w * 0.5) * 0.1, 1.2 - k * 0.1, 0.2 - k * 1.7)
        camera.lookAt(0, usingVrm ? 1.0 : 0.95, -4)
        if (!titled && w > TITLE_AT) {
          titled = true
          play('slam')
          const h = height()
          $('.i-sub').textContent = `${h ? `BLOCK ${h.toLocaleString('en-GB')} · ` : ''}${GAME.tagline.toUpperCase()}`
          $('.i-title').classList.add('on')
        }
        if (w > HOLD_S) finish()
      },
    })
    engine.start()
  })
}

/** Rows of block hashes in orange and white on black, wrapped around the tunnel. */
function hashTexture() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  const r = seeded('tunnel')
  const hex = '0123456789abcdef'
  g.font = 'bold 22px monospace'
  g.textBaseline = 'top'
  for (let y = 0; y < c.height; y += 26) {
    let line = ''
    const zeros = r.int(8, 19) // block hashes start with a run of zeros
    for (let i = 0; i < 64; i++) line += i < zeros ? '0' : hex[r.int(0, 15)]
    const lit = r()
    g.fillStyle = lit > 0.82 ? '#ffd9a0' : lit > 0.55 ? '#f7931a' : lit > 0.3 ? '#6b3b0c' : '#2a1606'
    g.fillText(line + ' ' + line.slice(0, 20), -r.int(0, 400), y)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** An orange Bitcoin coin: a rim, a face, and the tilted B with its two strokes. */
function coinTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  const R = 256
  g.fillStyle = '#c86f05'
  g.beginPath()
  g.arc(R, R, R - 2, 0, Math.PI * 2)
  g.fill()
  const face = g.createRadialGradient(R - 70, R - 90, 20, R, R, R - 26)
  face.addColorStop(0, '#ffb54a')
  face.addColorStop(1, '#f7931a')
  g.fillStyle = face
  g.beginPath()
  g.arc(R, R, R - 26, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = 'rgba(255,230,180,.45)'
  g.lineWidth = 6
  g.beginPath()
  g.arc(R, R, R - 40, 0, Math.PI * 2)
  g.stroke()
  g.translate(R, R)
  g.rotate(0.24)
  g.fillStyle = '#ffffff'
  g.font = '900 300px "Arial Black", Arial, Helvetica, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('B', 6, 12)
  // the two strokes through the top and bottom of the B
  for (const x of [-34, 22]) {
    g.fillRect(x, -150, 26, 52)
    g.fillRect(x, 100, 26, 52)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(128, 128, 30, 128, 128, 128)
  grad.addColorStop(0, 'rgba(255,200,120,.85)')
  grad.addColorStop(0.35, 'rgba(247,147,26,.4)')
  grad.addColorStop(1, 'rgba(247,147,26,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

/** A soft round shadow for him to stand on in the white. */
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 60)
  grad.addColorStop(0, 'rgba(60,50,40,.45)')
  grad.addColorStop(0.5, 'rgba(60,50,40,.15)')
  grad.addColorStop(1, 'rgba(60,50,40,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
