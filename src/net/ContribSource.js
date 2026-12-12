// src/net/ContribSource.js
// 在浏览器里取某个 GitHub 用户的贡献日历。GitHub 官方接口要令牌，网页上不能放令牌，所以按顺序试两个公开来源：
//   1. own：这个用户自己用本项目的 GitHub Action 生成的 contrib-vigil.json（放在他个人主页仓库的 output 分支）。
//   2. api：一个公开的第三方贡献接口。
// 都取不到时由调用方决定怎么办（主菜单会退回按名字生成的示例日历，并明说是示例）。
// 想换来源或加自己的代理，改 SOURCES 就行；每个来源只要返回 Calendar.normalize 认识的格式。
(function (FV) {
  'use strict';

  const SOURCES = [
    {
      id: 'own',
      url: (u) => 'https://raw.githubusercontent.com/' + u + '/' + u + '/output/contrib-vigil.json',
    },
    {
      id: 'api',
      url: (u) => 'https://github-contributions-api.jogruber.de/v4/' + u + '?y=last',
    },
  ];

  function fetchJson(url, timeoutMs) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
    return fetch(url, { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .finally(() => clearTimeout(timer));
  }

  const ContribSource = {
    SOURCES,
    TIMEOUT_MS: 8000,

    /**
     * 依次尝试各个来源，返回整理好的日历（source 字段是来源 id）。全部失败则 reject。
     * @param {string} user 已经过 Calendar.isValidUser 校验的用户名
     */
    async load(user) {
      if (!FV.Calendar.isValidUser(user)) throw new Error('Invalid username');
      const errors = [];
      for (const src of ContribSource.SOURCES) {
        try {
          const raw = await fetchJson(src.url(encodeURIComponent(user)), ContribSource.TIMEOUT_MS);
          const cal = FV.Calendar.normalize(raw, user, src.id);
          return cal;
        } catch (err) {
          errors.push(src.id + ': ' + (err && err.message ? err.message : err));
        }
      }
      throw new Error(errors.join('; '));
    },
  };

  FV.ContribSource = ContribSource;
})((globalThis.FV = globalThis.FV || {}));
