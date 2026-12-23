# KeyHaus

Cửa hàng online bán bàn phím cơ, switch, keycap, kê tay, lót chuột. Có trang bán hàng, tài khoản khách và trang quản trị trong cùng một ứng dụng Next.js. Giao diện tiếng Việt, tiền là số nguyên VND.

Thương hiệu, sản phẩm, khách hàng và đơn hàng trong dữ liệu mẫu đều là hư cấu.

|                                                     |                                                                       |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| ![Trang chủ](docs/screenshots/trang-chu.webp)       | ![Trang sản phẩm Ferrum Labs F75 Pro](docs/screenshots/san-pham.webp) |
| ![Trang thanh toán](docs/screenshots/checkout.webp) | ![Tổng quan của trang quản trị](docs/screenshots/dashboard.webp)      |

**Khách:** tìm kiếm có gợi ý, lọc theo giá, thương hiệu và thông số, so sánh 3 sản phẩm, yêu thích, báo khi có hàng, giỏ hàng trước và sau đăng nhập, mã giảm giá, điểm thưởng, thanh toán COD hoặc VNPay, theo dõi đơn, hủy đơn, đổi trả, đánh giá, hỏi đáp, chế độ sáng và tối.

**Quản trị:** doanh thu, đơn hàng, đổi trả, kho, sản phẩm và biến thể, danh mục, thương hiệu, coupon, flash sale, banner, người dùng, duyệt đánh giá và câu hỏi, nhật ký, nhập sản phẩm từ CSV, xuất đơn ra CSV.

**Công nghệ:** Next.js 16.5 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, MySQL 8 với Drizzle ORM, Zod, Vitest, Playwright.

## Cần có

- Node.js từ 22.12
- Docker (chạy MySQL 8.0 ở cổng 3306)
- Mạng khi build và khi chạy `npm run dev` lần đầu: Next.js tải font Be Vietnam Pro và JetBrains Mono từ Google rồi giữ lại trong bản build

## Chạy thử

```bash
cp .env.example .env
docker compose up -d --wait
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Mở <http://localhost:3000>. Giá trị trong `.env.example` chạy được ngay, không cần sửa gì.

Chạy bản production trên máy mình:

```bash
npm run build
npm run start
```

Muốn làm lại dữ liệu mẫu từ đầu: `npm run db:reset`. Lệnh này xóa mọi bảng trong database ở `DATABASE_URL`, và chỉ chịu chạy khi tên database là `keyhaus` hoặc bắt đầu bằng `keyhaus_`, ngoài môi trường production. Flash sale của dữ liệu mẫu kết thúc 6 giờ sau lúc seed, hết giờ thì chạy lại lệnh này. Trang bán hàng giữ cache 5 phút: nếu `npm run start` đang chạy thì khởi động lại sau khi reset.

## Tài khoản và mã giảm giá để thử

Mật khẩu chung: `KeyHaus@123`

| Email                  | Vai trò       | Có gì                                                            |
| ---------------------- | ------------- | ---------------------------------------------------------------- |
| `admin@keyhaus.local`  | Quản trị viên | Mọi mục trong `/admin`                                           |
| `staff@keyhaus.local`  | Nhân viên     | Đơn hàng, đổi trả, kho, đánh giá, hỏi đáp                        |
| `khach@keyhaus.local`  | Khách         | 2 địa chỉ, 350 điểm, 5 đơn, một yêu cầu đổi trả, giỏ có sẵn hàng |
| `khach2@keyhaus.local` | Khách         | Chưa có gì: xem các trang trống                                  |

| Mã         | Tác dụng                                                                         |
| ---------- | -------------------------------------------------------------------------------- |
| `CHAOBAN`  | Giảm 10%, tối đa 100.000₫, đơn từ 500.000₫, không tính hàng flash sale           |
| `GIAM50K`  | Giảm 50.000₫, đơn từ 800.000₫, không tính hàng flash sale                        |
| `FREESHIP` | Miễn phí giao hàng, mỗi tài khoản 3 lần, không trừ lượt khi đơn đã được miễn phí |
| `HETHAN`   | Đã hết hạn, để xem báo lỗi                                                       |
| `HETLUOT`  | Đã hết lượt, để xem báo lỗi                                                      |

Các tài khoản này chỉ dành cho máy của bạn. Đừng seed vào database của cửa hàng thật.

## Thanh toán VNPay

**Giả lập (mặc định).** Khi `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` để trống, chọn VNPay ở trang thanh toán sẽ mở một trang thay cho cổng VNPay, có hai nút "Thanh toán thành công" và "Thất bại". Không có tiền thật. Server in cảnh báo lúc khởi động để không ai mở bán nhầm ở chế độ này.

**Sandbox của VNPay.**

1. Đăng ký tài khoản merchant thử ở <https://sandbox.vnpayment.vn/devreg/>. VNPay gửi mã website (`vnp_TmnCode`) và chuỗi bí mật (`vnp_HashSecret`) qua email.
2. Điền vào `.env`: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`. Giữ nguyên `VNPAY_URL` của sandbox. Khởi động lại app.
3. Đơn chỉ được tính là đã trả tiền khi server VNPay gọi vào IPN, không phải khi khách quay lại trang. VNPay không gọi được vào `localhost`, nên cần một địa chỉ công khai (tên miền thật hoặc một tunnel), đặt nó làm `APP_URL`, build lại, rồi khai IPN URL với VNPay là `https://<địa-chỉ>/api/payments/vnpay/ipn`.

