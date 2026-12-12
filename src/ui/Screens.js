// src/ui/Screens.js
// 全屏界面（DOM）：主菜单、暂停、结算，跟着流程状态切换；另外管屏幕顶部的升级提醒条（不暂停游戏）。
// 按钮只发 UI 意图事件。主菜单上和关卡来源有关的部分在 ui/Menu.js。
(function (FV) {
  'use strict';
  const E = FV.E;
  const $ = (id) => document.getElementById(id);

  /** 把页面上带 data-i18n* 属性的元素换成当前语言的文案。 */
  function applyI18n(root) {
    const t = FV.t;
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.documentElement.lang = FV.I18n.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('app.title');
  }

  class Screens {
    /**
     * @param {object} app 应用对象：这里只读 app.level（当前关卡）和 app.autopilot（是否机器人代打）
     */
    constructor(bus, world, storage, app) {
      this.bus = bus;
      this.world = world;
      this.storage = storage;
      this.app = app;
      this.menu = $('screen-menu');
      this.upgradeBar = $('upgrade-bar');
      this.pause = $('screen-pause');
      this.result = $('screen-result');
      this.cards = $('cards');
      this.shareBtn = $('btn-share');
      this.shareText = $('share-text');
      this._offer = null;
      this._botRun = false;

      $('btn-start').addEventListener('click', () => bus.emit(E.UI_START));
      $('btn-resume').addEventListener('click', () => bus.emit(E.UI_RESUME));
      $('btn-restart').addEventListener('click', () => bus.emit(E.UI_RESTART));
      $('btn-quit').addEventListener('click', () => bus.emit(E.UI_QUIT));
      $('btn-again').addEventListener('click', () => bus.emit(E.UI_RESTART));
      $('btn-menu').addEventListener('click', () => bus.emit(E.UI_QUIT));
      this.shareBtn.addEventListener('click', () => this.copyShare());

      // 卡片用事件委托，三张卡共用一个监听
      this.cards.addEventListener('click', (ev) => {
        const card = ev.target.closest('.card');
        if (!card) return;
        bus.emit(E.UI_CHOOSE, parseInt(card.dataset.index, 10));
      });

      bus.on(E.FLOW_CHANGED, this.onFlow, this);
      bus.on(E.UPGRADE_OFFERED, this.onUpgradeOffered, this);
      bus.on(E.RUN_STARTED, () => {
        this._botRun = !!this.app.autopilot;
        this.onUpgradeOffered(null);
      }, this);
      bus.on(E.LANG_CHANGED, () => applyI18n(document), this);

      applyI18n(document);
    }

    onFlow(next) {
      this.menu.hidden = next !== 'idle';
      // 提醒条只在对局里出现；暂停时留着但变暗（暂停中不能选）
      if (next !== 'playing' && next !== 'paused') this.upgradeBar.hidden = true;
      this.upgradeBar.classList.toggle('dim', next === 'paused');
      this.pause.hidden = next !== 'paused';
      this.result.hidden = !(next === 'gameover' || next === 'victory');
      if (next === 'paused') this.renderPause();
      else if (next === 'gameover' || next === 'victory') this.renderResult(next === 'victory');
    }

    /** 有新的三选一（choices 为 null 表示选完了）。游戏不停，只在顶部挂出提醒条。 */
    onUpgradeOffered(choices, level, pending) {
      if (!choices) {
        this.upgradeBar.hidden = true;
        this.cards.innerHTML = '';
        return;
      }
      $('upgrade-level').textContent = FV.t('up.level', { level });
      const more = $('upgrade-more');
      more.hidden = pending <= 1;
      more.textContent = FV.t('up.more', { n: pending - 1 });
      const html = [];
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i];
        // 名字、图标、说明都来自自家数据表和文案表，不含用户输入
        html.push(
          '<button class="card' + (c.isNew ? ' new' : '') + '" type="button" data-index="' + i + '">' +
          '<span class="card-key">' + (i + 1) + '</span>' +
          '<span class="card-icon" style="color:' + c.color + '">' + c.icon + '</span>' +
          '<span class="card-name">' + c.name + '</span>' +
          '<span class="card-tag">' + c.tag + '</span>' +
          '<span class="card-desc">' + c.desc + '</span>' +
          '</button>'
        );
      }
      this.cards.innerHTML = html.join('');
      this.upgradeBar.hidden = false;
    }

    renderPause() {
      const world = this.world;
      const rows = [];
      for (let i = 0; i < world.weapons.length; i++) {
        const w = world.weapons[i];
        const def = FV.WeaponDefs[w.id];
        rows.push(Screens.row(def, FV.t('w.' + w.id + '.name'), w.level, def.maxLevel));
      }
      for (const id in world.passives) {
        const def = FV.PassiveDefs[id];
        rows.push(Screens.row(def, FV.t('p.' + id + '.name'), world.passives[id], def.maxLevel));
      }
      $('pause-loadout').innerHTML = rows.join('');
    }

    static row(def, name, level, max) {
      return '<div class="row"><i style="color:' + def.color + '">' + def.icon + '</i><span>' + name +
        '</span><b>Lv ' + level + (level >= max ? ' ' + FV.t('tag.max') : '') + '</b></div>';
    }

    renderResult(won) {
      const t = FV.t;
      const s = this.world.stats;
      const level = this.world.level;
      const bot = this._botRun;
      // 机器人打的不计入纪录
      const better = bot ? false : this.storage.record(s, level);
      const fmt = FV.Hud.formatTime;
      const left = fmt(FV.Config.RUN_SECONDS - s.time);
      $('result-title').textContent = won ? t('result.win') : t('result.lose');
      let sub;
      if (won) sub = s.bossKilled ? t('result.win.boss') : t('result.win.sub');
      else if (level.meta) {
        const w = FV.LevelGen.weekAt(level, s.time);
        sub = t('result.lose.week', { n: w + 1, date: level.meta.weeks[w].start, left });
      } else sub = t('result.lose.sub', { time: fmt(s.time), left });
      if (bot) sub += ' ' + t('result.bot');
      $('result-sub').textContent = sub;
      $('result-stats').innerHTML =
        Screens.stat(t('result.time'), fmt(s.time)) +
        Screens.stat(t('result.kills'), s.kills) +
        Screens.stat(t('result.level'), s.level) +
        Screens.stat(t('result.damage'), Math.round(s.damageDealt)) +
        (better ? '<div class="record">' + t('result.record') + '</div>' : '');
      this.renderShare(won, s, level, bot);
    }

    /** 挑战链接：只有带用户名的关卡、并且页面是从网址打开的（不是本地双击）才有意义。 */
    renderShare(won, s, level, bot) {
      const user = level.meta && level.meta.source !== 'demo' ? level.meta.user : '';
      const online = /^https?:$/.test(window.location.protocol);
      this.shareText.hidden = true;
      this.shareText.textContent = '';
      this.shareBtn.textContent = FV.t('share.copy');
      if (!user || !online || bot) {
        this.shareBtn.hidden = true;
        this._share = '';
        return;
      }
      const url = window.location.origin + window.location.pathname + '?user=' + encodeURIComponent(user);
      const text = FV.t(won ? 'share.text.win' : 'share.text', { user, time: FV.Hud.formatTime(s.time), kills: s.kills });
      this._share = text + ' ' + url;
      this.shareBtn.hidden = false;
    }

    copyShare() {
      const text = this._share;
      if (!text) return;
      const done = () => {
        this.shareBtn.textContent = FV.t('share.copied');
      };
      const fail = () => {
        // 复制不了就把文字亮出来，让人手动选中复制
        this.shareText.hidden = false;
        this.shareText.textContent = FV.t('share.failed') + ' ' + text;
      };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail);
        else fail();
      } catch (err) {
        fail();
      }
    }

    static stat(label, value) {
      return '<div class="stat"><span>' + label + '</span><b>' + value + '</b></div>';
    }
  }

  Screens.applyI18n = applyI18n;
  FV.Screens = Screens;
})((globalThis.FV = globalThis.FV || {}));
