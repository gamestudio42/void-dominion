<p align="center">
  <img src="apps/game/public/favicon.svg" width="88" alt="Void Dominion emblem: an amber chevron on a dark field">
</p>

<h1 align="center">Void Dominion</h1>

<p align="center"><strong>Every order is checked. Every match replays exactly.</strong></p>

<p align="center">
  <a href="https://gamestudio42.github.io/void-dominion/"><img src="https://img.shields.io/badge/Play_in_browser-e0a045?style=for-the-badge&labelColor=12151c&color=e0a045" alt="Play Void Dominion"></a>
  <a href="https://github.com/gamestudio42/void-dominion/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/gamestudio42/void-dominion/pages.yml?branch=main&style=for-the-badge&labelColor=12151c&label=Pages" alt="GitHub Pages deployment status"></a>
  <a href="https://github.com/gamestudio42/void-dominion/stargazers"><img src="https://img.shields.io/github/stars/gamestudio42/void-dominion?style=for-the-badge&labelColor=12151c&color=c9a74a" alt="GitHub stars"></a>
  <a href="https://github.com/gamestudio42"><img src="https://img.shields.io/badge/Game_Studio_42-12151c?style=for-the-badge&labelColor=12151c&color=6fb6db" alt="Game Studio 42"></a>
</p>

<p align="center">
  A real-time strategy game in the browser. You command the Helion Directorate on the Erebus Frontier,
  against General Varek on the other side of the same field. Engineers mine ore, the command card builds
  and trains, and the fog keeps the enemy base hidden until you have seen it. Ore and aether pay for
  everything, supply caps what you can field, and destroying the enemy command center ends the match.
  Both sides issue the same validated orders; a refused order names its reason and spends nothing.
  No installation is needed to play, and no network or language model is required to play the bot.
</p>

<p align="center">
  <a href="https://gamestudio42.github.io/void-dominion/">
    <img src="docs/screenshots/play.svg" alt="Play Void Dominion in the browser" height="56">
  </a>
</p>

<p align="center">
  <a href="https://gamestudio42.github.io/void-dominion/">
    <img src="docs/screenshots/menu.jpg" alt="Void Dominion title screen: a skirmish against General Varek, or a link to play a friend" width="920">
  </a>
</p>

## Take the frontier

1. **Mine before you spend.** Four engineers start on the nearest ore and keep delivering to the command
   center. A finished extractor gives that patch its own drop-off, so the haul is shorter; aether needs a
   refinery touching its node before it is worth anything.
2. **Build in the order the base needs.** An extractor, a refinery, a generator, a barracks, a vehicle
   factory, a defense turret and a second command center are on the card, each with its ore and aether
   price. A site that does not fit, a missing refinery or a short wallet is refused by name, and nothing
   is charged. Start with one engineer building the barracks so the others keep mining.
3. **Watch supply and power.** Every unit takes supply, and the generator has to cover what the base
   draws. Power that falls short turns red on the top bar, and the unit that would exceed supply is
   refused.
4. **Scout, then commit.** Unexplored ground is black. Explored ground remembers enemy buildings, and
   keeps a wreck where one fell out of sight. A unit or turret only shoots what its player can see.
5. **Break the command center.** Destroy every command center the opponent owns to win. Both lost on the
   same tick is a draw. Normal Varek may begin his first march at tick 2400 (120 seconds of simulation
   time), once his army is ready. He does not wait for your first building. Easy permits its first
   march at 180 seconds; hard at 120 seconds with a larger army.

Every command is validated against ownership, bounds, path, cost and sight before it changes the world.
The simulation is deterministic: the same seed and the same command list produce the same state and the
same checksum, so a saved replay returns the exact match.

## See the frontier

<table>
<tr>
<td align="center" width="50%" valign="top">
<img src="docs/screenshots/field.jpg" alt="The Helion base at the opening, four engineers selected and mining the nearest ore" width="460"><br>
The opening: four engineers on the nearest ore, ore and supply on the top bar.
</td>
<td align="center" width="50%" valign="top">
<img src="docs/screenshots/contact.jpg" alt="General Varek's column reaches the base and the CONTATO banner appears" width="460"><br>
Contact: General Varek's first units come into sight, announced by the banner.
</td>
</tr>
</table>

