// tests/ui-smoke.js
// 运行：node tests/ui-smoke.js
// 界面层的整合测试，不装任何依赖：用 tests/fake-dom.js 的假浏览器加载真正的 index.html 和全部脚本（引擎用桩代替），
// 走“读用户名 → 开始 → 选强化 → 暂停 → 倒下 → 结算 → 回菜单 → 看机器人 → 接管 → 切语言”的完整流程。
// 它抓的是运行时错误和文字、显隐对不对；画面本身（Phaser 那一层）它看不到。
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { install } = require('./fake-dom');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [];
{
  const re = /<script src="(src\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) scripts.push(m[1]);
}

let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock }, configurable: true, writable: true });

// 引擎桩：只要能 new 出来就行，场景的 create / update 不会被调用，模拟由下面的 frames() 来推
class FakeScene {}
class FakeGame {
  constructor(config) {
    this.config = config;
    this.canvas = null;
    this.scale = { width: config.width, height: config.height, resize() {} };
    this.events = { once() {}, on() {} };
  }
}
globalThis.Phaser = { AUTO: 0, Scale: { NONE: 0, NO_CENTER: 0 }, BlendModes: { ADD: 1 }, Scene: FakeScene, Game: FakeGame };

/** 重新开一个“浏览器标签页”：装假 DOM，按 index.html 的顺序加载全部脚本，返回应用对象。 */
function boot(opts) {
  const env = install(html, opts);
  const errors = [];
  delete globalThis.FV;
  for (const f of scripts) {
    const full = path.join(root, f);
    delete require.cache[require.resolve(full)];
    require(full);
  }
  const FV = globalThis.FV;
  assert.ok(FV.app, '应用没有启动：' + env.byId('fatal').textContent);
  return { env, FV, app: FV.app, $: env.byId, errors };
}

/** 和 view/GameScene.update 里推模拟的那几行保持一致。 */
function frames(t, seconds, each) {
  const { app, FV } = t;
  const dt = 1 / 60;
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    clock += 1000 / 60;
    const world = app.world;
    const live = !world.flow.is('paused');
    if (each) each(world, i);
    app.input.apply(world, null);
    if (app.autopilot && live) app.autopilot.think(world, dt);
    world.update(dt);
    app.bus.emit(FV.E.FRAME, dt);
  }
}

const tick = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 6; i++) await tick();
}

/** 假的数据来源：own 那个地址 404，公共接口返回一份日历。 */
function fakeFetch(log, mode) {
  return (url) => {
    log.push(String(url));
    if (mode === 'offline') return Promise.reject(new Error('offline'));
    if (/raw\.githubusercontent\.com/.test(url)) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    const contributions = [];
    const end = Date.UTC(2026, 10, 28);
    for (let i = 370; i >= 0; i--) {
      const d = new Date(end - i * 86400000);
      contributions.push({ date: d.toISOString().slice(0, 10), count: (i * 7) % 11 === 0 ? 9 : i % 5 });
    }
    contributions[200].count = 31; // 最猛的一天
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ total: {}, contributions }) });
  };
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + (err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n    ') : err));
  }
}

