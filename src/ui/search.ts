/**
 * Chuẩn hoá chuỗi để tìm không dấu: bỏ dấu tổ hợp (NFD), hạ chữ thường.
 * Ví dụ "Triệu Vân" → "trieu van", nên gõ "trieu van" vẫn khớp.
 * Chữ Hán không có dấu tổ hợp nên giữ nguyên, tìm theo tên Trung vẫn được.
 */
export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    // NFD KHÔNG tách đ/Đ (không phải base + dấu tổ hợp); toLowerCase đã hạ Đ→đ, nên một replace là đủ.
    .replace(/đ/g, 'd')
    .trim()
}

/**
 * true nếu `query` khớp một trong các trường (không dấu, không phân biệt hoa thường).
 * Query rỗng luôn khớp.
 */
export function matchesQuery(query: string, ...fields: string[]): boolean {
  const q = normalizeText(query)
  if (q === '') return true
  return fields.some((f) => normalizeText(f).includes(q))
}
