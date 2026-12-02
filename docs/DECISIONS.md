# Decisions

Short architecture and design records. Newest last.

## 001. License: AGPL-3.0-or-later

The code uses the GNU Affero General Public License, version 3 or later, which is the GameStudio42 policy for a complete game. Copyright (c) 2026 Marcel Savegnago.

## 002. English is the source language

Code, comments, technical docs and commits are English. Player-facing strings are authored in English and translated to Brazilian Portuguese. The original brief was Portuguese; it is not stored in the tree. `docs/GDD.md` is the design source.

## 003. Studio layout, not a second stack

The repository follows the Vazante and Void Frontier monorepo: `apps/game`, `packages/kernel`, `packages/content`, `packages/simulation`, `packages/view3d`. The brief's `apps/web`, Colyseus server and Python gateway are not created in the foundation. Multiplayer and the commander gateway wait for their milestones.

## 004. Twenty simulation steps per second

Rendering is independent. The fixed step is 1/20 s. Excess frame time is dropped, matching the studio stepper, so a slow machine slows down instead of simulating a backlog.

## 005. Determinism without fixed-point

Checksums use a seeded sfc32 generator, stable entity order and FNV-1a over the state. IEEE-754 is accepted. Transcendental `Math` calls are linted out of the deterministic packages. Fixed-point is a later change if two engines disagree.

## 006. No language model inside a tick

Commanders, when they exist, propose plans outside the loop. The engine validates them into ordinary commands. The game remains playable with the integration absent.

## 007. Data without a schema library

Field size, movement and the demo spawns are TypeScript constants in `packages/content`. A schema library is not justified for this set of numbers.

## 008. CI checks the build and does not publish it

`.github/workflows/ci.yml` runs `pnpm check` and `pnpm build`. GitHub Pages is not configured, so a push of this foundation does not publish the boot screen as the game.

## 009. Simulation on the main thread for now

The simulation stays free of the DOM, so a worker can host it later. The first field does not add that host.

## 010. Art pipelines ship into Three.js

`docs/artcraft-pipeline.md` and `docs/blender-pipeline.md` still record Godot measurements. This game loads verified PNG sequences and GLB files in the web client. A mesh is not rotated in the client to correct an export. The scout ship spec is a pipeline example, not a Helion unit.

## 011. The first player-facing slice is select and move

Success and failure of a move order were the definition of done for that slice. It has been replaced as the boot experience by the skirmish in 012.

## 012. The boot experience is one Helion skirmish

The playable game is player against General Varek on a shared deterministic match: ore, aether, construction, production, combat, fog and a human replay. Varek uses personality weights and the same commands as the player. He is simulated again when a replay loads, so his orders are not written into the file. The enemy start is public scenario data; unit positions still have to be seen. Colyseus, the language-model gateway and Docker are not added. The match has to run without them. Numbers live in `packages/content`. Visuals stay geometric until a mesh or effect sequence passes its pipeline.

## 013. The first march waits for the opening

An unattended match used to lose its workers while the player was still learning to spend ore, and the army stayed hidden until it was already on the base. Varek still mines, builds and trains immediately. The attack-move waits until tick 2400. Defense is not delayed. The client shows Contact when an enemy unit is visible, so the arrival can be named. `pnpm sim` pins that seed's winner, tick and checksum.

## 014. A commander plan is host input between ticks

`considerCommander` reads one player's visible world and may apply one plan: produce, group or defend. Those become the same commands a human can issue. `step()` does not call it. A timeout, a malformed payload or a refusal leaves General Varek in control, and the unattended seed checksum stays pinned. The client does not connect a model. A plan is not written into the human replay. Two hosts stay in lockstep when both feed the same plan on the same tick.

## 015. The arena compares seeds before the rules draw

`runArena` plays one seed and one command list until the match ends or a step cap. The report records the winner, the tick, the checksum, both stocks of ore and the living units. Seeds `0x5eed`, `0x51eed` and `0xa11ce` share that result except the checksum, because the checksum already includes the seed and no system draws from `Rng` yet. A later draw has to update those pins. The twenty-second ceiling sits in the test. Wall time does not enter the simulation. The client is unchanged.

## 016. A refusal does not see through the fog

