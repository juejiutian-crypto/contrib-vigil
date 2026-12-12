// src/data/weapons.js
// 武器与被动的数据表。levels[i] 是第 i+1 级的数值。
// 名字和说明在 data/strings.js：武器是 w.<id>.name / w.<id>.n<级别-1>，被动是 p.<id>.name / p.<id>.note。
// 武器的开火逻辑在 sim/WeaponSystem.js，按 id 对应。
(function (FV) {
  'use strict';

  FV.WeaponDefs = {
    bolt: {
      id: 'bolt', icon: '✦', color: '#ffe27a', maxLevel: 5,
      speed: 540, range: 640, radius: 7, life: 1.3, knockback: 90,
      levels: [
        { cd: 0.5, damage: 10, count: 1, pierce: 0 },
        { cd: 0.47, damage: 13, count: 1, pierce: 1 },
        { cd: 0.44, damage: 16, count: 2, pierce: 1 },
        { cd: 0.42, damage: 20, count: 2, pierce: 2 },
        { cd: 0.36, damage: 25, count: 3, pierce: 2 },
      ],
    },
    orbit: {
      id: 'orbit', icon: '◎', color: '#8fd8ff', maxLevel: 5,
      rotSpeed: 3.3, orbRadius: 12, hitInterval: 0.42, knockback: 150,
      levels: [
        { count: 2, damage: 8, radius: 70 },
        { count: 3, damage: 10, radius: 78 },
        { count: 3, damage: 14, radius: 88 },
        { count: 4, damage: 17, radius: 96 },
        { count: 5, damage: 22, radius: 106 },
      ],
    },
    nova: {
      id: 'nova', icon: '✺', color: '#ffb37a', maxLevel: 5,
      knockback: 330,
      levels: [
        { cd: 3.2, damage: 18, radius: 130 },
        { cd: 2.9, damage: 25, radius: 150 },
        { cd: 2.6, damage: 33, radius: 172 },
        { cd: 2.3, damage: 43, radius: 196 },
        { cd: 2.0, damage: 56, radius: 222 },
      ],
    },
    chain: {
      id: 'chain', icon: 'ϟ', color: '#c9a0ff', maxLevel: 5,
      range: 340, jumpRange: 190, knockback: 40,
      levels: [
        { cd: 1.6, damage: 16, jumps: 3 },
        { cd: 1.45, damage: 20, jumps: 4 },
        { cd: 1.3, damage: 25, jumps: 5 },
        { cd: 1.15, damage: 31, jumps: 6 },
        { cd: 1.0, damage: 38, jumps: 8 },
      ],
    },
  };

  // 被动：每级效果相同，叠加方式见 sim/Progression.js 的 recompute()
  FV.PassiveDefs = {
    vitality: { id: 'vitality', icon: '♥', color: '#ff7f96', maxLevel: 5 },
    swift: { id: 'swift', icon: '»', color: '#9be88a', maxLevel: 5 },
    magnet: { id: 'magnet', icon: '◈', color: '#7fe6e0', maxLevel: 5 },
    might: { id: 'might', icon: '▲', color: '#ff9a5c', maxLevel: 5 },
    haste: { id: 'haste', icon: '◷', color: '#f3e58a', maxLevel: 5 },
    regen: { id: 'regen', icon: '✚', color: '#8ff0b4', maxLevel: 5 },
  };

  FV.PassiveEffects = {
    vitalityHp: 20,
    swiftSpeed: 0.07,
    magnetRadius: 0.3,
    mightDamage: 0.12,
    hasteCd: 0.07,
    regenPerSec: 0.6,
  };

  FV.START_WEAPON = 'bolt';
})((globalThis.FV = globalThis.FV || {}));
