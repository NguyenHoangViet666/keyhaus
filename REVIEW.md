# REVIEW: soát lỗi cuối KeyHaus (PLAN 17.4)

## Đã sửa (24/12/2026)

Cả 4 lỗi vừa và 9 lỗi nhẹ đã sửa, mỗi lỗi kèm test. Phần còn lại của file giữ nguyên lời lúc soát, nên mô tả code **trước khi sửa** (commit `d226b5e`). Lý do chọn cách sửa nằm ở `DECISIONS.md`.

| Lỗi        | Giờ thế nào                                                                                                            | Commit    |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- | --------- |
| V1         | Admin mở đơn, danh sách, tổng quan hoặc xuất CSV thì đơn quá hạn tự hủy, hàng về kho                                   | `d523e2f` |
| V2, V3     | Gửi thư không giữ kết nối database, có timeout. Lỗi tạm thời thì thử tối đa 8 lần trong khoảng 22 giờ. Admin thấy thư hỏng | `9367689` |
| V4         | Bao nhiêu request cùng lúc cũng chỉ so 5 mật khẩu sai mỗi email, 3 thư đặt lại mật khẩu mỗi giờ                        | `18401dd` |
| N1, N5     | Đóng được yêu cầu đổi trả khi không còn gì phải hoàn. Hủy đơn đang giao phải có lý do                                  | `4a982ab` |
| N2, N4     | Bán lại sản phẩm còn hàng thì gửi thư báo. Đổi tên thương hiệu, danh mục không ghi đè giá mới                          | `faaf635` |
| N3         | Đơn đã miễn phí ship thì không trừ lượt mã miễn phí ship                                                               | `99c8f25` |
| N6, N7     | Câu chữ ở trang kết quả và trang đăng ký nói đúng                                                                      | `19ebb8d` |
| N8         | Gộp giỏ dừng ở 50 sản phẩm, món thừa được liệt kê để khách chọn                                                        | `73e882a` |
| N9         | Thẻ flash sale đổi ảnh khi hover, toast bỏ bóng. Giữ 2 cột trên tablet ở trang chủ                                     | `658c999` |

Sau khi sửa: unit 664, integration 447, E2E 19, đều đạt. Bốn lỗi vừa được thử lại trên bản production:

- V1: mở đơn quá hạn, đơn hủy ngay, tồn 30 lên 32 (đơn giữ 2).
- V3: máy chủ thư giả nhận kết nối rồi im lặng, 12 người cùng xin đặt lại mật khẩu. Lâu nhất 0,4 giây, các trang khác vẫn mở dưới 0,2 giây.
- V2: 13 thư kẹt ở lượt đó đều nằm chờ. Máy chủ sống lại, ba lượt `npm run jobs` cùng lúc gửi đủ 13 thư, không thư nào gửi hai lần.
- V4: 30 lần đăng nhập sai cùng lúc, database ghi đúng 5 lần so mật khẩu.

Chưa thử với máy chủ SMTP thật.

## Phạm vi và kết luận

**Đã soát** ở commit `d226b5e`, nhánh `claude/keyhaus-build`:
- Toàn bộ `src/lib` phần nghiệp vụ, đơn hàng, kho, thanh toán, admin, xác thực, giỏ, dữ liệu, validation, thư.
- Mọi Server Action và Route Handler, `src/proxy.ts`, các script ghi vào DB.
- Các trang và component chính của cửa hàng.

**Soát chưa kỹ:**
- `scripts/seed/build.ts`: chỉ đọc lướt và grep. Bù lại, dữ liệu seed được kiểm bằng truy vấn.
- Component trong `src/components/admin`: chủ yếu grep.
- Giao diện: soát qua code, không chụp màn hình, không đo tương phản.

**Kết luận:** không thấy lỗi mức Nghiêm trọng. Tôi không tìm được đường nào làm sai tiền, bán lố kho, tiêu điểm hoặc mã hai lần, hay xem dữ liệu của người khác. Có 4 lỗi mức Vừa, đều đã tái hiện bằng script, nằm ở phần vận hành quanh lõi: đơn quá hạn phía admin, thư gửi lỗi, kết nối DB khi SMTP treo, và giới hạn đăng nhập khi request chạy song song. Còn lại là lỗi Nhẹ.

