// src/view/GameScene.js
// 唯一的 Phaser 场景。职责只有三件：每帧推进模拟、把模拟状态同步到精灵、管理镜头。
// 游戏规则一行都不写在这里。
(function (FV) {
  'use strict';
  const E = FV.E;
  if (typeof Phaser === 'undefined') return; // Node 测试环境或引擎没加载

  const DEPTH = { ground: 0, light: 1, decor: 2, edge: 3, tele: 4, pickup: 5, aura: 6, enemy: 7, ghost: 8, glow: 9, player: 10, orb: 11, shot: 12, aim: 12 };
  const TAU = Math.PI * 2;
  const MAX_GHOSTS = 8; // 冲刺残影
  const PLAYER_FRAMES = ['player_a', 'player_b', 'player_c', 'player_b'];

  class GameScene extends Phaser.Scene {
    constructor(app) {
      super('Game');
      this.app = app;
    }

    create() {
      const C = FV.Config;
      const world = this.app.world;
      const ADD = Phaser.BlendModes.ADD;
      FV.Textures.build(this);

      this.cam = this.cameras.main;
      this.cam.setBackgroundColor('#04060e');
      this.camX = 0;
      this.camY = 0;
      this.clock = 0;

      // 地面：一块跟着镜头走的平铺贴图，靠 tilePosition 滚动，等于无限大的地面
      this.ground = this.add.tileSprite(0, 0, 1024, 1024, 'ground').setDepth(DEPTH.ground);

      // 萤火虫照在地上的一摊暖光
      this.groundLight = this.add.image(0, 0, 'light').setDepth(DEPTH.light).setBlendMode(ADD).setTint(0xffd98a);

      this.buildDecor(C);
      this.buildEdge(C);

      // 夜色里飘着的微光（纯装饰）。贴图是两倍分辨率，所以粒子缩放都减半
      this.ambient = this.add.particles(0, 0, 'spark', {
        x: { min: -900, max: 900 },
        y: { min: -600, max: 600 },
        lifespan: 4200,
        frequency: 110,
        speedX: { min: -14, max: 14 },
        speedY: { min: -22, max: -6 },
        scale: { min: 0.16, max: 0.48 },
        alpha: { onEmit: () => 0, onUpdate: (particle, key, t) => Math.sin(t * Math.PI) * 0.55 },
        tint: [0xfff0a8, 0xbfe6ff, 0xfff0a8],
        blendMode: ADD,
      });
      this.ambient.setDepth(DEPTH.tele);

      // 预警线（疾影蓄力、孢影瞄准、首领读招）
      this.tele = this.add.graphics().setDepth(DEPTH.tele);

      this.pickups = new FV.SpriteLayer(this, C.MAX_PICKUPS, DEPTH.pickup, 'gem');
      this.enemies = new FV.SpriteLayer(this, C.MAX_ENEMIES, DEPTH.enemy, 'e_moth');
      this.shots = new FV.SpriteLayer(this, C.MAX_PROJECTILES, DEPTH.shot, 'bolt', ADD);
      this.orbs = new FV.SpriteLayer(this, C.MAX_ORBS, DEPTH.orb, 'orb', ADD);

      // 首领身后的光环（同一时间只有一个首领）
      this.bossAura = this.add.image(0, 0, 'boss_aura').setDepth(DEPTH.aura).setBlendMode(ADD).setVisible(false);
      this.bossSeen = false;

      // 冲刺残影：固定几张图轮流用
      this.ghosts = [];
      for (let i = 0; i < MAX_GHOSTS; i++) {
        const g = this.add.image(0, 0, 'player_a').setDepth(DEPTH.ghost).setBlendMode(ADD).setTint(0xffe9a0).setVisible(false);
        g.setDisplaySize(58, 58);
        g.fvLife = 0;
        this.ghosts.push(g);
      }
      this.ghostIdx = 0;
      this.ghostTimer = 0;

      this.playerGlow = this.add.image(0, 0, 'glow').setDepth(DEPTH.glow).setBlendMode(ADD).setTint(0xffe9a0);
      this.playerSprite = this.add.image(0, 0, 'player_a').setDepth(DEPTH.player);
      this.playerSprite.setDisplaySize(58, 58);
      this.playerRot = 0;
      this.playerFrame = '';
      this.flapT = 0;

      // 瞄准指示：身前一个小箭头，指着萤光弹会飞去的方向
      this.aimMark = this.add.image(0, 0, 'aim').setDepth(DEPTH.aim).setBlendMode(ADD).setTint(0xffe9a0);
      this.aimMark.setDisplaySize(22, 22);
      this.aimMark.setVisible(false);
      this.aimKick = 0; // 开火时箭头往前弹一下
      this.app.bus.on(E.WEAPON_FIRED, (id) => {
        if (id === 'bolt') this.aimKick = 1;
      });

      // 飞过时洒下的光屑
      this.trail = this.add.particles(0, 0, 'spark', {
        lifespan: { min: 380, max: 720 },
        speed: { min: 4, max: 26 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: 0xffe07a,
        blendMode: ADD,
        emitting: false,
        maxAliveParticles: 80,
      });
      this.trail.setDepth(DEPTH.ghost);
      this.trailTimer = 0;

      this.fx = new FV.FxSystem(this, this.app.bus, world);

      this.layout();
      this.scale.on('resize', this.layout, this);
      this.app.bus.on(E.RUN_STARTED, this.onRunStarted, this);
      this.app.bus.on(E.FLOW_CHANGED, this.onFlowChanged, this);
      this.events.once('shutdown', () => this.fx.destroy());
    }

    /** 在场地里撒一批花草石头。位置由固定种子决定，每局都一样；纯摆设，不挡路。 */
    buildDecor(C) {
      const rng = new FV.Rng(1207);
      const hw = C.ARENA_W / 2 - 40;
      const hh = C.ARENA_H / 2 - 40;
      const kinds = ['d_grass', 'd_grass', 'd_grass', 'd_grass', 'd_flower', 'd_flower', 'd_stone', 'd_stone', 'd_mushroom'];
      this.swaying = []; // 会随风摆的草和花
      const count = 260;
      for (let i = 0; i < count; i++) {
        const key = rng.pick(kinds);
        const x = rng.range(-hw, hw);
        const y = rng.range(-hh, hh);
        // 出生点附近留空，开局画面干净些
        if (x * x + y * y < 110 * 110) continue;
        const size = key === 'd_stone' ? rng.range(40, 78) : key === 'd_mushroom' ? rng.range(40, 58) : rng.range(44, 72);
        const img = this.add.image(x, y, key).setDepth(DEPTH.decor);
        img.setOrigin(0.5, 0.82);
        img.setDisplaySize(size, size);
        img.flipX = rng.chance(0.5);
        img.alpha = key === 'd_stone' ? 0.95 : 0.88;
        if (key === 'd_grass' || key === 'd_flower') {
          img.fvPhase = rng.range(0, TAU);
          img.fvAmp = key === 'd_grass' ? 0.09 : 0.05;
          this.swaying.push(img);
        }
      }
    }

    /** 竞技场外侧压暗 + 发光边界。 */
    buildEdge(C) {
      const hw = C.ARENA_W / 2;
      const hh = C.ARENA_H / 2;
      const far = 4000;
      const edge = this.add.graphics().setDepth(DEPTH.edge);
      edge.fillStyle(0x020308, 0.78);
      edge.fillRect(-hw - far, -hh - far, far, C.ARENA_H + far * 2);
      edge.fillRect(hw, -hh - far, far, C.ARENA_H + far * 2);
      edge.fillRect(-hw, -hh - far, C.ARENA_W, far);
      edge.fillRect(-hw, hh, C.ARENA_W, far);
      // 由宽到窄叠几层，做出向内晕开的光
      const layers = [[46, 0.035], [26, 0.06], [12, 0.11]];
      for (let i = 0; i < layers.length; i++) {
        edge.lineStyle(layers[i][0], 0x5a7cff, layers[i][1]);
        edge.strokeRect(-hw, -hh, C.ARENA_W, C.ARENA_H);
      }
      edge.lineStyle(3, 0xb4c6ff, 0.7);
      edge.strokeRect(-hw, -hh, C.ARENA_W, C.ARENA_H);
      // 边界上每隔一段一个光点
      edge.fillStyle(0xdbe4ff, 0.75);
      const step = 140;
      for (let x = -hw; x <= hw; x += step) {
        edge.fillCircle(x, -hh, 3.2);
        edge.fillCircle(x, hh, 3.2);
      }
      for (let y = -hh + step; y < hh; y += step) {
        edge.fillCircle(-hw, y, 3.2);
        edge.fillCircle(hw, y, 3.2);
      }
    }

    /** 根据画布尺寸决定镜头缩放，并告诉模拟层“视野外”有多远。 */
    layout() {
      const C = FV.Config;
      const w = this.scale.width;
      const h = this.scale.height;
      if (!w || !h) return;
      const zoom = Math.min(h / C.VIEW_H, w / C.VIEW_MIN_W);
      this.cam.setZoom(zoom);
      const viewW = w / zoom;
      const viewH = h / zoom;
      this.ground.setSize(viewW + 64, viewH + 64);
      const halfDiag = Math.sqrt(viewW * viewW + viewH * viewH) / 2;
      this.app.world.spawnRadius = Math.max(520, Math.min(1150, halfDiag + 90));
    }

    /** 玩家在页面上的位置（CSS 像素）。输入层用它把鼠标位置换算成瞄准方向。 */
    playerClient(out) {
      const rect = this.game.canvas.getBoundingClientRect();
      const p = this.app.world.player;
      // 画布像素和页面像素差一个设备像素比，这里用“页面宽 / 画布宽”统一换算
      const k = (this.cam.zoom * (rect.width || this.scale.width)) / this.scale.width;
      out.x = rect.left + rect.width / 2 + (p.x - this.camX) * k;
      out.y = rect.top + rect.height / 2 + (p.y - this.camY) * k;
      return out;
    }

    onRunStarted() {
      this.camX = 0;
      this.camY = 0;
      this.playerRot = 0;
      this.aimMark.setVisible(true);
      this.playerSprite.setVisible(true);
      this.playerGlow.setVisible(true);
      this.groundLight.setVisible(true);
      this.bossAura.setVisible(false);
      for (let i = 0; i < this.ghosts.length; i++) this.ghosts[i].setVisible(false);
    }

    onFlowChanged(next) {
      if (next === 'gameover') {
        this.playerSprite.setVisible(false);
        this.aimMark.setVisible(false);
      } else if (next === 'idle') {
        this.aimMark.setVisible(false);
        this.playerSprite.setVisible(true);
        this.playerGlow.setVisible(true);
        this.groundLight.setVisible(true);
      }
    }

    update(time, delta) {
      // 掉帧或切回标签页时把步长夹住，避免一步跨太远穿过敌人
      const dt = Math.min(delta, 50) / 1000;
      const world = this.app.world;
      // 暂停时模拟不走，画面上的小动画也跟着停
      const live = !world.flow.is('paused');
      if (live) this.clock += dt;

      this.app.input.apply(world, this);
      if (this.app.autopilot && live) this.app.autopilot.think(world, dt);
      world.update(dt);

      this.syncPlayer(world, live ? dt : 0);
      this.syncCamera(world, dt);
      this.syncDecor();
      this.tele.clear();
      this.bossSeen = false;
      this.enemies.sync(world.enemies.items, this.applyEnemy, this);
      if (!this.bossSeen && this.bossAura.visible) this.bossAura.setVisible(false);
      this.shots.sync(world.projectiles.items, this.applyShot, this);
      this.pickups.sync(world.pickups.items, this.applyPickup, this);
      this.orbs.sync(world.orbs, this.applyOrb, this);
      this.fx.update(live ? dt : 0);

      this.app.bus.emit(E.FRAME, dt);
    }

    syncPlayer(world, dt) {
      const p = world.player;
      const s = this.playerSprite;
      const g = this.playerGlow;
      const l = this.groundLight;
      s.x = g.x = l.x = p.x;
      s.y = g.y = l.y = p.y;

      // 身体朝瞄准方向平滑转过去（冲刺时朝冲刺方向）
      const dashingNow = p.sm.is('dash');
      const target = dashingNow ? Math.atan2(p.dashDirY, p.dashDirX) : Math.atan2(p.aimY, p.aimX);
      this.playerRot = Phaser.Math.Angle.RotateTo(this.playerRot, target, 18 * dt);
      s.rotation = this.playerRot;

      // 瞄准箭头：始终指着真实的瞄准方向，开火时往前弹一下
      const m = this.aimMark;
      if (this.aimKick > 0) this.aimKick = Math.max(0, this.aimKick - dt * 7);
      const reach = 40 + this.aimKick * 7;
      m.x = p.x + p.aimX * reach;
      m.y = p.y + p.aimY * reach;
      m.rotation = Math.atan2(p.aimY, p.aimX);
      m.alpha = p.dead ? 0 : world.input.fire ? 0.95 : 0.5;

      // 扇翅：三张贴图来回循环，移动时更快
      this.flapT += dt * (p.moving ? 34 : 16);
      const frame = PLAYER_FRAMES[Math.floor(this.flapT) & 3];
      if (frame !== this.playerFrame) {
        this.playerFrame = frame;
        s.setTexture(frame);
        s.setDisplaySize(58, 58);
      }

      const dashing = p.sm.is('dash');
      const pulse = 1 + Math.sin(this.clock * 3.2) * 0.06;
      const glowSize = (dashing ? 250 : 190) * pulse;
      g.setDisplaySize(glowSize, glowSize);
      g.alpha = p.dead ? 0 : 0.5;
      // 地上的光斑比光晕大得多、淡得多，轻轻呼吸
      const lightSize = (dashing ? 620 : 540) * (1 + Math.sin(this.clock * 1.7) * 0.04);
      l.setDisplaySize(lightSize, lightSize);
      l.alpha = p.dead ? 0 : 0.2;
      // 受伤无敌期间闪烁
      s.alpha = p.invuln > 0 && !dashing ? (Math.sin(this.clock * 40) > 0 ? 0.35 : 0.95) : 1;

      // 冲刺残影
      if (dashing && dt > 0) {
        this.ghostTimer -= dt;
        if (this.ghostTimer <= 0) {
          this.ghostTimer = 0.028;
          const gh = this.ghosts[this.ghostIdx];
          this.ghostIdx = (this.ghostIdx + 1) % MAX_GHOSTS;
          gh.setTexture(this.playerFrame || 'player_a');
          gh.setDisplaySize(58, 58);
          gh.setPosition(p.x, p.y);
          gh.rotation = this.playerRot;
          gh.fvLife = 0.26;
          gh.setVisible(true);
        }
      } else {
        this.ghostTimer = 0;
      }
      for (let i = 0; i < MAX_GHOSTS; i++) {
        const gh = this.ghosts[i];
        if (!gh.visible) continue;
        gh.fvLife -= dt;
        if (gh.fvLife <= 0) gh.setVisible(false);
        else gh.alpha = (gh.fvLife / 0.26) * 0.55;
      }

      // 光屑：只在移动时洒，从尾部（发光的腹部）落下
      if (p.moving && !p.dead && dt > 0) {
        this.trailTimer -= dt;
        if (this.trailTimer <= 0) {
          this.trailTimer = dashing ? 0.012 : 0.05;
          this.trail.emitParticleAt(p.x - Math.cos(this.playerRot) * 12, p.y - Math.sin(this.playerRot) * 12, 1);
        }
      }
    }

    syncCamera(world, dt) {
      const p = world.player;
      const k = 1 - Math.exp(-9 * dt);
      this.camX += (p.x - this.camX) * k;
      this.camY += (p.y - this.camY) * k;
      this.cam.centerOn(this.camX, this.camY);
      const gr = this.ground;
      gr.x = this.camX;
      gr.y = this.camY;
      gr.tilePositionX = this.camX;
      gr.tilePositionY = this.camY;
      this.ambient.setPosition(this.camX, this.camY);
    }

    /** 草和花随风轻摆。只算镜头附近的，其余不动。 */
    syncDecor() {
      const list = this.swaying;
      const t = this.clock * 1.6;
      const cx = this.camX;
      const cy = this.camY;
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        const dx = d.x - cx;
        const dy = d.y - cy;
        if (dx > 1100 || dx < -1100 || dy > 700 || dy < -700) continue;
        d.rotation = Math.sin(t + d.fvPhase + d.x * 0.004) * d.fvAmp;
      }
    }

    applyEnemy(s, e) {
      const def = e.def;
      if (s.fvKey !== e.uid) {
        // 这个精灵刚被分配给一只新敌人
        s.fvKey = e.uid;
        s.fvTex = def.tex;
        s.setTexture(def.tex);
        s.fvSize = FV.Textures.enemySize(def);
        s.setDisplaySize(s.fvSize, s.fvSize);
        s.rotation = 0;
        s.fvFlash = false;
        s.fvBorn = this.clock;
        s.fvShown = -1;
        s.clearTint();
      }
      s.x = e.x;
      s.y = e.y;

      const state = e.sm.name;
      const beh = def.behavior;
      const phase = this.clock + (e.uid % 17) * 0.37;
      let scale = 1;

      if (beh === 'dasher') {
        // 疾影是箭头形，直接转向前进/冲撞方向
        s.rotation = state === 'windup' || state === 'charge' ? Math.atan2(e.dirY, e.dirX) : Math.atan2(e.vy, e.vx);
      } else {
        s.flipX = e.faceX < 0;
        if (beh === 'boss') {
          // 首领缓慢摇晃，身后光环反向旋转
          s.rotation = Math.sin(phase * 0.9) * 0.07;
          const a = this.bossAura;
          this.bossSeen = true;
          a.setVisible(true);
          a.setPosition(e.x, e.y);
          a.rotation = -this.clock * 0.5;
          const enraged = e.hp <= e.maxHp * def.enrageAt;
          const aura = s.fvSize * (enraged ? 1.72 : 1.5) * (1 + Math.sin(this.clock * (enraged ? 7 : 3)) * 0.04);
          a.setDisplaySize(aura, aura);
          a.alpha = enraged ? 1 : 0.75;
          scale = 1 + Math.sin(phase * 2.2) * 0.02;
        } else if (def.tex === 'e_moth') {
          // 影蛾扇翅：两张贴图交替，每只相位错开
          const tex = Math.sin(phase * 17) > 0 ? 'e_moth' : 'e_moth_b';
          if (tex !== s.fvTex) {
            s.fvTex = tex;
            s.setTexture(tex);
            s.fvShown = -1;
          }
          s.rotation = Math.sin(phase * 5) * 0.08;
        } else if (def.tex === 'e_brute') {
          // 噬光者走路左右晃
          s.rotation = Math.sin(phase * 6) * 0.06;
        } else if (def.tex === 'e_spitter') {
          // 孢影一鼓一鼓
          scale = 1 + Math.sin(phase * 4) * 0.05;
          s.rotation = Math.sin(phase * 1.3) * 0.15;
        }
      }

      const flash = e.hitFlash > 0;
      if (flash !== s.fvFlash) {
        s.fvFlash = flash;
        if (flash) s.setTintFill(0xffffff);
        else s.clearTint();
      }

      // 刚出现时从暗处淡入并长大
      const born = this.clock - s.fvBorn;
      if (born < 0.3) {
        const k = born / 0.3;
        s.alpha = k;
        scale *= 0.7 + 0.3 * k;
      } else if (s.alpha !== 1) {
        s.alpha = 1;
      }

      // 读招提示
      if (state === 'windup') {
        const k = Math.min(1, e.sm.time / def.windup);
        const len = e.speed * def.chargeMul * def.chargeTime;
        const ex = e.x + e.dirX * len;
        const ey = e.y + e.dirY * len;
        this.tele.lineStyle(e.r * 1.9, 0xff4466, 0.05 + 0.12 * k);
        this.tele.lineBetween(e.x, e.y, ex, ey);
        this.tele.lineStyle(e.r * 1.9 * k, 0xff4466, 0.1 + 0.26 * k);
        this.tele.lineBetween(e.x, e.y, ex, ey);
        this.tele.lineStyle(1.5, 0xffc0cc, 0.3 + 0.5 * k);
        this.tele.lineBetween(e.x, e.y, ex, ey);
        scale *= 1 + 0.18 * Math.sin(k * Math.PI * 5);
      } else if (state === 'aim') {
        const k = Math.min(1, e.sm.time / def.aimTime);
        this.tele.lineStyle(5, 0x5fe0b0, 0.05 + 0.14 * k);
        this.tele.lineBetween(e.x, e.y, e.x + e.dirX * 170, e.y + e.dirY * 170);
        this.tele.lineStyle(1.6, 0xc8ffe8, 0.2 + 0.6 * k);
        this.tele.lineBetween(e.x, e.y, e.x + e.dirX * 170, e.y + e.dirY * 170);
        scale *= 1 + 0.14 * k;
      } else if (state === 'burst' || state === 'summon') {
        const k = Math.min(1, e.sm.time / 0.7);
        const color = state === 'burst' ? 0xff4466 : 0x9a86ff;
        this.tele.lineStyle(12, color, 0.06 + 0.12 * k);
        this.tele.strokeCircle(e.x, e.y, e.r + 14 + 26 * k);
        this.tele.lineStyle(3, color, 0.3 + 0.6 * k);
        this.tele.strokeCircle(e.x, e.y, e.r + 14 + 26 * k);
        scale *= 1 + 0.08 * Math.sin(k * Math.PI * 6);
      }

      if (scale !== s.fvShown) {
        s.fvShown = scale;
        s.setDisplaySize(s.fvSize * scale, s.fvSize * scale);
      }
    }

    applyShot(s, p) {
      if (s.fvKey !== p.kind) {
        s.fvKey = p.kind;
        s.setTexture(p.kind);
        if (p.kind === 'bolt') s.setDisplaySize(44, 22);
      }
      s.x = p.x;
      s.y = p.y;
      if (p.kind === 'bolt') {
        s.rotation = Math.atan2(p.vy, p.vx);
      } else {
        // 敌方弹丸：脉动 + 自转，一眼能和自己的子弹区分开
        const size = 30 * (1 + 0.14 * Math.sin(this.clock * 14 + p.slot));
        s.setDisplaySize(size, size);
        s.rotation = this.clock * 4 + p.slot;
      }
    }

    applyPickup(s, k) {
      const big = k.type === 'xp' && k.value >= 5;
      const key = k.type === 'xp' ? (big ? 'gem_big' : 'gem') : k.type;
      if (s.fvKey !== key) {
        s.fvKey = key;
        s.setTexture(key);
      }
      s.x = k.x;
      // 轻轻上下浮动，按 slot 错开相位
      s.y = k.y + Math.sin(this.clock * 3.2 + k.slot * 1.7) * 2.2;
      const base = k.type === 'xp' ? (big ? 30 : 20) : 34;
      const size = base * (1 + 0.1 * Math.sin(this.clock * 5 + k.slot));
      s.setDisplaySize(size, size);
      s.rotation = k.type === 'xp' ? Math.sin(this.clock * 2 + k.slot) * 0.25 : 0;
    }

    applyOrb(s, o) {
      s.x = o.x;
      s.y = o.y;
      s.rotation = this.clock * 5;
      const size = 42 * (1 + 0.08 * Math.sin(this.clock * 9));
      s.setDisplaySize(size, size);
    }
  }

  FV.GameScene = GameScene;
})((globalThis.FV = globalThis.FV || {}));
