// src/core/EventBus.js
// 事件总线：模拟层、表现层、界面层之间只通过事件通信，互不直接引用。
(function (FV) {
  'use strict';

  class EventBus {
    constructor() {
      this._map = new Map();
    }

    /** 订阅事件，返回取消订阅的函数。 */
    on(type, fn, ctx) {
      const entry = { fn, ctx: ctx || null };
      const list = this._map.get(type);
      // 写时复制：emit 过程中增删监听不会打乱正在进行的遍历
      this._map.set(type, list ? list.concat(entry) : [entry]);
      return () => this._remove(type, entry);
    }

    once(type, fn, ctx) {
      const off = this.on(type, (a, b, c, d) => {
        off();
        fn.call(ctx || null, a, b, c, d);
      });
      return off;
    }

    _remove(type, entry) {
      const list = this._map.get(type);
      if (!list) return;
      const next = list.filter((e) => e !== entry);
      if (next.length) this._map.set(type, next);
      else this._map.delete(type);
    }

    /** 固定最多 4 个参数，避免每次 emit 产生数组垃圾。 */
    emit(type, a, b, c, d) {
      const list = this._map.get(type);
      if (!list) return;
      for (let i = 0, n = list.length; i < n; i++) {
        const e = list[i];
        e.fn.call(e.ctx, a, b, c, d);
      }
    }

    count(type) {
      const list = this._map.get(type);
      return list ? list.length : 0;
    }

    clear() {
      this._map.clear();
    }
  }

  /** 全部事件名集中在这里，避免散落的字符串。 */
  const E = {
    FLOW_CHANGED: 'flow:changed', // (next, prev)
    RUN_STARTED: 'run:started', // (world)
    TIME_TICK: 'time:tick', // (secondsLeft)
    HP_CHANGED: 'player:hp', // (hp, maxHp)
    XP_CHANGED: 'player:xp', // (xp, xpNext, level)
    PLAYER_HURT: 'player:hurt', // (amount, hp)
    PLAYER_HEALED: 'player:healed', // (amount)
    PLAYER_DASH: 'player:dash', // (player)
    PLAYER_DIED: 'player:died', // ()
    LEVEL_UP: 'player:levelup', // (level) 每升一级发一次
    UPGRADE_OFFERED: 'upgrade:offered', // (choices | null, level, pending) 有新的三选一可选；choices 为 null 表示已经选完
    UPGRADE_APPLIED: 'player:upgrade', // (choice)
    LOADOUT_CHANGED: 'player:loadout', // (world)
    ENEMY_SPAWNED: 'enemy:spawned', // (enemy)
    ENEMY_HIT: 'enemy:hit', // (enemy, amount)
    ENEMY_KILLED: 'enemy:killed', // (enemy)
    ENEMY_TELEGRAPH: 'enemy:telegraph', // (enemy)
    ENEMY_SHOT: 'enemy:shot', // (enemy)
    BOSS_SPAWNED: 'boss:spawned', // (enemy)
    BOSS_KILLED: 'boss:killed', // (enemy)
    WEAPON_FIRED: 'weapon:fired', // (weaponId)
    NOVA: 'fx:nova', // (x, y, radius)
    CHAIN: 'fx:chain', // (points[])
    PICKUP: 'pickup:collected', // (pickup)
    SWARM_WARNING: 'wave:swarm', // (text, type)

    // 表现层每帧同步完后发一次，界面层用它做低频轮询
    FRAME: 'view:frame', // (dt)

    // 界面/输入 → 应用层的意图。界面只发意图，不直接改游戏状态
    UI_START: 'ui:start',
    UI_RESTART: 'ui:restart',
    UI_QUIT: 'ui:quit',
    UI_PAUSE_TOGGLE: 'ui:pause-toggle',
    UI_RESUME: 'ui:resume',
    UI_CHOOSE: 'ui:choose', // (index)
    UI_CONFIRM: 'ui:confirm',
    UI_MUTE_TOGGLE: 'ui:mute-toggle',
    UI_LOAD_USER: 'ui:load-user', // (username) 读取某个用户的贡献日历
    UI_WATCH: 'ui:watch', // 让机器人打一局给我看
    UI_TAKEOVER: 'ui:takeover', // 观战中接管操作
    UI_LANG_TOGGLE: 'ui:lang-toggle',
    MUTE_CHANGED: 'audio:muted', // (muted)

    // 应用层 → 界面：关卡数据和语言的变化
    CAL_LOADING: 'cal:loading', // (username)
    CAL_READY: 'cal:ready', // (calendar | null, level | null) null 表示回到经典关卡
    CAL_INVALID: 'cal:invalid', // (username)
    LANG_CHANGED: 'lang:changed', // (lang)
    AUTOPILOT_CHANGED: 'bot:autopilot', // (on)
  };

  FV.EventBus = EventBus;
  FV.E = E;
})((globalThis.FV = globalThis.FV || {}));