A reason key is information. `footprint` on an unseen site, `not_owner` on a hidden unit and `not_visible` against `unknown_unit` on an attack each told the player, or a commander, what the fog was hiding. A foreign entity out of sight now answers like a missing one. A build site must be in sight whole before units and buildings on it are checked, and the client's placement preview calls the same `siteRefusal` instead of a second check. A gather needs an explored node, matching what the client already draws. General Varek's finders choose only sites he can see; the pinned arena seeds did not change.

A human replay file is player 1 only. Before this, a file could carry orders for Varek and steer him. The same per-seat check belongs in the multiplayer host when it exists.

## 017. Unit meshes before the arena benchmarks

Milestone 6 still lacks its speed table, but the units were boxes and the player could not tell a rifleman from a rocketeer except by size. The five unit meshes go in now, before that table, because they touch only the view and do not change a rule or a checksum. Buildings, nodes and effects stay geometric.

Each spec in `tools/asset-pipeline/blender/specs/` owns its size through `unit_scale` (cells), so the client draws the model at scale 1 and does not resize it. The palette is shared: `hull`, `dark`, `glow` and `team`. The client clones `team` per unit and tints it by owner and health; geometry and the other materials are shared. Facing comes from the drawn movement in the view, since the simulation has no heading. A kind whose model is missing or fails to load keeps its box. `GLTFLoader` sits in its own `three-addons` chunk so the `three` chunk stays under the build warning.


## 018. General Varek is red

The enemy tint was a blue grey (`#8aa0b5`). On the unit meshes it nearly matched the hull, and with low health it faded further; on the minimap enemy cells were close to visible ground. The enemy is now red (`#d0504a` in the view, the same family on the minimap), apart from the player's amber, the grey hull and the cyan glow. Health still darkens the tint.

## 019. CI publishes the game to GitHub Pages

Replaces 008. The skirmish is playable, so the repository now uses the studio workflows from Vazante. `pages.yml` ("CI and Pages") runs `pnpm check` and `pnpm build` on every push and pull request, publishes `apps/game/dist` from `main` to the `gh-pages` branch, and publishes a preview under `/pr-preview/pr-<number>/` for a pull request from this repository. `pages-preview-fork.yml` publishes a fork's already built preview without checking out the fork. Vazante's `snap.yml` is not copied: this game has no desktop shell or snap.

## 020. Building meshes fill 92% of the footprint

The seven buildings follow the unit meshes. Each spec is drawn in cells: the base spans the footprint from `packages/content` at 92%, the margin the boxes used, and `unit_scale` is that longest side so normalisation changes nothing. Height stays below that side. A test fails if a model drifts from its footprint, so a footprint change in content needs a re-bake.

The client loads units and buildings through one `setModels` call. A building under construction is the model scaled in height by its progress, from 15% to full. A remembered wreck is the model at a quarter height with one shared dark material. The placement preview stays a box. Turrets do not turn: the view has no target to aim at.

## 021. Rock ridges are tiled boulders, hidden until explored

Nodes and rocks follow the building meshes. A node model fits its one cell. A rock rect from the match is not one model stretched to 10 by 24 cells: the view tiles it with boulder models a little over a cell apart, plus smaller stones in some of the gaps, so the ridge reads as scree. The ground under that rect is a stone bed in the terrain shader, a different colour from the soil, with a noisy apron past the rect and no survey line across it, instead of a dark slab. Position, turn, size and the spire share come from a hash of the boulder's place in the rect, so the ridge looks the same on every load. That hash lives in the view and never touches the simulation.

Boulders stand above the fog plane. A boulder is shown only once its cell is explored, so the black fog never shows where unexplored rock is. Until both boulder models load, each rect stays one box.

## 022. The speed table is a measurement, not a gate

Milestone 6 closes with `pnpm bench`, a Node script in `tools/bench/` that times every step of the three comparable seeds. It runs on Node's own TypeScript transform, with no new dependency. It is not part of `pnpm check` or CI. Wall time on a shared or loaded machine varies too much to fail a build, and the arena test keeps its own 20 s ceiling as the one timing gate.

The published table carries the machine, Node version and load average. Without that line, a number cannot be compared. The renderer is not timed here. A frame budget needs a real GPU and a browser, and that stays a separate, explicit session.

## 023. Combat effects are read from the world, never written to it

The simulation keeps no shot or death events, and adding them would change the checksum for a purely visual need. The client reads combat out of two consecutive states instead. A shot is a cooldown that went up: it only rises when a weapon fires, so this also holds across a multiplayer guest's two-tick views. A hit is lost hp. A death is an entity that left the world. A guest's world also loses units that walk out of sight, so there a death must be named in the view's `dead` list. `combatWatcher` in `apps/game/src/effects.ts` runs after every step, and only cells the player sees produce an effect, so the fog does not leak a fight. A killing shot shows as an explosion, not a hit, because the target is gone on that tick.

