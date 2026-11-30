// Every sound is synthesised with Web Audio: no files to inscribe.
// The music is an original minor-key loop: bass, hats and a sparse lead.

let ctx = null
let master = null
let sfx = null
let musicBus = null
let noiseBuf = null
let musicOn = true
let musicTimer = null

export function initAudio({ music = true } = {}) {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0.8
  master.connect(ctx.destination)
  sfx = ctx.createGain()
  sfx.gain.value = 0.9
  sfx.connect(master)
  musicBus = ctx.createGain()
  musicBus.gain.value = 0.16
  musicBus.connect(master)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  if (musicOn && music) startMusic()
}

const t0 = () => ctx.currentTime

function out(vol, pan) {
  const g = ctx.createGain()
  g.gain.value = vol
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    g.connect(p)
    p.connect(sfx)
  } else g.connect(sfx)
  return g
}

function noise(dest, dur, { type = 'lowpass', freq = 2000, q = 0.7, attack = 0.002, decay = dur, sweep = 0 } = {}) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t0() + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t0())
  g.gain.exponentialRampToValueAtTime(1, t0() + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t0() + decay)
  src.connect(f)
  f.connect(g)
  g.connect(dest)
  src.start(t0(), Math.random() * 0.5, dur + 0.05)
}

function tone(dest, freq, dur, { type = 'square', to = 0, vol = 1, attack = 0.003, delay = 0 } = {}) {
  const o = ctx.createOscillator()
  o.type = type
  const s = t0() + delay
  o.frequency.setValueAtTime(freq, s)
  if (to) o.frequency.exponentialRampToValueAtTime(to, s + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, s)
  g.gain.exponentialRampToValueAtTime(vol, s + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, s + dur)
  o.connect(g)
  g.connect(dest)
  o.start(s)
  o.stop(s + dur + 0.05)
}

const SOUNDS = {
  pistol(d) {
    noise(d, 0.16, { freq: 3200, sweep: 0.2, decay: 0.16 })
    tone(d, 180, 0.08, { type: 'square', to: 60, vol: 0.5 })
  },
  smg(d) {
    noise(d, 0.09, { freq: 2600, sweep: 0.3, decay: 0.09 })
    tone(d, 140, 0.05, { to: 70, vol: 0.4 })
  },
  shotgun(d) {
    noise(d, 0.38, { freq: 1600, sweep: 0.12, decay: 0.38 })
    tone(d, 90, 0.2, { type: 'sawtooth', to: 40, vol: 0.7 })
  },
  rifle(d) {
    noise(d, 0.45, { freq: 4200, sweep: 0.08, decay: 0.45 })
    tone(d, 220, 0.12, { type: 'sawtooth', to: 50, vol: 0.6 })
  },
  punch(d) {
    noise(d, 0.08, { freq: 500, decay: 0.08 })
  },
  hit(d) {
    tone(d, 1400, 0.05, { type: 'square', vol: 0.25 })
  },
  head(d) {
    tone(d, 1900, 0.06, { type: 'square', vol: 0.3 })
    tone(d, 2600, 0.06, { type: 'square', vol: 0.2, delay: 0.04 })
  },
  hurt(d) {
    noise(d, 0.15, { freq: 700, decay: 0.15 })
    tone(d, 160, 0.15, { type: 'triangle', to: 90, vol: 0.5 })
  },
  die(d) {
    tone(d, 300, 0.6, { type: 'sawtooth', to: 50, vol: 0.4 })
  },
  step(d) {
    noise(d, 0.05, { freq: 380, decay: 0.05 })
  },
  land(d) {
    noise(d, 0.1, { freq: 300, decay: 0.1 })
  },
  ricochet(d) {
    tone(d, 2400 + Math.random() * 1500, 0.12, { type: 'sine', to: 900, vol: 0.12 })
  },
  impact(d) {
    noise(d, 0.04, { type: 'bandpass', freq: 2400, q: 2, decay: 0.04 })
  },
  pickup(d) {
    tone(d, 660, 0.08, { vol: 0.25 })
    tone(d, 990, 0.12, { vol: 0.25, delay: 0.07 })
  },
  armor(d) {
    tone(d, 330, 0.1, { type: 'triangle', vol: 0.4 })
    tone(d, 495, 0.18, { type: 'triangle', vol: 0.4, delay: 0.08 })
  },
  empty(d) {
    tone(d, 900, 0.03, { vol: 0.2 })
  },
  reload(d) {
    noise(d, 0.05, { type: 'bandpass', freq: 1800, q: 3, decay: 0.05 })
    noise(d, 0.05, { type: 'bandpass', freq: 1200, q: 3, decay: 0.05 })
  },
  swap(d) {
    noise(d, 0.04, { type: 'bandpass', freq: 2200, q: 3, decay: 0.04 })
  },
  key(d) {
    for (const [f, dl] of [[523, 0], [659, 0.08], [784, 0.16]]) tone(d, f, 0.16, { vol: 0.3, delay: dl })
  },
  keyLost(d) {
    for (const [f, dl] of [[784, 0], [622, 0.1], [523, 0.2]]) tone(d, f, 0.18, { vol: 0.3, delay: dl })
  },
  capture(d) {
    for (const [f, dl] of [[523, 0], [659, 0.1], [784, 0.2], [1046, 0.3]]) tone(d, f, 0.3, { type: 'triangle', vol: 0.45, delay: dl })
  },
  click(d) {
    tone(d, 1200, 0.03, { vol: 0.2 })
  },
  throw(d) {
    noise(d, 0.18, { type: 'bandpass', freq: 1400, q: 1.2, attack: 0.03, decay: 0.18, sweep: 2 })
  },
  arm(d) {
    tone(d, 1760, 0.05, { type: 'square', vol: 0.18 })
    tone(d, 2350, 0.05, { type: 'square', vol: 0.18, delay: 0.09 })
  },
  boom(d) {
    tone(d, 90, 0.9, { type: 'sine', to: 30, vol: 1 })
    noise(d, 1.1, { freq: 1800, decay: 1.1, sweep: 0.08 })
    noise(d, 0.25, { type: 'highpass', freq: 3000, decay: 0.25 })
  },
  introRise(d) {
    // a long rising sweep under the tunnel dive
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(55, t0())
    o.frequency.exponentialRampToValueAtTime(440, t0() + 4.6)
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(200, t0())
    f.frequency.exponentialRampToValueAtTime(4000, t0() + 4.6)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0())
    g.gain.exponentialRampToValueAtTime(0.35, t0() + 4.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t0() + 4.8)
    o.connect(f)
    f.connect(g)
    g.connect(d)
    o.start()
    o.stop(t0() + 5)
    for (let i = 0; i < 18; i++) tone(d, 1200 + i * 40, 0.04, { type: 'square', vol: 0.05 + i * 0.006, delay: i * (0.26 - i * 0.009) })
  },
  whoosh(d) {
    noise(d, 0.9, { type: 'bandpass', freq: 3000, q: 0.8, attack: 0.02, decay: 0.9, sweep: 0.1 })
  },
  slam(d) {
    tone(d, 70, 1.2, { type: 'sine', to: 38, vol: 1 })
    noise(d, 0.5, { freq: 900, decay: 0.5, sweep: 0.2 })
    for (const [f, dl] of [[220, 0], [261.6, 0], [329.6, 0], [440, 0.18]]) tone(d, f, 1.4, { type: 'sawtooth', vol: 0.12, delay: dl })
  },
  start(d) {
    for (const [f, dl] of [[330, 0], [440, 0.12], [660, 0.24]]) tone(d, f, 0.2, { type: 'triangle', vol: 0.4, delay: dl })
  },
}

