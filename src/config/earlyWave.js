// Thả đợt sớm: thưởng vàng tỉ lệ với thời gian còn lại của đếm ngược (càng sớm càng nhiều). Tách riêng khỏi config/waves.js để KHÔNG đổi checksum cấu hình multiplayer.
export const EARLY_WAVE = {
  base: 20,          // vàng thưởng tối đa của đợt 1 khi thả ngay lúc vừa bắt đầu đếm ngược
  perWave: 4,        // cộng thêm mỗi đợt (đợt N: base + perWave * N) để thưởng theo kịp thu nhập ở các đợt sau
  minGap: 5,         // giây tối thiểu kể từ lúc đợt trước bắt đầu mới được thả tiếp (chống bấm liên tục để vắt thưởng)
  minRemaining: 1,   // còn dưới ngần này giây thì không cần thả nữa
};
// remaining/full: thời gian còn lại / tổng thời gian đếm ngược; mul: hệ số thưởng của độ khó.
export function earlyBonus(nextWave, remaining, full, mul = 1) {
  if (!(full > 0) || !(remaining > 0)) return 0;
  return Math.max(0, Math.round((EARLY_WAVE.base + EARLY_WAVE.perWave * nextWave) * Math.min(1, remaining / full) * mul));
}
