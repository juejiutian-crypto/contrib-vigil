// tests/soak.js
// 运行：node tests/soak.js [局数] [classic]
// 让机器人（src/bot/Bot.js，和主页动图用的是同一个）整局整局地跑，用来调平衡、测性能、抓只在后期才出现的异常。
// 默认每局用一份不同的示例日历生成关卡；加 classic 则每局都跑固定的经典关卡（换随机种子）。
'use strict';
const { loadSim } = require('./load-sim');
const FV = loadSim();

const runs = parseInt(process.argv[2] || '20', 10);
const classic = process.argv[3] === 'classic';

const results = [];
let frames = 0;
const t0 = process.hrtime.bigint();
for (let r = 0; r < runs; r++) {
  const level = classic ? FV.LevelGen.classic() : FV.LevelGen.fromCalendar(FV.Calendar.demo('soak-' + r));
  const rep = FV.BotRunner.run(level, { seed: classic ? 100 + r : undefined });
  frames += rep.frames;
  results.push(rep);
}
const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;

const wins = results.filter((x) => x.won).length;
const avg = (f) => (results.reduce((s, x) => s + f(x), 0) / results.length).toFixed(1);
const deaths = results.filter((x) => !x.won).map((x) => Math.round(x.time)).sort((a, b) => a - b);

console.log('关卡: ' + (classic ? '经典' : '示例日历') + '，局数: ' + runs);
console.log('机器人守到天亮: ' + wins + '/' + runs + '，击败首领: ' + results.filter((x) => x.bossKilled).length + ' 局');
console.log('平均存活 ' + avg((x) => x.time) + ' 秒，平均等级 ' + avg((x) => x.level) + '，平均击退 ' + avg((x) => x.kills) + '，平均承伤 ' + avg((x) => x.damageTaken));
console.log('倒下的时间（秒）: ' + (deaths.join(', ') || '无'));
console.log('模拟耗时: 平均每帧 ' + (elapsedMs / frames).toFixed(3) + ' ms（60 帧预算 16.7 ms），平均每局 ' + (elapsedMs / runs / 1000).toFixed(2) + ' 秒');
