// src/level/Calendar.js
// 贡献日历的整理与统计。纯函数，不联网：输入是“某天有几次贡献”的列表，输出对齐成 53 周的表。
// 支持三种来源的原始格式（见 normalize），另外能按用户名生成一份“示例日历”供离线演示。
(function (FV) {
  'use strict';

  const WEEKS = 53;
  const DAY_MS = 86400000;

  /** 'YYYY-MM-DD' → UTC 零点的毫秒数；格式不对返回 NaN。 */
  function parseDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }

  function formatDate(ms) {
    const d = new Date(ms);
    const mm = d.getUTCMonth() + 1;
    const dd = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  /** GitHub 用户名规则：字母数字和连字符，1 到 39 位，不以连字符开头或结尾。 */
  function isValidUser(name) {
    return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(String(name || ''));
  }

  /** 把各种来源的原始数据抽成 [{ date, count }]。认不出来返回 null。 */
  function extractDays(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let list = null;
    if (Array.isArray(raw)) list = raw;
    else if (Array.isArray(raw.days)) list = raw.days; // 本项目自己的格式
    else if (Array.isArray(raw.contributions)) list = raw.contributions; // 公共贡献接口的格式
    else {
      // GitHub GraphQL：data.user.contributionsCollection.contributionCalendar.weeks[].contributionDays[]
      let cal = raw;
      if (cal.data) cal = cal.data;
      if (cal.user) cal = cal.user;
      if (cal.contributionsCollection) cal = cal.contributionsCollection;
      if (cal.contributionCalendar) cal = cal.contributionCalendar;
      if (Array.isArray(cal.weeks)) {
        list = [];
        for (const w of cal.weeks) {
          const ds = (w && (w.contributionDays || w.days)) || [];
          for (const d of ds) list.push(d);
        }
      }
    }
    if (!list) return null;
    const out = [];
    for (const d of list) {
      if (!d) continue;
      const ms = parseDate(d.date);
      if (isNaN(ms)) continue;
      const n = d.count !== undefined ? d.count : d.contributionCount;
      const count = Math.max(0, Math.floor(Number(n) || 0));
      out.push({ ms, count });
    }
    return out;
  }

  /**
   * 整理成固定 53 周的日历（周日开头，和 GitHub 主页上的贡献图一致）。
   * 返回 { user, source, end, weeks: [{ start, days: [7 个数，未来的日子为 -1], total }], ...统计 }
   */
  function normalize(raw, user, source) {
    const days = extractDays(raw);
    if (!days) throw new Error('Unrecognized contribution data');
    const byDay = new Map();
    let last = -Infinity;
    for (const d of days) {
      byDay.set(d.ms, (byDay.get(d.ms) || 0) + d.count);
      if (d.ms > last) last = d.ms;
    }
    if (!isFinite(last)) {
      // 一条数据都没有：给一张全空的表，以今天为结尾
      const now = new Date();
      last = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    }
    // 最后一周的周日
    const lastDow = new Date(last).getUTCDay();
    const lastWeekStart = last - lastDow * DAY_MS;
    const firstWeekStart = lastWeekStart - (WEEKS - 1) * 7 * DAY_MS;

    const weeks = [];
    for (let w = 0; w < WEEKS; w++) {
      const start = firstWeekStart + w * 7 * DAY_MS;
      const row = [];
      let total = 0;
      for (let d = 0; d < 7; d++) {
        const ms = start + d * DAY_MS;
        if (ms > last) {
          row.push(-1);
          continue;
        }
        const c = byDay.get(ms) || 0;
        row.push(c);
        total += c;
      }
      weeks.push({ start: formatDate(start), days: row, total });
    }
    const cal = {
      user: String(user || (raw && raw.user) || ''),
      source: source || (raw && raw.source) || 'file',
      end: formatDate(last),
      weeks,
    };
    return Object.assign(cal, stats(cal));
  }

  /** 统计：总数、活跃天数、最长连续、最猛的一天、最猛的一周。 */
  function stats(cal) {
    let total = 0;
    let activeDays = 0;
    let maxDay = 0;
    let maxDayDate = '';
    let maxDayWeek = -1;
    let maxWeek = 0;
    let maxWeekIdx = -1;
    let run = 0;
    let streak = 0;
    let streakEndWeek = -1;
    for (let w = 0; w < cal.weeks.length; w++) {
      const wk = cal.weeks[w];
      const startMs = parseDate(wk.start);
      if (wk.total > maxWeek) {
        maxWeek = wk.total;
        maxWeekIdx = w;
      }
      for (let d = 0; d < 7; d++) {
        const c = wk.days[d];
        if (c < 0) continue;
        total += c;
        if (c > 0) {
          activeDays++;
          run++;
          if (run > streak) {
            streak = run;
            streakEndWeek = w;
          }
        } else {
          run = 0;
        }
        if (c > maxDay) {
          maxDay = c;
          maxDayDate = formatDate(startMs + d * DAY_MS);
          maxDayWeek = w;
        }
      }
    }
    return { total, activeDays, maxDay, maxDayDate, maxDayWeek, maxWeek, maxWeekIdx, streak, streakEndWeek };
  }

  /** 0..4 的颜色档位，和 GitHub 的五档类似：按这份日历自己的最大值分档。 */
  function levelOf(count, maxDay) {
    if (count <= 0) return 0;
    if (maxDay <= 4) return Math.min(4, count);
    const r = count / maxDay;
    if (r > 0.75) return 4;
    if (r > 0.5) return 3;
    if (r > 0.25) return 2;
    return 1;
  }

  /** FNV-1a 32 位哈希，用来从字符串得到稳定的种子。 */
  function hash(str) {
    let h = 0x811c9dc5;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  /**
   * 示例日历：按名字生成一份固定的、看着像真人作息的贡献表（工作日多、偶尔冲刺、偶尔断档）。
   * 只在取不到真实数据时用，界面上会明确标成“示例数据”。
   */
  function demo(user, endDate) {
    const name = String(user || 'demo');
    const rng = new FV.Rng(hash('demo|' + name.toLowerCase()));
    let end = parseDate(endDate);
    if (isNaN(end)) end = Date.UTC(2026, 0, 3); // 固定的默认结尾，保证离线演示每次一样
    const n = WEEKS * 7;
    const days = [];
    const base = rng.range(0.6, 3.2);
    let mood = 1;
    let gap = 0;
    for (let i = n - 1; i >= 0; i--) {
      const ms = end - i * DAY_MS;
      const dow = new Date(ms).getUTCDay();
      if (dow === 0) {
        // 每周换一次状态：偶尔冲刺，偶尔休假
        const r = rng.float();
        mood = r < 0.12 ? rng.range(2.2, 4.5) : r < 0.24 ? rng.range(0, 0.25) : rng.range(0.5, 1.5);
        gap = rng.chance(0.06) ? 7 : 0;
      }
      let c = 0;
      if (gap > 0) {
        gap--;
      } else {
        const weekend = dow === 0 || dow === 6 ? 0.35 : 1;
        const lambda = base * mood * weekend;
        // 用几次伯努利试验近似泊松分布，够用了
        const trials = Math.ceil(lambda * 3) + 1;
        for (let k = 0; k < trials; k++) if (rng.chance(lambda / trials)) c++;
        if (rng.chance(0.015)) c += rng.int(6, 22);
      }
      days.push({ date: formatDate(ms), count: c });
    }
    return normalize({ days }, name, 'demo');
  }

  FV.Calendar = { WEEKS, parseDate, formatDate, isValidUser, extractDays, normalize, stats, levelOf, hash, demo };
})((globalThis.FV = globalThis.FV || {}));
