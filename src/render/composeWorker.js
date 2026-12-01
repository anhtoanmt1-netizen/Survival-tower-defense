import { createComposeCore } from './composeCore.js';
const core = createComposeCore();
self.onmessage = (e) => {
  const m = e.data;
  try {
    if (m.t === 'init') { core.init(m); self.postMessage({ t: 'ready' }); }
    else if (m.t === 'job') { const r = core.job(m); self.postMessage({ t: 'done', k: m.k, rev: m.rev, w: r.w, h: r.h, data: r.data }, [r.data.buffer]); }
  } catch (err) { self.postMessage({ t: 'err', k: m.k, msg: String(err && err.message || err) }); }
};
