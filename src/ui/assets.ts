/**
 * Phân giải đường dẫn ảnh tĩnh.
 *
 * Dữ liệu ghi đường dẫn kiểu `img/generals/trieu-van.png` (không có dấu `/` đầu).
 * File thật nằm trong `public/`, Vite phục vụ `public/` ở gốc site, nên `<img src>`
 * cần có dấu `/` đầu: `/img/generals/trieu-van.png`. Dùng `import.meta.env.BASE_URL`
 * để vẫn đúng khi deploy dưới một base path.
 */
export function assetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '')
  // BASE_URL luôn kết thúc bằng '/', mặc định '/'.
  const base = (import.meta.env?.BASE_URL ?? '/') as string
  return base.replace(/\/+$/, '/') + clean
}
