// The opening: PRESS START, a dive through a tunnel of scrolling block hashes,
// a flash, then Satoshi walks out of the light, draws, and the title slams in
// with the live block height. Any tap, key or button skips it.

import * as THREE from 'three'
import { createEngine } from './stack/index.js'
import { loadAvatarKit, makeVrmAgent } from './game/avatar.js'
import { makeAgent, lookFor } from './game/models.js'
import { initAudio, play } from './game/audio.js'
import { seeded } from './game/util.js'
import { GAME } from './config.js'

const TUNNEL_S = 4.6
const WALK_END_S = 7.3
const TITLE_S = 7.6
const END_S = 10.6

export function runIntro({ avatars = true, height = () => null } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement('div')
    root.id = 'intro'
    root.innerHTML = `
      <div class="i-stage"></div>
      <div class="i-flash"></div>
      <div class="i-title"><div class="i-name">${GAME.title}</div><div class="i-sub"></div></div>
      <div class="i-press"><div class="i-logo">${GAME.title}</div><div class="i-blink">PRESS START</div><div class="i-small">TAP · CLICK · ANY KEY · START</div></div>
      <div class="i-skip hidden">TAP TO SKIP</div>`
    document.getElementById('wrap').appendChild(root)
    const $ = (s) => root.querySelector(s)
    let engine = null
    let finished = false
    let started = false
    let padRaf = 0

    const finish = () => {
      if (finished) return
      finished = true
      cancelAnimationFrame(padRaf)
      removeEventListener('keydown', onKey)
      root.classList.add('out')
      setTimeout(() => {
        engine?.dispose()
        root.remove()
        resolve()
      }, 380)
    }
    const onKey = (e) => {
      if (e.repeat) return
      started ? finish() : begin()
    }
    addEventListener('keydown', onKey)
    root.addEventListener('pointerdown', () => (started ? finish() : begin()))
    // a gamepad's start or A button works too
    const pollPad = () => {
      const gp = navigator.getGamepads?.().find((g) => g && g.connected)
      if (gp && (gp.buttons[9]?.pressed || gp.buttons[0]?.pressed)) return started ? finish() : begin()
      padRaf = requestAnimationFrame(pollPad)
    }
    padRaf = requestAnimationFrame(pollPad)

    function begin() {
      if (started) return
      started = true
      initAudio({ music: false })
      $('.i-press').classList.add('hidden')
      $('.i-skip').classList.remove('hidden')
      cancelAnimationFrame(padRaf)
      setTimeout(() => {
        // a short grace so the start press is not also read as a skip
        padRaf = requestAnimationFrame(function wait() {
          const gp = navigator.getGamepads?.().find((g) => g && g.connected)
          if (gp && (gp.buttons[9]?.pressed || gp.buttons[0]?.pressed)) return finish()
          padRaf = requestAnimationFrame(wait)
        })
      }, 600)
      try {
        play3d()
      } catch (err) {
        console.warn('[intro]', err)
        finish()
      }
    }

    function play3d() {
      engine = createEngine({ parent: $('.i-stage'), antialias: true, background: 0x000000, fov: 70, maxDpr: 2 })
      const { scene, camera } = engine
      scene.fog = new THREE.Fog(0x000000, 3, 34)

      // ---- the tunnel of hashes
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
      const glow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color: 0xfff6e8, fog: false, transparent: true, opacity: 0 }))
      scene.add(glow)

      // ---- the stage Satoshi walks onto
      const stage = new THREE.Group()
      stage.visible = false
      scene.add(stage)
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: gridTexture(), fog: true }))
      floor.material.map.repeat.set(30, 30)
      floor.rotation.x = -Math.PI / 2
      stage.add(floor)
      const backlight = new THREE.Mesh(new THREE.PlaneGeometry(16, 10), new THREE.MeshBasicMaterial({ color: 0xfff2dc, fog: false, transparent: true }))
      backlight.position.set(0, 4, -16)
      stage.add(backlight)
      stage.add(new THREE.HemisphereLight(0xfff1dc, 0x2a2018, 2.4))
      const key = new THREE.DirectionalLight(0xffe3c0, 2.2)
      key.position.set(1.5, 3, 4)
      stage.add(key)
      const rim = new THREE.DirectionalLight(0xffffff, 2.5)
      rim.position.set(0, 3, -6)
      stage.add(rim)

      // Satoshi if the avatar is ready by the time the tunnel ends; the blocky agent otherwise
      let agent = null
      let usingVrm = false
      if (avatars)
        loadAvatarKit()
          .then((kit) => (performance.now() - t0 < TUNNEL_S * 1000 - 200 ? makeVrmAgent(kit, -1) : null))
          .then((a) => {
            if (!a || finished) return
            if (agent) stage.remove(agent.root)
            agent = a
            usingVrm = true
            stage.add(agent.root)
            place()
          })
          .catch(() => {})
      agent = makeAgent(lookFor('satoshi', -1))
      stage.add(agent.root)
      const place = () => {
        agent.root.position.set(0, 0, -9)
        agent.root.rotation.y = Math.PI
      }
      place()

      const t0 = performance.now()
      let stageOn = false
      let drew = false
      let titled = false
      let phase = 0
      play('introRise')

      engine.add({
        frame(_, dt) {
          const t = (performance.now() - t0) / 1000
          if (t < TUNNEL_S) {
            // accelerate down the tunnel, recycling rings that pass the camera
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
          if (!stageOn) {
            stageOn = true
            tunnel.visible = glow.visible = false
            stage.visible = true
            scene.fog = new THREE.Fog(0x050403, 6, 40)
            engine.renderer.setClearColor(0x050403)
            $('.i-flash').classList.add('on')
            setTimeout(() => $('.i-flash').classList.remove('on'), 60)
            play('whoosh')
          }
          // Satoshi steps out of the light toward the camera, then draws
          const k = Math.min(1, (t - TUNNEL_S) / (WALK_END_S - TUNNEL_S))
          const walking = k < 1
          agent.root.position.z = -9 + k * 5.4
          backlight.material.opacity = Math.max(0, 1 - k * 1.15)
          phase += dt * 2 * 2.2
          if (walking && Math.sin(phase) * Math.sin(phase - dt * 4.4) < 0) play('step', { vol: 0.5 })
          if (!walking && !drew) {
            drew = true
            play('swap')
          }
          agent.pose({ speed: walking ? 2 : 0, phase, pitch: drew ? 0.08 : 0, weapon: drew ? 'signer' : 'fist', dt, dead: false })
          agent.setLight?.(new THREE.Color(1, 1, 1))
          const camK = Math.min(1, (t - TUNNEL_S) / 5)
          camera.position.set(Math.sin(t * 0.4) * 0.3, 1.15 - camK * 0.25, 1.6 + camK * 0.8 - (drew ? Math.min(0.6, (t - WALK_END_S) * 0.8) : 0))
          camera.rotation.set(0, 0, 0)
          camera.lookAt(0, usingVrm ? 0.95 : 0.9, -4)
          if (t > TITLE_S && !titled) {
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
    }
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
    // block hashes start with a run of zeros
    const zeros = r.int(8, 19)
    for (let i = 0; i < 64; i++) line += i < zeros ? '0' : hex[r.int(0, 15)]
    const lit = r()
    g.fillStyle = lit > 0.82 ? '#ffd9a0' : lit > 0.55 ? '#f7931a' : lit > 0.3 ? '#6b3b0c' : '#2a1606'
    g.fillText(line + ' ' + line.slice(0, 20), -r.int(0, 400), y)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1, 1)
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
