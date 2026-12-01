import { clamp } from './dprMath.js';
// Độ phân giải kết xuất = mật độ điểm ảnh thực của màn hình (DPR). Trước đây canvas chỉ có kích thước theo pixel CSS rồi bị trình duyệt phóng to
// => trên điện thoại (DPR 2–3.5, APK Android cũng vậy) toàn bộ hình + chữ bị nhòe. Nay canvas có (CSS × DPR) điểm ảnh và hiển thị thu về kích thước CSS.
// DPR=1 (máy tính thường) dùng đúng đường cũ (Scale.RESIZE) nên không đổi gì. Ép thử: thêm ?dpr=1 (về chế độ cũ) hoặc ?dpr=2 vào địa chỉ.
export let DPR = 1;
export const dprCap = (mode) => (mode === 'saver' ? 1.5 : mode === 'high' ? 2.5 : 2); // trần theo chế độ hiệu năng: DPR cao = nhiều điểm ảnh phải tô hơn (3× → 9× tải GPU), nên Cân bằng dừng ở 2× (đọc lúc bắt đầu ván)
export function pickDpr(mode, raw = (typeof window !== 'undefined' && window.devicePixelRatio) || 1, query = typeof location !== 'undefined' ? location.search : '') {
  const q = Number(new URLSearchParams(query).get('dpr'));
  DPR = Number.isFinite(q) && q >= 1 ? clamp(q, 1, 4) : clamp(raw, 1, dprCap(mode));
  if (DPR < 1.05) DPR = 1; return DPR;
}
// độ phân giải bitmap của chữ: đủ cao cho zoom camera của cảnh chứa nó (mọi chữ đều sắc nét ở cả 3 tầm nhìn)
export const textRes = (zoom = 1) => clamp(Math.ceil(Math.max(zoom, DPR)), 2, 4);
