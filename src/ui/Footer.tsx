/* ===========================================================================
 * Chân trang (spec §4.8, §10): ghi NGUỒN dữ liệu (file meta của liên minh +
 * sgmdtx.com / cộng đồng sanmou-wiki) và DÒNG GHI CHÚ cố định — điểm chỉ phản
 * ánh tier theo meta cộng đồng, KHÔNG phải sức mạnh thực chiến (spec §2 điều
 * cần tránh: "đưa số đoán ra như thể là số chính xác").
 * ======================================================================== */

import { InstallApp } from './components/InstallApp'

export function Footer() {
  return (
    <footer className="tb-footer" data-testid="footer">
      <InstallApp />
      <p className="tb-footer-sources">
        Nguồn dữ liệu: file meta của liên minh (<i>Meta List Game Mưu Định Thiên
        Hạ</i>), <a href="https://sgmdtx.com" target="_blank" rel="noreferrer noopener">sgmdtx.com</a>{' '}
        và cộng đồng (sanmou-wiki).
      </p>
      <p className="tb-footer-disclaimer" data-testid="footer-disclaimer">
        Điểm số phản ánh tier theo meta cộng đồng, không phải sức mạnh thực chiến
        trong game.
      </p>
    </footer>
  )
}