## Status

The skirmish is playable end to end: mine, build, train, fight, win or lose, and save the replay to a
file. Two people can also play each other online. One hosts, sends a link, and the host's browser runs
the only simulation, so the guest only ever receives what its fog allows. At the end the guest checks
the host's replay and the result is shown as verified or not. There is no TURN relay, so two players
both behind carrier-grade NAT cannot connect.

Still open: the field test of online play across two networks ([how to run it](docs/FIELD_TEST.md)), a campaign, the Mycelian and Aether
factions, and a language-model commander. The gateway for a plan is in the simulation; this client never
calls it, and the conventional opponent keeps playing when no plan arrives.

The **Agent Arena** (`packages/arena`) allows external agents to play matches via a JSON Lines protocol
over child processes. It manages processes, applies failure policies, records decisions, and produces
reproducible replays and benchmarks. See [docs/AGENT_ARENA.md](docs/AGENT_ARENA.md) and the
[project roadmap](docs/ROADMAP.md).

## Play

Open **[gamestudio42.github.io/void-dominion](https://gamestudio42.github.io/void-dominion/)**. Choose
**Escaramuça contra o General Varek** to play the skirmish. Choose easy, normal (the default) or hard
and optionally hide the opening goals before starting. The goals follow selection, construction and
your first rifleman; they do not delay Varek. Controls and resource help are available on the title
screen and in the offline pause menu. Choose **Hospedar partida online** to create a
match and send the link to a friend. The interface follows the browser language: Portuguese and English.
A refused order leaves its reason on screen and spends nothing. The command bar's **Groups and camera** section offers five saved selections, explicit camera focus and idle-engineer cycling. Ctrl+1–5 saves a group; 1–5 recalls it, F focuses selection, H focuses the base, I cycles idle engineers, J focuses the latest attack notice and Q toggles attack-move. These shortcuts have visible buttons and ignore typing in forms.

| Action | Shortcut |
|---|---|
| Select units | left click, drag a box (`Shift` adds) |
| Move, attack, gather | right click on the ground, a unit or a node |
| Place a building | `Construir`, pick the kind, then left click on the site |
| Leave the current order mode | right click or `Esc` |
| Pause / resume the offline match | `Pause / menu`; `Esc` when no order mode is active |
| Restart or return to the title | pause menu, or the match result panel |
| Inspect training progress and waiting units | select your production building |
| Pan / zoom / focus the camera | `W` `A` `S` `D` / wheel / click the minimap |
| Stop, mine, attack, build, train | the command card |
| Tick and frames per second | `F3` |
| Save / load a replay | `Salvar replay` / `Carregar replay` (JSON file) |
| Watch a recorded match | title screen, or `?replay=` |
| Run your own agent | title screen, Arena |

On a touch screen the same actions are gestures: drag one finger to pan, pinch to zoom,
tap to select, and hold to move, attack or gather. Build and attack still finish with a tap.
The mouse, the wheel and `W` `A` `S` `D` are unchanged.

A replay file is version 2: the seed, the seats, the tick count and the human orders. Loading it
resimulates General Varek; his decisions are never stored. The build is a static site with relative
paths, so it runs from any folder, and the field is a 128×128 grid played at a fixed 20 steps per second.

The title screen can also **watch** a replay in that same view: pause, play at 1×, 2× or 4×, and drag
the bar to a tick. The bar names who won.
[Reference agent vs General Varek](https://gamestudio42.github.io/void-dominion/?replay=replays/reference-varek.json)
is the short example (seed 24301, published layout, seat 1). **Open a replay file** loads any version-2 file.
A `?replay-data=` link carries a gzip-compressed replay. The title screen's **Arena** button
runs a script you paste or load: it plays in a worker against General Varek, the reference agent
or the example agent, then exports that same version-2 file. See [Write an agent](docs/AGENT_ARENA.md#write-an-agent).

## Develop

Requires Node.js 22+ and pnpm 10.

```
pnpm install
pnpm dev        # http://localhost:5173
```

| Command | Purpose |
|---|---|
| `pnpm check` | Type check, lint and unit tests |
| `pnpm test:browser` | Production-build Chrome smoke checks, both locales and desktop resolutions (run `pnpm build` first) |
| `pnpm sim` | Plays the three pinned seeds headless and compares the reports |
| `pnpm bench` | Times every step of those seeds and prints the speed table (`docs/BENCHMARKS.md`) |
| `pnpm bench:view` | Measures the view a multiplayer host sends its guest (`docs/BENCHMARKS.md`) |
| `pnpm arena` | Run a single Agent Arena match |
| `pnpm arena:bench` | Reference agent vs Varek, 20 seeded matches |
| `pnpm arena:leaderboard` | Fixed board: roster vs Varek and each other (`docs/LEADERBOARD.md`) |
| `pnpm arena:ollama` | Ollama example vs Varek (local daemon, not CI) |
| `pnpm arena:replay` | Replay an Agent Arena match from trace |
| `pnpm build` | Static build in `apps/game/dist` |
| `pnpm preview` | Serves the build |

The simulation is a pure TypeScript package with a fixed 20 Hz step and a seeded RNG; it never touches
Three.js, React or the clock. The Three.js view and the React interface only send commands and read
state. See the [architecture](docs/ARCHITECTURE.md), the [game design](docs/GDD.md), the
[decisions](docs/DECISIONS.md), the [testing plan](docs/TESTING.md), the
[multiplayer plan](docs/MULTIPLAYER.md), the [Agent Arena](docs/AGENT_ARENA.md), the
[benchmarks](docs/BENCHMARKS.md), the [asset register](docs/assets.md) and the
[rules for agents](AGENTS.md).

## Privacy

The published game loads [GoatCounter](https://www.goatcounter.com/) to count page views. It sets
no cookies and does not count pull request previews, `localhost` or a page opened from a shared
replay link, so the match in `?replay-data=` stays in the browser. No gameplay is measured. See
decision 043 in [DECISIONS.md](docs/DECISIONS.md).

## Licence

Void Dominion is free software under the GNU Affero General Public License, version 3 or any later
version ([`AGPL-3.0-or-later`](LICENSE)). Copyright (c) 2026 Marcel Savegnago. If you run a modified
version for other people, including as a website or over a network, you must offer them its source
under the same licence.

Void Dominion is an original game. Its command loop is inspired by the real-time strategy genre; it uses
no names, art or code from another game. Code, field, models, effects and interface are original, and
every asset is listed in the [asset register](docs/assets.md).

## Files

[.claude/](.claude), [.cursor/rules/](.cursor/rules), [.github/workflows/](.github/workflows),
[.gs42/](.gs42), [.hermes/skills/](.hermes/skills), [.opencode/skills/](.opencode/skills), [.pi/](.pi),
[apps/](apps), [assets/](assets), [docs/](docs), [packages/](packages), [tools/](tools),
[.gitignore](.gitignore), [.gitmessage](.gitmessage), [.hermes.md](.hermes.md), [AGENTS.md](AGENTS.md),
[CLAUDE.md](CLAUDE.md), [LICENSE](LICENSE), [README.md](README.md), [eslint.config.js](eslint.config.js),
[gs42.json](gs42.json), [opencode.json](opencode.json), [package.json](package.json),
[pnpm-lock.yaml](pnpm-lock.yaml), [pnpm-workspace.yaml](pnpm-workspace.yaml),
[tsconfig.base.json](tsconfig.base.json), [tsconfig.json](tsconfig.json),
[tsconfig.sim.json](tsconfig.sim.json), [tsconfig.web.json](tsconfig.web.json),
[vitest.config.ts](vitest.config.ts)
