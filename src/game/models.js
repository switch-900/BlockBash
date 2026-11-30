// Low-poly models built from boxes with baked face shading: weapons (in your
// hands and on the floor), agents, key cases, pickups. No files, no textures.

import * as THREE from 'three'
import { wobble } from './level.js'
import { seeded } from './util.js'

/** Merge a list of coloured boxes into one geometry. part: [w, h, d, x, y, z, color, rx?] */
export function boxGeometry(parts) {
  const pos = []
  const col = []
  const idx = []
  const c = new THREE.Color()
  const m = new THREE.Matrix4()
  const v = new THREE.Vector3()
  for (const [w, h, d, x, y, z, color, rx = 0, ry = 0] of parts) {
    c.set(color)
    m.makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z)
    const hw = w / 2
    const hh = h / 2
    const hd = d / 2
    // face: normal shade, four corners
    const faces = [
      [1.0, [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]]],
      [0.45, [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]]],
      [0.78, [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]]],
      [0.62, [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]]],
      [0.86, [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]]],
      [0.7, [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]]],
    ]
    for (const [k, corners] of faces) {
      const start = pos.length / 3
      for (const p of corners) {
        v.set(...p).applyMatrix4(m)
        pos.push(v.x, v.y, v.z)
        col.push(c.r * k, c.g * k, c.b * k)
      }
      idx.push(start, start + 1, start + 2, start, start + 2, start + 3)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeBoundingSphere()
  return geo
}

export const flatMaterial = () => wobble(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }))

// ------------------------------------------------------------------ weapons

const GUN = 0x3a3d42
const GUN2 = 0x55595f
const DARK = 0x1c1e21
const WOOD = 0x6e4726
const SKIN = 0xc99570
const CUFF = 0x22262c

// muzzle: where the flash goes, in the model's own space (the barrel points to -z)
export const WEAPON_MODELS = {
  fist: {
    parts: [
      [0.09, 0.08, 0.1, 0, 0, -0.04, SKIN],
      [0.08, 0.07, 0.12, 0, -0.01, 0.06, CUFF],
      [0.09, 0.02, 0.03, 0, 0.045, -0.08, SKIN],
    ],
    muzzle: [0, 0, -0.12],
  },
  signer: {
    parts: [
      [0.045, 0.05, 0.2, 0, 0.035, -0.04, GUN],
      [0.04, 0.03, 0.17, 0, -0.005, -0.03, GUN2],
      [0.038, 0.1, 0.05, 0, -0.06, 0.03, DARK, 0.25],
      [0.026, 0.026, 0.09, 0, 0.03, -0.18, DARK],
      [0.01, 0.012, 0.01, 0, 0.066, 0.04, DARK],
      [0.07, 0.08, 0.09, 0, -0.07, 0.09, SKIN],
      [0.08, 0.07, 0.2, 0, -0.08, 0.2, CUFF],
    ],
    muzzle: [0, 0.03, -0.24],
  },
  hasher: {
    parts: [
      [0.06, 0.07, 0.28, 0, 0.02, -0.05, GUN],
      [0.045, 0.14, 0.04, 0, -0.08, -0.06, DARK, -0.15],
      [0.035, 0.035, 0.12, 0, 0.03, -0.25, DARK],
      [0.04, 0.09, 0.04, 0, -0.04, 0.06, DARK, 0.3],
      [0.03, 0.03, 0.18, 0, 0.0, 0.16, GUN2],
      [0.02, 0.025, 0.04, 0, 0.065, -0.12, DARK],
      [0.07, 0.08, 0.09, 0, -0.07, 0.11, SKIN],
      [0.08, 0.07, 0.2, 0, -0.08, 0.22, CUFF],
      [0.065, 0.06, 0.07, -0.02, -0.03, -0.17, SKIN],
    ],
    muzzle: [0, 0.03, -0.32],
  },
  ledger: {
    parts: [
      [0.05, 0.05, 0.5, 0, 0.03, -0.12, GUN],
      [0.045, 0.04, 0.4, 0, -0.015, -0.14, DARK],
      [0.06, 0.06, 0.16, 0, -0.02, -0.18, WOOD],
      [0.055, 0.1, 0.24, 0, -0.04, 0.2, WOOD, 0.12],
      [0.04, 0.06, 0.05, 0, -0.03, 0.06, DARK],
      [0.07, 0.08, 0.09, 0, -0.08, 0.08, SKIN],
      [0.08, 0.07, 0.2, 0, -0.09, 0.19, CUFF],
      [0.065, 0.06, 0.07, -0.01, -0.06, -0.18, SKIN],
    ],
    muzzle: [0, 0.03, -0.38],
  },
  // a Dust Mine in the hand: an eight-sided puck with an orange sensor strip
  dust: {
    parts: [
      [0.12, 0.035, 0.05, 0, 0.0, -0.05, 0x3a3d42],
      [0.05, 0.035, 0.12, 0, 0.0, -0.05, 0x3a3d42],
      [0.1, 0.036, 0.1, 0, 0.0, -0.05, 0x2c2f34, 0, Math.PI / 4],
      [0.06, 0.012, 0.012, 0, 0.022, -0.05, 0xf7931a],
      [0.07, 0.07, 0.08, 0, -0.05, 0.02, SKIN],
      [0.08, 0.07, 0.18, 0, -0.07, 0.12, CUFF],
    ],
    muzzle: [0, 0, -0.1],
  },
  nonce: {
    parts: [
      [0.05, 0.06, 0.46, 0, 0.02, -0.08, GUN],
      [0.028, 0.028, 0.28, 0, 0.03, -0.42, DARK],
      [0.045, 0.045, 0.2, 0, 0.1, -0.06, DARK],
      [0.055, 0.055, 0.03, 0, 0.1, -0.17, GUN2],
      [0.055, 0.055, 0.03, 0, 0.1, 0.05, GUN2],
      [0.05, 0.12, 0.22, 0, -0.04, 0.22, WOOD, 0.15],
      [0.04, 0.08, 0.05, 0, -0.06, 0.04, DARK, 0.2],
      [0.07, 0.08, 0.09, 0, -0.09, 0.08, SKIN],
      [0.08, 0.07, 0.2, 0, -0.1, 0.19, CUFF],
    ],
    muzzle: [0, 0.03, -0.57],
  },
}

