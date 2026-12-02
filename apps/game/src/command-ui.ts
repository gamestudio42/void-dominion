import { buildingDef, type UnitKind } from '@void-dominion/content';
import { SIMULATION_HZ } from '@void-dominion/kernel';
import type { World } from '@void-dominion/simulation';

export const GROUP_SLOTS = [1, 2, 3, 4, 5] as const;
export interface Selection { units: number[]; building: number | null }

/** Resolve only living, owned entities. A group never stores world objects. */
export function ownSelection(world: World, seat: number, selection: Selection): Selection {
  const units = [...new Set(selection.units)].filter(id => world.units.some(u => u.id === id && u.owner === seat && u.hp > 0));
  const building = world.buildings.find(b => b.id === selection.building && b.owner === seat && b.hp > 0)?.id ?? null;
  return { units, building: units.length ? null : building };
}

export class ControlGroups {
  private groups = new Map<number, Selection>();
  reset(): void { this.groups.clear(); }
  assign(slot: number, world: World, seat: number, selection: Selection): void {
    if (!GROUP_SLOTS.some(value => value === slot)) return;
    this.groups.set(slot, ownSelection(world, seat, selection));
  }
  recall(slot: number, world: World, seat: number): Selection {
    const selection = ownSelection(world, seat, this.groups.get(slot) ?? { units: [], building: null });
    if (this.groups.has(slot)) this.groups.set(slot, selection);
    return { units: [...selection.units], building: selection.building };
  }
}

export function selectionFocus(world: World, seat: number, selection: Selection): { x: number; y: number } | null {
  const own = ownSelection(world, seat, selection);
  const building = world.buildings.find(b => b.id === own.building);
  if (building) {
    const def = buildingDef(building.kind);
    return { x: building.x + def.width / 2, y: building.y + def.height / 2 };
  }
  const units = world.units.filter(u => own.units.includes(u.id));
  return units.length ? { x: units.reduce((sum, u) => sum + u.x, 0) / units.length, y: units.reduce((sum, u) => sum + u.y, 0) / units.length } : null;
}

export function idleEngineers(world: World, seat: number): number[] {
  return world.units.filter(u => u.owner === seat && u.hp > 0 && u.kind === 'engineer' && u.order === 'idle' && u.waypoints.length === 0).map(u => u.id).sort((a, b) => a - b);
}

export function selectionRoles(world: World, seat: number, ids: ReadonlySet<number>): { kind: UnitKind; count: number }[] {
  const counts = new Map<UnitKind, number>();
  for (const u of world.units) {
    if (u.owner === seat && u.hp > 0 && ids.has(u.id)) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1);
  }
  return [...counts].map(([kind, count]) => ({ kind, count }));
}

export interface AttackNotice { x: number; y: number; tick: number; building: boolean }
interface OwnHealth extends AttackNotice { hp: number }
/** UI lifetime, in simulation ticks so pausing also pauses the notice. */
export const ATTACK_NOTICE_TICKS = 10 * SIMULATION_HZ;

/** Own HP is public to that seat. Never inspect an attacker or a foreign entity. */
export class AttackNotices {
  private previous = new Map<number, OwnHealth>();
  private notice: AttackNotice | null = null;
  reset(world: World, seat: number): void {
    this.previous.clear();
    this.notice = null;
    this.observe(world, seat);
  }
  observe(world: World, seat: number): void {
    const next = new Map<number, OwnHealth>();
    for (const b of world.buildings) {
      if (b.owner !== seat || b.hp <= 0) continue;
      const def = buildingDef(b.kind);
      next.set(b.id, { x: b.x + def.width / 2, y: b.y + def.height / 2, hp: b.hp, tick: world.tick, building: true });
    }
    for (const u of world.units) {
      if (u.owner === seat && u.hp > 0) next.set(u.id, { x: u.x, y: u.y, hp: u.hp, tick: world.tick, building: false });
    }
    // Buildings take priority over units damaged in the same observed step.
    let hit: AttackNotice | null = null;
    for (const [id, before] of this.previous) {
      const now = next.get(id);
      if (!now || now.hp < before.hp) {
        const at = now ?? before;
        if (!hit || at.building && !hit.building) hit = { x: at.x, y: at.y, tick: world.tick, building: at.building };
      }
    }
    if (hit) this.notice = hit;
    this.previous = next;
  }
  read(tick: number): AttackNotice | null {
    return this.notice && tick - this.notice.tick < ATTACK_NOTICE_TICKS ? { ...this.notice } : null;
  }
}

export type CommandShortcut = { action: 'assign' | 'recall'; slot: number } | { action: 'selection' | 'base' | 'idle' | 'alert' | 'attack' };
export function commandShortcut(code: string, ctrl: boolean, shift: boolean, alt: boolean, meta: boolean): CommandShortcut | null {
  if (alt || meta || shift) return null;
  const slot = GROUP_SLOTS.find(n => code === `Digit${n}`);
  if (slot) return { action: ctrl ? 'assign' : 'recall', slot };
  if (ctrl) return null;
  const actions = { KeyF: 'selection', KeyH: 'base', KeyI: 'idle', KeyJ: 'alert', KeyQ: 'attack' } as const;
  return code in actions ? { action: actions[code as keyof typeof actions] } : null;
}
