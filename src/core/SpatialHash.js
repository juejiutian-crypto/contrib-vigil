// src/core/SpatialHash.js
// 均匀网格空间哈希：把“每颗子弹对每个敌人”的 O(n·m) 碰撞查询降到只查邻近格子。
// 对象按圆心落格，所以查询半径要加上被查对象的最大半径。
(function (FV) {
  'use strict';

  const OFFSET = 4096;
  const STRIDE = 8192;

  class SpatialHash {
    constructor(cellSize) {
      this.cell = cellSize;
      this.inv = 1 / cellSize;
      this._buckets = new Map();
      this._used = [];
    }

    clear() {
      const used = this._used;
      for (let i = 0; i < used.length; i++) used[i].length = 0;
      used.length = 0;
    }

    insert(o) {
      const cx = Math.floor(o.x * this.inv) + OFFSET;
      const cy = Math.floor(o.y * this.inv) + OFFSET;
      const key = cx * STRIDE + cy;
      let b = this._buckets.get(key);
      if (!b) {
        b = [];
        this._buckets.set(key, b);
      }
      if (b.length === 0) this._used.push(b);
      b.push(o);
    }

    /** 把 (x,y) 周围半径 r 覆盖到的格子里的对象全部放进 out（会先清空 out）。只做粗筛，精确距离由调用方判断。 */
    query(x, y, r, out) {
      out.length = 0;
      const inv = this.inv;
      const x0 = Math.floor((x - r) * inv) + OFFSET;
      const x1 = Math.floor((x + r) * inv) + OFFSET;
      const y0 = Math.floor((y - r) * inv) + OFFSET;
      const y1 = Math.floor((y + r) * inv) + OFFSET;
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const b = this._buckets.get(cx * STRIDE + cy);
          if (!b) continue;
          for (let i = 0; i < b.length; i++) out.push(b[i]);
        }
      }
      return out;
    }
  }

  FV.SpatialHash = SpatialHash;
})((globalThis.FV = globalThis.FV || {}));
