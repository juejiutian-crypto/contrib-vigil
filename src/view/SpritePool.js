// src/view/SpritePool.js
// 把模拟层对象池里的实体一一映射到精灵：slot 相同的实体永远用同一个精灵，
// 只切换显示/隐藏，不反复创建销毁。精灵按需懒创建。
(function (FV) {
  'use strict';

  class SpriteLayer {
    constructor(scene, capacity, depth, texture, blendMode) {
      this.scene = scene;
      this.depth = depth;
      this.texture = texture;
      this.blendMode = blendMode || 0;
      this.sprites = new Array(capacity).fill(null);
    }

    /** apply(sprite, item) 每帧对每个活动实体调用一次；请传入预先绑定好的函数，避免每帧分配闭包。 */
    sync(items, apply, ctx) {
      const sprites = this.sprites;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        let s = sprites[i];
        if (it.active) {
          if (!s) {
            s = sprites[i] = this.scene.add.image(0, 0, this.texture);
            s.setDepth(this.depth);
            if (this.blendMode) s.setBlendMode(this.blendMode);
            s.fvKey = -1; // 由 apply 用来判断“这个精灵现在画的还是不是同一个实体/类型”
          } else if (!s.visible) {
            s.visible = true;
          }
          apply.call(ctx, s, it);
        } else if (s && s.visible) {
          s.visible = false;
          s.fvKey = -1;
        }
      }
    }

    hideAll() {
      const sprites = this.sprites;
      for (let i = 0; i < sprites.length; i++) {
        if (sprites[i]) {
          sprites[i].visible = false;
          sprites[i].fvKey = -1;
        }
      }
    }
  }

  FV.SpriteLayer = SpriteLayer;
})((globalThis.FV = globalThis.FV || {}));
