# Báo cáo tổng

**Kết luận: xong đủ Phase 0 đến 10, mọi cổng kiểm tra xanh, chạy được theo README. Các lỗi tìm thấy ở bước soát cuối đã sửa hết. Trước khi bán thật còn phải thử VNPay và SMTP thật.**

## Bảng phase

Giờ Việt Nam. Thời gian gồm cả những lúc tạm dừng theo yêu cầu.

| Phase               | Trạng thái | Bắt đầu     | Xong        | Ghi chú                                         |
| ------------------- | ---------- | ----------- | ----------- | ----------------------------------------------- |
| 0 Khởi tạo          | xanh       | 12-19 00:42 | 12-19 00:53 | Next.js 16.5.3, MySQL 8.0 qua Docker            |
| 1 Database + seed   | xanh       | 12-19 00:53 | 12-19 14:20 | 33 bảng, dữ liệu mẫu hư cấu                     |
| 2 Thiết kế + layout | xanh       | 12-19 14:22 | 12-19 14:39 | Sáng và tối                                     |
| 3 Auth              | xanh       | 12-21 13:43 | 12-21 14:17 | Phiên đăng nhập lưu trong database              |
| 4 Catalog           | xanh       | 12-22 09:01 | 12-22 09:56 | Tìm kiếm, lọc, so sánh, flash sale              |
| 5 Giỏ hàng          | xanh       | 12-22 09:56 | 12-22 10:28 | Gộp giỏ khi đăng nhập                           |
| 6 Checkout + đơn    | xanh       | 12-22 10:28 | 12-23 21:04 | COD, VNPay giả lập khi thiếu khóa               |
| 7 Sau bán           | xanh       | 12-23 21:04 | 12-23 21:27 | Đánh giá, hỏi đáp, đổi trả, điểm                |
| 8 Admin             | xanh       | 12-23 21:27 | 12-23 23:10 | 20 trang quản trị, nhập và xuất CSV             |
| 9 Hoàn thiện        | xanh       | 12-23 23:10 | 12-23 23:55 | Header bảo mật, accessibility, README           |
| 10 Kiểm thử tổng    | xanh       | 12-23 23:55 | 12-24 00:50 | Unit 634, integration 404, E2E 19, đều đạt hết |

Sau Phase 10: soát cuối ra 4 lỗi vừa và 9 lỗi nhẹ, đã sửa hết ngày 24/12. Cổng sau khi sửa: unit 664, integration 447, E2E 19, đều đạt hết.

## Chạy thử ngay

Cần Node.js từ 22.12 và Docker.

```bash
cp .env.example .env
docker compose up -d --wait
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Đã cài từ trước thì chạy lại `npm run db:migrate`, vì phần sửa lỗi có 2 migration mới.

Mở <http://localhost:3000>. Mật khẩu chung: `KeyHaus@123`

| Email                  | Vai trò                          |
| ---------------------- | -------------------------------- |
| `admin@keyhaus.local`  | Quản trị viên                    |
| `staff@keyhaus.local`  | Nhân viên                        |
| `khach@keyhaus.local`  | Khách có sẵn đơn, điểm, giỏ hàng |
| `khach2@keyhaus.local` | Khách chưa có gì                 |

Mã giảm giá: `CHAOBAN`, `GIAM50K`, `FREESHIP`. Để xem báo lỗi: `HETHAN`, `HETLUOT`.

## 5 thứ nên bấm thử đầu tiên

1. Trang chủ, bật nền tối, rồi vào một sản phẩm flash sale và đổi switch, màu.
2. Chưa đăng nhập: thêm hàng vào giỏ, đăng nhập `khach@keyhaus.local`, xem giỏ được gộp.
3. Đặt một đơn với `CHAOBAN` và 100 điểm, rồi đọc thư xác nhận ở `/dev/mailbox`.
4. Đăng nhập admin: xác nhận đơn đó, giao với mã vận đơn, đánh dấu đã giao. Quay lại tài khoản khách xem diễn biến và điểm.
5. Admin sửa giá một biến thể, mở lại trang sản phẩm: giá mới hiện ngay. Xem dòng tương ứng trong Nhật ký.

## Cần người quyết

Không có việc nào bị kẹt giữa chừng (không có `BLOCKERS.md`). Trước khi bán thật cần:

1. **VNPay:** đăng ký tài khoản sandbox, điền khóa, chạy thử một lượt thanh toán có IPN thật.
2. **SMTP thật** để gửi thư. Hiện thư chỉ nằm trong database.
3. **Cron cho `npm run jobs`** trên server thật. Không có cron thì thư gửi lỗi không được thử lại.
4. Chưa thử trên điện thoại thật và với trình đọc màn hình thật.

## Khác PLAN

Đầy đủ kèm lý do ở `DECISIONS.md`. Những điểm đáng biết:

- Cần Node.js từ 22.12, không phải 20.9.
- Thêm vài màu chữ, vì màu nhấn và màu trạng thái trong PLAN chưa đủ tương phản khi làm chữ.
- Thêm cột: giá khách đã thấy trong giỏ, khóa chống đặt trùng, hai cột SEO, thông tin hoàn tiền.
- Hoàn tiền VNPay làm tay ở trang của VNPay, app chỉ đánh dấu.
- Doanh thu tính theo ngày nhận tiền, chưa trừ tiền hoàn của hàng trả.
- Không đủ quyền thì thấy trang "không có trang này" nhưng mã HTTP là 200, vì trang được gửi dần.
- CSP còn cho phép script inline, vì trang dựng sẵn không gắn được nonce.
- `main` trên GitHub được cập nhật khi người dùng yêu cầu, dù luật ban đầu là không push.

## 3 vấn đề nặng nhất trong REVIEW.md

Không có lỗi nghiêm trọng. Không tìm thấy đường nào làm sai tiền, bán lố kho hay xem dữ liệu của người khác. Ba vấn đề nặng nhất, **đều đã sửa**:

1. **Thư (V2, V3):** thư gửi lỗi giờ được thử lại, và máy chủ thư bị treo không còn làm web đứng.
2. **Đơn VNPay quá hạn (V1):** tự hủy và trả hàng về kho khi admin mở xem.
3. **Giới hạn đăng nhập (V4):** gửi nhiều request cùng lúc cũng chỉ thử được 5 mật khẩu sai.

## Làm tiếp

Việc còn lại là mục "Cần người quyết" ở trên. Mục "Khác (ghi chú)" trong `REVIEW.md` còn vài điểm nhỏ để biết, chưa cần sửa.