## Nghiêm trọng

Không thấy.

## Vừa

### V1. Admin mở đơn VNPay quá hạn nhưng đơn không tự hủy, và admin cũng không hủy được

- **Ở đâu:** `src/app/admin/orders/page.tsx:54`, `src/app/admin/orders/[code]/page.tsx:61`, `src/lib/data/admin/orders.ts:133` và `:254`, `src/lib/data/admin/dashboard.ts:66`. `settleBeforeReading` chỉ được gọi ở 6 trang của khách.
- **PLAN 6.11:** đơn quá hạn "tự hủy khi có ai đọc đơn đó, hoặc khi chạy `npm run jobs`".
- **Tình huống:** khách đặt VNPay, đóng tab, không quay lại; cron chưa chạy. Staff mở danh sách rồi mở chi tiết đơn.
- **Kết quả sai:** đơn vẫn `pending_payment`. Trang ghi "Quá 15 phút thì tự hủy" (`src/components/admin/order-steps.tsx:53`) nhưng không có gì xảy ra. Staff không có nút hủy, vì `src/lib/domain/order-status.ts:22-27` chỉ cho `system` và `customer`.
- **Hậu quả:** kho, suất flash sale, lượt mã và điểm bị giữ tới khi khách quay lại hoặc cron chạy. Chưa cài cron thì giữ mãi.
- **DECISIONS:** có ghi "ba đường" hủy và nói cần cron, nhưng không nhận đây là chỗ khác PLAN.
- **Gợi ý sửa:** gọi `settleDueOrders(now)` (không lọc user) trước khi đọc ở trang đơn và dashboard admin.
- **Đã kiểm:** script đặt đơn 3 chiếc, dùng 100 điểm, lùi 3 giờ. Sau `getAdminOrder` và `listOrders`, đơn vẫn `pending_payment`, kho 47/50. Staff hủy bị từ chối. Khách đọc đơn thì hủy ngay, kho về 50.

### V2. Thư gửi lỗi một lần là mất hẳn

- **Ở đâu:** `src/lib/mail/transport.ts:105-110` đánh dấu `failed`; `deliver` (dòng 80) và `deliverQueuedMails` (dòng 135) chỉ lấy `queued`.
- **Tình huống:** máy chủ SMTP trả lỗi tạm thời hoặc mất kết nối vài phút.
- **Kết quả sai:** mọi thư gửi trong lúc đó thành `failed` và không bao giờ được gửi lại. Không có màn hình admin nào cho thấy thư lỗi.
- **Hậu quả:** mất thư xác nhận đơn, mã vận đơn, thông báo hoàn tiền, link đặt lại mật khẩu. Thư báo có hàng mất hẳn, vì `notified_at` đã được ghi.
- **Mâu thuẫn tài liệu:** comment `transport.ts:19-21`, README dòng 87 ("gửi lại thư còn kẹt") và DECISIONS ("Thư chưa gửi được thì `npm run jobs` gửi") đều nói ngược lại.
- **Gợi ý sửa:** thêm số lần thử và giờ thử lại, giữ `queued` khi lỗi, chỉ chuyển `failed` sau N lần.
- **Đã kiểm:** SMTP giả trả `421` thì thư thành `failed`. Bật lại máy chủ rồi chạy `deliverQueuedMails`: `{sent: 0, failed: 0}`, máy chủ không nhận gì. Thư mới thì gửi được.

### V3. SMTP treo có thể làm cả web đứng

