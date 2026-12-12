// src/level/LevelGen.js
// 关卡生成器：把一份 53 周的贡献日历变成一局 5 分钟的刷怪时间轴。纯函数，同样的日历永远得到同样的关卡。
//
// 规则（都在这一个文件里，想改手感改这里的 TUNING）：
//   · 一周 = RUN_SECONDS / 53 ≈ 5.66 秒，从左到右走完一年。
//   · 每周的刷怪速度 = 基础时间轴（data/waves.js，保证后期比前期难）× 这一周的“热度”。
//     热度按这份日历自己的最大周来算，所以提交多的人和提交少的人都能得到有起伏的一局。
//   · 全年总量只做轻微的整体加成（取对数），不会让大佬的关卡没法玩。
//   · 提交最多的几周各触发一次合围；提交最多的那一天决定首领“夜魇”的登场时间；
//     最长连续提交天数让首领更硬。
(function (FV) {
  'use strict';

  const TUNING = {
    WEEK_MIN: 0.6, // 一周零提交时的刷怪倍率（喘息期）
    WEEK_MAX: 1.25, // 全年最猛那一周的刷怪倍率
    HEAT_MIN: 0.88, // 全年几乎没提交时的整体倍率
    HEAT_MAX: 1.05, // 全年 4000 次以上时的整体倍率
    HEAT_FULL: 4000,
    MIN_INTERVAL: 0.3,
    RING_WEEKS: 6, // 最多取几个“最猛的周”做合围
    RING_MIN_GAP: 3, // 两次合围至少隔几周
    BOSS_MIN_AT: 150,
    BOSS_MAX_AT: 240,
    BOSS_EARLY_HP: 0.62, // 首领最早登场时的生命倍率（那时玩家还弱）
    STREAK_HP_PER_DAY: 0.004, // 每连续一天，首领生命 +0.4%
    STREAK_HP_CAP: 0.4,
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /** 基础时间轴在 t 秒时所处的时间段。 */
  function baseSegmentAt(t) {
    const segs = FV.Waves.segments;
    return segs[FV.Director.segmentIndexAt(t, segs)];
  }

  /** 合围用什么敌人、来多少：越往后越凶。 */
  function ringSpec(t, run, intensity, order) {
    const p = t / run;
    const size = (20 + 36 * p) * lerp(0.8, 1.15, intensity);
    if (p < 0.2) return { enemy: 'moth', count: Math.round(size) };
    if (p < 0.45) {
      return order % 2 === 0
        ? { enemy: 'dasher', count: Math.max(5, Math.round(size * 0.3)) }
        : { enemy: 'moth', count: Math.round(size) };
    }
    if (p < 0.72) {
      return order % 2 === 0
        ? { enemy: 'spitter', count: Math.max(6, Math.round(size * 0.26)) }
        : { enemy: 'brute', count: Math.max(4, Math.round(size * 0.14)) };
    }
    return order % 2 === 0
      ? { enemy: 'moth', count: Math.round(size * 1.05) }
      : { enemy: 'dasher', count: Math.max(8, Math.round(size * 0.36)) };
  }

  /**
   * @param {object} cal FV.Calendar.normalize() 的结果
   * @returns {{ seed, segments, events, bossHpMul, meta }}
   */
  function fromCalendar(cal) {
    const C = FV.Config;
    const T = TUNING;
    const run = C.RUN_SECONDS;
    const n = cal.weeks.length;
    const wk = run / n;
    const maxWeek = Math.max(1, cal.maxWeek || 0);
    const heatT = clamp(Math.log10(1 + (cal.total || 0)) / Math.log10(1 + T.HEAT_FULL), 0, 1);
    const heat = lerp(T.HEAT_MIN, T.HEAT_MAX, heatT);

    const segments = [];
    const weeks = [];
    for (let i = 0; i < n; i++) {
      const total = cal.weeks[i].total;
      // 开方：让中等的周也有存在感，不至于被一两个爆发周压成一条平线
      const intensity = cal.total > 0 ? Math.sqrt(total / maxWeek) : 0;
      const mul = lerp(T.WEEK_MIN, T.WEEK_MAX, intensity) * heat;
      const from = i * wk;
      const base = baseSegmentAt(from);
      segments.push({
        from: Math.round(from * 1000) / 1000,
        interval: Math.max(T.MIN_INTERVAL, Math.round((base.interval / mul) * 1000) / 1000),
        batch: base.batch,
        cap: Math.min(C.MAX_ENEMIES - 8, Math.round(base.cap * clamp(mul, 0.7, 1.2))),
        mix: base.mix,
        week: i,
      });
      weeks.push({ start: cal.weeks[i].start, total, intensity: Math.round(intensity * 1000) / 1000 });
    }

    // ---- 定点事件 ----
    const events = [];
    // 开场和收尾沿用原版的两次合围，保证每一局都有头有尾
    events.push({ at: 26, type: 'ring', enemy: 'moth', count: 22, label: { key: 'lv.first' } });
    events.push({ at: run - 18, type: 'ring', enemy: 'moth', count: 55, label: { key: 'lv.last' } });

    // 首领：提交最多的那一天所在的周，夹在 [BOSS_MIN_AT, BOSS_MAX_AT] 之间
    let bossAt = C.BOSS_TIME;
    if (cal.maxDayWeek >= 0 && cal.maxDay > 0) {
      bossAt = clamp((cal.maxDayWeek + 0.5) * wk, T.BOSS_MIN_AT, T.BOSS_MAX_AT);
    }
    bossAt = Math.round(bossAt * 10) / 10;
    const early = clamp((bossAt - T.BOSS_MIN_AT) / (C.BOSS_TIME - T.BOSS_MIN_AT), 0, 1);
    const bossHpMul =
      lerp(T.BOSS_EARLY_HP, 1, early) * (1 + Math.min(T.STREAK_HP_CAP, (cal.streak || 0) * T.STREAK_HP_PER_DAY));
    events.push({
      at: bossAt, type: 'boss', enemy: 'boss', count: 1,
      label: { key: cal.maxDay > 0 ? 'lv.boss' : 'lv.boss.plain', date: cal.maxDayDate, count: cal.maxDay },
    });

    // 最猛的几周：按周总量从大到小挑，彼此隔开，避开开场、收尾和首领登场的那几秒
    const order = [];
    for (let i = 0; i < n; i++) if (cal.weeks[i].total > 0) order.push(i);
    order.sort((a, b) => cal.weeks[b].total - cal.weeks[a].total || a - b);
    const picked = [];
    for (const i of order) {
      if (picked.length >= T.RING_WEEKS) break;
      const at = (i + 0.5) * wk;
      if (at < 40 || at > run - 30) continue;
      if (Math.abs(at - bossAt) < 8) continue;
      if (picked.some((j) => Math.abs(j - i) < T.RING_MIN_GAP)) continue;
      picked.push(i);
    }
    picked.sort((a, b) => a - b);
    picked.forEach((i, k) => {
      const at = Math.round((i + 0.5) * wk * 10) / 10;
      const spec = ringSpec(at, run, weeks[i].intensity, k);
      events.push({
        at, type: 'ring', enemy: spec.enemy, count: spec.count, week: i,
        label: { key: 'lv.ring', date: cal.weeks[i].start, count: cal.weeks[i].total },
      });
    });
    events.sort((a, b) => a.at - b.at);

    const seed = FV.Calendar.hash((cal.user || '').toLowerCase() + '|' + cal.end + '|' + cal.total) & 0x7fffffff;

    return {
      seed: seed || 1,
      segments,
      events,
      bossHpMul: Math.round(bossHpMul * 1000) / 1000,
      meta: {
        user: cal.user, source: cal.source, end: cal.end, weekSeconds: wk, weeks,
        total: cal.total, streak: cal.streak, maxDay: cal.maxDay, maxDayDate: cal.maxDayDate,
        maxWeek: cal.maxWeek, maxWeekIdx: cal.maxWeekIdx, bossAt,
        bossWeek: clamp(Math.floor(bossAt / wk), 0, n - 1), ringWeeks: picked, heat: Math.round(heat * 1000) / 1000,
      },
    };
  }

  /** 不带日历的“经典关卡”：就是原版时间轴，方便没填用户名时直接玩。 */
  function classic() {
    return { seed: 0, segments: FV.Waves.segments, events: FV.Waves.events, bossHpMul: 1, meta: null };
  }

  /** 时间 t（秒）落在第几周。 */
  function weekAt(level, t) {
    if (!level || !level.meta) return -1;
    const n = level.meta.weeks.length;
    return clamp(Math.floor(t / level.meta.weekSeconds), 0, n - 1);
  }

  FV.LevelGen = { TUNING, fromCalendar, classic, weekAt };
})((globalThis.FV = globalThis.FV || {}));
