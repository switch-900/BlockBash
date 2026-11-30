// The opening. The start screen shows Satoshi standing in a doorway of white
// light, pistol in hand, under PRESS START. Pressing start dives through a
// tunnel of scrolling block hashes; then he walks out of the light toward you,
// raises the pistol, and the title lands with the live block height.
// Any tap, key or button skips it.

import * as THREE from 'three'
import { createEngine } from './stack/index.js'
import { loadAvatarKit, makeVrmAgent } from './game/avatar.js'
import { makeCharacter } from './game/characters.js'
import { initAudio, play } from './game/audio.js'
import { seeded } from './game/util.js'
import { GAME } from './config.js'

const TUNNEL_S = 4.6
const WALK_S = 3.2 // walking out of the light
const RAISE_S = 0.5
const END_S = TUNNEL_S + WALK_S + RAISE_S + 2.8
const DOOR_Z = -11
const START_Z = -10.2
const STOP_Z = -5.2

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

    // ---------------------------------------------------------------- scene
    const engine = createEngine({ parent: $('.i-stage'), antialias: true, background: 0x050403, fov: 62, maxDpr: 2 })
    const { scene, camera, renderer } = engine
    renderer.setClearColor(0x050403)
    scene.fog = new THREE.Fog(0x050403, 8, 42)

    // the stage: a dark floor, a doorway of white light, Satoshi in it
    const stage = new THREE.Group()
    scene.add(stage)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshBasicMaterial({ map: gridTexture(), fog: true }))
    floor.material.map.repeat.set(40, 40)
    floor.rotation.x = -Math.PI / 2
    stage.add(floor)
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), new THREE.MeshBasicMaterial({ color: 0xfffaf0, fog: false }))
    door.position.set(0, 2.1, DOOR_Z)
    stage.add(door)
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    halo.position.set(0, 2.1, DOOR_Z + 0.05)
    stage.add(halo)
    // the light spilling across the floor from the doorway
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 12), new THREE.MeshBasicMaterial({ map: spillTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
    spill.rotation.x = -Math.PI / 2
    spill.position.set(0, 0.01, DOOR_Z + 6)
    stage.add(spill)
    stage.add(new THREE.HemisphereLight(0xfff1dc, 0x2a2018, 1.6))
    const key = new THREE.DirectionalLight(0xffe3c0, 1.8)
    key.position.set(1.5, 3, 4)
    stage.add(key)
    const rim = new THREE.DirectionalLight(0xffffff, 3.2)
    rim.position.set(0, 2.5, DOOR_Z)
    rim.target.position.set(0, 1, 0)
    stage.add(rim, rim.target)

    // Satoshi: the blocky stand-in at once, the inscribed VRM as soon as it is read
    let agent = makeCharacter('satoshi', -1)
    let usingVrm = false
    stage.add(agent.root)
    const place = () => {
      agent.root.position.set(0, 0, START_Z)
      agent.root.rotation.y = Math.PI // face the camera
    }
    place()
    if (avatars)
      loadAvatarKit()
        .then((kit) => makeVrmAgent(kit, -1))
        .then((a) => {
          if (finished) return a.dispose()
          const z = agent.root.position.z
          stage.remove(agent.root)
          agent.dispose()
          agent = a
          usingVrm = true
          stage.add(agent.root)
          place()
          agent.root.position.z = z
        })
        .catch(() => {})

    // ---- the tunnel of hashes (hidden until start)
    const tunnel = new THREE.Group()
    tunnel.visible = false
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
      tunnel.add(m)
      rings.push(m)
    }
    const glow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color: 0xfff6e8, fog: false, transparent: true, opacity: 0 }))
    tunnel.add(glow)

    let phase = 0
    let titled = false
    let raised = false
    let backOnStage = false
    const white = new THREE.Color(1, 1, 1)

    function begin() {
      if (started) return
      started = true
      startedAt = performance.now()
      initAudio({ music: false })
      $('.i-press').classList.add('hidden')
      $('.i-skip').classList.remove('hidden')
      stage.visible = false
      tunnel.visible = true
      scene.fog = new THREE.Fog(0x000000, 3, 34)
      renderer.setClearColor(0x000000)
      camera.position.set(0, 0, 0)
      camera.rotation.set(0, 0, 0)
      rings.forEach((r, i) => (r.position.z = -i * SEG))
      play('introRise')
    }

    engine.add({
      frame(_, dt) {
        const now = performance.now()
        phase += dt * 4.4
        if (!started) {
          // the start screen: a slow drift toward him standing in the light
          const t = now / 1000
          agent.pose({ speed: 0, phase, pitch: -0.15, weapon: 'signer', dt })
          agent.setLight?.(white)
          camera.position.set(Math.sin(t * 0.3) * 0.18, 1.2, -3.4 + Math.sin(t * 0.2) * 0.15)
          camera.lookAt(0, 1.55, DOOR_Z)
          halo.material.opacity = 0.75 + Math.sin(t * 2) * 0.08
          return
        }
        const t = (now - startedAt) / 1000
        if (t < TUNNEL_S) {
          const speed = 5 + t * t * 2.6
          camera.position.set(Math.sin(t * 1.7) * 0.25, Math.cos(t * 1.3) * 0.2, camera.position.z - speed * dt)
          camera.rotation.set(0, 0, t * 0.35)
          tunnel.rotation.z += dt * 0.5
          for (const r of rings) {
            if (r.position.z > camera.position.z + SEG) r.position.z -= rings.length * SEG
            r.material.map.offset.x += dt * 0.08
            r.material.opacity = Math.min(1, t * 1.2)
          }
          glow.position.set(0, 0, camera.position.z - 30)
          glow.lookAt(camera.position)
          const g = Math.max(0, (t - 2.8) / (TUNNEL_S - 2.8))
          glow.material.opacity = g
          glow.scale.setScalar(0.3 + g * g * 9)
          return
        }
        if (!backOnStage) {
          backOnStage = true
          tunnel.visible = false
          stage.visible = true
          scene.fog = new THREE.Fog(0x050403, 8, 42)
          renderer.setClearColor(0x050403)
          camera.rotation.set(0, 0, 0)
          $('.i-flash').classList.add('on')
          setTimeout(() => $('.i-flash').classList.remove('on'), 60)
          play('whoosh')
        }
        // walk out of the doorway, gun in hand, then raise it as the title lands
        const w = Math.min(1, (t - TUNNEL_S) / WALK_S)
        const walking = w < 1
        agent.root.position.z = START_Z + (STOP_Z - START_Z) * w
        if (walking && Math.sin(phase) * Math.sin(phase - dt * 4.4) < 0) play('step', { vol: 0.5 })
        if (!walking && !raised) {
          raised = true
          play('swap')
        }
        const r = raised ? Math.min(1, (t - TUNNEL_S - WALK_S) / RAISE_S) : 0
        agent.pose({ speed: walking ? 2 : 0, phase, pitch: -0.15 + r * 0.25, weapon: 'signer', dt, shotAt: 0 })
        agent.setLight?.(white)
        halo.material.opacity = 0.8
        // the camera eases in until he fills the doorway, centred in the light
        const c = Math.min(1, (t - TUNNEL_S) / (WALK_S + RAISE_S))
        const e = c * c * (3 - 2 * c)
        camera.position.set(Math.sin(t * 0.4) * 0.15, 1.3 - e * 0.25, 2.6 - e * 4.1)
        camera.lookAt(0, usingVrm ? 1.35 : 1.3, DOOR_Z)
        if (!titled && t > TUNNEL_S + WALK_S + RAISE_S * 0.6) {
          titled = true
          play('slam')
          const h = height()
          $('.i-sub').textContent = `${h ? `BLOCK ${h.toLocaleString('en-GB')} · ` : ''}${GAME.tagline.toUpperCase()}`
          $('.i-title').classList.add('on')
        }
        if (t > END_S) finish()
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

function gridTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = '#0b0907'
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#3a2208'
  g.fillRect(0, 0, 64, 2)
  g.fillRect(0, 0, 2, 64)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 10, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,248,230,.9)')
  grad.addColorStop(0.4, 'rgba(255,220,160,.35)')
  grad.addColorStop(1, 'rgba(255,180,80,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function spillTexture() {
  const c = document.createElement('canvas')
  c.width = 32
  c.height = 128
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, 0, 128)
  grad.addColorStop(0, 'rgba(255,244,220,0)')
  grad.addColorStop(0.85, 'rgba(255,244,220,.28)')
  grad.addColorStop(1, 'rgba(255,244,220,.45)')
  g.fillStyle = grad
  g.fillRect(0, 0, 32, 128)
  const side = g.createLinearGradient(0, 0, 32, 0)
  side.addColorStop(0, 'rgba(0,0,0,1)')
  side.addColorStop(0.2, 'rgba(0,0,0,0)')
  side.addColorStop(0.8, 'rgba(0,0,0,0)')
  side.addColorStop(1, 'rgba(0,0,0,1)')
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = side
  g.fillRect(0, 0, 32, 128)
  return new THREE.CanvasTexture(c)
}