- **Ở đâu:** `src/lib/mail/transport.ts:76-112` gọi `smtp.sendMail` bên trong `withTransaction`. Transporter (dòng 39-47) không đặt timeout. Pool có 10 kết nối (`src/lib/db/client.ts:32`).
- **Tình huống:** máy chủ SMTP nhận kết nối nhưng không trả lời, có 10 thư đang gửi cùng lúc.
- **Kết quả sai:** 10 kết nối DB bị giữ, mọi truy vấn khác phải chờ.
- **Hậu quả:** một dịch vụ phụ hỏng kéo theo cả cửa hàng. Chỉ xảy ra khi có nhiều thư cùng lúc.
- **Gợi ý sửa:** nhận thư bằng một transaction ngắn, commit, gửi ngoài transaction, rồi ghi kết quả; đặt timeout khoảng 10 giây.
- **Đã kiểm:** 10 `deliverMails` song song với SMTP giả không trả lời. `SELECT 1` không có kết quả sau 5 giây, mất 28,5 giây mới xong.

### V4. Giới hạn đăng nhập và quên mật khẩu bị vượt bằng request song song

- **Ở đâu:** `src/lib/auth/service.ts:104` kiểm giới hạn, `:124` chạy bcrypt, `:130` mới ghi lần sai; không có khoá ở giữa. `requestPasswordReset` (`:191-213`) cũng vậy.
- **PLAN 7.3:** 5 lần sai / 15 phút / email; quên mật khẩu 3 lần / giờ.
- **Tình huống:** gửi 30 lần đăng nhập cùng lúc cho một email.
- **Kết quả sai:** cả 30 lần đều được thử mật khẩu.
- **Hậu quả:** mỗi đợt thử được nhiều mật khẩu hơn hẳn mức 5, và có thể làm ngập hộp thư của khách. Sau mỗi đợt thì vẫn bị chặn 15 phút.
- **Gợi ý sửa:** giữ chỗ trước khi chạy bcrypt (ghi lần thử rồi mới đếm), hoặc dùng `GET_LOCK` theo email và IP. Quên mật khẩu thì khoá dòng user.
- **Đã kiểm:** 29 mật khẩu sai và 1 đúng chạy song song: cái thứ 30 đăng nhập được, có 29 lần sai được ghi. 10 yêu cầu quên mật khẩu song song: cả 10 đều gửi thư. Chạy tuần tự sau đó thì bị chặn đúng.

## Nhẹ

### N1. Yêu cầu đổi trả thứ hai có thể kẹt mãi ở "Shop đã nhận hàng"
- **Ở đâu:** `src/lib/admin/returns.ts:160-170`, `src/lib/domain/returns.ts:146-167`, `src/lib/validation/admin/orders.ts:74`.
- **Tình huống → kết quả:** đơn có hai yêu cầu đổi trả. Yêu cầu đầu được hoàn đủ tổng đơn. Yêu cầu sau nhận hàng xong thì mức hoàn tối đa là 0₫, mà form bắt từ 1₫, và từ `received` không từ chối được nữa.
- **Hậu quả:** yêu cầu nằm mãi trong "Đổi trả chờ xử lý".
- **Gợi ý sửa:** cho hoàn 0₫ khi mức tối đa là 0.
- **Đã kiểm:** đơn 620.000₫. Hoàn 1₫ báo "Tối đa 0₫", từ chối cũng bị chặn.

### N2. Người đăng ký báo có hàng bị bỏ sót khi nhập kho lúc sản phẩm chưa bán
- **Ở đâu:** `src/lib/inventory/back-in-stock.ts` bỏ qua hàng không bán. Nơi gọi duy nhất là `src/lib/inventory/movements.ts:77`, khi tồn đi từ 0 lên trên 0. `src/lib/admin/products.ts:238-261` bật bán lại mà không gọi.
- **Tình huống → kết quả:** hết hàng, có người đăng ký, admin ngừng bán, nhập 20 chiếc, bật bán lại. Không thư nào được gửi, nhập thêm từ 20 lên 25 cũng không.
- **Gợi ý sửa:** gọi `queueBackInStockMails` khi sản phẩm hoặc biến thể được bật bán lại mà còn hàng.
- **Đã kiểm:** script, 0 thư, `notified_at` vẫn NULL. Nhánh bật lại từng biến thể (`products.ts:801-829`) chỉ đọc code.