The three effects are EffectCraft renders, verified as PNG sequences, then packed into one sheet each at 128 px per frame. A sprite sheet is one texture and one request, where a sequence would be 51 files. The verifier judges an animation and warns on a still, so the sheet is recorded in its own `sheet` block of the manifest with hash, grid and frame count. The view draws each effect as a sprite through meshes and above the fog, with at most 96 alive. There is no tracer between shooter and target, because the world does not say who was shot.

## 024. Multiplayer is peer to peer, with the host's browser as the authority

Status: accepted by the owner on 2026-11-05, together with the answers in `docs/MULTIPLAYER.md`:

- a fallback broker from the start;
- milestone 7 accepts that players behind CGNAT on both ends cannot connect;
- no Varek seat online.

The match has no game server to run or pay for. The host's browser runs the only simulation and sends the guest what `observe()` would show it, extended for rendering, over a WebRTC data channel. The public EMQX MQTT broker carries only the handshake. Each handshake message is encrypted and authenticated with a key derived from a secret in the link's URL fragment. That makes a public, unauthenticated broker safe to use for setup.

Lockstep would hand both players the whole world. Host authority keeps decision 016's fog rule for the guest. The host can still read the whole map and plays without network delay, which is accepted for play between friends. A host that edits the rules is caught after the match: the guest replays the v2 file and compares checksums.

On the measured match, a view is under 2.2 KB of JSON and takes about 34 µs to build, so the host's upload is small. There is no TURN relay. Two players behind symmetric NAT or CGNAT cannot connect, and the client says so. The transport sits behind one interface, so a dedicated server can replace the host later without changing the protocol.

## 025. Neighbouring RTS art stays out; the interceptor is the one studio hull in the match

Reviewed on 2026-11-12. Star-RTS and Crônicas da Extinção share a Godot 4.7 RTS kit. Their meshes, isometric sprite sheets, faction names, maps and campaign are not shipped. Pillar 4 forbids a borrowed faction, unit or map. Their GLBs are textured and face +X in Blender; this client tints an untextured `team` material and expects the nose on +Y before export. Their Godot scripts are not ported: this client is TypeScript, and those trees carry no license for the code. The multiplayer shape they use is already milestone 7.

The studio ship kit (corvette, interceptor, heavy corvette, dreadnought) is original Blockbench work. On 2026-11-12 the owner asked for the interceptor in the match. It is a vehicle-factory unit: 100 ore, 25 aether, supply 2, faster than the scout and lighter than the walker. It uses the ground grid. The glTF is baked by `tools/asset-pipeline/blockbench/export_bbmodel.py` from the vendored `.bbmodel`, atlas, ORM and glow, then checked by `verify_glb.py`. The view multiplies the hull slightly toward the owner colour and leaves the glow map alone. The corvette, the heavy corvette and the dreadnought stay out until a unit is designed for each.

CC0 audio under Star-RTS `sounds/` is the only set with a clear license. It is not imported. Sound, if it is added later, is its own decision, and each file is listed in `docs/assets.md`.

The next roadmap work remains the two-network proof of the host match. There is still no TURN relay.

## 026. The field reads as ground; the menu is the frozen opening

On 2026-11-12 the match looked like a flat colour with a grid drawn on it, and the menu was that colour with two buttons. Vazante, Dead Sector and Void Frontier were reviewed for presentation only. Their maps, tiles and sector names stay out: pillar 4, and each of those games is a different place. What transferred is the arrangement. The ground colour is generated in the view from the cell coordinate, so ore and aether stains appear where an explored node stands and the player can tell the deposit from the plain. A line every four cells replaces the graph-paper grid. The menu draws the opening and does not step it. Stocks and orders sit on panels. A warm key and a cyan rim light the meshes that were already in the match. None of this is a new command, and the simulation checksum is unchanged.

## 027. Panels, the owner stripe, and a cue for each state change

