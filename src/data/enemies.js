// src/data/enemies.js
// 敌人数据表。behavior 对应 sim/EnemyBehaviors.js 里的一套状态机。
(function (FV) {
  'use strict';

  FV.EnemyDefs = {
    moth: {
      id: 'moth', name: '影蛾', behavior: 'chaser', tex: 'e_moth',
      radius: 13, hp: 11, speed: 96, damage: 10, xp: 1, kbResist: 0, color: 0x9a86ff,
    },
    dasher: {
      id: 'dasher', name: '疾影', behavior: 'dasher', tex: 'e_dasher',
      radius: 14, hp: 30, speed: 100, damage: 14, xp: 2, kbResist: 0.2, color: 0xff5fa2,
      triggerDist: 260, windup: 0.5, chargeTime: 0.45, chargeMul: 4.6, recover: 0.8,
    },
    spitter: {
      id: 'spitter', name: '孢影', behavior: 'spitter', tex: 'e_spitter',
      radius: 15, hp: 34, speed: 76, damage: 11, xp: 3, kbResist: 0.1, color: 0x5fe0b0,
      keepDist: 290, aimTime: 0.6, strafeTime: 1.3, shotSpeed: 235, shotLife: 3.2,
    },
    brute: {
      id: 'brute', name: '噬光者', behavior: 'chaser', tex: 'e_brute',
      radius: 26, hp: 190, speed: 58, damage: 22, xp: 8, kbResist: 0.75, color: 0xff7a4a,
      heartChance: 0.1,
    },
    boss: {
      id: 'boss', name: '夜魇', behavior: 'boss', tex: 'e_boss', boss: true,
      radius: 46, hp: 2600, speed: 84, damage: 28, xp: 0, kbResist: 1, color: 0xff3355,
      windup: 0.7, chargeTime: 0.7, chargeMul: 5.2, shotSpeed: 205, shotLife: 4,
      chaseTime: 2.1, enrageAt: 0.5, enrageChaseTime: 1.3, burstCount: 18, summonCount: 10,
    },
  };
})((globalThis.FV = globalThis.FV || {}));