Phần ký, xác thực chữ ký, IPN gọi lại nhiều lần và sai số tiền đã có test với dữ liệu mẫu. Dự án chưa được chạy thử với tài khoản sandbox thật.

## Email

Khi `SMTP_HOST` để trống, thư không gửi đi đâu mà nằm trong bảng `outbox_emails`. Chạy `npm run dev` rồi mở <http://localhost:3000/dev/mailbox> để đọc: thư đặt lại mật khẩu, xác nhận đơn, giao hàng, hủy đơn, đổi trả, báo có hàng. Trang này trả 404 ở bản production.

Điền `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` để gửi thật. Thư đi sau khi trang đã trả lời, nên máy chủ thư chậm không làm khách phải chờ.

Máy chủ thư không nhận được lúc đó thì thư ở lại trong bảng, `npm run jobs` thử lại tối đa 8 lần trong khoảng 22 tiếng. Địa chỉ bị từ chối hẳn thì không thử lại. Trang tổng quan của admin báo khi có thư hỏng hoặc kẹt quá 1 tiếng.

## Đưa lên server thật

- **Cron cho `npm run jobs`**, mỗi phút tới vài phút. Lệnh này hủy đơn VNPay quá 15 phút chưa trả tiền (trả hàng về kho, trả lượt mã và điểm), chốt đơn đã giao đủ 7 ngày và gửi lại các thư chưa đi được tới lượt thử, rồi in số thư đã gửi, còn chờ và hỏng hẳn. Chạy chồng lên nhau cũng không sao. Ví dụ:

  ```cron
  */2 * * * * cd /srv/keyhaus && npm run jobs >> /var/log/keyhaus-jobs.log 2>&1
  ```

- **Thư mục upload.** Ảnh admin tải lên nằm ở `UPLOAD_DIR` (mặc định `storage/uploads`). Thư mục này phải ghi được, phải giữ lại giữa các lần triển khai và nên được sao lưu cùng database.
- **HTTPS.** Đặt `APP_URL` là địa chỉ `https://` rồi mới build. Khi đó app gửi thêm HSTS. Cookie đăng nhập có cờ `Secure` ở bản production, nên mở bản production bằng `http://` qua địa chỉ khác `localhost` sẽ không đăng nhập được.
- **Reverse proxy.** Giới hạn đăng nhập sai theo IP lấy phần tử cuối của `X-Forwarded-For`, nên phía trước app cần có proxy tự ghi header này.
- **Build lại** sau khi đổi `APP_URL`, `VNPAY_URL` hoặc `UPLOAD_MAX_MB`: ba giá trị này đi vào header và giới hạn dung lượng được chốt lúc build.
- **Cài đủ devDependencies** (`npm install`, không thêm `--omit=dev`): `npm run build`, `npm run db:migrate` và `npm run jobs` dùng công cụ nằm trong đó.
- Database thật chỉ cần `npm run db:migrate`. Tài khoản đầu tiên đăng ký ở trang web là khách; nâng lên quản trị viên bằng SQL: `UPDATE users SET role = 'admin' WHERE email = '...'`.

Mọi biến môi trường được giải thích trong `.env.example`.

## Lệnh

| Lệnh                                    | Việc                                                         |
| --------------------------------------- | ------------------------------------------------------------ |
| `npm run dev`                           | Chạy bản phát triển                                          |
| `npm run build`, `npm run start`        | Build và chạy bản production                                 |
| `npm run check`                         | Kiểm tra kiểu, lint, unit test                               |
| `npm run test`                          | Unit test: logic thuần, không cần database                   |
| `npm run test:int`                      | Integration test trên database `keyhaus_test`, khoảng 4 phút |
| `npm run test:e2e`                      | Playwright trên bản production, khoảng 3 phút                |
| `npm run db:migrate`                    | Áp dụng migration trong `drizzle/`                           |
| `npm run db:generate`                   | Tạo migration mới từ schema                                  |
| `npm run db:seed`, `npm run db:reset`   | Nạp dữ liệu mẫu, làm lại từ đầu                              |
| `npm run db:studio`                     | Xem database bằng Drizzle Studio                             |
| `npm run db:import-wards -- <file.csv>` | Nạp danh sách xã, phường để gợi ý khi nhập địa chỉ           |
| `npm run jobs`                          | Việc định kỳ, xem phần trên                                  |
| `npm run format`                        | Prettier                                                     |

Độ phủ test của phần logic:

```bash
npx vitest run --project unit --coverage --coverage.include='src/lib/domain/**'
```

