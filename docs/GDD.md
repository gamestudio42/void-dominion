# Game design

## Fantasy

You are a commander of the Helion Directorate on the Erebus Frontier. You take and hold ground by spending ore and aether faster than a rival can answer. Inferred from the project brief.

## Pillars

1. **Direct command.** Select, order, read the result, order again. The game is fun with no language model.
2. **One simulation.** Humans, bots and later commanders use the same validated commands. Hidden information stays hidden.
3. **Reproducible matches.** The same seed and the same command list produce the same state.
4. **An original frontier.** Helion industry, ore, aether and, later, void instability. No borrowed faction, unit or map.

## Loop

Scout, gather, build, produce, fight, expand.

The beat this build changes is the whole skirmish: gather ore, spend it, train soldiers, and lose the match if the command center falls. Success is ore rising and a building or unit appearing after you pay. Failure is a refused order whose reason stays on screen, or a command center destroyed by the opponent.

## What this build does

- Starts a Helion versus Helion skirmish on the 128×128 field. The human is player 1. General Varek, a weight-driven opponent, is player 2. Human setup offers the existing easy/normal/hard plans with normal as default. Optional opening goals read own selection, barracks construction and rifleman production; dismissing them does not change the match.
- Engineers already mine the nearest ore. Ore is delivered to a command center or a finished extractor. Aether needs a finished refinery touching the node. A squad sent to one footprint takes different cells around it, and prefers cells the camera does not stack, so several units do not draw as one. An engineer mines, delivers or builds only after stopping.
- Builds the Helion roster from `packages/content`: extractor, refinery, generator, barracks, factory, turret and a second command center. Barracks and the factory train the combat units.
- Fights with hit points, armor and cooldown. A unit or turret only shoots what its player can see. Destroying every command center of a player ends the match. Both lost on the same tick is a draw.
- Hides unexplored ground. Explored ground keeps a memory of enemy buildings, including a wreck if one falls out of sight.
- Records the human's commands. Loading that file resimulates Varek; his orders are not stored.
- The title screen opens an Arena. A pasted or loaded script issues the same commands, against Varek or another agent, and the match ends as a version-2 replay.
- Normal Varek can march from tick 2400 (120 simulation seconds) once his wave is ready; he does not inspect human construction. Easy permits the first march at 180 seconds, hard at 120 seconds. Shows Contact when an enemy unit is visible.
- Pins the unattended seed: `pnpm sim` checks that the same winner, tick and checksum come back.
- Accepts one produce, group or defend plan between ticks. The plan becomes an ordinary command and cannot see hidden units. The client does not consult a model.
- Compares three unattended seeds headless. They end on the same tick. The checksum changes with the seed, because no rule draws from the random stream yet.
- Shows ore, aether, supply, power and the match clock in one panel. The command card stops, mines, attacks, builds and trains. WASD pans, the wheel zooms, F3 shows tick and FPS. A coarse pointer pans with one finger, zooms with a pinch, selects with a tap and orders with a hold. On a narrow screen the command card spans the width so every action stays on screen.
- Five client control groups store owned units or a building. Ctrl+1–5 assigns and 1–5 recalls without camera movement; F focuses selection, H focuses a surviving command center, I cycles idle engineers, J focuses the latest own damage and Q toggles attack-move. Each shortcut has an on-screen equivalent and help. Selection cards explain unit roles, including mixed groups, and orders show pending/accepted/refused feedback. Attack notices show where an owned entity took damage, not where a hidden attacker is.
- The offline pause menu stops simulation scheduling and offers resume, replay export, restart and return to title. Escape cancels an active order mode first, then opens the pause menu. Victory and defeat explain the command-center outcome and offer another match. Online leave controls explain disconnection; they do not pause both players, forfeit or reconnect.
- A selected building shows construction progress, its current training job and seconds remaining, the waiting queue and a power-shortage warning. These are reads of the simulation or guest mirror. The interface explains the objective and prompts for selection when an order has no selected unit.
- Paints the ground in the view: irregular regolith that does not lock to the cell lattice, a faint survey line every four cells that fades on scree, a stain on an explored ore or aether node, and a stone bed with a soft apron under each rock ridge. The ground mesh is level. The menu is that opening, frozen, until a match starts. Building hulls carry a panel map drawn in the view; the owner colour stays on the team stripe. A selected unit or building shows hit points, damage, range and cost. A disc sits under each mesh, the selection band is brighter, and a unit draws a bar only after it loses hit points. The build preview is the footprint outline. Accept, refuse, a shot and a finished building each play one short synthesized tone.

## What this build does not do

No language model is connected. Meshes and sprites from other RTS projects are not used. The vehicle factory trains an interceptor: the studio hull, with its atlas, on the same ground grid as the other vehicles. The other three hulls in that kit are not units. Two people can play each other online: one hosts and shares a link, and the host's browser runs the match (`docs/MULTIPLAYER.md`). The five Helion ground units and the interceptor, plus seven buildings, are meshes. Ground units are low-poly and tinted by owner. The interceptor keeps the studio atlas and only shifts that colour toward its owner. Units turn toward their movement; buildings rise from the ground while under construction and flatten into a dark wreck in memory. Resource nodes and the rock ridges use meshes from the same pipeline. Shots, hits and deaths play EffectCraft sprite sheets: a muzzle flash, a spark burst and an explosion, only where the player can see. A finished building and a newly trained unit of the player play a beam of light from a ring on the ground. An engineer of the player that drops ore at a depot plays a small gold pulse.

## Factions

Helion Directorate is the only faction on the field: mechanised units, turrets, long-range guns and a modular base. Mycelian and Aether remain design notes.

## Hypothesis

The player will mine, refuse an illegal building, and spend ore on a structure or a soldier before Varek's army arrives. Contact stays off until an enemy unit is visible. Revert the opening delay if the command center still dies before the march tick, or if the player loses without ever seeing the army.
