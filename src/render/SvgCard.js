// src/render/SvgCard.js
// 把“日历 + 关卡 + 机器人战报”画成一张会动的 SVG 卡片（放在 GitHub 个人主页 README 里）。
// 纯字符串拼接，不依赖 DOM，也不依赖任何库。动画用 SMIL（<animate>），放在 <img> 里也会动。
//
// 画面：53×7 的贡献格子起初是暗的；一只萤火虫从左到右飞过这一年，飞过的那一周被点亮；
//       每周按刷怪量飞来若干影子，碰到萤火虫就消散；机器人如果半路倒下，光就熄在那一周，后面的格子保持暗色。
//
// opts.freeze = 秒数 时不输出动画，而是输出动画在那一刻的静态画面（用来出封面图，也方便测试时肉眼检查）。
(function (FV) {
  'use strict';

  const W = 860;
  const H = 196;
  const CELL = 12;
  const PITCH = 15;
  const GRID_X = 34;
  const GRID_Y = 50;
  const MAX_DOTS = 150;
  const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',Helvetica,Arial,sans-serif";

  const THEMES = {
    dark: {
      bg: '#0b0f1e', border: '#1e2644', text: '#eef1ff', muted: '#9aa3c7', accent: '#ffd95a',
      dim: ['#141a30', '#1d2547', '#27305e', '#313c78', '#3c4a94'],
      lit: ['#2a2412', '#6b5418', '#a47e20', '#d9a62c', '#ffd95a'],
      enemy: '#9a86ff', boss: '#ff3355', fly: '#fff6c8', glow: '#ffd95a', dawn: '#ffb347',
    },
    light: {
      bg: '#ffffff', border: '#d8dee9', text: '#1f2430', muted: '#5b6479', accent: '#b97700',
      dim: ['#ebedf0', '#d9ddea', '#c3c9de', '#aab3d3', '#8f9bc7'],
      lit: ['#fdf3d0', '#f9dc85', '#f2c14a', '#e6a21c', '#c98500'],
      enemy: '#6a55d8', boss: '#d81b3f', fly: '#ff9d00', glow: '#ffc533', dawn: '#ffcf70',
    },
  };

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function num(v) {
    return String(Math.round(v * 10) / 10);
  }

  /** 把关键时刻整理成 SMIL 认的样子：落在 [0,1]、不递减、首尾是 0 和 1。 */
  function fixKeys(keys) {
    const out = [];
    let prev = 0;
    for (let i = 0; i < keys.length; i++) {
      let k = Math.max(0, Math.min(1, keys[i]));
      if (k < prev) k = prev;
      out.push(k);
      prev = k;
    }
    out[0] = 0;
    out[out.length - 1] = 1;
    return out;
  }

  function sample(values, keys, f) {
    if (f <= keys[0]) return values[0];
    for (let i = 1; i < keys.length; i++) {
      if (f <= keys[i]) {
        const span = keys[i] - keys[i - 1];
        const t = span > 0 ? (f - keys[i - 1]) / span : 1;
        const a = values[i - 1];
        const b = values[i];
        if (Array.isArray(a)) return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        return a + (b - a) * t;
      }
    }
    return values[values.length - 1];
  }

  /**
   * 生成一个元素。anims = [{ attr, values, keys }]，attr 为 'translate' 时 values 是 [x, y] 数组。
   * 动画模式输出 <animate>；定格模式把那一刻的值直接写进属性。
   */
  function makeEl(ctx) {
    return function el(tag, attrs, anims, inner) {
      const a = Object.assign({}, attrs);
      let kids = inner || '';
      if (anims) {
        for (let i = 0; i < anims.length; i++) {
          const an = anims[i];
          const keys = fixKeys(an.keys);
          if (ctx.freeze !== null) {
            const v = sample(an.values, keys, ctx.freeze);
            if (an.attr === 'translate') a.transform = 'translate(' + num(v[0]) + ',' + num(v[1]) + ')';
            else a[an.attr] = String(Math.round(v * 1000) / 1000);
          } else {
            const kt = keys.map((k) => String(Math.round(k * 10000) / 10000)).join(';');
            if (an.attr === 'translate') {
              a.transform = 'translate(' + num(an.values[0][0]) + ',' + num(an.values[0][1]) + ')';
              kids += '<animateTransform attributeName="transform" type="translate" values="' +
                an.values.map((v) => num(v[0]) + ',' + num(v[1])).join(';') +
                '" keyTimes="' + kt + '" dur="' + ctx.dur + 's" repeatCount="indefinite"/>';
            } else {
              a[an.attr] = String(an.values[0]);
              kids += '<animate attributeName="' + an.attr + '" values="' + an.values.join(';') +
                '" keyTimes="' + kt + '" dur="' + ctx.dur + 's" repeatCount="indefinite"/>';
            }
          }
        }
      }
      let s = '<' + tag;
      for (const k in a) s += ' ' + k + '="' + esc(a[k]) + '"';
      return kids ? s + '>' + kids + '</' + tag + '>' : s + '/>';
    };
  }

  /**
   * @param {object} o
   *   calendar  FV.Calendar.normalize() 的结果
   *   level     FV.LevelGen.fromCalendar(calendar)
   *   report    FV.BotRunner.run(level) 的战报
   *   theme     'dark'（默认）| 'light'
   *   duration  一轮动画多少秒（默认 20）
   *   freeze    不为 undefined 时输出这一秒的静态画面
   * @returns {string} 完整的 SVG 文本
   */
  function render(o) {
    const cal = o.calendar;
    const level = o.level;
    const rep = o.report;
    const th = THEMES[o.theme] || THEMES.dark;
    const dur = o.duration || 20;
    const ctx = { dur, freeze: o.freeze === undefined || o.freeze === null ? null : Math.max(0, Math.min(1, o.freeze / dur)) };
    const el = makeEl(ctx);
    const t = FV.t;
    const n = cal.weeks.length;
    const SWEEP = 0.8; // 一轮里前 80% 的时间用来飞过这一年，剩下的定格展示结果
    const END = 0.985; // 临近结尾把所有东西收回初始状态，好接上下一轮
    const kOf = (w) => ((w + 0.5) / n) * SWEEP;
    const last = rep.won ? n - 1 : Math.max(0, Math.min(n - 1, rep.deathWeek));
    const kLast = kOf(last);
    const rng = new FV.Rng(level.seed || 1);

    // ---- 萤火虫的路线：每周停在这一周提交最多的那一天所在的行（平滑一下，别跳得太猛） ----
    const pos = [];
    let py = GRID_Y + 3 * PITCH + CELL / 2;
    for (let w = 0; w < n; w++) {
      const days = cal.weeks[w].days;
      let best = -1;
      let bc = 0;
      for (let d = 0; d < 7; d++) if (days[d] > bc) { bc = days[d]; best = d; }
      const ty = best >= 0 ? GRID_Y + best * PITCH + CELL / 2 : py;
      py = py * 0.45 + ty * 0.55;
      pos.push([GRID_X + w * PITCH + CELL / 2, py]);
    }

    const parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H +
      '" role="img" aria-label="' + esc(t('svg.title', { user: cal.user })) + '">');
    parts.push('<title>' + esc(t('svg.title', { user: cal.user }) + ' · ' + t('app.title')) + '</title>');
    parts.push('<defs><radialGradient id="cvg"><stop offset="0" stop-color="' + th.glow + '" stop-opacity="0.85"/>' +
      '<stop offset="1" stop-color="' + th.glow + '" stop-opacity="0"/></radialGradient>' +
      '<clipPath id="cvc"><rect x="0.5" y="0.5" width="' + (W - 1) + '" height="' + (H - 1) + '" rx="10"/></clipPath></defs>');
    parts.push(el('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, rx: 10, fill: th.bg, stroke: th.border }));
    parts.push('<g clip-path="url(#cvc)">');

    // ---- 标题 ----
    let sub = t('svg.sub', { total: cal.total, streak: cal.streak });
    if (cal.source === 'demo') sub += ' · ' + t('svg.demo');
    parts.push('<text x="' + GRID_X + '" y="30" font-family="' + FONT + '" font-size="15" font-weight="700" fill="' + th.text + '">' +
      esc(t('svg.title', { user: cal.user })) +
      '<tspan dx="10" font-size="12" font-weight="400" fill="' + th.muted + '">' + esc(sub) + '</tspan></text>');
    parts.push('<text x="' + (W - GRID_X) + '" y="30" text-anchor="end" font-family="' + FONT + '" font-size="12" font-weight="700" fill="' +
      th.accent + '">' + esc(t('app.title')) + '</text>');

    // ---- 格子：暗色一层（常驻），亮色一层（按周淡入） ----
    const dim = [];
    for (let w = 0; w < n; w++) {
      const days = cal.weeks[w].days;
      const x = GRID_X + w * PITCH;
      let lit = '';
      for (let d = 0; d < 7; d++) {
        if (days[d] < 0) continue;
        const lv = FV.Calendar.levelOf(days[d], cal.maxDay);
        const y = GRID_Y + d * PITCH;
        dim.push('<rect x="' + x + '" y="' + y + '" width="' + CELL + '" height="' + CELL + '" rx="2.5" fill="' + th.dim[lv] + '"/>');
        lit += '<rect x="' + x + '" y="' + y + '" width="' + CELL + '" height="' + CELL + '" rx="2.5" fill="' + th.lit[lv] + '"/>';
      }
      // 机器人活着走完的那些周才会被点亮
      const survived = rep.won || w < last;
      if (survived && lit) {
        const k = kOf(w);
        dim.push(el('g', {}, [{ attr: 'opacity', values: [0, 0, 1, 1, 0], keys: [0, k - 0.004, k + 0.012, END, 1] }], lit));
      }
    }
    parts.push(dim.join(''));

    // ---- 天亮：赢了的话最后给整张卡片罩一层暖光 ----
    if (rep.won) {
      parts.push(el('rect', { x: 0, y: 0, width: W, height: H, fill: th.dawn },
        [{ attr: 'opacity', values: [0, 0, 0.14, 0.14, 0], keys: [0, SWEEP, SWEEP + 0.05, END, 1] }]));
    }

    // ---- 影子：每周按刷怪量飞来，撞上萤火虫就消散 ----
    let totalSpawned = 0;
    for (let w = 0; w <= last; w++) totalSpawned += rep.weeks[w].spawned;
    const scale = totalSpawned > 0 ? Math.min(0.5, MAX_DOTS / totalSpawned) : 0;
    const dots = [];
    let carry = 0;
    for (let w = 0; w <= last; w++) {
      carry += rep.weeks[w].spawned * scale;
      const count = Math.floor(carry);
      carry -= count;
      const k = kOf(w);
      const fatal = !rep.won && w === last; // 倒下的那一周：影子不消散，围上来
      for (let i = 0; i < count; i++) {
        const ang = rng.float() * Math.PI * 2;
        const dist = 46 + rng.float() * 70;
        const sx = Math.max(6, Math.min(W - 6, pos[w][0] + Math.cos(ang) * dist * 1.5));
        const sy = Math.max(GRID_Y - 8, Math.min(GRID_Y + 7 * PITCH + 4, pos[w][1] + Math.sin(ang) * dist));
        const ex = pos[w][0] + (rng.float() - 0.5) * (fatal ? 26 : 10);
        const ey = pos[w][1] + (rng.float() - 0.5) * (fatal ? 26 : 10);
        const start = k - 0.03 - rng.float() * 0.012;
        const hit = k + (rng.float() - 0.5) * 0.012;
        const r = 1.8 + rng.float() * 1.2;
        const op = fatal
          ? { attr: 'opacity', values: [0, 0, 0.9, 0.9, 0], keys: [0, start, start + 0.006, END, 1] }
          : { attr: 'opacity', values: [0, 0, 0.9, 0.9, 0, 0], keys: [0, start, start + 0.006, hit, hit + 0.006, 1] };
        dots.push(el('circle', { r: num(r), fill: th.enemy }, [
          { attr: 'translate', values: [[sx, sy], [sx, sy], [ex, ey], [ex, ey]], keys: [0, start, hit, 1] },
          op,
        ]));
      }
    }
    parts.push(dots.join(''));

    // ---- 首领：在它登场的那一周从上方压下来，跟着萤火虫飞一段 ----
    const bw = level.meta ? level.meta.bossWeek : -1;
    if (bw >= 0 && bw <= last) {
      const until = Math.min(last, bw + 7);
      const vals = [[pos[bw][0] + 10, GRID_Y - 30], [pos[bw][0] + 10, GRID_Y - 30]];
      const keys = [0, kOf(bw) - 0.02];
      for (let w = bw; w <= until; w++) {
        vals.push([pos[w][0] + 16, pos[w][1] - 11]);
        keys.push(kOf(w));
      }
      vals.push(vals[vals.length - 1]);
      keys.push(1);
      const kEnd = kOf(until);
      const stays = !rep.won && until === last; // 机器人倒下时首领还在场
      parts.push(el('g', {}, [
        { attr: 'translate', values: vals, keys },
        stays
          ? { attr: 'opacity', values: [0, 0, 1, 1, 0], keys: [0, kOf(bw) - 0.02, kOf(bw) - 0.008, END, 1] }
          : { attr: 'opacity', values: [0, 0, 1, 1, 0, 0], keys: [0, kOf(bw) - 0.02, kOf(bw) - 0.008, kEnd, kEnd + 0.012, 1] },
      ], '<circle r="7" fill="' + th.boss + '"/><circle r="10" fill="none" stroke="' + th.boss + '" stroke-opacity="0.5" stroke-width="1.5"/>'));
    }

    // ---- 萤火虫 ----
    const fvals = [pos[0]];
    const fkeys = [0];
    for (let w = 0; w <= last; w++) {
      fvals.push(pos[w]);
      fkeys.push(kOf(w));
    }
    fvals.push(pos[last]);
    fkeys.push(1);
    const flyAnims = [{ attr: 'translate', values: fvals, keys: fkeys }];
    if (!rep.won) {
      flyAnims.push({ attr: 'opacity', values: [1, 1, 0, 0, 1], keys: [0, kLast + 0.004, kLast + 0.02, END, 1] });
    }
    parts.push(el('g', {}, flyAnims,
      '<circle r="16" fill="url(#cvg)"/><circle r="4.2" fill="' + th.fly + '"/>'));
    if (!rep.won) {
      // 光熄灭的那一下
      parts.push(el('circle', { cx: num(pos[last][0]), cy: num(pos[last][1]), fill: 'none', stroke: th.glow, 'stroke-width': 1.5 }, [
        { attr: 'r', values: [0, 0, 26, 26], keys: [0, kLast + 0.004, kLast + 0.045, 1] },
        { attr: 'opacity', values: [0, 0, 0.9, 0, 0], keys: [0, kLast + 0.003, kLast + 0.004, kLast + 0.045, 1] },
      ]));
    }
    parts.push('</g>');

    // ---- 底部：战果（飞完才出现）和邀请 ----
    let result;
    if (rep.won) result = t(rep.bossKilled ? 'svg.win.boss' : 'svg.win', { kills: rep.kills });
    else result = t('svg.lose', { n: last + 1, kills: rep.kills });
    const kShow = Math.min(SWEEP, kLast + 0.03);
    parts.push(el('text', { x: GRID_X, y: 178, 'font-family': FONT, 'font-size': 13, fill: th.text },
      [{ attr: 'opacity', values: [0, 0, 1, 1, 0], keys: [0, kShow, kShow + 0.03, END, 1] }], esc(result)));
    parts.push('<text x="' + (W - GRID_X) + '" y="178" text-anchor="end" font-family="' + FONT + '" font-size="13" font-weight="700" fill="' +
      th.accent + '">' + esc(t('svg.cta')) + '</text>');

    parts.push('</svg>');
    return parts.join('');
  }

  FV.SvgCard = { render, THEMES, WIDTH: W, HEIGHT: H };
})((globalThis.FV = globalThis.FV || {}));
