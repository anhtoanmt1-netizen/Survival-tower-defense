import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/gameConfig.js';
import { VISUAL } from '../config/visual.js';
import { Composer } from '../map/terrain/compose.js';
import { ASSET_MANIFEST } from '../map/terrain/registryIndex.js';
import { ComposeClient } from './composeClient.js';
// Vẽ nền MỌI bản đồ: mỗi mảng 8x8 ô được GHÉP rồi đưa vào canvas texture.
//  • Việc ghép (nặng, 100–300 ms/mảng trên điện thoại) chạy trong WEB WORKER; máy chính chỉ dán kết quả (vài ms) → không giật. Không có worker → ghép trực tiếp 1 mảng/khung như cũ.
//  • Ghép TRƯỚC các mảng quanh camera (vòng đệm 2 mảng) theo thứ tự gần → xa; mảng xa bị hủy để tiết kiệm bộ nhớ.
//  • Màn hình tải dùng prime()/loadProgress() để chờ nền quanh nhân vật xong rồi mới vào game.
// Đổi cài đặt màu: các mảng hiện có được ghép lại dần và thay nội dung tại chỗ -> không nhấp nháy.
const TS = GAME_CONFIG.tileSize, CH = 8, S = 48, RING = 2, KEEP = RING + 2, MAX_INFLIGHT = 2;
export function phaserStore(scene) { // đọc pixel của texture Phaser đã nạp (cache)
  const cache = new Map(); let cv = null;
  return { get(id) { let v = cache.get(id); if (!v) { const img = scene.textures.get(id).getSourceImage(); cv = cv || document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const c = cv.getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, img.width, img.height); c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, img.width, img.height); v = { w: img.width, h: img.height, data: d.data }; cache.set(id, v); } return v; } };
}
export class TerrainRenderer {
  constructor(scene, map, grade) {
    this.scene = scene; this.map = map; this.grade = grade; this.S = S; this.chunks = new Map(); this.dirty = new Set(); this.pending = new Set(); this.rev = 0;
    this.cw = Math.ceil(map.width / CH); this.ch = Math.ceil(map.height / CH); this.uid = Math.random().toString(36).slice(2, 7); this.store = phaserStore(scene); this.cp = null; this.warm = new Set();
    const images = {}; try { for (const [id] of ASSET_MANIFEST) if (scene.textures.exists(id)) images[id] = this.store.get(id); } catch { /* worker sẽ báo thiếu ảnh -> ghép trực tiếp */ }
    this.client = new ComposeClient(map, S, images, (k, rev, w, h, data) => this.onDone(k, rev, w, h, data)); if (this.client.onFail === undefined) this.client.onFail = () => { this.pending.clear(); };
  }
  sync() { return this.cp || (this.cp = new Composer(this.store, this.map, S)); }
  tex(cx, cy) { const size = CH * S, key = `tchunk_${this.uid}_${cx}_${cy}`, tex = this.scene.textures.createCanvas(key, size, size); tex.setFilter(Phaser.Textures.FilterMode.LINEAR); return { tex, key, img: this.scene.add.image(cx * CH * TS, cy * CH * TS, key).setOrigin(0).setScale((CH * TS) / size).setDepth(0) }; }
  put(c, w, h, data) { c.tex.getContext().putImageData(new ImageData(data, w, h), 0, 0); c.tex.refresh(); }
  onDone(k, rev, w, h, data) { // kết quả từ worker
    this.pending.delete(k); const cx = k % this.cw, cy = (k / this.cw) | 0; let c = this.chunks.get(k);
    if (c) { if (rev >= (c.rev || 0)) { this.put(c, w, h, data); c.rev = rev; if (rev < this.rev) this.dirty.add(k); } return; } // ghép lại (đổi màu): thay tại chỗ
    if (!this.alive(cx, cy)) return; // đã đi xa trong lúc chờ
    c = this.tex(cx, cy); c.rev = rev; this.put(c, w, h, data); this.chunks.set(k, c); if (rev < this.rev) this.dirty.add(k); // đổi màu giữa chừng: ghép lại theo màu mới
  }
  alive(cx, cy) { const v = this.lastView; return !v || (cx >= v.x0 - KEEP && cx <= v.x1 + KEEP && cy >= v.y0 - KEEP && cy <= v.y1 + KEEP); }
  setGrade(g) { this.grade = g; this.rev++; for (const k of this.chunks.keys()) this.dirty.add(k); }
  // vùng nhìn theo scroll+zoom (worldView của Phaser trễ 1 khung, sai ở khung đầu tiên)
  view(cam, ring) {
    const sz = CH * TS, w = cam.width / cam.zoom, h = cam.height / cam.zoom, mx = cam.scrollX + cam.width / 2, my = cam.scrollY + cam.height / 2, cl = (v, m) => Math.max(0, Math.min(m, v));
    const x0 = Math.floor((mx - w / 2) / sz), x1 = Math.floor((mx + w / 2) / sz), y0 = Math.floor((my - h / 2) / sz), y1 = Math.floor((my + h / 2) / sz);
    return { x0: cl(x0 - ring, this.cw - 1), x1: cl(x1 + ring, this.cw - 1), y0: cl(y0 - ring, this.ch - 1), y1: cl(y1 + ring, this.ch - 1), cx: mx / sz, cy: my / sz, vx0: cl(x0, this.cw - 1), vx1: cl(x1, this.cw - 1), vy0: cl(y0, this.ch - 1), vy1: cl(y1, this.ch - 1) };
  }
  want(v) { // mảng còn thiếu, gần trước xa sau
    const out = []; for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) { const k = cy * this.cw + cx; if (!this.chunks.has(k) && !this.pending.has(k)) out.push([k, cx, cy, (cx + 0.5 - v.cx) ** 2 + (cy + 0.5 - v.cy) ** 2, cx >= v.vx0 && cx <= v.vx1 && cy >= v.vy0 && cy <= v.vy1]); }
    return out.sort((a, b) => (b[4] - a[4]) || a[3] - b[3]);
  }
  // Chuẩn bị màn tải: yêu cầu ghép các mảng quanh camera; loadProgress() báo 0..1
  prime(cam) { const v = this.view(cam, 1); this.warm = new Set(); for (let cy = v.y0; cy <= v.y1; cy++) for (let cx = v.x0; cx <= v.x1; cx++) this.warm.add(cy * this.cw + cx); this.update(cam, true); }
  loadProgress() { if (!this.warm.size) return 1; let n = 0; for (const k of this.warm) if (this.chunks.has(k)) n++; return n / this.warm.size; }
  update(cam, force = false) {
    const v = (this.lastView = this.view(cam, RING)), list = this.want(v);
    if (this.client.ok) {
      for (const [k, cx, cy] of list) { if (this.client.busy >= MAX_INFLIGHT) break; this.pending.add(k); this.client.job(k, this.rev, cx, cy, CH, this.grade); }
      for (const k of this.dirty) { if (this.client.busy >= MAX_INFLIGHT) break; this.dirty.delete(k); this.pending.add(k); this.client.job(k, this.rev, k % this.cw, (k / this.cw) | 0, CH, this.grade); }
    } else { // không có worker: ghép trực tiếp. Bình thường 1 mảng/khung; màn tải (force) được dùng ~40 ms/khung để xong sớm.
      const t0 = performance.now();
      for (const [k, cx, cy] of list) { const c = this.tex(cx, cy), r = this.sync().compose(cx, cy, CH, this.grade); this.put(c, r.w, r.h, r.data); c.rev = this.rev; this.chunks.set(k, c); if (!force || performance.now() - t0 > 40) break; }
      let re = VISUAL.grade.rebakePerFrame; for (const k of this.dirty) { if (re-- <= 0) break; const c = this.chunks.get(k); if (c) { const r = this.sync().compose(k % this.cw, (k / this.cw) | 0, CH, this.grade); this.put(c, r.w, r.h, r.data); c.rev = this.rev; } this.dirty.delete(k); }
    }
    for (const [k, c] of this.chunks) { const cx = k % this.cw, cy = (k / this.cw) | 0; if (cx < v.x0 - KEEP || cx > v.x1 + KEEP || cy < v.y0 - KEEP || cy > v.y1 + KEEP) { c.img.destroy(); this.scene.textures.remove(c.key); this.chunks.delete(k); this.dirty.delete(k); } }
  }
  destroy() { this.client?.destroy(); for (const c of this.chunks.values()) { c.img.destroy(); this.scene.textures.remove(c.key); } this.chunks.clear(); }
}
