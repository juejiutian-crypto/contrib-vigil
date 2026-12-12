/*
 * 一条命令跑完全部自动测试（npm test 调用的就是它）。
 * 每组测试各起一个独立进程，并显式指定工作目录，
 * 这样无论从哪个目录启动、上一组测试做过什么，下一组都能正常开始。
 *
 * 用法: node tests/all.js
 */
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const suites = ['tests/run-tests.js', 'tests/ui-smoke.js'];

let failed = 0;
for (const file of suites) {
  console.log('\n===== ' + file + ' =====');
  const res = spawnSync(process.execPath, [path.join(root, file)], {
    cwd: root,
    stdio: 'inherit',
  });
  if (res.error) {
    console.error(String(res.error.message || res.error));
    failed++;
  } else if (res.status !== 0) {
    failed++;
  }
}

console.log('\n' + (failed === 0
  ? 'ALL SUITES PASSED (' + suites.length + ')'
  : failed + ' SUITE(S) FAILED'));
process.exit(failed === 0 ? 0 : 1);