### N3. Mã miễn phí ship vẫn bị trừ lượt khi đơn đã được miễn phí ship
- **Ở đâu:** `src/lib/domain/pricing.ts:303-323`, `src/lib/orders/placement.ts:342-356` và `:467-478`.
- **Tình huống → kết quả:** đơn 1.200.000₫ nhập mã miễn phí ship. Tổng không đổi, nhưng khách mất lượt dùng mã.
- **Hậu quả:** `discount_amount` ghi 20.000₫ dù mã không bớt đồng nào, trái DECISIONS ("ghi đúng phần phí ship đã được bớt"). PLAN không nói rõ trường hợp này.
- **Gợi ý sửa:** đơn đã miễn phí ship thì báo mã không cần dùng và không trừ lượt.
- **Đã kiểm:** script, có mã và không mã đều 1.200.000₫, `used_count` = 1, `discount_amount` = 20000.

### N4. Đổi tên thương hiệu hoặc danh mục có thể ghi đè khoảng giá cũ
- **Ở đâu:** `src/lib/admin/product-derived.ts:30-82`, gọi từ `src/lib/admin/taxonomy.ts:105-111` và `:225-231`. Hàm đọc giá mà không khoá sản phẩm.
- **Tình huống → kết quả:** admin A đang lưu giá mới, admin B đổi tên thương hiệu cùng lúc. `min_price` quay về giá cũ.
- **Hậu quả:** lọc và sắp xếp theo giá sai tới lần lưu sau. Giá bán không sai. Rất hiếm.
- **Gợi ý sửa:** khoá các dòng `products` theo id tăng dần trước khi đọc.
- **Đã kiểm:** script giữ transaction đổi giá rồi gọi `saveBrand`: `min_price` 1.190.000 trong khi giá thật 99.000. Phần đổi giá được mô phỏng bằng SQL. Nhánh danh mục chỉ đọc code.

### N5. Hủy đơn đang giao không bắt buộc lý do
- **Ở đâu:** `src/lib/domain/order-status.ts:57-65`; câu mặc định ở `src/lib/admin/orders.ts:191-195`.
- **Kết quả:** trái DECISIONS ("Hủy đơn từ bước đã xác nhận trở đi bắt buộc có lý do"). PLAN chỉ đòi ở bước đã xác nhận.
- **Gợi ý sửa:** thêm nhánh `shipping → cancelled`, hoặc sửa DECISIONS.
- **Đã kiểm:** đọc code.

### N6. Trang kết quả nói sai với đơn đã hoàn tiền
- **Ở đâu:** `src/app/(shop)/checkout/result/page.tsx:158-165`.
- **Tình huống → kết quả:** đơn VNPay đã trả tiền, bị hủy, admin đánh dấu đã hoàn. Khách mở lại link kết quả thì thấy "Shop chưa nhận được tiền cho đơn này." Trang chi tiết đơn vẫn hiện đúng "Đã hoàn tiền".
- **Gợi ý sửa:** thêm nhánh cho `payment_status = refunded`.
- **Đã kiểm:** đọc code (`isRefundDue` chỉ đúng khi `paid`).

### N7. Trang đăng ký hứa sai luật hủy đơn
- **Ở đâu:** `src/app/(auth)/register/page.tsx:28`, câu "hủy đơn khi chưa giao".
- **Kết quả:** khách chỉ hủy được trước khi shop xác nhận.
- **Gợi ý sửa:** đổi thành "hủy đơn khi shop chưa xác nhận".
- **Đã kiểm:** đối chiếu `ALLOWED_TRANSITIONS`.

### N8. Gộp giỏ khi đăng nhập không áp trần 50 sản phẩm
- **Ở đâu:** `src/lib/cart/service.ts:369-379`; trần chỉ được kiểm ở `:152` và `:218`.
- **Kết quả:** trái DECISIONS ("Tối đa 50 sản phẩm khác nhau trong giỏ"). Hậu quả nhỏ.
- **Gợi ý sửa:** ghi rõ gộp giỏ là ngoại lệ, hoặc cắt ở 50 và báo khách.
- **Đã kiểm:** script, 45 + 45 dòng thành 90 dòng.

