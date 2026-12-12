// src/ui/Menu.js
// 主菜单上和“关卡来源”有关的部分：用户名输入框、贡献图预览、语言切换、最好成绩。
// 只发意图事件（UI_LOAD_USER / UI_WATCH / UI_LANG_TOGGLE），真正去取数据、生成关卡的是 app/main.js。
(function (FV) {
  'use strict';
  const E = FV.E;
  const $ = (id) => document.getElementById(id);

  class Menu {
    constructor(bus, storage) {
      this.bus = bus;
      this.storage = storage;
      this.form = $('user-form');
      this.input = $('user-input');
      this.info = $('cal-info');
      this.grid = $('cal-grid');
      this.rule = $('cal-rule');
      this.cal = null;
      this.level = null;
      this.state = 'idle'; // idle | loading | ready | invalid
      this.pendingUser = '';

      this.form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        bus.emit(E.UI_LOAD_USER, this.input.value.trim().replace(/^@/, ''));
      });
      $('btn-watch').addEventListener('click', () => bus.emit(E.UI_WATCH));
      $('btn-lang').addEventListener('click', () => bus.emit(E.UI_LANG_TOGGLE));

      bus.on(E.CAL_LOADING, this.onLoading, this);
      bus.on(E.CAL_READY, this.onReady, this);
      bus.on(E.CAL_INVALID, this.onInvalid, this);
      bus.on(E.LANG_CHANGED, this.render, this);
      bus.on(E.FLOW_CHANGED, (next) => {
        if (next === 'idle') this.renderBest();
      });

      this.render();
    }

    onLoading(user) {
      this.state = 'loading';
      this.pendingUser = user;
      this.input.value = user;
      this.render();
    }

    onReady(cal, level) {
      this.state = cal ? 'ready' : 'idle';
      this.cal = cal;
      this.level = level;
      if (cal) this.input.value = cal.user;
      this.render();
    }

    onInvalid(user) {
      this.state = 'invalid';
      this.pendingUser = user;
      this.render();
    }

    render() {
      const t = FV.t;
      const cal = this.cal;
      let text = '';
      let cls = '';
      if (this.state === 'loading') text = t('menu.loading', { user: this.pendingUser });
      else if (this.state === 'invalid') {
        text = t('menu.invalid');
        cls = 'warn';
      } else if (this.state === 'ready' && cal) {
        text = t('menu.loaded', { user: cal.user, total: cal.total, streak: cal.streak, maxDay: cal.maxDay });
        if (cal.source === 'demo') {
          text = t('menu.demo', { user: cal.user });
          cls = 'warn';
        }
      } else text = t('menu.classicHint');
      // 用户名只含字母数字和连字符（已校验），这里仍然只用 textContent
      this.info.textContent = text;
      this.info.className = 'cal-info' + (cls ? ' ' + cls : '');

      const show = this.state === 'ready' && !!cal;
      this.grid.hidden = !show;
      this.rule.hidden = !show;
      if (show) this.renderGrid(cal, this.level);
      this.renderBest();
    }

    /** 贡献图预览：53 列 × 7 行。合围的周加描边，首领那天标红。 */
    renderGrid(cal, level) {
      const meta = level && level.meta;
      const ring = meta ? meta.ringWeeks : [];
      const html = [];
      for (let w = 0; w < cal.weeks.length; w++) {
        const wk = cal.weeks[w];
        const startMs = FV.Calendar.parseDate(wk.start);
        for (let d = 0; d < 7; d++) {
          const c = wk.days[d];
          if (c < 0) {
            html.push('<i class="x"></i>');
            continue;
          }
          const date = FV.Calendar.formatDate(startMs + d * 86400000);
          let cls = 'l' + FV.Calendar.levelOf(c, cal.maxDay);
          if (ring.indexOf(w) !== -1) cls += ' ring';
          if (date === cal.maxDayDate && c > 0) cls += ' boss';
          html.push('<i class="' + cls + '" title="' + date + ' · ' + c + '"></i>');
        }
      }
      this.grid.innerHTML = html.join('');
    }

    renderBest() {
      const b = this.storage.bestFor(this.level);
      const el = $('best-text');
      if (!b || !(b.time > 0)) {
        el.textContent = '';
        return;
      }
      el.textContent = FV.t('menu.best', { time: FV.Hud.formatTime(b.time), kills: b.kills }) +
        (b.wins > 0 ? FV.t('menu.bestWins', { wins: b.wins }) : '');
    }
  }

  FV.Menu = Menu;
})((globalThis.FV = globalThis.FV || {}));
