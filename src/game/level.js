// Level builder: turns a map definition (boxes, ramps, stairs, points) into
// merged low-poly geometry with baked vertex lighting, plus everything the
// game needs to play on it: collision, ray casts and a nav graph for bots.

import * as THREE from 'three'
import { texture, SURFACES } from './tex.js'

export const STEP = 0.55 // highest ledge you walk up without jumping
export const RADIUS = 0.34
export const HEIGHT = 1.8
export const EYE = 1.62
const GRAVITY = 22
const CELL = 4 // spatial hash cell, metres
const SUB = 1.5 // largest quad edge, so vertex lighting has something to work with

const snapUniform = { value: new THREE.Vector2(0, 0) }
/** 0 turns the vertex wobble off; otherwise the grid it snaps to, in pixels. */
export function setWobble(w, h) {
  snapUniform.value.set(w, h)
}

/** Patch a basic material so its vertices snap to a coarse screen grid (the wobble). */
export function wobble(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnap = snapUniform
    sh.vertexShader =
      'uniform vec2 uSnap;\n' +
      sh.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nif (uSnap.x > 0.0) { vec4 sp = gl_Position; sp.xy = floor(sp.xy / sp.w * uSnap + 0.5) / uSnap * sp.w; gl_Position = sp; }',
      )
  }
  return mat
}

const matCache = new Map()
export function surfaceMaterial(name) {
  if (matCache.has(name)) return matCache.get(name)
  const s = SURFACES[name] || {}
  const mat = wobble(
    new THREE.MeshBasicMaterial({
      map: texture(name),
      vertexColors: true,
      fog: true,
      transparent: !!s.glass,
      depthWrite: !s.glass,
      alphaTest: s.cutout ? 0.5 : 0,
      side: s.cutout || s.glass ? THREE.DoubleSide : THREE.FrontSide,
    }),
  )
  matCache.set(name, mat)
  return mat
}

