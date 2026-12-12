// src/sim/ProjectileSystem.js
// 子弹：玩家的萤光弹和敌方弹幕共用一个对象池，用 hostile 区分阵营。
(function (FV) {
  'use strict';

  function createProjectile() {
    return {
      slot: 0, active: false, kind: '', hostile: false,
      x: 0, y: 0, vx: 0, vy: 0, r: 0,
      damage: 0, pierce: 0, life: 0, knockback: 0,
      hits: [], // 已经打过的敌人 uid，穿透时防止同一只连续吃伤害
    };
  }

  const ProjectileSystem = {
    createProjectile,

    spawn(world, kind, x, y, vx, vy, r, damage, pierce, life, hostile, knockback) {
      const p = world.projectiles.spawn();
      if (!p) return null;
      p.kind = kind;
      p.hostile = !!hostile;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.r = r;
      p.damage = damage;
      p.pierce = pierce;
      p.life = life;
      p.knockback = knockback || 0;
      p.hits.length = 0;
      return p;
    },

    update(world, dt) {
      const items = world.projectiles.items;
      const pool = world.projectiles;
      const player = world.player;
      const hash = world.hash;
      const q = world._q;
      const maxR = world.maxEnemyR;

      for (let i = 0; i < items.length; i++) {
        const p = items[i];
        if (!p.active) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) {
          pool.release(p);
          continue;
        }

        if (p.hostile) {
          const dx = player.x - p.x;
          const dy = player.y - p.y;
          const rr = player.r + p.r - 2;
          if (dx * dx + dy * dy < rr * rr) {
            // 冲刺/无敌帧里子弹会穿过去，不消失
            if (FV.Combat.damagePlayer(world, p.damage)) pool.release(p);
          }
          continue;
        }

        hash.query(p.x, p.y, p.r + maxR, q);
        for (let j = 0; j < q.length; j++) {
          const e = q[j];
          if (!e.active) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const rr = e.r + p.r;
          if (dx * dx + dy * dy >= rr * rr) continue;
          if (p.hits.indexOf(e.uid) !== -1) continue;
          const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
          FV.Combat.damageEnemy(world, e, p.damage, (p.vx / sp) * p.knockback, (p.vy / sp) * p.knockback);
          if (p.pierce <= 0) {
            pool.release(p);
            break;
          }
          p.pierce--;
          p.hits.push(e.uid);
        }
      }
    },
  };

  FV.ProjectileSystem = ProjectileSystem;
})((globalThis.FV = globalThis.FV || {}));
