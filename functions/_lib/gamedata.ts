/**
 * Tập id hợp lệ của dữ liệu game (tướng + chiến pháp), dùng để lọc id rác
 * khi lưu kho của profile (mục 8: "Id không có trong dữ liệu game thì bị loại").
 *
 * Dữ liệu game là JSON tĩnh trong data/, được bundle vào Pages Function lúc build
 * (esbuild/wrangler nhúng JSON import). KHÔNG đọc file lúc chạy.
 *
 * Kho chiến pháp của profile KHÔNG gồm chiến pháp tự mang (isSelfOnly=true) — xem
 * mục 8 và tactics.json (`owned_tactics` ... "không gồm chiến pháp tự mang").
 */
import generals from '../../data/generals.json';
import tactics from '../../data/tactics.json';

interface GeneralLike {
  id: string;
}
interface TacticLike {
  id: string;
  isSelfOnly?: boolean;
}

/** Tất cả id tướng có trong dữ liệu game. */
export const GENERAL_IDS: ReadonlySet<string> = new Set(
  (generals as GeneralLike[]).map((g) => g.id),
);

/**
 * Id chiến pháp HỌC ĐƯỢC (không gồm chiến pháp tự mang) — đây là tập hợp lệ cho
 * kho chiến pháp của profile. Chiến pháp tự mang đi theo tướng, không lưu trong kho.
 */
export const TACTIC_IDS: ReadonlySet<string> = new Set(
  (tactics as TacticLike[]).filter((t) => !t.isSelfOnly).map((t) => t.id),
);
