// src/sim/Progression.js
// 成长：经验、升级、三选一、被动加成的汇总。
(function (FV) {
  'use strict';
  const E = FV.E;

  const Progression = {
    /** 根据被动等级重算玩家属性（单一来源，升级后调用一次即可）。 */
    recompute(world) {
      const base = FV.Config.PLAYER;
      const fx = FV.PassiveEffects;
      const lv = world.passives;
      const s = world.player.stats;
      s.maxHp = base.hp + (lv.vitality || 0) * fx.vitalityHp;
      s.speed = base.speed * (1 + (lv.swift || 0) * fx.swiftSpeed);
      s.pickupRadius = base.pickupRadius * (1 + (lv.magnet || 0) * fx.magnetRadius);
      s.damageMul = 1 + (lv.might || 0) * fx.mightDamage;
      s.cdMul = Math.pow(1 - fx.hasteCd, lv.haste || 0);
      s.regen = (lv.regen || 0) * fx.regenPerSec;
    },

    addXp(world, value) {
      const p = world.player;
      p.xp += value;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level++;
        p.xpNext = FV.Config.xpFor(p.level);
        world.pendingLevels++; // 三选一由 World 在帧末统一发出，游戏不暂停
        world.bus.emit(E.LEVEL_UP, p.level);
      }
      world.bus.emit(E.XP_CHANGED, p.xp, p.xpNext, p.level);
    },

    weaponLevel(world, id) {
      for (let i = 0; i < world.weapons.length; i++) {
        if (world.weapons[i].id === id) return world.weapons[i].level;
      }
      return 0;
    },

    /** 列出当前所有还能升的选项。 */
    candidates(world) {
      const out = [];
      for (const id in FV.WeaponDefs) {
        const def = FV.WeaponDefs[id];
        const cur = Progression.weaponLevel(world, id);
        if (cur >= def.maxLevel) continue;
        out.push({
          kind: 'weapon', id, level: cur + 1, isNew: cur === 0,
          name: FV.t('w.' + id + '.name'), icon: def.icon, color: def.color,
          tag: cur === 0 ? FV.t('tag.newWeapon') : FV.t('tag.lv', { a: cur, b: cur + 1 }),
          desc: FV.t('w.' + id + '.n' + cur),
          weight: cur === 0 ? 1 : 1.35,
        });
      }
      for (const id in FV.PassiveDefs) {
        const def = FV.PassiveDefs[id];
        const cur = world.passives[id] || 0;
        if (cur >= def.maxLevel) continue;
        out.push({
          kind: 'passive', id, level: cur + 1, isNew: cur === 0,
          name: FV.t('p.' + id + '.name'), icon: def.icon, color: def.color,
          tag: cur === 0 ? FV.t('tag.newPassive') : FV.t('tag.lv', { a: cur, b: cur + 1 }),
          desc: FV.t('p.' + id + '.note'),
          weight: 1,
        });
      }
      return out;
    },

    /** 按权重不放回地抽 n 个；全部升满后给一个保底的回血选项。 */
    rollChoices(world, n) {
      const pool = Progression.candidates(world);
      const out = [];
      while (out.length < n && pool.length > 0) {
        let total = 0;
        for (let i = 0; i < pool.length; i++) total += pool[i].weight;
        let roll = world.rng.float() * total;
        let idx = pool.length - 1;
        for (let i = 0; i < pool.length; i++) {
          roll -= pool[i].weight;
          if (roll < 0) {
            idx = i;
            break;
          }
        }
        out.push(pool.splice(idx, 1)[0]);
      }
      if (out.length === 0) {
        out.push({
          kind: 'heal', id: 'heal', level: 0, isNew: false,
          name: FV.t('heal.name'), icon: '♥', color: '#ff7f96', tag: FV.t('heal.tag'), desc: FV.t('heal.desc'), weight: 1,
        });
      }
      return out;
    },

    apply(world, choice) {
      if (choice.kind === 'weapon') {
        let w = null;
        for (let i = 0; i < world.weapons.length; i++) {
          if (world.weapons[i].id === choice.id) w = world.weapons[i];
        }
        if (w) w.level = Math.min(FV.WeaponDefs[choice.id].maxLevel, w.level + 1);
        else world.weapons.push(FV.WeaponSystem.createInstance(choice.id));
      } else if (choice.kind === 'passive') {
        const max = FV.PassiveDefs[choice.id].maxLevel;
        world.passives[choice.id] = Math.min(max, (world.passives[choice.id] || 0) + 1);
        Progression.recompute(world);
        if (choice.id === 'vitality') FV.Combat.healPlayer(world, FV.PassiveEffects.vitalityHp);
      } else if (choice.kind === 'heal') {
        FV.Combat.healPlayer(world, 40);
      }
      world.bus.emit(E.UPGRADE_APPLIED, choice);
      world.bus.emit(E.LOADOUT_CHANGED, world);
    },
  };

  FV.Progression = Progression;
})((globalThis.FV = globalThis.FV || {}));
