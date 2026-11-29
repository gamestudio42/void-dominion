import {
  BUILDINGS,
  ENEMY_ID,
  MAP_SIZE,
  MATCH,
  PLAYER_ID,
  buildingDef,
  unitDef,
  type BuildingKind,
  type UnitKind,
  type VarekLevel,
} from '@void-dominion/content';
import { FIXED_DT, SIMULATION_HZ } from '@void-dominion/kernel';
import { HostSession, type Channels, type GuestSession } from '@void-dominion/net';
import type { CommandBody } from '@void-dominion/protocol';
import {
  Simulation,
  canSee,
  canSeeFootprint,
  deserializeReplay,
  isWalkable,
  type ReplayFile,
  powerGive,
  powerTake,
  serializeReplay,
  siteRefusal,
  supplyCap,
  supplyUsed,
  varekLevel,
  type Command,
  type World,
} from '@void-dominion/simulation';
import { createField } from '@void-dominion/view3d';
import { createCues } from './audio.ts';
import { AttackNotices, ControlGroups, GROUP_SLOTS, commandShortcut, idleEngineers, ownSelection, selectionFocus, selectionRoles, type AttackNotice } from './command-ui.ts';
import { combatWatcher, EFFECT_SHEETS, type CombatEffect } from './effects.ts';
import {
  emptyGesture,
  fingerDown,
  fingerHold,
  fingerMove,
  fingerUp,
  groundShift,
  HOLD_MS,
  TOUCH_SLOP,
  type Gesture,
} from './gestures.ts';
import { messagesFor, reasonText, reasonHelp } from './locales.ts';
import { OpeningGuide, skirmishSeats, type OpeningStep } from './opening.ts';
import { createMirror } from './mirror.ts';
import { BUILDING_MODELS, TERRAIN_MODELS, UNIT_MODELS } from './models.ts';
import { productionCard, SessionClock, type ProductionCard } from './session-ui.ts';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TrainChoice {
  kind: UnitKind;
  ore: number;
  aether: number;
}

export type OrderMode = 'none' | 'attack' | 'build';

export interface SelectionCard {
  title: string;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  ore: number;
  aether: number;
  production?: ProductionCard | null;
}

export interface FieldUi {
  groups: { slot: number; count: number }[];
  idleCount: number;
  canFocus: boolean;
  attackNotice: AttackNotice | null;
  orderFeedback: 'pending' | 'accepted' | 'refused' | null;
  roles: { kind: UnitKind; count: number }[];
  paused: boolean;
  opening: OpeningStep | null;
  difficulty: VarekLevel | null;
  rejectionHelp: string | null;
  selectedLabel: string;
  rejection: string | null;
  debug: boolean;
  tick: number;
  fps: number;
  box: Box | null;
  ore: number;
  aether: number;
  supplyUsed: number;
  supplyCap: number;
  powerGive: number;
  powerTake: number;
  clock: string;
  mode: OrderMode;
  buildKind: BuildingKind | null;
  buildOpen: boolean;
  trains: TrainChoice[];
  card: SelectionCard | null;
  contact: boolean;
  banner: 'victory' | 'defeat' | 'draw' | null;
  /** Which side of an online match this window plays, or null offline. */
  online: 'host' | 'guest' | null;
  /** Round trip to the other player, in milliseconds. */
  latency: number | null;
  /** The other player's connection closed. */
  peerGone: boolean;
  /** The guest's check of the host's replay, once the match ended. Both sides show it. */
  audit: 'ok' | 'failed' | null;
  /** Why the audit failed, for the copied note. */
  auditReason: string | null;
  /** Selected ICE candidate types. Null until stats exist, and on an in-memory pipe. */
  iceLocal: string | null;
  iceRemote: string | null;
  /** Times the connection reported disconnected or failed. */
  drops: number;
  /** Set while a recorded match is playing. Null in a live match. */
  playback: {
    playing: boolean;
    speed: 1 | 2 | 4;
    tick: number;
    length: number;
    outcome: string;
  } | null;
}

/**
 * Offline, this window runs the match against Varek. As host it runs the match for both
 * seats and serves the guest. As guest it runs no simulation and draws the host's views.
 */
export type FieldMode =
  | { kind: 'offline'; difficulty?: VarekLevel; guidance?: boolean }
  | { kind: 'poster' }
  | { kind: 'host'; channels: Channels }
  | { kind: 'guest'; session: GuestSession }
  | { kind: 'replay'; file: ReplayFile };

/** Localhost only. The field-test session uses it to issue ordinary commands. */
interface DevDrive {
  order(cmd: Command): void;
  read(): {
    tick: number;
    checksum: number | null;
    seats: readonly string[] | null;
    opening: OpeningStep | null;
    selection: { units: number[]; building: number | null };
    attackNotice: AttackNotice | null;
    winner: number;
    ore: number;
    reason: string | null;
    units: { id: number; owner: number; kind: string; x: number; y: number }[];
    buildings: { id: number; owner: number; kind: string; x: number; y: number }[];
  };
  project(x: number, y: number): Point;
}

export interface FieldActions {
  assignGroup(slot: number): void;
  recallGroup(slot: number): void;
  focusSelection(): void;
  focusBase(): void;
  selectIdle(): void;
  focusAttack(): void;
  togglePause(): void;
  dismissGuidance(): void;
  restart(): void;
  stop(): void;
  mine(): void;
  attack(): void;
  toggleBuild(): void;
  chooseBuild(kind: BuildingKind): void;
  produce(kind: UnitKind): void;
  cancel(): void;
  saveReplay(): void;
  loadReplay(text: string): void;
  togglePlayback(): void;
  setPlaybackSpeed(speed: 1 | 2 | 4): void;
  seekPlayback(tick: number): void;
}

interface Point {
  x: number;
  y: number;
}

const DRAG_SLOP = 5;
const PICK_RADIUS = 28;
/** A host sends a view every second tick. */
const VIEW_MS = 2000 * FIXED_DT;
const PING_MS = 2000;