export function buildLevel(def) {
  const solids = []
  const ramps = []
  const spawns = []
  const pickups = []
  const bases = []
  const lights = []
  const boxes = [] // for geometry
  const mirror = !!def.mirror
  const flipTeam = (t) => (t === 0 ? 1 : t === 1 ? 0 : t)

  function addBox(x0, y0, z0, x1, y1, z1, mat, o) {
    const b = { x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), mat, o }
    boxes.push(b)
    if (o.solid !== false) solids.push(b)
  }
  function addRamp(x0, z0, x1, z1, ya, yb, dir, mat, o) {
    const r = { x0, z0, x1, z1, lo: ya, hi: yb, dir, base: o.base ?? Math.min(ya, 0), mat, o, ramp: true }
    ramps.push(r)
  }

  const api = {
    /** A solid box from corner to corner. o: { top, side, bottom, solid:false, s } */
    box(x0, y0, z0, x1, y1, z1, mat, o = {}) {
      addBox(x0, y0, z0, x1, y1, z1, mat, o)
      if (mirror && Math.min(x0, x1) >= 0) addBox(-x1, y0, z0, -x0, y1, z1, mat, o)
    },
    /** A ramp over the footprint, from height lo to hi, rising toward dir: 'x+', 'x-', 'z+', 'z-'. */
    ramp(x0, z0, x1, z1, lo, hi, dir, mat, o = {}) {
      addRamp(x0, z0, x1, z1, lo, hi, dir, mat, o)
      if (mirror && x0 >= 0) addRamp(-x1, z0, -x0, z1, lo, hi, dir === 'x+' ? 'x-' : dir === 'x-' ? 'x+' : dir, mat, o)
    },
    /** Stairs as stacked boxes, rising toward dir. */
    stairs(x0, z0, x1, z1, lo, hi, dir, mat, o = {}) {
      const n = Math.max(1, Math.round((hi - lo) / 0.25))
      const rise = (hi - lo) / n
      for (let i = 0; i < n; i++) {
        const a = i / n
        const y = lo + rise * (i + 1)
        if (dir === 'x+') api.box(x0 + (x1 - x0) * a, lo - 0.3, z0, x1, y, z1, mat, o)
        else if (dir === 'x-') api.box(x0, lo - 0.3, z0, x1 - (x1 - x0) * a, y, z1, mat, o)
        else if (dir === 'z+') api.box(x0, lo - 0.3, z0 + (z1 - z0) * a, x1, y, z1, mat, o)
        else api.box(x0, lo - 0.3, z0, x1, y, z1 - (z1 - z0) * a, mat, o)
      }
    },
    spawn(x, y, z, team = -1) {
      spawns.push({ x, y, z, team })
      if (mirror && x > 0.01) spawns.push({ x: -x, y, z, team: flipTeam(team) })
    },
    pickup(kind, x, y, z) {
      pickups.push({ kind, x, y, z })
      if (mirror && x > 0.01) pickups.push({ kind, x: -x, y, z })
    },
    base(team, x, y, z) {
      bases[team] = { team, x, y, z }
      if (mirror && x > 0.01) bases[flipTeam(team)] = { team: flipTeam(team), x: -x, y, z }
    },
    /** A baked point light: colour, radius in metres, intensity. */
    light(x, y, z, color, r = 10, i = 1) {
      const c = new THREE.Color(color)
      lights.push({ x, y, z, c: [c.r, c.g, c.b], r, i })
      if (mirror && x > 0.01) lights.push({ x: -x, y, z, c: [c.r, c.g, c.b], r, i })
    },
  }
  def.build(api)

  // ---------------------------------------------------------------- lighting
  const amb = new THREE.Color(def.ambient ?? 0x707070)
  const sunC = new THREE.Color(def.sunColor ?? 0x606060)
  const sun = new THREE.Vector3(...(def.sun || [0.3, 1, 0.5])).normalize()

  function shade(x, y, z, nx, ny, nz, y0, lit = true) {
    if (!lit) return [1, 1, 1]
    let r = amb.r
    let g = amb.g
    let b = amb.b
    const d = nx * sun.x + ny * sun.y + nz * sun.z
    const k = d > 0 ? d : d * 0.15
    r += sunC.r * k
    g += sunC.g * k
    b += sunC.b * k
    for (const L of lights) {
      const dx = L.x - x
      const dy = L.y - y
      const dz = L.z - z
      const dd = Math.hypot(dx, dy, dz) || 1
      if (dd > L.r) continue
      const att = (1 - dd / L.r) ** 2 * L.i
      const lam = Math.max(0, (nx * dx + ny * dy + nz * dz) / dd) * 0.75 + 0.25
      r += L.c[0] * att * lam
      g += L.c[1] * att * lam
      b += L.c[2] * att * lam
    }
    if (ny === 0) {
      const ao = 0.68 + 0.32 * Math.min(1, (y - y0) / 1.6)
      r *= ao
      g *= ao
      b *= ao
    } else if (ny < 0) (r *= 0.8), (g *= 0.8), (b *= 0.8)
    return [r, g, b]
  }

  /** Light at a point, for tinting characters and the gun in your hand. */
  function lightAt(x, y, z, out = new THREE.Color()) {
    const [r, g, b] = shade(x, y + 1, z, 0, 0.6, 0.8, -10)
    return out.setRGB(Math.min(1.3, r * 1.05), Math.min(1.3, g * 1.05), Math.min(1.3, b * 1.05))
  }

  // ---------------------------------------------------------------- geometry
  const buckets = new Map() // material -> { pos, uv, col, idx }
  const bucket = (m) => {
    if (!buckets.has(m)) buckets.set(m, { pos: [], uv: [], col: [], idx: [] })
    return buckets.get(m)
  }

  /**
   * One planar quad, subdivided: origin p, edge vectors eu, ev (world), normal n.
   * uvFn(x, y, z) -> [u, v].
   */
  function quad(mat, p, eu, ev, n, uvFn, y0, lit) {
    const B = bucket(mat)
    const lu = Math.hypot(...eu)
    const lv = Math.hypot(...ev)
    const nu = Math.max(1, Math.ceil(lu / SUB))
    const nv = Math.max(1, Math.ceil(lv / SUB))
    const start = B.pos.length / 3
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const a = i / nu
        const b = j / nv
        const x = p[0] + eu[0] * a + ev[0] * b
        const y = p[1] + eu[1] * a + ev[1] * b
        const z = p[2] + eu[2] * a + ev[2] * b
        B.pos.push(x, y, z)
        const [u, v] = uvFn(x, y, z, a, b)
        B.uv.push(u, v)
        B.col.push(...shade(x, y, z, n[0], n[1], n[2], y0, lit))
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const k = start + j * (nu + 1) + i
        const k2 = k + nu + 1
        B.idx.push(k, k + 1, k2 + 1, k, k2 + 1, k2)
      }
  }

  function uvOf(mat, axis, fitDims, o) {
    const s = SURFACES[mat] || {}
    const su = o?.s ?? s.s ?? 2
    const sv = o?.s ?? s.sv ?? su
    if (s.fit || o?.fit) return (x, y, z, a, b) => [a, b]
    if (axis === 'y') return (x, y, z) => [x / su, -z / su]
    if (axis === 'x') return (x, y, z) => [z / su, y / sv]
    return (x, y, z) => [x / su, y / sv]
  }

  for (const b of boxes) {
    const { x0, y0, z0, x1, y1, z1, o } = b
    const side = o.side || b.mat
    const top = o.top || b.mat
    const bottom = o.bottom || b.mat
    const W = x1 - x0
    const H = y1 - y0
    const D = z1 - z0
    const lit = (n) => SURFACES[n]?.lit !== false
    // +y, faces counter-clockwise seen from outside
    quad(top, [x0, y1, z1], [W, 0, 0], [0, 0, -D], [0, 1, 0], uvOf(top, 'y', 0, o), y0, lit(top))
    if (!o.noBottom && y0 > -0.4) quad(bottom, [x0, y0, z0], [W, 0, 0], [0, 0, D], [0, -1, 0], uvOf(bottom, 'y', 0, o), y0, lit(bottom))
    if (H > 0.001) {
      quad(side, [x1, y0, z1], [0, 0, -D], [0, H, 0], [1, 0, 0], uvOf(side, 'x', 0, o), y0, lit(side))
      quad(side, [x0, y0, z0], [0, 0, D], [0, H, 0], [-1, 0, 0], uvOf(side, 'x', 0, o), y0, lit(side))
      quad(side, [x0, y0, z1], [W, 0, 0], [0, H, 0], [0, 0, 1], uvOf(side, 'z', 0, o), y0, lit(side))
      quad(side, [x1, y0, z0], [-W, 0, 0], [0, H, 0], [0, 0, -1], uvOf(side, 'z', 0, o), y0, lit(side))
    }
  }

  // ramps: sloped top, two side walls, the tall end and (if raised) the short end
  for (const r of ramps) {
    const { x0, z0, x1, z1, lo, hi, dir, base, o } = r
    const top = o.top || r.mat
    const side = o.side || r.mat
    const h = (x, z) => rampHeight(r, x, z)
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [x, h(x, z), z])
    // top as a fan of two triangles via a quad helper: build edge vectors from corner 3 (x0,z1)
    const [c0, c1, c2, c3] = corners
    const n = new THREE.Vector3()
      .subVectors(new THREE.Vector3(...c2), new THREE.Vector3(...c3))
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c0), new THREE.Vector3(...c3)))
      .normalize()
    const slopeUv = uvOf(top, 'y', 0, o)
    quad(top, c3, [c2[0] - c3[0], c2[1] - c3[1], c2[2] - c3[2]], [c0[0] - c3[0], c0[1] - c3[1], c0[2] - c3[2]], [n.x, n.y, n.z], slopeUv, base, true)
    // sides: each footprint edge becomes a vertical face from base to the surface
    const edge = (a, b, nrm, axis) => {
      const B = bucket(side)
      const start = B.pos.length / 3
      const uvf = uvOf(side, axis, 0, o)
      const pts = [[a[0], base, a[2]], [b[0], base, b[2]], [b[0], b[1], b[2]], [a[0], a[1], a[2]]]
      for (const p of pts) {
        B.pos.push(...p)
        B.uv.push(...uvf(...p))
        B.col.push(...shade(p[0], p[1], p[2], nrm[0], nrm[1], nrm[2], base, true))
      }
      // both windings: ramp sides are seen from either side
      B.idx.push(start, start + 1, start + 2, start, start + 2, start + 3, start, start + 2, start + 1, start, start + 3, start + 2)
    }
    if (Math.max(c0[1], c1[1]) > base + 0.01) edge(c1, c0, [0, 0, -1], 'z')
    if (Math.max(c2[1], c3[1]) > base + 0.01) edge(c3, c2, [0, 0, 1], 'z')
    if (Math.max(c0[1], c3[1]) > base + 0.01) edge(c0, c3, [-1, 0, 0], 'x')
    if (Math.max(c1[1], c2[1]) > base + 0.01) edge(c2, c1, [1, 0, 0], 'x')
  }

  const group = new THREE.Group()
  for (const [mat, B] of buckets) {
    if (!B.idx.length) continue
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3))
    geo.setIndex(B.idx)
    geo.computeBoundingSphere()
    const mesh = new THREE.Mesh(geo, surfaceMaterial(mat))
    if (SURFACES[mat]?.glass) mesh.renderOrder = 2
    mesh.matrixAutoUpdate = false
    group.add(mesh)
  }

  // ---------------------------------------------------------------- collision
  const grid = new Map()
  const key = (cx, cz) => cx * 4096 + cz
  for (const s of solids) {
    for (let cx = Math.floor(s.x0 / CELL); cx <= Math.floor(s.x1 / CELL); cx++)
      for (let cz = Math.floor(s.z0 / CELL); cz <= Math.floor(s.z1 / CELL); cz++) {
        const k = key(cx, cz)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(s)
      }
  }
  let stamp = 0
  const near = (x0, z0, x1, z1, out = []) => {
    out.length = 0
    stamp++
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const list = grid.get(key(cx, cz))
        if (!list) continue
        for (const s of list)
          if (s._st !== stamp) {
            s._st = stamp
            out.push(s)
          }
      }
    return out
  }
  const scratch = []

  function rampHeight(r, x, z) {
    let t
    if (r.dir === 'x+') t = (x - r.x0) / (r.x1 - r.x0)
    else if (r.dir === 'x-') t = (r.x1 - x) / (r.x1 - r.x0)
    else if (r.dir === 'z+') t = (z - r.z0) / (r.z1 - r.z0)
    else t = (r.z1 - z) / (r.z1 - r.z0)
    return r.lo + (r.hi - r.lo) * Math.min(1, Math.max(0, t))
  }
  const inRamp = (r, x, z) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1

  /** Highest walkable surface at a point that is no higher than maxY. */
  function surfaceAt(x, z, maxY) {
    let best = -Infinity
    for (const s of near(x, z, x, z, scratch))
      if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y1 <= maxY + 1e-4 && s.y1 > best) best = s.y1
    for (const r of ramps)
      if (inRamp(r, x, z)) {
        const h = rampHeight(r, x, z)
        if (h <= maxY + 1e-4 && h > best) best = h
      }
    return best
  }
  function groundUnder(x, z, rad, maxY) {
    const k = rad * 0.7
    return Math.max(surfaceAt(x, z, maxY), surfaceAt(x + k, z + k, maxY), surfaceAt(x - k, z + k, maxY), surfaceAt(x + k, z - k, maxY), surfaceAt(x - k, z - k, maxY))
  }
  /** Would a body standing at (x, y, z) overlap something it cannot step onto? */
  function blocked(x, y, z, rad = RADIUS, h = HEIGHT) {
    for (const s of near(x - rad, z - rad, x + rad, z + rad, scratch))
      if (s.x1 > x - rad && s.x0 < x + rad && s.z1 > z - rad && s.z0 < z + rad && s.y1 > y + STEP && s.y0 < y + h) return true
    for (const r of ramps)
      for (const [px, pz] of [[x, z], [x - rad, z - rad], [x + rad, z - rad], [x - rad, z + rad], [x + rad, z + rad]])
        if (inRamp(r, px, pz) && rampHeight(r, px, pz) > y + STEP && r.base < y + h) return true
    return false
  }
  /** Lowest ceiling above a body between y+h and y+h+rise. */
  function ceiling(x, y, z, rad, h) {
    let best = Infinity
    for (const s of near(x - rad, z - rad, x + rad, z + rad, scratch))
      if (s.x1 > x - rad && s.x0 < x + rad && s.z1 > z - rad && s.z0 < z + rad && s.y0 >= y + h - 0.2 && s.y0 < best) best = s.y0
    return best
  }

  /**
   * Move a body { x, y, z, vy, ground } by (dx, dz) this step, with gravity,
   * step-up, slide along walls and ceilings. Returns true when it landed.
   */
  function move(b, dx, dz, dt, rad = RADIUS) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.2))
    for (let i = 0; i < n; i++) {
      const nx = b.x + dx / n
      if (!blocked(nx, b.y, b.z, rad)) b.x = nx
      const nz = b.z + dz / n
      if (!blocked(b.x, b.y, nz, rad)) b.z = nz
    }
    let landed = false
    const g = groundUnder(b.x, b.z, rad, b.y + STEP)
    if (b.ground && b.vy <= 0 && g >= b.y - 0.6) {
      b.y = g
      b.vy = 0
    } else {
      b.vy -= GRAVITY * dt
      let ny = b.y + b.vy * dt
      if (b.vy > 0) {
        const c = ceiling(b.x, b.y, b.z, rad, HEIGHT)
        if (ny + HEIGHT > c) (ny = c - HEIGHT), (b.vy = 0)
      }
      const g2 = groundUnder(b.x, b.z, rad, Math.max(b.y, ny) + 0.05)
      if (ny <= g2) {
        ny = g2
        landed = !b.ground && b.vy < -3
        b.vy = 0
        b.ground = true
      } else b.ground = false
      b.y = ny
    }
    return landed
  }

  /** Nearest hit of a ray against the level: { t, nx, ny, nz } or null. */
  function raycast(ox, oy, oz, dx, dy, dz, maxT = 200) {
    let best = maxT
    let bn = null
    const ix = 1 / dx
    const iy = 1 / dy
    const iz = 1 / dz
    for (const s of solids) {
      let t0 = (s.x0 - ox) * ix
      let t1 = (s.x1 - ox) * ix
      let nx0 = -1
      if (t0 > t1) ([t0, t1] = [t1, t0]), (nx0 = 1)
      let tmin = t0
      let tmax = t1
      let axis = 0
      let sign = nx0
      let u0 = (s.y0 - oy) * iy
      let u1 = (s.y1 - oy) * iy
      let ny0 = -1
      if (u0 > u1) ([u0, u1] = [u1, u0]), (ny0 = 1)
      if (u0 > tmin) (tmin = u0), (axis = 1), (sign = ny0)
      if (u1 < tmax) tmax = u1
      let w0 = (s.z0 - oz) * iz
      let w1 = (s.z1 - oz) * iz
      let nz0 = -1
      if (w0 > w1) ([w0, w1] = [w1, w0]), (nz0 = 1)
      if (w0 > tmin) (tmin = w0), (axis = 2), (sign = nz0)
      if (w1 < tmax) tmax = w1
      if (tmax < tmin || tmax < 0 || tmin > best) continue
      if (tmin < 0) continue // started inside: ignore
      best = tmin
      bn = [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0]
    }
    for (const r of ramps) {
      // sample along the ray inside the ramp's footprint: cheap and exact enough for bullets
      let tIn = 0
      let tOut = best
      for (const [o, d, a, b] of [[ox, dx, r.x0, r.x1], [oz, dz, r.z0, r.z1]]) {
        if (Math.abs(d) < 1e-9) {
          if (o < a || o > b) tIn = Infinity
          continue
        }
        let t0 = (a - o) / d
        let t1 = (b - o) / d
        if (t0 > t1) [t0, t1] = [t1, t0]
        tIn = Math.max(tIn, t0)
        tOut = Math.min(tOut, t1)
      }
      if (tIn >= tOut) continue
      const steps = Math.ceil((tOut - tIn) / 0.1)
      for (let i = 0; i <= steps; i++) {
        const t = tIn + ((tOut - tIn) * i) / steps
        const x = ox + dx * t
        const y = oy + dy * t
        const z = oz + dz * t
        if (y <= rampHeight(r, x, z) && y >= r.base) {
          if (t < best) (best = t), (bn = [0, 1, 0])
          break
        }
      }
    }
    return bn ? { t: best, nx: bn[0], ny: bn[1], nz: bn[2] } : null
  }

  const los = (a, b) => {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dz = b.z - a.z
    const d = Math.hypot(dx, dy, dz) || 1
    const hit = raycast(a.x, a.y, a.z, dx / d, dy / d, dz / d, d)
    return !hit
  }

  // ---------------------------------------------------------------- nav graph
  let nav = null
  function buildNav() {
    if (nav) return nav
    const { x0, x1, z0, z1 } = def.bounds
    const C = 1.5
    const nodes = []
    const cells = new Map()
    for (let gx = Math.ceil(x0 / C); gx * C <= x1; gx++)
      for (let gz = Math.ceil(z0 / C); gz * C <= z1; gz++) {
        const x = gx * C
        const z = gz * C
        const heights = new Set()
        for (const s of near(x, z, x, z, scratch)) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) heights.add(Math.round(s.y1 * 100) / 100)
        for (const r of ramps) if (inRamp(r, x, z)) heights.add(Math.round(rampHeight(r, x, z) * 100) / 100)
        for (const h of heights) {
          if (h < (def.killY ?? -50) + 2) continue
          if (surfaceAt(x, z, h + 0.01) < h - 0.02) continue
          if (blocked(x, h, z, 0.4, 1.75)) continue
          const node = { i: nodes.length, x, y: h, z, gx, gz, links: [] }
          nodes.push(node)
          const k = gx * 4096 + gz
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(node)
        }
      }
    const walk = (a, b) => {
      const d = Math.hypot(b.x - a.x, b.z - a.z)
      const n = Math.ceil(d / 0.3)
      let y = a.y
      for (let i = 1; i <= n; i++) {
        const t = i / n
        const x = a.x + (b.x - a.x) * t
        const z = a.z + (b.z - a.z) * t
        const g = groundUnder(x, z, 0.25, y + STEP)
        if (g === -Infinity || g < y - 1.3) return false
        if (blocked(x, g, z, 0.3, 1.7)) return false
        y = g
      }
      return Math.abs(y - b.y) < 0.35
    }
    for (const a of nodes)
      for (let ox = -1; ox <= 1; ox++)
        for (let oz = -1; oz <= 1; oz++) {
          if (!ox && !oz) continue
          for (const b of cells.get((a.gx + ox) * 4096 + a.gz + oz) || [])
            if (Math.abs(b.y - a.y) < 1.4 && walk(a, b)) a.links.push(b.i)
        }
    // keep only the largest connected island, so bots never pick unreachable goals
    const comp = new Int32Array(nodes.length).fill(-1)
    let bestC = -1
    let bestN = 0
    for (let s = 0, c = 0; s < nodes.length; s++) {
      if (comp[s] >= 0) continue
      const stack = [s]
      comp[s] = c
      let size = 0
      while (stack.length) {
        const i = stack.pop()
        size++
        for (const j of nodes[i].links) if (comp[j] < 0) (comp[j] = c), stack.push(j)
      }
      if (size > bestN) (bestN = size), (bestC = c)
      c++
    }
    for (const n of nodes) n.ok = comp[n.i] === bestC
    nav = { nodes, cells, C, walk }
    return nav
  }

  function nearestNode(x, y, z) {
    const N = buildNav()
    let best = null
    let bd = Infinity
    const gx = Math.round(x / N.C)
    const gz = Math.round(z / N.C)
    for (let r = 0; r <= 4 && !best; r++)
      for (let ox = -r; ox <= r; ox++)
        for (let oz = -r; oz <= r; oz++)
          for (const n of N.cells.get((gx + ox) * 4096 + gz + oz) || []) {
            if (!n.ok) continue
            const d = Math.hypot(n.x - x, (n.y - y) * 2, n.z - z)
            if (d < bd) (bd = d), (best = n)
          }
    return best
  }

  function path(from, to) {
    const N = buildNav()
    const a = nearestNode(from.x, from.y, from.z)
    const b = nearestNode(to.x, to.y, to.z)
    if (!a || !b) return null
    const open = [a.i]
    const g = new Map([[a.i, 0]])
    const came = new Map()
    const h = (n) => Math.hypot(n.x - b.x, n.y - b.y, n.z - b.z)
    const f = new Map([[a.i, h(a)]])
    const closed = new Set()
    let guard = 0
    while (open.length && guard++ < 4000) {
      let bi = 0
      for (let i = 1; i < open.length; i++) if (f.get(open[i]) < f.get(open[bi])) bi = i
      const cur = open.splice(bi, 1)[0]
      if (cur === b.i) {
        const out = [N.nodes[cur]]
        let c = cur
        while (came.has(c)) (c = came.get(c)), out.unshift(N.nodes[c])
        return out
      }
      closed.add(cur)
      const cn = N.nodes[cur]
      for (const j of cn.links) {
        if (closed.has(j)) continue
        const nn = N.nodes[j]
        const cost = g.get(cur) + Math.hypot(nn.x - cn.x, (nn.y - cn.y) * 1.5, nn.z - cn.z)
        if (cost < (g.get(j) ?? Infinity)) {
          came.set(j, cur)
          g.set(j, cost)
          f.set(j, cost + h(nn))
          if (!open.includes(j)) open.push(j)
        }
      }
    }
    return null
  }

  const randomNode = (rand) => {
    const N = buildNav()
    for (let i = 0; i < 50; i++) {
      const n = N.nodes[Math.floor(rand() * N.nodes.length)]
      if (n?.ok) return n
    }
    return N.nodes.find((n) => n.ok)
  }

  return {
    def,
    group,
    spawns,
    pickups,
    bases,
    lights,
    solids,
    ramps,
    killY: def.killY ?? -40,
    surfaceAt,
    groundUnder,
    blocked,
    move,
    raycast,
    los,
    lightAt,
    buildNav,
    path,
    nearestNode,
    randomNode,
  }
}