### N9. Lệch nhỏ so với mục 10.2
- Thẻ sản phẩm flash sale không đổi sang ảnh thứ hai khi hover (`src/components/catalog/flash-sale.tsx:36-60`).
- Dải flash sale ở trang chủ có 2 cột trên tablet thay vì 3 (`flash-sale.tsx:108`). Có vẻ cố ý vì chỉ có 4 sản phẩm.
- Toast có bóng đổ (`src/components/ui/toast.tsx:158`), trong khi PLAN chỉ cho dialog và drawer.

## Mục 1. Code khác mục 6

| Mục | Kết quả |
|---|---|
| 6.1 Giá, flash sale | Đúng. Tối đa `min(quota - sold, 2)`, tách dòng, khoảng giờ `[bắt đầu, kết thúc)`. |
| 6.2 Tổng đơn | Đúng. Giỏ, checkout và đặt hàng dùng chung một hàm; server tính lại trong transaction. |
| 6.3 Coupon | Đúng 6 bước, đúng câu chữ, làm tròn xuống nghìn. Giới hạn theo người dùng an toàn nhờ khoá dòng user. Ca biên: N3. |
| 6.4 Điểm | Đúng. Hủy thì hoàn; trả hàng nhiều lần thu hồi cộng dồn, không âm. |
| 6.5 Trạng thái đơn | Bảng chuyển đúng. Hủy hoàn đủ kho, suất flash sale, mã, điểm trong một transaction. Thiếu phần "khi đọc đơn" phía admin: V1. |
| 6.6 Phí ship | Đúng bậc 500g, đúng mốc miễn phí tính sau mã giảm giá. |
| 6.7 Kho | Đúng. UPDATE có điều kiện, khoá theo id tăng dần, thử lại khi deadlock. Thiếu ca N2. |
| 6.8 Địa chỉ | Đúng. |
| 6.9 Đánh giá, hỏi đáp, đổi trả | Đúng hạn 7 ngày và 5 câu/ngày theo giờ VN. Ca kẹt: N1. |
| 6.10 Giỏ hàng | Đúng. Biến thể ngừng bán bị chặn cả ở giỏ lẫn lúc đặt. |
| 6.11 VNPay | Đúng chữ ký, kiểm số tiền, xử lý trùng, tiền tới muộn thì ghi cần hoàn. Trang giả lập chỉ có khi thiếu cấu hình. Thiếu: V1. |
| 6.12 Tìm kiếm | Đúng. Chênh nhỏ đã ghi DECISIONS. |

**Đồng thời:** thứ tự khoá thống nhất (user, giỏ, đơn, payments, biến thể, suất flash sale, coupon). IPN đụng job hủy thì bên khoá trước thắng trọn. Không thấy đường hoàn hai lần.

**Khác PLAN nhưng đã ghi DECISIONS:** không có mục nào lý do không ổn, trừ các mâu thuẫn giữa DECISIONS và code ở V2, N3, N5, N8.

## Mục 2. Quyền và zod

**Đã soát:** 16 file `"use server"` với 59 action, và 8 route handler.
- Không thấy action hay route nào thiếu kiểm quyền.
- Mọi action có nhận dữ liệu đều qua zod. Bốn route lọc tay thay vì zod: `/api/products`, `/api/wards`, `/api/uploads`, `/api/admin/export/orders`. Cả bốn dùng danh sách trắng hoặc regex, không thấy lỗ hổng; chỉ lệch chữ của PLAN 13 ("Mọi input qua zod").
- **IDOR:** không thấy. Sở hữu nằm trong câu query (`user_id`) hoặc qua `lockOwnOrder`.
- **Open redirect:** không thấy. `safeNextPath` chặn.
- **Rò dữ liệu:** không thấy. Không gửi password hash; tồn kho chỉ lộ khi còn 5 trở xuống; tên người đánh giá được rút gọn.
- **Trang admin:** mọi trang đều gọi `requireRole`, không dựa vào `proxy.ts`.
- **Rate limit:** xem V4. `changePasswordAction` và `registerAction` không giới hạn số lần (PLAN không đòi).

### Bảng quyền: action của khách

