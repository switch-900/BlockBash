// The roster. Satoshi is the inscribed VRM; everyone else is an original
// low-poly agent built here from boxes, with a face painted on a tiny canvas.
// Same interface as makeAgent(): { root, pose(), setLight(), dispose() }.

import * as THREE from 'three'
import { boxGeometry, weaponGeometry, keyMaterial } from './models.js'
import { wobble } from './level.js'

export const ROSTER = [
  { id: 'satoshi', name: 'SATOSHI', role: 'The founder. Nobody knows his face.', vrm: true },
  { id: 'miner', name: 'THE MINER', role: 'Runs a hashrate farm. Smells of hot silicon.' },
  { id: 'cypher', name: 'CYPHERPUNK', role: 'Writes code, never gives a name.' },
  { id: 'whale', name: 'THE WHALE', role: 'Moves markets by sneezing.' },
  { id: 'runner', name: 'NODE RUNNER', role: 'Carries a full node on his back.' },
  { id: 'guard', name: 'VAULT GUARD', role: 'Twenty years guarding cold storage.' },
  { id: 'courier', name: 'LIGHTNING COURIER', role: 'Routes payments faster than you can blink.' },
  { id: 'dev', name: 'THE DEV', role: 'Ships at 3am. Reviews nothing.' },
]
export const rosterIds = ROSTER.map((c) => c.id)
export const characterOf = (id) => ROSTER.find((c) => c.id === id) || ROSTER[0]

// ------------------------------------------------------------------ looks

const LOOKS = {
  // a fallback for Satoshi while the VRM loads or if it cannot be read
  satoshi: { skin: 0xe2b48e, hair: 0x1c1712, top: 0x2b2f36, shirt: 0xe9e6de, legs: 0x23252a, shoes: 0x121214, accent: 0xf7931a, face: { brows: 1, glasses: 1 }, hat: 'none', hairCut: 'short' },
  miner: { skin: 0xc99570, hair: 0x5a3a20, top: 0x6b6f75, legs: 0x2f4a6a, shoes: 0x3a2a1a, vest: 0xff7a00, stripes: 0xd8dde2, hat: 'hardhat', hatColor: 0xf2c200, face: { moustache: 0x4a2e18, grime: 1 } },
  cypher: { skin: 0xd9a984, hair: 0x101010, top: 0x17181b, legs: 0x22242a, shoes: 0xe8e8e8, hat: 'hood', hatColor: 0x17181b, face: { shades: 1, mask: 0x6a1a1a } },
  whale: { skin: 0xf0c8a4, hair: 0x2a1a10, top: 0xe8e2d0, shirt: 0xf7931a, legs: 0xe8e2d0, shoes: 0x7a4a24, chain: 0xe8c040, wide: 1.22, hairCut: 'slick', face: { brows: 1, smirk: 1 } },
  runner: { skin: 0xa8744f, hair: 0x1a1410, top: 0x1d2022, legs: 0x3a3f2a, shoes: 0x1a1a1a, vest: 0x4e5a34, pack: 0x2a2e30, antenna: 1, hat: 'beanie', hatColor: 0x2c3a46, headset: 1, face: { brows: 1, beardShort: 0x1a1410 } },
  guard: { skin: 0x8a5a3a, hair: 0x15110d, top: 0x1f2a44, shirt: 0xd8dde6, tie: 0x10141f, legs: 0x1f2a44, shoes: 0x0e0e10, hat: 'cap', hatColor: 0x18213a, badge: 0xe0b84a, radio: 1, face: { brows: 1, moustache: 0x15110d } },
  courier: { skin: 0xe0b48f, hair: 0x6b4a2a, top: 0xf2d21a, bolt: 0x111111, legs: 0x1a1a1c, shoes: 0xf7931a, hat: 'helmet', hatColor: 0x151517, visor: 0x7ad0ff, face: { brows: 1 } },
  dev: { skin: 0xf0c8a4, hair: 0x6b4a2a, top: 0x5c6066, stripe: 0xf7931a, legs: 0x2a3a5a, shoes: 0xdedede, hairCut: 'messy', headphones: 0x111111, face: { glasses: 1, beard: 0x6b4a2a, brows: 1 } },
}