const geoCache = new Map()
export function weaponGeometry(id, { hands = true } = {}) {
  const k = id + (hands ? ':h' : ':w')
  if (!geoCache.has(k)) {
    let parts = WEAPON_MODELS[id].parts
    if (!hands) parts = parts.filter((p) => p[6] !== SKIN && p[6] !== CUFF)
    geoCache.set(k, boxGeometry(parts.length ? parts : [[0.08, 0.08, 0.08, 0, 0, 0, SKIN]]))
  }
  return geoCache.get(k)
}

// ------------------------------------------------------------------ agents

const SUITS = [0x24272d, 0x2f2a24, 0x1f2a36, 0x3a3a3e, 0x2c3326, 0x3b2a2e, 0x1b1d22, 0x4a4136]
const SKINS = [0xe0b48f, 0xc99570, 0xa8744f, 0x8a5a3a, 0x6b4428, 0xf0c8a4]
const HAIRS = [0x1a1410, 0x3b2616, 0x6b4a2a, 0xb08a4a, 0x8a8a8a, 0x2a1a10, 0x5a2a14]
const TIES = [0xb3261e, 0x2f5fb3, 0x6a2a8a, 0x2a7a3a, 0xc9a64a, 0x1b1d22]

/** A look picked from an id, so everyone sees the same agent for the same player. */
export function lookFor(id, team) {
  const r = seeded('look:' + id)
  const look = {
    suit: r.pick(SUITS),
    skin: r.pick(SKINS),
    hair: r.pick(HAIRS),
    tie: r.pick(TIES),
    shades: r() > 0.55,
    hairStyle: r.int(0, 2),
  }
  if (team === 0) (look.tie = 0xf7931a), (look.band = 0xf7931a)
  if (team === 1) (look.tie = 0x3a8dff), (look.band = 0x3a8dff)
  return look
}

