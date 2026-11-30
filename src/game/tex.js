// Procedural low-res textures, painted on tiny canvases: nothing to download.
// Each is 32 px (a few 64) and drawn with nearest filtering for the chunky look.

import * as THREE from 'three'
import { seeded } from './util.js'

const cache = new Map()

function canvas(w, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

const hex = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255]

/** Add per-pixel brightness noise to what is already painted. */
function grain(g, w, h, rand, amt, streak = 0) {
  w = g.canvas.width
  h = g.canvas.height
  amt *= style.res > 1 ? 0.75 : 1
  const img = g.getImageData(0, 0, w, h)
  const d = img.data
  let row = 0
  for (let y = 0; y < h; y++) {
    if (streak) row = (rand() - 0.5) * streak
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if (d[i + 3] === 0) continue
      const v = (rand() - 0.5) * amt + row
      d[i] += v
      d[i + 1] += v
      d[i + 2] += v
    }
  }
  g.putImageData(img, 0, 0)
}

const rgb = (c, k = 1) => {
  const [r, g, b] = hex(c)
  return `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`
}

function rivets(g, pts, light = '#b9bec4', dark = '#30343a') {
  for (const [x, y] of pts) {
    g.fillStyle = dark
    g.fillRect(x, y, 2, 2)
    g.fillStyle = light
    g.fillRect(x, y, 1, 1)
  }
}

function bevel(g, w, h, light, dark, inset = 0) {
  g.fillStyle = light
  g.fillRect(inset, inset, w - inset * 2, 1)
  g.fillRect(inset, inset, 1, h - inset * 2)
  g.fillStyle = dark
  g.fillRect(inset, h - 1 - inset, w - inset * 2, 1)
  g.fillRect(w - 1 - inset, inset, 1, h - inset * 2)
}

function text(g, str, x, y, size, color, glow) {
  g.font = `bold ${size}px monospace`
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  if (glow) {
    g.fillStyle = glow
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(str, x + dx, y + dy)
  }
  g.fillStyle = color
  g.fillText(str, x, y)
}

