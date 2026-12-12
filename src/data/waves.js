// src/data/waves.js
// 刷怪时间轴。segments 按时间段决定“多久刷一批、每批几只、什么比例、场上上限”；
// events 是定点事件（合围、首领登场）。全部以秒为单位。label.key 是横幅文案在 data/strings.js 里的键。
// 这是“经典关卡”，也是贡献日历关卡的基础时间轴（见 level/LevelGen.js）。
(function (FV) {
  'use strict';

  FV.Waves = {
    segments: [
      { from: 0, interval: 0.9, batch: 2, cap: 45, mix: { moth: 1 } },
      { from: 15, interval: 0.75, batch: 3, cap: 80, mix: { moth: 6, dasher: 1 } },
      { from: 45, interval: 0.7, batch: 4, cap: 115, mix: { moth: 6, dasher: 2, spitter: 1 } },
      { from: 90, interval: 0.55, batch: 5, cap: 175, mix: { moth: 7, dasher: 2, spitter: 2, brute: 1 } },
      { from: 140, interval: 0.48, batch: 6, cap: 230, mix: { moth: 7, dasher: 3, spitter: 2, brute: 1 } },
      { from: 195, interval: 0.42, batch: 7, cap: 280, mix: { moth: 6, dasher: 3, spitter: 3, brute: 2 } },
      { from: 235, interval: 0.55, batch: 6, cap: 250, mix: { moth: 7, dasher: 3, spitter: 2, brute: 1 } },
      { from: 265, interval: 0.38, batch: 8, cap: 330, mix: { moth: 6, dasher: 3, spitter: 2, brute: 2 } },
    ],
    events: [
      { at: 30, type: 'ring', enemy: 'moth', count: 24, label: { key: 'wave.moth' } },
      { at: 70, type: 'ring', enemy: 'dasher', count: 8, label: { key: 'wave.dasher' } },
      { at: 100, type: 'ring', enemy: 'moth', count: 32, label: { key: 'wave.moths' } },
      { at: 130, type: 'ring', enemy: 'spitter', count: 10, label: { key: 'wave.spitter' } },
      { at: 160, type: 'ring', enemy: 'brute', count: 6, label: { key: 'wave.brute' } },
      { at: 190, type: 'ring', enemy: 'dasher', count: 18, label: { key: 'wave.dashers' } },
      { at: 215, type: 'ring', enemy: 'moth', count: 50, label: { key: 'wave.moths' } },
      { at: 235, type: 'boss', enemy: 'boss', count: 1, label: { key: 'wave.boss' } },
      { at: 262, type: 'ring', enemy: 'brute', count: 8, label: { key: 'wave.brute' } },
      { at: 282, type: 'ring', enemy: 'moth', count: 55, label: { key: 'lv.last' } },
    ],
  };
})((globalThis.FV = globalThis.FV || {}));
