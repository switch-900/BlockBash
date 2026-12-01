# DOUBLE SPEND

https://switch-900.github.io/BlockBash/

A late-90s console-style spy shooter that lives on Bitcoin, built on the Nexus Stack. The maps, weapons, agents and music are all original. Players meet over Lumamesh, so no server is needed.

- **Maps:** Hashrate Foundry, Cold Storage, Mempool Exchange and Lightning Relay. Each is mirrored, so both teams get the same layout.
- **Modes:** Free For All (first to 15), Team Deathmatch (first to 30) and Capture the Key (3 captures).
- **Weapons:** fists, the SIGNER .32 pistol, the HASHER SMG, the LEDGER 12G shotgun, the NONCE rifle (which has a scope) and DUST MINES. Mines are sticky proximity mines: they stick where they land, arm after a second and go off when an enemy comes close. You can also shoot them, and they set each other off. Your own mines (and your team's) won't go off for you, but the blast still hurts.
- **Agents:** you can play as Satoshi (the inscribed VRM) or one of seven original low-poly agents with painted faces: the Miner, the Cypherpunk, the Whale, the Node Runner, the Vault Guard, the Lightning Courier and the Dev. Your choice is sent to other players, and bots get different agents.
- **Satoshi's animation:** whole-body clips, each played exactly as it was made: idleGun when standing, walk and run when moving, attackGun and reloadGun when firing or reloading while standing, and death on a takedown. Movement speed is smoothed and the clips switch with a margin, so he doesn't flicker between them. A low-poly stand-in shows until the avatar loads, or if it cannot be read.
- **Bots:** Easy, Normal (the default) or Hard, in the ledger's notes or with `?difficulty=`. They fill the room while you are alone. They see, path over a nav graph built from the map, pick up weapons and armour, and play the key objective. When another player arrives they leave and a fresh match starts.
- **The look:** full-resolution rendering with smoothed edges, textures drawn at twice the resolution and filtered like the console's bilinear filtering, baked vertex lighting and fog. Retro 240-line pixels, vertex wobble and a 4:3 screen are options. All textures and sounds are generated in code, so there is nothing to download.
- **Opening:** the start screen is the hash tunnel itself, turning slowly under the title and PRESS START, with a white disc bearing a black Bitcoin B at the far end. Pressing start dives down the tunnel and flies through it into an open white space, where Satoshi stands with his pistol as the title lands. Any tap, key or button skips it.
- **Menu:** the mission ledger, an open accounting ledger on a desk. Missions and modes are ledger entries, and the chosen one is marked with a highlighter. A greyscale photo shot from the real map is taped in with its briefing, the agent stands on a turntable, and you start with a red SIGN & DEPLOY stamp.
- **Classic controls (the default):** the left stick or W/A/S/D walks and side-steps, and the mouse, your right thumb, the right stick or Q/E turns, and holding aim (right mouse, the AIM button or the left trigger) gives a free crosshair that pans the view at the screen edges. You keep walking and side-stepping while you aim, a little slower; the crosshair moves with the mouse, your right thumb or the right stick. On a laptop you can play without the touchpad: the arrow keys turn and look (and steer the crosshair while you aim), Space fires and F aims. This matters on Windows, where the touchpad is ignored while keys are held unless Touchpad sensitivity is set to Most sensitive. **AIM TOGGLES** (in the ledger or the pause gadget) makes right click, F and the AIM button switch aiming on and off instead of being held. Auto-aim has a wide vertical window and there is no jumping. Legs take 0.6x damage, heads 2x, and armour soaks hits before health. **Modern** controls (free look, jump, zoom toggle) are an option.
- **Playing friends:** in the ledger, NEW CODE makes a six-character room code and INVITE A FRIEND shares it (the phone's share sheet, or the clipboard on a computer). The last two letters carry the map and mode, so a friend who opens the invite link or types the code lands on the same map and mode in the same private room. The code changes with the ledger when you pick another map or mode. In a match, the score line shows the room code and how many players are linked, the feed says who joined and who left, and the pause gadget has INVITE A FRIEND too. Bots fill in until a friend arrives.
- **Pause gadget:** a COLD KEY signing device raised into view, with a mono screen, battery bars for health and armour, and two buttons on top (press both to confirm, or tap a line). It holds resume, objective, scores, controls, options and abort, and freezes the match when you play solo.
- **HUD:** a minimal pixel HUD that fades out a few seconds after you stop fighting. Ammo shows as a row of rounds and damage flashes the screen edge.
- **Size:** the built file is about 53 KB after brotli.

### Address options

`?map=foundry|vault|exchange|relay` `?mode=ffa|tdm|ctk` `?nick=alice` `?room=code` (a private room; a room code such as `Q4K7FA` also sets the map and mode) `?bots=0-7` `?go` (skip the menu) `?agent=satoshi|miner|cypher|whale|runner|guard|courier|dev` `?avatars=0` (no VRM) `?controls=modern` `?aimtoggle=1` `?intro=0` (skip the opening) `?lowres=1` (retro 240p) `?wobble=1`

`?mesh=local` tests multiplayer between two tabs of one browser, with no relay.

### How multiplayer works

Players with the same map, mode and room code share a Lumamesh room, and the room code is also its secret. With no code, everyone on the same map and mode meets in a public room. Each player simulates themselves and sends its state 20 times a second. A shooter reports its own hits. The host settles key pickups, captures and match timing. The host is the player in the newest match, with ties going to the lowest id, and another player takes over if the host leaves. At the start of a team match everyone takes alternate sides by player id, so two friends are always on opposite teams; a player who joins a match already running goes to the smaller side. If the relay cannot be reached when you deploy, the match starts with bots and the game keeps trying to link every ten seconds; when it links, your score carries over. There is no anti-cheat: a modified client could claim hits it did not make.

### Tested and not tested

**Tested here** in headless Chrome:

- all four maps;
- bots;
- the built file under ord's security policy;
- two-tab multiplayer in all three modes (sync, takedowns, key take and capture), with friends on opposite teams;
- room codes: making one, following the ledger, typing one in, opening an invite link, two tabs meeting through a code, join and leave notes, and linking late after the relay was down at the start;
- the avatar code path.

My sandbox could not reach ordinals.com, so the avatar path ran with a sample VRM and a one-bone VRMA in place of the inscriptions.

**Not tested:**

- the real Satoshi VRM and its clips;
- the live Lumamesh relay;
- phones;
- gamepads.

Run `npm run verify` and `npm run test:e2e` where the chain is reachable.

---

# Nexus Stack

A starter kit for games and apps that live on Bitcoin as inscriptions, and in Bitmap.

The heavy parts (3D engine, physics, wallets, multiplayer, Bitmap data) are **already inscribed**. Your game loads them from the chain, so the file you inscribe holds little more than your own code. The starter builds to about 6 KB.

[![Play it on ordinals.com](https://img.shields.io/badge/Play_it-on_ordinals.com-1b2233?style=for-the-badge)](https://switch-900.github.io/BlockBash/)

> This button opens the game's test page on ordinals.com. The test page shows the game exactly as it would be inscribed, with no inscribe button and no fee note on it.

## Quick start

### 1. What you need

- [Node.js](https://nodejs.org) 22 or later (`node --version` shows yours)
- [Git](https://git-scm.com)
- Chrome or Edge, for the checks in step 5

### 2. Get your own copy

On [the GitHub page](https://github.com/switch-900/nexus-stack), click **Use this template**, create your repository, then clone it:

```
git clone https://github.com/YOUR-NAME/YOUR-GAME
cd YOUR-GAME
```

No **Use this template** button? Click **Fork** instead, or clone this repository directly.

### 3. Run it

```
npm install
npm run dev
```

Open **http://localhost:4000**. The first load reads from the chain, so give it a few seconds. You should see:

- a field of blocks: one for each transaction in Bitcoin block 840000
- your player, which you move with **WASD** or the arrow keys (on a touch screen, your left thumb); drag to look around
- a line at the top showing the number of parcels and other players

To try multiplayer, open the same address in a second window and put the two side by side. After a few seconds each should show `other players: 1`. A higher number means other people are using the same unchanged game name, which step 4 fixes. A window shows `offline` while it connects; if it stays that way, the multiplayer relay could not be reached, and the rest of the game still works.

Add `?bitmap=800000` to the address to visit another district, or `?nick=alice` to set your name.

### 4. Make it yours

| File | What to do |
|---|---|
| `src/config.js` | **Do this first.** Set your game's `name`, `title` and starting Bitmap. |
| `src/main.js` | Your game. Changes show in the browser when you save. |
| `index.html` | The page around your game: styles, and the hint text at the bottom. |

> **Why the name matters:** it is also your multiplayer room name. Two games with the same name put their players in the same room. The build warns you until you change it.

Add your own files anywhere in `src/`, but leave `src/stack/` as it is so you can [take updates](docs/GUIDE.md#taking-stack-updates).

### 5. Check it

```
npm run preflight
```

This takes a few minutes. It runs the unit tests, checks that every library is still on chain, then tests the stack and your built game in a hidden browser. It ends with `all passed`.

It uses public servers, which limit how many requests they accept. If a check fails while reading the chain, wait a minute and run it again. Lines marked `SKIP` depend on the multiplayer relay or another outside service and do not fail the run.

The check of your game only confirms that it loads without errors. It does not know what your game should look like, so play it yourself too.

### 6. Build and try the real file

```
npm run build
npm run preview
```

Open **http://localhost:4001** and play it. This is the exact file you will inscribe, with the same security rules ord applies. **Run both commands again after every change:** `preview` shows the last build.

Read the build report. It shows the size and an estimated fee. Fix any line starting with `!` before you inscribe.

### Optional: test it on ordinals.com before inscribing

Your repository can publish a test page that runs your latest build on ordinals.com.

1. Once only: in your repository, open **Settings → Pages** and set **Source** to **GitHub Actions**. (Until you do, the **test page** workflow shows as failed.)
2. Push to `main`. When the **test page** workflow finishes, open `https://YOUR-NAME.github.io/YOUR-GAME/`.

The page goes straight to your game on ordinals.com. Add `?bitmap=800000` or `?nick=alice` to the address as usual.

This repository's test page has no **Ready to inscribe** button: it publishes the plain build. To inscribe, run `npm run build:inscribe` locally (see [step 7](#7-inscribe)).

| If | Then |
|---|---|
| You see "No build payload found" | Your browser dropped the hand-off. Add `?frame` to the address. |
| Your wallet does not respond | The page that loads your game can cut off wallet extensions. Test the wallet with `npm run preview` or on the real inscription. |

It is close to an inscription, not identical: [what differs](docs/GUIDE.md#the-test-page).

### 7. Inscribe

```
npm run build:inscribe
```

This builds your game, compresses it, and opens a page showing the file, its size, any warnings and any developer fee. Click **Open in the inscriber**: the [Oodinals inscriber](https://0rdinals.com/oodinals#json) opens with your game already loaded. Nothing to copy or upload.

In the inscriber, connect your wallet, set the fee rate, **check every amount**, and inscribe.

- **Tip the dev:** the inscriber has its own optional tip, separate from everything here. When last checked, it was already counted in the total at **5,000 sats**. Set it to what you want, including 0.
- **Developer fee:** inscribing through this button or command adds a **2,500 sat Nexus Stack developer fee** to your transaction, on top of network fees. It is shown before you open the inscriber. The setting is in `inscribe.config.json`: this is an open-source project, so you can see it and change it.
- **Inscribing costs bitcoin and cannot be undone**, so play the preview first. No build from this stack has been inscribed in testing yet.

If you published the test page, the same button is at `https://YOUR-NAME.github.io/YOUR-GAME/inscribe.html`.

**Using a different inscription tool?** Inscribe **one** of these from `dist/`, with content type `text/html;charset=utf-8`: `index.html.br` with content encoding `br` (smaller and cheaper), or `index.html` if your tool cannot set an encoding. Do not compress either again.

Some libraries (multiplayer, wallets, Bitmap data) follow their newest version on chain, so they can change after you inscribe. To lock them, see [Inscribing in detail](docs/GUIDE.md#inscribing-in-detail).

## If something goes wrong

| What you see | What to do |
|---|---|
| `STAND-IN LAYOUT (no ord server)` | The chain could not be read, so this is a made-up district. Check your connection and reload. An inscribed game shows an error instead. |
| Loading is slow, or errors say `429` or `403` | The public server is limiting requests. Wait a minute, or [use your own ord server](docs/GUIDE.md#using-your-own-ord-server). |
| `No Chrome, Edge or Chromium found` | Install one, or set `CHROME_PATH` to its location. |
| Port 4000 is in use | Use the address the dev server prints. |

## Learn more

- **[Guide](docs/GUIDE.md):** [wallets, ownership and multiplayer](docs/GUIDE.md#writing-a-game), [name and Bitmap search boxes](docs/GUIDE.md#search-boxes), [React](docs/GUIDE.md#react-three-fiber), [2D with Phaser](docs/GUIDE.md#2d-with-phaser), [all commands](docs/GUIDE.md#commands), [what has and has not been tested](docs/GUIDE.md#what-is-tested-and-what-is-not)
- **[Library catalogue](docs/INSCRIPTIONS.md):** which on-chain library to use for which job
- **[Library exports](docs/EXPORTS.md):** what each one provides

## Licence

MIT. The on-chain libraries belong to their authors and carry their own licences.
