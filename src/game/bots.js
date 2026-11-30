// Bot agents that fill the room while you are alone in it. They see, aim with
// some error, path over the level's nav graph, collect weapons and armour,
// and play the objective in Capture the Key. They never walk off a roof.

import { EYE, STEP, RADIUS } from './level.js'
import { WEAPONS } from './weapons.js'
import { angleDiff, dist3, now, seeded } from './util.js'

export function makeBrain(id, skill) {
  return {
    rand: seeded('bot:' + id + ':' + Math.random()),
    skill, // 0..1
    target: null,
    lastSeen: null,
    visible: false,
    reactAt: 0,
    nextSense: 0,
    nextPlan: 0,
    path: null,
    pathI: 0,
    goal: null,
    strafe: 1,
    strafeUntil: 0,
    aimErrX: 0,
    aimErrY: 0,
    errUntil: 0,
    hurtBy: null,
    stuckAt: 0,
    stuckPos: null,
    role: 0,
  }
}

/**
 * One fixed step of thinking for bot actor `a`. G is the game:
 *   { level, enemiesOf(a), friendsOf(a), modeId, keys, bases, picks, setWeapon(a, i) }
 * Sets a.wish = { x, z } (m/s) and a.wantFire, and turns a.yaw / a.pitch.
 */
export function think(G, a, dt) {
  const B = a.bot
  const t = now()
  const pos = a.body
  a.wantFire = false
  a.wish = a.wish || { x: 0, z: 0 }
  a.wish.x = a.wish.z = 0
  if (!a.alive) return

  // ---- senses
  if (t > B.nextSense) {
    B.nextSense = t + 140
    let best = null
    let bd = Infinity
    const eye = { x: pos.x, y: pos.y + EYE, z: pos.z }
    for (const e of G.enemiesOf(a)) {
      if (!e.alive) continue
      if (t < (e.protectUntil || 0) + 800) continue // leave anyone who has just spawned alone
      const d = dist3(pos, e.body)
      if (d > 48) continue
      const toYaw = Math.atan2(-(e.body.x - pos.x), -(e.body.z - pos.z))
      const inView = Math.abs(angleDiff(a.yaw, toYaw)) < 1.25 || d < 5 || B.hurtBy === e.id
      if (!inView) continue
      if (!G.level.los(eye, { x: e.body.x, y: e.body.y + 1.3, z: e.body.z })) continue
      const score = d - (B.target === e ? 6 : 0)
      if (score < bd) (bd = score), (best = e)
    }
    if (best && best !== B.target) B.reactAt = t + 650 + (1 - B.skill) * 900
    if (best) {
      B.target = best
      B.lastSeen = { x: best.body.x, y: best.body.y, z: best.body.z, t }
    } else if (B.target && (!B.target.alive || t - (B.lastSeen?.t || 0) > 3000)) B.target = null
    B.visible = !!best
  }

  // ---- weapon for the range
  if (B.target && B.visible) {
    const d = dist3(pos, B.target.body)
    const has = (i) => a.load.owned[i] && a.load.mag[i] + a.load.reserve[i] > 0
    let want = has(2) ? 2 : has(1) ? 1 : 0
    if (d < 8 && has(3)) want = 3
    else if (d > 18 && has(4)) want = 4
    if (d < 2.2 && !has(3) && !has(2)) want = has(1) ? 1 : 0
    if (want !== a.wi) G.setWeapon(a, want)
  }

  // ---- goals and paths
  if (t > B.nextPlan || !B.path) {
    B.nextPlan = t + 1100 + B.rand() * 600
    const goal = chooseGoal(G, a)
    if (goal) {
      const p = G.level.path(pos, goal)
      if (p && p.length) {
        B.path = p
        B.pathI = 0
        B.goal = goal
      } else B.path = null
    }
  }

  let speed = 5.6
  let mx = 0
  let mz = 0
  if (B.path && B.pathI < B.path.length) {
    let n = B.path[B.pathI]
    if (Math.hypot(n.x - pos.x, n.z - pos.z) < 0.7 && Math.abs(n.y - pos.y) < 1.2) {
      B.pathI++
      n = B.path[B.pathI]
    }
    if (n) {
      const dx = n.x - pos.x
      const dz = n.z - pos.z
      const d = Math.hypot(dx, dz) || 1
      mx = dx / d
      mz = dz / d
    }
  }

  // ---- fighting: face the target, strafe, shoot
  if (B.target && B.visible) {
    const e = B.target.body
    const dx = e.x - pos.x
    const dz = e.z - pos.z
    const d = Math.hypot(dx, dz) || 1
    if (t > B.errUntil) {
      const err = 0.04 + (1 - B.skill) * 0.18 + Math.min(0.08, (B.target.speed || 0) * 0.008)
      B.aimErrX = (B.rand() - 0.5) * err * 2
      B.aimErrY = (B.rand() - 0.5) * err
      B.errUntil = t + 250 + B.rand() * 300
    }
    const wantYaw = Math.atan2(-dx, -dz) + B.aimErrX
    const wantPitch = Math.atan2(e.y + 1.25 - (pos.y + EYE), d) + B.aimErrY
    turn(a, wantYaw, wantPitch, dt, 2.2 + B.skill * 4)
    const w = WEAPONS[a.wi]
    const err = Math.abs(angleDiff(a.yaw, wantYaw - B.aimErrX))
    if (t > B.reactAt && err < (w.melee ? 0.5 : 0.06 + 0.4 / d)) a.wantFire = true
    // strafe across the line of fire, close in or back off for the weapon
    if (t > B.strafeUntil) (B.strafe = B.rand() > 0.5 ? 1 : -1), (B.strafeUntil = t + 500 + B.rand() * 900)
    const sx = -dz / d
    const sz = dx / d
    const ideal = w.melee ? 1 : w.id === 'ledger' ? 4 : w.id === 'nonce' ? 20 : 10
    const push = d > ideal + 3 ? 0.7 : d < ideal - 3 ? -0.6 : 0
    const objective = G.modeId === 'ctk' && (a.carrying >= 0 || B.role === 0)
    if (!objective || !mx) {
      mx = sx * B.strafe * 0.8 + (dx / d) * push
      mz = sz * B.strafe * 0.8 + (dz / d) * push
    } else {
      mx = mx * 0.8 + sx * B.strafe * 0.4
      mz = mz * 0.8 + sz * B.strafe * 0.4
    }
    speed = 5
  } else if (mx || mz) {
    turn(a, Math.atan2(-mx, -mz), 0, dt, 5)
  } else if (B.lastSeen) {
    turn(a, Math.atan2(-(B.lastSeen.x - pos.x), -(B.lastSeen.z - pos.z)), 0, dt, 3)
  }

  // ---- never step off a ledge more than a short drop
  const len = Math.hypot(mx, mz)
  if (len > 0) {
    mx /= Math.max(1, len)
    mz /= Math.max(1, len)
    const ahead = 0.6
    const g = G.level.groundUnder(pos.x + mx * ahead, pos.z + mz * ahead, RADIUS, pos.y + STEP)
    if (g < pos.y - 1.4) (mx = 0), (mz = 0), (B.path = null)
  }
  a.wish.x = mx * speed
  a.wish.z = mz * speed

  // ---- unstick
  if (!B.stuckPos || t - B.stuckAt > 1600) {
    if (B.stuckPos && Math.hypot(B.stuckPos.x - pos.x, B.stuckPos.z - pos.z) < 0.4 && (mx || mz) && !B.visible) {
      B.path = null
      B.goal = null
      B.nextPlan = 0
      B.forceRoam = true
    }
    B.stuckPos = { x: pos.x, z: pos.z }
    B.stuckAt = t
  }
}

