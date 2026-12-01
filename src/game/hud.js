// The on-screen display: health and armour, ammo, score line, kill feed,
// messages, hit markers, the scoreboard. Plain DOM, written only on change.

import { TEAMS } from '../config.js'

const $ = (id) => document.getElementById(id)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function createHud() {
  const el = {
    hud: $('hud'),
    top: $('top'),
    feed: $('feed'),
    msg: $('msg'),
    name: $('name'),
    hp: $('hp'),
    ar: $('ar'),
    ammoN: $('ammo').querySelector('.n'),
    ammoW: $('ammo').querySelector('.w'),
    keys: $('keys'),
    board: $('board'),
    cross: $('cross'),
    hitm: $('hitm'),
    dmg: $('dmg'),
    dir: $('dir'),
    scope: $('scope'),
    dead: $('dead'),
    net: $('net'),
  }
  for (const bar of [el.hp, el.ar]) bar.innerHTML = '<b></b>'.repeat(10)
  const memo = new Map()
  const set = (k, node, html) => {
    if (memo.get(k) === html) return
    memo.set(k, html)
    node.innerHTML = html
  }
  const feed = []
  let msgUntil = 0
  let activeAt = 0 // last time you fought: the HUD fades out a few seconds later
  let lastHp = 100
  let lastAr = 0
  const bars = $('bars')
  const ammoBox = $('ammo')
  let cx = 9
  let cy = 9
  let hitT = 0
  let dmgT = 0
  let dirT = 0

  const bar = (node, v, k) => {
    const n = Math.ceil(v / 10)
    if (memo.get(k) === n) return
    memo.set(k, n)
    node.querySelectorAll('b').forEach((b, i) => b.classList.toggle('f', i < n))
    if (k === 'hp') node.classList.toggle('low', v <= 30)
  }

  return {
    show(v) {
      el.hud.classList.toggle('hidden', !v)
    },
    vitals(hp, armor) {
      if (hp !== lastHp || armor !== lastAr) activeAt = performance.now()
      lastHp = hp
      lastAr = armor
      bar(el.hp, hp, 'hp')
      bar(el.ar, armor, 'ar')
    },
    /** Ammo as a row of rounds: full ones bright, spent ones dim, then the reserve. */
    ammo(weapon, mag, reserve, reloading) {
      if (weapon.melee) {
        set('ammoN', el.ammoN, '')
      } else {
        const cap = weapon.throw ? Math.max(mag, 3) : weapon.mag
        const k = `${weapon.id}:${mag}:${reserve}:${reloading}`
        if (memo.get('ammoK') !== k) {
          memo.set('ammoK', k)
          const rounds = Array.from({ length: cap }, (_, i) => `<i class="${i < mag && !reloading ? 'f' : ''}"></i>`).join('')
          el.ammoN.innerHTML = `<div class="rounds r-${weapon.id}">${rounds}</div><div class="res">${weapon.throw ? '' : reloading ? 'RELOADING' : reserve}</div>`
        }
      }
      set('ammoW', el.ammoW, esc(weapon.name))
      if (memo.get('wpn') !== weapon.id) (memo.set('wpn', weapon.id), (activeAt = performance.now()))
      if (reloading) activeAt = performance.now()
    },
    /** Something happened (you fired, got hit, picked up): bring the HUD back. */
    activity() {
      activeAt = performance.now()
    },
    /** The crosshair, in screen fractions; it roams in classic aim mode. */
    crosshair(x, y, aiming) {
      if (Math.abs(x - cx) + Math.abs(y - cy) < 0.002) return
      cx = x
      cy = y
      el.cross.style.left = `${50 + x * 50}%`
      el.cross.style.top = `${50 - y * 50}%`
      el.hitm.style.left = el.cross.style.left
      el.hitm.style.top = el.cross.style.top
      el.cross.classList.toggle('aim', !!aiming)
    },
    top(html) {
      set('top', el.top, html)
    },
    net(text) {
      set('net', el.net, esc(text))
    },
    keys(html) {
      set('keys', el.keys, html)
    },
    kill(killer, victim, weapon, head, colors) {
      const k = killer ? `<span style="color:${colors.k}">${esc(killer)}</span> ` : ''
      const w = `<span style="opacity:.7">[${esc(weapon)}${head ? ' HEAD' : ''}]</span>`
      feed.unshift({ html: `${k}${w} <span style="color:${colors.v}">${esc(victim)}</span>`, at: performance.now() })
      feed.length = Math.min(feed.length, 5)
    },
    /** A plain line in the feed: who joined, who left. */
    note(text) {
      feed.unshift({ html: `<span style="color:#9fd4ff">${esc(text)}</span>`, at: performance.now() })
      feed.length = Math.min(feed.length, 5)
    },
    message(html, ms = 2500) {
      set('msg', el.msg, html)
      msgUntil = performance.now() + ms
    },
    target(name, color) {
      set('name', el.name, name ? `<span style="color:${color}">${esc(name)}</span>` : '')
      el.cross.classList.toggle('on', !!name)
    },
    hit(head) {
      hitT = performance.now()
      el.hitm.classList.add('on')
      el.hitm.classList.toggle('head', !!head)
    },
    hurt(angle) {
      dmgT = performance.now()
      activeAt = dmgT
      el.dmg.classList.add('on')
      if (angle != null) {
        dirT = dmgT
        el.dir.style.transform = `translate(-50%,-50%) rotate(${angle}rad)`
        el.dir.classList.add('on')
      }
    },
    scope(on) {
      el.scope.classList.toggle('hidden', !on)
      el.cross.classList.toggle('hidden', on)
    },
    dead(on) {
      el.dead.classList.toggle('hidden', !on)
    },
    board(show, html) {
      el.board.classList.toggle('hidden', !show)
      if (show) set('board', el.board, html)
    },
    tick() {
      const t = performance.now()
      set('feed', el.feed, feed.filter((f) => t - f.at < 6000).map((f) => `<div>${f.html}</div>`).join(''))
      if (msgUntil && t > msgUntil) (msgUntil = 0), set('msg', el.msg, '')
      if (hitT && t - hitT > 90) (hitT = 0), el.hitm.classList.remove('on')
      if (dmgT && t - dmgT > 60) (dmgT = 0), el.dmg.classList.remove('on')
      if (dirT && t - dirT > 80) (dirT = 0), el.dir.classList.remove('on')
      const awake = t - activeAt < 3500
      bars.classList.toggle('idle', !awake && lastHp > 30)
      ammoBox.classList.toggle('idle', !awake)
    },
  }
}