/**
 * A blocky agent. Root at the feet, facing -z.
 *   agent.pose({ speed, phase, pitch, weapon, dead, deadT, key })
 */
export function makeAgent(look) {
  const mat = flatMaterial()
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const mesh = (parts, parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.add(new THREE.Mesh(boxGeometry(parts), mat))
    parent.add(g)
    return g
  }
  const { suit, skin, hair, tie, shades, hairStyle, band } = look
  const shirt = 0xe8e6e0
  // legs pivot at the hip
  const legL = mesh([[0.17, 0.82, 0.2, 0, -0.41, 0, suit], [0.18, 0.08, 0.27, 0, -0.86, -0.04, 0x15161a]], body, -0.1, 0.92, 0)
  const legR = mesh([[0.17, 0.82, 0.2, 0, -0.41, 0, suit], [0.18, 0.08, 0.27, 0, -0.86, -0.04, 0x15161a]], body, 0.1, 0.92, 0)
  // torso pivots at the waist so it can lean with the aim
  const torso = mesh(
    [
      [0.46, 0.6, 0.26, 0, 0.3, 0, suit],
      [0.16, 0.5, 0.02, 0, 0.33, -0.131, shirt],
      [0.06, 0.4, 0.025, 0, 0.32, -0.14, tie],
      [0.48, 0.08, 0.28, 0, 0.02, 0, 0x15161a],
      ...(band ? [[0.1, 0.1, 0.24, 0.27, 0.45, 0, band], [0.1, 0.1, 0.24, -0.27, 0.45, 0, band]] : []),
    ],
    body,
    0,
    0.92,
    0,
  )
  const head = mesh(
    [
      [0.24, 0.26, 0.24, 0, 0.14, 0, skin],
      [0.1, 0.06, 0.1, 0, 0.0, 0, skin],
      hairStyle === 0 ? [0.26, 0.07, 0.26, 0, 0.29, 0.01, hair] : hairStyle === 1 ? [0.26, 0.1, 0.27, 0, 0.27, 0.02, hair] : [0.25, 0.05, 0.25, 0, 0.29, 0, hair],
      [0.26, 0.16, 0.06, 0, 0.2, 0.11, hair],
      shades ? [0.22, 0.045, 0.03, 0, 0.17, -0.125, 0x0a0a0c] : [0.035, 0.03, 0.02, -0.05, 0.17, -0.122, 0x101010],
      shades ? [0.02, 0.02, 0.02, 0, 0.0, 0, skin] : [0.035, 0.03, 0.02, 0.05, 0.17, -0.122, 0x101010],
      [0.08, 0.02, 0.02, 0, 0.07, -0.122, 0x7a4a3a],
    ],
    torso,
    0,
    0.62,
    0,
  )
  // arms pivot at the shoulder; both reach forward to hold the gun
  const armR = mesh([[0.14, 0.14, 0.5, 0, 0, -0.22, suit], [0.11, 0.11, 0.1, 0, 0, -0.5, skin]], torso, 0.25, 0.5, 0)
  const armL = mesh([[0.13, 0.13, 0.46, 0, 0, -0.2, suit], [0.1, 0.1, 0.1, 0, 0, -0.46, skin]], torso, -0.22, 0.48, 0)
  armL.rotation.y = -0.45
  const gunHolder = new THREE.Group()
  gunHolder.position.set(0, 0.02, -0.52)
  armR.add(gunHolder)
  let gunMesh = null
  let gunId = null
  const setWeapon = (id) => {
    if (id === gunId) return
    gunId = id
    if (gunMesh) gunHolder.remove(gunMesh)
    gunMesh = null
    if (id && id !== 'fist') {
      gunMesh = new THREE.Mesh(weaponGeometry(id, { hands: false }), mat)
      gunMesh.scale.setScalar(1.25)
      gunMesh.position.set(0, 0.01, 0.06)
      gunHolder.add(gunMesh)
    }
  }
  const keyCase = mesh(
    [
      [0.36, 0.28, 0.1, 0, 0, 0, 0xffffff],
      [0.14, 0.04, 0.03, 0, 0.16, 0, 0x222222],
    ],
    torso,
    0,
    0.32,
    0.2,
  )
  keyCase.visible = false

  root.userData = { mat }
  return {
    root,
    mat,
    get gunMount() {
      return gunHolder
    },
    pose({ speed = 0, phase = 0, pitch = 0, weapon = 'signer', dead = false, deadT = 0, key = -1, fireKick = 0 }) {
      setWeapon(weapon)
      const swing = Math.sin(phase) * Math.min(1, speed / 5) * 0.65
      legL.rotation.x = swing
      legR.rotation.x = -swing
      body.position.y = Math.abs(Math.cos(phase)) * Math.min(1, speed / 5) * 0.04
      torso.rotation.x = 0
      const aim = Math.max(-1.1, Math.min(1.1, pitch))
      armR.rotation.x = aim * 0.9 + fireKick * 0.25
      armL.rotation.x = aim * 0.9
      if (weapon === 'fist') (armR.rotation.x = aim * 0.6 + 0.3 - fireKick), (armL.rotation.x = aim * 0.6 + 0.3)
      head.rotation.x = aim * 0.4
      torso.rotation.x = -aim * 0.15
      if (dead) {
        const t = Math.min(1, deadT / 0.45)
        root.rotation.x = t * (Math.PI / 2) * 0.98
        root.position.y += 0
        body.position.y = -t * 0.12
      } else root.rotation.x = 0
      keyCase.visible = key >= 0
      if (key >= 0) keyCase.children[0].material = keyMaterial(key)
    },
    setLight(color) {
      mat.color.copy(color)
    },
    dispose() {
      root.traverse((o) => o.geometry?.dispose?.())
      mat.dispose()
    },
  }
}

