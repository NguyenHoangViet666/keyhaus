# PROGRESS

## Môi trường (kiểm tra lúc 2026-12-19 00:41, giờ VN)

| Công cụ | Kết quả |
|---|---|
| `node -v` | v22.23.5 (đạt yêu cầu ≥ 20.9) |
| `npm -v` | 10.9.9 |
| `git --version` | 2.43.0 |
| `docker info` | Server 29.9.3. Lúc đầu daemon chưa chạy, đã bật tay `dockerd` chạy nền (xem DECISIONS.md) |
| `docker compose version` | v5.7.1 |
| MySQL | Kéo được image `mysql:8.0` (8.0.46), container thử lên trong ~6 giây, cổng map ra host được |

Thời gian ghi theo giờ VN (UTC+7). Nhánh làm việc: `claude/keyhaus-build`.

## Bảng phase

| Phase | Trạng thái | Bắt đầu | Xong | Cổng kiểm tra | Ghi chú |
|---|---|---|---|---|---|
| 0 | xanh | 12-19 00:42 | 12-19 00:53 | check ✓ | Scaffold Next 16.5.3, MySQL compose healthy, unit 10/10, int 4/4 |
| 1 | xanh | 12-19 00:53 | 12-19 14:20 | check ✓ test:int ✓ | Schema 34 bảng + 2 migration (có FULLTEXT), pool/tx có retry deadlock, 34 tỉnh, text.normalize, seed mục 11. Unit 66/66, int 52/52. `db:reset` thật: 45 sản phẩm active + 1 draft, 164 biến thể, 4 tài khoản demo, 60 đơn; seed lần 2 tự bỏ qua. Có tạm dừng 09:53–14:10 theo yêu cầu người dùng. Merge vào `main` theo yêu cầu người dùng |
| 2 | xanh | 12-19 14:22 | 12-19 14:39 | check ✓ test:int ✓ build ✓ | Token mục 10 + dark mode next-themes, 20+ component `ui/`, layout shop, `/dev/ui` (404 ở production, orchestrator đã thử), trang lỗi riêng. Unit 91/91, int 52/52, lint 0 warning. Thêm token chữ cho đủ tương phản (DECISIONS). Link `/c/*`, `/search`, `/account`, `/cart` còn 404 tới Phase 3–5 |
| 3 | xanh | 12-21 13:43 | 12-21 14:17 | check ✓ test:int ✓ build ✓ | Session DB + cookie `kh_session`, đăng ký/đăng nhập/đăng xuất, quên + đặt lại + đổi mật khẩu, hồ sơ, rate-limit (khoá 15 phút sau 5 lần sai), mailer ghi outbox + `/dev/mailbox`, `proxy.ts`, header sau Suspense. Unit 153/153, int 97/97. Orchestrator thử `next start`: `/admin`, `/account/*` chưa đăng nhập → 307 login, `/dev/mailbox` → 404. Lưu ý: customer vào `/admin` thấy trang 404 nhưng mã HTTP là 200 vì 404 được stream (DECISIONS). Lần trước tạm dừng 12-19 14:41 |
| 4 | xanh | 12-22 09:01 | 12-22 09:56 | check ✓ test:int ✓ build ✓ | Trang chủ, danh mục, thương hiệu, tìm kiếm + gợi ý, chi tiết sản phẩm, flash sale, so sánh, wishlist, báo khi có hàng, sitemap/robots/JSON-LD. Unit 226/226, int 153/153. Orchestrator đo Lighthouse trang chủ mobile 3 lần: Performance 95/99/99, Accessibility 100. Nút "Thêm vào giỏ"/"Mua ngay" khoá tới Phase 5. Email báo có hàng mới lưu đăng ký, chưa gửi |
| 5 | xanh | 12-22 09:56 | 12-22 10:28 | check ✓ test:int ✓ build ✓ | Domain giá/coupon/điểm/ship/giỏ (`computeOrderTotals` dùng chung), giỏ khách + giỏ user + gộp giỏ, `/cart`, mini cart, coupon cookie, migration `0002` thêm `price_seen`. Unit 372/372, int 194/194. Orchestrator đo coverage `src/lib/domain`: lines 98,92%, branches 93,58%; thử gộp giỏ bằng trình duyệt trên bản production: đúng. "Mua ngay" tạm về `/cart`, nút "Thanh toán" khoá tới Phase 6 |
| 6 | xanh | 12-22 10:28 | 12-23 21:04 | check ✓ test:int ✓ build ✓ | Checkout COD + VNPay (giả lập khi thiếu cấu hình), IPN, đơn của tôi, hủy, mua lại, hoá đơn in, sổ địa chỉ, email đơn, `npm run jobs`; migration `0003` idempotency key. Unit 485/485, int 274/274 (tranh chấp chạy trên MySQL thật). Orchestrator đọc lại lõi đặt/hủy/thanh toán và thử bằng trình duyệt: bấm đặt 2 lần ra 1 đơn, hủy thì kho về như cũ, đơn người khác ra 404. Chưa thử với VNPay sandbox thật và SMTP thật. Tạm dừng 12-22 10:38 tới 12-23 20:10 |
| 7 | xanh | 12-23 21:04 | 12-23 21:27 | check ✓ test:int ✓ build ✓ | Đánh giá + rating tính lại bằng aggregate, hỏi đáp (5 câu/ngày), đổi trả phía khách (7 ngày, khoá đơn khi đếm số lượng), lịch sử điểm. Unit 520/520, int 299/299. Orchestrator thử bằng trình duyệt: người chưa mua không thấy form đánh giá, gửi yêu cầu đổi trả chạy, form của người khác ra 404. Email cho bước admin xử lý thuộc Phase 8 |
| 8 | xanh | 12-23 21:27 | 12-23 23:10 | check ✓ test:int ✓ build ✓ | Admin đủ mục 8.4 (dashboard, đơn, đổi trả, sản phẩm + upload + import CSV, kho, coupon/banner/flash sale, user, review/hỏi đáp, audit, export). Unit 626/626, int 404/404. Orchestrator thử bằng trình duyệt: sửa giá thấy ngay ngoài cửa hàng, audit có diff, staff bị 404 ở 12 trang cấm và export, import lỗi báo đúng dòng và không ghi gì, 19 trang không tràn ở 1280px dark và 375px light. Migration 0004 |
| 9 | xanh | 12-23 23:10 | 12-23 23:55 | check ✓ test:int ✓ build ✓ | Security headers + CSP, skeleton đúng hình trang, empty state, accessibility, chính tả, README + 4 ảnh. Unit 633/633, int 404/404. Orchestrator kiểm: header đủ, axe 0 lỗi và không tràn ở 30 trang (375px light/dark, 1280px dark), mua hàng ở 375px từ danh sách tới chi tiết đơn, console sạch. Chưa thử: điện thoại thật, trình đọc màn hình thật, VNPay sandbox |
| 10 | xanh | 12-23 23:55 | 12-24 00:50 | check ✓ test:int ✓ build ✓ test:e2e ✓ | E2E đủ 5 kịch bản mục 12.3 + bấm trước hydrate + axe, chạy trên shop riêng (`keyhaus_e2e`, cổng 3210, `.next-e2e`). Orchestrator chạy lại trên commit 84db445: unit 634/634, int 404/404, E2E 19/19, build 0 cảnh báo. Đã chạy lại README trên clone và volume mới (subagent) |
| Motion | xanh | 12-26 | 12-27 01:35 | check ✓ test:int ✓ build ✓ test:e2e ✓ | Làm sau khi đã merge, theo yêu cầu người dùng muốn nhiều chuyển động hơn (DECISIONS 2026-12-26). Unit 671/671, int 447/447, E2E 23/23. Sửa luôn lỗi có sẵn: chọn biến thể rồi thêm vào giỏ thì trang nhảy về đầu; test export đơn hàng tự hỏng từ 27/12 vì dữ liệu mẫu có ngày cố định |