/** Scoreboard markup. rows: [{ id, nick, team, k, d, c }] */
export function boardHtml(title, rows, mode, myId, teamScore) {
  const teams = mode.teams
  rows = [...rows].sort((a, b) => (teams ? a.team - b.team : 0) || (mode.id === 'ctk' ? b.c - a.c : 0) || b.k - a.k || a.d - b.d)
  const head = `<tr><th>AGENT</th>${mode.id === 'ctk' ? '<th>CAPS</th>' : ''}<th>KILLS</th><th>DEATHS</th></tr>`
  const body = rows
    .map((r) => {
      const c = teams && r.team >= 0 ? TEAMS[r.team].css : '#e9e4d6'
      return `<tr class="${r.id === myId ? 'me' : ''}" style="color:${c}"><td>${esc(r.nick)}${r.bot ? ' <span style="opacity:.5">BOT</span>' : ''}</td>${mode.id === 'ctk' ? `<td>${r.c}</td>` : ''}<td>${r.k}</td><td>${r.d}</td></tr>`
    })
    .join('')
  const ts = teams
    ? `<div style="text-align:center;margin-bottom:10px"><span style="color:${TEAMS[0].css}">${TEAMS[0].name} ${teamScore[0]}</span> &nbsp;—&nbsp; <span style="color:${TEAMS[1].css}">${teamScore[1]} ${TEAMS[1].name}</span></div>`
    : ''
  return `<h2>${esc(title)}</h2>${ts}<table>${head}${body}</table>`
}