const keyMats = []
export function keyMaterial(team) {
  if (!keyMats[team]) {
    keyMats[team] = wobble(new THREE.MeshBasicMaterial({ vertexColors: true, color: team === 0 ? 0xf7931a : 0x3a8dff, fog: true }))
  }
  return keyMats[team]
}

/** The key case as it sits on its base or on the floor. */
export function makeKeyCase(team) {
  const g = new THREE.Group()
  const m = new THREE.Mesh(
    boxGeometry([
      [0.56, 0.4, 0.14, 0, 0, 0, 0xffffff],
      [0.2, 0.05, 0.05, 0, 0.24, 0, 0x333333],
      [0.04, 0.08, 0.05, -0.09, 0.2, 0, 0x333333],
      [0.04, 0.08, 0.05, 0.09, 0.2, 0, 0x333333],
      [0.1, 0.08, 0.02, 0, 0.02, -0.08, 0xd8d8d8],
    ]),
    keyMaterial(team),
  )
  g.add(m)
  return g
}

/** The armour vest on the floor. */
export function armorGeometry() {
  return boxGeometry([
    [0.44, 0.5, 0.18, 0, 0, 0, 0x4a5a6a],
    [0.3, 0.3, 0.02, 0, 0.02, -0.1, 0x6a8aaa],
    [0.1, 0.12, 0.18, -0.15, 0.3, 0, 0x4a5a6a],
    [0.1, 0.12, 0.18, 0.15, 0.3, 0, 0x4a5a6a],
  ])
}

/** A placed Dust Mine, centred on its base so it can sit on any surface (base toward -y). */
export function mineGeometry() {
  return boxGeometry([
    [0.26, 0.07, 0.11, 0, 0.035, 0, 0x3a3d42],
    [0.11, 0.07, 0.26, 0, 0.035, 0, 0x3a3d42],
    [0.22, 0.072, 0.22, 0, 0.035, 0, 0x2c2f34, 0, Math.PI / 4],
    [0.14, 0.02, 0.03, 0, 0.075, 0, 0x7a4a10],
  ])
}

export function ammoGeometry() {
  return boxGeometry([
    [0.4, 0.22, 0.26, 0, 0, 0, 0x3d5a2a],
    [0.42, 0.04, 0.28, 0, 0.12, 0, 0x2a3e1c],
    [0.12, 0.08, 0.02, 0, 0.02, -0.14, 0xc9a64a],
  ])
}