| Action | Kiểm quyền | zod | Sở hữu trong query |
|---|---|---|---|
| `registerAction` | Công khai | Có | Không áp dụng |
| `loginAction` | Công khai, rate limit | Có | Không áp dụng |
| `logoutAction` | Phiên hiện tại | Không có input | Phiên từ cookie |
| `forgotPasswordAction` | Công khai, rate limit | Có | Không áp dụng |
| `resetPasswordAction` | Token dùng một lần | Có | Theo hash của token |
| `updateProfileAction` | `requireUser` | Có | Có, `user.id` |
| `changePasswordAction` | `requireSession` | Có | Có, `user.id` |
| `saveAddressAction`, `setDefaultAddressAction`, `deleteAddressAction` | `requireUser` | Có | Có |
| `saveReviewAction` | `requireUser` | Có | Có, phải đã nhận hàng |
| `askQuestionAction` | `requireUser`, 5 câu/ngày | Có | Ghi theo `user.id` |
| `requestReturnAction` | `requireUser` | Có | Có, `lockOwnOrder` |
| `addToCartAction`, `setCartQuantityAction`, `removeFromCartAction`, `acceptCartPriceAction` | Khách vãng lai được dùng | Có | Có, theo phiên hoặc cookie giỏ |
| `applyCouponAction` | Khách vãng lai được dùng | Có | Có |
| `removeCouponAction` | Khách vãng lai được dùng | Không có input | Chỉ xoá cookie |
| `chooseCheckoutAction` | `requireUser` | Có | Địa chỉ kiểm lại khi đọc |
| `placeOrderAction` | `requireUser` | Có | Có |
| `retryPaymentAction` | `requireUser` | Có | Có, `lockOwnOrder` |
| `mockPaymentAction` | `requireUser`, chỉ khi giả lập | Có | Có |
| `cancelOrderAction`, `reorderAction` | `requireUser` | Có | Có |
| `setWishlistAction` | `requireUser` | Có | Có |
| `subscribeStockAction` | Công khai, tối đa 20 lượt chờ/email | Có | Không áp dụng |

### Bảng quyền: action của admin

Tất cả đi qua `adminAction()`: zod, `requireRole` đọc DB mỗi lần, rồi mới chạy.

| File | Action | Vai trò |
|---|---|---|
| `feedback.ts` | `setReviewStatusAction`, `replyReviewAction`, `answerQuestionAction`, `setQuestionStatusAction` | staff, admin |
| `inventory.ts` | `adjustStockAction` | staff, admin |
| `orders.ts` | `moveOrderAction`, `changeTrackingAction`, `markRefundedAction`, `moveReturnAction` | staff, admin |
| `marketing.ts` | `saveCouponAction`, `deleteCouponAction`, `saveBannerAction`, `deleteBannerAction`, `saveFlashSaleAction`, `switchFlashSaleAction`, `deleteFlashSaleAction`, `saveFlashItemAction`, `removeFlashItemAction` | admin |
| `taxonomy.ts` | `saveCategoryAction`, `deleteCategoryAction`, `saveBrandAction`, `deleteBrandAction` | admin |
| `uploads.ts` | `uploadImageAction` | admin |
| `users.ts` | `changeRoleAction`, `lockUserAction`, `unlockUserAction`, `adjustPointsAction` | admin |
| `products.ts` | `saveProductAction`, `setProductStatusAction`, `deleteProductAction`, `previewImportAction`, `confirmImportAction` | admin |

### Bảng quyền: route handler

| Route | Kiểm quyền | zod |
|---|---|---|
| `/api/admin/export/orders` | admin, ghi audit | Lọc tay theo danh sách trắng |
| `/api/admin/import/sample` | admin | Không có input |
| `/api/payments/vnpay/ipn` | Chữ ký HMAC, 404 khi giả lập | Kiểm chữ ký, mã giao dịch và số tiền |
| `/api/products` | Công khai | Lọc tay (`parseIdList`) |
| `/api/products/[id]/reviews` | Công khai | Có |
| `/api/search/suggest` | Công khai | Có |
| `/api/uploads/[...path]` | Công khai | Regex tên file |
| `/api/wards` | Công khai | Kiểm mã tỉnh |