/** Runs the match and the view. Selection and the command card stay here; they are not rules. */
export function startField(
  canvas: HTMLCanvasElement,
  minimap: HTMLCanvasElement,
  onUi: (ui: FieldUi) => void,
  language: string,
  actions: { current: FieldActions | null },
  fieldMode: FieldMode = { kind: 'offline' },
): () => void {
  const messages = messagesFor(language);
  const poster = fieldMode.kind === 'poster';
  const cues = createCues();
  const guest = fieldMode.kind === 'guest' ? fieldMode.session : null;
  /** The seat this window plays. */
  const me = guest ? guest.seat : PLAYER_ID;
  const replayFile = fieldMode.kind === 'replay' ? fieldMode.file : null;
  const replayFinal = replayFile ? Simulation.replay(replayFile.commands, replayFile.ticks, replayFile) : null;
  let sim: Simulation | null = guest
    ? null
    : replayFile
      ? Simulation.replay(replayFile.commands, 0, replayFile)
      : Simulation.create(MATCH.seed, fieldMode.kind === 'host' ? ['human', 'human'] : skirmishSeats(fieldMode.kind === 'offline' ? fieldMode.difficulty : undefined));
  const mirror = guest ? createMirror(guest.seed, me) : null;
  if (mirror && guest?.view) mirror.apply(guest.view, guest.explored);
  let world: World = sim ? sim.world : mirror!.world;
  const channels = fieldMode.kind === 'host' ? fieldMode.channels : null;
  const host = sim && channels ? new HostSession(sim, ENEMY_ID, channels, () => performance.now()) : null;
  const home = MATCH.bases[me - 1]!;
  const view = createField(canvas, MAP_SIZE, { x: home.cc.x + 6, z: home.cc.y + 2 });
  view.setRocks(world.rocks);
  view.setModels({ ...UNIT_MODELS, ...BUILDING_MODELS, ...TERRAIN_MODELS });
  view.setEffectSheets(EFFECT_SHEETS);
  let watchCombat = combatWatcher(me);
  watchCombat(world);
  const guide = new OpeningGuide(fieldMode.kind === 'offline' && fieldMode.guidance !== false);
  const sessionClock = new SessionClock(fieldMode.kind === 'offline');
  const groups = new ControlGroups();
  const attacks = new AttackNotices();
  attacks.reset(world, me);
  let lastIdle: number | null = null;
  let orderFeedback: FieldUi['orderFeedback'] = null;
  const selected = new Set<number>();
  const keys = new Set<string>();
  const blot = document.createElement('canvas');
  blot.width = MAP_SIZE;
  blot.height = MAP_SIZE;
  let previous = capture();
  let current = capture();
  /** The latest order: its ticket while unanswered, then the reason it was refused, or null. */
  let pendingTicket: number | null = null;
  let pendingMark: Point | null = null;
  let lastReason: string | null = null;
  let marker: { cell: Point; accepted: boolean } | null = null;
  let hideRejection = false;
  let peerGone = false;
  let viewAt = performance.now();
  let pingAt = 0;
  let iceAt = 0;
  let iceLocal: string | null = null;
  let iceRemote: string | null = null;
  let reported: 'ok' | 'failed' | null = null;
  let reportedReason: string | null = null;
  if (host) {
    host.onReport = (audit) => {
      reported = audit.ok ? 'ok' : 'failed';
      reportedReason = audit.ok ? null : audit.reason;
    };
  }
  let note: string | null = null;
  let debug = false;
  let box: Box | null = null;
  let mode: OrderMode = 'none';
  let buildKind: BuildingKind | null = null;
  let buildOpen = false;
  let selectedBuilding: number | null = null;
  let hover: Point | null = null;
  let drag: { x: number; y: number; moved: boolean; pointerId: number } | null = null;
  let gesture: Gesture = emptyGesture();
  let holdTimer = 0;
  let lastUi = '';
  let fps = 0;
  let fpsStamp = performance.now();
  let frames = 0;
  let lastAlpha = 0;
  let stopped = false;
  let replayPlaying = true;
  let replaySpeed: 1 | 2 | 4 = 1;
  let replayCursor = 0;

  function replayOutcome(): string {
    if (!replayFinal || !replayFile) return '';
    const winner = replayFinal.world.winner;
    if (winner === 0) return messages.replay_undecided;
    if (winner < 0) return messages.replay_draw;
    const name = varekLevel(replayFile.seats[winner - 1]!) ? messages.replay_varek : messages.replay_seat(winner);
    return messages.replay_winner(name);
  }

  function replayCursorAt(tick: number): number {
    if (!replayFile) return 0;
    let index = 0;
    while (index < replayFile.commands.length && replayFile.commands[index]!.tick < tick) index += 1;
    return index;
  }

  function applyReplayCommands(): void {
    if (!replayFile || !sim) return;
    while (replayCursor < replayFile.commands.length && replayFile.commands[replayCursor]!.tick === world.tick) {
      sim.enqueue(replayFile.commands[replayCursor]!.cmd);
      replayCursor += 1;
    }
  }

  function adoptReplay(next: Simulation): void {
    sim = next;
    world = next.world;
    resetCommandUi();
    replayCursor = replayCursorAt(world.tick);
    watchCombat = combatWatcher(me);
    watchCombat(world);
    previous = capture();
    current = capture();
    selected.clear();
    selectedBuilding = null;
    sessionClock.reset();
  }

  function capture(): Map<number, Point> {
    const positions = new Map<number, Point>();
    for (const unit of world.units) positions.set(unit.id, { x: unit.x, y: unit.y });
    return positions;
  }

  function selectedIds(): number[] {
    return [...selected].sort((a, b) => a - b);
  }

  function engineerIds(): number[] {
    return selectedIds().filter((id) => world.units.find((unit) => unit.id === id)?.kind === 'engineer');
  }

  function playing(): boolean {
    return world.winner === 0;
  }

  function issue(cmd: Command, mark: Point | null): void {
    if (replayFile || !playing() || peerGone || sessionClock.paused) return;
    hideRejection = false;
    note = null;
    orderFeedback = 'pending';
    pendingMark = mark;
    if (guest) {
      const { playerId: _seat, ...body } = cmd;
      pendingTicket = guest.command(body as CommandBody);
    } else pendingTicket = sim!.enqueue(cmd);
  }

  /** The verdict on the latest order: from the step's results here, or from the host's ack. */
  function settle(ticket: number, reason: string | null): void {
    if (ticket !== pendingTicket) return;
    pendingTicket = null;
    lastReason = reason;
    orderFeedback = reason === null ? 'accepted' : 'refused';
    marker = pendingMark ? { cell: pendingMark, accepted: reason === null } : null;
    if (poster) return;
    if (reason) cues.refuse();
    else cues.accept();
  }

  function shownUnits(alpha: number) {
    const draws = [];
    for (const unit of world.units) {
      const cellX = Math.floor(unit.x);
      const cellY = Math.floor(unit.y);
      if (unit.owner !== me && !canSee(world, me, cellX, cellY)) continue;
      const from = previous.get(unit.id) ?? unit;
      const to = current.get(unit.id) ?? unit;
      draws.push({
        id: unit.id,
        x: from.x + (to.x - from.x) * alpha,
        y: from.y + (to.y - from.y) * alpha,
        owner: unit.owner,
        kind: unit.kind,
        selected: selected.has(unit.id),
        hp: unit.hp,
        maxHp: unitDef(unit.kind).hp,
      });
    }
    return draws;
  }

  function shownBuildings() {
    const draws = [];
    for (const building of world.buildings) {
      const def = buildingDef(building.kind);
      const seen = building.owner === me || canSeeFootprint(world, me, building.x, building.y, def.width, def.height);
      if (!seen) continue;
      draws.push({
        id: building.id,
        kind: building.kind,
        x: building.x,
        y: building.y,
        width: def.width,
        height: def.height,
        owner: building.owner,
        progress: def.buildTicks > 0 ? building.progress / def.buildTicks : 1,
        selected: selectedBuilding === building.id,
        wreck: false,
        hp: building.hp,
        maxHp: def.hp,
      });
    }
    for (const ghost of world.memory[me - 1] ?? []) {
      if (ghost.owner === me || draws.some((draw) => draw.id === ghost.id)) continue;
      const def = buildingDef(ghost.kind);
      draws.push({
        id: ghost.id,
        kind: ghost.kind,
        x: ghost.x,
        y: ghost.y,
        width: def.width,
        height: def.height,
        owner: ghost.owner,
        progress: ghost.wreck || def.buildTicks === 0 ? 0 : ghost.progress / def.buildTicks,
        selected: false,
        wreck: ghost.wreck,
        hp: ghost.hp,
        maxHp: def.hp,
      });
    }
    return draws;
  }

  function shownNodes() {
    const explored = world.explored[me - 1]!;
    return world.nodes
      .filter((node) => node.amount > 0 && explored[node.y * MAP_SIZE + node.x] === 1)
      .map((node) => ({ id: node.id, x: node.x, y: node.y, kind: node.kind }));
  }

  function roundTrip(): number | null {
    const value = guest ? guest.latency : host?.latency;
    return value === null || value === undefined ? null : Math.round(value);
  }

  function banner(): FieldUi['banner'] {
    if (world.winner === 0) return null;
    if (world.winner === me) return 'victory';
    if (world.winner < 0) return 'draw';
    return 'defeat';
  }

  function selectionCard(): SelectionCard | null {
    if (selectedBuilding !== null) {
      const building = world.buildings.find((entry) => entry.id === selectedBuilding);
      if (!building) return null;
      const def = buildingDef(building.kind);
      const name = messages.buildingName(building.kind);
      const title =
        building.progress < def.buildTicks
          ? messages.constructing(name, Math.floor((building.progress / def.buildTicks) * 100))
          : name;
      return { title, hp: building.hp, maxHp: def.hp, damage: def.damage, range: def.range, ore: def.ore, aether: def.aether, production: productionCard(world, building, me) };
    }
    const units = world.units.filter((unit) => selected.has(unit.id) && unit.hp > 0);
    if (units.length === 0) return null;
    const kind = units[0]!.kind;
    if (!units.every((unit) => unit.kind === kind)) {
      return { title: messages.selected(units.length), hp: 0, maxHp: 0, damage: 0, range: 0, ore: 0, aether: 0 };
    }
    const def = unitDef(kind);
    const name = messages.unitName(kind);
    const one = units.length === 1 ? units[0]! : null;
    return {
      title: one ? name : messages.group(units.length, name),
      hp: one ? one.hp : 0,
      maxHp: one ? def.hp : 0,
      damage: def.damage,
      range: def.range,
      ore: def.ore,
      aether: def.aether,
    };
  }

  function trainChoices(): TrainChoice[] {
    if (selectedBuilding === null) return [];
    const building = world.buildings.find((entry) => entry.id === selectedBuilding);
    if (!building || building.owner !== me) return [];
    const def = buildingDef(building.kind);
    if (building.progress < def.buildTicks) return [];
    return def.produces.map((kind) => ({ kind, ore: unitDef(kind).ore, aether: unitDef(kind).aether }));
  }

  function clock(tick: number): string {
    const total = Math.floor(tick / SIMULATION_HZ);
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  function hear(effects: CombatEffect[]): void {
    let shot = false;
    let built = false;
    for (const effect of effects) {
      view.addEffect(effect.kind, effect.x, effect.y, effect.height, effect.size);
      if (effect.kind === 'muzzle_flash') shot = true;
      if (effect.kind === 'build_complete') built = true;
    }
    if (poster) return;
    if (shot) cues.shot();
    if (built) cues.built();
  }

  function enemyVisible(): boolean {
    for (const unit of world.units) {
      if (unit.owner === me) continue;
      if (canSee(world, me, Math.floor(unit.x), Math.floor(unit.y))) return true;
    }
    return false;
  }

  function publish(): void {
    const stock = world.players.find((entry) => entry.id === me);
    const trains = trainChoices();
    const card = selectionCard();
    const next: FieldUi = {
      groups: GROUP_SLOTS.map(slot => {
        const group = groups.recall(slot, world, me);
        return { slot, count: group.units.length + (group.building === null ? 0 : 1) };
      }),
      idleCount: idleEngineers(world, me).length,
      canFocus: selectionFocus(world, me, { units: selectedIds(), building: selectedBuilding }) !== null,
      attackNotice: attacks.read(world.tick),
      orderFeedback: hideRejection ? null : orderFeedback,
      roles: selectionRoles(world, me, selected),
      paused: sessionClock.paused,
      opening: guide.read(world, me, selected, selectedBuilding),
      difficulty: fieldMode.kind === 'offline' && sim ? varekLevel(sim.seats[1]) : null,
      rejectionHelp: note || pendingTicket !== null || hideRejection ? null : reasonHelp(messages, lastReason),
      selectedLabel: card?.title ?? '',
      card,
      rejection: note ?? (pendingTicket !== null || hideRejection ? null : reasonText(messages, lastReason)),
      debug,
      tick: world.tick,
      fps,
      box,
      ore: stock?.ore ?? 0,
      aether: stock?.aether ?? 0,
      supplyUsed: supplyUsed(world, me),
      supplyCap: supplyCap(world, me),
      powerGive: powerGive(world, me),
      powerTake: powerTake(world, me),
      clock: clock(world.tick),
      mode,
      buildKind,
      buildOpen,
      trains,
      contact: enemyVisible(),
      banner: banner(),
      online: fieldMode.kind === 'host' || fieldMode.kind === 'guest' ? fieldMode.kind : null,
      latency: roundTrip(),
      peerGone,
      audit: guest?.audit ? (guest.audit.ok ? 'ok' : 'failed') : reported,
      auditReason: guest?.audit ? (guest.audit.ok ? null : guest.audit.reason) : reportedReason,
      iceLocal,
      iceRemote,
      drops: channels?.drops() ?? guest?.drops() ?? 0,
      playback: replayFile
        ? { playing: replayPlaying, speed: replaySpeed, tick: world.tick, length: replayFile.ticks, outcome: replayOutcome() }
        : null,
    };
    const key = JSON.stringify(next);
    if (key === lastUi) return;
    lastUi = key;
    onUi(next);
  }

  function siteOk(kind: BuildingKind, at: Point): boolean {
    return siteRefusal(world, me, kind, at) === null;
  }

  function paint(alpha: number): void {
    /** The view paints seat 1 amber and seat 2 red; each window sees itself in amber. */
    const tint = <T extends { owner: number }>(draw: T): T => (me === PLAYER_ID ? draw : { ...draw, owner: draw.owner === me ? PLAYER_ID : ENEMY_ID });
    view.setUnits(shownUnits(alpha).map(tint));
    view.setBuildings(shownBuildings().map(tint));
    view.setNodes(shownNodes());
    const explored = world.explored[me - 1]!;
    const visible = world.visible[me - 1]!;
    view.setFog(explored, visible);
    if (mode === 'build' && buildKind && hover) {
      const def = BUILDINGS[buildKind];
      view.setGhost({ x: hover.x, y: hover.y, width: def.width, height: def.height, ok: siteOk(buildKind, hover) });
    } else view.setGhost(null);
    const cell = pendingTicket === null && marker ? marker.cell : null;
    const raised = cell !== null && !isWalkable(world.blocked, cell.x, cell.y);
    view.setMarker(cell, marker?.accepted ?? false, raised);
    view.render();
    drawMinimap();
  }

  function drawMinimap(): void {
    const ctx = blot.getContext('2d');
    const board = minimap.getContext('2d');
    if (!ctx || !board) return;
    const image = ctx.createImageData(MAP_SIZE, MAP_SIZE);
    const explored = world.explored[me - 1]!;
    const visible = world.visible[me - 1]!;
    for (let index = 0; index < MAP_SIZE * MAP_SIZE; index++) {
      const offset = index * 4;
      const seen = visible[index] === 1;
      const known = explored[index] === 1;
      image.data[offset] = seen ? 132 : known ? 78 : 24;
      image.data[offset + 1] = seen ? 146 : known ? 86 : 28;
      image.data[offset + 2] = seen ? 162 : known ? 98 : 34;
      image.data[offset + 3] = 255;
    }
    const paintCell = (x: number, y: number, red: number, green: number, blue: number) => {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return;
      const offset = (y * MAP_SIZE + x) * 4;
      image.data[offset] = red;
      image.data[offset + 1] = green;
      image.data[offset + 2] = blue;
    };
    for (const rock of world.rocks) {
      for (let y = rock.y; y < rock.y + rock.height; y++) {
        for (let x = rock.x; x < rock.x + rock.width; x++) {
          if (explored[y * MAP_SIZE + x] !== 1) continue;
          paintCell(x, y, 74, 64, 54);
        }
      }
    }
    for (const building of shownBuildings()) {
      for (let y = building.y; y < building.y + building.height; y++) {
        for (let x = building.x; x < building.x + building.width; x++) {
          paintCell(x, y, building.owner === me ? 196 : 176, building.owner === me ? 140 : 64, building.owner === me ? 70 : 58);
        }
      }
    }
    for (const unit of shownUnits(lastAlpha)) {
      paintCell(Math.floor(unit.x), Math.floor(unit.y), unit.owner === me ? 240 : 236, unit.owner === me ? 190 : 92, unit.owner === me ? 90 : 80);
    }
    ctx.putImageData(image, 0, 0);
    board.imageSmoothingEnabled = false;
    board.clearRect(0, 0, minimap.width, minimap.height);
    board.drawImage(blot, 0, 0, minimap.width, minimap.height);
  }

  function unitsIn(rect: Box, alpha: number): number[] {
    const ids: number[] = [];
    for (const unit of shownUnits(alpha)) {
      if (unit.owner !== me) continue;
      const screen = view.project(unit.x, unit.y, 0.35);
      if (screen.x >= rect.left && screen.x <= rect.left + rect.width && screen.y >= rect.top && screen.y <= rect.top + rect.height) {
        ids.push(unit.id);
      }
    }
    return ids;
  }

  function pick(clientX: number, clientY: number, alpha: number, owner: number | null): number | null {
    let best: number | null = null;
    let bestDistance = PICK_RADIUS;
    for (const unit of shownUnits(alpha)) {
      if (owner !== null && unit.owner !== owner) continue;
      const screen = view.project(unit.x, unit.y, 0.35);
      const dx = screen.x - clientX;
      const dy = screen.y - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = unit.id;
      }
    }
    return best;
  }

  function ownBuildingAt(clientX: number, clientY: number): number | null {
    return pickBuilding(clientX, clientY, true);
  }

  function enemyBuildingAt(clientX: number, clientY: number): number | null {
    return pickBuilding(clientX, clientY, false);
  }

  function pickBuilding(clientX: number, clientY: number, own: boolean): number | null {
    const ground = view.groundAt(clientX, clientY);
    if (ground) {
      const x = Math.floor(ground.x);
      const y = Math.floor(ground.y);
      for (const building of world.buildings) {
        if ((building.owner === me) !== own) continue;
        const def = buildingDef(building.kind);
        if (x < building.x || y < building.y || x >= building.x + def.width || y >= building.y + def.height) continue;
        if (!own && !canSeeFootprint(world, me, building.x, building.y, def.width, def.height)) continue;
        return building.id;
      }
    }
    let best: number | null = null;
    let bestDistance = 72;
    for (const building of world.buildings) {
      if ((building.owner === me) !== own) continue;
      const def = buildingDef(building.kind);
      if (!own && !canSeeFootprint(world, me, building.x, building.y, def.width, def.height)) continue;
      const screen = view.project(building.x + def.width / 2, building.y + def.height / 2, 0.7);
      const dx = screen.x - clientX;
      const dy = screen.y - clientY;
      const distance = Math.hypot(dx, dy);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = building.id;
      }
    }
    return best;
  }

  function selectIds(ids: number[], add: boolean): void {
    note = null;
    if (!add) {
      selected.clear();
      selectedBuilding = null;
    }
    for (const id of ids) selected.add(id);
    if (ids.length > 0) selectedBuilding = null;
    hideRejection = true;
  }

  function cellAt(clientX: number, clientY: number): Point | null {
    const ground = view.groundAt(clientX, clientY);
    if (!ground) return null;
    return { x: Math.floor(ground.x), y: Math.floor(ground.y) };
  }

  function orderAt(clientX: number, clientY: number): void {
    const ids = selectedIds();
    if (!playing() || sessionClock.paused) return;
    if (ids.length === 0) { selectionHint(); return; }
    const enemy = pick(clientX, clientY, lastAlpha, null);
    const enemyUnit = enemy === null ? null : world.units.find((unit) => unit.id === enemy && unit.owner !== me);
    if (enemyUnit) {
      issue({ type: 'attack', playerId: me, unitIds: ids, targetId: enemyUnit.id }, { x: Math.floor(enemyUnit.x), y: Math.floor(enemyUnit.y) });
      return;
    }
    const cell = cellAt(clientX, clientY);
    if (!cell) return;
    const structure = enemyBuildingAt(clientX, clientY);
    if (structure !== null) {
      issue({ type: 'attack', playerId: me, unitIds: ids, targetId: structure }, cell);
      return;
    }
    const node = world.nodes.find((entry) => entry.x === cell.x && entry.y === cell.y && entry.amount > 0);
    const miners = engineerIds();
    if (node && miners.length > 0 && mode !== 'attack') {
      issue({ type: 'gather', playerId: me, unitIds: miners, nodeId: node.id }, cell);
      return;
    }
    const military = ids.every((id) => {
      const unit = world.units.find((entry) => entry.id === id);
      return unit ? unitDef(unit.kind).damage > 0 : false;
    });
    issue(
      military || mode === 'attack'
        ? { type: 'attack_move', playerId: me, unitIds: ids, to: cell }
        : { type: 'move', playerId: me, unitIds: ids, to: cell },
      cell,
    );
  }

  function place(clientX: number, clientY: number): void {
    if (!buildKind || !playing()) return;
    const cell = cellAt(clientX, clientY);
    if (!cell) return;
    const miners = engineerIds();
    const ids = miners.length > 0 ? miners : selectedIds();
    if (ids.length === 0) { selectionHint(); return; }
    issue({ type: 'build', playerId: me, unitIds: ids, kind: buildKind, at: cell }, cell);
  }

  function nearestOre(): number | null {
    const anchor = world.units.find((unit) => selected.has(unit.id) && unit.kind === 'engineer');
    if (!anchor) return null;
    let best: number | null = null;
    let bestDist = Infinity;
    for (const node of world.nodes) {
      if (node.kind !== 'ore' || node.amount <= 0) continue;
      const dx = node.x - anchor.x;
      const dy = node.y - anchor.y;
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = node.id;
      }
    }
    return best;
  }

  function selectionHint(): void {
    note = messages.select_units;
    publish();
  }

  function cancelMode(): void {
    clearHold();
    gesture = emptyGesture();
    mode = 'none';
    buildKind = null;
    buildOpen = false;
    drag = null;
    box = null;
    keys.clear();
  }

  function togglePause(): void {
    if (!playing()) return;
    sessionClock.toggle();
    cancelMode();
    lastTime = performance.now();
    publish();
  }

  function resetCommandUi(): void {
    groups.reset();
    attacks.reset(world, me);
    lastIdle = null;
    orderFeedback = null;
  }

  function focusSelection(): void {
    const point = selectionFocus(world, me, { units: selectedIds(), building: selectedBuilding });
    if (point) view.focus(point.x, point.y);
  }

  actions.current = {
    assignGroup(slot) {
      if (sessionClock.paused || !playing() || replayFile) return;
      groups.assign(slot, world, me, { units: selectedIds(), building: selectedBuilding });
      publish();
    },
    recallGroup(slot) {
      if (sessionClock.paused || !playing() || replayFile) return;
      const group = groups.recall(slot, world, me);
      if (group.units.length === 0 && group.building === null) return;
      cancelMode();
      selectIds(group.units, false);
      selectedBuilding = group.building;
      publish();
    },
    focusSelection,
    focusBase() {
      const building = world.buildings.find(b => b.owner === me && b.hp > 0 && b.kind === 'command_center');
      const point = selectionFocus(world, me, { units: [], building: building?.id ?? null });
      if (point) view.focus(point.x, point.y);
    },
    selectIdle() {
      if (sessionClock.paused || !playing() || replayFile) return;
      const ids = idleEngineers(world, me);
      if (!ids.length) return;
      const id = ids[(ids.indexOf(lastIdle ?? -1) + 1) % ids.length]!;
      lastIdle = id;
      cancelMode();
      selectIds([id], false);
      publish();
    },
    focusAttack() {
      const point = attacks.read(world.tick);
      if (point) view.focus(point.x, point.y);
    },
    togglePause,
    dismissGuidance() { guide.dismiss(); publish(); },
    restart() {
      if (fieldMode.kind !== 'offline' || !sim) return;
      adoptReplay(Simulation.create(world.seed, sim.seats));
      guide.reset();
      cancelMode();
      pendingTicket = null;
      pendingMark = null;
      marker = null;
      lastReason = null;
      hideRejection = false;
      note = null;
      hover = null;
      lastTime = performance.now();
      view.focus(home.cc.x + 6, home.cc.y + 2);
      publish();
    },
    stop() {
      const ids = selectedIds();
      if (ids.length === 0) { selectionHint(); return; }
      issue({ type: 'stop', playerId: me, unitIds: ids }, null);
    },
    mine() {
      const miners = engineerIds();
      const ids = miners.length > 0 ? miners : selectedIds();
      const nodeId = nearestOre();
      if (ids.length === 0) { selectionHint(); return; }
      if (nodeId === null) { note = messages.select_engineer; publish(); return; }
      const node = world.nodes.find((entry) => entry.id === nodeId);
      issue({ type: 'gather', playerId: me, unitIds: ids, nodeId }, node ? { x: node.x, y: node.y } : null);
    },
    attack() {
      if (selectedIds().length === 0) { selectionHint(); return; }
      mode = mode === 'attack' ? 'none' : 'attack';
      if (mode === 'attack') buildKind = null;
      publish();
    },
    toggleBuild() {
      buildOpen = !buildOpen;
      if (!buildOpen) {
        mode = 'none';
        buildKind = null;
      }
      publish();
    },
    chooseBuild(kind) {
      buildKind = kind;
      mode = 'build';
      buildOpen = true;
      publish();
    },
    produce(kind) {
      if (selectedBuilding === null) return;
      issue({ type: 'produce', playerId: me, buildingId: selectedBuilding, kind }, null);
    },
    cancel() {
      cancelMode();
      publish();
    },
    saveReplay() {
      const text = sim ? serializeReplay(sim.log, world.tick, { seed: world.seed, seats: sim.seats }) : guest?.end?.replay;
      if (!text) return;
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'void-dominion-replay.json';
      link.click();
      URL.revokeObjectURL(url);
    },
    togglePlayback() {
      if (!replayFile) return;
      if (!replayPlaying && (world.tick >= replayFile.ticks || world.winner !== 0)) adoptReplay(Simulation.replay(replayFile.commands, 0, replayFile));
      replayPlaying = !replayPlaying;
      publish();
    },
    setPlaybackSpeed(speed) {
      if (!replayFile) return;
      replaySpeed = speed;
      publish();
    },
    seekPlayback(tick) {
      if (!replayFile || !sim) return;
      const target = Math.max(0, Math.min(replayFile.ticks, Math.floor(tick)));
      if (target < world.tick || world.winner !== 0) adoptReplay(Simulation.replay(replayFile.commands, target, replayFile));
      else {
        while (world.tick < target && world.winner === 0) {
          applyReplayCommands();
          sim.step();
        }
        replayCursor = replayCursorAt(world.tick);
        previous = capture();
        current = previous;
        sessionClock.reset();
      }
      publish();
    },
    loadReplay(text) {
      if (fieldMode.kind !== 'offline') return;
      const file = deserializeReplay(text);
      if (!file) {
        note = messages.replay_invalid;
        publish();
        return;
      }
      sim = Simulation.replay(file.commands, file.ticks, file);
      world = sim.world;
      resetCommandUi();
      guide.reset();
      watchCombat = combatWatcher(me);
      watchCombat(world);
      previous = capture();
      current = capture();
      selected.clear();
      selectedBuilding = null;
      mode = 'none';
      buildKind = null;
      buildOpen = false;
      pendingTicket = null;
      marker = null;
      lastReason = null;
      note = null;
      sessionClock.reset();
      lastTime = performance.now();
      publish();
    },
  };

  function selectPoint(clientX: number, clientY: number, add: boolean): void {
    const id = pick(clientX, clientY, lastAlpha, me);
    if (id !== null) {
      selectIds([id], add);
      return;
    }
    const building = ownBuildingAt(clientX, clientY);
    if (building !== null) {
      if (!add) selected.clear();
      selectedBuilding = building;
      note = null;
      hideRejection = true;
      return;
    }
    if (!add) {
      selected.clear();
      selectedBuilding = null;
    }
  }

  /** Right-click order: leave build or attack mode, then move, attack or gather. */
  function commandAt(clientX: number, clientY: number): void {
    if (mode !== 'none') {
      mode = 'none';
      buildKind = null;
      buildOpen = false;
    }
    orderAt(clientX, clientY);
  }

  function touchLike(event: PointerEvent): boolean {
    return event.pointerType === 'touch' || event.pointerType === 'pen';
  }

  function clearHold(): void {
    if (holdTimer === 0) return;
    window.clearTimeout(holdTimer);
    holdTimer = 0;
  }

  function armHold(): void {
    clearHold();
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      if (stopped) return;
      const step = fingerHold(gesture);
      gesture = step.gesture;
      if (step.order) commandAt(step.order.x, step.order.y);
    }, HOLD_MS);
  }

  function panByScreen(x0: number, y0: number, x1: number, y1: number): void {
    const shiftBy = groundShift(view.groundAt(x0, y0), view.groundAt(x1, y1));
    if (shiftBy) {
      view.shift(shiftBy.x, shiftBy.y);
      return;
    }
    view.panPixels(x1 - x0, y1 - y0);
  }

  function zoomAbout(factor: number, x: number, y: number): void {
    const before = view.groundAt(x, y);
    view.zoomScale(factor);
    const shiftBy = groundShift(before, view.groundAt(x, y));
    if (shiftBy) view.shift(shiftBy.x, shiftBy.y);
  }

  function beginTouch(event: PointerEvent): void {
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone. The gesture still tracks the event.
    }
    const step = fingerDown(gesture, event.pointerId, { x: event.clientX, y: event.clientY });
    gesture = step.gesture;
    if (gesture.pinch !== null || gesture.primary !== event.pointerId) clearHold();
    else armHold();
  }

  function moveTouch(event: PointerEvent): void {
    event.preventDefault();
    const wasStill = !gesture.moved;
    const step = fingerMove(gesture, event.pointerId, { x: event.clientX, y: event.clientY }, TOUCH_SLOP);
    gesture = step.gesture;
    if (wasStill && gesture.moved) clearHold();
    const at = gesture.pinch?.mid ?? gesture.last;
    if (step.pan && at && (step.pan.x !== 0 || step.pan.y !== 0)) panByScreen(at.x - step.pan.x, at.y - step.pan.y, at.x, at.y);
    if (step.zoom !== null && gesture.pinch && Math.abs(step.zoom - 1) > 0.0001) zoomAbout(step.zoom, gesture.pinch.mid.x, gesture.pinch.mid.y);
  }

  function endTouch(event: PointerEvent, commit: boolean): void {
    clearHold();
    const step = fingerUp(gesture, event.pointerId, commit);
    gesture = step.gesture;
    if (!step.tap) return;
    if (mode === 'build') {
      place(step.tap.x, step.tap.y);
      return;
    }
    if (mode === 'attack') {
      orderAt(step.tap.x, step.tap.y);
      mode = 'none';
      return;
    }
    selectPoint(step.tap.x, step.tap.y, false);
  }

  function onPointerDown(event: PointerEvent): void {
    if (sessionClock.paused || !playing() && !replayFile) return;
    if (touchLike(event)) {
      beginTouch(event);
      return;
    }
    if (event.button !== 0) return;
    if (mode === 'build' || mode === 'attack') return;
    drag = { x: event.clientX, y: event.clientY, moved: false, pointerId: event.pointerId };
    canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent): void {
    const cell = cellAt(event.clientX, event.clientY);
    hover = cell;
    if (touchLike(event)) {
      moveTouch(event);
      return;
    }
    if (!drag || event.pointerId !== drag.pointerId) return;
    const width = event.clientX - drag.x;
    const height = event.clientY - drag.y;
    if (!drag.moved && Math.abs(width) < DRAG_SLOP && Math.abs(height) < DRAG_SLOP) return;
    drag.moved = true;
    box = {
      left: width < 0 ? event.clientX : drag.x,
      top: height < 0 ? event.clientY : drag.y,
      width: Math.abs(width),
      height: Math.abs(height),
    };
  }

  function onPointerUp(event: PointerEvent): void {
    if (sessionClock.paused || !playing() && !replayFile) return;
    if (touchLike(event)) {
      endTouch(event, true);
      return;
    }
    if (event.button === 2) {
      if (mode !== 'none') {
        mode = 'none';
        buildKind = null;
        buildOpen = false;
      }
      if (!drag?.moved) orderAt(event.clientX, event.clientY);
      return;
    }
    if (mode === 'build') {
      place(event.clientX, event.clientY);
      return;
    }
    if (mode === 'attack') {
      orderAt(event.clientX, event.clientY);
      mode = 'none';
      return;
    }
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.moved && box) selectIds(unitsIn(box, lastAlpha), event.shiftKey);
    else selectPoint(event.clientX, event.clientY, event.shiftKey);
    box = null;
    drag = null;
  }

  function onKey(event: KeyboardEvent, down: boolean): void {
    if (!down) keys.delete(event.code);
    if (event.target instanceof Element && event.target.closest('input, textarea, select, dialog, [contenteditable]:not([contenteditable="false"])')) { keys.clear(); return; }
    if (event.repeat && down) return;
    if (event.code === 'F3' && down) {
      debug = !debug;
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape' && down) {
      if (mode !== 'none' || buildOpen) cancelMode();
      else togglePause();
      publish();
      event.preventDefault();
      return;
    }
    if (sessionClock.paused) return;
    if (down && !replayFile && playing()) {
      const shortcut = commandShortcut(event.code, event.ctrlKey, event.shiftKey, event.altKey, event.metaKey);
      if (shortcut) {
        event.preventDefault();
        const controls = actions.current!;
        if (shortcut.action === 'assign') controls.assignGroup(shortcut.slot);
        else if (shortcut.action === 'recall') controls.recallGroup(shortcut.slot);
        else if (shortcut.action === 'selection') controls.focusSelection();
        else if (shortcut.action === 'base') controls.focusBase();
        else if (shortcut.action === 'idle') controls.selectIdle();
        else if (shortcut.action === 'alert') controls.focusAttack();
        else controls.attack();
        return;
      }
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'KeyW' || event.code === 'KeyA' || event.code === 'KeyS' || event.code === 'KeyD') {
      if (down) keys.add(event.code);
      else keys.delete(event.code);
      event.preventDefault();
    }
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    view.zoomBy(event.deltaY);
  }

  function onMap(event: PointerEvent): void {
    const rect = minimap.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * MAP_SIZE;
    const y = ((event.clientY - rect.top) / rect.height) * MAP_SIZE;
    view.focus(x, y);
  }

  let lastTime = performance.now();
  let frame = 0;

  function tick(now: number): void {
    if (stopped) return;
    const elapsed = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    frames += 1;
    if (now - fpsStamp >= 250) {
      fps = Math.round((frames * 1000) / (now - fpsStamp));
      frames = 0;
      fpsStamp = now;
    }
    const pan = 24 * elapsed;
    if (keys.has('KeyA')) view.pan(-pan, 0);
    if (keys.has('KeyD')) view.pan(pan, 0);
    if (keys.has('KeyW')) view.pan(0, pan);
    if (keys.has('KeyS')) view.pan(0, -pan);

    /** A host waits for a guest who dropped; a guest only draws. */
    const stepping = Boolean(sim) && !poster && !(host && peerGone) && (!replayFile || (replayPlaying && world.winner === 0 && world.tick < replayFile.ticks));
    const stepped = sessionClock.advance(elapsed, stepping);
    const steps = replayFile ? stepped.steps * replaySpeed : stepped.steps;
    if (sim && steps > 0) {
      previous = current;
      for (let i = 0; i < steps; i++) {
        if (replayFile && (world.winner !== 0 || world.tick >= replayFile.ticks)) {
          replayPlaying = false;
          break;
        }
        if (replayFile) applyReplayCommands();
        sim.step();
        host?.afterStep();
        hear(watchCombat(world));
        attacks.observe(world, me);
        if (pendingTicket !== null && sim.results.has(pendingTicket)) settle(pendingTicket, sim.results.get(pendingTicket) ?? null);
      }
      current = capture();
      forget();
    }
    if ((guest || host) && now - pingAt >= PING_MS) {
      pingAt = now;
      if (guest) guest.ping(now);
      else host?.ping(now);
    }
    if ((channels || guest) && now - iceAt >= PING_MS) {
      iceAt = now;
      const readIce = channels ? channels.ice() : guest!.ice();
      void readIce.then((ends) => {
        if (!ends) return;
        iceLocal = ends.local;
        iceRemote = ends.remote;
      });
    }
    lastAlpha = guest ? Math.min(1, (now - viewAt) / VIEW_MS) : stepped.alpha;
    paint(lastAlpha);
    publish();
    frame = requestAnimationFrame(tick);
  }

  /** Drop selections of units and buildings that are gone. */
  function forget(): void {
    const own = ownSelection(world, me, { units: selectedIds(), building: selectedBuilding });
    selectedBuilding = own.building;
    selected.clear();
    for (const id of own.units) selected.add(id);
  }

  if (guest && mirror) {
    guest.onView = (next) => {
      previous = current;
      mirror.apply(next, guest.explored);
      current = capture();
      viewAt = performance.now();
      hear(watchCombat(world, new Set(next.dead ?? [])));
      attacks.observe(world, me);
      forget();
    };
    guest.onAck = (ack) => settle(ack.seq, ack.reason);
    guest.onEnd = (end) => {
      mirror.world.winner = end.winner;
      if (end.tick > mirror.world.tick) mirror.world.tick = end.tick;
    };
  }
  if (channels) channels.reliable.onClose(() => (peerGone = true));
  if (guest) guest.onClose(() => (peerGone = true));

  const clearKeys = () => keys.clear();
  const keyDown = (event: KeyboardEvent) => onKey(event, true);
  const keyUp = (event: KeyboardEvent) => onKey(event, false);
  const onContextMenu = (event: Event) => event.preventDefault();
  const onPointerCancel = (event: PointerEvent) => {
    if (!touchLike(event)) return;
    endTouch(event, false);
  };
  const preventGesture = (event: Event) => event.preventDefault();
  if (!poster) {
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: false });
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('gesturestart', preventGesture);
    canvas.addEventListener('gesturechange', preventGesture);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    minimap.addEventListener('pointerdown', onMap);
    window.addEventListener('blur', clearKeys);
    window.addEventListener('focusin', clearKeys);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
  }
  window.addEventListener('resize', view.resize);

  const dev = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
  const devWindow = window as Window & { __vd?: DevDrive; __vdToken?: object };
  const devToken = {};
  if (dev && !poster) {
    devWindow.__vdToken = devToken;
    devWindow.__vd = {
      project(x, y) { return view.project(x, y, 0.35); },
      order(cmd) {
        issue(cmd, null);
      },
      read() {
        const stock = world.players.find((player) => player.id === me);
        return {
          tick: world.tick,
          checksum: sim?.hashState() ?? null,
          seats: sim?.seats ?? null,
          opening: guide.read(world, me, selected, selectedBuilding),
          selection: { units: selectedIds(), building: selectedBuilding },
          attackNotice: attacks.read(world.tick),
          winner: world.winner,
          ore: stock?.ore ?? 0,
          reason: lastReason,
          units: world.units.filter((unit) => unit.hp > 0).map((unit) => ({ id: unit.id, owner: unit.owner, kind: unit.kind, x: unit.x, y: unit.y })),
          buildings: world.buildings.filter((building) => building.hp > 0).map((building) => ({ id: building.id, owner: building.owner, kind: building.kind, x: building.x, y: building.y })),
        };
      },
    };
  }

  paint(0);
  publish();
  frame = requestAnimationFrame(tick);

  return () => {
    stopped = true;
    actions.current = null;
    cancelAnimationFrame(frame);
    clearHold();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('gesturestart', preventGesture);
    canvas.removeEventListener('gesturechange', preventGesture);
    canvas.removeEventListener('wheel', onWheel);
    minimap.removeEventListener('pointerdown', onMap);
    window.removeEventListener('blur', clearKeys);
    window.removeEventListener('focusin', clearKeys);
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    window.removeEventListener('resize', view.resize);
    host?.close();
    cues.dispose();
    // Development runs this effect twice. A stale cleanup must not drop the live hook.
    if (devWindow.__vdToken === devToken) delete devWindow.__vd;
    view.dispose();
  };
}
