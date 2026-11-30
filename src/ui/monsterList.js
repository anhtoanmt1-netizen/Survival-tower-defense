// Gom quái đang sống trên bản đồ theo loại (thuần logic, không Phaser) cho bảng "Quái trên bản đồ".
// Thứ tự cố định (boss trước, rồi slime cũ, rồi slime V2 theo danh mục) để các hàng không nhảy lung tung khi số lượng đổi.
import { SLIMES } from '../config/slimes.js';
import { SLIMES_V2 } from '../config/slimeCatalog.js';
import { BOSSES } from '../config/slimeBosses.js';
import { isV2Type, v2Id } from '../config/slimeRuntime.js';
const LEGACY_COLOR = { green: '#5fcf5a', blue: '#4aa3f0', purple: '#a566e0', red: '#e0463e', gold: '#f2c230' };
const ORDER = [...Object.keys(BOSSES).map((k) => 'v2_' + k), ...Object.keys(SLIMES), ...Object.keys(SLIMES_V2).map((k) => 'v2_' + k)];
const RANK = Object.fromEntries(ORDER.map((t, i) => [t, i]));
export function describeType(type, cfg) {
  if (isV2Type(type)) { const id = v2Id(type), d = BOSSES[id] || SLIMES_V2[id]; return { type, id, name: d?.name ?? cfg?.name ?? id, color: d?.palette?.main ?? '#8be07a', boss: !!BOSSES[id], v2: true }; }
  return { type, id: type, name: SLIMES[type]?.name ?? cfg?.name ?? type, color: LEGACY_COLOR[type] ?? '#8be07a', boss: false, v2: false };
}
const cache = {};
export function summarize(monsters) {
  const counts = new Map();
  for (const m of monsters) { if (!m.alive || m.dying) continue; counts.set(m.type, (counts.get(m.type) || 0) + 1); }
  const out = [];
  for (const [type, count] of counts) out.push({ ...(cache[type] ||= describeType(type)), count });
  out.sort((a, b) => (b.boss - a.boss) || ((RANK[a.type] ?? 1e6) - (RANK[b.type] ?? 1e6)));
  return out;
}
export const totalOf = (list) => list.reduce((a, e) => a + e.count, 0);
