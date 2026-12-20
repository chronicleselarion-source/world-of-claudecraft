import { describe, expect, it, vi } from 'vitest';
import { addAccountPlayer } from '../server/account_player_join';
import { personalHunterBowBonuses, PERSONAL_HUNTER_BOW_ID as bow } from '../src/sim/content/personal_hunter_bow';
import { rangedAutoProfile } from '../src/sim/combat/form_swing';
import { spellHasteMult } from '../src/sim/combat/spell_combat';
import { MOBS } from '../src/sim/data';
import { createMob } from '../src/sim/entity';
import { Sim } from '../src/sim/sim';
import type { Entity } from '../src/sim/types';
import { EMPTY_TEST_WORLD } from './sim_shared';

const fresh = () => new Sim({ seed: 42, playerClass: 'hunter', noPlayer: true, autoEquip: false });
const meta = { accountBuddyOwned: [], appearance: null };

describe('private realm hunter bow', () => {
  it('is bound to the configured hunter and persists without issuing a duplicate', () => {
    vi.stubEnv('WOC_TEST_ACCESS', 'test-private-realm');
    vi.stubEnv('WOC_PERSONAL_BOW_CHARACTER', 'Testhunter');
    try {
      const sim = fresh();
      const p1 = addAccountPlayer(sim, 100, 1, 'hunter', 'Testhunter', null, meta);
      const p2 = addAccountPlayer(sim, 101, 2, 'hunter', 'Anyoneelse', null, meta);
      expect(sim.countItem(bow, p1)).toBe(1);
      expect(sim.countItem(bow, p2)).toBe(0);
      expect(sim.meta(p1)!.inventory.find((s) => s.itemId === bow)?.instance?.boundTo).toBe(p1);
      expect(sim.meta(p1)!.copper - sim.meta(p2)!.copper).toBe(52_500_000);
      const state = sim.serializeCharacter(p1)!;
      expect(state.privateRealmGoldGrant).toBe(2);
      // A character who got the bow on the previous release before the gold
      // still receives the gold once, without getting a second bow.
      const bowOnly = { ...state, copper: state.copper - 52_500_000, privateRealmGoldGrant: undefined };
      const prior = fresh();
      const priorPid = addAccountPlayer(prior, 100, 1, 'hunter', 'Testhunter', bowOnly, meta);
      expect(prior.countItem(bow, priorPid)).toBe(1);
      expect(prior.meta(priorPid)!.copper).toBe(state.copper);
      const goldAlreadyReceived = {
        ...state, copper: state.copper - 50_000_000, privateRealmGoldGrant: true as const,
      };
      const priorGold = fresh();
      const priorGoldPid = addAccountPlayer(priorGold, 100, 1, 'hunter', 'Testhunter', goldAlreadyReceived, meta);
      expect(priorGold.meta(priorGoldPid)!.copper).toBe(state.copper);
      expect(priorGold.countItem(bow, priorGoldPid)).toBe(1);
      const restored = fresh();
      const pid = addAccountPlayer(restored, 100, 1, 'hunter', 'Testhunter', state, meta);
      expect(restored.countItem(bow, pid)).toBe(1);
      expect(restored.meta(pid)!.copper).toBe(state.copper);
      vi.stubEnv('WOC_TEST_ACCESS', '');
      const publicSim = fresh();
      const publicPid = addAccountPlayer(publicSim, 100, 1, 'hunter', 'Testhunter', null, meta);
      expect(publicSim.countItem(bow, publicPid)).toBe(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('applies flat AP and crit bonuses plus Agility, and doubles XP only while equipped', () => {
    const sim = fresh();
    const pid = sim.addPlayer('hunter', 'Testhunter');
    const p = sim.entities.get(pid)!;
    const m = sim.meta(pid)!;
    const ap = p.attackPower;
    const rap = p.rangedPower;
    const crit = p.critChance;
    const shared = p.sharedCritBonus;
    const cast = p.spellHaste;
    const rangedHaste = p.rangedHaste;
    sim.addItem(bow, 1, pid);
    sim.grantXp(10, m);
    expect(m.lifetimeXp).toBe(10);
    sim.equipItem(bow, pid);
    expect(m.equipment.mainhand).toBe(bow);
    expect(rangedAutoProfile(p, m.cls)?.maxRange).toBe(70);
    expect(p.attackPower - ap).toBe(750); // +700 AP and +50 from Agility
    expect(p.rangedPower - rap).toBe(800); // +700 AP and +100 from Agility
    expect(p.sharedCritBonus - shared).toBeCloseTo(0.8);
    expect(p.critChance - crit).toBeCloseTo(0.825);
    expect(p.spellHaste - cast).toBeCloseTo(0.7);
    expect(p.rangedHaste).toBe(rangedHaste);
    expect(1.5 / spellHasteMult(p)).toBeCloseTo(1.5 / 1.7);
    sim.grantXp(10, m);
    sim.grantXp(10, m, { fromKill: true });
    expect(m.lifetimeXp).toBe(50);
    expect(sim.unequipItem('mainhand', pid)).toBe(true);
    sim.grantXp(10, m);
    expect(m.lifetimeXp).toBe(60);
    expect(p.attackPower).toBe(ap);
    expect(p.rangedPower).toBe(rap);
    expect(p.critChance).toBeCloseTo(crit);
    expect(p.spellHaste).toBe(cast);
    expect(rangedAutoProfile(p, m.cls)?.maxRange).toBe(35);
  });

  it('adds 35 AP per level without compounding and clamps to the supported levels', () => {
    for (let level = 1; level <= 20; level++) {
      expect(personalHunterBowBonuses(level).attackPower).toBe(700 + (level - 1) * 35);
    }
    expect(personalHunterBowBonuses(0).attackPower).toBe(700);
    expect(personalHunterBowBonuses(22).attackPower).toBe(1365);
  });

  it('scales while equipped through level 20 without changing the unequipped hunter', () => {
    const sim = fresh();
    const pid = sim.addPlayer('hunter', 'Testhunter');
    const p = sim.entities.get(pid)!;
    const m = sim.meta(pid)!;
    sim.addItem(bow, 1, pid);
    sim.equipItem(bow, pid);
    sim.setPlayerLevel(20, pid);
    expect(personalHunterBowBonuses(20)).toEqual({
      attackPower: 1365, agility: 100, critChance: 0.9, castHaste: 1, xpMultiplier: 2.5,
    });
    const powered = [p.stats.agi, p.attackPower, p.sharedCritBonus, p.spellHaste];
    const before = m.lifetimeXp;
    sim.grantXp(20, m);
    expect(m.lifetimeXp - before).toBe(50);
    sim.unequipItem('mainhand', pid);
    expect(powered[0] - p.stats.agi).toBe(100);
    expect(powered[1] - p.attackPower).toBe(1465);
    expect(powered[2] - p.sharedCritBonus).toBeCloseTo(0.9);
    expect(powered[3] - p.spellHaste).toBeCloseTo(1);
  });

  it('fires at 70 yards with the bow, but not without it or beyond 70', () => {
    function shoots(distance: number, equipped: boolean): boolean {
      const sim = new Sim({
        seed: 4509, playerClass: 'hunter', world: EMPTY_TEST_WORLD, autoEquip: false,
      }) as Sim & { nextId: number; addEntity(entity: Entity): void };
      const p = sim.player;
      if (equipped) {
        sim.addItem(bow, 1, p.id);
        sim.equipItem(bow, p.id);
      }
      const target = createMob(sim.nextId++, MOBS.training_dummy, 1, {
        ...p.pos, z: p.pos.z + distance,
      });
      target.hostile = true;
      target.maxHp = target.hp = 500_000;
      sim.addEntity(target);
      p.facing = 0;
      sim.targetEntity(target.id);
      sim.startAutoAttack();
      for (let i = 0; i < 80; i++) {
        if (sim.tick().some((e) => e.type === 'damage' && e.sourceId === p.id && e.ability === 'Auto Shot'))
          return true;
      }
      return false;
    }
    expect(shoots(70, true)).toBe(true);
    expect(shoots(71, true)).toBe(false);
    expect(shoots(70, false)).toBe(false);
  });


  it('doubles auto damage and triples ranged skill damage only with Dawnstring', () => {
    function hits(equipped: boolean, skill?: 'arcane_shot' | 'serpent_sting'): number[] {
      const sim = new Sim({
        seed: 4509, playerClass: 'hunter', world: EMPTY_TEST_WORLD, autoEquip: false,
      }) as Sim & { nextId: number; addEntity(entity: Entity): void };
      const p = sim.player;
      sim.setPlayerLevel(20, p.id);
      if (equipped) {
        sim.addItem(bow, 1, p.id);
        sim.equipItem(bow, p.id);
      }
      const target = createMob(sim.nextId++, MOBS.training_dummy, 20, {
        ...p.pos, z: p.pos.z + 4,
      });
      target.hostile = true;
      target.maxHp = target.hp = 500_000;
      sim.addEntity(target);
      p.facing = 0;
      sim.targetEntity(target.id);
      if (skill) sim.castAbility(skill, p.id);
      else sim.startAutoAttack();
      const damage: number[] = [];
      for (let i = 0; i < (skill === 'serpent_sting' ? 400 : 200); i++) {
        for (const e of sim.tick()) {
          if (e.type === 'damage' && e.sourceId === p.id) damage.push(e.amount);
        }
      }
      return damage;
    }

    expect(hits(false)).toEqual([27, 28, 27, 28, 28]);
    expect(hits(false, 'arcane_shot')).toEqual([50]);
    expect(hits(true)).toEqual([1149, 1152, 1149, 1153, 1156]);
    expect(hits(true, 'arcane_shot')).toEqual([675]);
    expect(hits(true, 'serpent_sting')).toEqual([189, 189, 189, 189, 189]);
  });

  it('halves new hunter cooldowns without changing a running cooldown on weapon swap', () => {
    const sim = fresh();
    const pid = sim.addPlayer('hunter', 'Testhunter');
    const p = sim.entities.get(pid)!;
    sim.setPlayerLevel(20, pid);
    const normal = sim.resolvedAbility('wildheart', pid)!.cooldown;
    sim.addItem(bow, 1, pid);
    sim.equipItem(bow, pid);
    expect(sim.resolvedAbility('wildheart', pid)!.cooldown).toBe(normal / 2);
    p.hp = Math.floor(p.maxHp / 2);
    sim.castAbility('wildheart', pid);
    expect(p.cooldowns.get('wildheart')).toBe(normal / 2);
    sim.unequipItem('mainhand', pid);
    expect(sim.resolvedAbility('wildheart', pid)!.cooldown).toBe(normal);
    expect(p.cooldowns.get('wildheart')).toBe(normal / 2);
  });


  it('doubles ranged skill targeting without expanding melee or trap radius', () => {
    const sim = fresh();
    const pid = sim.addPlayer('hunter', 'Testhunter');
    sim.setPlayerLevel(20, pid);
    const resolve = (id: string) => sim.resolvedAbility(id, pid)!;
    const trap = resolve('frostjaw_trap');
    expect(resolve('arcane_shot').def.range).toBe(35);
    expect(trap.def.range).toBe(30);
    sim.addItem(bow, 1, pid);
    sim.equipItem(bow, pid);
    expect(resolve('arcane_shot').def.range).toBe(70);
    expect(resolve('frostjaw_trap').def.range).toBe(60);
    expect(resolve('frostjaw_trap').effects).toEqual(trap.effects);
    expect(resolve('wing_clip').def.range).toBe(0);
    sim.unequipItem('mainhand', pid);
    expect(resolve('arcane_shot').def.range).toBe(35);
  });

  it('admits Fell Shot at 70 but rejects it at 71 yards', () => {
    function shoots(distance: number): boolean {
      const sim = new Sim({
        seed: 4509, playerClass: 'hunter', world: EMPTY_TEST_WORLD, autoEquip: false,
      }) as Sim & { nextId: number; addEntity(entity: Entity): void };
      const p = sim.player;
      sim.setPlayerLevel(2, p.id);
      sim.addItem(bow, 1, p.id);
      sim.equipItem(bow, p.id);
      const target = createMob(sim.nextId++, MOBS.training_dummy, 1, {
        ...p.pos, z: p.pos.z + distance,
      });
      target.hostile = true;
      sim.addEntity(target);
      p.facing = 0;
      sim.targetEntity(target.id);
      const focus = p.resource;
      sim.castAbility('arcane_shot', p.id);
      return p.resource < focus;
    }
    expect(shoots(70)).toBe(true);
    expect(shoots(71)).toBe(false);
  });

});
