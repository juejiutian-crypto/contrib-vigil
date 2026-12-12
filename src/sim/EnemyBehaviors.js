// src/sim/EnemyBehaviors.js
// 敌人 AI：每种 behavior 是一张共享的状态表。状态只负责“决定这一帧想往哪走/要不要出手”，
// 真正的位移、分离、接触伤害统一在 EnemySystem 里做。
(function (FV) {
  'use strict';
  const E = FV.E;

  // 朝玩家移动；返回与玩家的距离
  function seek(e, world, mul) {
    const p = world.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const s = e.speed * mul;
    e.vx = (dx / d) * s;
    e.vy = (dy / d) * s;
    e.faceX = dx;
    return d;
  }

  function distToPlayer(e, world) {
    const dx = world.player.x - e.x;
    const dy = world.player.y - e.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function aimAtPlayer(e, world) {
    const p = world.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    e.dirX = dx / d;
    e.dirY = dy / d;
    e.faceX = dx;
  }

  function stop(e) {
    e.vx = 0;
    e.vy = 0;
  }

  function shootAt(world, e, dirX, dirY) {
    const def = e.def;
    FV.ProjectileSystem.spawn(
      world, 'ebullet',
      e.x + dirX * e.r, e.y + dirY * e.r,
      dirX * def.shotSpeed, dirY * def.shotSpeed,
      7, e.damage, 0, def.shotLife, true
    );
  }

  // ---- 蓄力冲撞（疾影和首领共用），时长和倍率来自各自的数据表 ----
  const windupState = (nextName) => ({
    enter(e, world) {
      stop(e);
      aimAtPlayer(e, world);
      world.bus.emit(E.ENEMY_TELEGRAPH, e);
    },
    update(e, dt, world) {
      stop(e);
      // 蓄力前 60% 还在瞄准，之后锁定方向，给玩家留出闪避窗口
      if (e.sm.time < e.def.windup * 0.6) aimAtPlayer(e, world);
      if (e.sm.time >= e.def.windup) e.sm.set(nextName);
    },
  });

  const chargeState = (nextName) => ({
    update(e) {
      const s = e.speed * e.def.chargeMul;
      e.vx = e.dirX * s;
      e.vy = e.dirY * s;
      if (e.sm.time >= e.def.chargeTime) e.sm.set(nextName);
    },
  });

  const chaser = {
    initial: 'chase',
    states: {
      chase: {
        update(e, dt, world) {
          seek(e, world, 1);
        },
      },
    },
  };

  const dasher = {
    initial: 'approach',
    states: {
      approach: {
        update(e, dt, world) {
          const d = seek(e, world, 1);
          if (d < e.def.triggerDist && e.sm.time > 0.4) e.sm.set('windup');
        },
      },
      windup: windupState('charge'),
      charge: chargeState('recover'),
      recover: {
        update(e, dt, world) {
          seek(e, world, 0.25);
          if (e.sm.time >= e.def.recover) e.sm.set('approach');
        },
      },
    },
  };

  const spitter = {
    initial: 'approach',
    states: {
      approach: {
        update(e, dt, world) {
          const d = seek(e, world, 1);
          if (d < e.def.keepDist + 20) e.sm.set('aim');
        },
      },
      aim: {
        enter(e, world) {
          stop(e);
          world.bus.emit(E.ENEMY_TELEGRAPH, e);
        },
        update(e, dt, world) {
          stop(e);
          aimAtPlayer(e, world);
          if (e.sm.time >= e.def.aimTime) {
            shootAt(world, e, e.dirX, e.dirY);
            world.bus.emit(E.ENEMY_SHOT, e);
            e.sm.set('strafe');
          }
        },
      },
      strafe: {
        enter(e, world) {
          e.flag = world.rng.chance(0.5) ? 1 : -1; // 绕行方向
        },
        update(e, dt, world) {
          aimAtPlayer(e, world);
          const d = distToPlayer(e, world);
          // 切向绕行 + 径向修正，保持在 keepDist 附近
          const radial = Math.max(-1, Math.min(1, (d - e.def.keepDist) / 80));
          e.vx = (-e.dirY * e.flag * 0.8 + e.dirX * radial) * e.speed;
          e.vy = (e.dirX * e.flag * 0.8 + e.dirY * radial) * e.speed;
          if (e.sm.time >= e.def.strafeTime) e.sm.set(d < e.def.keepDist + 90 ? 'aim' : 'approach');
        },
      },
    },
  };

  const BOSS_MOVES = ['burst', 'summon', 'windup'];

  function radialBurst(world, e, count, offset) {
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      shootAt(world, e, Math.cos(a), Math.sin(a));
    }
    world.bus.emit(E.ENEMY_SHOT, e);
  }

  const boss = {
    initial: 'chase',
    states: {
      chase: {
        update(e, dt, world) {
          // 半血以下进入狂暴：追得更快、出招更勤
          const enraged = e.hp <= e.maxHp * e.def.enrageAt;
          seek(e, world, enraged ? 1.25 : 1);
          if (e.sm.time >= (enraged ? e.def.enrageChaseTime : e.def.chaseTime)) {
            const move = BOSS_MOVES[e.phase % BOSS_MOVES.length];
            e.phase++;
            e.sm.set(move);
          }
        },
      },
      // 两圈环形弹幕，第二圈错开半格；狂暴后追加第三圈
      burst: {
        enter(e, world) {
          stop(e);
          e.flag = 0;
          world.bus.emit(E.ENEMY_TELEGRAPH, e);
        },
        update(e, dt, world) {
          stop(e);
          const t = e.sm.time;
          const n = e.def.burstCount;
          const enraged = e.hp <= e.maxHp * e.def.enrageAt;
          if (e.flag === 0 && t >= 0.7) {
            e.flag = 1;
            radialBurst(world, e, n, 0);
          } else if (e.flag === 1 && t >= 1.2) {
            e.flag = 2;
            radialBurst(world, e, n, Math.PI / n);
          } else if (e.flag === 2 && enraged && t >= 1.7) {
            e.flag = 3;
            radialBurst(world, e, n, Math.PI / (n * 2));
          }
          if (t >= (enraged ? 2.1 : 1.6)) e.sm.set('chase');
        },
      },
      // 在身边召唤一圈影蛾
      summon: {
        enter(e, world) {
          stop(e);
          e.flag = 0;
          world.bus.emit(E.ENEMY_TELEGRAPH, e);
        },
        update(e, dt, world) {
          stop(e);
          if (e.flag === 0 && e.sm.time >= 0.6) {
            e.flag = 1;
            const n = e.def.summonCount;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2;
              FV.EnemySystem.spawn(world, 'moth', e.x + Math.cos(a) * 95, e.y + Math.sin(a) * 95);
            }
          }
          if (e.sm.time >= 1.0) e.sm.set('chase');
        },
      },
      windup: windupState('charge'),
      charge: chargeState('chase'),
    },
  };

  FV.EnemyBehaviors = { chaser, dasher, spitter, boss };
})((globalThis.FV = globalThis.FV || {}));