On 2026-11-12 the seven buildings still read as one clay colour, and the five ground units did too, because the view cloned the first `team` or `hull` material and painted every slot with it. The owner colour now stays on the `team` material. The interceptor is the exception: it has no `team` slot, so the owner still shifts its `hull`. Building hulls take a panel map drawn in the view, one mark per kind, so the Blender meshes stay untextured. The selection card shows current hit points for one unit or building, and catalog damage, range and cost. Stop, mine, attack and build use inline marks. Accept, refuse, a shot and a finished building each play one synthesized tone in the client. None of this is a command, and the simulation checksum is unchanged.

## 028. Contact, the selection band, and the footprint outline

On 2026-11-12 a building still looked pasted on the ground: nothing sat under it, the selection ring was a thin line, and the build preview was a translucent slab. The view now lays a dark disc under each unit and building, draws a brighter selection band, and shows a bar over a unit only after it has lost hit points. The build preview is the footprint outline, green when the site is legal and red when it is not. None of this is a command, and the simulation checksum is unchanged.

## 029. A squad takes different cells around one footprint

On 2026-11-12 several engineers ordered to the same ore node walked to the single nearest ring cell and stood on one point, so three units drew as one. The fixed camera also stacks any two cells that share `x - y`, even when the cells themselves differ. Orders that approach a footprint (gather, return, build and chase) now reserve a free ring cell, and both those orders and a group move prefer a free camera lane when one exists. An engineer mines, delivers or builds only after the path is finished, so a crowded unit steps aside before the work timer starts. The three unattended seeds still share a winner, a tick and the stockpiles. The tick moved from 3333 to 3338. The checksums are 3280354694, 2653787263 and 3889541598.

## 030. The frontier has relief, and the grid stays flat

On 2026-11-12 the match was still a flat sheet, so the rock walls and the bases did not read as ground you could hold. A hill under each base, then a roll across the whole map, both read as too much landform. The view mesh is level again. Units, shots and the fog sit on that surface, and a click hits the mesh. Nothing in the simulation changes: paths, footprints and the checksum stay on the flat grid. A cliff that blocks movement is a later rule, not this picture.

## 031. Agent Arena uses `clientView` instead of `observe`

**Context**: `observe()` used to copy a resource node's current `amount` whenever the cell had been explored, including cells no longer in sight. `clientView()` (the multiplayer guest view, and the view the Arena sends) includes `amount` only while `canSee` is true and omits it otherwise.

**Decision**: External agents receive observations built from `clientView`. `observe()` now follows the same rule: a visible node carries its current amount, and an explored-but-not-visible node is listed without `amount`. There is no last-seen stock, because `clientView` does not store one.

**Consequences**: A commander that calls `observe()` cannot read a hidden node's current stock. The function is a read, so pinned checksums and Varek's `stepAi` path are unchanged. The Arena still builds agent observations from `clientView`.

## 032. CommanderAdapter submits via `Simulation.enqueue()`

**Context**: The `considerCommander()` function applies commands directly to the world outside `Simulation.enqueue()`, so they do NOT appear in replay v2.

**Decision**: The Arena's CommanderAdapter translates agent actions into ordinary commands and submits them via `Simulation.enqueue()`. External agent commands appear in replay v2. `considerCommander` is not called for external agents.

**Consequences**: External agent matches are fully replayable. The existing `considerCommander` API remains unchanged for any future local language-model integration in the client.

## 033. Seats remain `human|varek`; no `agent` seat type

**Context**: Adding an `agent` seat type to the engine would require changes to serialization, validation, and replay logic.

**Decision**: External agents use `human` seats. The Arena controls which process drives each seat. Varek continues to use `stepAi` with a `varek` seat.

**Consequences**: The engine remains unchanged. Arena-controlled seats and Varek-controlled seats are distinguished only by the Arena's configuration, not by the engine's seat type.

## 034. Fallback agent is distinguishable

**Context**: The approved plan requires that fallback decisions be reported separately from the agent under test, and that matches with excessive fallback share be marked invalid for benchmarking.

**Decision**: The fallback agent always returns noop actions and is identified as `"fallback"` in decision traces. Results include `ownDecisions`, `fallbackDecisions`, and `validForBenchmark`.

**Consequences**: Benchmark consumers can distinguish agent decisions from fallback decisions. A match where fallback was used heavily (default >20%) is marked invalid for benchmarking but remains recorded.

## 035. Decision trace is JSONL, not embedded in replay v2

**Context**: Replay v2 (`{ version, seed, seats, ticks, commands }`) stores only validated commands, not agent request/response cycles or metrics.

**Decision**: The Arena writes a separate JSONL trace file with `decision`, `timeout`, `fallback`, and `match_end` events. Each event includes `schemaVersion` for forward compatibility. Replay v2 remains unchanged.

