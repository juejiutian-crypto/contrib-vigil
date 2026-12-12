// src/core/StateMachine.js
// 通用有限状态机。状态表是共享的纯数据（享元），每个实体只持有一个轻量的状态机实例。
// 状态写法：{ enter(owner, ctx, prev), update(owner, dt, ctx), exit(owner, ctx, next) }，三个钩子都可省略。
(function (FV) {
  'use strict';

  class StateMachine {
    constructor(owner) {
      this.owner = owner;
      this.states = null;
      this.ctx = null;
      this.current = null;
      this.name = '';
      this.time = 0; // 在当前状态里已经停留的秒数
      this.onChange = null; // 可选回调 (next, prev)
    }

    configure(states, initial, ctx) {
      this.states = states;
      this.ctx = ctx;
      this.current = null;
      this.name = '';
      this.time = 0;
      if (initial) this.set(initial);
      return this;
    }

    set(name) {
      const next = this.states[name];
      if (!next) throw new Error('StateMachine: 未知状态 "' + name + '"');
      const prev = this.name;
      if (this.current && this.current.exit) this.current.exit(this.owner, this.ctx, name);
      this.current = next;
      this.name = name;
      this.time = 0;
      if (next.enter) next.enter(this.owner, this.ctx, prev);
      if (this.onChange) this.onChange(name, prev);
    }

    update(dt) {
      this.time += dt;
      const s = this.current;
      if (s && s.update) s.update(this.owner, dt, this.ctx);
    }

    is(name) {
      return this.name === name;
    }
  }

  FV.StateMachine = StateMachine;
})((globalThis.FV = globalThis.FV || {}));
