// The Satoshi avatar (VRM 1.0, inscribed) as the body of every other player
// and bot. Legs play walk / run, the upper body plays the gun clips, and the
// spine leans with the aim. Everything loads from chain through the stack.

import * as THREE from 'three'
import * as libs from '../stack/libs.js'
import vrmUrl from 'ord-url:satoshi-vrm'
import idleUrl from 'ord-url:vrma-idle'
import idleGunUrl from 'ord-url:vrma-idle-gun'
import walkUrl from 'ord-url:vrma-walk'
import runUrl from 'ord-url:vrma-run'
import attackGunUrl from 'ord-url:vrma-attack-gun'
import reloadGunUrl from 'ord-url:vrma-reload-gun'
import attackUrl from 'ord-url:vrma-attack'
import deathUrl from 'ord-url:vrma-death'
import { boxGeometry, keyMaterial, weaponGeometry } from './models.js'

export const AVATAR = {
  vrm: vrmUrl,
  anims: { idle: idleUrl, idleGun: idleGunUrl, walk: walkUrl, run: runUrl, attackGun: attackGunUrl, reloadGun: reloadGunUrl, attack: attackUrl, death: deathUrl },
}

const LOWER = new Set(['hips', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes'])
const HEIGHT = 1.78

let kitPromise = null

/** Load the loader, the avatar's bytes and every animation, once. Rejects if the avatar cannot be read. */
export function loadAvatarKit(urls = AVATAR) {
  kitPromise ??= (async () => {
    const [mod, vrmMod, animMod] = await Promise.all([libs.gltf(), libs.vrm(), libs.vrmAnimation()])
    const Loader = mod.GLTFLoader || mod.default?.GLTFLoader
    const loader = new Loader()
    const Draco = mod.DRACOLoader || mod.default?.DRACOLoader
    if (Draco && loader.setDRACOLoader) loader.setDRACOLoader(new Draco())
    if (mod.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(mod.MeshoptDecoder)
    loader.register((p) => new vrmMod.VRMLoaderPlugin(p))
    loader.register((p) => new animMod.VRMAnimationLoaderPlugin(p))
    const res = await fetch(urls.vrm)
    if (!res.ok) throw new Error(`avatar -> ${res.status}`)
    const buf = await res.arrayBuffer()
    const anims = {}
    await Promise.all(
      Object.entries(urls.anims).map(async ([name, url]) => {
        try {
          const g = await loader.loadAsync(url)
          if (g.userData.vrmAnimations?.[0]) anims[name] = g.userData.vrmAnimations[0]
        } catch (err) {
          console.warn('[avatar] animation', name, err?.message || err)
        }
      }),
    )
    if (!anims.idleGun) anims.idleGun = anims.idle
    if (!anims.idleGun) throw new Error('no idle animation could be read')
    return { loader, buf, anims, vrmMod, animMod }
  })().catch((err) => {
    kitPromise = null
    throw err
  })
  return kitPromise
}

/** Split a clip into the tracks for the legs (with the hips held in place) or for everything above them. */
function part(clip, bones, lower) {
  const tracks = []
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.')
    const bone = bones.get(node)
    if (!bone) continue
    if (LOWER.has(bone) !== lower) continue
    if (bone === 'hips' && prop === 'position') {
      // keep the bounce, drop any drift: the game moves the body
      const t2 = t.clone()
      const v = t2.values
      for (let i = 3; i < v.length; i += 3) (v[i] = v[0]), (v[i + 2] = v[2])
      tracks.push(t2)
    } else tracks.push(t)
  }
  return new THREE.AnimationClip(clip.name + (lower ? ':legs' : ':upper'), clip.duration, tracks)
}

/** One Satoshi for one player. Same interface as makeAgent() in models.js. */
export async function makeVrmAgent(kit, team) {
  const gltf = await kit.loader.parseAsync(kit.buf.slice(0), '')
  const vrm = gltf.userData.vrm
  if (!vrm) throw new Error('not a VRM')
  const U = kit.vrmMod.VRMUtils
  U.rotateVRM0?.(vrm)
  U.removeUnnecessaryVertices?.(vrm.scene)
  U.combineSkeletons?.(vrm.scene)
  vrm.scene.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(vrm.scene)
  const h = box.max.y - box.min.y
  const s = h > 0.3 && h < 5 ? HEIGHT / h : 1

  const root = new THREE.Group()
  const inner = new THREE.Group()
  inner.rotation.y = Math.PI // VRM 1.0 faces +z; the game's forward is -z
  inner.scale.setScalar(s)
  inner.position.y = -box.min.y * s
  inner.add(vrm.scene)
  root.add(inner)

  const mats = []
  vrm.scene.traverse((o) => {
    o.frustumCulled = false
    for (const m of [].concat(o.material || [])) if (m.color && !mats.some((x) => x.m === m)) mats.push({ m, c: m.color.clone() })
  })

  // bones by node name, and which ones the clips drive
  const H = vrm.humanoid
  const bones = new Map()
  for (const name of Object.keys(H.humanBones || {})) {
    const n = H.getNormalizedBoneNode(name)
    if (n) bones.set(n.name, name)
  }
  const node = (name) => H.getNormalizedBoneNode(name)
  const mixer = new THREE.AnimationMixer(vrm.scene)
  const clips = {}
  for (const [name, anim] of Object.entries(kit.anims)) clips[name] = kit.animMod.createVRMAnimationClip(anim, vrm)
  const act = (clip, once = false) => {
    if (!clip) return null
    const a = mixer.clipAction(clip)
    if (once) (a.setLoop(THREE.LoopOnce, 1), (a.clampWhenFinished = true))
    return a
  }
  const base = clips.idleGun
  const legs = {
    idle: act(part(base, bones, true)),
    walk: act(part(clips.walk || base, bones, true)),
    run: act(part(clips.run || clips.walk || base, bones, true)),
  }
  const upper = {
    idle: act(part(base, bones, false)),
    shoot: act(part(clips.attackGun || base, bones, false), true),
    reload: act(part(clips.reloadGun || base, bones, false), true),
    punch: act(part(clips.attack || clips.attackGun || base, bones, false), true),
  }
  const death = act(clips.death, true)
  const driven = new Set()
  for (const c of [base, clips.attackGun].filter(Boolean)) for (const t of c.tracks) driven.add(t.name.split('.')[0])

  let leg = legs.idle
  let up = upper.idle
  leg.play()
  up.play()
  const fade = (from, to, d) => {
    if (from === to) return to
    to.reset().setEffectiveWeight(1).play()
    from.crossFadeTo(to, d, false)
    return to
  }
  let dead = false
  let lastShot = 0
  let wasReloading = false

  // the gun follows the right hand but always points where the player aims
  const gun = new THREE.Group()
  root.add(gun)
  const gunMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })
  let gunId = null
  let gunMesh = null
  const hand = node('rightHand')
  const handPos = new THREE.Vector3()

  // team armband and the key case on the back
  const unit = 1 / s
  const band = new THREE.Mesh(boxGeometry([[0.1 * unit, 0.12 * unit, 0.12 * unit, 0.12 * unit, 0, 0, 0xffffff]]), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }))
  node('leftUpperArm')?.add(band)
  band.visible = team === 0 || team === 1
  if (band.visible) band.material.color.set(team === 0 ? 0xf7931a : 0x3a8dff)
  const keyCase = new THREE.Mesh(boxGeometry([[0.36 * unit, 0.28 * unit, 0.1 * unit, 0, 0, -0.17 * unit, 0xffffff]]), keyMaterial(0))
  keyCase.visible = false
  ;(node('upperChest') || node('chest') || node('spine'))?.add(keyCase)

  const lean = new THREE.Quaternion()
  const X = new THREE.Vector3(1, 0, 0)

  // The legs and the upper body play different clips, and each clip tilts the
  // hips its own way. Left alone, a run clip's forward hip lean stacks on top of
  // the gun stance's spine and the body folds at the waist. So each frame the
  // spine is turned by (legs' hips)^-1 x (upper clip's hips): the torso keeps the
  // posture its own clip was made with, whatever the legs are doing.
  const hipsNode = node('hips')
  const spineNode = node('spine')
  const hipsInterp = new Map()
  const src = [
    [upper.idle, base],
    [upper.shoot, clips.attackGun || base],
    [upper.reload, clips.reloadGun || base],
    [upper.punch, clips.attack || clips.attackGun || base],
  ]
  for (const [a, c] of src) {
    const tr = hipsNode && c?.tracks.find((t) => t.name === hipsNode.name + '.quaternion')
    if (a && tr) hipsInterp.set(a, tr.createInterpolant())
  }
  const qU = new THREE.Quaternion()
  const qFix = new THREE.Quaternion()
  function keepTorsoPosture() {
    const ip = hipsInterp.get(up)
    if (!ip || !spineNode) return
    const v = ip.evaluate(up.time)
    qU.set(v[0], v[1], v[2], v[3])
    qFix.copy(hipsNode.quaternion).invert().multiply(qU)
    spineNode.quaternion.premultiply(qFix)
  }

  return {
    root,
    vrm,
    debug: { mixer, legs, upper, clips, bones },
    pose({ speed = 0, pitch = 0, weapon = 'signer', dead: isDead = false, key = -1, shotAt = 0, reloading = false, dt = 0.016 }) {
      if (isDead && !dead) {
        dead = true
        mixer.stopAllAction()
        if (death) death.reset().play()
        gun.visible = false
      } else if (!isDead && dead) {
        dead = false
        mixer.stopAllAction()
        leg = legs.idle
        up = upper.idle
        leg.reset().play()
        up.reset().play()
        gun.visible = true
      }
      if (!dead) {
        const want = speed > 4.2 ? legs.run : speed > 0.6 ? legs.walk : legs.idle // legs.idle is the gun idle's own legs
        leg = fade(leg, want, 0.18)
        if (leg === legs.run) leg.timeScale = Math.max(0.7, speed / 6)
        else if (leg === legs.walk) leg.timeScale = Math.max(0.7, speed / 3)
        const melee = weapon === 'fist'
        if (shotAt > lastShot) {
          lastShot = shotAt
          const shot = melee ? upper.punch : upper.shoot
          if (up !== shot || shot.time > shot.getClip().duration * 0.5) up = fade(up, shot, 0.06)
        } else if (reloading && !wasReloading && !melee) up = fade(up, upper.reload, 0.12)
        else if ((up === upper.shoot || up === upper.punch || up === upper.reload) && !up.isRunning() && !(up === upper.reload && reloading)) up = fade(up, upper.idle, 0.2)
        wasReloading = reloading
      }
      mixer.update(dt)
      if (!dead) keepTorsoPosture()
      if (!dead) {
        // lean the spine with the aim (the model faces +z inside, so up is a negative x turn)
        const a = clamp(pitch, -1.1, 1.1) * -0.3
        for (const b of ['spine', 'chest']) {
          const n = node(b)
          if (!n) continue
          if (!driven.has(n.name)) n.quaternion.identity()
          n.quaternion.multiply(lean.setFromAxisAngle(X, a))
        }
      }
      vrm.update(dt)
      // weapon in hand
      if (weapon !== gunId) {
        gunId = weapon
        if (gunMesh) gun.remove(gunMesh)
        gunMesh = null
        if (weapon && weapon !== 'fist') {
          gunMesh = new THREE.Mesh(weaponGeometry(weapon, { hands: false }), gunMat)
          gunMesh.scale.setScalar(1.25)
          gun.add(gunMesh)
        }
      }
      if (gunMesh && hand && !dead) {
        root.updateMatrixWorld(true)
        hand.getWorldPosition(handPos)
        root.worldToLocal(handPos)
        gun.position.copy(handPos)
        gun.rotation.set(pitch, 0, 0)
      }
      keyCase.visible = key >= 0
      if (key >= 0) keyCase.material = keyMaterial(key)
    },
    setLight(color) {
      for (const { m, c } of mats) m.color.copy(c).multiply(color)
      gunMat.color.copy(color)
    },
    dispose() {
      mixer.stopAllAction()
      kit.vrmMod.VRMUtils.deepDispose?.(vrm.scene)
      gunMat.dispose()
    },
  }
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
