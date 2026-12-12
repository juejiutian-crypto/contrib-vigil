// src/app/main.js
// 应用入口：把各层装配起来，并把界面意图（UI_*）翻译成对模拟层的调用。
// 依赖方向：app → ui / view → sim → core，反向只通过事件。
// 这里还管三件“页面级”的事：选语言、按用户名取贡献日历并生成关卡、机器人代打的开关。
(function (FV) {
  'use strict';
  const E = FV.E;

  function showFatal(message) {
    const el = document.getElementById('fatal');
    if (!el) return;
    el.hidden = false;
    el.textContent = FV.t ? FV.t('app.fatal', { msg: message }) : message;
  }

  window.addEventListener('error', (ev) => {
    showFatal((ev.message || '?') + (ev.filename ? ' @ ' + ev.filename.split('/').pop() + ':' + ev.lineno : ''));
  });

  function queryParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || '';
    } catch (err) {
      return '';
    }
  }

  /** 语言：地址栏 ?lang= 优先，其次上次选的，最后看浏览器语言。 */
  function pickLang(storage) {
    const q = queryParam('lang');
    if (q) return FV.I18n.match(q);
    if (storage.data.lang && FV.I18n.has(storage.data.lang)) return storage.data.lang;
    return FV.I18n.match((typeof navigator !== 'undefined' && navigator.language) || 'en');
  }

  function boot() {
    const storage = new FV.Storage();
    FV.I18n.setLang(pickLang(storage));

    if (typeof Phaser === 'undefined') {
      showFatal(FV.t('app.noEngine'));
      return;
    }

    const bus = new FV.EventBus();
    const world = new FV.World(bus);
    const audio = new FV.AudioSystem(bus);
    const root = document.getElementById('app');
    const input = new FV.InputController(bus, root);
    // app.level：当前选中的关卡（null = 经典固定关卡）；app.autopilot：机器人代打时是一个 FV.Bot，否则为 null
    const app = { bus, world, storage, audio, input, hud: null, menu: null, screens: null, game: null, level: null, autopilot: null };
    app.hud = new FV.Hud(bus, world);
    app.menu = new FV.Menu(bus, storage);
    app.screens = new FV.Screens(bus, world, storage, app);

    audio.setMuted(storage.data.muted);

    // ---- 机器人代打 ----
    const setAutopilot = (on) => {
      if (!!app.autopilot === on) return;
      app.autopilot = on ? new FV.Bot() : null;
      input.autopilot = on;
      bus.emit(E.AUTOPILOT_CHANGED, on);
    };

    // ---- 界面意图 → 游戏动作 ----
    let offeredAt = 0;
    const startRun = (withBot) => {
      audio.unlock();
      setAutopilot(!!withBot);
      // 有日历关卡就用它（种子也来自日历：同一张贡献图，谁玩都是同一关）；没有就是经典关卡、随机种子
      world.start(undefined, app.level || FV.World.classicLevel());
    };
    bus.on(E.UI_START, () => startRun(false));
    // “再来一局”沿用上一局是谁在打
    bus.on(E.UI_RESTART, () => startRun(!!app.autopilot));
    bus.on(E.UI_WATCH, () => startRun(true));
    bus.on(E.UI_TAKEOVER, () => setAutopilot(false));
    bus.on(E.UI_QUIT, () => {
      world.stop();
      setAutopilot(false);
    });
    bus.on(E.UI_RESUME, () => world.resume());
    bus.on(E.UI_PAUSE_TOGGLE, () => {
      if (!world.pause()) world.resume();
    });
    bus.on(E.UPGRADE_OFFERED, (choices) => {
      if (choices) offeredAt = performance.now();
    });
    bus.on(E.UI_CHOOSE, (index) => {
      // 新的一组选项刚出现的一瞬间不接受输入，防止连按把下一组也误选了
      if (performance.now() - offeredAt < 250) return;
      // 机器人代打时玩家自己点了强化：算接管
      if (app.autopilot) setAutopilot(false);
      world.chooseUpgrade(index);
    });
    bus.on(E.UI_CONFIRM, () => {
      const flow = world.flow.name;
      if (flow === 'idle') startRun(false);
      else if (flow === 'gameover' || flow === 'victory') startRun(!!app.autopilot);
      else if (flow === 'paused') world.resume();
    });
    bus.on(E.UI_MUTE_TOGGLE, () => {
      audio.unlock();
      audio.setMuted(!audio.muted);
      storage.data.muted = audio.muted;
      storage.save();
    });
    bus.on(E.UI_LANG_TOGGLE, () => {
      FV.I18n.setLang(FV.I18n.lang === 'zh' ? 'en' : 'zh');
      storage.data.lang = FV.I18n.lang;
      storage.save();
      bus.emit(E.LANG_CHANGED, FV.I18n.lang);
    });

    // ---- 用户名 → 贡献日历 → 关卡 ----
    let loadToken = 0;
    const setUrlUser = (user) => {
      // 把用户名写进地址栏，方便直接复制分享；本地双击打开（file://）时有的浏览器不让改，失败就算了
      try {
        const url = new URL(window.location.href);
        if (user) url.searchParams.set('user', user);
        else url.searchParams.delete('user');
        window.history.replaceState(null, '', url);
      } catch (err) {
        /* 不影响游戏 */
      }
    };
    const useCalendar = (cal) => {
      app.level = cal ? FV.LevelGen.fromCalendar(cal) : null;
      bus.emit(E.CAL_READY, cal, app.level);
    };
    bus.on(E.UI_LOAD_USER, (user) => {
      const token = ++loadToken;
      if (!user) {
        // 清空输入框再点读取 = 回到经典关卡
        storage.data.user = '';
        storage.save();
        setUrlUser('');
        useCalendar(null);
        return;
      }
      if (!FV.Calendar.isValidUser(user)) {
        bus.emit(E.CAL_INVALID, user);
        return;
      }
      bus.emit(E.CAL_LOADING, user);
      FV.ContribSource.load(user)
        .catch(() => FV.Calendar.demo(user, FV.Calendar.formatDate(Date.now()))) // 取不到真实数据：用按名字生成的示例日历，界面上会标明
        .then((cal) => {
          if (token !== loadToken) return; // 期间又换了别的用户名，丢弃这次结果
          storage.data.user = user;
          storage.save();
          setUrlUser(user);
          useCalendar(cal);
        });
    });

    // 切走标签页或窗口失焦时自动暂停
    const autoPause = () => world.pause();
    window.addEventListener('blur', autoPause);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) autoPause();
    });

    // ---- Phaser ----
    // 画布按设备像素比渲染（最高 2 倍，再高只是白白增加填充开销），再用 CSS 缩回视口大小
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parent = document.getElementById('game');
    const size = () => ({
      w: Math.max(320, Math.floor(root.clientWidth * dpr)),
      h: Math.max(240, Math.floor(root.clientHeight * dpr)),
    });
    const first = size();

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: first.w,
      height: first.h,
      backgroundColor: '#04060e',
      banner: false,
      disableContextMenu: true,
      scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER },
      render: { antialias: true, powerPreference: 'high-performance' },
      // 输入和声音都由自己的 DOM / WebAudio 代码处理，关掉引擎自带的
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true },
      scene: [new FV.GameScene(app)],
    });
    app.game = game;

    // 画布的 CSS 尺寸由 style.css 固定为铺满容器，这里只负责让渲染分辨率跟上
    const fit = () => {
      if (!game.canvas) return;
      const s = size();
      if (s.w !== game.scale.width || s.h !== game.scale.height) game.scale.resize(s.w, s.h);
    };
    game.events.once('ready', fit);
    window.addEventListener('resize', fit);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(root);

    FV.app = app; // 方便在浏览器控制台里调试，例如 FV.app.world.player

    // 地址栏带了 ?user= 就直接读那个人的贡献图（分享链接就是这么用的）；否则恢复上次填的
    const initialUser = queryParam('user').replace(/^@/, '') || storage.data.user || '';
    if (initialUser) bus.emit(E.UI_LOAD_USER, initialUser);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})((globalThis.FV = globalThis.FV || {}));
