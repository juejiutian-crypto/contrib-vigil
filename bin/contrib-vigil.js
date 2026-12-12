#!/usr/bin/env node
// bin/contrib-vigil.js
// 命令行入口（GitHub Action 也是调它）：取某个用户的贡献日历 → 生成关卡 → 让机器人打一局 → 输出两张会动的 SVG 和一份数据。
// 没有任何 npm 依赖，Node 18 及以上直接跑。
//
//   node bin/contrib-vigil.js --user <GitHub 用户名> [--out dist] [--lang en|zh] [--site <可玩页地址>]
//                             [--calendar <日历文件.json>] [--demo] [--duration 20]
//
// 日历从哪来：
//   默认   用环境变量 GITHUB_TOKEN（或 GH_TOKEN）里的令牌调 GitHub 官方 GraphQL 接口；
//   --calendar  读本地 JSON（GraphQL 的原始返回、{ days: [{ date, count }] } 或直接一个数组都行）；
//   --demo      不联网，按用户名生成一份示例日历（卡片上会标“示例数据”）。
'use strict';
const fs = require('fs');
const path = require('path');
const { loadSim } = require('../tools/load-sim');

const QUERY =
  'query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{' +
  'totalContributions weeks{contributionDays{date contributionCount}}}}}}';

function parseArgs(argv) {
  const out = { out: 'dist', lang: 'en', site: '', duration: 20 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--demo') out.demo = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (a.startsWith('--')) {
      const key = a.slice(2);
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) throw new Error('Missing value for ' + a);
      out[key] = val;
      i++;
    } else throw new Error('Unexpected argument: ' + a);
  }
  return out;
}

function usage() {
  return [
    'Usage: node bin/contrib-vigil.js --user <github-login> [options]',
    '',
    '  --out <dir>        output folder (default: dist)',
    '  --lang <en|zh>     language of the text on the card (default: en)',
    '  --site <url>       address of the playable page, used in the printed README snippet',
    '  --calendar <file>  read the contribution calendar from a JSON file instead of the GitHub API',
    '  --demo             no network: generate a sample calendar from the name',
    '  --duration <sec>   length of one animation loop (default: 20)',
    '',
    'Without --calendar or --demo the GitHub GraphQL API is used; put a token in GITHUB_TOKEN.',
  ].join('\n');
}

async function fetchCalendar(user, token) {
  if (typeof fetch !== 'function') throw new Error('This Node has no fetch(). Use Node 18 or newer.');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: 'bearer ' + token,
      'content-type': 'application/json',
      'user-agent': 'contrib-vigil',
    },
    body: JSON.stringify({ query: QUERY, variables: { login: user } }),
  });
  if (!res.ok) throw new Error('GitHub API answered HTTP ' + res.status);
  const json = await res.json();
  if (json.errors && json.errors.length) throw new Error('GitHub API: ' + json.errors[0].message);
  if (!json.data || !json.data.user) throw new Error('GitHub user not found: ' + user);
  return json;
}

/** 日历 → 落盘的数据（可玩页会来读这份文件，所以格式要让 Calendar.normalize 认得）。 */
function toData(cal, report) {
  const FV = globalThis.FV;
  const days = [];
  for (const wk of cal.weeks) {
    const start = FV.Calendar.parseDate(wk.start);
    for (let d = 0; d < 7; d++) {
      if (wk.days[d] < 0) continue;
      days.push({ date: FV.Calendar.formatDate(start + d * 86400000), count: wk.days[d] });
    }
  }
  return {
    user: cal.user,
    end: cal.end,
    total: cal.total,
    days,
    bot: { won: report.won, time: report.time, kills: report.kills, week: report.deathWeek + 1 },
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }
  const FV = loadSim();
  const user = String(args.user || '').replace(/^@/, '');
  if (!FV.Calendar.isValidUser(user)) throw new Error('Pass a valid GitHub login with --user.\n\n' + usage());
  FV.I18n.setLang(FV.I18n.match(args.lang));

  let cal;
  if (args.calendar) {
    cal = FV.Calendar.normalize(JSON.parse(fs.readFileSync(args.calendar, 'utf8')), user, 'file');
  } else if (args.demo) {
    cal = FV.Calendar.demo(user);
  } else {
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
    if (!token) throw new Error('No token. Set GITHUB_TOKEN, or use --calendar <file> or --demo.');
    cal = FV.Calendar.normalize(await fetchCalendar(user, token), user, 'github');
  }

  const level = FV.LevelGen.fromCalendar(cal);
  const report = FV.BotRunner.run(level, {});
  const duration = Math.max(8, Math.min(60, Number(args.duration) || 20));

  fs.mkdirSync(args.out, { recursive: true });
  const files = {
    'contrib-vigil.svg': FV.SvgCard.render({ calendar: cal, level, report, theme: 'light', duration }),
    'contrib-vigil-dark.svg': FV.SvgCard.render({ calendar: cal, level, report, theme: 'dark', duration }),
    'contrib-vigil.json': JSON.stringify(toData(cal, report)) + '\n',
  };
  for (const name in files) fs.writeFileSync(path.join(args.out, name), files[name]);

  const result = report.won
    ? 'the bot reached dawn'
    : 'the bot fell in week ' + (report.deathWeek + 1) + ' of ' + cal.weeks.length;
  console.log('@' + user + ': ' + cal.total + ' contributions, longest streak ' + cal.streak + ' days, best day ' + cal.maxDay + '.');
  console.log('Level: boss at ' + level.meta.bossAt + 's, ' + level.meta.ringWeeks.length + ' swarm weeks. Result: ' + result +
    ', ' + report.kills + ' shadows repelled.');
  console.log('Wrote ' + Object.keys(files).map((f) => path.join(args.out, f)).join(', '));
  if (args.site) {
    const link = args.site.replace(/\/+$/, '') + '/?user=' + encodeURIComponent(user);
    console.log('\nPlay link: ' + link);
  }
}

main().catch((err) => {
  console.error('contrib-vigil: ' + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