## Mục 3. Thay đổi stock và points

**Không thấy chỗ nào nằm ngoài transaction hoặc thiếu log.** Đã grep mọi chỗ ghi vào `variants.stock`, `users.points_balance`, `flash_sale_items.sold`, `coupons.used_count` trong `src` và `scripts`, gồm cả SQL thô:

| Nơi ghi | Việc |
|---|---|
| `src/lib/orders/placement.ts:304-370` | Đặt hàng: trừ kho, suất, mã, điểm |
| `src/lib/orders/cancellation.ts:67-166` | Hủy: hoàn cả bốn |
| `src/lib/inventory/movements.ts:61-64` | Hàm chung đổi tồn kho |
| `src/lib/admin/orders.ts:223-237` | Giao xong: cộng điểm |
| `src/lib/admin/returns.ts:136-211` | Nhận hàng trả, thu hồi điểm |
| `src/lib/admin/users.ts:173-176` | Admin chỉnh điểm |
| `src/lib/admin/products.ts:858-888` | Tồn ban đầu, import |
| `scripts/seed/index.ts:95-143` | Seed trong một transaction |

**Đối chiếu DB `keyhaus` (chỉ SELECT):** tồn kho khớp tổng movements, điểm khớp tổng ledger, `used_count`, `sold`, `sold_count`, điểm đánh giá, `min_price` và phép cộng tiền của 60 đơn đều khớp, 0 dòng lệch.

Xoá biến thể chưa từng bán thì xoá luôn lịch sử kho của nó; việc này đã ghi DECISIONS.

## Mục 4. UI so với 10.3

**Không thấy vi phạm nào.** (Soát qua code.)

| Điều cấm | Kết quả |
|---|---|
| Gradient tím/xanh, gradient chữ, glassmorphism, blob | Không có |
| Card bo tròn to, bóng mờ | Không có. Bo góc 2px, bóng chỉ ở dialog, drawer và toast (N9) |
| Emoji trong UI, icon đầu mọi tiêu đề | Không có emoji. Chỉ tiêu đề "Flash sale" có ô vuông màu nhấn |
| Câu marketing rỗng | Không thấy trong giao diện lẫn dữ liệu seed |
| Hero chữ giữa + 2 nút + ảnh 3D | Không. Chữ canh trái, cạnh ảnh banner, có các link layout |
| Dải 3 cột tính năng icon tròn | Không có |
| Font Inter/Geist | Không. Be Vietnam Pro và JetBrains Mono |

Các điểm khác của mục 10 đều khớp (chuyển động 150ms, ô lưới dính nhau), trừ N9. Copy sai nội dung: N6, N7.

## Khác (ghi chú)

- **Quên mật khẩu có thể lộ email qua thời gian phản hồi:** email có tài khoản thì chờ gửi thư, không có thì trả lời ngay (`src/lib/auth/service.ts:188-223`). Form đăng ký vốn cũng báo email đã có tài khoản nên hậu quả nhỏ. Chỉ đọc code, chưa đo.
- **Link đặt lại mật khẩu nằm nguyên trong `outbox_emails`:** ai đọc được DB thì dùng được trong 30 phút.
- **Giá quá lớn làm lỗi khi đặt:** biến thể 1.000.000.000₫ mua 10 chiếc thì MySQL từ chối cột `subtotal`. Đã tái hiện; không có dữ liệu sai, phi thực tế.
- **Hàng trả vì lỗi cũng cộng lại vào kho bán:** đúng chữ PLAN, nhưng shop nên biết để trừ tay.

## 3 vấn đề đáng sửa nhất

1. **V2 (sửa cùng V3):** thư lỗi không gửi lại, và SMTP treo làm nghẽn DB. Cùng một file; khách mất thông tin đơn mà shop không biết.
2. **V1:** đơn VNPay quá hạn giữ kho dù admin đang mở. Sửa ít, và khớp lại với PLAN 6.11.
3. **V4:** giới hạn đăng nhập bị vượt bằng request song song. Nên sửa trước khi mở web ra ngoài.
