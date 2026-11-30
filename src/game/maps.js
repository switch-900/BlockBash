// The four arenas. Original layouts, each mirrored across x = 0 so both teams
// get the same map: pieces defined with x0 >= 0 are copied to the west side,
// pieces that start at x < 0 are placed once. Team 1 (blue) is the east side.

export const MAPS = {
  foundry: {
    id: 'foundry',
    photo: [-21, 5.6, 14, -0.75, -0.2],
    name: 'HASHRATE FOUNDRY',
    blurb: 'A mining hall humming with racks. Catwalks above, aisles below.',
    briefing: 'Intercepted chatter puts a rival cell inside the foundry. The racks give cover; the catwalks give angles. Hold the high ground.',
    mirror: true,
    bounds: { x0: -26.5, x1: 26.5, z0: -16.5, z1: 16.5 },
    fog: [0x17120d, 14, 62],
    background: 0x17120d,
    ambient: 0x5e5246,
    sunColor: 0x3a342c,
    sun: [0.2, 1, 0.4],
    build({ box, ramp, stairs, spawn, pickup, base, light }) {
      box(-27, -0.5, -17, 27, 0, 17, 'concrete')
      box(-27, 9, -17, 27, 9.5, 17, 'ceiling')
      box(26.5, 0, -17, 27, 9, 17, 'wallPanel')
      box(-27, 0, -17, 27, 9, -16.5, 'wallPanel')
      box(-27, 0, 16.5, 27, 9, 17, 'wallPanel')

      // the transformer at the heart of the hall
      box(-2, 0, -3, 2, 3.4, 3, 'metal', { top: 'hazard' })
      box(-1.4, 3.4, -2.4, -0.8, 4.4, -1.8, 'pipe')
      box(-1.4, 3.4, 1.8, -0.8, 4.4, 2.4, 'pipe')
      box(0.8, 3.4, -2.4, 1.4, 4.4, -1.8, 'pipe')
      box(0.8, 3.4, 1.8, 1.4, 4.4, 2.4, 'pipe')
      box(-3.2, 0, -4.2, 3.2, 0.02, 4.2, 'hazard', { solid: false })

      // rack rows with a cross aisle through the middle
      for (const x of [6, 10.5])
        for (const [z0, z1] of [[-13, -4.5], [4.5, 13]]) {
          box(x, 0, z0, x + 1.2, 2.6, z1, 'rack', { top: 'metal' })
          box(x - 0.1, 2.6, z0, x + 1.3, 2.75, z1, 'metal')
        }
      // cable trays over the racks (out of reach, but they stop bullets)
      for (const x of [6.2, 10.7]) box(x, 4.2, -13, x + 0.8, 4.35, 13, 'grate')

      // catwalk along the east wall, open underneath
      box(18, 3.7, -16.5, 26.5, 4, 16.5, 'grate', { side: 'metal' })
      for (const z of [-12, -6, 6, 12]) box(18.2, 0, z - 0.2, 18.6, 3.7, z + 0.2, 'metal')
      box(18, 4, -16.5, 18.15, 5.1, -2, 'grate')
      box(18, 4, 2, 18.15, 5.1, 16.5, 'grate')
      // landing and the two ramps that meet it
      box(15, 0, -2, 18, 4, 2, 'metal', { top: 'metalFloor' })
      ramp(15, 2, 18, 12, 0, 4, 'z-', 'metalFloor', { side: 'metal' })
      ramp(15, -12, 18, -2, 0, 4, 'z+', 'metalFloor', { side: 'metal' })

      // crates
      box(8.4, 0, -1.2, 9.6, 1.2, 0, 'crate')
      box(12.4, 0, 6, 13.6, 1.2, 7.2, 'crate')
      box(12.6, 1.2, 6.2, 13.4, 2, 7, 'crate')
      box(3, 0, 10, 4.2, 1.2, 11.2, 'crate')
      box(3, 0, -11.2, 4.2, 1.2, -10, 'crate')
      box(22, 0, -9, 23.2, 1.2, -7.8, 'crate')
      box(24, 4, 10, 25.2, 5.2, 11.2, 'crate')
      box(24, 4, -11.2, 25.2, 5.2, -10, 'crate')
      // cooling units under the catwalk
      box(23.5, 0, -3, 26.5, 2.6, 3, 'metal', { top: 'grate' })
      for (const z of [-2, 1]) box(26.35, 0.4, z, 26.45, 2.2, z + 1, 'fan', { solid: false })

      // wall fans and pipes
      for (const z of [-12, -6, 6, 12]) box(26.38, 5, z - 1.5, 26.5, 8, z + 1.5, 'fan', { solid: false })
      box(0, 6.2, -16.5, 26.5, 6.6, -16.1, 'pipe')
      box(0, 6.2, 16.1, 26.5, 6.6, 16.5, 'pipe')
      // light strips
      for (const x of [4, 12]) box(x, 8.85, -12, x + 6, 9, -11.6, 'light', { solid: false }), box(x, 8.85, 11.6, x + 6, 9, 12, 'light', { solid: false })
      box(19, 8.85, -1, 25, 9, 1, 'light', { solid: false })
      light(9, 7.5, -12, 0xffd9a0, 12, 0.9)
      light(9, 7.5, 12, 0xffd9a0, 12, 0.9)
      light(22, 7, 0, 0xff8a3a, 12, 0.8)
      light(22, 2.5, 10, 0x8aff9a, 7, 0.5)
      light(0, 6, 0, 0x6ab0ff, 11, 0.9)

      for (const [x, y, z] of [[22, 4, -13], [22, 4, 13], [8.85, 0, -9], [13.5, 0, -14], [13.5, 0, 14], [21, 0, 8], [24.5, 4, -5]]) spawn(x, y, z, 1)
      pickup('smg', 8.85, 0, 9)
      pickup('shotgun', 16.5, 4, 0)
      pickup('rifle', 0, 0, 12)
      pickup('rifle', 0, 0, -12)
      pickup('armor', 23.5, 0, 13)
      pickup('ammo', 13, 0, 0)
      pickup('mines', 22, 4, 6)
      base(1, 23.8, 4, 0)
    },
  },

  vault: {
    id: 'vault',
    photo: [-20, 1.7, -13, -1.57, -0.04],
    name: 'COLD STORAGE',
    blurb: 'A buried vault. A ring of corridors around the safe, tight and cold.',
    briefing: 'Deep cold storage beneath the city. Corridors loop the vault in both directions: watch both doors, and never trust a quiet hallway.',
    mirror: true,
    bounds: { x0: -22, x1: 22, z0: -18, z1: 18 },
    fog: [0x081014, 9, 46],
    background: 0x081014,
    ambient: 0x3e5058,
    sunColor: 0x2a3438,
    sun: [0.1, 1, 0.3],
    build({ box, ramp, spawn, pickup, base, light }) {
      box(-22.5, -0.5, -18.5, 22.5, 0, 18.5, 'tile')
      box(-22.5, 4.5, -18.5, 22.5, 5, 18.5, 'ceiling')
      box(22, 0, -18.5, 22.5, 4.5, 18.5, 'vault')
      box(-22.5, 0, -18.5, 22.5, 4.5, -18, 'wall')
      box(-22.5, 0, 18, 22.5, 4.5, 18.5, 'wall')

      // the vault room
      box(5.5, 0, -6, 6, 4.5, -1.5, 'vault')
      box(5.5, 0, 1.5, 6, 4.5, 6, 'vault')
      box(5.5, 3, -1.5, 6, 4.5, 1.5, 'vault')
      box(1.5, 0, -6, 5.5, 4.5, -5.5, 'vault')
      box(1.5, 0, 5.5, 5.5, 4.5, 6, 'vault')
      box(-1.5, 3, -6, 1.5, 4.5, -5.5, 'vault')
      box(-1.5, 3, 5.5, 1.5, 4.5, 6, 'vault')
      box(-1.6, 0, -1.6, 1.6, 2.4, 1.6, 'vaultdoor', { top: 'metal' })
      box(-5.5, 4.35, -0.4, 5.5, 4.5, 0.4, 'light', { solid: false })

      // ring corridor walls with doors out to the wings and halls
      box(10, 0, -10, 10.5, 4.5, -1.5, 'wall')
      box(10, 0, 1.5, 10.5, 4.5, 10, 'wall')
      box(10, 3, -1.5, 10.5, 4.5, 1.5, 'wall')
      box(-6.5, 0, -10.5, 6.5, 4.5, -10, 'wall')
      box(-6.5, 0, 10, 6.5, 4.5, 10.5, 'wall')
      box(8.5, 0, -10.5, 10.5, 4.5, -10, 'wall')
      box(8.5, 0, 10, 10.5, 4.5, 10.5, 'wall')
      box(6.5, 3, -10.5, 8.5, 4.5, -10, 'wall')
      box(6.5, 3, 10, 8.5, 4.5, 10.5, 'wall')
      for (const z of [-8.3, 8.3]) box(6.8, 4.35, z - 0.2, 9.7, 4.5, z + 0.2, 'light', { solid: false })

      // east wing: deposit box hall
      box(10.5, 0, -10.5, 15, 4.5, -10, 'wall')
      box(17, 0, -10.5, 22, 4.5, -10, 'wall')
      box(15, 3, -10.5, 17, 4.5, -10, 'wall')
      box(10.5, 0, 10, 15, 4.5, 10.5, 'wall')
      box(17, 0, 10, 22, 4.5, 10.5, 'wall')
      box(15, 3, 10, 17, 4.5, 10.5, 'wall')
      for (const x of [13, 17])
        for (const [z0, z1] of [[-7, -2.5], [2.5, 7]]) box(x, 0, z0, x + 0.8, 3, z1, 'deposit', { top: 'metal' })
      box(19, 0, -1.5, 21.5, 0.3, 1.5, 'metal', { top: 'metalFloor' })
      box(21.9, 0.8, -3, 22, 3.2, 3, 'vaultdoor', { solid: false })

      // north hall: loading dock and pillars
      box(13, 0, -18, 22, 1.4, -14, 'concrete', { top: 'hazard' })
      ramp(9, -18, 13, -15.5, 0, 1.4, 'x+', 'metalFloor', { side: 'concrete' })
      for (const x of [3, 9.3]) box(x - 0.3, 0, -14.6, x + 0.3, 4.5, -14, 'concrete')
      box(19, 1.4, -17.5, 20.2, 2.6, -16.3, 'crate')
      box(15, 1.4, -17.6, 16, 2.4, -16.6, 'crate')
      box(-2, 0, -15, 2, 1.1, -13.8, 'crate')
      // south hall: freezer units
      box(4, 0, 16, 8, 2.6, 18, 'metal', { top: 'grate' })
      box(12, 0, 16, 16, 2.6, 18, 'metal', { top: 'grate' })
      box(-0.6, 0, 12.8, 0.6, 1.2, 14, 'crate')
      for (const x of [6, 14]) box(x - 1.5, 4.35, -14.4, x + 1.5, 4.5, -14, 'light', { solid: false }), box(x - 1.5, 4.35, 13.6, x + 1.5, 4.5, 14, 'light', { solid: false })

      light(0, 3.6, 0, 0xe8f4ff, 9, 1)
      light(8, 3.6, 0, 0x3ad8c8, 8, 0.8)
      light(8, 3.6, -8, 0x9ad0ff, 7, 0.7)
      light(8, 3.6, 8, 0x9ad0ff, 7, 0.7)
      light(20, 3.6, 0, 0xff4030, 8, 0.9)
      light(15, 3.8, -15, 0xffe0a0, 9, 0.8)
      light(10, 3.8, 14, 0x9ad0ff, 9, 0.8)

      for (const [x, y, z] of [[20, 0, -8], [20, 0, 8], [16.5, 1.4, -15.5], [10, 0, 14], [8, 0, -8], [8, 0, 8], [19, 0, -12.5]]) spawn(x, y, z, 1)
      pickup('shotgun', 0, 0, 3.6)
      pickup('smg', 15.4, 0, 0)
      pickup('rifle', 18.5, 1.4, -15.5)
      pickup('armor', 0, 0, 15.5)
      pickup('ammo', 8, 0, -14)
      pickup('mines', 15.4, 0, -8.5)
      base(1, 20.25, 0.3, 0)
    },
  },

  exchange: {
    id: 'exchange',
    photo: [-21, 6.2, 14, -0.85, -0.22],
    name: 'MEMPOOL EXCHANGE',
    blurb: 'A trading floor under a glass bridge, ringed by balconies.',
    briefing: 'The exchange never sleeps. Desks on the floor, balconies above and one long bridge that sees everything. Whoever owns the bridge owns the room.',
    mirror: true,
    bounds: { x0: -24, x1: 24, z0: -16, z1: 16 },
    fog: [0x0f130e, 16, 72],
    background: 0x0f130e,
    ambient: 0x5e584c,
    sunColor: 0x3c3a30,
    sun: [0.3, 1, 0.2],
    build({ box, stairs, spawn, pickup, base, light }) {
      box(-24.5, -0.5, -16.5, 24.5, 0, 16.5, 'marble')
      box(-24.5, 10, -16.5, 24.5, 10.5, 16.5, 'ceiling')
      box(24, 0, -16.5, 24.5, 10, 16.5, 'wall', { s: 3 })
      box(-24.5, 0, -16.5, 24.5, 10, -16, 'wall', { s: 3 })
      box(-24.5, 0, 16, 24.5, 10, 16.5, 'wall', { s: 3 })

      // balconies all the way round
      box(-24, 4.2, -16, 24, 4.5, -12, 'wood', { top: 'carpet' })
      box(-24, 4.2, 12, 24, 4.5, 16, 'wood', { top: 'carpet' })
      box(20, 4.2, -12, 24, 4.5, 12, 'wood', { top: 'carpet' })
      // glass railings, with gaps where the stairs and the bridge arrive
      box(2, 4.5, -12, 14, 5.5, -11.85, 'glass')
      box(17, 4.5, -12, 20, 5.5, -11.85, 'glass')
      box(2, 4.5, 11.85, 14, 5.5, 12, 'glass')
      box(17, 4.5, 11.85, 20, 5.5, 12, 'glass')
      box(19.85, 4.5, -12, 20, 5.5, 12, 'glass')
      for (const x of [6, 12]) box(x - 0.2, 0, -12.2, x + 0.2, 4.2, -11.8, 'marble'), box(x - 0.2, 0, 11.8, x + 0.2, 4.2, 12.2, 'marble')
      for (const z of [-11.8, -4, 4, 11.8]) box(20, 0, z - 0.2, 20.4, 4.2, z + 0.2, 'marble')

      // stairs up to the north and south balconies
      stairs(14, -12, 17, -3, 0, 4.5, 'z-', 'marble', { side: 'wood' })
      stairs(14, 3, 17, 12, 0, 4.5, 'z+', 'marble', { side: 'wood' })

      // the bridge
      box(-2, 4.2, -12, 2, 4.5, 12, 'wood', { top: 'carpet' })
      box(-2, 4.5, -12, -1.85, 5.5, 12, 'glass')
      box(1.85, 4.5, -12, 2, 5.5, 12, 'glass')

      // trading desks with screens
      for (const x0 of [4.5, 9.5])
        for (const z0 of [-9.5, -5.5, 4.5, 8.5]) {
          box(x0, 0, z0, x0 + 3, 1.05, z0 + 1, 'wood')
          box(x0 + 0.3, 1.05, z0 + 0.4, x0 + 1.3, 1.65, z0 + 0.55, 'dark', { side: 'screen' })
          box(x0 + 1.7, 1.05, z0 + 0.4, x0 + 2.7, 1.65, z0 + 0.55, 'dark', { side: 'screen' })
        }
      box(-1.2, 0, -1.2, 1.2, 2.5, 1.2, 'ticker', { top: 'dark' })
      // tickers and screens on the walls
      box(23.9, 6, -8, 24, 7.5, 8, 'ticker', { solid: false })
      box(-10, 6.5, -16, 10, 8, -15.9, 'ticker', { solid: false })
      box(-10, 6.5, 15.9, 10, 8, 16, 'ticker', { solid: false })
      // planters
      for (const [x, z] of [[22.5, -14.5], [22.5, 14.5]]) box(x - 0.6, 0, z - 0.6, x + 0.6, 0.6, z + 0.6, 'wood', { top: 'leaf' }), box(x - 0.4, 0.6, z - 0.4, x + 0.4, 1.6, z + 0.4, 'leaf')
      // lights
      for (const x of [6, 14]) box(x - 2, 9.85, -0.5, x + 2, 10, 0.5, 'light', { solid: false })
      box(-1, 9.85, -8, 1, 10, 8, 'light', { solid: false })
      light(10, 8, 0, 0xfff0d0, 14, 0.9)
      light(0, 8, 0, 0xfff0d0, 12, 0.7)
      light(22, 3.4, 0, 0xffc070, 8, 0.6)
      light(8, 2, -7, 0x5dff9a, 5, 0.5)
      light(8, 2, 7, 0x5dff9a, 5, 0.5)
      light(0, 7, -15, 0xffa21a, 9, 0.6)

      for (const [x, y, z] of [[22, 4.5, -8], [22, 4.5, 8], [12, 0, 0], [12, 0, -14], [12, 0, 14], [8, 4.5, -14], [8, 4.5, 14]]) spawn(x, y, z, 1)
      pickup('rifle', 0, 4.5, 0)
      pickup('smg', 8, 0, 0)
      pickup('shotgun', 22, 0, 0)
      pickup('armor', 0, 0, -14)
      pickup('armor', 0, 0, 14)
      pickup('ammo', 18.5, 0, -8)
      pickup('mines', 16, 4.5, 14)
      base(1, 22.5, 4.5, 0)
    },
  },

  relay: {
    id: 'relay',
    photo: [19, 4, 13, 0.85, -0.18],
    name: 'LIGHTNING RELAY',
    blurb: 'Rooftops at night around a relay mast. Watch the edges.',
    briefing: 'A relay node on the roofline, hours before dawn. Two narrow bridges, one mast, and a long way down for anyone who forgets where the edge is.',
    mirror: true,
    outdoor: true,
    bounds: { x0: -24, x1: 24, z0: -15, z1: 15 },
    killY: -12,
    fog: [0x0b0d1f, 18, 95],
    background: 0x0b0d1f,
    ambient: 0x3e4466,
    sunColor: 0x30385a,
    sun: [-0.4, 1, 0.3],
    build({ box, ramp, stairs, spawn, pickup, base, light }) {
      // east rooftop
      box(7, -14, -15, 24, 0, 15, 'brick', { top: 'gravel' })
      box(23.6, 0, -15, 24, 0.8, 15, 'brick')
      box(7, 0, -15, 23.6, 0.8, -14.6, 'brick')
      box(7, 0, 14.6, 23.6, 0.8, 15, 'brick')
      box(7, 0, -14.6, 7.4, 0.8, -9.2, 'brick')
      box(7, 0, -6.8, 7.4, 0.8, 6.8, 'brick')
      box(7, 0, 9.2, 7.4, 0.8, 14.6, 'brick')
      // central rooftop and its parapets
      box(-4, -14, -11, 4, 0, 11, 'brick', { top: 'gravel' })
      box(3.6, 0, -11, 4, 0.8, -9.2, 'brick')
      box(3.6, 0, -6.8, 4, 0.8, 6.8, 'brick')
      box(3.6, 0, 9.2, 4, 0.8, 11, 'brick')
      box(-4, 0, -11, 4, 0.8, -10.6, 'brick')
      box(-4, 0, 10.6, 4, 0.8, 11, 'brick')
      // bridges over the gap
      for (const [z0, z1] of [[-9, -7], [7, 9]]) {
        box(4, -0.3, z0, 7, 0, z1, 'metalFloor', { side: 'metal' })
        box(4, 0, z0 - 0.1, 7, 1, z0, 'grate')
        box(4, 0, z1, 7, 1, z1 + 0.1, 'grate')
      }
      // the relay mast and its deck
      box(-2, 0, -2, 2, 3, 2, 'metal', { top: 'metalFloor' })
      ramp(-1.5, 2, 1.5, 8, 0, 3, 'z-', 'metalFloor', { side: 'metal' })
      ramp(-1.5, -8, 1.5, -2, 0, 3, 'z+', 'metalFloor', { side: 'metal' })
      for (const z of [-0.9, 0.6]) box(0.6, 3, z, 0.9, 19, z + 0.3, 'metal')
      for (let y = 5; y < 19; y += 3) box(-0.9, y, -0.9, 0.9, y + 0.15, 0.9, 'grate', { solid: false })
      box(-0.25, 19, -0.25, 0.25, 19.5, 0.25, 'light', { solid: false })
      box(-2, 3, -2, -1.85, 3.9, -1.5, 'grate')
      box(-2, 3, 1.5, -1.85, 3.9, 2, 'grate')
      box(1.85, 3, -2, 2, 3.9, -1.5, 'grate')
      box(1.85, 3, 1.5, 2, 3.9, 2, 'grate')

      // east roof furniture
      box(14, 0, 4, 17.5, 3, 8, 'brick', { top: 'gravel' })
      box(13.95, 0, 5.2, 14, 2.2, 6.8, 'door', { solid: false })
      box(10, 0, -12, 12.5, 1.4, -9.5, 'metal', { top: 'grate' })
      box(19, 0, 9, 21.5, 1.4, 12.5, 'metal', { top: 'grate' })
      for (const [x, z] of [[18, -12], [20.9, -12], [18, -9.1], [20.9, -9.1]]) box(x, 0, z, x + 0.3, 3, z + 0.3, 'metal')
      box(17.8, 3, -12.2, 21.4, 6, -8.8, 'wood')
      box(12, 0.8, -14.9, 20, 4.8, -14.7, 'neon', { side: 'metal' })
      box(12, 0.8, -14.7, 20, 4.8, -14.65, 'neon', { solid: false })
      // the raised deck where blue keeps its key
      box(19.5, 0, -4, 23.6, 2.4, 4, 'brick', { top: 'metalFloor' })
      stairs(16.5, -1.5, 19.5, 1.5, 0, 2.4, 'x+', 'metalFloor', { side: 'brick' })
      box(19.5, 2.4, -4, 23.6, 3.2, -3.8, 'grate')
      box(19.5, 2.4, 3.8, 23.6, 3.2, 4, 'grate')

      light(0, 18, 0, 0xff3040, 10, 1)
      light(16, 3, -13, 0xff2ab0, 9, 0.9)
      light(14.5, 2.6, 6, 0xffc070, 6, 0.9)
      light(21.5, 4, 0, 0x8ab0ff, 7, 0.6)
      light(0, 4, 0, 0x9ab0ff, 8, 0.6)

      for (const [x, y, z] of [[12, 0, -6], [12, 0, 6], [21.5, 2.4, -2.5], [21, 0, -13], [22, 0, 13], [9.5, 0, 12]]) spawn(x, y, z, 1)
      spawn(0, 0, -9.5)
      spawn(0, 0, 9.5)
      pickup('rifle', 0, 3, 0)
      pickup('smg', 15.5, 0, 0)
      pickup('shotgun', 10.5, 0, 11)
      pickup('armor', 22, 0, -12.5)
      pickup('ammo', 10, 0, 0)
      pickup('mines', 21, 0, 6.5)
      base(1, 22, 2.4, 0)
    },
  },
}