**Consequences**: Replays are still reproducible without the trace. The trace provides observability for debugging, benchmarking, and analysis, but is not required to reproduce the match outcome.

## 036. Seeded variation is opt-in and is not the skirmish

**Context**: The world seed is stored and mixed into `hashState()`, but no match rule reads it. Every benchmark seed therefore plays the same two games, one per seat.

**Decision**: `Simulation.create(seed, seats, variation)` accepts `variation: 'seeded'`. The Arena sets that only when its config says `variation: 'seeded'`. The variation adds the same ore and aether bonus to both seats and shifts their nodes by opposite one-cell offsets chosen from the seed. The default argument is `'none'`, which is the published layout. Replay v2 does not grow a field; a seeded match is reproduced by creating the world with the same seed and `'seeded'`.

**Consequences**: The client, multiplayer, and the pinned skirmish checksum never take the new path. A benchmark can ask for it and get a different opening per seed without giving either seat more resources than the other.

## 037. Agents learn what their last actions did, without a schema bump

**Context**: An `agent.observe` message carried only position and hit points. An agent could not tell a finished barracks from a site, see its own queues, orders or cargo, or learn that its previous command was refused. Language-model agents repeated refused orders and trained from unfinished buildings.

**Decision**: The observation adds supply and power, own units' order and cargo, building progress and completion, own production and queue, a `remembered` flag for foreign buildings out of sight, the stock of nodes in sight, and `lastDecision`. `lastDecision` holds one result per action of the previous reply, with the engine's reason key when an action is refused. `CommanderAdapter` reads that key from `Simulation.results` after the step that applied the commands. Every new field is optional and comes from `clientView`, so nothing hidden by fog is added. `schemaVersion` stays `1.0.0`, because the Arena checks it exactly on every reply.

**Consequences**: Agents written for 1.0.0 keep working and ignore the new fields. Commands, replays, and checksums do not change. The reference agent still ignores the fields, so the published replay and the leaderboard stay valid. The Ollama example uses `complete` and `lastDecision`.

## 038. Varek has three levels, and `varek` stays the skirmish opponent

**Context**: The reference agent beat Varek in 19 of 20 leaderboard matches and lost none. The board could not tell a good agent from a better one, and a weak agent had nothing between it and a loss. Decision 033 kept the seat controls to `human | varek`.

**Decision**: `SeatControl` adds `varek_easy` and `varek_hard`. This extends 033 for Varek only; there is still no `agent` seat. `VAREK_LEVELS` in `packages/content` holds each level's plan: engineers, barracks, extra buildings, riflemen kept, wave size and first march. `stepAi` takes the level. `varek` is the normal level and issues its orders in the same sequence as before, so the skirmish, every pinned checksum and the published replay do not change. Hard was tuned until the reference agent won about a third of its matches. The leaderboard meets each agent with all three levels, and the Arena page offers them.

**Consequences**: A replay v2 file may name any of the four seat controls. An older reader refuses `varek_easy` and `varek_hard` instead of playing the wrong opponent. The skirmish from the title screen is still the normal level. The leaderboard was regenerated: its matches against `varek` are the same games as before.

## 039. Touch pans with one finger and orders on a hold

**Context**: The field treated every primary pointer drag as a selection box, and the wheel was the only zoom. A phone has no right click, no wheel and no WASD. The orders bar also started 200 px from the left, beside the minimap, so on a 360 px portrait the later actions sat off-screen. The invite link was a single-line field inside a 420 px card, so the URL was cut off even in landscape.

**Decision**: A mouse drag still draws the selection box, and the wheel, WASD and right click stay as they are. A touch or pen drag pans, a pinch zooms, a tap selects, and a hold issues the order a right click would. On a narrow screen the orders bar spans the width, in two columns, and the minimap moves to the top corner. Buttons grow to 44 px when the primary pointer is coarse. The invite link wraps onto as many lines as it needs. The ground shader does not use the reserved word `patch`.

**Consequences**: The simulation, commands and checksums do not change. Desktop mouse and keyboard input takes the same path as before. A coarse pointer sees a one-line hint that names the gestures.

## 040. Defer the external network evidence while completing the human match flow

**Context**: The 2026-11-25 review identifies session controls and production visibility as the next human-facing slice. The owner asked to proceed. Milestone 7 has implemented transport and local verification, but its remaining acceptance test needs two people on different networks, including a mobile connection. A local automated run cannot supply that evidence. Blocking all independent client work on that external session would prevent progress on the reviewed game flow.

