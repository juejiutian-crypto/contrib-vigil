// src/view/AudioSystem.js
// 音效全部用 WebAudio 现场合成，没有音频文件。只监听事件；浏览器要求先有一次点击才能出声，
// 所以由“开始”按钮调用 unlock()。每种音效有最小间隔，几百只怪同时死也不会炸耳朵。
(function (FV) {
  'use strict';
  const E = FV.E;

  class AudioSystem {
    constructor(bus) {
      this.bus = bus;
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this._last = {};
      this._pickupCombo = 0;
      this._pickupAt = 0;
      this._drone = null;

      bus.on(E.WEAPON_FIRED, this.onWeapon, this);
      bus.on(E.ENEMY_KILLED, this.onKill, this);
      bus.on(E.PLAYER_HURT, () => this.tone('hurt', 'sawtooth', 170, 55, 0.28, 0.16, 0), this);
      bus.on(E.PLAYER_DASH, () => this.tone('dash', 'sine', 320, 980, 0.13, 0.07, 0), this);
      bus.on(E.PICKUP, this.onPickup, this);
      bus.on(E.LEVEL_UP, () => this.arp([523, 659, 784, 1047], 0.07, 'triangle', 0.09), this);
      bus.on(E.UPGRADE_APPLIED, () => this.tone('ui', 'triangle', 660, 990, 0.1, 0.07, 0), this);
      bus.on(E.SWARM_WARNING, () => this.arp([440, 330, 440, 330], 0.11, 'square', 0.045), this);
      bus.on(E.BOSS_SPAWNED, () => this.tone('boss', 'sawtooth', 110, 45, 0.9, 0.14, 0), this);
      bus.on(E.BOSS_KILLED, () => this.arp([392, 523, 659, 784, 1047], 0.08, 'triangle', 0.1), this);
      bus.on(E.ENEMY_SHOT, () => this.tone('eshot', 'square', 300, 180, 0.09, 0.03, 120), this);
      bus.on(E.FLOW_CHANGED, this.onFlow, this);
    }

    /** 必须在用户点击的回调里调用。 */
    unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : 0.7;
          this.master.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } catch (err) {
        this.ctx = null; // 没有声音不影响游戏
      }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
      this.bus.emit(E.MUTE_CHANGED, this.muted);
    }

    /** 一个带包络的滑音。key 用于限流，minGapMs 内同类音效只响一次。 */
    tone(key, type, f0, f1, dur, vol, minGapMs, delay) {
      const ctx = this.ctx;
      if (!ctx || this.muted || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      if (minGapMs) {
        const last = this._last[key] || 0;
        if (now - last < minGapMs / 1000) return;
        this._last[key] = now;
      }
      const t0 = now + (delay || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    arp(freqs, step, type, vol) {
      for (let i = 0; i < freqs.length; i++) {
        this.tone('arp', type, freqs[i], freqs[i], step * 1.8, vol, 0, i * step);
      }
    }

    onWeapon(id) {
      if (id === 'bolt') this.tone('bolt', 'triangle', 900, 520, 0.06, 0.03, 70);
      else if (id === 'nova') this.tone('nova', 'sine', 240, 70, 0.32, 0.14, 0);
      else if (id === 'chain') this.tone('chain', 'square', 1500, 500, 0.09, 0.035, 0);
    }

    onKill(e) {
      if (e.def.boss) return;
      this.tone('kill', 'square', 240, 90, 0.08, 0.035, 45);
    }

    onPickup(k) {
      if (!this.ctx) return;
      if (k.type !== 'xp') {
        this.arp([660, 880, 1320], 0.06, 'sine', 0.08);
        return;
      }
      // 连续拾取时音高逐步升高
      const now = this.ctx.currentTime;
      this._pickupCombo = now - this._pickupAt < 0.5 ? Math.min(14, this._pickupCombo + 1) : 0;
      this._pickupAt = now;
      const f = 700 * Math.pow(1.045, this._pickupCombo);
      this.tone('xp', 'sine', f, f * 1.25, 0.06, 0.05, 30);
    }

    onFlow(next, prev) {
      if (next === 'playing' && prev !== 'paused') this.startDrone();
      if (next === 'gameover') {
        this.stopDrone();
        this.arp([392, 330, 262, 196], 0.16, 'triangle', 0.1);
      } else if (next === 'victory') {
        this.stopDrone();
        this.arp([523, 659, 784, 1047, 1319, 1568], 0.11, 'triangle', 0.1);
      } else if (next === 'idle') {
        this.stopDrone();
      }
    }

    // 很轻的低频铺底，给夜晚一点氛围
    startDrone() {
      const ctx = this.ctx;
      if (!ctx || this._drone) return;
      try {
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 2);
        gain.connect(this.master);
        const oscs = [55, 82.5, 110.6].map((f) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f;
          o.connect(gain);
          o.start();
          return o;
        });
        this._drone = { gain, oscs };
      } catch (err) {
        this._drone = null;
      }
    }

    stopDrone() {
      const d = this._drone;
      if (!d || !this.ctx) return;
      this._drone = null;
      const t = this.ctx.currentTime;
      try {
        d.gain.gain.cancelScheduledValues(t);
        d.gain.gain.setValueAtTime(Math.max(0.0001, d.gain.gain.value), t);
        d.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        d.oscs.forEach((o) => o.stop(t + 0.7));
      } catch (err) {
        /* 忽略 */
      }
    }
  }

  FV.AudioSystem = AudioSystem;
})((globalThis.FV = globalThis.FV || {}));