const PAINT = {
  concrete(g, w, h, r) {
    g.fillStyle = '#5f5c57'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(0,0,0,${r.range(0.05, 0.14)})`
      g.fillRect(r.int(0, w), r.int(0, h), r.int(3, 9), r.int(2, 6))
    }
    g.fillStyle = 'rgba(0,0,0,.35)'
    g.fillRect(0, 0, w, 1)
    g.fillRect(0, 0, 1, h)
    grain(g, w, h, r, 26)
  },
  tile(g, w, h, r) {
    g.fillStyle = '#3b464b'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        g.fillStyle = rgb(0x6d8189, r.range(0.92, 1.06))
        g.fillRect(x * 16 + 1, y * 16 + 1, 15, 15)
      }
    grain(g, w, h, r, 12)
  },
  metal(g, w, h, r) {
    g.fillStyle = '#676c72'
    g.fillRect(0, 0, w, h)
    bevel(g, w, h, '#8e949b', '#3c4046')
    rivets(g, [[2, 2], [w - 4, 2], [2, h - 4], [w - 4, h - 4]])
    grain(g, w, h, r, 10, 6)
  },
  metalFloor(g, w, h, r) {
    g.fillStyle = '#585c61'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4)
      for (let x = (y / 4) % 2 ? 2 : 0; x < w; x += 4) {
        g.fillStyle = '#80868c'
        g.fillRect(x, y, 2, 1)
        g.fillStyle = '#3d4045'
        g.fillRect(x + 1, y + 1, 2, 1)
      }
    grain(g, w, h, r, 8)
  },
  grate(g, w, h) {
    g.clearRect(0, 0, w, h)
    for (let i = 0; i < w; i += 8) {
      g.fillStyle = '#3b3f45'
      g.fillRect(i, 0, 2, h)
      g.fillRect(0, i, w, 2)
      g.fillStyle = '#7a8088'
      g.fillRect(i, 0, 1, h)
      g.fillRect(0, i, w, 1)
    }
  },
  rack(g, w, h, r) {
    g.fillStyle = '#1d2125'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 8) {
      g.fillStyle = '#3a4047'
      g.fillRect(0, y, w, 1)
      for (let x = 2; x < w; x += 10) {
        g.fillStyle = '#2c3137'
        g.fillRect(x, y + 2, 6, 5)
        g.fillStyle = '#111316'
        g.fillRect(x + 1, y + 3, 4, 3)
        g.fillStyle = '#4a525a'
        g.fillRect(x + 2, y + 4, 2, 1)
      }
      g.fillStyle = r() > 0.25 ? '#45ff6a' : '#ffb020'
      g.fillRect(w - 3, y + 3, 1, 1)
      g.fillStyle = r() > 0.5 ? '#45ff6a' : '#1a4020'
      g.fillRect(w - 3, y + 5, 1, 1)
    }
    grain(g, w, h, r, 6)
  },
  crate(g, w, h, r) {
    g.fillStyle = '#7d5631'
    g.fillRect(0, 0, w, h)
    for (let y = 4; y < h; y += 6) {
      g.fillStyle = '#5a3c20'
      g.fillRect(0, y, w, 1)
    }
    g.strokeStyle = '#4a311a'
    g.lineWidth = 3
    g.strokeRect(1.5, 1.5, w - 3, h - 3)
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(3, 3)
    g.lineTo(w - 3, h - 3)
    g.stroke()
    grain(g, w, h, r, 18, 10)
  },
  hazard(g, w, h) {
    g.fillStyle = '#1b1b1b'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#d6aa1c'
    for (let i = -h; i < w; i += 8) {
      g.beginPath()
      g.moveTo(i, h)
      g.lineTo(i + 4, h)
      g.lineTo(i + 4 + h, 0)
      g.lineTo(i + h, 0)
      g.fill()
    }
  },
  ceiling(g, w, h, r) {
    g.fillStyle = '#8f8b82'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(40,36,30,.35)'
      g.fillRect(r.int(0, w), r.int(0, h), 1, 1)
    }
    g.fillStyle = '#5b5850'
    g.fillRect(0, 0, w, 1)
    g.fillRect(0, 0, 1, h)
    g.fillRect(0, 16, w, 1)
    g.fillRect(16, 0, 1, h)
    grain(g, w, h, r, 8)
  },
  wall(g, w, h, r) {
    g.fillStyle = '#6e6a60'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#4a463e'
    g.fillRect(0, h - 10, w, 10)
    g.fillStyle = '#857f72'
    g.fillRect(0, h - 11, w, 1)
    grain(g, w, h, r, 10)
  },
  wallPanel(g, w, h, r) {
    g.fillStyle = '#4f555a'
    g.fillRect(0, 0, w, h)
    bevel(g, 16, h, '#6b737a', '#2f3438')
    g.save()
    g.translate(16, 0)
    bevel(g, 16, h, '#6b737a', '#2f3438')
    g.restore()
    g.fillStyle = '#c29a24'
    g.fillRect(0, h - 3, w, 2)
    grain(g, w, h, r, 10, 4)
  },
  vault(g, w, h, r) {
    g.fillStyle = '#7f898f'
    g.fillRect(0, 0, w, h)
    grain(g, w, h, r, 8, 18)
    g.fillStyle = '#4b5257'
    g.fillRect(0, 15, w, 2)
    g.fillRect(15, 0, 2, h)
    rivets(g, [[3, 3], [27, 3], [3, 27], [27, 27], [20, 11], [10, 21]], '#c8d0d6', '#3a4045')
  },
  vaultdoor(g, w, h, r) {
    g.fillStyle = '#6f797f'
    g.fillRect(0, 0, w, h)
    grain(g, w, h, r, 8, 14)
    const c = w / 2
    for (const [rad, col] of [[30, '#4b5359'], [28, '#9aa4aa'], [22, '#59626a'], [20, '#a7b0b6'], [8, '#3f464c'], [6, '#c9a64a']]) {
      g.fillStyle = col
      g.beginPath()
      g.arc(c, c, rad, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = '#30363b'
    g.lineWidth = 3
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      g.beginPath()
      g.moveTo(c + Math.cos(a) * 8, c + Math.sin(a) * 8)
      g.lineTo(c + Math.cos(a) * 19, c + Math.sin(a) * 19)
      g.stroke()
    }
  },
  deposit(g, w, h, r) {
    g.fillStyle = '#4c4532'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 8)
      for (let x = 0; x < w; x += 8) {
        g.fillStyle = rgb(0x9c8c5c, r.range(0.85, 1.08))
        g.fillRect(x + 1, y + 1, 6, 6)
        g.fillStyle = '#2a2516'
        g.fillRect(x + 4, y + 3, 1, 2)
      }
  },
  carpet(g, w, h, r) {
    g.fillStyle = '#4e1d22'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#6b2b2e'
    for (let y = 0; y < h; y += 8)
      for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) {
        g.fillRect(x + 3, y + 1, 2, 6)
        g.fillRect(x + 1, y + 3, 6, 2)
      }
    grain(g, w, h, r, 14)
  },
  wood(g, w, h, r) {
    g.fillStyle = '#6a4427'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(30,15,5,${r.range(0, 0.25)})`
      g.fillRect(0, y, w, 1)
    }
    grain(g, w, h, r, 10, 14)
  },
  marble(g, w, h, r) {
    g.fillStyle = '#c4bfb2'
    g.fillRect(0, 0, w, h)
    for (let v = 0; v < 3; v++) {
      let x = r.int(0, w)
      g.fillStyle = 'rgba(90,86,78,.5)'
      for (let y = 0; y < h; y++) {
        x += r.int(-1, 1)
        g.fillRect((x + w) % w, y, 1, 1)
      }
    }
    g.fillStyle = 'rgba(0,0,0,.25)'
    g.fillRect(0, 0, w, 1)
    g.fillRect(0, 0, 1, h)
    grain(g, w, h, r, 8)
  },
  ticker(g, w, h, r) {
    g.fillStyle = '#060404'
    g.fillRect(0, 0, w, h)
    const words = ['BTC +2.1', 'FEE 4 SAT', 'MEMPOOL', 'BLOCK OK', 'HODL']
    text(g, r.pick(words), w / 2, h / 2 + 1, 10, '#ffa21a', '#5a2a00')
  },
  screen(g, w, h, r) {
    g.fillStyle = '#04140b'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#1f6a3c'
    for (let y = 3; y < h; y += 4) g.fillRect(2, y, w - 4, 1)
    g.fillStyle = '#5dff9a'
    let y = h / 2
    for (let x = 2; x < w - 2; x++) {
      y += r.int(-2, 2)
      y = Math.max(3, Math.min(h - 4, y))
      g.fillRect(x, y, 1, 2)
    }
  },
  gravel(g, w, h, r) {
    g.fillStyle = '#45423f'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      g.fillStyle = r() > 0.5 ? '#5b5752' : '#2f2d2a'
      g.fillRect(r.int(0, w), r.int(0, h), 1, 1)
    }
    grain(g, w, h, r, 10)
  },
  brick(g, w, h, r) {
    g.fillStyle = '#3e2a22'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4)
      for (let x = (y / 4) % 2 ? -4 : 0; x < w; x += 8) {
        g.fillStyle = rgb(0x7a3a28, r.range(0.8, 1.1))
        g.fillRect(x + 1, y + 1, 7, 3)
      }
    grain(g, w, h, r, 10)
  },
  window(g, w, h, r) {
    g.fillStyle = '#12131a'
    g.fillRect(0, 0, w, h)
    for (let y = 1; y < h; y += 4)
      for (let x = 1; x < w; x += 4) {
        const lit = r()
        g.fillStyle = lit > 0.78 ? '#ffd27a' : lit > 0.7 ? '#9fd4ff' : '#1c1e27'
        g.fillRect(x, y, 2, 2)
      }
  },
  neon(g, w, h, r, label = 'RELAY') {
    g.fillStyle = '#120818'
    g.fillRect(0, 0, w, h)
    text(g, label, w / 2, h / 2 + 1, 12, '#ffd6f4', '#ff2ab0')
    g.strokeStyle = '#ff2ab0'
    g.strokeRect(1.5, 1.5, w - 3, h - 3)
  },
  neonNode(g, w, h, r) {
    PAINT.neon(g, w, h, r, 'FULL NODE')
  },
  light(g, w, h) {
    g.fillStyle = '#fff6dc'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#d8cfb6'
    g.fillRect(0, 0, w, 1)
    g.fillRect(0, h - 1, w, 1)
  },
  glass(g, w, h) {
    g.fillStyle = 'rgba(150,210,230,.28)'
    g.fillRect(0, 0, w, h)
    g.fillStyle = 'rgba(220,245,255,.55)'
    g.fillRect(0, 0, w, 2)
    g.fillRect(4, 6, 2, 10)
    g.fillRect(8, 4, 1, 6)
  },
  pipe(g, w, h, r) {
    g.fillStyle = '#9b5b36'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#c98252'
    g.fillRect(0, 8, w, 3)
    g.fillStyle = '#5e3420'
    g.fillRect(0, 24, w, 2)
    g.fillRect(14, 0, 2, h)
    grain(g, w, h, r, 10)
  },
  fan(g, w, h) {
    g.fillStyle = '#2a2e33'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#121416'
    g.beginPath()
    g.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#5a626b'
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      g.beginPath()
      g.moveTo(w / 2, h / 2)
      g.arc(w / 2, h / 2, w / 2 - 4, a, a + 0.6)
      g.fill()
    }
    g.fillStyle = '#8a929b'
    g.fillRect(w / 2 - 2, h / 2 - 2, 4, 4)
  },
  leaf(g, w, h, r) {
    g.fillStyle = '#1f4a22'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r() > 0.5 ? '#3c7a34' : '#2a5e2a'
      g.fillRect(r.int(0, w), r.int(0, h), r.int(2, 4), r.int(1, 3))
    }
  },
  door(g, w, h, r) {
    g.fillStyle = '#5a6167'
    g.fillRect(0, 0, w, h)
    bevel(g, w, h, '#7c858c', '#30353a', 2)
    g.fillStyle = '#9fd4ff'
    g.fillRect(10, 5, 12, 6)
    g.fillStyle = '#c9a64a'
    g.fillRect(24, 18, 3, 2)
    grain(g, w, h, r, 8)
  },
  dark(g, w, h, r) {
    g.fillStyle = '#16181b'
    g.fillRect(0, 0, w, h)
    grain(g, w, h, r, 6)
  },
  base0(g, w, h) {
    basePad(g, w, h, '#f7931a')
  },
  base1(g, w, h) {
    basePad(g, w, h, '#3a8dff')
  },
  flash(g, w, h) {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grad.addColorStop(0, 'rgba(255,255,230,1)')
    grad.addColorStop(0.3, 'rgba(255,210,90,.9)')
    grad.addColorStop(1, 'rgba(255,120,0,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  },
  spark(g, w, h) {
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(1, 'rgba(255,200,80,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
  },
  hole(g, w, h) {
    g.clearRect(0, 0, w, h)
    g.fillStyle = 'rgba(0,0,0,.85)'
    g.fillRect(w / 2 - 3, h / 2 - 3, 6, 6)
    g.fillStyle = 'rgba(0,0,0,.4)'
    g.fillRect(w / 2 - 5, h / 2 - 2, 10, 4)
    g.fillRect(w / 2 - 2, h / 2 - 5, 4, 10)
  },
}

function basePad(g, w, h, col) {
  g.clearRect(0, 0, w, h)
  g.strokeStyle = col
  g.lineWidth = 3
  g.beginPath()
  g.arc(w / 2, h / 2, w / 2 - 3, 0, Math.PI * 2)
  g.stroke()
  g.lineWidth = 2
  g.beginPath()
  g.arc(w / 2, h / 2, w / 2 - 9, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = col
  g.fillRect(w / 2 - 6, h / 2 - 4, 12, 8)
  g.fillRect(w / 2 - 3, h / 2 - 7, 6, 3)
}

const SIZES = { vaultdoor: 64, ticker: [64, 16], neon: [64, 16], neonNode: [64, 16], base0: 64, base1: 64, flash: 32, spark: 16, hole: 16 }

/**
 * How textures are drawn. Smooth (the default): painted at 2x and filtered, like
 * the console's own bilinear filtering. Retro: 1x with hard pixel edges.
 */
const style = { res: 2, smooth: true, anisotropy: 4 }
export function setTextureStyle({ smooth = true, anisotropy = 4 } = {}) {
  if (smooth !== style.smooth) cache.clear() // textures painted for the other style
  style.smooth = smooth
  style.res = smooth ? 2 : 1
  style.anisotropy = anisotropy
}

/** A cached THREE texture for one of the names above. */
export function texture(name) {
  if (cache.has(name)) return cache.get(name)
  const paint = PAINT[name] || PAINT.dark
  const size = SIZES[name] || 32
  const [w, h] = Array.isArray(size) ? size : [size, size]
  const k = style.res
  const c = canvas(w * k, h * k)
  const g = c.getContext('2d', { willReadFrequently: true })
  g.scale(k, k)
  g.imageSmoothingEnabled = false
  paint(g, w, h, seeded('tex:' + name))
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = style.smooth ? THREE.LinearFilter : THREE.NearestFilter
  t.minFilter = style.smooth ? THREE.LinearMipmapLinearFilter : THREE.LinearMipmapNearestFilter
  t.anisotropy = style.smooth ? style.anisotropy : 1
  t.colorSpace = THREE.SRGBColorSpace
  cache.set(name, t)
  return t
}

/** Material settings per texture: s = metres per repeat, lit = false for glowing surfaces. */
export const SURFACES = {
  concrete: { s: 3 },
  tile: { s: 2 },
  metal: { s: 1.6 },
  metalFloor: { s: 1.5 },
  grate: { s: 1.2, cutout: true },
  rack: { s: 1.3, sv: 2.6 },
  crate: { s: 1.2, fit: true },
  hazard: { s: 1 },
  ceiling: { s: 2.4 },
  wall: { s: 2.5, sv: 2.5 },
  wallPanel: { s: 2, sv: 4.5 },
  vault: { s: 2 },
  vaultdoor: { fit: true },
  deposit: { s: 1.2 },
  carpet: { s: 2 },
  wood: { s: 1.5 },
  marble: { s: 2 },
  ticker: { s: 4, sv: 1.5, lit: false },
  screen: { fit: true, lit: false },
  gravel: { s: 2 },
  brick: { s: 1.6 },
  window: { s: 6, lit: false },
  neon: { fit: true, lit: false },
  neonNode: { fit: true, lit: false },
  light: { s: 1, lit: false },
  glass: { s: 2, glass: true },
  pipe: { s: 1 },
  fan: { fit: true },
  leaf: { s: 1 },
  door: { fit: true },
  dark: { s: 2 },
}
