# team-builder

Công cụ build team cho Tam Quốc: Mưu Định Thiên Hạ (S1–S2). Chạy trên Cloudflare
Pages + Pages Functions + D1. Xem thiết kế trong `docs/specs/`.

## Bảo mật khi triển khai

Passkey 4 số chỉ là khoá nhẹ (10.000 tổ hợp). Ứng dụng đã có: băm PBKDF2-SHA256
100.000 vòng, khoá 15 phút sau 5 lần sai (áp cho cả `/api/login` và `/api/me/pin`),
và chỉ lưu SHA-256 của token phiên.

**Nên bật thêm (khuyến nghị):** một Cloudflare rate-limiting rule (gói miễn phí có
1 luật) cho `POST /api/login` và `POST /api/me/pin` để chặn dò passkey ở tầng biên,
phòng khi nhiều request song song cố vượt cơ chế khoá 5-lần.

## Đặt lại passkey (quên mã)

Không có khôi phục tự động. Chủ liên minh đặt lại bằng `wrangler d1 execute`
(ghi lại lệnh cụ thể tại đây khi đã có schema binding thật).
