// src/data/config.js
// 全局数值配置。调手感、调难度优先改这里和 data/ 下的其他表，不用动逻辑代码。
(function (FV) {
  'use strict';

  FV.Config = {
    ARENA_W: 2800,
    ARENA_H: 2800,

    RUN_SECONDS: 300, // 撑到天亮所需秒数
    BOSS_TIME: 235, // 夜魇登场时间

    MAX_ENEMIES: 340,
    MAX_PROJECTILES: 260,
    MAX_PICKUPS: 400,
    MAX_ORBS: 6,

    HP_GROWTH: 0.64, // 普通敌人生命每分钟增长比例
    BOSS_HP_GROWTH: 0.3,
    DMG_GROWTH: 1.0, // 敌人伤害到终局时的总增长比例
    SPEED_GROWTH: 0.34, // 敌人移速到终局时的总增长比例

    // 画面：竖向至少看到 VIEW_H 个世界单位，窄屏时保证横向至少 VIEW_MIN_W
    VIEW_H: 720,
    VIEW_MIN_W: 560,

    PLAYER: {
      hp: 100,
      speed: 190,
      radius: 13,
      pickupRadius: 90,
      invuln: 0.6, // 受伤后的无敌时间
      dashSpeedMul: 3.4,
      dashTime: 0.2,
      dashCooldown: 2.5,
    },

    PICKUP: {
      heartChance: 0.007,
      magnetChance: 0.004,
      heartHeal: 25,
      pullSpeed: 560,
    },

    /** 从 level 升到 level+1 需要的经验。 */
    xpFor(level) {
      return Math.floor(4 + level * 3 + level * level * 0.3);
    },
  };
})((globalThis.FV = globalThis.FV || {}));