/** Play a sound. dist in metres, pan -1..1. */
export function play(name, { dist = 0, pan = 0, vol = 1 } = {}) {
  if (!ctx || !SOUNDS[name]) return
  const v = vol / (1 + dist / 7)
  if (v < 0.02) return
  SOUNDS[name](out(v, pan))
}

// ------------------------------------------------------------------ music

const NOTE = (m) => 440 * 2 ** ((m - 69) / 12)
// an original 4-bar loop in A minor; eighth notes, 0 = rest
const BASS = [45, 0, 52, 45, 48, 0, 50, 52, 45, 0, 52, 45, 55, 53, 52, 50, 41, 0, 48, 41, 45, 0, 48, 50, 43, 0, 50, 43, 47, 50, 52, 0]
const LEAD = [0, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 77, 0, 76, 0, 74, 0, 71, 0, 0, 0, 0, 0]

function startMusic() {
  if (!ctx || musicTimer) return
  const step = 60 / 128 / 2
  let next = ctx.currentTime + 0.1
  let i = 0
  musicTimer = setInterval(() => {
    while (next < ctx.currentTime + 0.25) {
      const b = BASS[i % BASS.length]
      if (b) voice(NOTE(b), next, step * 0.9, 'sawtooth', 0.55, 420)
      const l = LEAD[i % LEAD.length]
      if (l && i % 64 >= 32) voice(NOTE(l), next, step * 1.8, 'square', 0.16, 1800)
      if (i % 2 === 1) hat(next)
      if (i % 8 === 4) snare(next)
      if (i % 8 === 0) kick(next)
      next += step
      i++
    }
  }, 60)
}

function voice(freq, at, dur, type, vol, cutoff) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = freq
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = cutoff
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(f)
  f.connect(g)
  g.connect(musicBus)
  o.start(at)
  o.stop(at + dur + 0.02)
}
function hat(at) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 7000
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.25, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04)
  src.connect(f)
  f.connect(g)
  g.connect(musicBus)
  src.start(at, Math.random() * 0.5, 0.06)
}
function snare(at) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = 1800
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.4, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.12)
  src.connect(f)
  f.connect(g)
  g.connect(musicBus)
  src.start(at, Math.random() * 0.5, 0.14)
}
function kick(at) {
  const o = ctx.createOscillator()
  o.frequency.setValueAtTime(120, at)
  o.frequency.exponentialRampToValueAtTime(40, at + 0.12)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.9, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
  o.connect(g)
  g.connect(musicBus)
  o.start(at)
  o.stop(at + 0.2)
}

export function setMusic(on) {
  musicOn = on
  if (!ctx) return
  if (on) startMusic()
  else if (musicTimer) clearInterval(musicTimer), (musicTimer = null)
}
export const musicEnabled = () => musicOn
