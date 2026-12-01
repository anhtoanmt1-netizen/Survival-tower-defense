import { Composer } from '../map/terrain/compose.js';
// Lõi ghép nền chạy trong Web Worker (và kiểm thử được bằng Node): init(msg) nhận bản đồ + điểm ảnh các gạch, job(msg) ghép MỘT mảng và trả bộ đệm RGBA.
// Máy chính không còn bị đứng 100–300 ms mỗi lần ghép một mảng nền mới (nguyên nhân giật + nền đen khi chạy nhanh).
export function createComposeCore() {
  let cp = null;
  return {
    init({ map, S, images }) { cp = new Composer({ get: (id) => { const v = images[id]; if (!v) throw new Error('thiếu ảnh nền: ' + id); return v; } }, map, S); },
    job({ cx, cy, CH, grade }) { const r = cp.compose(cx, cy, CH, grade); return { w: r.w, h: r.h, data: r.data }; },
  };
}
