// Weapon rules. Index order is the slot order (1-5 on the keyboard).

export const WEAPONS = [
  { id: 'fist', name: 'FISTS', dmg: 26, rate: 0.42, range: 1.8, melee: true, auto: true, snd: 'punch' },
  { id: 'signer', name: 'SIGNER .32', dmg: 22, rate: 0.28, mag: 8, start: 32, max: 96, spread: 0.007, auto: false, reload: 1.1, snd: 'pistol', kick: 0.6 },
  { id: 'hasher', name: 'HASHER SMG', dmg: 12, rate: 0.085, mag: 32, start: 64, max: 192, spread: 0.032, auto: true, reload: 1.6, snd: 'smg', kick: 0.35, falloff: 22 },
  { id: 'ledger', name: 'LEDGER 12G', dmg: 10, pellets: 8, rate: 0.85, mag: 6, start: 12, max: 36, spread: 0.075, auto: false, reload: 2.0, snd: 'shotgun', kick: 1.4, falloff: 14 },
  { id: 'nonce', name: 'NONCE RIFLE', dmg: 58, rate: 1.05, mag: 5, start: 10, max: 30, spread: 0.0015, hipSpread: 0.03, zoom: 3.2, auto: false, reload: 2.2, snd: 'rifle', kick: 1.6 },
  // sticky proximity mines: thrown, they stick where they land, arm, and go off when an agent comes close
  { id: 'dust', name: 'DUST MINE', throw: true, rate: 0.7, mag: 10, start: 3, max: 10, auto: false, snd: 'throw', kick: 0.8 },
]
export const MINE = { slot: 5, give: 3, armMs: 1000, trigger: 2.1, radius: 4.6, dmg: 160, speed: 11, perOwner: 12 }

export const PICKUP_WEAPON = { smg: 2, shotgun: 3, rifle: 4 }
export const PICKUP_RESPAWN = { smg: 18, shotgun: 20, rifle: 25, armor: 30, ammo: 15, mines: 25 }
export const HEADSHOT = 2

/** A fresh loadout: fists and the pistol. */
export function loadout() {
  return {
    owned: [true, true, false, false, false, false],
    mag: WEAPONS.map((w) => (w.throw ? 0 : w.mag ?? 0)),
    reserve: WEAPONS.map((w, i) => (i === 1 ? w.start - w.mag : 0)),
  }
}

/** Give a weapon (or just ammo for it). Returns true when anything changed. */
export function giveWeapon(l, i) {
  const w = WEAPONS[i]
  const had = l.owned[i]
  if (had && l.reserve[i] >= w.max) return false
  if (!had) {
    l.owned[i] = true
    l.mag[i] = w.mag
    l.reserve[i] = Math.min(w.max, w.start - w.mag)
  } else l.reserve[i] = Math.min(w.max, l.reserve[i] + w.mag * 2)
  return true
}

/** Mines are carried as a count in the mag slot, no reserve. */
export function giveMines(l, n = MINE.give) {
  const i = MINE.slot
  if (l.owned[i] && l.mag[i] >= WEAPONS[i].max) return false
  l.owned[i] = true
  l.mag[i] = Math.min(WEAPONS[i].max, l.mag[i] + n)
  return true
}

export function giveAmmo(l) {
  let any = false
  for (let i = 1; i < WEAPONS.length; i++) {
    if (!l.owned[i] || WEAPONS[i].throw) continue
    const w = WEAPONS[i]
    if (l.reserve[i] < w.max) (l.reserve[i] = Math.min(w.max, l.reserve[i] + w.mag * 2)), (any = true)
  }
  return any
}

export function bestWeapon(l) {
  for (const i of [2, 3, 4, 1]) if (l.owned[i] && l.mag[i] + l.reserve[i] > 0) return i
  return 0
}