Lần đầu chạy `npm run test:e2e` cần tải trình duyệt: `npx playwright install chromium`. Phần còn lại lệnh này tự làm: tạo database `keyhaus_e2e` nếu chưa có, xóa và nạp lại dữ liệu mẫu trong đó, build vào `.next-e2e`, mở app ở cổng 3210, chạy test rồi tắt app. Dữ liệu của `npm run dev` và bản build của `npm run start` không bị đụng tới. Cổng 3210 đang có chương trình khác dùng thì đặt `E2E_PORT`.

## Cấu trúc thư mục

```text
drizzle/              migration SQL
docker/               script tạo database cho integration test và E2E
public/seed/          ảnh SVG do script seed vẽ ra
scripts/              seed, reset, jobs, nhập xã phường
storage/uploads/      ảnh admin tải lên, không nằm trong git
src/
  app/(shop)/         trang bán hàng, giỏ, thanh toán, tài khoản
  app/(auth)/         đăng nhập, đăng ký, quên mật khẩu
  app/admin/          trang quản trị
  app/api/            gợi ý tìm kiếm, ảnh upload, IPN VNPay, xuất CSV
  app/dev/            hộp thư và thư viện giao diện, chỉ có ở bản dev
  components/         giao diện, chia theo mảng; ui/ là phần dùng chung
  lib/domain/         luật nghiệp vụ thuần: tiền, coupon, điểm, kho, trạng thái đơn
  lib/actions/        Server Action: kiểm tra đầu vào, quyền, rồi gọi logic
  lib/data/           đọc dữ liệu, cache, DTO cho giao diện
  lib/orders/         đặt đơn, hủy, thanh toán, mỗi việc một transaction
  lib/db/             schema, kết nối, transaction
  proxy.ts            chuyển hướng sớm khi chưa đăng nhập
tests/                unit, integration, e2e
```

## Luồng đặt hàng

```text
Trang thanh toán
  địa chỉ, mã giảm giá, điểm -> server tính tổng tiền -> hiện cho khách
        |
        | bấm "Đặt hàng": gửi mã chống trùng + dấu vân của trang đã xem
        v
Một transaction (src/lib/orders/placement.ts)
  1. Khóa tài khoản. Mã chống trùng đã có đơn thì trả lại chính đơn đó.
  2. Khóa biến thể, đọc lại giá, tồn kho, flash sale, coupon, điểm.
  3. Tính lại tổng bằng computeOrderTotals.
     Khác với trang khách đã xem -> dừng, hiện tổng mới, chưa đặt gì.
  4. Trừ kho, suất flash sale, lượt coupon, điểm.
     Thiếu bất cứ thứ gì -> hủy cả transaction.
  5. Ghi đơn, dòng hàng, lịch sử đơn, lịch sử kho, sổ điểm, xóa giỏ.
        |
        +-- COD ----> pending, thư xác nhận
        |
        +-- VNPay --> pending_payment, giữ hàng 15 phút
                        | IPN báo đủ tiền --> pending, thư xác nhận
                        | thất bại, quá hạn -> cancelled, trả lại mọi thứ

pending -> confirmed -> shipping -> delivered -> completed (sau 7 ngày)
                                        |
                                        +-- cộng điểm, mở đánh giá và đổi trả
```

Trình duyệt không bao giờ gửi số tiền. Mọi lần đổi kho ghi vào `inventory_movements`, mọi lần đổi điểm ghi vào `point_ledger`, mọi thao tác quản trị ghi vào `audit_logs`, trong cùng transaction với thay đổi đó.

## Hạn chế đã biết

- Chưa chạy với tài khoản VNPay thật. Hoàn tiền làm tay ở trang của VNPay, rồi đánh dấu trong trang quản trị.
- Chưa nối với hãng vận chuyển: phí ship tính theo vùng và cân nặng, mã vận đơn do nhân viên nhập.
- Bảng xã, phường để trống. Khách tự gõ, hoặc bạn nạp file bằng `npm run db:import-wards`.
- Thư hỏng hẳn không có nút gửi lại. Trường hợp hiếm (mất điện đúng lúc máy chủ thư vừa nhận) khách có thể nhận một thư hai lần.
- Thay đổi từ `npm run jobs` hoặc sửa thẳng trong database hiện ngoài cửa hàng trễ tối đa 5 phút, vì trang được cache.
- Cache nằm trong từng tiến trình. Chạy nhiều máy thì cần cache dùng chung và ổ upload dùng chung.
- Ảnh đã tải lên rồi bỏ không dùng vẫn nằm lại trong thư mục upload.
- Content Security Policy cho phép script inline, vì trang được dựng sẵn không gắn được nonce. Lý do ghi trong `DECISIONS.md`.
- Trang của tài khoản và trang quản trị trả HTTP 200 kèm nội dung "không có trang này" khi mở đơn hàng của người khác hoặc không đủ quyền, vì trang đã bắt đầu gửi đi trước khi kiểm tra xong.
- Một ngôn ngữ, một loại tiền. Hóa đơn in từ trang đơn hàng không thay cho hóa đơn giá trị gia tăng.

Bản thiết kế ở `PLAN.md`, các quyết định khác với thiết kế ở `DECISIONS.md`.
