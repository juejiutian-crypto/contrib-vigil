// tests/fake-dom.js
// 一个刚好够用的“假浏览器”：把 index.html 解析成元素树，提供界面层用到的那一小部分 DOM 接口。
// 目的：不装任何依赖，就能在 Node 里把真正的界面代码（ui/、app/main.js）从启动跑到结算，抓运行时错误。
// 它不排版、不画图，所以验证的是“代码能跑通、文字和显隐对不对”，不是“页面好不好看”。
'use strict';

const VOID = { meta: 1, link: 1, input: 1, br: 1, img: 1, hr: 1 };

class ClassList {
  constructor(el) { this.el = el; }
  _list() { return this.el.className ? this.el.className.split(/\s+/).filter(Boolean) : []; }
  contains(c) { return this._list().indexOf(c) !== -1; }
  add(c) { if (!this.contains(c)) this.el.className = this._list().concat(c).join(' '); }
  remove(c) { this.el.className = this._list().filter((x) => x !== c).join(' '); }
  toggle(c, force) {
    const on = force === undefined ? !this.contains(c) : !!force;
    if (on) this.add(c); else this.remove(c);
    return on;
  }
}

class FakeElement {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.childNodes = []; // FakeElement 或字符串
    this.parentNode = null;
    this.className = '';
    this.hidden = false;
    this.value = '';
    this.style = {};
    this.classList = new ClassList(this);
    this._listeners = {};
    this.clientWidth = 1280;
    this.clientHeight = 720;
  }

  get id() { return this.attrs.id || ''; }
  get children() { return this.childNodes.filter((n) => typeof n !== 'string'); }
  get firstChild() { return this.childNodes[0] || null; }
  get dataset() {
    const out = {};
    for (const k in this.attrs) {
      if (k.startsWith('data-')) out[k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = this.attrs[k];
    }
    return out;
  }

  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'hidden') this.hidden = true;
  }

  get textContent() {
    return this.childNodes.map((n) => (typeof n === 'string' ? n : n.textContent)).join('');
  }
  set textContent(v) { this.childNodes = v === '' || v == null ? [] : [String(v)]; }

  set innerHTML(html) {
    this.childNodes = [];
    parseInto(this, String(html));
  }
  get innerHTML() { throw new Error('fake-dom: innerHTML getter not supported'); }

  appendChild(node) {
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  matches(sel) {
    if (sel[0] === '.') return this.classList.contains(sel.slice(1));
    if (sel[0] === '#') return this.id === sel.slice(1);
    const m = /^\[([\w-]+)\]$/.exec(sel);
    if (m) return this.hasAttribute(m[1]);
    return this.tagName === sel.toUpperCase();
  }
  closest(sel) {
    for (let n = this; n; n = n.parentNode) if (n.matches && n.matches(sel)) return n;
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (c.matches(sel)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }

  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  removeEventListener() {}
  /** 派发事件，并沿父节点冒泡。 */
  dispatch(type, init) {
    const ev = Object.assign({ type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} }, init);
    for (let n = this; n; n = n.parentNode) {
      const ls = n._listeners && n._listeners[type];
      if (ls) for (const fn of ls.slice()) fn(ev);
    }
    return ev;
  }
  click() { return this.dispatch('click'); }
  focus() {}
  blur() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 1280, bottom: 720, width: 1280, height: 720 }; }
}

function decode(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

/** 极简 HTML 解析：标签、属性、文本；跳过注释、doctype 和 <script> 的内容。 */
function parseInto(root, html) {
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<script\b[^>]*>[\s\S]*?<\/script>|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>|([^<]+)/gi;
  let cur = root;
  let m;
  while ((m = re.exec(html))) {
    if (m[1]) {
      const tag = m[1].toUpperCase();
      let n = cur;
      while (n && n !== root && n.tagName !== tag) n = n.parentNode;
      if (n && n !== root) cur = n.parentNode || root;
    } else if (m[2]) {
      const el = new FakeElement(m[2]);
      const attrRe = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
      let a;
      while ((a = attrRe.exec(m[3] || ''))) {
        el.setAttribute(a[1], decode(a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : ''));
      }
      cur.appendChild(el);
      if (!VOID[m[2].toLowerCase()] && !m[4]) cur = el;
    } else if (m[5] !== undefined) {
      if (m[5].trim()) cur.childNodes.push(decode(m[5]));
    }
  }
}

/**
 * 造一个假的浏览器环境并装到 globalThis 上。
 * @param {string} html index.html 的内容
 * @param {object} opts { url, language, fetch }
 */
function install(html, opts) {
  opts = opts || {};
  const root = new FakeElement('html');
  parseInto(root, html);
  const byId = (id) => {
    let found = null;
    const walk = (n) => {
      for (const c of n.children) {
        if (found) return;
        if (c.id === id) found = c;
        else walk(c);
      }
    };
    walk(root);
    return found;
  };

  const store = Object.create(null);
  const location = new URL(opts.url || 'file:///contrib-vigil/index.html');
  const winListeners = {};
  const docListeners = {};
  const title = root.querySelector('title');

  const document = {
    documentElement: root,
    readyState: 'complete',
    hidden: false,
    getElementById: byId,
    querySelectorAll: (sel) => root.querySelectorAll(sel),
    querySelector: (sel) => root.querySelector(sel),
    createElement: (tag) => new FakeElement(tag),
    addEventListener: (type, fn) => (docListeners[type] = docListeners[type] || []).push(fn),
    get title() { return title ? title.textContent : ''; },
    set title(v) { if (title) title.textContent = v; },
  };

  const window = {
    document,
    location,
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    history: {
      replaceState(state, unused, url) {
        const next = new URL(String(url), location.href);
        location.href = next.href;
      },
    },
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
    },
    addEventListener: (type, fn) => (winListeners[type] = winListeners[type] || []).push(fn),
    removeEventListener() {},
    dispatch(type, ev) {
      for (const fn of (winListeners[type] || []).slice()) fn(Object.assign({ type, preventDefault() {} }, ev));
    },
  };

  globalThis.window = window;
  globalThis.document = document;
  // Node 自带只读的 navigator，这里整个换掉
  Object.defineProperty(globalThis, 'navigator', {
    value: { language: opts.language || 'en-US', clipboard: opts.clipboard },
    configurable: true,
    writable: true,
  });
  globalThis.fetch = opts.fetch || (() => Promise.reject(new Error('offline')));
  return { window, document, root, byId, store };
}

module.exports = { install, FakeElement };
