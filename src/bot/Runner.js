// src/bot/Runner.js
// 无头跑一整局：关卡 + 机器人 → 一份按周汇总的战报。固定 1/60 秒步长，所以同样的输入永远得到同样的战报。
// 主页动图（render/SvgCard.js）就是照着这份战报画的。
(function (FV) {
  'use strict';
  const E = FV.E;
  const DT = 1 / 60;

  /**
   * @param {object} level LevelGen.fromCalendar() 或 World.classicLevel()
   * @param {object} [opts] botSeed, react, maxSeconds
   * @returns {{ won, time, kills, level, bossKilled, damageTaken, deathWeek, weeks: [{ spawned, kills, hurt, alive }] }}
   */
  function run(level, opts) {
    opts = opts || {};
    const bus = new FV.EventBus();
    const world = new FV.World(bus);
    const bot = new FV.Bot(opts.botSeed, { react: opts.react });
    const n = level.meta ? level.meta.weeks.length : FV.Calendar.WEEKS;
    const wk = FV.Config.RUN_SECONDS / n;
    const weeks = [];
    for (let i = 0; i < n; i++) weeks.push({ spawned: 0, kills: 0, hurt: 0, alive: false });
    const idx = () => Math.min(n - 1, Math.floor(world.time / wk));

    let counting = false;
    bus.on(E.ENEMY_SPAWNED, () => {
      if (counting) weeks[idx()].spawned++;
    });
    bus.on(E.PLAYER_HURT, (amount) => {
      if (counting) weeks[idx()].hurt += amount;
    });

    world.start(opts.seed, level);
    counting = true;
    let killsBefore = 0;
    let lastWeek = 0;
    const limit = Math.round(((opts.maxSeconds || FV.Config.RUN_SECONDS) + 5) * 60);
    let frame = 0;
    while (world.flow.is('playing') && frame < limit) {
      bot.think(world, DT);
      world.update(DT);
      frame++;
      // 击杀数直接读 stats（天亮时的“消散”不算击杀，和结算界面一致）
      const w = idx();
      if (w !== lastWeek) {
        weeks[lastWeek].kills = world.stats.kills - killsBefore;
        killsBefore = world.stats.kills;
        for (let j = lastWeek; j < w; j++) weeks[j].alive = true;
        lastWeek = w;
      }
    }
    counting = false;
    weeks[lastWeek].kills = world.stats.kills - killsBefore;
    const won = world.flow.is('victory');
    if (won) for (let j = lastWeek; j < n; j++) weeks[j].alive = true;

    const s = world.stats;
    return {
      won,
      time: Math.round((won ? FV.Config.RUN_SECONDS : world.time) * 10) / 10,
      kills: s.kills,
      level: world.player.level,
      bossKilled: s.bossKilled,
      damageTaken: Math.round(s.damageTaken),
      deathWeek: won ? -1 : lastWeek,
      frames: frame,
      weeks: weeks.map((x) => ({ spawned: x.spawned, kills: x.kills, hurt: Math.round(x.hurt), alive: x.alive })),
    };
  }

  FV.BotRunner = { run, DT };
})((globalThis.FV = globalThis.FV || {}));
