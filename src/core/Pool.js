// src/core/Pool.js
// 定长对象池：开局一次性分配，运行中不再 new，避免 GC 卡顿。
// 每个对象带 slot（固定下标）和 active 标记，表现层用 slot 对应自己的精灵。
(function (FV) {
  'use strict';

  class Pool {
    constructor(capacity, factory) {
      this.capacity = capacity;
      this.items = new Array(capacity);
      this.count = 0;
      this._free = new Array(capacity);
      for (let i = 0; i < capacity; i++) {
        const o = factory(i);
        o.slot = i;
        o.active = false;
        this.items[i] = o;
        this._free[i] = capacity - 1 - i; // 让 slot 从小到大被取用
      }
    }

    /** 取一个空闲对象；池满时返回 null，调用方必须处理。 */
    spawn() {
      if (this._free.length === 0) return null;
      const o = this.items[this._free.pop()];
      o.active = true;
      this.count++;
      return o;
    }

    release(o) {
      if (!o.active) return;
      o.active = false;
      this.count--;
      this._free.push(o.slot);
    }

    releaseAll() {
      const items = this.items;
      for (let i = 0; i < items.length; i++) {
        if (items[i].active) this.release(items[i]);
      }
    }
  }

  FV.Pool = Pool;
})((globalThis.FV = globalThis.FV || {}));
