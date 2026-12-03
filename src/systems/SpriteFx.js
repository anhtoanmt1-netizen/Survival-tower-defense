import Phaser from 'phaser';
import { SEN } from '../config/art.js';
import { perf } from './Perf.js';
// Hiệu ứng bằng khung của atlas sen_fx (va chạm gai, vầng trăng chém, lá bung, lấp lánh…). Object Pooling; số lượng đồng thời bị chặn theo chế độ hiệu năng.
// spawn({frames, x, y, scale, s1, rot, spin, life, a0, fade, add, tint, vx, vy, g, fps, depth})
//   scale/s1  : hệ số phóng so với kích thước thế giới chuẩn của khung (1 texel = SEN.fxWpp px); s1 mặc định = scale*1,15
//   frames    : danh sách khung phát tuần tự (fps hoặc chia đều theo life)       fade: phần đầu đời giữ nguyên độ đục, sau đó mờ dần (0..1)
//   add       : trộn cộng sáng (chớp, vòng sáng)                                  g: trọng lực (px/s²) cho lá rơi
const ease = (k) => 1 - (1 - k) * (1 - k);
export class SpriteFx {
  constructor(scene) { this.scene = scene; this.free = []; this.live = []; }
  cap() { return Math.max(24, Math.floor(perf.p.fxMaxLive * 0.45)); }
  spawn(o) {
    if (this.live.length >= this.cap()) return null;
    const f0 = o.frames[0], s = this.free.pop() || this.scene.add.image(0, 0, SEN.fx, f0);
    s.setFrame(f0).setPosition(o.x, o.y).setVisible(true).setRotation(o.rot || 0).setDepth(o.depth ?? 7.9e5).setAlpha(o.a0 ?? 1).setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    if (o.tint != null) s.setTint(o.tint); else s.clearTint();
    const k0 = (o.scale ?? 1) * SEN.fxWpp; s.setScale(k0);
    this.live.push({ s, frames: o.frames, fps: o.fps || 0, t: 0, life: o.life ?? 0.4, a0: o.a0 ?? 1, k0, k1: (o.s1 ?? (o.scale ?? 1) * 1.15) * SEN.fxWpp, fade: o.fade ?? 0.5, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, spin: o.spin || 0, name: f0 });
    return s;
  }
  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i]; e.t += dt; const k = e.t / e.life;
      if (k >= 1) { e.s.setVisible(false); this.free.push(e.s); this.live.splice(i, 1); continue; }
      const n = e.frames.length; if (n > 1) { const j = Math.min(n - 1, e.fps ? Math.floor(e.t * e.fps) : Math.floor(k * n)), name = e.frames[j]; if (name !== e.name) { e.name = name; e.s.setFrame(name); } }
      e.vy += e.g * dt; e.s.x += e.vx * dt; e.s.y += e.vy * dt; if (e.spin) e.s.rotation += e.spin * dt;
      e.s.setScale(e.k0 + (e.k1 - e.k0) * ease(k)).setAlpha(e.a0 * (k < e.fade ? 1 : Math.max(0, 1 - (k - e.fade) / (1 - e.fade))));
    }
  }
  destroy() { for (const e of this.live) e.s.destroy(); for (const s of this.free) s.destroy(); this.live.length = 0; this.free.length = 0; }
}
