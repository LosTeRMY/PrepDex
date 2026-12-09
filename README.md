# PrepDex

A scouting and replay library for Smogon tournament players, as a Chrome extension.

PrepDex saves the matches played on [smogtours](https://smogtours.psim.us) (Smogon's Pokémon Showdown tournament server) and turns them into a searchable library, organized by player, with the teams, leads and Pokémon each player uses. It also finds the replays posted in Smogon's tournament threads, so you can prepare for your next opponent in a few clicks.

> Not affiliated with Smogon or Pokémon Showdown.

<p>
  <img src="docs/player-page.png" alt="Player page" width="72%">
  <img src="docs/popup.png" alt="Popup" width="26%">
</p>

## Features

- **Match alerts**: a silent notification when a match starts in a tier you follow, or when a player you follow starts a match in any tier.
- **Automatic replays**: when a match ends, its replay is saved to your library.
- **Tournament replays**: search Smogon's tournament threads and add their replays in a few clicks, over 100,000 tournament replays across OU (RBY to SV) and SV Ubers, UU, RU, NU, PU and LC.
- **Player pages**: a player's matches, record, most used Pokémon, leads and teams, plus a page for each Pokémon (moves, move pairs, items, abilities, Tera types, teammates).
- **Alts**: link a player's accounts so all their matches show under one name.
- **What's new**: ongoing tournaments in your tiers and the matches played since your last visit.
- **Library tools**: add replays from a link or a Smogon thread, organize them by event, export and import the whole library.
- **Light and dark themes.**

## Installation

PrepDex is under review on the Chrome Web Store; the link will be added here once it is published.

Until then, you can install it manually (Chrome 116 or later):

1. Download the zip from the latest [release](https://github.com/LosTeRMY/PrepDex/releases/latest) and unzip it into a folder you will keep (Chrome loads the extension from there).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).

To update a manual install, unzip the new version over the same folder, then click the reload button on PrepDex's card in `chrome://extensions`. To switch to the Web Store version later, use **Settings > Export library**, remove the manual install, install from the Store, then **Import library**.

## Getting started

1. Click the PrepDex icon to open the popup.
2. Under **Followed tiers**, add the tiers you play (e.g. `gen4ou`).
3. Click the status pill to switch it from `offline` to `online`: matches in your tiers are now saved.
4. Click **Open library**, then **Add replays > From tournaments** to load past tournament replays.

To follow a player in every tier, open their page and click the bell.

## Privacy

Everything is stored locally in your browser (IndexedDB and `chrome.storage`). PrepDex has no account and no server, and sends no data anywhere. It only contacts:

- the smogtours server, as a guest, to see which matches are being played;
- `replay.pokemonshowdown.com`, to download public replays;
- `www.smogon.com`, to read public tournament threads, only when you search for tournaments or add replays from a thread.

## How it works

- The extension connects as a guest to the smogtours server (`wss://sim3.psim.us:8001/showdown/websocket`) and asks for the list of current battles every 10 seconds. A battle that appears is a new match; a battle that disappears has ended.
- When a match ends, its replay is fetched from `replay.pokemonshowdown.com` (all smogtours replays are public).
- Tournament search reads the tournament subforums of Smogon. A database of already-read threads ships with the extension, so only new or updated threads are fetched.

## Development

Requires Node.js 20.19+ or 22.12+. Stack: React 19, TypeScript, Vite + [CRXJS](https://crxjs.dev), Manifest V3.

```sh
git clone https://github.com/LosTeRMY/PrepDex.git
cd PrepDex
npm install
npm run dev        # rebuilds dist/ on every save
npm run build      # type-check + production build
npm test           # unit tests
```

Load `dist/` as an unpacked extension, and reload it in `chrome://extensions` after each build.

```
src/
  background.ts   service worker: connection, polling, notifications, replays
  lib/            Showdown protocol, replays and teams, Smogon forums, IndexedDB
  shared/         settings, followed players, chrome.storage hooks
  popup/          popup components
  library/        library pages and logic (data.ts, scout.ts, tournaments.ts)
  ui.css          all styles, colors and font sizes as CSS variables
public/           icons, sprites, bundled tournament database, replay player scripts
scripts/          sprite, avatar and tournament database generators
```

## Credits

Pokémon icons come from the [Pokémon Showdown](https://pokemonshowdown.com) teambuilder icon sheet, bundled with the extension (`npm run sprites` refreshes it). Pokémon and its images are © Nintendo, Game Freak and The Pokémon Company; some icons were drawn by community artists. Trainer avatars come from Pokémon Showdown's trainer sprites, also bundled (`npm run avatars` refreshes them); players' custom avatars are loaded from Showdown when displayed.

Type icons (`public/types/`) are by Lugia-sea on DeviantArt, free to use.

The in-app replay player runs Pokémon Showdown's battle scripts, loaded from Showdown. Its controls (`public/sandbox/replay-player.js`) are adapted from Showdown's `replay-embed.js` by Guangcong Luo, MIT license.

## License

[MIT](LICENSE)
