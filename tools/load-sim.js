// tools/load-sim.js
// 按 index.html 里 <script> 的顺序加载纯逻辑部分（core / data / sim / level / bot），顺便验证这个加载顺序本身没问题。
// 只在命令行里用的模块（bot/Runner、render/SvgCard）不在页面里，这里按 EXTRA 补上。
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const EXTRA = ['src/bot/Runner.js', 'src/render/SvgCard.js'];

function loadSim() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const files = [];
  const re = /<script src="(src\/(?:core|data|sim|level|bot)\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html))) files.push(m[1]);
  if (files.length === 0) throw new Error('index.html 里没找到模拟层脚本');
  for (const f of EXTRA) if (fs.existsSync(path.join(root, f))) files.push(f);
  delete globalThis.FV;
  for (const f of files) {
    const full = path.join(root, f);
    delete require.cache[require.resolve(full)];
    require(full);
  }
  globalThis.FV.I18n.setLang('zh');
  return globalThis.FV;
}

/** index.html 引用的全部本地脚本和样式（用来检查文件是否都存在）。 */
function listAssets() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const out = [];
  const re = /(?:src|href)="([^"]+\.(?:js|css))"/g;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

module.exports = { loadSim, listAssets, root };
