// src/ui/Storage.js
// 本地存档（各关卡的最好成绩、静音、语言、上次填的用户名）。
// localStorage 在隐私模式或内嵌页面里可能不可用，全部做了兜底。
(function (FV) {
  'use strict';
  const KEY = 'contrib-vigil-v1';
  const MAX_LEVELS = 60; // 只留最近打过的这么多个关卡的纪录，免得存档无限变大

  class Storage {
    constructor() {
      // best: { 关卡键: { time, kills, wins, at } }，关卡键是小写用户名，经典关卡是 ''
      this.data = { best: {}, muted: false, lang: '', user: '' };
      try {
        const raw = window.localStorage.getItem(KEY);
        if (raw) Object.assign(this.data, JSON.parse(raw));
      } catch (err) {
        /* 读不到就用默认值 */
      }
      if (!this.data.best || typeof this.data.best !== 'object') this.data.best = {};
    }

    save() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (err) {
        /* 存不了就算了，不影响游戏 */
      }
    }

    static keyOf(level) {
      return level && level.meta && level.meta.user ? String(level.meta.user).toLowerCase() : '';
    }

    bestFor(level) {
      return this.data.best[Storage.keyOf(level)] || null;
    }

    /** 记录一局成绩，返回是否刷新了这个关卡的纪录。 */
    record(stats, level) {
      const key = Storage.keyOf(level);
      const best = this.data.best;
      const d = best[key] || (best[key] = { time: 0, kills: 0, wins: 0, at: 0 });
      let better = false;
      if (stats.time > d.time + 0.5) {
        d.time = stats.time;
        better = true;
      }
      if (stats.kills > d.kills) {
        d.kills = stats.kills;
        better = true;
      }
      if (stats.won) d.wins++;
      d.at = Date.now();
      const keys = Object.keys(best);
      if (keys.length > MAX_LEVELS) {
        keys.sort((a, b) => (best[a].at || 0) - (best[b].at || 0));
        for (let i = 0; i < keys.length - MAX_LEVELS; i++) delete best[keys[i]];
      }
      this.save();
      return better;
    }
  }

  FV.Storage = Storage;
})((globalThis.FV = globalThis.FV || {}));
