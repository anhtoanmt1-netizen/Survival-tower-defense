// Máy chính ↔ worker ghép nền. Nếu trình duyệt không hỗ trợ worker module, hoặc worker lỗi → `ok=false` và TerrainRenderer quay về ghép trực tiếp (như trước).
export class ComposeClient {
  constructor(map, S, images, onDone) {
    this.ok = false; this.busy = 0; this.onDone = onDone; this.w = null;
    try {
      this.w = new Worker(new URL('./composeWorker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = (e) => { const m = e.data; if (m.t === 'ready') this.ok = true; else if (m.t === 'done') { this.busy--; this.onDone(m.k, m.rev, m.w, m.h, m.data); } else if (m.t === 'err') { this.busy--; this.fail(m); } };
      this.w.onerror = () => this.fail({});
      this.w.postMessage({ t: 'init', map, S, images }); this.ok = true; // đăng ký sớm; nếu init lỗi sẽ có 'err'/onerror và ok=false
    } catch { this.w = null; this.ok = false; }
  }
  fail(m) { this.ok = false; this.failed = m; this.onFail?.(m); }
  job(k, rev, cx, cy, CH, grade) { this.busy++; this.w.postMessage({ t: 'job', k, rev, cx, cy, CH, grade }); }
  destroy() { try { this.w?.terminate(); } catch { /* đã đóng */ } this.w = null; this.ok = false; }
}
