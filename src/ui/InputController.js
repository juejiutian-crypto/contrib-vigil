// src/ui/InputController.js
// 输入：键盘 + 鼠标 + 触屏双摇杆，统一成“移动向量 + 瞄准方向 + 是否开火 + 冲刺”写进 world.input；
// 暂停、静音、选卡这类操作只发 UI 意图事件，由应用层决定怎么处理。
// 键鼠：WASD 移动，鼠标指哪打哪，按住左键开火。
// 触屏：左半屏拖动 = 移动摇杆，右半屏拖动 = 瞄准摇杆（推出去就开火）。
(function (FV) {
  'use strict';
  const E = FV.E;

  const MOVE_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };
  const STICK_RADIUS = 56;
  const AIM_DEADZONE = 0.25; // 瞄准摇杆推过这个幅度才开火

  function makeStick(el, knob) {
    return { id: -1, ox: 0, oy: 0, x: 0, y: 0, el, knob };
  }

  class InputController {
    constructor(bus, root) {
      this.bus = bus;
      this.root = root;
      this.down = Object.create(null);
      this.dashQueued = false;
      this.stick = makeStick(document.getElementById('stick'), document.getElementById('stick-knob'));
      this.aimStick = makeStick(document.getElementById('aim-stick'), document.getElementById('aim-stick-knob'));
      this.enabled = false; // 只有对局进行中才显示摇杆、接受开火
      this.autopilot = false; // 机器人代打中（由应用层设置）

      // 瞄准：鼠标记屏幕坐标（每帧换算成相对玩家的方向），触屏记摇杆方向
      this.aimSource = 'none'; // 'mouse' | 'touch'，谁最后动过听谁的
      this.mouse = { x: 0, y: 0, down: false };
      this.aimX = 1;
      this.aimY = 0;
      this._pc = { x: 0, y: 0 };

      window.addEventListener('keydown', (ev) => this.onKeyDown(ev));
      window.addEventListener('keyup', (ev) => this.onKeyUp(ev));
      window.addEventListener('blur', () => this.releaseAll());

      root.addEventListener('pointerdown', (ev) => this.onPointerDown(ev));
      window.addEventListener('pointermove', (ev) => this.onPointerMove(ev));
      window.addEventListener('pointerup', (ev) => this.onPointerUp(ev));
      window.addEventListener('pointercancel', (ev) => this.onPointerUp(ev));
      // 长按不要弹出系统菜单
      root.addEventListener('contextmenu', (ev) => ev.preventDefault());

      const dash = document.getElementById('btn-dash');
      dash.addEventListener('pointerdown', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.dashQueued = true;
      });

      bus.on(E.FLOW_CHANGED, (next) => {
        this.enabled = next === 'playing';
        root.classList.toggle('aiming', this.enabled); // 对局中鼠标变成准星
        if (!this.enabled) {
          this.releaseStick(this.stick);
          this.releaseStick(this.aimStick);
          this.mouse.down = false;
        }
      });
    }

    onKeyDown(ev) {
      // 在输入框里打字时不触发游戏快捷键（否则 WASD、空格、M 都打不出来）
      const tag = ev.target && ev.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const code = ev.code;
      if (MOVE_KEYS[code] || code === 'Space') ev.preventDefault(); // 别让方向键/空格滚动页面
      if (ev.repeat) return;
      this.down[code] = true;
      if (code === 'Space') this.dashQueued = true;
      else if (code === 'Escape' || code === 'KeyP') this.bus.emit(E.UI_PAUSE_TOGGLE);
      else if (code === 'KeyM') this.bus.emit(E.UI_MUTE_TOGGLE);
      else if (code === 'Enter' || code === 'NumpadEnter') this.bus.emit(E.UI_CONFIRM);
      else if (code === 'Digit1' || code === 'Numpad1') this.bus.emit(E.UI_CHOOSE, 0);
      else if (code === 'Digit2' || code === 'Numpad2') this.bus.emit(E.UI_CHOOSE, 1);
      else if (code === 'Digit3' || code === 'Numpad3') this.bus.emit(E.UI_CHOOSE, 2);
    }

    onKeyUp(ev) {
      this.down[ev.code] = false;
    }

    onPointerDown(ev) {
      const onButton = ev.target && ev.target.closest && ev.target.closest('button');
      if (ev.pointerType === 'mouse') {
        this.aimSource = 'mouse';
        this.mouse.x = ev.clientX;
        this.mouse.y = ev.clientY;
        // 左键按住开火；点在按钮（强化选项、暂停等）上不算
        if (ev.button === 0 && this.enabled && !onButton) this.mouse.down = true;
        return;
      }
      if (!this.enabled || onButton) return;
      this.aimSource = 'touch';
      // 左半屏管移动，右半屏管瞄准
      const s = ev.clientX < window.innerWidth / 2 ? this.stick : this.aimStick;
      if (s.id !== -1) return;
      s.id = ev.pointerId;
      s.ox = ev.clientX;
      s.oy = ev.clientY;
      s.x = 0;
      s.y = 0;
      if (s.el) {
        s.el.hidden = false;
        s.el.style.transform = 'translate(' + (s.ox - STICK_RADIUS) + 'px,' + (s.oy - STICK_RADIUS) + 'px)';
        s.knob.style.transform = 'translate(0px,0px)';
      }
    }

    onPointerMove(ev) {
      if (ev.pointerType === 'mouse') {
        this.aimSource = 'mouse';
        this.mouse.x = ev.clientX;
        this.mouse.y = ev.clientY;
        return;
      }
      const s = ev.pointerId === this.stick.id ? this.stick : ev.pointerId === this.aimStick.id ? this.aimStick : null;
      if (!s) return;
      let dx = ev.clientX - s.ox;
      let dy = ev.clientY - s.oy;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > STICK_RADIUS) {
        dx = (dx / len) * STICK_RADIUS;
        dy = (dy / len) * STICK_RADIUS;
      }
      s.x = dx / STICK_RADIUS;
      s.y = dy / STICK_RADIUS;
      if (s.knob) s.knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    }

    onPointerUp(ev) {
      if (ev.pointerType === 'mouse') {
        if (ev.button === 0) this.mouse.down = false;
        return;
      }
      if (ev.pointerId === this.stick.id) this.releaseStick(this.stick);
      else if (ev.pointerId === this.aimStick.id) this.releaseStick(this.aimStick);
    }

    releaseStick(s) {
      s.id = -1;
      s.x = 0;
      s.y = 0;
      if (s.el) s.el.hidden = true;
    }

    releaseAll() {
      this.down = Object.create(null);
      this.dashQueued = false;
      this.mouse.down = false;
      this.releaseStick(this.stick);
      this.releaseStick(this.aimStick);
    }

    /**
     * 每帧由场景调用：把当前输入写进模拟层。
     * view.playerClient(out) 给出玩家在页面上的位置（像素），用来把鼠标位置换算成瞄准方向；
     * 不传 view（比如测试里）就当玩家在窗口正中。
     */
    apply(world, view) {
      // 机器人代打时不写输入；玩家一动手（方向键、鼠标左键、触屏摇杆）就发“接管”意图
      if (this.autopilot) {
        let touched = this.mouse.down || this.stick.id !== -1 || this.aimStick.id !== -1 || this.dashQueued;
        for (const code in MOVE_KEYS) if (this.down[code]) touched = true;
        this.dashQueued = false;
        if (touched && world.flow.is('playing')) this.bus.emit(E.UI_TAKEOVER);
        return;
      }
      let x = 0;
      let y = 0;
      for (const code in MOVE_KEYS) {
        if (this.down[code]) {
          x += MOVE_KEYS[code][0];
          y += MOVE_KEYS[code][1];
        }
      }
      if (x === 0 && y === 0 && this.stick.id !== -1) {
        // 摇杆有一点死区
        const len = Math.sqrt(this.stick.x * this.stick.x + this.stick.y * this.stick.y);
        if (len > 0.18) {
          x = this.stick.x;
          y = this.stick.y;
        }
      } else {
        x = Math.max(-1, Math.min(1, x));
        y = Math.max(-1, Math.min(1, y));
      }
      world.input.x = x;
      world.input.y = y;

      // 瞄准方向和开火
      let fire = false;
      if (this.aimSource === 'mouse') {
        const pc = this._pc;
        if (view && view.playerClient) view.playerClient(pc);
        else {
          pc.x = window.innerWidth / 2;
          pc.y = window.innerHeight / 2;
        }
        const dx = this.mouse.x - pc.x;
        const dy = this.mouse.y - pc.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 4) {
          // 鼠标几乎压在自己身上时保持原方向，免得乱转
          this.aimX = dx / d;
          this.aimY = dy / d;
        }
        fire = this.mouse.down;
      } else if (this.aimSource === 'touch' && this.aimStick.id !== -1) {
        const a = this.aimStick;
        const d = Math.sqrt(a.x * a.x + a.y * a.y);
        if (d > AIM_DEADZONE) {
          this.aimX = a.x / d;
          this.aimY = a.y / d;
          fire = true;
        }
      }
      world.input.aimX = this.aimX;
      world.input.aimY = this.aimY;
      world.input.fire = fire && this.enabled;
      if (this.dashQueued) {
        this.dashQueued = false;
        // 选卡、暂停时按下的冲刺直接丢弃，不留到恢复后才触发
        if (world.flow.is('playing')) world.input.dash = true;
      }
    }
  }

  FV.InputController = InputController;
})((globalThis.FV = globalThis.FV || {}));