**Decision**: Apply repository rule 12 to the milestone order: defer only milestone 7's cross-network field session and work on milestone 8 next. This supersedes the scheduling requirement in decision 025 that the two-network proof be the next work. Milestone 7 remains incomplete; the field-test acceptance criteria in decision 024 and `docs/FIELD_TEST.md` are unchanged. Finish milestone 8 before starting milestone 9. The cross-network session remains a release gate.

**Consequences**: Offline pause changes frame scheduling only; it introduces no simulation command or checksum change. Production UI reads the existing local world or guest mirror. Online matches receive no pause/restart rule: leaving a host disconnects the guest; leaving a guest pauses the host without a forfeit or reconnect. The interface explains this before leaving. The milestone's tests must distinguish local browser evidence from the outstanding external session.

## 041. Human difficulty selects existing seats; opening guidance only observes

**Context**: Milestone 9 makes the first economy/build/production loop understandable. Easy and hard already exist in content and replay v2, but the human title button previously selected normal unconditionally. Claims that Varek waits for the human to finish construction were inaccurate: his march has a minimum tick and wave size.

**Decision**: The human setup selects the existing Varek level, defaulting to normal; descriptions derive from `VAREK_LEVELS`. An optional, dismissible client guide reads own selection, barracks progress and accepted rifleman production. It never changes the world or AI timing. Restart keeps the current seats and the choice to hide guidance while resetting completion. Controls/resource help remains available in setup and the offline pause menu; resource refusals use engine keys.

**Consequences**: No simulation, command, replay schema or pinned checksum changes are needed. Difficulty survives exported replay and restart. Automated checks and browser runs validate mechanics and presentation, not the proposed usability target: five first-time-player sessions remain required before milestone 9 is fully accepted. Work stays on milestone 9 until that evidence exists; no claim about human learning is inferred from an agent or script.

## 042. Defer external learning evidence and continue with commander controls

**Context**: PR #33 implements milestone 9's difficulty and observed opening goals. Its tests and browser scenarios passed, but five first-time-player sessions remain unavailable. After being told about that pending evidence, the owner merged the PR and asked to continue. The independent next slice is milestone 10's army/economy interface.

**Decision**: Apply repository rule 12, superseding only decision 041's requirement to wait for those sessions before further development. Defer the external cohort and implement milestone 10 next. Milestone 9 remains incomplete and its proposed four-of-five learning target is unchanged. Keep both that cohort and milestone 7's two-network test as release gates. Do not start milestone 11 in this slice.

**Consequences**: Control groups, camera focus, idle-worker selection and damage notices are client state. They neither issue orders implicitly nor alter simulation rules or replay schemas. Groups keep living owned identifiers and reset when a match is replaced. Recall and idle selection never move the camera; focus is explicit. Damage notices use only own entity health and last own positions, never an attacker's hidden location. The explicit attack-move mode sends the existing validated attack-move intention on ground clicks. New shortcuts have visible controls/help and ignore editable fields and dialogs. Browser verification establishes functional behavior, not first-time-player learning or network field evidence.

## 043. Page views count the published game, by path only

**Context**: Commit `9ec6510` added GoatCounter to `apps/game/index.html` with its default settings and no record. The default counts every page that loads the script and sends the path with its query. Pull request previews under `/pr-preview/` were counted together with the published game, and a shared replay link carries the whole match in `?replay-data=`, which reached the counter. (Number 042 is taken by milestone 10 work in progress.)

**Decision**: Keep the counter as a page-view count of the published game. An inline settings script before `count.js` sets `no_onload` under `/pr-preview/` and when the query has `replay-data`. Changing the counted path is not enough there, because `count.js` also sends `location.search` in its own field. Other views are counted under `location.pathname`. GoatCounter's own rules remain: no cookies, and it skips `localhost`. No events, identifiers or gameplay measures are sent.

**Consequences**: Preview visits and replay contents no longer reach the dashboard; earlier counts include both. Opening a shared replay link is not counted. Other visits with a query, such as `?replay=`, count under the bare path but still send their query. `apps/game/test/analytics.test.ts` runs the settings against published, preview and replay addresses. Measuring first building, match completion or retry needs its own decision; the playtest notes in `docs/GAME_REVIEW.md` remain the source for those.