/** A face, painted pixel by pixel on a small canvas. */
function faceTexture(look) {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const g = c.getContext('2d')
  const css = (n) => '#' + n.toString(16).padStart(6, '0')
  const f = look.face || {}
  g.fillStyle = css(look.skin)
  g.fillRect(0, 0, 32, 32)
  // hairline across the top
  g.fillStyle = css(look.hair)
  g.fillRect(0, 0, 32, look.hairCut === 'slick' ? 6 : 5)
  // shading under the brow and nose
  g.fillStyle = 'rgba(0,0,0,.12)'
  g.fillRect(4, 11, 24, 2)
  g.fillRect(15, 13, 3, 7)
  if (f.grime) {
    g.fillStyle = 'rgba(40,30,20,.35)'
    g.fillRect(5, 20, 6, 3)
    g.fillRect(22, 8, 4, 2)
  }
  // eyes
  if (f.shades) {
    g.fillStyle = '#060608'
    g.fillRect(5, 12, 22, 5)
    g.fillStyle = '#3a4a5a'
    g.fillRect(7, 13, 4, 1)
    g.fillRect(19, 13, 4, 1)
  } else {
    g.fillStyle = '#f4f2ea'
    g.fillRect(8, 13, 5, 3)
    g.fillRect(19, 13, 5, 3)
    g.fillStyle = '#20140c'
    g.fillRect(10, 13, 2, 3)
    g.fillRect(21, 13, 2, 3)
    if (f.glasses) {
      g.strokeStyle = '#111'
      g.lineWidth = 1
      g.strokeRect(6.5, 11.5, 8, 6)
      g.strokeRect(17.5, 11.5, 8, 6)
      g.fillStyle = '#111'
      g.fillRect(14, 13, 4, 1)
    }
  }
  if (f.brows) {
    g.fillStyle = css(look.hair)
    g.fillRect(7, 10, 7, 2)
    g.fillRect(18, 10, 7, 2)
  }
  // mouth area
  if (f.mask) {
    g.fillStyle = css(f.mask)
    g.fillRect(0, 19, 32, 13)
    g.fillStyle = 'rgba(0,0,0,.25)'
    for (let x = 2; x < 32; x += 5) g.fillRect(x, 22, 2, 2)
  } else {
    if (f.beard) {
      g.fillStyle = css(f.beard)
      g.fillRect(4, 20, 24, 12)
      g.fillRect(2, 14, 3, 10)
      g.fillRect(27, 14, 3, 10)
    }
    if (f.beardShort) {
      g.fillStyle = css(f.beardShort)
      g.globalAlpha = 0.55
      g.fillRect(5, 21, 22, 11)
      g.globalAlpha = 1
    }
    if (f.moustache) {
      g.fillStyle = css(f.moustache)
      g.fillRect(10, 21, 12, 3)
    }
    g.fillStyle = '#6a2a24'
    g.fillRect(12, 25, 8, 2)
    if (f.smirk) g.fillRect(20, 24, 2, 1)
  }
  const t = new THREE.CanvasTexture(c)
  t.magFilter = THREE.NearestFilter
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** One agent from the roster (not Satoshi's VRM: see avatar.js). */
export function makeCharacter(id, team = -1) {
  const look = LOOKS[id] || LOOKS.satoshi
  const mat = wobble(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }))
  const faceMat = wobble(new THREE.MeshBasicMaterial({ map: faceTexture(look), fog: true }))
  const skinMat = wobble(new THREE.MeshBasicMaterial({ color: look.skin, fog: true }))
  const mats = [mat, faceMat, skinMat].map((m) => ({ m, c: m.color.clone() }))
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const W = look.wide || 1

  const part = (parts, parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    if (parts.length) g.add(new THREE.Mesh(boxGeometry(parts), mat))
    parent.add(g)
    return g
  }

  // ---- legs: thigh and shin, so the knees bend
  const leg = (side) => {
    const hip = part([[0.18 * W, 0.46, 0.21, 0, -0.23, 0, look.legs]], body, side * 0.1 * W, 0.92, 0)
    const shin = part(
      [
        [0.16 * W, 0.42, 0.19, 0, -0.21, 0, look.legs],
        [0.18 * W, 0.09, 0.29, 0, -0.44, -0.04, look.shoes],
      ],
      hip,
      0,
      -0.46,
      0,
    )
    return { hip, shin }
  }
  const L = leg(-1)
  const R = leg(1)

  // ---- torso, with each character's kit on it
  const tw = 0.46 * W
  const torsoParts = [
    [tw, 0.6, 0.27, 0, 0.3, 0, look.top],
    [tw + 0.02, 0.08, 0.29, 0, 0.02, 0, 0x151516],
  ]
  if (look.shirt) torsoParts.push([0.15, 0.48, 0.02, 0, 0.33, -0.137, look.shirt])
  if (look.tie) torsoParts.push([0.05, 0.4, 0.025, 0, 0.32, -0.148, look.tie])
  if (look.vest) {
    torsoParts.push([tw + 0.03, 0.5, 0.3, 0, 0.33, 0, look.vest])
    if (look.stripes) torsoParts.push([tw + 0.04, 0.05, 0.31, 0, 0.22, 0, look.stripes], [tw + 0.04, 0.05, 0.31, 0, 0.42, 0, look.stripes])
    if (id === 'runner') torsoParts.push([0.12, 0.1, 0.05, -0.12, 0.25, -0.16, 0x3a4228], [0.12, 0.1, 0.05, 0.12, 0.25, -0.16, 0x3a4228])
  }
  if (look.chain) torsoParts.push([0.2, 0.03, 0.02, 0, 0.5, -0.145, look.chain], [0.03, 0.12, 0.02, 0, 0.43, -0.145, look.chain])
  if (look.badge) torsoParts.push([0.06, 0.07, 0.02, -0.12, 0.44, -0.14, look.badge])
  if (look.radio) torsoParts.push([0.07, 0.1, 0.06, 0.17, 0.55, -0.1, 0x111111])
  if (look.bolt) torsoParts.push([0.08, 0.18, 0.02, 0.03, 0.42, -0.142, look.bolt, 0, 0, ], [0.08, 0.18, 0.02, -0.03, 0.26, -0.142, look.bolt])
  if (look.stripe) torsoParts.push([tw + 0.01, 0.05, 0.28, 0, 0.36, 0, look.stripe])
  if (look.pack) torsoParts.push([0.36, 0.48, 0.2, 0, 0.32, 0.23, look.pack], [0.03, 0.55, 0.03, 0.12, 0.8, 0.27, 0x222222], [0.05, 0.05, 0.05, 0.12, 1.08, 0.27, 0xff3a2a])
  if (look.headphones) torsoParts.push([0.3, 0.05, 0.06, 0, 0.6, 0, look.headphones])
  const torso = part(torsoParts, body, 0, 0.92, 0)

  // ---- head: face texture on the front, hair and hats on top
  const head = new THREE.Group()
  head.position.set(0, 0.62, 0)
  torso.add(head)
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 0.25), [skinMat, skinMat, skinMat, skinMat, skinMat, faceMat])
  headMesh.position.y = 0.15
  head.add(headMesh)
  const hat = []
  const hair = look.hair
  if (look.hat === 'none' || !look.hat) {
    if (look.hairCut === 'messy') hat.push([0.28, 0.09, 0.28, 0, 0.32, 0.01, hair], [0.1, 0.06, 0.08, 0.08, 0.36, -0.06, hair])
    else if (look.hairCut === 'slick') hat.push([0.27, 0.06, 0.28, 0, 0.31, 0.01, hair], [0.27, 0.16, 0.06, 0, 0.22, 0.12, hair])
    else hat.push([0.27, 0.07, 0.27, 0, 0.31, 0.01, hair], [0.27, 0.16, 0.06, 0, 0.22, 0.12, hair])
  } else if (look.hat === 'hardhat') {
    hat.push([0.3, 0.1, 0.3, 0, 0.33, 0, look.hatColor], [0.34, 0.025, 0.36, 0, 0.28, -0.02, look.hatColor], [0.07, 0.05, 0.03, 0, 0.33, -0.16, 0xffffc8])
  } else if (look.hat === 'hood') {
    hat.push([0.31, 0.12, 0.31, 0, 0.32, 0.02, look.hatColor], [0.04, 0.3, 0.31, -0.145, 0.16, 0.02, look.hatColor], [0.04, 0.3, 0.31, 0.145, 0.16, 0.02, look.hatColor], [0.31, 0.3, 0.05, 0, 0.16, 0.15, look.hatColor])
  } else if (look.hat === 'beanie') {
    hat.push([0.28, 0.12, 0.28, 0, 0.33, 0.01, look.hatColor], [0.29, 0.04, 0.29, 0, 0.27, 0.01, 0x1a2630])
  } else if (look.hat === 'cap') {
    hat.push([0.28, 0.08, 0.28, 0, 0.33, 0.01, look.hatColor], [0.22, 0.02, 0.12, 0, 0.29, -0.17, 0x0c0f18], [0.06, 0.05, 0.02, 0, 0.34, -0.145, look.badge || 0xe0b84a])
  } else if (look.hat === 'helmet') {
    hat.push([0.31, 0.16, 0.31, 0, 0.3, 0.01, look.hatColor], [0.27, 0.07, 0.03, 0, 0.18, -0.15, look.visor])
  }
  if (look.headset) hat.push([0.03, 0.12, 0.08, 0.14, 0.17, 0, 0x111111], [0.12, 0.02, 0.02, 0.09, 0.08, -0.12, 0x111111])
  if (hat.length) part(hat, head)

  // ---- arms: upper arm and forearm, both reaching forward to hold the gun
  const arm = (side) => {
    const shoulder = part([[0.14, 0.14, 0.3, 0, 0, -0.15, look.top]], torso, side * (tw / 2 + 0.03), 0.5, 0)
    const fore = part(
      [
        [0.12, 0.12, 0.26, 0, 0, -0.13, look.vest && id !== 'runner' ? look.top : look.top],
        [0.1, 0.1, 0.09, 0, 0, -0.29, look.skin],
      ],
      shoulder,
      0,
      0,
      -0.3,
    )
    return { shoulder, fore }
  }
  const AR = arm(1)
  const AL = arm(-1)
  AL.shoulder.rotation.y = -0.55
  AL.fore.rotation.y = 0.25

  const gunHolder = new THREE.Group()
  gunHolder.position.set(0, 0.02, -0.3)
  AR.fore.add(gunHolder)
  let gunMesh = null
  let gunId = null
  const setWeapon = (w) => {
    if (w === gunId) return
    gunId = w
    if (gunMesh) gunHolder.remove(gunMesh)
    gunMesh = null
    if (w && w !== 'fist') {
      gunMesh = new THREE.Mesh(weaponGeometry(w, { hands: false }), mat)
      gunMesh.scale.setScalar(1.25)
      gunMesh.position.set(0, 0.01, 0.04)
      gunHolder.add(gunMesh)
    }
  }

  // team armband and the key case on the back
  const band = part(team === 0 || team === 1 ? [[0.16, 0.08, 0.16, 0, 0, -0.08, team === 0 ? 0xf7931a : 0x3a8dff]] : [], AL.shoulder)
  void band
  const keyCase = new THREE.Mesh(boxGeometry([[0.36, 0.28, 0.1, 0, 0, 0, 0xffffff], [0.14, 0.04, 0.03, 0, 0.16, 0, 0x222222]]), keyMaterial(0))
  keyCase.position.set(0, 0.32, look.pack ? 0.38 : 0.2)
  keyCase.visible = false
  torso.add(keyCase)

  return {
    root,
    mat,
    pose({ speed = 0, phase = 0, pitch = 0, weapon = 'signer', dead = false, deadT = 0, key = -1, fireKick = 0 }) {
      setWeapon(weapon)
      const k = Math.min(1, speed / 5)
      const swing = Math.sin(phase) * k * 0.7
      L.hip.rotation.x = swing
      R.hip.rotation.x = -swing
      L.shin.rotation.x = Math.max(0, Math.sin(phase + 1.2)) * k * 0.9
      R.shin.rotation.x = Math.max(0, Math.sin(phase + 1.2 + Math.PI)) * k * 0.9
      body.position.y = Math.abs(Math.cos(phase)) * k * 0.045
      const aim = Math.max(-1.1, Math.min(1.1, pitch))
      torso.rotation.x = -aim * 0.15 + fireKick * 0.04
      torso.rotation.y = Math.sin(phase) * k * 0.08
      head.rotation.x = aim * 0.4
      if (weapon === 'fist') {
        AR.shoulder.rotation.x = aim * 0.6 + 0.35 - fireKick * 0.9
        AL.shoulder.rotation.x = aim * 0.6 + 0.35
        AR.fore.rotation.x = 0.9
        AL.fore.rotation.x = 0.9
      } else {
        AR.shoulder.rotation.x = aim * 0.9 + fireKick * 0.25
        AL.shoulder.rotation.x = aim * 0.9
        AR.fore.rotation.x = 0
        AL.fore.rotation.x = 0.1
      }
      if (dead) {
        const t = Math.min(1, deadT / 0.45)
        root.rotation.x = t * (Math.PI / 2) * 0.98
        body.position.y = -t * 0.12
        L.shin.rotation.x = R.shin.rotation.x = t * 0.4
      } else root.rotation.x = 0
      keyCase.visible = key >= 0
      if (key >= 0) keyCase.material = keyMaterial(key)
    },
    setLight(color) {
      for (const { m, c } of mats) m.color.copy(c).multiply(color)
    },
    dispose() {
      root.traverse((o) => o.geometry?.dispose?.())
      faceMat.map.dispose()
      for (const { m } of mats) m.dispose()
    },
  }
}
