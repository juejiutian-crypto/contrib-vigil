// src/sim/Combat.js
// 伤害结算与掉落。所有“扣血”都走这里，保证事件、统计、击杀流程只有一处入口。
(function (FV) {
  'use strict';
  const E = FV.E;

  const Combat = {
    /** 对敌人造成伤害；kx/ky 是击退速度（会按敌人的击退抗性折减）。返回是否击杀。 */
    damageEnemy(world, e, amount, kx, ky) {
      if (!e.active) return false;
      e.hp -= amount;
      e.hitFlash = 0.09;
      const keep = 1 - e.def.kbResist;
      e.kx += kx * keep;
      e.ky += ky * keep;
      world.stats.damageDealt += amount;
      world.bus.emit(E.ENEMY_HIT, e, amount);
      if (e.hp <= 0) {
        Combat.killEnemy(world, e, true);
        return true;
      }
      return false;
    },

    killEnemy(world, e, withDrops) {
      if (!e.active) return;
      world.stats.kills++;
      if (withDrops) Combat.dropLoot(world, e);
      // 先发事件再回收：监听方还能读到位置和类型
      world.bus.emit(E.ENEMY_KILLED, e);
      if (e.def.boss) {
        world.bossAlive = false;
        world.stats.bossKilled = true;
        world.bus.emit(E.BOSS_KILLED, e);
      }
      world.enemies.release(e);
    },

    dropLoot(world, e) {
      const P = FV.PickupSystem;
      const cfg = FV.Config.PICKUP;
      const rng = world.rng;
      if (e.def.boss) {
        for (let i = 0; i < 24; i++) {
          const a = rng.range(0, Math.PI * 2);
          const d = rng.range(10, 110);
          P.spawn(world, 'xp', e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 6);
        }
        P.spawn(world, 'heart', e.x, e.y, cfg.heartHeal * 2);
        return;
      }
      if (e.def.xp > 0) P.spawn(world, 'xp', e.x, e.y, e.def.xp);
      const heartChance = e.def.heartChance || cfg.heartChance;
      if (rng.chance(heartChance)) {
        P.spawn(world, 'heart', e.x + rng.range(-10, 10), e.y + rng.range(-10, 10), cfg.heartHeal);
      } else if (rng.chance(cfg.magnetChance)) {
        P.spawn(world, 'magnet', e.x, e.y, 0);
      }
    },

    /** 对玩家造成伤害；无敌帧、冲刺、已死亡时无效。返回是否真的受伤。 */
    damagePlayer(world, amount) {
      const p = world.player;
      if (p.dead || p.invuln > 0 || p.sm.is('dash')) return false;
      amount = Math.round(amount);
      p.hp = Math.max(0, p.hp - amount);
      p.invuln = FV.Config.PLAYER.invuln;
      world.stats.damageTaken += amount;
      world.bus.emit(E.PLAYER_HURT, amount, p.hp);
      if (p.hp <= 0) {
        p.dead = true;
        p.sm.set('dead');
      }
      return true;
    },

    healPlayer(world, amount) {
      const p = world.player;
      if (p.dead) return;
      const before = p.hp;
      p.hp = Math.min(p.stats.maxHp, p.hp + amount);
      if (p.hp > before) world.bus.emit(E.PLAYER_HEALED, p.hp - before);
    },

    /** 线性找最近的敌人（开火频率很低，线性扫描比维护额外结构更划算）。stamp 非 0 时跳过已标记的敌人。 */
    nearestEnemy(world, x, y, maxDist, stamp) {
      const items = world.enemies.items;
      let best = null;
      let bestD2 = maxDist * maxDist;
      for (let i = 0; i < items.length; i++) {
        const e = items[i];
        if (!e.active) continue;
        if (stamp && e.stamp === stamp) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = e;
        }
      }
      return best;
    },
  };

  FV.Combat = Combat;
})((globalThis.FV = globalThis.FV || {}));
