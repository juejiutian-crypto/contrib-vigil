# Contrib Vigil

**Your GitHub contribution graph is tonight's level.**

Type any GitHub username and the last 53 weeks of that contribution graph become a five-minute survival game: you are a firefly in the dark, every week of the year is about six seconds of the night, busy weeks send more shadows, and the busiest day of the year summons the boss. Keep the light alive until dawn.

<a href="https://juejiutian-crypto.github.io/contrib-vigil/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/sample-dark.svg">
    <img alt="A bot playing through a year of contributions" src="docs/sample.svg">
  </picture>
</a>

The card above is what the project puts on a profile README: a bot plays your year, the weeks it survives light up, and the card says where its light went out. Then it asks the visitor to do better.

[中文说明](README.zh-CN.md)

## Three ways to use it

**1. Play.** Open <https://juejiutian-crypto.github.io/contrib-vigil/>, type a username, press Start. A link with `?user=NAME` opens that person's level directly, so a level can be shared as a challenge. The same graph always gives the same level, so two people playing `?user=NAME` face the same night.

**2. Watch.** Press "Watch the bot play" and the built-in bot plays the level. Touch the controls at any time to take over.

**3. Put it on your profile.** A GitHub Action plays your year with the bot once a day and writes an animated SVG card. The card links to your level.

## How a year becomes a level

| In your graph | In the game |
| --- | --- |
| One week | About 5.7 seconds of the night. The whole run is 5 minutes. |
| Contributions in a week | How fast shadows spawn that week, relative to your own busiest week. A quiet week is a breather. |
| Your busiest weeks (up to 6) | A swarm that surrounds you, with a banner naming the week. |
| Your busiest single day | The moment the boss, the Nightmare, arrives. |
| Your longest streak | A tougher boss. |
| Total contributions | A small overall difficulty bonus, on a log scale, so heavy committers still get a playable level. |

All of it is in one file, [`src/level/LevelGen.js`](src/level/LevelGen.js), with the numbers gathered in a `TUNING` block at the top.

## Controls

| | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag on the left half |
| Shoot | Aim with the mouse, hold the left button | Drag on the right half |
| Dash | Space | Bottom-right button |
| Upgrades | 1 / 2 / 3 when the bar appears | Tap a card |
| Other | Esc pause, M mute | |

## Add the card to your profile README

1. In your profile repository (the one named after your login), create `.github/workflows/contrib-vigil.yml` with the content of [`examples/contrib-vigil.yml`](examples/contrib-vigil.yml). It runs once a day and pushes the card to a branch called `output`.
2. Add this to your profile `README.md`, replacing `YOUR_NAME` three times:

```html
<a href="https://juejiutian-crypto.github.io/contrib-vigil/?user=YOUR_NAME">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/YOUR_NAME/YOUR_NAME/output/contrib-vigil-dark.svg">
    <img alt="Contrib Vigil" src="https://raw.githubusercontent.com/YOUR_NAME/YOUR_NAME/output/contrib-vigil.svg">
  </picture>
</a>
```

Action inputs:

| Input | Default | Meaning |
| --- | --- | --- |
| `github_user_name` | owner of the repository | Whose graph to use |
| `github_token` | the workflow's own token | Used only to read the public contribution calendar |
| `output_dir` | `dist` | Where the files are written |
| `lang` | `en` | Text on the card: `en` or `zh` |

The Action writes three files: `contrib-vigil.svg` (light), `contrib-vigil-dark.svg`, and `contrib-vigil.json` (the calendar, which the play page reads so your level always matches your card).

## Run it yourself

The game has no build step. Download the repository and open `index.html`, or serve the folder with any static file server.

The card generator is a plain Node script with no npm dependencies (Node 18 or newer):

```bash
# From the GitHub API (needs a token in GITHUB_TOKEN; public data only)
GITHUB_TOKEN=... node bin/contrib-vigil.js --user YOUR_NAME --out dist

# Without the network: a sample calendar generated from the name
node bin/contrib-vigil.js --user YOUR_NAME --demo --out dist

# From a saved calendar file
node bin/contrib-vigil.js --user YOUR_NAME --calendar calendar.json --out dist
```

## Where the data comes from

- **The Action and the CLI** ask the official GitHub GraphQL API for the contribution calendar, using the workflow's token. Only public contribution counts per day are read.
- **The play page** cannot hold a token, so it tries two public sources for the username you type: first the `contrib-vigil.json` that the Action published in that user's profile repository, then the public [github-contributions-api](https://github.com/grubersjoe/github-contributions-api). If neither answers, it builds a sample level from the name and says so on screen.
- Nothing is sent anywhere else. Best scores, the language choice and the last username stay in your browser's local storage.

## How it is built

No framework and no bundler: plain scripts loaded in order by `index.html`, sharing one namespace.

```
src/core/    EventBus, StateMachine, object pools, spatial hash, seeded RNG, i18n
src/data/    config, enemies, weapons, base wave table, all UI text (zh + en)
src/sim/     the game simulation. No DOM, no engine: it runs the same in the browser and in Node
src/level/   Calendar.js (normalize any calendar format, stats) and LevelGen.js (calendar → level)
src/bot/     the bot player, and a headless runner that plays a full level and reports week by week
src/render/  SvgCard.js: calendar + level + bot report → animated SVG (pure string building)
src/net/     the browser-side calendar sources
src/view/    Phaser 3 rendering, effects, audio
src/ui/      DOM screens, HUD, input. UI only emits intent events; app/main.js turns them into actions
bin/         the CLI the Action runs
```

Because the simulation is deterministic and engine-free, the bot in the Action plays the real game, not an imitation of it: the card shows what actually happened in your level.

## Tests

```bash
npm test          # unit tests + a UI flow test in a tiny fake DOM, no dependencies to install
npm run soak      # 30 full bot games on sample calendars: balance and performance numbers
```

## Status

Version 0.1. The level generator, the bot, the card generator and the page flow are covered by the tests above. Not yet exercised against the live services: the GitHub GraphQL call in the CLI, the Action running on GitHub, and the two browser data sources.

## Credits and license

[MIT](LICENSE). The game underneath is Firefly Vigil, an original survival game by the same author. Rendering uses [Phaser 3](https://phaser.io) (MIT), included in `vendor/`.
