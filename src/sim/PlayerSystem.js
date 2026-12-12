// src/sim/PlayerSystem.js
// 玩家：normal / dash / dead 三个状态。输入由表现层写进 world.input，这里只读不关心来源（键盘、摇杆、测试脚本都一样）。
(function (FV) {
  'use strict';
  const E = FV.E;

  function createPlayer() {
    const p = {
      x: 0, y: 0, r: FV.Config.PLAYER.radius,
      hp: 0, level: 1, xp: 0, xpNext: 0,
      faceX: 1, faceY: 0, // 最近一次移动方向（单位向量），冲刺朝这个方向
      aimX: 1, aimY: 0, // 瞄准方向（单位向量），萤光弹朝这个方向打
      moving: false,
      invuln: 0, dashCd: 0, dashDirX: 1, dashDirY: 0,
      dead: false,
      stats: { maxHp: 0, speed: 0, pickupRadius: 0, damageMul: 1, cdMul: 1, regen: 0 },
      sm: null,
    };
    p.sm = new FV.StateMachine(p);
    return p;
  }

  function clampToArena(p) {
    const C = FV.Config;
    const hw = C.ARENA_W / 2 - p.r;
    const hh = C.ARENA_H / 2 - p.r;
    if (p.x < -hw) p.x = -hw;
    else if (p.x > hw) p.x = hw;
    if (p.y < -hh) p.y = -hh;
    else if (p.y > hh) p.y = hh;
  }

  const PlayerStates = {
    normal: {
      update(p, dt, world) {
        const inp = world.input;
        let ix = inp.x;
        let iy = inp.y;
        const len = Math.sqrt(ix * ix + iy * iy);
        p.moving = len > 0.05;
        if (p.moving) {
          // 摇杆可以半速推，键盘斜向不会更快
          const scale = len > 1 ? 1 / len : 1;
          ix *= scale;
          iy *= scale;
          p.x += ix * p.stats.speed * dt;
          p.y += iy * p.stats.speed * dt;
          p.faceX = ix / (len * scale);
          p.faceY = iy / (len * scale);
        }
        if (inp.dash) {
          inp.dash = false;
          if (p.dashCd <= 0) p.sm.set('dash');
        }
      },
    },
    dash: {
      enter(p, world) {
        p.dashDirX = p.faceX;
        p.dashDirY = p.faceY;
        p.dashCd = FV.Config.PLAYER.dashCooldown;
        world.bus.emit(E.PLAYER_DASH, p);
      },
      update(p, dt, world) {
        const cfg = FV.Config.PLAYER;
        const s = p.stats.speed * cfg.dashSpeedMul;
        p.x += p.dashDirX * s * dt;
        p.y += p.dashDirY * s * dt;
        p.moving = true;
        world.input.dash = false;
        if (p.sm.time >= cfg.dashTime) p.sm.set('normal');
      },
    },
    dead: {
      enter(p) {
        p.moving = false;
      },
    },
  };

  const PlayerSystem = {
    createPlayer,
    States: PlayerStates,

    reset(world) {
      const p = world.player;
      p.x = 0;
      p.y = 0;
      p.level = 1;
      p.xp = 0;
      p.xpNext = FV.Config.xpFor(1);
      p.faceX = 1;
      p.faceY = 0;
      p.aimX = 1;
      p.aimY = 0;
      p.moving = false;
      p.invuln = 0;
      p.dashCd = 0;
      p.dead = false;
      FV.Progression.recompute(world);
      p.hp = p.stats.maxHp;
      p.sm.configure(PlayerStates, 'normal', world);
    },

    update(world, dt) {
      const p = world.player;
      if (p.invuln > 0) p.invuln -= dt;
      if (p.dashCd > 0) p.dashCd -= dt;
      if (p.stats.regen > 0 && p.hp < p.stats.maxHp && !p.dead) {
        p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.regen * dt);
      }
      // 瞄准方向：输入给的向量归一化后记在玩家身上；给的是零向量就保持原方向
      const ax = world.input.aimX;
      const ay = world.input.aimY;
      const al = Math.sqrt(ax * ax + ay * ay);
      if (al > 0.001 && !p.dead) {
        p.aimX = ax / al;
        p.aimY = ay / al;
      }
      p.sm.update(dt);
      clampToArena(p);
    },
  };

  FV.PlayerSystem = PlayerSystem;
})((globalThis.FV = globalThis.FV || {}));
