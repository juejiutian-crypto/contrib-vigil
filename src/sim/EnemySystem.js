// src/sim/EnemySystem.js
// 敌人的生成与每帧更新：AI 状态机 → 群体分离 → 位移 → 接触伤害 → 重建空间哈希。
(function (FV) {
  'use strict';
  const E = FV.E;

  function createEnemy() {
    const e = {
      slot: 0, active: false, uid: 0, def: null,
      x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0,
      hp: 0, maxHp: 0, r: 0, speed: 0, damage: 0,
      hitFlash: 0, orbT: 0, stamp: 0,
      dirX: 1, dirY: 0, faceX: 1, flag: 0, phase: 0,
      sm: null,
    };
    e.sm = new FV.StateMachine(e);
    return e;
  }

  const EnemySystem = {
    createEnemy,

    spawn(world, defId, x, y) {
      const def = FV.EnemyDefs[defId];
      if (!def) throw new Error('Unknown enemy: ' + defId);
      const e = world.enemies.spawn();
      if (!e) return null;
      const C = FV.Config;
      const minutes = world.time / 60;
      let hpMul = 1 + minutes * (def.boss ? C.BOSS_HP_GROWTH : C.HP_GROWTH);
      if (def.boss) hpMul *= world.level.bossHpMul || 1;
      e.uid = ++world._uid;
      e.def = def;
      e.x = x;
      e.y = y;
      e.vx = e.vy = e.kx = e.ky = 0;
      e.maxHp = e.hp = Math.round(def.hp * hpMul);
      e.r = def.radius;
      e.speed = def.speed * world.rng.range(0.92, 1.08) * (1 + (world.time / C.RUN_SECONDS) * C.SPEED_GROWTH);
      e.damage = def.damage * (1 + (world.time / C.RUN_SECONDS) * C.DMG_GROWTH);
      e.hitFlash = 0;
      e.orbT = 0;
      e.stamp = 0;
      e.dirX = 1;
      e.dirY = 0;
      e.faceX = 1;
      e.flag = 0;
      e.phase = 0;
      const beh = FV.EnemyBehaviors[def.behavior];
      e.sm.configure(beh.states, beh.initial, world);
      world.bus.emit(E.ENEMY_SPAWNED, e);
      if (def.boss) {
        world.bossAlive = true;
        world.bus.emit(E.BOSS_SPAWNED, e);
      }
      return e;
    },

    /** 在玩家视野外的圆环上取一个出生点，写入 out。 */
    ringPoint(world, out, angle) {
      const a = angle === undefined ? world.rng.range(0, Math.PI * 2) : angle;
      const d = world.spawnRadius * world.rng.range(1.0, 1.15);
      out.x = world.player.x + Math.cos(a) * d;
      out.y = world.player.y + Math.sin(a) * d;
      return out;
    },

    update(world, dt) {
      const p = world.player;
      const items = world.enemies.items;
      const hash = world.hash;
      const q = world._qSep;
      const pt = world._pt;
      const recycle = world.spawnRadius * 2.3;
      const recycleD2 = recycle * recycle;
      const kbKeep = Math.max(0, 1 - 7 * dt);

      for (let i = 0; i < items.length; i++) {
        const e = items[i];
        if (!e.active) continue;

        e.sm.update(dt);
        if (e.hitFlash > 0) e.hitFlash -= dt;
        if (e.orbT > 0) e.orbT -= dt;

        // 群体分离：只看邻近格子里的同伴，互相轻推，避免叠成一个点（用的是上一帧的哈希，足够近似）
        let px = 0;
        let py = 0;
        if (!e.def.boss) {
          hash.query(e.x, e.y, e.r + 30, q);
          for (let j = 0; j < q.length; j++) {
            const o = q[j];
            if (o === e || !o.active) continue;
            const dx = e.x - o.x;
            const dy = e.y - o.y;
            const rr = (e.r + o.r) * 0.85;
            const d2 = dx * dx + dy * dy;
            if (d2 < rr * rr && d2 > 0.0001) {
              const d = Math.sqrt(d2);
              const f = (rr - d) / rr;
              px += (dx / d) * f;
              py += (dy / d) * f;
            }
          }
          px *= 150;
          py *= 150;
        }

        e.x += (e.vx + e.kx + px) * dt;
        e.y += (e.vy + e.ky + py) * dt;
        e.kx *= kbKeep;
        e.ky *= kbKeep;

        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d2 = dx * dx + dy * dy;
        const rr = e.r + p.r - 3;
        if (d2 < rr * rr) {
          FV.Combat.damagePlayer(world, e.damage);
        } else if (d2 > recycleD2 && !e.def.boss) {
          // 被甩得太远的敌人直接挪到玩家附近的出生环上，省得白占名额
          EnemySystem.ringPoint(world, pt);
          e.x = pt.x;
          e.y = pt.y;
        }
      }

      hash.clear();
      for (let i = 0; i < items.length; i++) {
        if (items[i].active) hash.insert(items[i]);
      }
    },
  };

  FV.EnemySystem = EnemySystem;
})((globalThis.FV = globalThis.FV || {}));
