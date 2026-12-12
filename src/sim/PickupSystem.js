// src/sim/PickupSystem.js
// 掉落物：光尘（经验）、生命花、聚光花（吸走全场光尘）。进入拾取范围后飞向玩家。
(function (FV) {
  'use strict';
  const E = FV.E;

  function createPickup() {
    return { slot: 0, active: false, type: 'xp', x: 0, y: 0, value: 0, pulled: false, age: 0 };
  }

  const PickupSystem = {
    createPickup,

    spawn(world, type, x, y, value) {
      let k = world.pickups.spawn();
      if (!k) {
        // 池满：经验并进一颗已有的光尘里，保证不丢经验；其他类型直接放弃
        if (type !== 'xp') return null;
        const items = world.pickups.items;
        for (let i = 0; i < items.length; i++) {
          if (items[i].active && items[i].type === 'xp') {
            items[i].value += value;
            return items[i];
          }
        }
        return null;
      }
      k.type = type;
      k.x = x;
      k.y = y;
      k.value = value;
      k.pulled = false;
      k.age = 0;
      return k;
    },

    pullAll(world) {
      const items = world.pickups.items;
      for (let i = 0; i < items.length; i++) {
        if (items[i].active && items[i].type === 'xp') items[i].pulled = true;
      }
    },

    update(world, dt) {
      const p = world.player;
      const cfg = FV.Config.PICKUP;
      const items = world.pickups.items;
      const pr = p.stats.pickupRadius;
      const pr2 = pr * pr;
      const take = p.r + 12;
      const take2 = take * take;

      for (let i = 0; i < items.length; i++) {
        const k = items[i];
        if (!k.active) continue;
        k.age += dt;
        const dx = p.x - k.x;
        const dy = p.y - k.y;
        const d2 = dx * dx + dy * dy;
        if (!k.pulled && d2 < pr2) k.pulled = true;
        if (!k.pulled) continue;

        if (d2 < take2) {
          PickupSystem.collect(world, k);
          continue;
        }
        const d = Math.sqrt(d2);
        // 速度随时间略增，保证追得上正在跑的玩家
        const step = Math.min(d, (cfg.pullSpeed + k.age * 60) * dt);
        k.x += (dx / d) * step;
        k.y += (dy / d) * step;
      }
    },

    collect(world, k) {
      if (k.type === 'xp') {
        world.stats.xpCollected += k.value;
        FV.Progression.addXp(world, k.value);
      } else if (k.type === 'heart') {
        FV.Combat.healPlayer(world, k.value);
      } else if (k.type === 'magnet') {
        PickupSystem.pullAll(world);
      }
      world.bus.emit(E.PICKUP, k);
      world.pickups.release(k);
    },
  };

  FV.PickupSystem = PickupSystem;
})((globalThis.FV = globalThis.FV || {}));
