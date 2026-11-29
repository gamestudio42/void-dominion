import { describe, expect, it } from 'vitest';
import { clientView, makeUnit, Simulation } from '@void-dominion/simulation';
import { AttackNotices, ATTACK_NOTICE_TICKS, ControlGroups, commandShortcut, idleEngineers, ownSelection, selectionFocus, selectionRoles } from '../src/command-ui.ts';
import { createMirror } from '../src/mirror.ts';

describe('commander interface selection', () => {
  it('stores independent groups of owned units or a building, pruning death and ownership changes', () => {
    const sim = Simulation.create();
    const [one, two] = sim.world.units.filter(u => u.owner === 1);
    const foreign = sim.world.units.find(u => u.owner === 2)!;
    const hall = sim.world.buildings[0]!;
    const groups = new ControlGroups();
    const selection = { units: [one!.id, two!.id, foreign.id, one!.id], building: hall.id };
    groups.assign(1, sim.world, 1, selection);
    selection.units.length = 0;
    expect(groups.recall(1, sim.world, 1)).toEqual({ units: [one!.id, two!.id], building: null });
    one!.hp = 0;
    two!.owner = 2;
    expect(groups.recall(1, sim.world, 1)).toEqual({ units: [], building: null });
    groups.assign(2, sim.world, 1, { units: [], building: hall.id });
    expect(groups.recall(2, sim.world, 1).building).toBe(hall.id);
    sim.world.buildings = [];
    expect(groups.recall(2, sim.world, 1).building).toBeNull();
    expect(ownSelection(sim.world, 1, { units: [foreign.id], building: 999 })).toEqual({ units: [], building: null });
  });

  it('clears groups on a new match even when entity identifiers are reused', () => {
    const sim = Simulation.create();
    const groups = new ControlGroups();
    groups.assign(1, sim.world, 1, { units: [sim.world.units[0]!.id], building: null });
    groups.reset();
    expect(groups.recall(1, Simulation.create().world, 1).units).toEqual([]);
  });

  it('finds idle workers from orders and paths, and summarizes mixed unit roles', () => {
    const sim = Simulation.create();
    const own = sim.world.units.filter(u => u.owner === 1);
    expect(idleEngineers(sim.world, 1)).toEqual([]);
    own[0]!.order = 'idle';
    own[1]!.order = 'idle'; own[1]!.waypoints = [{ x: 1, y: 2 }];
    own[2]!.order = 'idle'; own[2]!.hp = 0;
    const soldier = makeUnit(sim.world, 1, 'rifleman', 20, 90);
    sim.world.units.push(soldier);
    expect(idleEngineers(sim.world, 1)).toEqual([own[0]!.id]);
    expect(selectionRoles(sim.world, 1, new Set([own[0]!.id, own[2]!.id, soldier.id]))).toEqual([{ kind: 'engineer', count: 1 }, { kind: 'rifleman', count: 1 }]);
  });

  it('focuses only own living selection without changing commands or simulation hashes', () => {
    const sim = Simulation.create();
    const control = Simulation.create();
    const groups = new ControlGroups();
    const alerts = new AttackNotices();
    const ids = sim.world.units.filter(u => u.owner === 1).map(u => u.id);
    groups.assign(1, sim.world, 1, { units: ids, building: null });
    expect(selectionFocus(sim.world, 1, { units: [], building: sim.world.buildings[1]!.id })).toBeNull();
    expect(selectionFocus(sim.world, 1, { units: [], building: sim.world.buildings[0]!.id })).not.toBeNull();
    for (let tick = 0; tick < 100; tick++) {
      expect(selectionFocus(sim.world, 1, groups.recall(1, sim.world, 1))).not.toBeNull();
      idleEngineers(sim.world, 1);
      alerts.observe(sim.world, 1);
      sim.step(); control.step();
      expect(sim.hashState()).toBe(control.hashState());
    }
    expect(sim.log).toEqual(control.log);
  });

  it('maps visible shortcuts without consuming modified browser keys', () => {
    expect(commandShortcut('Digit2', true, false, false, false)).toEqual({ action: 'assign', slot: 2 });
    expect(commandShortcut('Digit2', false, false, false, false)).toEqual({ action: 'recall', slot: 2 });
    expect(commandShortcut('KeyF', false, false, false, false)).toEqual({ action: 'selection' });
    expect(commandShortcut('KeyF', true, false, false, false)).toBeNull();
    expect(commandShortcut('Digit2', false, false, false, true)).toBeNull();
    expect(commandShortcut('KeyI', false, false, true, false)).toBeNull();
  });
});

describe('own damage notices', () => {
  it('ignores foreign damage, tracks own damage and expires without following an attacker', () => {
    const sim = Simulation.create();
    const alerts = new AttackNotices();
    alerts.reset(sim.world, 1);
    const foreign = sim.world.units.find(u => u.owner === 2)!;
    foreign.hp -= 10;
    alerts.observe(sim.world, 1);
    expect(alerts.read(sim.world.tick)).toBeNull();
    const own = sim.world.units[0]!;
    own.hp -= 5;
    sim.world.tick++;
    alerts.observe(sim.world, 1);
    const notice = alerts.read(sim.world.tick)!;
    expect(notice).toEqual({ x: own.x, y: own.y, tick: sim.world.tick, building: false });
    foreign.x = 64;
    own.x += 5;
    alerts.observe(sim.world, 1);
    expect(alerts.read(sim.world.tick)).toEqual(notice);
    expect(alerts.read(sim.world.tick + ATTACK_NOTICE_TICKS)).toBeNull();
  });

  it('prioritizes damaged buildings and reports destruction using the last own location', () => {
    const sim = Simulation.create();
    const alerts = new AttackNotices();
    alerts.reset(sim.world, 1);
    sim.world.units[0]!.hp--;
    const hall = sim.world.buildings[0]!;
    hall.hp--;
    alerts.observe(sim.world, 1);
    expect(alerts.read(0)?.building).toBe(true);
    const last = alerts.read(0)!;
    sim.world.tick = 1;
    sim.world.buildings = sim.world.buildings.filter(b => b.id !== hall.id);
    alerts.observe(sim.world, 1);
    expect(alerts.read(1)).toEqual({ ...last, tick: 1 });
    alerts.reset(sim.world, 1);
    expect(alerts.read(1)).toBeNull();
  });

  it('matches a fog-filtered guest mirror and never alerts when enemies leave sight', () => {
    const sim = Simulation.create();
    const mirror = createMirror(sim.world.seed, 1);
    const local = new AttackNotices();
    const remote = new AttackNotices();
    mirror.apply(clientView(sim.world, 1, true), sim.world.explored[0]);
    local.reset(sim.world, 1); remote.reset(mirror.world, 1);
    sim.world.units[0]!.hp -= 3;
    sim.world.units = sim.world.units.filter(u => u.owner === 1);
    mirror.apply(clientView(sim.world, 1, true), sim.world.explored[0]);
    local.observe(sim.world, 1); remote.observe(mirror.world, 1);
    expect(remote.read(0)).toEqual(local.read(0));
    expect(remote.read(0)).not.toBeNull();
  });
});
