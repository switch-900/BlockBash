// The pause gadget: a chunky cold-storage signing device raised into view.
// Mono screen, two buttons on top (press both to confirm), or tap a line.
// Keyboard: arrows + Enter + Esc. Gamepad: d-pad + A + B / Start.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/**
 * api.data()  -> snapshot of the match for the screen
 * api.resume(), api.abort(), api.set(key, value), api.sound(name)
 */
export function createGadget(root, api) {
  const el = document.createElement('div')
  el.id = 'gadget'
  el.className = 'hidden'
  el.innerHTML = `
    <div class="gd" role="dialog" aria-label="Pause">
      <button class="gd-key l" data-g="prev" aria-label="Previous">◀</button>
      <button class="gd-key r" data-g="next" aria-label="Next">▶</button>
      <div class="gd-body">
        <div class="gd-brand"><span class="gd-led"></span>COLD KEY<span class="gd-model">DS-1</span></div>
        <div class="gd-screen"><div class="gd-scr"></div></div>
        <div class="gd-hint">◀ ▶ SCROLL · BOTH = OK · OR TAP A LINE</div>
      </div>
      <div class="gd-usb"></div>
      <div class="gd-thumb l"></div><div class="gd-thumb r"></div>
    </div>`
  root.appendChild(el)
  const scr = el.querySelector('.gd-scr')

  let open = false
  let page = 'main'
  let sel = 0
  let downL = 0
  let downR = 0

  const pages = {
    main: (d) => ({
      title: 'MENU',
      items: [
        ['RESUME', () => close()],
        ['OBJECTIVE', () => go('obj')],
        ['SCORES', () => go('scores')],
        ...(d.room ? [['INVITE A FRIEND', () => api.invite()]] : []),
        [`CONTROLS: ${d.controls.toUpperCase()}`, () => api.set('controls', d.controls === 'classic' ? 'modern' : 'classic')],
        ['OPTIONS', () => go('opts')],
        ['ABORT MISSION', () => go('abort')],
      ],
    }),
    obj: (d) => ({
      title: 'OBJECTIVE',
      text: [d.map, d.mode, d.goal, `TIME ${d.clock}`, d.status, d.net],
      items: [['BACK', () => go('main')]],
    }),
    scores: (d) => ({
      title: d.teams ? `ORANGE ${d.teamScore[0]} · ${d.teamScore[1]} BLUE` : 'SCORES',
      text: d.rows.map((r) => `${r.me ? '>' : ' '}${r.nick.slice(0, 9).padEnd(9)} ${String(r.k).padStart(2)}/${String(r.d).padStart(2)}${d.ctk ? ' ' + r.c : ''}`),
      items: [['BACK', () => go('main')]],
      mono: true,
    }),
    opts: (d) => ({
      title: 'OPTIONS',
      items: [
        [`LOOK SPEED ${d.sens.toFixed(1)}`, () => api.set('sens', d.sens >= 3 ? 0.4 : Math.round((d.sens + 0.2) * 10) / 10)],
        [`AUTO-AIM ${d.aimAssist ? 'ON' : 'OFF'}`, () => api.set('aimAssist', !d.aimAssist)],
        [`AIM BUTTON: ${d.aimToggle ? 'TOGGLE' : 'HOLD'}`, () => api.set('aimToggle', !d.aimToggle)],
        [`INVERT LOOK ${d.invert ? 'ON' : 'OFF'}`, () => api.set('invert', !d.invert)],
        [`MUSIC ${d.music ? 'ON' : 'OFF'}`, () => api.set('music', !d.music)],
        ['BACK', () => go('main')],
      ],
    }),
    abort: () => ({
      title: 'ABORT MISSION?',
      text: ['YOUR SCORE IS LOST.'],
      items: [
        ['NO, GO BACK', () => go('main')],
        ['YES, ABORT', () => api.abort()],
      ],
    }),
  }

  function go(p) {
    page = p
    sel = 0
    api.sound?.('click')
    render()
  }

  function battery(v, cls) {
    const n = Math.ceil(Math.max(0, v) / 25)
    return `<span class="gd-bat ${cls}">${'<b></b>'.repeat(n)}${'<b class="e"></b>'.repeat(4 - n)}</span>`
  }

  function render() {
    if (!open) return
    const d = api.data()
    const P = pages[page](d)
    sel = Math.max(0, Math.min(sel, P.items.length - 1))
    const status = `<div class="gd-status">${battery(d.hp, 'hp')}${battery(d.ar, 'ar')}<span class="gd-clock">${d.clock}</span><span class="gd-net">${d.live ? 'LIVE' : 'PAUSED'}</span></div>`
    const text = (P.text || []).map((t) => `<div class="gd-text${P.mono ? ' mono' : ''}">${esc(t)}</div>`).join('')
    // show a window of four items around the selection
    const start = Math.max(0, Math.min(sel - 1, P.items.length - 4))
    const items = P.items
      .map(([label], i) => (i < start || i >= start + 4 ? '' : `<div class="gd-item${i === sel ? ' sel' : ''}" data-i="${i}">${esc(label)}</div>`))
      .join('')
    const more = P.items.length > 4 ? `<div class="gd-more">${start > 0 ? '▲' : '&nbsp;'} ${start + 4 < P.items.length ? '▼' : ''}</div>` : ''
    scr.innerHTML = `${status}<div class="gd-title">${esc(P.title)}</div>${text}${items}${more}`
  }

  function ok() {
    const P = pages[page](api.data())
    const it = P.items[sel]
    if (!it) return
    api.sound?.('click')
    it[1]()
    render()
  }

  function nav(cmd) {
    if (!open) return
    const P = pages[page](api.data())
    if (cmd === 'prev') (sel = (sel - 1 + P.items.length) % P.items.length), api.sound?.('click')
    else if (cmd === 'next') (sel = (sel + 1) % P.items.length), api.sound?.('click')
    else if (cmd === 'ok') return ok()
    else if (cmd === 'back') return page === 'main' ? close() : go('main')
    render()
  }

  // the two buttons: either scrolls, both together confirm
  for (const b of el.querySelectorAll('[data-g]')) {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const t = performance.now()
      if (b.dataset.g === 'prev') downL = t
      else downR = t
      b.classList.add('on')
      if (Math.abs(downL - downR) < 260) {
        downL = downR = 0
        return ok()
      }
      setTimeout(() => {
        if ((b.dataset.g === 'prev' ? downL : downR) === t) nav(b.dataset.g)
      }, 140)
    })
    const up = () => b.classList.remove('on')
    b.addEventListener('pointerup', up)
    b.addEventListener('pointercancel', up)
  }
  scr.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('.gd-item')
    if (!item) return
    e.preventDefault()
    sel = Number(item.dataset.i)
    ok()
  })
  el.addEventListener('pointerdown', (e) => e.stopPropagation())

  function close() {
    if (!open) return
    open = false
    el.classList.remove('up')
    setTimeout(() => !open && el.classList.add('hidden'), 260)
    api.resume()
  }

  return {
    get isOpen() {
      return open
    },
    open() {
      if (open) return
      open = true
      page = 'main'
      sel = 0
      el.classList.remove('hidden')
      requestAnimationFrame(() => el.classList.add('up'))
      api.sound?.('pickup')
      render()
    },
    close,
    nav,
    refresh: render,
  }
}
