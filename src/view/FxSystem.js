// src/view/FxSystem.js
// 特效：粒子、伤害数字、光环、闪电、镜头震动。只监听事件，不被模拟层引用；
// 整个文件删掉游戏照样能跑，只是没有反馈。所有对象都是预分配再复用。
(function (FV) {
  'use strict';
  const E = FV.E;

  const MAX_NUMBERS = 26;
  const MAX_RINGS = 8;
  const MAX_BURSTS_PER_FRAME = 14;
  const MAX_NUMBERS_PER_FRAME = 3;
  // 叠在 GameScene 的各层之上（那边最高到 12）
  const D = { puff: 13, ring: 14, spark: 15, text: 18 };

  class FxSystem {
    constructor(scene, bus, world) {
      this.scene = scene;
      this.world = world;
      this._bursts = 0;
      this._numbersThisFrame = 0;

      const ADD = Phaser.BlendModes.ADD;
      // 贴图是两倍分辨率，所以粒子缩放都按一半写
      // 影子消散的烟团：普通混合、染成暗色，垫在火花下面
      this.puffs = scene.add.particles(0, 0, 'puff', {
        speed: { min: 12, max: 60 },
        lifespan: { min: 380, max: 720 },
        scale: { start: 0.45, end: 1.5 },
        alpha: { start: 0.55, end: 0 },
        rotate: { min: 0, max: 360 },
        emitting: false,
        maxAliveParticles: 160,
      });
      this.puffs.setDepth(D.puff);

      this.sparks = scene.add.particles(0, 0, 'spark', {
        speed: { min: 50, max: 240 },
        lifespan: { min: 180, max: 480 },
        scale: { start: 0.8, end: 0 },
        alpha: { start: 1, end: 0 },
        blendMode: ADD,
        emitting: false,
        maxAliveParticles: 500,
      });
      this.sparks.setDepth(D.spark);

      // 四角星：拾取、升级、击杀大怪时用，数量少、存在感强
      this.stars = scene.add.particles(0, 0, 'star', {
        speed: { min: 30, max: 170 },
        lifespan: { min: 420, max: 900 },
        scale: { start: 0.55, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { start: 0, end: 200 },
        gravityY: -60,
        blendMode: ADD,
        emitting: false,
        maxAliveParticles: 140,
      });
      this.stars.setDepth(D.spark);

      this.numbers = [];
      for (let i = 0; i < MAX_NUMBERS; i++) {
        const t = scene.add.text(0, 0, '', {
          fontFamily: 'Arial, "Microsoft YaHei", sans-serif',
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#0a0d1c',
          strokeThickness: 3,
        });
        t.setOrigin(0.5).setDepth(D.text).setResolution(2).setVisible(false);
        t.fvLife = 0;
        this.numbers.push(t);
      }
      this._numIdx = 0;

      this.rings = [];
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = scene.add.image(0, 0, 'ring').setDepth(D.ring).setBlendMode(ADD).setVisible(false);
        r.fvLife = 0;
        r.fvDur = 1;
        r.fvSize = 0;
        this.rings.push(r);
      }
      this._ringIdx = 0;

      this.chainGfx = scene.add.graphics().setDepth(D.spark).setBlendMode(ADD);
      this.chains = []; // { pts, ttl }
      this._chainDirty = false;

      this._offs = [
        bus.on(E.ENEMY_HIT, this.onEnemyHit, this),
        bus.on(E.ENEMY_KILLED, this.onEnemyKilled, this),
        bus.on(E.PLAYER_HURT, this.onPlayerHurt, this),
        bus.on(E.PLAYER_DASH, this.onDash, this),
        bus.on(E.NOVA, this.onNova, this),
        bus.on(E.CHAIN, this.onChain, this),
        bus.on(E.PICKUP, this.onPickup, this),
        bus.on(E.BOSS_SPAWNED, this.onBossSpawned, this),
        bus.on(E.UPGRADE_APPLIED, this.onUpgrade, this),
        bus.on(E.LEVEL_UP, this.onLevelUp, this),
        bus.on(E.ENEMY_SHOT, this.onEnemyShot, this),
        bus.on(E.RUN_STARTED, this.clear, this),
      ];
    }

    burst(x, y, count, tint) {
      if (this._bursts >= MAX_BURSTS_PER_FRAME) return;
      this._bursts++;
      this.sparks.setParticleTint(tint);
      this.sparks.emitParticleAt(x, y, count);
    }

    sparkle(x, y, count, tint) {
      this.stars.setParticleTint(tint);
      this.stars.emitParticleAt(x, y, count);
    }

    smoke(x, y, count, tint) {
      this.puffs.setParticleTint(tint);
      this.puffs.emitParticleAt(x, y, count);
    }

    ring(x, y, size, duration, tint) {
      const r = this.rings[this._ringIdx];
      this._ringIdx = (this._ringIdx + 1) % MAX_RINGS;
      r.setPosition(x, y).setTint(tint).setVisible(true);
      r.fvLife = 0;
      r.fvDur = duration;
      r.fvSize = size;
      r.setDisplaySize(1, 1);
      r.alpha = 1;
    }

    number(x, y, value, color) {
      if (this._numbersThisFrame >= MAX_NUMBERS_PER_FRAME) return;
      this._numbersThisFrame++;
      const t = this.numbers[this._numIdx];
      this._numIdx = (this._numIdx + 1) % MAX_NUMBERS;
      t.setText(String(value));
      t.setColor(color);
      t.setPosition(x + (Math.random() - 0.5) * 14, y - 14);
      t.alpha = 1;
      t.fvLife = 0.55;
      t.setVisible(true);
    }

    onEnemyHit(e, amount) {
      this.burst(e.x, e.y, 2, 0xffffff);
      this.number(e.x, e.y - e.r, Math.round(amount), '#fff3c4');
    }

    onEnemyKilled(e) {
      const color = e.def.color;
      if (e.def.boss) {
        this._bursts = 0;
        this.burst(e.x, e.y, 90, color);
        this.burst(e.x, e.y, 40, 0xffe9a0);
        this.smoke(e.x, e.y, 26, 0x2a0a14);
        this.sparkle(e.x, e.y, 30, 0xffd0d8);
        this.ring(e.x, e.y, 520, 0.7, color);
        this.ring(e.x, e.y, 860, 1.1, 0xffe9a0);
        this.scene.cameras.main.shake(450, 0.012);
        this.scene.cameras.main.flash(260, 255, 220, 200);
        return;
      }
      // 小怪：一团暗烟 + 几颗同色火花；个头大的再加一圈光环和星屑
      if (this._bursts < MAX_BURSTS_PER_FRAME) this.smoke(e.x, e.y, e.r > 24 ? 6 : 2, 0x1a1830);
      this.burst(e.x, e.y, e.r > 24 ? 18 : 7, color);
      if (e.r > 24) {
        this.ring(e.x, e.y, e.r * 4.4, 0.36, color);
        this.sparkle(e.x, e.y, 5, color);
      }
    }

    onEnemyShot(e) {
      this.burst(e.x + e.dirX * e.r, e.y + e.dirY * e.r, 4, e.def.color);
    }

    onLevelUp() {
      const p = this.world.player;
      this.ring(p.x, p.y, 300, 0.55, 0x9fe8ff);
      this.ring(p.x, p.y, 170, 0.4, 0xffffff);
      this.sparkle(p.x, p.y, 14, 0xbff2ff);
    }

    onPlayerHurt(amount) {
      const p = this.world.player;
      this.scene.cameras.main.shake(150, 0.008);
      this._bursts = 0;
      this.burst(p.x, p.y, 14, 0xff6a7a);
      this._numbersThisFrame = 0;
      this.number(p.x, p.y - 22, '-' + amount, '#ff8a96');
    }

    onDash(p) {
      this.burst(p.x, p.y, 12, 0xffe98a);
      this.ring(p.x, p.y, 90, 0.22, 0xffe98a);
    }

    onNova(x, y, radius) {
      this.ring(x, y, radius * 2.2, 0.32, 0xffc48a);
      this.ring(x, y, radius * 1.5, 0.24, 0xfff0d0);
      this.sparkle(x, y, 6, 0xffd9a0);
    }

    onChain(pts) {
      this.chains.push({ pts, ttl: 0.14 });
      for (let i = 2; i < pts.length; i += 2) this.burst(pts[i], pts[i + 1], 3, 0xc9a0ff);
    }

    onPickup(k) {
      const p = this.world.player;
      if (k.type === 'heart') {
        this.ring(p.x, p.y, 110, 0.35, 0xff7f96);
        this.burst(p.x, p.y, 10, 0xff9fb0);
        this.sparkle(p.x, p.y, 5, 0xffc0cc);
      } else if (k.type === 'magnet') {
        this.ring(p.x, p.y, 900, 0.5, 0x7fe6e0);
        this.sparkle(p.x, p.y, 8, 0xb8fff8);
      } else if (k.value >= 5) {
        this.sparkle(p.x, p.y, 3, 0xffe08a);
      } else {
        this.burst(p.x, p.y, 1, 0x9ff6ff);
      }
    }

    onBossSpawned() {
      this.scene.cameras.main.shake(600, 0.006);
    }

    onUpgrade() {
      const p = this.world.player;
      this.ring(p.x, p.y, 220, 0.45, 0xffe98a);
      this._bursts = 0;
      this.burst(p.x, p.y, 24, 0xffe98a);
      this.sparkle(p.x, p.y, 10, 0xfff3c4);
    }

    clear() {
      for (let i = 0; i < this.numbers.length; i++) this.numbers[i].setVisible(false);
      for (let i = 0; i < this.rings.length; i++) this.rings[i].setVisible(false);
      this.chains.length = 0;
      this.chainGfx.clear();
    }

    update(dt) {
      this._bursts = 0;
      this._numbersThisFrame = 0;

      const nums = this.numbers;
      for (let i = 0; i < nums.length; i++) {
        const t = nums[i];
        if (!t.visible) continue;
        t.fvLife -= dt;
        if (t.fvLife <= 0) {
          t.setVisible(false);
          continue;
        }
        t.y -= 46 * dt;
        t.alpha = Math.min(1, t.fvLife / 0.25);
      }

      const rings = this.rings;
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        if (!r.visible) continue;
        r.fvLife += dt;
        const k = r.fvLife / r.fvDur;
        if (k >= 1) {
          r.setVisible(false);
          continue;
        }
        const ease = 1 - (1 - k) * (1 - k);
        // ring 贴图 256px，圆环直径约 224px
        const s = (r.fvSize * ease * 256) / 224;
        r.setDisplaySize(s, s);
        r.alpha = 1 - k;
      }

      // 闪电：存活期间每帧重画一次，折线抖动自然就有“电”的感觉
      const g = this.chainGfx;
      if (this.chains.length > 0 || this._chainDirty) {
        g.clear();
        this._chainDirty = false;
        for (let c = this.chains.length - 1; c >= 0; c--) {
          const ch = this.chains[c];
          ch.ttl -= dt;
          if (ch.ttl <= 0) {
            this.chains.splice(c, 1);
            this._chainDirty = true;
            continue;
          }
          const a = Math.min(1, ch.ttl / 0.1);
          this._strokeChain(g, ch.pts, 7, 0x8a5cff, 0.25 * a);
          this._strokeChain(g, ch.pts, 2.5, 0xefe2ff, 0.95 * a);
        }
      }
    }

    _strokeChain(g, pts, width, color, alpha) {
      g.lineStyle(width, color, alpha);
      g.beginPath();
      g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) {
        const x0 = pts[i - 2];
        const y0 = pts[i - 1];
        const x1 = pts[i];
        const y1 = pts[i + 1];
        const mx = (x0 + x1) / 2 + (Math.random() - 0.5) * 22;
        const my = (y0 + y1) / 2 + (Math.random() - 0.5) * 22;
        g.lineTo(mx, my);
        g.lineTo(x1, y1);
      }
      g.strokePath();
    }

    destroy() {
      for (let i = 0; i < this._offs.length; i++) this._offs[i]();
    }
  }

  FV.FxSystem = FxSystem;
})((globalThis.FV = globalThis.FV || {}));
