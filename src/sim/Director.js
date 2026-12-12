// src/sim/Director.js
// 刷怪导演：读 world.level 的时间轴（经典关卡或由贡献日历生成的关卡），决定什么时候在哪刷什么。
(function (FV) {
  'use strict';
  const E = FV.E;

  const Director = {
    reset(world) {
      world.dir = { timer: 1.2, segIdx: 0, eventIdx: 0 };
    },

    /** 纯函数：给定时间返回所处的时间段下标。 */
    segmentIndexAt(time, segments) {
      let idx = 0;
      for (let i = 0; i < segments.length; i++) {
        if (segments[i].from <= time) idx = i;
        else break;
      }
      return idx;
    },

    update(world, dt) {
      const W = world.level;
      const d = world.dir;
      const t = world.time;

      while (d.eventIdx < W.events.length && W.events[d.eventIdx].at <= t) {
        Director.fireEvent(world, W.events[d.eventIdx++]);
      }

      while (d.segIdx + 1 < W.segments.length && W.segments[d.segIdx + 1].from <= t) d.segIdx++;
      const seg = W.segments[d.segIdx];

      d.timer -= dt;
      if (d.timer > 0) return;
      d.timer += seg.interval;
      const pt = world._pt;
      for (let i = 0; i < seg.batch; i++) {
        if (world.enemies.count >= seg.cap) break;
        const id = world.rng.weighted(seg.mix);
        FV.EnemySystem.ringPoint(world, pt);
        FV.EnemySystem.spawn(world, id, pt.x, pt.y);
      }
    },

    /** 事件的横幅文案：label 走多语言表，text 是写死的备用。 */
    eventText(ev) {
      if (ev.label) return FV.t(ev.label.key, ev.label);
      return ev.text || '';
    },

    fireEvent(world, ev) {
      const pt = world._pt;
      const base = world.rng.range(0, Math.PI * 2);
      for (let i = 0; i < ev.count; i++) {
        // 合围：沿出生环均匀分布
        FV.EnemySystem.ringPoint(world, pt, base + (i / ev.count) * Math.PI * 2);
        let e = FV.EnemySystem.spawn(world, ev.enemy, pt.x, pt.y);
        if (!e && ev.type === 'boss') {
          // 首领必须登场：池满时挤掉一只普通敌人
          const items = world.enemies.items;
          for (let j = 0; j < items.length; j++) {
            if (items[j].active && !items[j].def.boss) {
              world.enemies.release(items[j]);
              break;
            }
          }
          e = FV.EnemySystem.spawn(world, ev.enemy, pt.x, pt.y);
        }
      }
      const text = Director.eventText(ev);
      if (text) world.bus.emit(E.SWARM_WARNING, text, ev.type);
    },
  };

  FV.Director = Director;
})((globalThis.FV = globalThis.FV || {}));
