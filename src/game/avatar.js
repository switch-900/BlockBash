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

  const H = vrm.humanoid
  const mixer = new THREE.AnimationMixer(vrm.scene)
  const clips = {}
  for (const [name, anim] of Object.entries(kit.anims)) clips[name] = kit.animMod.createVRMAnimationClip(anim, vrm)
  const node = (name) => H.getNormalizedBoneNode(name)
  const hipsName = node('hips')?.name

  // Whole-body clips only, each played exactly as it was made: no mixing of a
  // legs clip with a different upper-body clip, which bent him in odd ways.
  // The game moves the body, so any drift in the hips is pinned to the start.
  const pin = (clip) => {
    if (!clip) return null
    const tracks = clip.tracks.map((t) => {
      if (!hipsName || t.name !== hipsName + '.position') return t
      const t2 = t.clone()
      const v = t2.values
      for (let k = 3; k < v.length; k += 3) (v[k] = v[0]), (v[k + 2] = v[2])
      return t2
    })
    return new THREE.AnimationClip(clip.name, clip.duration, tracks)
  }
  const act = (clip, once = false) => {
    if (!clip) return null
    const a = mixer.clipAction(pin(clip))
    if (once) (a.setLoop(THREE.LoopOnce, 1), (a.clampWhenFinished = true))
    return a
  }
  const base = clips.idleGun || clips.idle
  const A = {
    idle: act(base),
    walk: act(clips.walk) || act(base),
    run: act(clips.run || clips.walk) || act(base),
    shoot: act(clips.attackGun, true),
    punch: act(clips.attack || clips.attackGun, true),
    reload: act(clips.reloadGun, true),
    death: act(clips.death, true),
  }
  let cur = A.idle
  cur.play()
  const go = (to, fadeS = 0.2) => {
    if (!to || to === cur) return
    to.reset().setEffectiveWeight(1).play()
    cur.crossFadeTo(to, fadeS, false)
    cur = to
  }

  // the gun sits in the right hand and points where the player aims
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

  let dead = false
  let lastShot = 0
  let wasReloading = false
  let gait = 0 // 0 standing, 1 walking, 2 running, with hysteresis so it does not flicker
  let speedSm = 0

  return {
    root,
    vrm,
    pose({ speed = 0, pitch = 0, weapon = 'signer', dead: isDead = false, key = -1, shotAt = 0, reloading = false, dt = 0.016 }) {
      if (isDead && !dead) {
        dead = true
        go(A.death || A.idle, 0.12)
        gun.visible = false
      } else if (!isDead && dead) {
        dead = false
        mixer.stopAllAction()
        cur = A.idle
        cur.reset().play()
        gun.visible = true
        gait = 0
      }
      if (!dead) {
        speedSm += (speed - speedSm) * Math.min(1, dt * 6)
        if (gait === 0 && speedSm > 1.1) gait = 1
        else if (gait === 1 && speedSm < 0.5) gait = 0
        if (gait === 1 && speedSm > 4.6) gait = 2
        else if (gait === 2 && speedSm < 3.8) gait = 1
        const melee = weapon === 'fist'
        const busy = (cur === A.shoot || cur === A.punch || cur === A.reload) && cur.isRunning()
        if (shotAt > lastShot) {
          lastShot = shotAt
          // a shot only plays its clip when standing; on the move the legs keep going
          if (gait === 0) go(melee ? A.punch : A.shoot, 0.06)
        } else if (reloading && !wasReloading && gait === 0 && !melee) go(A.reload, 0.12)
        else if (!busy) go(gait === 2 ? A.run : gait === 1 ? A.walk : A.idle, 0.25)
        else if (gait > 0) go(gait === 2 ? A.run : A.walk, 0.2)
        if (cur === A.run) cur.timeScale = Math.max(0.8, Math.min(1.3, speedSm / 6))
        else if (cur === A.walk) cur.timeScale = Math.max(0.8, Math.min(1.4, speedSm / 2.5))
        wasReloading = reloading
      }
      mixer.update(dt)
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