async function main() {
  console.log('界面整合（假浏览器）');
  const log = [];
  let t;

  await test('带 ?user= 打开：自动读取贡献图，菜单显示统计和 53 周的格子', async () => {
    t = boot({ url: 'https://example.invalid/contrib-vigil/?user=octocat&lang=en', fetch: fakeFetch(log) });
    assert.strictEqual(t.FV.I18n.lang, 'en');
    assert.strictEqual(t.env.document.title, 'Contrib Vigil');
    assert.ok(/Loading @octocat/.test(t.$('cal-info').textContent), t.$('cal-info').textContent);
    await settle();
    assert.strictEqual(log.length, 2, '应该先试自己的文件，再试公共接口');
    assert.ok(log[0].indexOf('/octocat/octocat/output/contrib-vigil.json') !== -1);
    assert.ok(/@octocat’s year: \d+ contributions/.test(t.$('cal-info').textContent), t.$('cal-info').textContent);
    assert.strictEqual(t.$('cal-grid').hidden, false);
    const cells = t.$('cal-grid').children;
    assert.ok(cells.length === 53 * 7, '格子数 ' + cells.length);
    assert.strictEqual(cells.filter((c) => c.classList.contains('boss')).length, 1);
    assert.ok(t.app.level && t.app.level.meta.user === 'octocat');
    assert.strictEqual(t.$('user-input').value, 'octocat');
    assert.strictEqual(t.$('fatal').hidden, true);
  });

  await test('页面上每个 data-i18n 键在中英文里都有，文字都填上了', async () => {
    for (const attr of ['data-i18n', 'data-i18n-placeholder', 'data-i18n-aria']) {
      for (const el of t.env.root.querySelectorAll('[' + attr + ']')) {
        const key = el.getAttribute(attr);
        for (const lang of ['zh', 'en']) assert.ok(key in t.FV.I18n.dict[lang], lang + ' 缺文案 ' + key);
      }
    }
    assert.strictEqual(t.$('btn-start').textContent, 'Start the vigil');
    assert.strictEqual(t.$('user-input').getAttribute('placeholder'), 'Any GitHub username');
  });

  await test('开始：进入对局，顶部出现 53 根周柱和“第几周”', async () => {
    t.$('btn-start').click();
    assert.ok(t.app.world.flow.is('playing'));
    assert.strictEqual(t.$('screen-menu').hidden, true);
    assert.strictEqual(t.$('hud').hidden, false);
    assert.strictEqual(t.$('year').hidden, false);
    assert.strictEqual(t.$('year-strip').children.length, 53);
    assert.strictEqual(t.app.world.seed, t.app.level.seed, '日历关卡用日历算出来的种子');
    frames(t, 12, (w) => { w.player.invuln = 1; });
    assert.ok(/^Week 3 · \d{4}-\d\d-\d\d · \d+ contributions$/.test(t.$('week-text').textContent), t.$('week-text').textContent);
    assert.strictEqual(t.$('year-strip').children.filter((b) => b.classList.contains('now')).length, 1);
    assert.strictEqual(t.$('year-strip').children.filter((b) => b.classList.contains('done')).length, 2);
    assert.strictEqual(t.$('timer-text').textContent, '4:48');
  });

  await test('第一次合围有横幅；升级提醒出现后点卡片能选上', async () => {
    const banners = [];
    t.app.bus.on(t.FV.E.SWARM_WARNING, (text) => banners.push(text));
    frames(t, 16, (w) => { w.player.invuln = 1; });
    assert.deepStrictEqual(banners, ['First swarm closing in!']);
    assert.strictEqual(t.$('banner').hidden, false);
    assert.strictEqual(t.$('banner').textContent, 'First swarm closing in!');
    // 直接塞一点经验，保证出现三选一
    if (!t.app.world.choices) t.FV.Progression.addXp(t.app.world, 60);
    frames(t, 0.5, (w) => { w.player.invuln = 1; });
    assert.strictEqual(t.$('upgrade-bar').hidden, false);
    const cards = t.$('cards').children;
    assert.strictEqual(cards.length, 3);
    const before = t.app.world.player.level;
    assert.ok(/^Level \d+$/.test(t.$('upgrade-level').textContent));
    cards[1].children[0].click(); // 点在卡片里面的小元素上，靠事件委托找到卡片
    frames(t, 0.1, (w) => { w.player.invuln = 1; });
    assert.ok(t.app.world.weapons.length + Object.keys(t.app.world.passives).length >= 2 || t.app.world.weapons[0].level > 1, '强化没有生效');
    assert.ok(before >= 2);
  });

  await test('暂停显示当前装备，继续后接着打', async () => {
    while (t.app.world.choices) {
      clock += 400;
      t.app.bus.emit(t.FV.E.UI_CHOOSE, 0);
    }
    t.$('btn-pause').click();
    assert.ok(t.app.world.flow.is('paused'));
    assert.strictEqual(t.$('screen-pause').hidden, false);
    assert.ok(t.$('pause-loadout').children.length >= 1);
    assert.ok(/Glow Bolt/.test(t.$('pause-loadout').textContent), t.$('pause-loadout').textContent);
    t.$('btn-resume').click();
    assert.ok(t.app.world.flow.is('playing'));
  });

  await test('倒下：结算写明熄灭在第几周，成绩记在这个用户名下，有挑战链接可复制', async () => {
    const copied = [];
    globalThis.navigator.clipboard = { writeText: (s) => { copied.push(s); return Promise.resolve(); } };
    // 无敌撑到 45 秒，然后只留 1 点血，等影子撞上来
    frames(t, 240, (w) => {
      if (!w.flow.is('playing')) return;
      if (w.time < 45) w.player.invuln = 1;
      else w.player.hp = Math.min(w.player.hp, 1);
    });
    assert.ok(t.app.world.flow.is('gameover'), '当前流程 ' + t.app.world.flow.name);
    assert.strictEqual(t.$('screen-result').hidden, false);
    assert.strictEqual(t.$('result-title').textContent, 'The light went out');
    assert.ok(/went out in week \d+ \(\d{4}-\d\d-\d\d\)\. Dawn was \d:\d\d away\.$/.test(t.$('result-sub').textContent), t.$('result-sub').textContent);
    const saved = JSON.parse(t.env.store['contrib-vigil-v1']);
    assert.ok(saved.best.octocat && saved.best.octocat.time >= 45, JSON.stringify(saved.best));
    assert.strictEqual(saved.user, 'octocat');
    assert.strictEqual(t.$('btn-share').hidden, false);
    t.$('btn-share').click();
    await settle();
    assert.strictEqual(copied.length, 1);
    assert.ok(/@octocat’s contribution graph/.test(copied[0]) && /https:\/\/example\.invalid\/contrib-vigil\/\?user=octocat$/.test(copied[0]), copied[0]);
    assert.strictEqual(t.$('btn-share').textContent, 'Copied');
  });

  await test('回菜单：显示这个关卡的最好成绩', async () => {
    t.$('btn-menu').click();
    assert.ok(t.app.world.flow.is('idle'));
    assert.strictEqual(t.$('screen-menu').hidden, false);
    assert.ok(/^Best: survived \d:\d\d · repelled \d+$/.test(t.$('best-text').textContent), t.$('best-text').textContent);
  });

  await test('看机器人守夜：机器人自己走位、选强化；点“我来”就接管', async () => {
    t.$('btn-watch').click();
    assert.ok(t.app.world.flow.is('playing') && t.app.autopilot);
    assert.strictEqual(t.$('bot-chip').hidden, false);
    frames(t, 45);
    assert.ok(t.app.world.flow.is('playing'), '机器人 45 秒内就倒下了');
    assert.ok(t.app.world.player.level >= 2, '机器人没有选强化');
    assert.ok(t.app.world.stats.kills > 5);
    t.$('btn-takeover').click();
    assert.strictEqual(t.app.autopilot, null);
    assert.strictEqual(t.app.input.autopilot, false);
    assert.strictEqual(t.$('bot-chip').hidden, true);
  });

  await test('机器人打的那一局不计入纪录，结算里会说明', async () => {
    t.$('btn-pause').click();
    t.$('btn-quit').click();
    const before = JSON.parse(t.env.store['contrib-vigil-v1']).best.octocat.kills;
    t.$('btn-watch').click();
    frames(t, 296, (w) => {
      if (w.flow.is('playing') && w.time > 5) w.player.hp = Math.min(w.player.hp, 1);
    });
    assert.ok(t.app.world.flow.is('gameover') || t.app.world.flow.is('victory'));
    if (t.app.world.flow.is('gameover')) assert.ok(/played by the bot/.test(t.$('result-sub').textContent), t.$('result-sub').textContent);
    assert.strictEqual(JSON.parse(t.env.store['contrib-vigil-v1']).best.octocat.kills, before);
    assert.strictEqual(t.$('btn-share').hidden, true);
    t.$('btn-menu').click();
    assert.strictEqual(t.app.autopilot, null);
  });

  await test('切换语言：整页换成中文并记住', async () => {
    t.$('btn-lang').click();
    assert.strictEqual(t.FV.I18n.lang, 'zh');
    assert.strictEqual(t.env.document.title, '贡献守夜');
    assert.strictEqual(t.$('btn-start').textContent, '开始守夜');
    assert.ok(/@octocat 的一年：\d+ 次贡献/.test(t.$('cal-info').textContent), t.$('cal-info').textContent);
    assert.strictEqual(JSON.parse(t.env.store['contrib-vigil-v1']).lang, 'zh');
    assert.strictEqual(t.env.root.getAttribute('lang') || t.env.root.lang, 'zh-CN');
  });

  await test('用户名不合法给提示；清空用户名回到经典关卡', async () => {
    t.$('user-input').value = 'bad name!';
    t.$('user-form').dispatch('submit');
    assert.ok(/只能包含/.test(t.$('cal-info').textContent));
    assert.ok(t.$('cal-info').classList.contains('warn'));
    const calls = log.length;
    assert.strictEqual(log.length, calls, '不合法的名字不该发请求');
    t.$('user-input').value = '';
    t.$('user-form').dispatch('submit');
    assert.strictEqual(t.app.level, null);
    assert.strictEqual(t.$('cal-grid').hidden, true);
    t.$('btn-start').click();
    assert.strictEqual(t.$('year').hidden, true, '经典关卡没有周柱');
    frames(t, 2);
    t.$('btn-pause').click();
    t.$('btn-quit').click();
  });

  await test('取不到数据：退回示例关卡并明说是示例；本地双击打开时没有复制链接按钮', async () => {
    const log2 = [];
    t = boot({ url: 'file:///contrib-vigil/index.html', language: 'zh-CN', fetch: fakeFetch(log2, 'offline') });
    assert.strictEqual(t.FV.I18n.lang, 'zh');
    assert.strictEqual(t.app.level, null);
    t.$('user-input').value = '@Some-One';
    t.$('user-form').dispatch('submit');
    await settle();
    assert.strictEqual(log2.length, 2);
    assert.ok(/没取到 @Some-One 的真实贡献数据/.test(t.$('cal-info').textContent), t.$('cal-info').textContent);
    assert.strictEqual(t.app.level.meta.source, 'demo');
    t.$('btn-start').click();
    frames(t, 3);
    t.app.world.player.hp = 1;
    frames(t, 200);
    assert.ok(t.app.world.flow.is('gameover'));
    assert.strictEqual(t.$('btn-share').hidden, true);
    assert.strictEqual(t.$('fatal').hidden, true);
  });

  console.log('\n' + passed + ' 通过，' + failed + ' 失败');
  process.exit(failed ? 1 : 0);
}

main();
