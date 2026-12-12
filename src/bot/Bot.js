// src/bot/Bot.js
// 自动玩家。和真人走同一个入口：每帧只往 world.input 里写“往哪走、瞄哪、开不开火、冲不冲刺”，
// 升级时调用 world.chooseUpgrade()。模拟层不知道也不关心操作的是人还是它。
// 用途：① 主页动图（Node 里无头跑一局）② 网页上的“看机器人守夜” ③ 调平衡时批量试玩。
(function (FV) {
  'use strict';

  // 升级偏好：先凑齐自动武器（清场靠它们），再堆伤害和冷却；血少时优先保命
  const PRIORITY = {
    'weapon:orbit': 9, 'weapon:nova': 8.5, 'weapon:chain': 8, 'weapon:bolt': 6.5,
    'passive:might': 6, 'passive:haste': 5.5, 'passive:vitality': 5, 'passive:regen': 4.5,
    'passive:swift': 4, 'passive:magnet': 3.5, 'heal:heal': 1,
  };

  class Bot {
    /**
     * @param {number} [seed] 机器人自己的随机数种子（和关卡的种子分开，换种子就是换一种打法的小变化）
     * @param {object} [opts] react: 看到升级选项后多久才选（秒），模拟真人的反应时间
     */
    constructor(seed, opts) {
      this.rng = new FV.Rng(seed === undefined ? 4242 : seed);
      this.react = (opts && opts.react) !== undefined ? opts.react : 0.9;
      this.reset();
    }

    reset() {
      this.frame = 0;
      this.offeredFor = 0;
    }

    /** 每帧调用一次，在 world.update(dt) 之前。 */
    think(world, dt) {
      if (!world.flow.is('playing')) return;
      this.frame++;
      this._upgrade(world, dt);
      this._steer(world);
    }

    _upgrade(world, dt) {
      if (!world.choices) {
        this.offeredFor = 0;
        return;
      }
      this.offeredFor += dt;
      if (this.offeredFor < this.react) return;
      this.offeredFor = 0;
      world.chooseUpgrade(this.pick(world, world.choices));
    }

    /** 从三选一里挑一个，返回下标。 */
    pick(world, choices) {
      const p = world.player;
      const hurt = p.hp / p.stats.maxHp < 0.45;
      let best = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i];
        let score = PRIORITY[c.kind + ':' + c.id] || 3;
        if (c.kind === 'weapon' && !c.isNew) score -= 1.2; // 已有武器升级排在“新武器”后面
        if (hurt && (c.id === 'vitality' || c.id === 'regen')) score += 4;
        score += this.rng.float() * 0.5; // 一点点随机，避免每局完全一样的套路
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
      return best;
    }

    _steer(world) {
      const p = world.player;
      const C = FV.Config;
      let ax = 0;
      let ay = 0;
      let danger = 0;
      const enemies = world.enemies.items;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.active) continue;
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const reach = 170 + e.r * 2;
        if (d > reach) continue;
        const wgt = (reach - d) / reach;
        const boss = e.def.boss ? 2.2 : 1;
        ax += (dx / d) * wgt * wgt * boss;
        ay += (dy / d) * wgt * wgt * boss;
        if (d < 62 + e.r) danger++;
      }
      const shots = world.projectiles.items;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        if (!s.active || !s.hostile) continue;
        const dx = p.x - s.x;
        const dy = p.y - s.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d > 150) continue;
        ax += (dx / d) * 0.8;
        ay += (dy / d) * 0.8;
      }
      // 别被逼到墙角
      ax -= (p.x / (C.ARENA_W / 2)) * 0.6;
      ay -= (p.y / (C.ARENA_H / 2)) * 0.6;

      // 压力小的时候去捡最近的光尘
      if (Math.sqrt(ax * ax + ay * ay) < 0.45) {
        let best = null;
        let bd = 520 * 520;
        const picks = world.pickups.items;
        for (let i = 0; i < picks.length; i++) {
          const k = picks[i];
          if (!k.active) continue;
          const d2 = (k.x - p.x) * (k.x - p.x) + (k.y - p.y) * (k.y - p.y);
          if (d2 < bd) {
            bd = d2;
            best = k;
          }
        }
        if (best) {
          const gd = Math.sqrt(bd) || 1;
          ax += ((best.x - p.x) / gd) * 0.9;
          ay += ((best.y - p.y) / gd) * 0.9;
        }
      }

      // 和真人一样只能朝一个方向打：一直按着开火，瞄最近的敌人
      const tgt = FV.Combat.nearestEnemy(world, p.x, p.y, 640, 0);
      const inp = world.input;
      if (tgt) {
        inp.aimX = tgt.x - p.x;
        inp.aimY = tgt.y - p.y;
      }
      inp.fire = true;
      const len = Math.sqrt(ax * ax + ay * ay);
      inp.x = len > 0.01 ? ax / len : 0;
      inp.y = len > 0.01 ? ay / len : 0;
      if (danger >= 2 && this.frame % 6 === 0) inp.dash = true;
    }
  }

  Bot.PRIORITY = PRIORITY;
  FV.Bot = Bot;
})((globalThis.FV = globalThis.FV || {}));
