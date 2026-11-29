// Small shared helpers.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const now = () => performance.now()

/** Seeded PRNG (mulberry32) from a string or number. */
export function seeded(seed) {
  let h = 1779033703 ^ String(seed).length
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353), (h = (h << 13) | (h >>> 19))
  let a = h >>> 0
  const r = () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  r.range = (lo, hi) => lo + r() * (hi - lo)
  r.int = (lo, hi) => Math.floor(lo + r() * (hi - lo + 1))
  r.pick = (arr) => arr[Math.floor(r() * arr.length)]
  return r
}

/** Shortest signed difference between two angles. */
export const angleDiff = (a, b) => {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

/** Forward vector for a yaw/pitch pair (yaw 0 looks down -z). */
export const forward = (yaw, pitch, out = { x: 0, y: 0, z: 0 }) => {
  const c = Math.cos(pitch)
  out.x = -Math.sin(yaw) * c
  out.y = Math.sin(pitch)
  out.z = -Math.cos(yaw) * c
  return out
}

export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const round = (v, p = 100) => Math.round(v * p) / p

export const AGENT_NAMES = ['MARLOW', 'VESPER', 'KITE', 'ONYX', 'RAVEN', 'SABLE', 'CIPHER', 'NOMAD', 'ECHO', 'WREN', 'DRAKE', 'LYNX', 'SPECTER', 'HALCYON', 'FLINT', 'MORROW']
