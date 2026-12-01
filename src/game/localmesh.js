// A stand-in for Lumamesh that links tabs of the same browser over a
// BroadcastChannel. Only used with ?mesh=local, to test multiplayer without
// the relay. It has the parts of the Lumamesh room API that joinRoom() uses.

export function localMesh() {
  return {
    async connect() {
      // tests can hold the stand-in relay down to exercise reconnecting
      if (globalThis.__meshDown) throw new Error('local mesh down (test)')
      const channels = []
      return {
        close() {
          for (const c of channels) c.close()
        },
        async joinRoom(roomId, { nick } = {}) {
          const id = 'tab_' + Math.random().toString(36).slice(2, 10)
          const ch = new BroadcastChannel('lumamesh-local:' + roomId)
          channels.push(ch)
          const handlers = new Map()
          const fire = (t, a) => (handlers.get(t) || []).forEach((fn) => fn(a))
          const members = new Map()
          const seen = new Map()
          const room = {
            roomId,
            peerId: id,
            peers: new Map(),
            members,
            get size() {
              return members.size + 1
            },
            on: (t, fn) => handlers.set(t, [...(handlers.get(t) || []), fn]),
            broadcast(payload) {
              ch.postMessage({ t: 'msg', from: id, nick, payload })
            },
            publish() {},
            unpublish() {},
            leave() {
              ch.postMessage({ t: 'bye', from: id })
              clearInterval(beat)
              ch.close()
            },
          }
          const meet = (from, n) => {
            seen.set(from, performance.now())
            if (members.has(from)) return
            members.set(from, n)
            fire('member-join', { peerId: from, nick: n })
          }
          ch.onmessage = ({ data }) => {
            if (!data || data.from === id) return
            if (data.t === 'hello') {
              meet(data.from, data.nick)
              ch.postMessage({ t: 'here', from: id, nick })
            } else if (data.t === 'here' || data.t === 'beat') meet(data.from, data.nick)
            else if (data.t === 'bye') {
              if (members.delete(data.from)) fire('member-leave', { peerId: data.from })
            } else if (data.t === 'msg') {
              meet(data.from, data.nick)
              fire('message', { from: data.from, fromNick: data.nick, payload: data.payload })
            }
          }
          const beat = setInterval(() => {
            ch.postMessage({ t: 'beat', from: id, nick })
            const t = performance.now()
            for (const [pid, at] of seen)
              if (t - at > 4000) {
                seen.delete(pid)
                if (members.delete(pid)) fire('member-leave', { peerId: pid })
              }
          }, 1000)
          addEventListener('pagehide', () => ch.postMessage({ t: 'bye', from: id }))
          ch.postMessage({ t: 'hello', from: id, nick })
          await new Promise((r) => setTimeout(r, 250))
          return room
        },
      }
    },
  }
}
