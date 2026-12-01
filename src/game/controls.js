// Shooter controls on top of the stack's createInput (keyboard move, touch
// thumb stick, touch look): mouse look under pointer lock, fire and aim
// buttons, weapon keys, on-screen touch buttons and a gamepad.

import { createInput } from '../stack/index.js'

const TOUCH_GAIN = 2.4

export function createControls(canvas, touchRoot) {
  const base = createInput(canvas)
  const state = {
    fire: false,
    aim: false,
    jumpQueued: false,
    reloadQueued: false,
    swap: 0, // +1 / -1 queued
    select: -1, // weapon slot queued
    board: false,
    menuQueued: false,
    lookX: 0,
    lookY: 0,
    touchX: 0, // finger drags (look side and the fire button), shaped in look()
    touchY: 0,
    usedTouch: false,
    usedPad: false,
    aimHold: false, // classic: held aim button (right mouse, AIM, left trigger)
    gadget: false, // the pause gadget is open: route keys and pad to it
    nav: [], // gadget navigation queued: 'prev' | 'next' | 'ok' | 'back'
  }
  let scheme = 'classic'
  let aimToggle = false // classic aim: press once to aim, again to stop (easier on a touchpad)
  let aimLatch = false
  let locked = false
  const want = { lock: true }

  const onMove = (e) => {
    if (!locked) return
    state.lookX += e.movementX
    state.lookY += e.movementY
  }
  addEventListener('mousemove', onMove)
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && !locked && want.lock) canvas.requestPointerLock?.()?.catch?.(() => {})
    if (!locked) return
    if (e.button === 0) state.fire = true
    if (e.button === 2) {
      if (scheme === 'modern') state.aim = !state.aim
      else if (aimToggle) aimLatch = !aimLatch
      else state.aimHold = true
    }
  })
  addEventListener('mouseup', (e) => {
    if (e.button === 0) state.fire = false
    if (e.button === 2) state.aimHold = false
  })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('wheel', (e) => (state.swap += e.deltaY > 0 ? 1 : -1), { passive: true })
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas
    if (!locked) {
      state.fire = state.fireKey = false
      state.menuQueued = true
    }
  })

  const onKey = (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return
    if (state.gadget) {
      const k = { ArrowLeft: 'prev', ArrowUp: 'prev', KeyA: 'prev', KeyW: 'prev', ArrowRight: 'next', ArrowDown: 'next', KeyD: 'next', KeyS: 'next', Enter: 'ok', Space: 'ok', Escape: 'back', KeyP: 'back', Backspace: 'back' }[e.code]
      if (k) (state.nav.push(k), e.preventDefault())
      return
    }
    if (e.code === 'KeyP' || (e.code === 'Escape' && !locked)) state.menuQueued = true
    // classic has no jumping: Space fires, so a laptop can play without the touchpad
    else if (e.code === 'Space') (scheme === 'classic' ? (state.fireKey = true) : (state.jumpQueued = true)), e.preventDefault()
    else if (/^Arrow/.test(e.code)) e.preventDefault()
    else if (e.code === 'KeyF' && scheme === 'classic') {
      if (aimToggle) !e.repeat && (aimLatch = !aimLatch)
      else state.aimKey = true
    }
    else if (e.code === 'KeyR') state.reloadQueued = true
    else if (e.code === 'KeyQ' && scheme === 'modern') state.swap += 1
    else if (e.code === 'KeyX' || e.code === 'KeyC') state.swap += 1
    else if (e.code === 'Tab') (state.board = true), e.preventDefault()
    else if (/^Digit[1-6]$/.test(e.code)) state.select = Number(e.code.slice(5)) - 1
    else if ((e.code === 'KeyE' && scheme === 'modern') || e.code === 'KeyF') state.aim = !state.aim
  }
  addEventListener('keydown', onKey)
  addEventListener('keyup', (e) => {
    if (e.code === 'Tab') state.board = false
    if (e.code === 'Space') state.fireKey = false
    if (e.code === 'KeyF') state.aimKey = false
  })
  addEventListener('blur', () => (state.fireKey = state.aimKey = state.aimHold = false))

  // ---------------------------------------------------------------- touch buttons
  const buttons = {}
  if (touchRoot) {
    for (const el of touchRoot.querySelectorAll('[data-b]')) {
      const b = el.dataset.b
      buttons[b] = el
      let last = null
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        el.setPointerCapture?.(e.pointerId)
        el.classList.add('on')
        state.usedTouch = true
        last = { x: e.clientX, y: e.clientY }
        if (b === 'fire') state.fire = true
        else if (b === 'jump') state.jumpQueued = true
        else if (b === 'swap') state.swap += 1
        else if (b === 'reload') state.reloadQueued = true
        else if (b === 'aim') {
          if (scheme === 'modern') state.aim = !state.aim
          else if (aimToggle) aimLatch = !aimLatch
          else state.aimHold = true
        }
        else if (b === 'board') state.board = !state.board
        else if (b === 'menu') state.menuQueued = true
      })
      // dragging off the fire button also looks around, like most phone shooters
      el.addEventListener('pointermove', (e) => {
        if (b !== 'fire' || !last) return
        state.touchX += e.clientX - last.x
        state.touchY += e.clientY - last.y
        last = { x: e.clientX, y: e.clientY }
      })
      const up = () => {
        el.classList.remove('on')
        last = null
        if (b === 'fire') state.fire = false
        if (b === 'aim') state.aimHold = false
      }
      el.addEventListener('pointerup', up)
      el.addEventListener('pointercancel', up)
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') state.usedTouch = true
  })

  // ---------------------------------------------------------------- gamepad
  const pad = { move: { x: 0, y: 0 }, rx: 0, ry: 0, aim: false, prev: [] }
  const dead = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82)
  function pollPad(dt) {
    const gp = navigator.getGamepads?.().find((g) => g && g.connected)
    pad.move.x = pad.move.y = pad.rx = pad.ry = 0
    pad.aim = false
    if (!gp) return
    const ax = gp.axes
    const btn = (i) => !!gp.buttons[i]?.pressed
    const pressed = (i) => btn(i) && !pad.prev[i]
    pad.move.x = dead(ax[0] || 0)
    pad.move.y = -dead(ax[1] || 0)
    const lx = dead(ax[2] || 0)
    const ly = dead(ax[3] || 0)
    if (lx || ly || pad.move.x || pad.move.y || gp.buttons.some((b) => b.pressed)) state.usedPad = true
    if (state.gadget) {
      if (pressed(14) || pressed(12)) state.nav.push('prev')
      if (pressed(15) || pressed(13)) state.nav.push('next')
      if (pressed(0)) state.nav.push('ok')
      if (pressed(1) || pressed(9)) state.nav.push('back')
      pad.move.x = pad.move.y = 0
      pad.prev = gp.buttons.map((b) => b.pressed)
      return
    }
    pad.rx = lx
    pad.ry = ly
    if (scheme === 'modern') {
      state.lookX += lx * 900 * dt
      state.lookY += ly * 650 * dt
    }
    if (state.usedPad) state.fire = btn(7)
    if (pressed(0)) (scheme === 'classic' ? (state.swap += 1) : (state.jumpQueued = true))
    if (pressed(2) || pressed(1)) state.reloadQueued = true
    if (pressed(3) || pressed(4) || pressed(5)) state.swap += 1
    pad.aim = scheme === 'classic' && btn(6)
    if (scheme === 'modern' && pressed(6)) state.aim = !state.aim
    if (pressed(9)) state.menuQueued = true
    state.board = state.board && !state.usedPad ? state.board : btn(8)
    pad.prev = gp.buttons.map((b) => b.pressed)
  }

  return {
    state,
    buttons,
    pad,
    get scheme() {
      return scheme
    },
    set scheme(v) {
      scheme = v === 'modern' ? 'modern' : 'classic'
      state.aim = state.aimHold = state.aimKey = state.fireKey = aimLatch = false
      buttons.jump?.classList.toggle('hidden', scheme === 'classic')
      if (buttons.aim) buttons.aim.textContent = scheme === 'classic' ? 'AIM' : 'ZOOM'
    },
    /** Classic aim mode: right mouse, F, the AIM button or the left trigger (held, or toggled). */
    aiming: () => scheme === 'classic' && (state.aimHold || state.aimKey || aimLatch || pad.aim),
    get aimToggle() {
      return aimToggle
    },
    set aimToggle(v) {
      aimToggle = !!v
      aimLatch = state.aimHold = false
    },
    /** Stop aiming (a toggled aim ends when you go down). */
    dropAim() {
      aimLatch = false
    },
    /** Fire held: mouse, Space (classic), the FIRE button or the right trigger. */
    firing: () => !!(state.fire || state.fireKey),
    /** Q / E alone, -1..1: turning while the crosshair is steered. */
    keyTurn: () => (base.pressed('KeyE') ? 1 : 0) - (base.pressed('KeyQ') ? 1 : 0),
    /** The arrow keys, -1..1 each: x right, y down. They turn and look, or steer the crosshair while aiming. */
    arrows: () => ({
      x: (base.pressed('ArrowRight') ? 1 : 0) - (base.pressed('ArrowLeft') ? 1 : 0),
      y: (base.pressed('ArrowDown') ? 1 : 0) - (base.pressed('ArrowUp') ? 1 : 0),
    }),
    /** Classic turning, -1..1 (positive turns right): Q / E, the left and right arrows, the right stick across. */
    turn() {
      const k = (base.pressed('KeyE') || base.pressed('ArrowRight') ? 1 : 0) - (base.pressed('KeyQ') || base.pressed('ArrowLeft') ? 1 : 0)
      return Math.max(-1, Math.min(1, k + pad.rx))
    },
    get locked() {
      return locked
    },
    set allowLock(v) {
      want.lock = v
    },
    lock() {
      if (!locked) canvas.requestPointerLock?.()?.catch?.(() => {})
    },
    unlock() {
      if (locked) document.exitPointerLock?.()
    },
    poll(dt) {
      pollPad(dt)
    },
    /** Movement { x, y } -1..1, y forward. */
    move() {
      // the arrows look in this game, so walking is W/A/S/D and the sticks only
      let m = base.move
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].some((k) => base.pressed(k)))
        m = { x: (base.pressed('KeyD') ? 1 : 0) - (base.pressed('KeyA') ? 1 : 0), y: (base.pressed('KeyW') ? 1 : 0) - (base.pressed('KeyS') ? 1 : 0) }
      const x = m.x + pad.move.x
      const y = m.y + pad.move.y
      const len = Math.max(1, Math.hypot(x, y))
      return { x: x / len, y: y / len }
    },
    /** Pixels of look since the last call (mouse, touch drag, fire-button drag, pad). */
    look() {
      const t = base.look()
      let tx = t.dx + state.touchX
      let ty = t.dy + state.touchY
      state.touchX = state.touchY = 0
      if (tx || ty) {
        // a finger covers far less ground than a mouse: turn harder per pixel,
        // and harder still on a quick flick, while slow drags stay precise
        const speed = Math.hypot(tx, ty)
        const gain = TOUCH_GAIN * (1 + Math.min(1.6, speed / 14))
        tx *= gain
        ty *= gain * 0.8
      }
      const out = { dx: state.lookX + tx, dy: state.lookY + ty, touch: !!(tx || ty) }
      state.lookX = state.lookY = 0
      return out
    },
    take(name) {
      const v = state[name]
      if (name === 'swap') state.swap = 0
      else if (name === 'select') state.select = -1
      else state[name] = false
      return v
    },
    walk: () => base.pressed('ShiftLeft') || base.pressed('ShiftRight'),
  }
}
