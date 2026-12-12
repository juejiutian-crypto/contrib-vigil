// src/core/I18n.js
// 极简多语言：FV.t('key', params) 取当前语言的文案，{name} 占位符用 params 填。
// 纯逻辑，不碰 DOM，所以模拟层、Node 里的命令行工具都能用；DOM 的批量替换在 ui/Screens.js。
(function (FV) {
  'use strict';

  const I18n = {
    lang: 'en',
    dict: {}, // { en: { key: text }, zh: { ... } }，由 data/strings.js 填充
    fallback: 'en',

    /** 注册一种语言的文案（可多次调用，后面的覆盖前面的）。 */
    register(lang, table) {
      const cur = I18n.dict[lang] || (I18n.dict[lang] = {});
      for (const k in table) cur[k] = table[k];
    },

    has(lang) {
      return Object.prototype.hasOwnProperty.call(I18n.dict, lang);
    },

    setLang(lang) {
      I18n.lang = I18n.has(lang) ? lang : I18n.fallback;
      return I18n.lang;
    },

    /** 把浏览器语言（如 zh-CN、en-US）归到已有的语言上。 */
    match(tag) {
      const s = String(tag || '').toLowerCase();
      if (s.indexOf('zh') === 0) return 'zh';
      return 'en';
    },

    t(key, params) {
      const table = I18n.dict[I18n.lang] || {};
      let text = table[key];
      if (text === undefined) {
        const fb = I18n.dict[I18n.fallback] || {};
        text = fb[key];
      }
      if (text === undefined) return key;
      if (!params) return text;
      return text.replace(/\{(\w+)\}/g, (m, name) => (params[name] === undefined ? m : String(params[name])));
    },
  };

  FV.I18n = I18n;
  FV.t = I18n.t;
})((globalThis.FV = globalThis.FV || {}));
