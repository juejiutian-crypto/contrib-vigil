// src/sim/WeaponSystem.js
// 武器逻辑。每把武器一个函数 (world, w, L, def, dt)：w 是玩家身上的实例（等级、冷却计时），
// L 是当前等级的数值行，def 是整把武器的数据。新增武器 = data/weapons.js 加一段数据 + 这里加一个同名函数。
(function (FV) {
  'use strict';
  const E = FV.E;
  const TAU = Math.PI * 2;

  const Behaviors = {
    // 萤光弹：玩家自己开火。按住开火键时，朝瞄准方向打一个小扇形；松开就不打。
    // 冷却好了会一直等着，所以按下的那一刻立刻出第一发。
    bolt(world, w, L, def, dt) {
      if (w.t > 0) w.t -= dt;
      if (w.t > 0 || !world.input.fire) return;
      const p = world.player;
      w.t = L.cd * p.stats.cdMul;
      const base = Math.atan2(p.aimY, p.aimX);
      const dmg = L.damage * p.stats.damageMul;
      for (let i = 0; i < L.count; i++) {
        const a = base + (i - (L.count - 1) / 2) * 0.17;
        const cx = Math.cos(a);
        const cy = Math.sin(a);
        FV.ProjectileSystem.spawn(
          world, 'bolt', p.x + cx * 14, p.y + cy * 14,
          cx * def.speed, cy * def.speed,
          def.radius, dmg, L.pierce, def.life, false, def.knockback
        );
      }
      world.bus.emit(E.WEAPON_FIRED, 'bolt');
    },

    // 环绕光羽：位置每帧直接算出来，对同一只敌人有命中间隔
    orbit(world, w, L, def, dt) {
      const p = world.player;
      const orbs = world.orbs;
      const q = world._q;
      const dmg = L.damage * p.stats.damageMul;
      w.angle = (w.angle + def.rotSpeed * dt) % TAU;
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (i >= L.count) {
          o.active = false;
          continue;
        }
        const a = w.angle + (i / L.count) * TAU;
        o.active = true;
        o.x = p.x + Math.cos(a) * L.radius;
        o.y = p.y + Math.sin(a) * L.radius;
        world.hash.query(o.x, o.y, def.orbRadius + world.maxEnemyR, q);
        for (let j = 0; j < q.length; j++) {
          const e = q[j];
          if (!e.active || e.orbT > 0) continue;
          const dx = e.x - o.x;
          const dy = e.y - o.y;
          const rr = e.r + def.orbRadius;
          if (dx * dx + dy * dy >= rr * rr) continue;
          e.orbT = def.hitInterval;
          // 击退方向：从玩家指向敌人
          const ox = e.x - p.x;
          const oy = e.y - p.y;
          const od = Math.sqrt(ox * ox + oy * oy) || 1;
          FV.Combat.damageEnemy(world, e, dmg, (ox / od) * def.knockback, (oy / od) * def.knockback);
        }
      }
    },

    // 光脉冲：范围伤害 + 强击退 + 清掉范围内的敌方子弹
    nova(world, w, L, def, dt) {
      w.t -= dt;
      if (w.t > 0) return;
      const p = world.player;
      const items = world.enemies.items;
      const dmg = L.damage * p.stats.damageMul;
      let hit = 0;
      for (let i = 0; i < items.length; i++) {
        const e = items[i];
        if (!e.active) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const rr = L.radius + e.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 1;
        FV.Combat.damageEnemy(world, e, dmg, (dx / d) * def.knockback, (dy / d) * def.knockback);
        hit++;
      }
      const shots = world.projectiles.items;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active || !s.hostile) continue;
        const dx = s.x - p.x;
        const dy = s.y - p.y;
        if (dx * dx + dy * dy < L.radius * L.radius) {
          world.projectiles.release(s);
          hit++;
        }
      }
      if (hit === 0) {
        // 身边没东西就先攒着，不空放
        w.t = 0.15;
        return;
      }
      w.t = L.cd * p.stats.cdMul;
      world.bus.emit(E.NOVA, p.x, p.y, L.radius);
      world.bus.emit(E.WEAPON_FIRED, 'nova');
    },

    // 连锁星火：从最近的敌人开始，在没被电过的敌人之间弹跳
    chain(world, w, L, def, dt) {
      w.t -= dt;
      if (w.t > 0) return;
      const p = world.player;
      let target = FV.Combat.nearestEnemy(world, p.x, p.y, def.range, 0);
      if (!target) {
        w.t = 0.12;
        return;
      }
      w.t = L.cd * p.stats.cdMul;
      const stamp = ++world._stamp;
      const dmg = L.damage * p.stats.damageMul;
      const pts = [p.x, p.y]; // 每秒最多一次，分配一个小数组可以接受
      let fx = p.x;
      let fy = p.y;
      for (let n = 0; n <= L.jumps && target; n++) {
        target.stamp = stamp;
        const tx = target.x;
        const ty = target.y;
        pts.push(tx, ty);
        const dx = tx - fx;
        const dy = ty - fy;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        FV.Combat.damageEnemy(world, target, dmg, (dx / d) * def.knockback, (dy / d) * def.knockback);
        fx = tx;
        fy = ty;
        target = FV.Combat.nearestEnemy(world, fx, fy, def.jumpRange, stamp);
      }
      world.bus.emit(E.CHAIN, pts);
      world.bus.emit(E.WEAPON_FIRED, 'chain');
    },
  };

  const WeaponSystem = {
    Behaviors,

    createInstance(id) {
      return { id, level: 1, t: 0.3, angle: 0 };
    },

    update(world, dt) {
      const list = world.weapons;
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        const def = FV.WeaponDefs[w.id];
        Behaviors[w.id](world, w, def.levels[w.level - 1], def, dt);
      }
    },
  };

  FV.WeaponSystem = WeaponSystem;
})((globalThis.FV = globalThis.FV || {}));
