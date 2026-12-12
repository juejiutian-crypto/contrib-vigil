// src/view/Textures.js
// 所有贴图都在启动时用 Canvas 2D 现画，不需要任何图片文件。
// 贴图按 SS 倍超采样绘制（绘制代码用逻辑坐标，实际像素是 SS 倍），高分屏上放大也不糊。
// 想换成自己的美术：在这里把对应 key 改成加载图片即可，其他代码不用动。
(function (FV) {
  'use strict';
  const TAU = Math.PI * 2;
  const SS = 2; // 超采样倍数

  function make(scene, key, w, h, draw, ss) {
    if (scene.textures.exists(key)) return;
    const k = ss || SS;
    const tex = scene.textures.createCanvas(key, w * k, h * k);
    const ctx = tex.getContext();
    ctx.save();
    ctx.scale(k, k);
    draw(ctx, w, h);
    ctx.restore();
    tex.refresh();
  }

  // ---------- 基础画法 ----------
  function radial(ctx, x, y, r, stops) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  /** 偏心径向渐变：高光在 (hx,hy)，用来画有体积感的球面。 */
  function sphereFill(ctx, x, y, r, hx, hy, stops) {
    const g = ctx.createRadialGradient(hx, hy, r * 0.05, x, y, r);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function linear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function paint(ctx, fill, stroke, lw) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lw || 1.5;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    paint(ctx, fill, stroke, lw);
  }

  function ellipse(ctx, x, y, rx, ry, rot, fill, stroke, lw) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
    paint(ctx, fill, stroke, lw);
  }

  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.closePath();
    ctx.lineJoin = 'round';
    paint(ctx, fill, stroke, lw);
  }

  function line(ctx, pts, stroke, lw) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw || 1;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  /** 发光的眼睛：外圈光晕 + 亮色眼球 + 高光点。 */
  function eye(ctx, x, y, r, color) {
    radial(ctx, x, y, r * 3, [[0, color], [0.3, color], [1, 'rgba(0,0,0,0)']]);
    circle(ctx, x, y, r, color);
    circle(ctx, x, y, r * 0.55, '#ffffff');
    circle(ctx, x + r * 0.3, y - r * 0.3, r * 0.22, 'rgba(255,255,255,0.9)');
  }

  /** 身体下面的一圈暗影，把角色从地面上“托”出来。 */
  function contactShadow(ctx, x, y, r) {
    radial(ctx, x, y, r, [[0, 'rgba(2,3,8,0.55)'], [0.6, 'rgba(2,3,8,0.32)'], [1, 'rgba(2,3,8,0)']]);
  }

  /** 关于水平中线 cy 镜像地画两次（上下对称的翅膀、腿、角）。 */
  function mirrorY(ctx, cy, draw) {
    draw(ctx);
    ctx.save();
    ctx.translate(0, cy * 2);
    ctx.scale(1, -1);
    draw(ctx);
    ctx.restore();
  }

  // ---------- 萤火虫（玩家） ----------
  // 朝右；spread 控制翅膀张开程度，三帧循环就是扇翅
  function drawPlayer(spread) {
    return (ctx) => {
      const cy = 48;
      radial(ctx, 34, cy, 34, [[0, 'rgba(255,226,110,0.5)'], [0.5, 'rgba(255,200,70,0.16)'], [1, 'rgba(255,190,60,0)']]);
      contactShadow(ctx, 50, cy, 24);

      // 翅膀：后翅短、前翅长，半透明带翅脉
      mirrorY(ctx, cy, (c) => {
        c.save();
        c.translate(50, cy - 5);
        c.rotate(-0.25 - 0.75 * spread);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-4, -14, -26, -18, -30, -6);
        c.bezierCurveTo(-28, 2, -10, 4, 0, 0);
        paint(c, linear(c, 0, 0, -30, -10, [[0, 'rgba(190,225,255,0.55)'], [1, 'rgba(150,200,255,0.16)']]), 'rgba(235,246,255,0.55)', 0.8);
        c.restore();

        c.save();
        c.translate(56, cy - 5);
        c.rotate(-0.1 - 0.95 * spread);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-2, -18, -32, -24, -40, -8);
        c.bezierCurveTo(-38, 3, -12, 5, 0, 0);
        paint(c, linear(c, 0, 0, -40, -12, [[0, 'rgba(215,238,255,0.7)'], [0.6, 'rgba(180,220,255,0.34)'], [1, 'rgba(160,205,255,0.14)']]), 'rgba(255,255,255,0.8)', 0.9);
        line(c, [0, 0, -34, -9], 'rgba(255,255,255,0.4)', 0.6);
        line(c, [-8, -3, -26, -15], 'rgba(255,255,255,0.3)', 0.5);
        line(c, [-12, -1, -32, -3], 'rgba(255,255,255,0.3)', 0.5);
        c.restore();
      });

      // 发光的腹部（灯笼）：三节，越靠尾部越亮
      radial(ctx, 36, cy, 17, [[0, 'rgba(255,244,170,0.95)'], [0.5, 'rgba(255,214,80,0.5)'], [1, 'rgba(255,190,50,0)']]);
      ellipse(ctx, 37, cy, 13, 8, 0, sphereFill(ctx, 37, cy, 13, 32, cy - 3, [[0, '#fffef0'], [0.45, '#ffe46a'], [1, '#e89a1c']]), 'rgba(255,246,200,0.9)', 0.8);
      line(ctx, [33, cy - 7.4, 33, cy + 7.4], 'rgba(150,84,10,0.55)', 0.9);
      line(ctx, [39.5, cy - 7.8, 39.5, cy + 7.8], 'rgba(150,84,10,0.55)', 0.9);
      line(ctx, [45, cy - 6.6, 45, cy + 6.6], 'rgba(150,84,10,0.5)', 0.9);

      // 胸、头
      ellipse(ctx, 55, cy, 10, 7.5, 0, sphereFill(ctx, 55, cy, 10, 57, cy - 3, [[0, '#6a5a86'], [0.6, '#352c48'], [1, '#1d1729']]), '#7c6c9c', 0.9);
      line(ctx, [49, cy, 63, cy], 'rgba(160,140,200,0.5)', 0.7);
      circle(ctx, 67.5, cy, 6.2, sphereFill(ctx, 67.5, cy, 6.2, 69, cy - 2, [[0, '#7d6c9c'], [0.7, '#3a3050'], [1, '#221b30']]), '#8b7aac', 0.9);
      // 眼睛、触角
      circle(ctx, 70.6, cy - 3.2, 2, '#fff7d0');
      circle(ctx, 70.6, cy + 3.2, 2, '#fff7d0');
      circle(ctx, 71.2, cy - 3.2, 0.9, '#2a2030');
      circle(ctx, 71.2, cy + 3.2, 0.9, '#2a2030');
      mirrorY(ctx, cy, (c) => {
        c.beginPath();
        c.moveTo(72, cy - 2);
        c.quadraticCurveTo(80, cy - 5, 84, cy - 12);
        c.lineCap = 'round';
        c.lineWidth = 1;
        c.strokeStyle = '#9a8abc';
        c.stroke();
        circle(c, 84, cy - 12, 1.2, '#ffe9a0');
      });
    };
  }

  // ---------- 影蛾 ----------
  // spread = 1 翅膀全开，小于 1 收拢一些；两帧交替就是扇翅
  function drawMoth(spread) {
    return (ctx) => {
      const cy = 32;
      contactShadow(ctx, 32, cy, 26);
      radial(ctx, 32, cy, 30, [[0, 'rgba(154,134,255,0.26)'], [1, 'rgba(154,134,255,0)']]);
      mirrorY(ctx, cy, (c) => {
        c.save();
        c.translate(34, cy - 3);
        c.scale(1, spread);
        // 后翅
        c.beginPath();
        c.moveTo(-4, 0);
        c.bezierCurveTo(-12, -6, -26, -8, -27, -18);
        c.bezierCurveTo(-18, -22, -6, -14, 0, -2);
        c.closePath();
        paint(c, linear(c, 0, 0, -26, -18, [[0, '#2a2152'], [1, '#4a3a8c']]), '#8a76ee', 1);
        // 前翅
        c.beginPath();
        c.moveTo(4, 0);
        c.bezierCurveTo(2, -12, -8, -26, -22, -27);
        c.bezierCurveTo(-20, -16, -10, -6, -2, 0);
        c.closePath();
        paint(c, linear(c, 2, 0, -18, -26, [[0, '#241c46'], [0.6, '#40327c'], [1, '#6c58c8']]), '#b4a4ff', 1.1);
        // 翅斑和翅脉
        circle(c, -11, -17, 3.2, 'rgba(255,106,138,0.55)', 'rgba(255,190,205,0.7)', 0.6);
        circle(c, -11, -17, 1.1, '#fff');
        line(c, [0, -2, -18, -24], 'rgba(190,176,255,0.45)', 0.6);
        line(c, [-2, -1, -22, -15], 'rgba(190,176,255,0.3)', 0.5);
        c.restore();
      });
      // 身体：毛茸茸的三节
      ellipse(ctx, 27, cy, 8, 4.4, 0, '#191430', '#5a4aa8', 0.8);
      ellipse(ctx, 36, cy, 7.5, 6, 0, sphereFill(ctx, 36, cy, 7.5, 38, cy - 2, [[0, '#5a4a9c'], [0.7, '#261e4c'], [1, '#151028']]), '#9a86ff', 1);
      circle(ctx, 44, cy, 4.6, sphereFill(ctx, 44, cy, 4.6, 45, cy - 1.5, [[0, '#6a5ab4'], [1, '#1c1638']]), '#a898ff', 0.9);
      for (let i = 0; i < 5; i++) line(ctx, [31 + i * 2.2, cy - 5.2, 30.4 + i * 2.2, cy - 7.4], 'rgba(170,154,255,0.6)', 0.6);
      for (let i = 0; i < 5; i++) line(ctx, [31 + i * 2.2, cy + 5.2, 30.4 + i * 2.2, cy + 7.4], 'rgba(170,154,255,0.6)', 0.6);
      eye(ctx, 46, cy - 2.6, 1.5, '#ff6a8a');
      eye(ctx, 46, cy + 2.6, 1.5, '#ff6a8a');
      mirrorY(ctx, cy, (c) => {
        c.beginPath();
        c.moveTo(47, cy - 3);
        c.quadraticCurveTo(53, cy - 5, 55, cy - 11);
        c.lineCap = 'round';
        c.lineWidth = 0.9;
        c.strokeStyle = '#9a86ff';
        c.stroke();
        for (let i = 1; i <= 3; i++) line(c, [49 + i * 1.6, cy - 4 - i * 1.6, 50.6 + i * 1.6, cy - 3 - i * 1.9], 'rgba(154,134,255,0.7)', 0.5);
      });
    };
  }

  const builders = {
    glow(ctx) {
      radial(ctx, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)']]);
    },
    // 铺在地上的一摊柔光（比 glow 平、边缘更软）
    light(ctx) {
      radial(ctx, 64, 64, 64, [[0, 'rgba(255,255,255,0.55)'], [0.35, 'rgba(255,255,255,0.3)'], [0.7, 'rgba(255,255,255,0.08)'], [1, 'rgba(255,255,255,0)']]);
    },
    spark(ctx) {
      radial(ctx, 8, 8, 8, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
    },
    // 四角星闪光
    star(ctx) {
      radial(ctx, 16, 16, 9, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(16, 1);
      ctx.quadraticCurveTo(17.4, 14.6, 31, 16);
      ctx.quadraticCurveTo(17.4, 17.4, 16, 31);
      ctx.quadraticCurveTo(14.6, 17.4, 1, 16);
      ctx.quadraticCurveTo(14.6, 14.6, 16, 1);
      ctx.fill();
    },
    // 瞄准箭头（朝右）
    aim(ctx) {
      radial(ctx, 16, 16, 14, [[0, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
      poly(ctx, [10, 7, 25, 16, 10, 25, 14, 16], '#ffffff');
    },
    // 影子消散时的烟团（NORMAL 混合，染成暗色用）
    puff(ctx) {
      radial(ctx, 16, 16, 16, [[0, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]);
      radial(ctx, 11, 12, 8, [[0, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
      radial(ctx, 21, 19, 9, [[0, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    },
    ring(ctx) {
      ctx.shadowColor = 'rgba(255,255,255,0.9)';
      ctx.shadowBlur = 14 * SS;
      circle(ctx, 128, 128, 112, null, 'rgba(255,255,255,0.35)', 12);
      circle(ctx, 128, 128, 112, null, 'rgba(255,255,255,0.95)', 5);
      ctx.shadowBlur = 0;
    },
    e_moth: drawMoth(1),
    e_moth_b: drawMoth(0.55),

    // 疾影：一枚带倒钩的刃
    e_dasher(ctx) {
      const cy = 32;
      contactShadow(ctx, 30, cy, 25);
      radial(ctx, 32, cy, 30, [[0, 'rgba(255,95,162,0.28)'], [1, 'rgba(255,95,162,0)']]);
      // 尾焰
      mirrorY(ctx, cy, (c) => {
        c.beginPath();
        c.moveTo(22, cy - 3);
        c.quadraticCurveTo(10, cy - 6, 3, cy - 14);
        c.quadraticCurveTo(10, cy - 2, 20, cy);
        c.closePath();
        paint(c, linear(c, 22, cy, 3, cy - 12, [[0, 'rgba(255,95,162,0.85)'], [1, 'rgba(255,95,162,0)']]));
      });
      // 刃身
      ctx.beginPath();
      ctx.moveTo(58, cy);
      ctx.bezierCurveTo(44, cy - 5, 30, cy - 12, 12, cy - 19);
      ctx.quadraticCurveTo(20, cy - 8, 23, cy);
      ctx.quadraticCurveTo(20, cy + 8, 12, cy + 19);
      ctx.bezierCurveTo(30, cy + 12, 44, cy + 5, 58, cy);
      ctx.closePath();
      paint(ctx, linear(ctx, 12, cy, 58, cy, [[0, '#1c0a1a'], [0.55, '#4a1638'], [1, '#c23c7e']]), '#ff7ab4', 1.4);
      // 中脊和纹路
      line(ctx, [24, cy, 56, cy], 'rgba(255,190,220,0.8)', 1);
      mirrorY(ctx, cy, (c) => {
        line(c, [30, cy - 1, 20, cy - 12], 'rgba(255,120,180,0.5)', 0.7);
        line(c, [38, cy - 1, 30, cy - 9], 'rgba(255,120,180,0.4)', 0.7);
      });
      // 独眼
      ctx.save();
      ctx.translate(41, cy);
      ctx.scale(1.5, 0.8);
      radial(ctx, 0, 0, 6, [[0, '#ffffff'], [0.3, '#ffd0e4'], [1, 'rgba(255,120,180,0)']]);
      ctx.restore();
      ellipse(ctx, 41, cy, 1.1, 2.6, 0, '#3a0a22');
    },

    // 孢影：一团会喷孢子的菌囊
    e_spitter(ctx) {
      const cy = 32;
      contactShadow(ctx, 32, cy, 27);
      radial(ctx, 32, cy, 30, [[0, 'rgba(95,224,176,0.26)'], [1, 'rgba(95,224,176,0)']]);
      // 外围的小囊
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.45;
        const x = 32 + Math.cos(a) * 16.5;
        const y = cy + Math.sin(a) * 16.5;
        circle(ctx, x, y, 5.6, sphereFill(ctx, x, y, 5.6, x - 1.5, y - 2, [[0, '#7ff0c8'], [0.5, '#1f6a56'], [1, '#0c2a24']]), '#5fe0b0', 0.9);
        circle(ctx, x - 1.6, y - 1.8, 1.1, 'rgba(255,255,255,0.7)');
      }
      // 主体
      circle(ctx, 32, cy, 15, sphereFill(ctx, 32, cy, 15, 27, cy - 6, [[0, '#2f8a70'], [0.55, '#14463a'], [1, '#081e1a']]), '#5fe0b0', 1.3);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = 6 + (i % 3) * 3;
        circle(ctx, 30 + Math.cos(a) * r, cy + Math.sin(a) * r, 0.9 + (i % 2) * 0.5, 'rgba(150,255,214,0.45)');
      }
      // 喷口（朝右）
      radial(ctx, 39, cy, 9, [[0, '#ffffff'], [0.25, '#b8ffe2'], [0.6, 'rgba(95,224,176,0.55)'], [1, 'rgba(95,224,176,0)']]);
      circle(ctx, 39, cy, 4.2, '#0a2a22', '#b8ffe2', 1);
      circle(ctx, 39.6, cy, 1.8, '#d8fff0');
    },

    // 噬光者：披甲的大甲虫
    e_brute(ctx) {
      const cy = 48;
      contactShadow(ctx, 46, cy, 44);
      radial(ctx, 48, cy, 46, [[0, 'rgba(255,122,74,0.26)'], [1, 'rgba(255,122,74,0)']]);
      // 六条腿
      mirrorY(ctx, cy, (c) => {
        line(c, [34, cy - 22, 24, cy - 36, 16, cy - 38], '#8a4326', 3);
        line(c, [48, cy - 28, 46, cy - 42, 40, cy - 46], '#8a4326', 3);
        line(c, [62, cy - 24, 68, cy - 38, 76, cy - 40], '#8a4326', 3);
      });
      // 大颚
      mirrorY(ctx, cy, (c) => {
        c.beginPath();
        c.moveTo(72, cy - 8);
        c.quadraticCurveTo(88, cy - 16, 92, cy - 4);
        c.quadraticCurveTo(84, cy - 8, 76, cy - 2);
        c.closePath();
        paint(c, '#3a1c10', '#ff9a6a', 1.3);
      });
      // 鞘翅（身体）
      ellipse(ctx, 44, cy, 32, 29, 0, sphereFill(ctx, 44, cy, 32, 34, cy - 12, [[0, '#8a4a2c'], [0.5, '#3c1e12'], [1, '#170b06']]), '#ff7a4a', 2.2);
      line(ctx, [14, cy, 66, cy], 'rgba(255,150,100,0.75)', 1.4);
      mirrorY(ctx, cy, (c) => {
        c.beginPath();
        c.ellipse(44, cy, 24, 21, 0, Math.PI * 1.08, Math.PI * 1.92);
        c.lineWidth = 1;
        c.strokeStyle = 'rgba(255,150,100,0.35)';
        c.stroke();
        c.beginPath();
        c.ellipse(44, cy, 15, 13, 0, Math.PI * 1.1, Math.PI * 1.9);
        c.strokeStyle = 'rgba(255,150,100,0.25)';
        c.stroke();
        // 甲壳裂缝里透出的火光
        line(c, [30, cy - 8, 36, cy - 14, 34, cy - 20], 'rgba(255,190,90,0.8)', 1.1);
        line(c, [50, cy - 10, 55, cy - 18], 'rgba(255,190,90,0.7)', 1);
        circle(c, 24, cy - 12, 1.6, 'rgba(255,200,120,0.5)');
      });
      // 前胸和头
      ellipse(ctx, 68, cy, 13, 17, 0, sphereFill(ctx, 68, cy, 16, 66, cy - 6, [[0, '#7a3c22'], [0.6, '#32170d'], [1, '#150a05']]), '#ff8a5a', 1.8);
      eye(ctx, 75, cy - 8, 2.6, '#ffb24a');
      eye(ctx, 75, cy + 8, 2.6, '#ffb24a');
      // 独角
      poly(ctx, [78, cy - 3, 94, cy, 78, cy + 3], '#3a1c10', '#ffb48a', 1.2);
    },

    // 夜魇：带一圈尖刺的黑日，中间是一只竖瞳和四只小眼
    e_boss(ctx) {
      const c0 = 96;
      contactShadow(ctx, c0, c0, 96);
      radial(ctx, c0, c0, 94, [[0, 'rgba(255,51,85,0.42)'], [0.7, 'rgba(255,51,85,0.12)'], [1, 'rgba(255,51,85,0)']]);
      // 外圈长短交错的尖刺
      const pts = [];
      const n = 36;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const r = i % 2 === 0 ? (i % 4 === 0 ? 90 : 80) : 62;
        pts.push(c0 + Math.cos(a) * r, c0 + Math.sin(a) * r);
      }
      poly(ctx, pts, sphereFill(ctx, c0, c0, 90, c0, c0, [[0, '#3a0c1a'], [0.6, '#1c060e'], [1, '#5a1024']]), '#ff3355', 2.4);
      // 尖刺上的脊线
      for (let i = 0; i < n; i += 2) {
        const a = (i / n) * TAU;
        const r = i % 4 === 0 ? 86 : 76;
        line(ctx, [c0 + Math.cos(a) * 58, c0 + Math.sin(a) * 58, c0 + Math.cos(a) * r, c0 + Math.sin(a) * r], 'rgba(255,110,130,0.55)', 1);
      }
      // 内圈：一圈牙
      circle(ctx, c0, c0, 58, '#12040a', '#8a1c36', 2);
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU + 0.08;
        const a2 = a + TAU / 40;
        poly(ctx, [
          c0 + Math.cos(a - 0.09) * 57, c0 + Math.sin(a - 0.09) * 57,
          c0 + Math.cos(a) * 46, c0 + Math.sin(a) * 46,
          c0 + Math.cos(a + 0.09) * 57, c0 + Math.sin(a + 0.09) * 57,
        ], '#e8c8cc', '#ffffff', 0.5);
        circle(ctx, c0 + Math.cos(a2) * 54, c0 + Math.sin(a2) * 54, 1, 'rgba(255,80,110,0.6)');
      }
      // 核心
      radial(ctx, c0, c0, 46, [[0, 'rgba(255,70,100,0.75)'], [0.55, 'rgba(160,20,50,0.5)'], [1, 'rgba(40,5,15,0.9)']]);
      // 裂纹
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3;
        line(ctx, [
          c0 + Math.cos(a) * 14, c0 + Math.sin(a) * 14,
          c0 + Math.cos(a + 0.2) * 26, c0 + Math.sin(a + 0.2) * 26,
          c0 + Math.cos(a - 0.05) * 40, c0 + Math.sin(a - 0.05) * 40,
        ], 'rgba(255,170,120,0.55)', 1.1);
      }
      // 主眼（朝右）：竖瞳
      radial(ctx, 114, c0, 24, [[0, 'rgba(255,220,120,0.9)'], [0.5, 'rgba(255,170,60,0.45)'], [1, 'rgba(255,120,40,0)']]);
      ellipse(ctx, 114, c0, 13, 15, 0, sphereFill(ctx, 114, c0, 15, 110, c0 - 6, [[0, '#fff6c8'], [0.5, '#ffc83c'], [1, '#c45a10']]), '#fff0b0', 1.2);
      ellipse(ctx, 116, c0, 3.4, 12, 0, '#1a0508');
      circle(ctx, 110, c0 - 6, 2.4, 'rgba(255,255,255,0.9)');
      // 四只小眼
      eye(ctx, 98, c0 - 30, 4, '#ff4466');
      eye(ctx, 98, c0 + 30, 4, '#ff4466');
      eye(ctx, 78, c0 - 20, 3, '#ff4466');
      eye(ctx, 78, c0 + 20, 3, '#ff4466');
    },

    // 夜魇身后缓慢旋转的光环
    boss_aura(ctx) {
      const c0 = 128;
      radial(ctx, c0, c0, 128, [[0, 'rgba(255,40,80,0)'], [0.55, 'rgba(255,40,80,0.16)'], [0.8, 'rgba(255,40,80,0.07)'], [1, 'rgba(255,40,80,0)']]);
      ctx.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        ctx.beginPath();
        ctx.arc(c0, c0, 104 + (i % 3) * 7, a, a + 0.34);
        ctx.lineWidth = 3 - (i % 3) * 0.7;
        ctx.strokeStyle = 'rgba(255,90,120,' + (0.55 - (i % 3) * 0.12) + ')';
        ctx.stroke();
        const x = c0 + Math.cos(a + 0.42) * 112;
        const y = c0 + Math.sin(a + 0.42) * 112;
        radial(ctx, x, y, 5, [[0, 'rgba(255,200,210,0.9)'], [1, 'rgba(255,90,120,0)']]);
      }
    },

    // 光尘：切面水晶
    gem(ctx) {
      radial(ctx, 16, 16, 16, [[0, 'rgba(127,243,255,0.6)'], [1, 'rgba(127,243,255,0)']]);
      poly(ctx, [16, 4, 24.5, 16, 16, 28, 7.5, 16], '#3fc8e6', '#eaffff', 1);
      poly(ctx, [16, 4, 24.5, 16, 16, 16], '#9ff6ff');
      poly(ctx, [16, 4, 16, 16, 7.5, 16], '#6fe4f6');
      poly(ctx, [16, 16, 24.5, 16, 16, 28], '#2fa8cc');
      poly(ctx, [16, 6.5, 19.5, 13, 16, 13], 'rgba(255,255,255,0.85)');
      circle(ctx, 12.5, 12, 1, 'rgba(255,255,255,0.9)');
    },
    // 大光尘：金色、多一圈切面
    gem_big(ctx) {
      radial(ctx, 20, 20, 20, [[0, 'rgba(255,214,110,0.7)'], [1, 'rgba(255,200,80,0)']]);
      poly(ctx, [20, 4, 30, 12, 32, 20, 20, 36, 8, 20, 10, 12], '#e8a424', '#fff6d0', 1.1);
      poly(ctx, [20, 4, 30, 12, 20, 16, 10, 12], '#ffe890');
      poly(ctx, [10, 12, 20, 16, 20, 36, 8, 20], '#ffc84a');
      poly(ctx, [30, 12, 32, 20, 20, 36, 20, 16], '#c88414');
      line(ctx, [10, 12, 20, 16, 30, 12], 'rgba(255,255,255,0.7)', 0.8);
      line(ctx, [20, 16, 20, 36], 'rgba(255,255,255,0.45)', 0.8);
      poly(ctx, [20, 6.5, 25, 11, 20, 13], 'rgba(255,255,255,0.85)');
    },
    heart(ctx) {
      radial(ctx, 20, 20, 20, [[0, 'rgba(255,127,150,0.6)'], [1, 'rgba(255,127,150,0)']]);
      ctx.beginPath();
      ctx.moveTo(20, 32);
      ctx.bezierCurveTo(3, 20, 8, 7, 20, 14.5);
      ctx.bezierCurveTo(32, 7, 37, 20, 20, 32);
      paint(ctx, sphereFill(ctx, 20, 20, 16, 14, 13, [[0, '#ffd0d8'], [0.4, '#ff7f96'], [1, '#c8324e']]), '#ffe6ea', 1.2);
      ctx.beginPath();
      ctx.ellipse(14.5, 15, 3.4, 2.2, -0.6, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fill();
    },
    // 引光花：把全场光尘吸过来
    magnet(ctx) {
      radial(ctx, 20, 20, 20, [[0, 'rgba(127,230,224,0.6)'], [1, 'rgba(127,230,224,0)']]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        const x = 20 + Math.cos(a) * 8.5;
        const y = 20 + Math.sin(a) * 8.5;
        ellipse(ctx, x, y, 7, 4.2, a, linear(ctx, 20, 20, 20 + Math.cos(a) * 16, 20 + Math.sin(a) * 16, [[0, '#2aa8a0'], [1, '#b8fff8']]), '#eafffd', 0.8);
        line(ctx, [20 + Math.cos(a) * 4, 20 + Math.sin(a) * 4, 20 + Math.cos(a) * 13, 20 + Math.sin(a) * 13], 'rgba(255,255,255,0.5)', 0.6);
      }
      circle(ctx, 20, 20, 4, sphereFill(ctx, 20, 20, 4, 19, 19, [[0, '#ffffff'], [1, '#ffe07a']]), '#fff6c8', 0.8);
    },
    // 萤光弹：亮核 + 拖尾（朝右飞）
    bolt(ctx) {
      const g = ctx.createLinearGradient(0, 12, 40, 12);
      g.addColorStop(0, 'rgba(255,200,60,0)');
      g.addColorStop(0.7, 'rgba(255,226,120,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0.9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(2, 12);
      ctx.quadraticCurveTo(26, 5, 40, 8);
      ctx.lineTo(40, 16);
      ctx.quadraticCurveTo(26, 19, 2, 12);
      ctx.fill();
      radial(ctx, 38, 12, 10, [[0, '#ffffff'], [0.35, '#ffe98a'], [1, 'rgba(255,200,60,0)']]);
      circle(ctx, 38, 12, 3.2, '#ffffff');
    },
    ebullet(ctx) {
      radial(ctx, 16, 16, 16, [[0, '#ffffff'], [0.25, '#ff8aa0'], [0.55, 'rgba(255,50,90,0.5)'], [1, 'rgba(255,50,90,0)']]);
      circle(ctx, 16, 16, 6.5, null, 'rgba(255,220,228,0.9)', 1.2);
      circle(ctx, 16, 16, 3.4, '#ffffff');
    },
    // 环绕光羽
    orb(ctx) {
      radial(ctx, 24, 24, 24, [[0, '#ffffff'], [0.25, '#a9e2ff'], [0.6, 'rgba(110,190,255,0.35)'], [1, 'rgba(110,190,255,0)']]);
      ctx.save();
      ctx.translate(24, 24);
      for (let i = 0; i < 2; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(-17, 0);
        ctx.quadraticCurveTo(0, -5, 17, 0);
        ctx.quadraticCurveTo(0, 5, -17, 0);
        ctx.fillStyle = 'rgba(235,248,255,0.85)';
        ctx.fill();
      }
      ctx.restore();
      circle(ctx, 24, 24, 5, '#ffffff');
    },

    // ---------- 地面上的装饰（纯摆设，不参与碰撞） ----------
    d_grass(ctx) {
      const rng = new FV.Rng(21);
      ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) {
        const x = 32 + rng.range(-13, 13);
        const lean = rng.range(-12, 12);
        const h = rng.range(16, 34);
        const g = ctx.createLinearGradient(x, 52, x + lean, 52 - h);
        g.addColorStop(0, 'rgba(22,52,60,0.9)');
        g.addColorStop(1, 'rgba(86,150,140,0.85)');
        ctx.strokeStyle = g;
        ctx.lineWidth = rng.range(1.4, 2.6);
        ctx.beginPath();
        ctx.moveTo(x, 52);
        ctx.quadraticCurveTo(x + lean * 0.2, 52 - h * 0.6, x + lean, 52 - h);
        ctx.stroke();
      }
    },
    d_flower(ctx) {
      line(ctx, [32, 56, 30, 40, 32, 30], 'rgba(40,90,90,0.9)', 1.6);
      line(ctx, [31, 46, 22, 40], 'rgba(40,90,90,0.9)', 1.4);
      line(ctx, [30.5, 42, 40, 36], 'rgba(40,90,90,0.9)', 1.4);
      const heads = [[32, 26, 7], [21, 37, 5], [41, 33, 5.5]];
      for (let h = 0; h < heads.length; h++) {
        const x = heads[h][0];
        const y = heads[h][1];
        const r = heads[h][2];
        radial(ctx, x, y, r * 2.2, [[0, 'rgba(150,190,255,0.35)'], [1, 'rgba(150,190,255,0)']]);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU - Math.PI / 2;
          ellipse(ctx, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.34, a, 'rgba(176,204,255,0.92)', 'rgba(230,240,255,0.7)', 0.5);
        }
        circle(ctx, x, y, r * 0.26, '#ffe9a0');
      }
    },
    d_stone(ctx) {
      radial(ctx, 32, 40, 26, [[0, 'rgba(2,3,8,0.5)'], [1, 'rgba(2,3,8,0)']]);
      poly(ctx, [12, 40, 16, 26, 28, 19, 44, 22, 53, 34, 49, 46, 30, 50, 16, 47],
        linear(ctx, 20, 20, 46, 50, [[0, '#3c4868'], [0.5, '#232c46'], [1, '#121829']]), 'rgba(120,140,190,0.5)', 1);
      poly(ctx, [16, 26, 28, 19, 44, 22, 36, 30, 22, 31], 'rgba(120,140,196,0.3)');
      line(ctx, [36, 30, 40, 44], 'rgba(8,10,20,0.6)', 1);
      line(ctx, [22, 31, 20, 44], 'rgba(8,10,20,0.45)', 0.8);
      // 苔藓
      circle(ctx, 24, 24, 3, 'rgba(70,130,110,0.5)');
      circle(ctx, 29, 22, 2.2, 'rgba(70,130,110,0.45)');
    },
    d_mushroom(ctx) {
      const caps = [[26, 34, 11, 30], [42, 40, 7.5, 18]];
      for (let m = 0; m < caps.length; m++) {
        const x = caps[m][0];
        const y = caps[m][1];
        const r = caps[m][2];
        const stem = caps[m][3];
        radial(ctx, x, y, r * 2.4, [[0, 'rgba(110,230,220,0.3)'], [1, 'rgba(110,230,220,0)']]);
        ctx.beginPath();
        ctx.moveTo(x - r * 0.28, y);
        ctx.lineTo(x - r * 0.36, y + stem * 0.6);
        ctx.lineTo(x + r * 0.36, y + stem * 0.6);
        ctx.lineTo(x + r * 0.28, y);
        paint(ctx, linear(ctx, x - r, y, x + r, y, [[0, '#c8e8e4'], [1, '#6a9a98']]));
        ctx.beginPath();
        ctx.moveTo(x - r, y + 1);
        ctx.bezierCurveTo(x - r, y - r * 1.3, x + r, y - r * 1.3, x + r, y + 1);
        ctx.closePath();
        paint(ctx, sphereFill(ctx, x, y - r * 0.4, r * 1.2, x - r * 0.3, y - r * 0.8, [[0, '#b8fff4'], [0.5, '#3cc8be'], [1, '#14605e']]), 'rgba(214,255,250,0.8)', 0.8);
        circle(ctx, x - r * 0.4, y - r * 0.45, r * 0.16, 'rgba(255,255,255,0.85)');
        circle(ctx, x + r * 0.3, y - r * 0.6, r * 0.12, 'rgba(255,255,255,0.75)');
        circle(ctx, x + r * 0.1, y - r * 0.25, r * 0.1, 'rgba(255,255,255,0.7)');
      }
    },
  };

  // 地面：可无缝平铺。靠近边缘的图案会在对侧补画一份。
  function drawGround(ctx, w, h) {
    ctx.fillStyle = '#070b18';
    ctx.fillRect(0, 0, w, h);
    const rng = new FV.Rng(7);
    const wrap = (x, y, r, draw) => {
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const px = x + ox * w;
          const py = y + oy * h;
          if (px + r < 0 || px - r > w || py + r < 0 || py - r > h) continue;
          draw(px, py);
        }
      }
    };
    // 大块明暗：深蓝、墨绿、紫
    const tones = ['46,66,130', '30,84,96', '64,52,120', '24,40,84'];
    for (let i = 0; i < 46; i++) {
      const r = rng.range(60, 170);
      const tone = tones[i % tones.length];
      const a = rng.range(0.07, 0.17).toFixed(3);
      wrap(rng.range(0, w), rng.range(0, h), r, (x, y) => radial(ctx, x, y, r, [[0, 'rgba(' + tone + ',' + a + ')'], [1, 'rgba(' + tone + ',0)']]));
    }
    // 压暗的洼地
    for (let i = 0; i < 16; i++) {
      const r = rng.range(50, 120);
      wrap(rng.range(0, w), rng.range(0, h), r, (x, y) => radial(ctx, x, y, r, [[0, 'rgba(2,3,9,0.38)'], [1, 'rgba(2,3,9,0)']]));
    }
    // 泥土上的碎石
    for (let i = 0; i < 150; i++) {
      const r = rng.range(1.6, 5);
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      const rot = rng.range(0, Math.PI);
      const a = rng.range(0.1, 0.22);
      wrap(x, y, r + 2, (px, py) => {
        ellipse(ctx, px + 0.8, py + 1.2, r, r * 0.7, rot, 'rgba(2,3,8,' + (a * 1.6).toFixed(3) + ')');
        ellipse(ctx, px, py, r, r * 0.7, rot, 'rgba(84,100,150,' + a.toFixed(3) + ')');
        ellipse(ctx, px - r * 0.25, py - r * 0.2, r * 0.45, r * 0.3, rot, 'rgba(160,180,230,' + (a * 0.6).toFixed(3) + ')');
      });
    }
    // 细小的亮点（露水、细沙）
    for (let i = 0; i < 520; i++) {
      const r = rng.range(0.5, 1.6);
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      const a = rng.range(0.05, 0.2).toFixed(3);
      wrap(x, y, 2, (px, py) => circle(ctx, px, py, r, 'rgba(150,175,255,' + a + ')'));
    }
    // 成片的短草
    ctx.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const x = rng.range(0, w);
      const y = rng.range(0, h);
      const a = rng.range(0.14, 0.34).toFixed(3);
      const green = rng.chance(0.5) ? '70,120,120' : '56,104,130';
      const blades = [];
      const n = rng.int(3, 5);
      for (let k = 0; k < n; k++) blades.push(rng.range(-6, 6), rng.range(5, 12));
      wrap(x, y, 14, (px, py) => {
        ctx.strokeStyle = 'rgba(' + green + ',' + a + ')';
        ctx.lineWidth = 1.3;
        for (let k = 0; k < blades.length; k += 2) {
          ctx.beginPath();
          ctx.moveTo(px + blades[k] * 0.3, py);
          ctx.quadraticCurveTo(px + blades[k] * 0.4, py - blades[k + 1] * 0.6, px + blades[k], py - blades[k + 1]);
          ctx.stroke();
        }
      });
    }
    // 地面裂纹
    for (let i = 0; i < 20; i++) {
      let x = rng.range(0, w);
      let y = rng.range(0, h);
      let dir = rng.range(0, TAU);
      const pts = [x, y];
      const segs = rng.int(3, 6);
      for (let k = 0; k < segs; k++) {
        dir += rng.range(-0.7, 0.7);
        const len = rng.range(10, 26);
        x += Math.cos(dir) * len;
        y += Math.sin(dir) * len;
        pts.push(x, y);
      }
      wrap(pts[0], pts[1], 160, (px, py) => {
        const moved = [];
        for (let k = 0; k < pts.length; k += 2) moved.push(pts[k] - pts[0] + px, pts[k + 1] - pts[1] + py);
        line(ctx, moved, 'rgba(1,2,6,0.5)', 1.4);
        for (let k = 1; k < moved.length; k += 2) moved[k] -= 1;
        line(ctx, moved, 'rgba(110,130,190,0.08)', 0.8);
      });
    }
  }

  const sizes = {
    glow: [128, 128], light: [128, 128], spark: [16, 16], star: [32, 32], aim: [32, 32], puff: [32, 32], ring: [256, 256],
    e_moth: [64, 64], e_moth_b: [64, 64], e_dasher: [64, 64], e_spitter: [64, 64], e_brute: [96, 96], e_boss: [192, 192],
    boss_aura: [256, 256],
    gem: [32, 32], gem_big: [40, 40], heart: [40, 40], magnet: [40, 40],
    bolt: [48, 24], ebullet: [32, 32], orb: [48, 48],
    d_grass: [64, 64], d_flower: [64, 64], d_stone: [64, 64], d_mushroom: [64, 64],
    ground: [1024, 1024],
  };

  // 贴图里“身体”的半径（逻辑像素），用来把精灵缩放到和碰撞半径一致
  const bodyR = { e_moth: 15, e_dasher: 17, e_spitter: 18, e_brute: 32, e_boss: 80 };

  FV.Textures = {
    SS,
    sizes,
    bodyR,
    build(scene) {
      for (const key in builders) make(scene, key, sizes[key][0], sizes[key][1], builders[key]);
      // 地面按 1:1 画：它是平铺贴图，用 tilePosition 滚动，保持和世界单位一致最省事
      make(scene, 'ground', sizes.ground[0], sizes.ground[1], drawGround, 1);
      make(scene, 'player_a', 96, 96, drawPlayer(1));
      make(scene, 'player_b', 96, 96, drawPlayer(0.62));
      make(scene, 'player_c', 96, 96, drawPlayer(0.28));
    },
    /** 敌人精灵应有的显示边长。 */
    enemySize(def) {
      return (sizes[def.tex][0] * def.radius) / bodyR[def.tex];
    },
  };
})((globalThis.FV = globalThis.FV || {}));
