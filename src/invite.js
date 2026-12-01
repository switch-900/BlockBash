// Inviting friends: a room code carries the map and mode, so a friend who opens
// the link (or types the code into PRIVATE ROOM) lands in the same match.

import { GAME, MODES, parseRoomCode } from './config.js'
import { MAPS } from './game/maps.js'

// When the game is rendered through the sat receiver on ordinals.com, the page
// only works when opened by the launcher, so invites point at the launcher.
const LAUNCHER = 'https://switch-900.github.io/BlockBash/'

export function inviteUrl(code) {
  const base = /\/r\/sat\//.test(location.pathname) ? LAUNCHER : location.origin + location.pathname
  return `${base}?room=${encodeURIComponent(code)}&intro=0`
}

/** Share the invite however this device can. Resolves to what happened, for a short on-screen note. */
export async function shareInvite(code, map, mode) {
  const c = parseRoomCode(code)
  const where = `${MAPS[c?.map || map]?.name || ''} · ${MODES[c?.mode || mode]?.name || ''}`
  const url = inviteUrl(code)
  const text = `Deathmatch in ${GAME.title}: ${where}. Room code ${code}.`
  try {
    if (navigator.share) {
      await navigator.share({ title: GAME.title, text, url })
      return 'INVITE SENT'
    }
  } catch (err) {
    if (err?.name === 'AbortError') return ''
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    return 'INVITE COPIED'
  } catch {
    return `TELL THEM: ${code}`
  }
}
