// src/core/Rng.js
// 可设种子的随机数（mulberry32）。同一个种子能复现同一局，方便调平衡和写测试。
(function (FV) {
  'use strict';

  class Rng {
    constructor(seed) {
      this.seed(seed);
    }

    seed(seed) {
      this._s = (seed >>> 0) || 0x9e3779b9;
    }

    /** [0, 1) */
    float() {
      let t = (this._s += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    range(min, max) {
      return min + (max - min) * this.float();
    }

    /** [min, max] 的整数 */
    int(min, max) {
      return min + Math.floor(this.float() * (max - min + 1));
    }

    chance(p) {
      return this.float() < p;
    }

    pick(arr) {
      return arr[Math.floor(this.float() * arr.length)];
    }

    /** 按权重表 { key: weight } 抽一个 key。 */
    weighted(table) {
      let total = 0;
      for (const k in table) total += table[k];
      let roll = this.float() * total;
      let last = null;
      for (const k in table) {
        last = k;
        roll -= table[k];
        if (roll < 0) return k;
      }
      return last;
    }

    /** 原地洗牌 */
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.float() * (i + 1));
        const t = arr[i];
        arr[i] = arr[j];
        arr[j] = t;
      }
      return arr;
    }
  }

  FV.Rng = Rng;
})((globalThis.FV = globalThis.FV || {}));
