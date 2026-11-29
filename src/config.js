// Your game's settings. `name` names the multiplayer rooms, so two games that
// share a name put their players in the same room. Bump the -v suffix when a
// change makes old and new builds unable to play together.
export const GAME = {
  name: 'double-spend-v1', // letters, digits, "-" and "_"
  title: 'DOUBLE SPEND',
  tagline: 'A late-90s spy shooter, live on Bitcoin',
  bitmap: 840000, // the district shown when the page has no ?bitmap= (unused by the maps)
}

// match rules per mode
export const MODES = {
  ffa: { id: 'ffa', name: 'FREE FOR ALL', short: 'FFA', teams: false, limit: 15, minutes: 10, blurb: 'Every agent for themselves. First to 15 takedowns.' },
  tdm: { id: 'tdm', name: 'TEAM DEATHMATCH', short: 'TDM', teams: true, limit: 30, minutes: 10, blurb: 'Orange against Blue. First team to 30 takedowns.' },
  ctk: { id: 'ctk', name: 'CAPTURE THE KEY', short: 'CTK', teams: true, limit: 3, minutes: 12, blurb: "Steal the other team's key case and bring it home. 3 captures wins." },
}

export const TEAMS = [
  { name: 'ORANGE', color: 0xf7931a, css: '#f7931a' },
  { name: 'BLUE', color: 0x3a8dff, css: '#3a8dff' },
]