function turn(a, yaw, pitch, dt, rate) {
  const d = angleDiff(a.yaw, yaw)
  const step = rate * dt
  a.yaw += Math.abs(d) < step ? d : Math.sign(d) * step
  const dp = pitch - a.pitch
  a.pitch += Math.abs(dp) < step ? dp : Math.sign(dp) * step
}

function chooseGoal(G, a) {
  const B = a.bot
  if (B.forceRoam) {
    B.forceRoam = false
    return G.level.randomNode(B.rand)
  }
  if (G.modeId === 'ctk') {
    const mine = G.keys[a.team]
    const theirs = G.keys[1 - a.team]
    if (a.carrying >= 0) return G.bases[a.team]
    if (mine.state === 'dropped') return mine
    if (mine.state === 'carried') {
      const thief = G.actorById(mine.by)
      if (thief) return thief.body
    }
    if (B.role === 0 && !(theirs.state === 'carried' && G.teamOf(theirs.by) === a.team)) return theirs.state === 'carried' ? null : theirs
    // defenders loiter near home
    const base = G.bases[a.team]
    const n = G.level.randomNode(B.rand)
    if (n && Math.hypot(n.x - base.x, n.z - base.z) < 12) return n
    return base
  }
  if (B.target && B.lastSeen) return B.lastSeen
  // wants a better gun or armour
  const l = a.load
  const needGun = !l.owned[2] && !l.owned[3] && !l.owned[4]
  let best = null
  let bd = Infinity
  for (const p of G.picks) {
    if (t() < p.readyAt) continue
    const useful = (p.kind === 'armor' && a.armor < 60) || (needGun && (p.kind === 'smg' || p.kind === 'shotgun' || p.kind === 'rifle'))
    if (!useful) continue
    const d = Math.hypot(p.x - a.body.x, p.z - a.body.z)
    if (d < bd) (bd = d), (best = p)
  }
  if (best && bd < 30) return best
  return G.level.randomNode(B.rand)
}
const t = now
