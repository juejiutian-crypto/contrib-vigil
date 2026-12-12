// src/sim/World.js
// 模拟层的根对象：持有全部游戏状态，并用一个流程状态机管理 idle / playing / paused / gameover / victory。
// 升级不是一个流程状态：三选一挂在 world.choices 上，游戏照常进行，玩家随时可以选。
// 这一层不碰 Phaser 和 DOM，所以能在 Node 里整局跑测试；表现层只读它的数据、听它的事件。
(function (FV) {
  'use strict';
  const E = FV.E;

  const FlowStates = {
    idle: {},
    playing: {
      update(world, dt) {
        world.step(dt);
      },
    },
    paused: {},
    gameover: {
      enter(world) {
        world.stats.time = world.time;
        world.stats.level = world.player.level;
        world.bus.emit(E.PLAYER_DIED);
      },
    },
    victory: {
      enter(world) {
        world.stats.time = FV.Config.RUN_SECONDS;
        world.stats.level = world.player.level;
        world.stats.won = true;
        // 天亮：场上的影子全部消散（不掉落）
        // 这里不走 Combat.killEnemy：不计击杀数，也不算击败首领
        const items = world.enemies.items;
        for (let i = 0; i < items.length; i++) {
          const e = items[i];
          if (!e.active) continue;
          world.bus.emit(E.ENEMY_KILLED, e);
          world.enemies.release(e);
        }
        world.bossAlive = false;
        world.projectiles.releaseAll();
      },
    },
  };

  class World {
    constructor(bus) {
      const C = FV.Config;
      this.bus = bus;
      this.rng = new FV.Rng(1);
      this.enemies = new FV.Pool(C.MAX_ENEMIES, FV.EnemySystem.createEnemy);
      this.projectiles = new FV.Pool(C.MAX_PROJECTILES, FV.ProjectileSystem.createProjectile);
      this.pickups = new FV.Pool(C.MAX_PICKUPS, FV.PickupSystem.createPickup);
      this.orbs = [];
      for (let i = 0; i < C.MAX_ORBS; i++) this.orbs.push({ active: false, x: 0, y: 0 });
      this.hash = new FV.SpatialHash(80);
      this.player = FV.PlayerSystem.createPlayer();
      // aimX/aimY 是瞄准方向（不必归一化），fire 表示是否按着开火
      this.input = { x: 0, y: 0, dash: false, aimX: 1, aimY: 0, fire: false };

      // 出生环半径：表现层会按屏幕可视范围更新，保证敌人在视野外出现
      this.spawnRadius = 780;
      this.maxEnemyR = 50;

      // 复用的临时容器，避免每帧分配
      this._q = [];
      this._qSep = [];
      this._pt = { x: 0, y: 0 };

      this.level = World.classicLevel();

      this.flow = new FV.StateMachine(this).configure(FlowStates, 'idle', this);
      this.flow.onChange = (next, prev) => this.bus.emit(E.FLOW_CHANGED, next, prev);
      this.reset(1);
    }

    reset(seed) {
      this.rng.seed(seed);
      this.time = 0;
      this._uid = 0;
      this._stamp = 0;
      this._lastLeft = -1;
      this._lastHp = -1;
      this.enemies.releaseAll();
      this.projectiles.releaseAll();
      this.pickups.releaseAll();
      this.hash.clear();
      for (let i = 0; i < this.orbs.length; i++) this.orbs[i].active = false;
      this.input.x = 0;
      this.input.y = 0;
      this.input.dash = false;
      this.input.fire = false;
      this.weapons = [FV.WeaponSystem.createInstance(FV.START_WEAPON)];
      this.passives = {};
      this.pendingLevels = 0;
      this.choices = null;
      this.bossAlive = false;
      this.stats = {
        kills: 0, damageDealt: 0, damageTaken: 0, xpCollected: 0,
        time: 0, level: 1, won: false, bossKilled: false,
      };
      FV.PlayerSystem.reset(this);
      FV.Director.reset(this);
    }

    /**
     * 开一局新的。
     * @param {number} [seed] 不传时：带日历的关卡用关卡自己的种子（同一份日历每次刷怪都一样），经典关卡用当前时间。
     * @param {object} [level] 关卡（见 level/LevelGen.js）；不传则沿用上一局的关卡。
     */
    start(seed, level) {
      if (level) this.level = level;
      if (seed === undefined) seed = this.level.seed || (Date.now() & 0x7fffffff);
      this.seed = seed; // 这一局实际用的种子（调试、复现用）
      this.reset(seed);
      this.flow.set('playing');
      this.bus.emit(E.RUN_STARTED, this);
      this.bus.emit(E.LOADOUT_CHANGED, this);
      this._emitVitals(true);
    }

    /** 回到待机（主菜单）。 */
    stop() {
      this.reset(1);
      this.flow.set('idle');
    }

    update(dt) {
      this.flow.update(dt);
    }

    /** 一帧模拟。系统顺序固定：玩家 → 刷怪 → 敌人 → 武器 → 子弹 → 掉落。 */
    step(dt) {
      this.time += dt;
      FV.PlayerSystem.update(this, dt);
      FV.Director.update(this, dt);
      FV.EnemySystem.update(this, dt);
      FV.WeaponSystem.update(this, dt);
      FV.ProjectileSystem.update(this, dt);
      FV.PickupSystem.update(this, dt);
      this._emitVitals(false);

      // 流程切换统一放在帧末，系统更新中途不改流程状态
      if (this.player.dead) this.flow.set('gameover');
      else if (this.time >= FV.Config.RUN_SECONDS) this.flow.set('victory');
      else if (this.pendingLevels > 0 && !this.choices) this._offerUpgrade();
    }

    _emitVitals(force) {
      const p = this.player;
      const hp = Math.ceil(p.hp);
      if (force || hp !== this._lastHp) {
        this._lastHp = hp;
        this.bus.emit(E.HP_CHANGED, hp, p.stats.maxHp);
      }
      const left = Math.max(0, Math.ceil(FV.Config.RUN_SECONDS - this.time));
      if (force || left !== this._lastLeft) {
        this._lastLeft = left;
        this.bus.emit(E.TIME_TICK, left);
      }
      if (force) this.bus.emit(E.XP_CHANGED, p.xp, p.xpNext, p.level);
    }

    /** 抽一组三选一挂出来。游戏不暂停，界面层只负责在屏幕顶部提醒。 */
    _offerUpgrade() {
      this.choices = FV.Progression.rollChoices(this, 3);
      this.bus.emit(E.UPGRADE_OFFERED, this.choices, this.player.level - this.pendingLevels + 1, this.pendingLevels);
    }

    /** 玩家选了第 index 个升级。还有没用掉的等级时会接着给下一组。 */
    chooseUpgrade(index) {
      if (!this.flow.is('playing') || !this.choices) return false;
      const choice = this.choices[index];
      if (!choice) return false;
      FV.Progression.apply(this, choice);
      this._emitVitals(true);
      this.pendingLevels--;
      if (this.pendingLevels > 0) {
        this._offerUpgrade();
      } else {
        this.choices = null;
        this.bus.emit(E.UPGRADE_OFFERED, null, this.player.level, 0);
      }
      return true;
    }

    pause() {
      if (!this.flow.is('playing')) return false;
      this.flow.set('paused');
      return true;
    }

    resume() {
      if (!this.flow.is('paused')) return false;
      this.flow.set('playing');
      return true;
    }
  }

  /** 经典关卡：原版的固定时间轴。 */
  World.classicLevel = function () {
    return { seed: 0, segments: FV.Waves.segments, events: FV.Waves.events, bossHpMul: 1, meta: null };
  };

  FV.FlowStates = FlowStates;
  FV.World = World;
})((globalThis.FV = globalThis.FV || {}));
