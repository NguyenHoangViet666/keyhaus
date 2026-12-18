# NHIỆM VỤ QUA ĐÊM: XÂY KEYHAUS TỪ A ĐẾN Z

> Đọc hết phần "NHIỆM VỤ QUA ĐÊM" này trước khi làm bất cứ gì. Phần bên dưới dòng `# KeyHaus: Kế hoạch xây dựng web thương mại điện tử` là bản thiết kế chi tiết (gọi tắt là PLAN).

## Bối cảnh

Người dùng đã đi ngủ. **Sáng mai họ mới đọc kết quả.** Suốt đêm không ai trả lời câu hỏi, không ai bấm duyệt gì cả. Bạn là **orchestrator**: điều phối toàn bộ 11 phase (0 → 10) của PLAN, tự kiểm tra, tự sửa, và để lại báo cáo rõ ràng.

## Luật không người trông (áp dụng cho bạn VÀ mọi subagent)

1. **Không hỏi.** Không dùng AskUserQuestion. Chỗ PLAN chưa nói rõ: chọn phương án đơn giản và an toàn hơn, ghi một mục vào `DECISIONS.md`, làm tiếp.
2. **Không loay hoay.** Một việc thử 3 lần vẫn hỏng: ghi vào `BLOCKERS.md` (việc gì, đã thử gì, lỗi nguyên văn, file liên quan), để `TODO(blocked)` trong code, làm tiếp phần còn lại.
3. **Không gian lận để xanh:** không xoá/skip test, không nới assertion, không tắt rule lint, không `@ts-ignore`, không `any` vô cớ.
4. **Không làm thao tác dễ bị chặn hoặc không đảo ngược được**, vì không ai duyệt: không `git push`, không deploy, không `git reset --hard`, không `git clean`, không force gì cả, không `rm -rf` ngoài thư mục build/cache của project, không `curl | bash`, không đụng file ngoài thư mục project, không xoá volume Docker.
5. Cần chạy app để thử thì chạy nền rồi tắt. Không để lệnh treo ở foreground.
6. **File là trí nhớ.** Ngữ cảnh có thể bị nén giữa đêm. Mọi tiến độ phải nằm trong `PROGRESS.md`. Sau mỗi lần ngữ cảnh bị nén, hoặc khi không chắc đang ở đâu: đọc lại phần NHIỆM VỤ QUA ĐÊM trong `PLAN.md` và `PROGRESS.md` rồi đi tiếp.

## Bước 1: Chuẩn bị (bạn tự làm)

1. Thư mục hiện tại là root của project. Nếu chưa có `PLAN.md`: ghi **nguyên văn toàn bộ tin nhắn này** (cả phần NHIỆM VỤ QUA ĐÊM lẫn PLAN) vào `PLAN.md`. Subagent sẽ đọc file này.
2. Kiểm tra môi trường, ghi kết quả vào đầu `PROGRESS.md`: `node -v` (cần ≥ 20.9), `npm -v`, `git --version`, `docker info`, `docker compose version`.
3. `git init` nếu chưa có repo. Tạo `.gitignore` có `node_modules/`, `.next/`, `.env`, `storage/uploads/*`, `!storage/uploads/.gitkeep`, `*.zip`. Commit `PLAN.md`.
4. Tạo `PROGRESS.md` với bảng:

   | Phase | Trạng thái | Bắt đầu | Xong | Cổng kiểm tra | Ghi chú |
   |---|---|---|---|---|---|

   Trạng thái dùng: `chưa làm`, `đang làm`, `xanh`, `đỏ`, `bỏ qua`.

**Nếu Docker không chạy được** (không có MySQL): không dừng cả đêm. Làm Phase 0, Phase 2, và phần `src/lib/domain/*` + unit test của Phase 5 (những thứ không cần DB). Đánh dấu các phase còn lại `bỏ qua` với lý do "không có MySQL", rồi nhảy tới Bước 3.

## Bước 2: Vòng lặp từng phase (0 → 10)

Với mỗi phase N, theo đúng thứ tự:

**2.1 Giao việc cho subagent.** Dùng một **subagent mới** (Agent tool, loại general-purpose, chạy foreground, chờ nó xong) cho mỗi phase, để ngữ cảnh của bạn luôn gọn. Bạn **không** tự viết code tính năng trong ngữ cảnh chính. Prompt giao việc:

```
Bạn làm Phase <N> của dự án KeyHaus. Bản thiết kế ở PLAN.md (thư mục hiện tại).
Đọc trước: phần "NHIỆM VỤ QUA ĐÊM" (luật không người trông, bắt buộc tuân thủ),
mục 9 phần Phase <N>, các mục PLAN liên quan (schema mục 5, luật nghiệp vụ mục 6,
thiết kế mục 10, quy tắc Next 16 mục 2.2), và PROGRESS.md, DECISIONS.md, BLOCKERS.md nếu có.
Khi đã cài Next.js: đọc docs trong node_modules/next/dist/docs/ trước khi đụng routing/caching/proxy.
Logic tiền, kho, điểm, coupon, trạng thái đơn nằm trong src/lib/domain và có test trước khi nối UI.
Mọi Server Action: zod -> requireUser/requireRole -> logic -> audit (nếu admin) -> updateTag.
Xong thì: chạy npm run check đến khi xanh, đối chiếu từng mục DoD của Phase <N>,
commit theo Conventional Commits, rồi trả lời tôi đúng 3 phần:
(1) đã làm gì, (2) DoD: từng mục đạt/chưa đạt kèm bằng chứng, (3) những gì ghi vào BLOCKERS/DECISIONS.
Không làm sang phase khác. Không hỏi lại, không ai trả lời đâu.
```

Riêng **Phase 0** thêm vào prompt: "Thư mục đã có PLAN.md, PROGRESS.md và repo git. create-next-app có thể từ chối thư mục không trống: scaffold vào thư mục tạm với cờ `--disable-git`, chuyển file sang đây (gộp `.gitignore`, không ghi đè PLAN.md/PROGRESS.md), xoá thư mục tạm. Có docker-compose.yml rồi thì chạy `docker compose up -d --wait`."

**2.2 Tự chạy cổng kiểm tra.** Không tin lời subagent. Bạn tự chạy (trước đó `docker compose up -d --wait` nếu đã có compose file):

| Từ phase | Lệnh phải xanh |
|---|---|
| 0 | `npm run check` |
| 1 | + `npm run test:int` |
| 2 | + `npm run build` |
| 10 | + `npm run test:e2e` (nếu Playwright cài được trình duyệt; không cài được thì ghi BLOCKERS và không tính là đỏ) |

**2.3 Đỏ thì sửa.** Giao một subagent mới đi sửa, đưa nó **lỗi nguyên văn** (đoạn cuối output của lệnh hỏng) và nhắc luật số 3. Chạy lại cổng. Tối đa **2 vòng sửa**.

**2.4 Chốt phase.**
- Xanh: `git add -A && git commit` (nếu còn thay đổi), `git tag phase-<N>`, cập nhật dòng của phase trong `PROGRESS.md`, sang phase sau.
- Vẫn đỏ sau 2 vòng: commit trạng thái hiện tại, `git tag phase-<N>-red`, ghi rõ vào `PROGRESS.md` và `BLOCKERS.md`. **Không làm phase sau** (đừng xây trên nền hỏng), nhảy tới Bước 3.

## Bước 3: Kết thúc (luôn làm, kể cả khi dừng sớm)

1. **Soát cuối:** giao một subagent mới chạy prompt ở PLAN mục 17.4 (chỉ đọc, không sửa), lưu kết quả vào `REVIEW.md`.
2. **Đóng gói:** `git archive --format=zip -o keyhaus-$(date +%Y%m%d).zip HEAD` (file zip nằm trong `.gitignore`).
3. **Viết `OVERNIGHT_REPORT.md`** bằng tiếng Việt, ngắn gọn, người đọc vừa ngủ dậy:
   - Một dòng kết luận: xong tới phase mấy, chạy được chưa
   - Bảng phase: trạng thái, thời gian, ghi chú
   - Cách chạy thử ngay (copy từ README), tài khoản demo, mã coupon demo
   - 5 thứ nên bấm thử đầu tiên để kiểm tra bằng mắt
   - Blockers cần người quyết, xếp theo mức quan trọng
   - Các quyết định lệch PLAN (tóm tắt từ DECISIONS.md)
   - 3 vấn đề nghiêm trọng nhất trong REVIEW.md
   - Lệnh để chạy tiếp nếu chưa xong: dán lại file này vào Claude Code, nó sẽ đọc PROGRESS.md và làm tiếp từ phase dở
4. Commit lần cuối. Kết thúc phiên với đúng nội dung một dòng kết luận ở trên.

## Nếu đây không phải lần chạy đầu

Nếu đã có `PROGRESS.md`: **không làm lại từ đầu.** Đọc nó, kiểm tra `git log` và `git tag`, chạy lại cổng kiểm tra của phase xanh gần nhất để chắc nền còn tốt, rồi tiếp tục từ phase đầu tiên chưa `xanh`. Ghi thêm mục mới vào `OVERNIGHT_REPORT.md` thay vì ghi đè.

---

# KeyHaus: Kế hoạch xây dựng web thương mại điện tử

> File này là bản thiết kế + kế hoạch thực thi cho Claude Code.
> Đặt ở root repo với tên `PLAN.md`. Làm **theo từng phase**, xong phase nào commit phase đó, không nhảy cóc.
> Ngôn ngữ giao diện: **tiếng Việt**. Code, tên biến, tên bảng, commit message: **tiếng Anh**.

---

## 0. Cách dùng file này với Claude Code

**Chạy qua đêm:** làm theo phần NHIỆM VỤ QUA ĐÊM ở đầu file. Phần dưới đây là cách chạy tay từng phase nếu muốn tự trông.

1. Tạo repo trống, chép `PLAN.md` vào root.
2. Mở Claude Code ở root repo, paste prompt khởi động ở **mục 17.1**.
3. Mỗi phase dùng prompt ở **mục 17.2**, thay số phase.
4. Sau mỗi phase, tự review nhanh: chạy `npm run check` (typecheck + lint + test) và bấm thử luồng chính trên trình duyệt.
5. Phase nào Claude Code làm lệch kế hoạch thì bắt nó ghi lý do vào `DECISIONS.md` (mục 16).

Quy tắc vàng cho Claude Code:
- **Đọc docs Next.js trong `node_modules/next/dist/docs/` trước khi viết code liên quan routing/caching/proxy.** Next 16.x khác nhiều so với dữ liệu huấn luyện (xem mục 2.2). File `AGENTS.md` do `create-next-app` sinh ra cũng nói điều này, giữ nguyên file đó.
- Không tự thêm thư viện ngoài danh sách ở mục 2.1 nếu chưa ghi lý do vào `DECISIONS.md`.
- Mọi phép tính tiền đều nằm phía server, trong `src/lib/domain/*`, có unit test. Client chỉ hiển thị.
- Không đánh dấu task xong khi `npm run check` còn đỏ.

---

## 1. Tổng quan sản phẩm

**KeyHaus** là shop online bán bàn phím cơ và đồ setup bàn làm việc: bàn phím, switch, keycap, kê tay, lót chuột, cáp.

Lý do chọn mảng này: sản phẩm có **biến thể thật** (loại switch, màu, layout) và **thông số kỹ thuật để lọc** (layout 75%, kết nối không dây, hot-swap...), nên hệ thống phải xử lý được những bài toán TMĐT thật chứ không phải danh sách sản phẩm phẳng.

### 1.1 Vai trò người dùng

| Vai trò | Làm được gì |
|---|---|
| Khách (chưa đăng nhập) | Xem, tìm, lọc, so sánh, thêm vào giỏ (giỏ theo cookie), đăng ký nhận báo có hàng bằng email |
| Khách hàng (đã đăng nhập) | Mọi thứ ở trên + wishlist, checkout, sổ địa chỉ, lịch sử đơn, hủy đơn, mua lại, in hoá đơn, review, hỏi đáp, đổi/trả, điểm thưởng |
| Nhân viên (`staff`) | Vào admin: xử lý đơn, trả lời hỏi đáp, duyệt review, xử lý đổi/trả, nhập kho |
| Quản trị (`admin`) | Mọi thứ của staff + CRUD sản phẩm, coupon, banner, flash sale, quản lý user và phân quyền, xem audit log, import/export CSV |

### 1.2 Phạm vi tính năng (tóm tắt)

**Storefront:** trang chủ có banner + flash sale đếm ngược, danh mục, tìm kiếm có autocomplete, lọc theo giá/thương hiệu/thông số, sắp xếp, phân trang, trang sản phẩm có gallery + chọn biến thể + bảng thông số + review + hỏi đáp + sản phẩm liên quan, wishlist, so sánh tối đa 3 sản phẩm, sản phẩm vừa xem, báo khi có hàng, dark mode.

**Mua hàng:** giỏ hàng cho khách và người dùng (tự gộp giỏ khi đăng nhập), mã giảm giá, điểm thưởng, sổ địa chỉ theo 34 tỉnh/thành mới, phí ship theo vùng, thanh toán COD và VNPay (sandbox, có chế độ giả lập), trừ kho trong transaction, email xác nhận đơn.

**Tài khoản:** đăng ký, đăng nhập, đăng xuất, quên mật khẩu, đổi mật khẩu, hồ sơ, sổ địa chỉ, đơn hàng + timeline trạng thái + mã vận đơn, hủy đơn, mua lại, in hoá đơn, yêu cầu đổi/trả, lịch sử điểm.

**Admin:** dashboard (doanh thu, đơn, top sản phẩm, hàng sắp hết), sản phẩm + biến thể + ảnh, danh mục, thương hiệu, đơn hàng, coupon, banner, flash sale, user, review, hỏi đáp, đổi/trả, kho (nhập/xuất + lịch sử), audit log, import sản phẩm CSV, export đơn CSV.

**Ngoài phạm vi** (ghi rõ để Claude Code không tự làm): đa ngôn ngữ, đa tiền tệ, marketplace nhiều người bán, app mobile, chat realtime, tích hợp hãng vận chuyển thật (GHN/GHTK), danh sách xã/phường đầy đủ (xem 6.8).

---

## 2. Stack kỹ thuật

### 2.1 Danh sách thư viện

| Mảng | Chọn | Ghi chú |
|---|---|---|
| Framework | **Next.js 16.5.x** (App Router), React 19.3 | Tạo bằng `create-next-app@16.5.3` với `--ts --tailwind --eslint --app --src-dir --use-npm` |
| Ngôn ngữ | TypeScript `strict: true`, thêm `noUncheckedIndexedAccess: true` | |
| CSS | Tailwind CSS v4 (cấu hình bằng `@theme` trong CSS, không có `tailwind.config.js`) | |
| Database | **MySQL 8.0+**, charset `utf8mb4`, collation `utf8mb4_unicode_ci` | Chạy bằng `docker-compose.yml` |
| ORM | **Drizzle ORM** + driver `mysql2` + `drizzle-kit` cho migration | Không cần tải engine nhị phân, query gần SQL, type-safe. (Prisma 7 cũng dùng được nếu thích, nhưng phải đi qua driver adapter cho MySQL; chọn một, không trộn.) |
| Auth | **Tự viết** session lưu DB + cookie httpOnly, băm mật khẩu bằng `bcryptjs` | Auth.js v5 tới giờ vẫn là bản beta; tự viết thì kiểm soát được và hợp với Cache Components. Xem mục 7 |
| Validate | `zod` v4 | Dùng chung schema cho form client và Server Action |
| Form | Form action của React 19 (`useActionState`, `useFormStatus`, `useOptimistic`) | Không cần react-hook-form |
| Dark mode | `next-themes` | Tránh đọc cookie ở root layout (sẽ làm toàn bộ app thành dynamic) |
| Biểu đồ admin | `recharts` | |
| CSV | `papaparse` | |
| Ảnh | `sharp` (Next đã kéo sẵn) để resize sang WebP khi upload | |
| Email | `nodemailer`; môi trường dev ghi vào bảng `outbox_emails` + trang `/dev/mailbox` | |
| Font | `next/font/google`: **Be Vietnam Pro** (chữ chính), **JetBrains Mono** (giá, SKU, bảng thông số) | Cả hai hỗ trợ đủ dấu tiếng Việt |
| Icon | `lucide-react` | Dùng tiết chế, xem mục 10 |
| Test | `vitest` (unit + integration với MySQL), `@playwright/test` (e2e) | |
| Tiện ích | `server-only`, `clsx`, `tailwind-merge`, `date-fns` (+ locale `vi`), `nanoid` | |

### 2.2 Những điểm Next.js 16.5 khác kiến thức cũ (bắt buộc đọc)

`create-next-app` 16.5 sinh sẵn `next.config.ts` có `cacheComponents: true` và `partialPrefetching: true`. **Giữ nguyên hai cờ này** và tuân thủ quy tắc sau:

1. **Cache Components:** mọi đoạn đọc dữ liệu lúc request (DB không cache, `cookies()`, `headers()`, `searchParams`, `params` chưa có `generateStaticParams`) phải nằm **trong `<Suspense>`**. Nếu không sẽ lỗi build ("blocking route"). Đọc: `docs/app/getting-started/caching.md`, `docs/app/guides/authentication-with-cache-components.md`.
2. Dữ liệu catalog công khai (danh mục, sản phẩm, banner, flash sale) cache bằng directive `'use cache'` + `cacheLife(...)` + `cacheTag(...)`. Sau khi admin sửa thì gọi `updateTag(tag)` trong Server Action (chỉ gọi được trong Server Action), hoặc `revalidateTag(tag, { expire: 0 })` trong Route Handler.
3. Dữ liệu theo người dùng (giỏ, user hiện tại) đọc session bên trong component con nằm sau `<Suspense>`. Có thể dùng `'use cache: private'` cho `getCurrentUser()` theo đúng mẫu trong docs auth. **Không** `await` session ở top-level của layout.
4. `new Date()`, `Date.now()`, `Math.random()` trong Server Component ngoài vùng cache cũng bị tính là dữ liệu runtime. Gọi `await connection()` trước, hoặc đưa vào component nằm sau Suspense. Countdown flash sale render ở **client component**.
5. **`middleware.ts` đã đổi tên thành `proxy.ts`**, hàm export tên `proxy`. Proxy chỉ làm việc nhẹ: kiểm tra *có* cookie session để chuyển hướng sớm. Kiểm tra quyền thật vẫn làm ở Data Access Layer (mục 7.4).
6. `params` và `searchParams` là **Promise**, phải `await`.
7. `forbidden()` / `unauthorized()` vẫn là experimental, **không dùng**. Thiếu quyền thì `redirect('/login?next=...')` hoặc `notFound()`.
8. Route admin quá động có thể tạm `export const instant = false` (theo docs) nếu validation instant navigation kêu, nhưng phải ghi lại trong `DECISIONS.md`.
9. GET Route Handler cũng theo mô hình prerender khi bật Cache Components. Route trả dữ liệu động (autocomplete, VNPay IPN) phải đọc `request`/`searchParams` hoặc gọi `connection()`.

Nếu Cache Components gây kẹt quá 2 lần ở cùng một chỗ, được phép tắt cả hai cờ và chuyển về mô hình cũ, nhưng phải ghi lý do vào `DECISIONS.md` và làm cho toàn app, không bật/tắt lẻ tẻ.

---

## 3. Quy ước code

### 3.1 Cấu trúc thư mục

```
keyhaus/
├─ PLAN.md, DECISIONS.md, README.md, AGENTS.md, CLAUDE.md
├─ docker-compose.yml
├─ drizzle.config.ts
├─ .env.example
├─ drizzle/                      # migration SQL sinh bởi drizzle-kit (commit vào git)
├─ storage/uploads/              # ảnh upload (gitignore, có .gitkeep)
├─ scripts/
│  ├─ seed.ts                    # seed dữ liệu demo
│  ├─ reset-db.ts                # drop + migrate + seed
│  └─ jobs.ts                    # job thủ công: hủy đơn quá hạn thanh toán, gửi báo có hàng
├─ tests/
│  ├─ unit/                      # vitest, không chạm DB
│  ├─ integration/               # vitest, chạy với DB keyhaus_test
│  └─ e2e/                       # playwright
└─ src/
   ├─ proxy.ts
   ├─ app/
   │  ├─ (shop)/                 # storefront, layout có header/footer
   │  │  ├─ page.tsx             # trang chủ
   │  │  ├─ c/[slug]/page.tsx    # danh mục
   │  │  ├─ p/[slug]/page.tsx    # chi tiết sản phẩm
   │  │  ├─ search/page.tsx
   │  │  ├─ brands/[slug]/page.tsx
   │  │  ├─ compare/page.tsx
   │  │  ├─ flash-sale/page.tsx
   │  │  ├─ cart/page.tsx
   │  │  ├─ checkout/page.tsx
   │  │  ├─ checkout/result/page.tsx
   │  │  └─ account/…            # xem mục 8
   │  ├─ (auth)/login, register, forgot-password, reset-password
   │  ├─ admin/…                 # layout riêng, sidebar
   │  ├─ api/
   │  │  ├─ search/suggest/route.ts
   │  │  ├─ payments/vnpay/ipn/route.ts
   │  │  ├─ uploads/[...path]/route.ts
   │  │  └─ admin/export/orders/route.ts
   │  ├─ dev/mailbox/page.tsx    # chỉ bật khi NODE_ENV !== 'production'
   │  ├─ sitemap.ts, robots.ts, not-found.tsx, error.tsx, global-error.tsx
   │  └─ layout.tsx, globals.css
   ├─ components/
   │  ├─ ui/                     # nút, input, select, dialog, toast, badge, table… tự viết
   │  ├─ shop/                   # ProductCard, VariantPicker, PriceTag, Countdown…
   │  └─ admin/
   ├─ lib/
   │  ├─ db/
   │  │  ├─ client.ts            # pool mysql2 + drizzle, singleton qua globalThis khi dev
   │  │  ├─ schema/*.ts          # chia file theo domain
   │  │  └─ tx.ts                # helper transaction
   │  ├─ auth/                   # session, password, dal.ts, rate-limit.ts
   │  ├─ domain/                 # LOGIC THUẦN, không import Next, có unit test
   │  │  ├─ money.ts
   │  │  ├─ pricing.ts
   │  │  ├─ coupon.ts
   │  │  ├─ points.ts
   │  │  ├─ shipping.ts
   │  │  ├─ order-status.ts
   │  │  ├─ returns.ts
   │  │  └─ text.ts              # bỏ dấu, slugify
   │  ├─ data/                   # hàm đọc dữ liệu (có 'use cache' khi phù hợp)
   │  ├─ actions/                # Server Actions, mỗi file một domain
   │  ├─ payments/vnpay.ts
   │  ├─ mail/                   # transport + template
   │  ├─ audit.ts
   │  ├─ geo/provinces.ts        # 34 tỉnh/thành + vùng
   │  └─ validation/*.ts         # zod schema
   └─ types/
```

### 3.2 Quy tắc

- **Tiền:** lưu và tính bằng số nguyên VND (`int unsigned` trong DB, `number` trong TS). Không dùng float, không lưu đơn vị nghìn. Format hiển thị bằng `Intl.NumberFormat('vi-VN')` + hậu tố `₫`. Làm tròn giảm giá phần trăm: **làm tròn xuống tới 1.000₫** (`Math.floor(x / 1000) * 1000`).
- **Thời gian:** DB lưu UTC (`datetime(3)`), hiển thị theo `Asia/Ho_Chi_Minh`. Mọi so sánh hạn dùng (coupon, flash sale, token) làm ở server theo UTC.
- **Server Action** luôn trả về kiểu thống nhất:
  ```ts
  type ActionResult<T = void> =
    | { ok: true; data: T; message?: string }
    | { ok: false; error: string; fieldErrors?: Record<string, string[]> }
  ```
  Validate input bằng zod ở dòng đầu, kiểm tra quyền ngay sau đó, ghi audit log nếu là thao tác admin.
- File nào chạm DB hoặc secret phải `import 'server-only'`.
- Không truyền object DB nguyên vẹn xuống client component. Map sang DTO tối thiểu (không lộ `password_hash`, `stock` chi tiết nếu không cần...).
- Lỗi hiển thị cho người dùng bằng tiếng Việt, ngắn, nói được bước tiếp theo ("Mã giảm giá đã hết lượt dùng", không phải "Error 400").
- Mã đơn công khai: `KH` + `yyMMdd` + 5 ký tự base32 không nhập nhằng (bỏ 0/O/1/I), ví dụ `KH261219-7XQ4M`. Không lộ ID tự tăng ra URL.
- Commit theo Conventional Commits: `feat(cart): merge guest cart on login`.

---

## 4. Biến môi trường (`.env.example`)

```bash
# Database
DATABASE_URL="mysql://keyhaus:keyhaus@localhost:3306/keyhaus"
DATABASE_URL_TEST="mysql://keyhaus:keyhaus@localhost:3306/keyhaus_test"

# App
APP_URL="http://localhost:3000"
SESSION_SECRET="đổi-thành-chuỗi-ngẫu-nhiên-ít-nhất-32-ký-tự"

# Kho hàng (dùng tính phí ship)
WAREHOUSE_PROVINCE_CODE="HY"     # Hưng Yên

# Email (bỏ trống = dev mailbox)
SMTP_HOST=""
SMTP_PORT="587"
SMTP_USER=""
SMTP_PASS=""
MAIL_FROM="KeyHaus <no-reply@keyhaus.local>"

# VNPay sandbox (bỏ trống = chế độ giả lập)
VNPAY_TMN_CODE=""
VNPAY_HASH_SECRET=""
VNPAY_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"

# Upload
UPLOAD_MAX_MB="2"
```

Đọc env qua `src/lib/env.ts` validate bằng zod, app crash sớm khi thiếu biến bắt buộc.

---

## 5. Thiết kế database

Mọi bảng: khoá chính `id bigint unsigned auto_increment`, có `created_at datetime(3) default now(3)` và `updated_at` (tự cập nhật) trừ bảng log. Tên bảng số nhiều, snake_case.

### 5.1 Người dùng và xác thực

**users**
| cột | kiểu | ghi chú |
|---|---|---|
| email | varchar(191) unique | lưu dạng lowercase |
| password_hash | varchar(100) | bcrypt cost 12 |
| full_name | varchar(120) | |
| phone | varchar(20) null | |
| role | enum('customer','staff','admin') default 'customer' | |
| points_balance | int unsigned default 0 | số dư cache, nguồn sự thật là `point_ledger` |
| email_verified_at | datetime null | (không bắt buộc xác minh để mua, chỉ hiển thị) |
| locked_at | datetime null | admin khoá tài khoản |
| last_login_at | datetime null | |

**sessions**: `id varchar(64)` (là SHA-256 của token, token gốc chỉ nằm trong cookie), `user_id`, `expires_at`, `ip varchar(45)`, `user_agent varchar(255)`. Index `user_id`, `expires_at`.

**password_reset_tokens**: `token_hash varchar(64) unique`, `user_id`, `expires_at` (30 phút), `used_at null`.

**login_attempts**: `email`, `ip`, `success bool`, `created_at`. Index `(email, created_at)`, `(ip, created_at)`. Dùng cho rate-limit (mục 7.3).

**addresses**: `user_id`, `recipient_name`, `phone`, `province_code char(4)`, `ward varchar(120)` (xã/phường, nhập tay), `street varchar(255)`, `is_default bool`. Mỗi user tối đa 10 địa chỉ, đúng 1 địa chỉ mặc định nếu có địa chỉ.

### 5.2 Catalog

**categories**: `parent_id null`, `name`, `slug unique`, `description`, `sort int`, `is_active`. Tối đa 2 cấp (ví dụ: Bàn phím → Bàn phím 75%).

**brands**: `name`, `slug unique`, `logo_url null`, `description`.

**products**
| cột | kiểu | ghi chú |
|---|---|---|
| slug | varchar(191) unique | |
| name | varchar(200) | |
| brand_id | fk brands | |
| category_id | fk categories | |
| short_description | varchar(300) | |
| description | text | markdown, render bằng renderer đơn giản + sanitize |
| specs | json | mảng `{group, label, value}` để hiển thị bảng thông số |
| status | enum('draft','active','archived') | storefront chỉ thấy `active` |
| search_text | text | tên + brand + category + giá trị thuộc tính, **đã bỏ dấu, lowercase**. Cập nhật mỗi khi lưu sản phẩm |
| min_price, max_price | int unsigned | cache từ biến thể đang bán, để sort/lọc nhanh |
| rating_avg | decimal(2,1) default 0 | cache |
| rating_count | int unsigned default 0 | |
| sold_count | int unsigned default 0 | tăng khi đơn `delivered` |
| published_at | datetime null | |

Index: `FULLTEXT(search_text)` (parser mặc định là đủ vì đã bỏ dấu), `(status, category_id)`, `(status, min_price)`, `(status, sold_count)`, `(status, published_at)`.

**product_attributes** (thuộc tính để lọc ở cấp sản phẩm): `product_id`, `attr_key varchar(40)`, `attr_value varchar(80)`. Unique `(product_id, attr_key, attr_value)`, index `(attr_key, attr_value)`.
Các `attr_key` dùng trong seed: `layout` (60%, 65%, 75%, TKL, Full), `connectivity` (Có dây, Bluetooth, 2.4GHz), `hotswap` (Có, Không), `switch_type` (Linear, Tactile, Clicky), `mount` (Gasket, Tray, Top), `material` (Nhôm, Nhựa, PBT, ABS), `size` (cho lót chuột: S, M, L, XL).

**variants**
| cột | kiểu | ghi chú |
|---|---|---|
| product_id | fk | |
| sku | varchar(64) unique | |
| name | varchar(120) | ví dụ "Gateron Yellow / Trắng" |
| options | json | `{"Switch":"Gateron Yellow","Màu":"Trắng"}` |
| price | int unsigned | giá bán |
| compare_at_price | int unsigned null | giá gạch ngang, phải > price nếu có |
| stock | int unsigned | **CHECK stock >= 0** |
| weight_g | int unsigned | |
| image_id | fk product_images null | ảnh riêng của biến thể |
| is_active | bool | |
| sort | int | |

**product_images**: `product_id`, `url`, `alt`, `width`, `height`, `sort`.

**inventory_movements**: `variant_id`, `delta int` (âm/dương), `reason enum('initial','restock','order','order_cancel','return','adjustment')`, `ref_type varchar(20) null`, `ref_id bigint null`, `note`, `actor_id null`, `stock_after int unsigned`, `created_at`. **Mọi thay đổi `variants.stock` đều phải ghi một dòng ở đây**, trong cùng transaction.

**stock_subscriptions** (báo có hàng): `variant_id`, `email`, `user_id null`, `notified_at null`. Unique `(variant_id, email)` khi `notified_at is null` (làm bằng cách kiểm tra trong code vì MySQL không có partial unique index).

### 5.3 Marketing

**banners**: `title`, `subtitle`, `image_url`, `link_url`, `placement enum('home_hero','home_strip')`, `sort`, `is_active`, `starts_at null`, `ends_at null`.

**flash_sales**: `name`, `starts_at`, `ends_at`, `is_active`. Không cho hai flash sale đang active chồng thời gian (validate ở action).

**flash_sale_items**: `flash_sale_id`, `variant_id`, `sale_price`, `quota int unsigned` (số suất), `sold int unsigned default 0`. Unique `(flash_sale_id, variant_id)`. **CHECK sold <= quota**.

**coupons**
| cột | kiểu | ghi chú |
|---|---|---|
| code | varchar(40) unique | lưu UPPERCASE |
| description | varchar(200) | |
| type | enum('percent','fixed','free_shipping') | |
| value | int unsigned | % (1–90) hoặc số tiền |
| max_discount | int unsigned null | trần cho loại percent |
| min_subtotal | int unsigned default 0 | |
| starts_at, ends_at | datetime | |
| usage_limit | int unsigned null | tổng lượt |
| per_user_limit | int unsigned default 1 | |
| used_count | int unsigned default 0 | |
| is_active | bool | |
| applies_to_flash_sale | bool default false | coupon có cộng dồn với hàng flash sale không |

**coupon_redemptions**: `coupon_id`, `user_id`, `order_id`, `discount_amount`, `created_at`, `reverted_at null` (khi đơn bị hủy).

### 5.4 Giỏ hàng

**carts**: `user_id null unique`, `guest_token varchar(64) null unique`, `updated_at`. Đúng một trong hai cột có giá trị.

**cart_items**: `cart_id`, `variant_id`, `quantity` (1–10 mỗi dòng), unique `(cart_id, variant_id)`.

**wishlist_items**: `user_id`, `product_id`, unique cặp.

### 5.5 Đơn hàng

**orders**
| cột | kiểu | ghi chú |
|---|---|---|
| code | varchar(20) unique | mã công khai |
| user_id | fk | |
| status | enum (xem 6.5) | |
| payment_method | enum('cod','vnpay') | |
| payment_status | enum('unpaid','paid','refunded','failed') | |
| paid_at | datetime null | |
| payment_expires_at | datetime null | chỉ cho vnpay: created + 15 phút |
| subtotal | int unsigned | tổng giá dòng hàng (đã áp flash sale) |
| discount_total | int unsigned | từ coupon |
| points_used | int unsigned | số điểm đã dùng |
| points_discount | int unsigned | tiền trừ từ điểm |
| shipping_fee | int unsigned | |
| total | int unsigned | |
| points_earned | int unsigned | điểm sẽ cộng khi giao thành công |
| coupon_code | varchar(40) null | snapshot |
| ship_name, ship_phone, ship_province_code, ship_province_name, ship_ward, ship_street | | **snapshot** địa chỉ lúc đặt |
| note | varchar(500) null | |
| tracking_code | varchar(40) null | admin nhập khi chuyển sang `shipping` |
| carrier | varchar(40) null | |
| cancelled_reason | varchar(255) null | |
| placed_at, confirmed_at, shipped_at, delivered_at, cancelled_at | datetime null | |

Index: `(user_id, placed_at)`, `(status, placed_at)`.

**order_items**: `order_id`, `variant_id`, `product_id`, **snapshot** `product_name`, `variant_name`, `sku`, `image_url`, `unit_price` (giá thực trả), `original_price`, `flash_sale_item_id null`, `quantity`, `line_total`.

**order_events** (timeline): `order_id`, `from_status null`, `to_status`, `note`, `actor_id null` (null = hệ thống/khách), `created_at`.

**payments**: `order_id`, `provider enum('vnpay','mock')`, `txn_ref varchar(64) unique`, `amount`, `status enum('pending','success','failed')`, `raw json` (payload trả về), `created_at`.

### 5.6 Sau bán

**reviews**: `product_id`, `user_id`, `order_id`, `rating tinyint` (1–5), `title varchar(120)`, `body text`, `status enum('published','hidden')` default published, `admin_reply text null`. Unique `(product_id, user_id)`.

**product_questions**: `product_id`, `user_id`, `question varchar(500)`, `answer text null`, `answered_by null`, `answered_at null`, `status enum('pending','published','hidden')`. Câu hỏi chỉ hiện công khai khi đã có trả lời.

**return_requests**: `order_id`, `user_id`, `code varchar(20) unique`, `reason enum('defective','wrong_item','not_as_described','changed_mind','other')`, `note text`, `status enum('requested','approved','rejected','received','refunded')`, `refund_amount int unsigned null`, `admin_note text null`, `resolved_by null`, `resolved_at null`.

**return_items**: `return_request_id`, `order_item_id`, `quantity`.

**point_ledger**: `user_id`, `delta int`, `reason enum('order_earned','order_redeemed','order_cancel_refund','order_cancel_revoke','return_revoke','admin_adjust')`, `order_id null`, `note`, `balance_after int unsigned`, `created_at`.

### 5.7 Hệ thống

**audit_logs**: `actor_id`, `action varchar(60)` (vd `product.update`, `order.status_change`), `entity_type`, `entity_id`, `changes json` (`{field: [old, new]}`), `ip`, `created_at`. Index `(entity_type, entity_id)`, `(actor_id, created_at)`.

**outbox_emails**: `to`, `subject`, `html`, `text`, `status enum('queued','sent','failed','dev')`, `error null`, `created_at`, `sent_at null`.

---

## 6. Luật nghiệp vụ (phần quan trọng nhất)

Tất cả nằm trong `src/lib/domain/*`, là **hàm thuần** (nhận dữ liệu, trả kết quả, không đụng DB), test đầy đủ.

### 6.1 Giá của một dòng hàng

Thứ tự ưu tiên khi tính `unit_price` cho một biến thể tại thời điểm `now`:

1. Nếu biến thể thuộc một flash sale **đang diễn ra** (`is_active`, `starts_at <= now < ends_at`) và `sold < quota` → giá = `sale_price`, gắn `flash_sale_item_id`.
   - Số lượng mua theo giá flash sale tối đa = `min(quota - sold, 2)` mỗi đơn. Phần vượt tính giá thường (tách thành 2 dòng `order_items`).
2. Ngược lại → `variants.price`.

Giá gạch ngang hiển thị: `compare_at_price` nếu có, còn khi đang flash sale thì là `variants.price`.

### 6.2 Tính tổng đơn (`pricing.ts`)

```
subtotal          = Σ line_total
coupon_discount   = theo 6.3, chỉ tính trên phần subtotal "được áp coupon"
after_coupon      = subtotal - coupon_discount
points_discount   = theo 6.4, tối đa 50% của after_coupon
shipping_fee      = theo 6.6 (coupon free_shipping thì = 0)
total             = after_coupon - points_discount + shipping_fee
```

Hàm `computeOrderTotals(input) → { lines, subtotal, couponDiscount, pointsUsed, pointsDiscount, shippingFee, total, pointsEarned, warnings[] }`. **Trang giỏ, trang checkout và hàm đặt hàng dùng chung hàm này.** Hàm đặt hàng phải tính lại từ đầu với dữ liệu đọc trong transaction, không tin số từ client.

### 6.3 Coupon (`coupon.ts`)

Kiểm tra theo thứ tự, trả lỗi đầu tiên gặp (thông báo tiếng Việt):
1. Không tồn tại hoặc `is_active = false` → "Mã giảm giá không tồn tại"
2. `now < starts_at` → "Mã chưa đến thời gian sử dụng"
3. `now >= ends_at` → "Mã đã hết hạn"
4. `usage_limit` đã đạt → "Mã đã hết lượt sử dụng"
5. User đã dùng ≥ `per_user_limit` (đếm `coupon_redemptions` chưa `reverted_at`) → "Bạn đã dùng mã này rồi"
6. Subtotal được áp < `min_subtotal` → "Đơn tối thiểu X₫ để dùng mã này" (kèm số tiền còn thiếu)

Subtotal được áp = subtotal trừ các dòng flash sale nếu `applies_to_flash_sale = false`.

Mức giảm:
- `percent`: `floor1000(eligible * value / 100)`, chặn bởi `max_discount`
- `fixed`: `min(value, eligible)`
- `free_shipping`: giảm 0 ở dòng hàng, nhưng `shipping_fee = 0`

Mỗi đơn chỉ 1 coupon. Khi đặt hàng: `UPDATE coupons SET used_count = used_count + 1 WHERE id = ? AND (usage_limit IS NULL OR used_count < usage_limit)`, nếu `affectedRows = 0` thì rollback và báo hết lượt. Khi hủy đơn: set `reverted_at` và giảm `used_count`.

### 6.4 Điểm thưởng (`points.ts`)

- **Tích:** `floor((after_coupon - points_discount) / 10_000)` điểm (không tính phí ship). Ghi vào `orders.points_earned` lúc đặt, **chỉ cộng vào ví khi đơn chuyển sang `delivered`**.
- **Dùng:** 1 điểm = 100₫. Dùng tối thiểu 50 điểm, theo bội số 10 điểm, tối đa 50% `after_coupon`. Trừ điểm ngay lúc đặt hàng (trong transaction, `UPDATE users SET points_balance = points_balance - ? WHERE id = ? AND points_balance >= ?`).
- **Hủy đơn:** hoàn lại điểm đã dùng (`order_cancel_refund`). Nếu đơn đã cộng điểm (không thể xảy ra vì chỉ hủy được trước khi giao, nhưng vẫn phòng thủ) thì thu hồi.
- **Đổi/trả hoàn tiền:** thu hồi điểm đã tích theo tỉ lệ tiền hoàn (`return_revoke`), không cho số dư âm (nếu không đủ thì về 0 và ghi chú).
- Mọi thay đổi: ghi `point_ledger` với `balance_after`, cùng transaction với cập nhật `users.points_balance`.

### 6.5 Trạng thái đơn hàng (`order-status.ts`)

```
pending_payment ──(thanh toán VNPay thành công)──▶ pending
pending_payment ──(hết 15 phút / thanh toán lỗi / khách hủy)──▶ cancelled
pending ──(admin xác nhận)──▶ confirmed
pending ──(khách hủy / admin hủy)──▶ cancelled
confirmed ──(admin giao vận chuyển, bắt buộc nhập tracking_code)──▶ shipping
confirmed ──(admin hủy, bắt buộc lý do)──▶ cancelled
shipping ──(admin xác nhận đã giao)──▶ delivered
shipping ──(giao thất bại, hàng hoàn về)──▶ cancelled
delivered ──(hết 7 ngày, hoặc admin chốt)──▶ completed
```

- Đơn COD tạo ra ở `pending`. Đơn VNPay tạo ra ở `pending_payment`.
- Hàm `canTransition(from, to, actorRole) → boolean` + bảng `ALLOWED_TRANSITIONS`. Server Action đổi trạng thái gọi hàm này trước, sai thì từ chối.
- Mỗi lần đổi: ghi `order_events`, set cột thời gian tương ứng, gửi email cho khách (xác nhận, đang giao kèm mã vận đơn, đã giao, đã hủy).
- **Hủy đơn** (bất kể ai hủy): hoàn kho (`inventory_movements.reason = 'order_cancel'`), hoàn suất flash sale (`sold -= qty`), hoàn coupon, hoàn điểm. Tất cả trong một transaction.
- **Giao thành công:** cộng `sold_count` sản phẩm, cộng điểm, mở quyền review.
- Đơn COD khi `delivered` thì `payment_status = 'paid'`.
- Chuyển `delivered → completed` không cần cron: khi đọc đơn, hoặc khi chạy `npm run jobs`, đơn `delivered` quá 7 ngày được chốt. Hết hạn đổi/trả cùng mốc này.

### 6.6 Phí vận chuyển (`shipping.ts`)

Mỗi tỉnh có `region`: `north`, `central`, `south` (khai báo trong `provinces.ts`). Kho ở `WAREHOUSE_PROVINCE_CODE`.

| Trường hợp | Phí cơ bản (đến 1kg) | Mỗi 500g tiếp theo |
|---|---|---|
| Cùng tỉnh với kho | 20.000₫ | 3.000₫ |
| Cùng miền | 30.000₫ | 5.000₫ |
| Khác miền | 40.000₫ | 7.000₫ |

- Trọng lượng = Σ `weight_g × quantity`, làm tròn lên theo bậc 500g.
- **Miễn phí ship** khi `after_coupon >= 1.000.000₫` (sau coupon, trước điểm).
- Chưa chọn địa chỉ thì hiển thị "Tính ở bước thanh toán".

### 6.7 Kho

- Đặt hàng: với mỗi dòng, `UPDATE variants SET stock = stock - :q WHERE id = :id AND stock >= :q AND is_active = 1`. `affectedRows = 0` → rollback cả đơn, báo cụ thể biến thể nào hết/thiếu hàng ("Chỉ còn 2 sản phẩm Gateron Yellow / Trắng").
- Flash sale: `UPDATE flash_sale_items SET sold = sold + :q WHERE id = :id AND sold + :q <= quota`, thất bại thì tính lại giá thường cho phần đó và **báo khách giá đã thay đổi**, không tự đặt.
- Thứ tự khoá: luôn cập nhật biến thể theo `variant_id` tăng dần để tránh deadlock.
- Đặt hàng có retry 1 lần khi MySQL báo deadlock (`ER_LOCK_DEADLOCK`).
- Admin nhập kho: chọn biến thể, nhập số lượng (+/-), lý do, ghi chú. Nếu stock đi từ 0 lên > 0 thì đẩy email cho `stock_subscriptions` chưa gửi (tạo bản ghi `outbox_emails`, đánh dấu `notified_at`).
- Cảnh báo hàng sắp hết: `stock <= 5` và biến thể đang bán.

### 6.8 Địa chỉ và 34 tỉnh/thành

Từ 1/7/2025 Việt Nam còn **34 đơn vị cấp tỉnh** và **bỏ cấp huyện** (chỉ còn tỉnh → xã/phường/đặc khu). Form địa chỉ có: tỉnh/thành (select), xã/phường (ô nhập tay), số nhà/đường.

`src/lib/geo/provinces.ts` gồm `code`, `name`, `region`. Danh sách:

- **6 thành phố trực thuộc TW:** Hà Nội, Huế, Hải Phòng, Đà Nẵng, TP. Hồ Chí Minh, Cần Thơ
- **28 tỉnh:** Lai Châu, Điện Biên, Sơn La, Lạng Sơn, Quảng Ninh, Thanh Hóa, Nghệ An, Hà Tĩnh, Cao Bằng, Tuyên Quang, Lào Cai, Thái Nguyên, Phú Thọ, Bắc Ninh, Hưng Yên, Ninh Bình, Quảng Trị, Quảng Ngãi, Gia Lai, Khánh Hòa, Lâm Đồng, Đắk Lắk, Đồng Nai, Tây Ninh, Vĩnh Long, Đồng Tháp, Cà Mau, An Giang

Phân miền: Bắc = từ Hà Tĩnh trở ra (gồm cả Thanh Hóa, Nghệ An, Hà Tĩnh); Trung = Huế, Quảng Trị, Đà Nẵng, Quảng Ngãi, Gia Lai, Khánh Hòa, Đắk Lắk, Lâm Đồng; Nam = còn lại. (Đây là quy ước tính ship của shop, không phải phân vùng hành chính.)

Danh sách xã/phường đầy đủ (hơn 3.300 đơn vị) **không** nhập tay. Để mở đường: tạo bảng `wards(province_code, name)` rỗng + script `scripts/import-wards.ts` đọc CSV nếu sau này có file. Khi bảng có dữ liệu thì form chuyển ô xã/phường sang combobox.

### 6.9 Review, hỏi đáp, đổi/trả

- **Review:** chỉ user có đơn `delivered`/`completed` chứa sản phẩm đó mới viết được, mỗi user một review/sản phẩm, sửa được trong 30 ngày. Lưu xong cập nhật `rating_avg`, `rating_count` (tính lại bằng aggregate, không cộng dồn tay). Admin ẩn/hiện, trả lời.
- **Hỏi đáp:** user đăng nhập mới hỏi được, tối đa 5 câu/ngày. Hiển thị công khai khi đã có trả lời. Admin trả lời → email cho người hỏi.
- **Đổi/trả:** chỉ đơn `delivered`, trong 7 ngày kể từ `delivered_at`. Chọn dòng hàng + số lượng (không vượt số đã mua trừ số đã yêu cầu trước đó), lý do, ghi chú. Admin: `approved` → `received` (hoàn kho, `reason = 'return'`) → `refunded` (nhập số tiền hoàn, thu hồi điểm). Hoặc `rejected` kèm lý do. Mỗi bước gửi email.

### 6.10 Giỏ hàng

- Khách chưa đăng nhập: cookie `kh_cart` (token ngẫu nhiên 32 byte, httpOnly, 30 ngày) → `carts.guest_token`.
- Đăng nhập: **gộp** giỏ khách vào giỏ user. Trùng biến thể thì cộng số lượng, chặn ở `min(10, stock)`. Xoá giỏ khách, xoá cookie.
- Mỗi lần mở giỏ: kiểm tra lại giá, tồn kho, trạng thái. Hiển thị cảnh báo theo dòng ("Giá đã thay đổi từ X thành Y", "Sản phẩm ngừng bán", "Chỉ còn N"). Không tự xoá dòng hàng, cho khách tự quyết.
- Icon giỏ ở header hiển thị số lượng, cập nhật bằng `useOptimistic`.

### 6.11 Thanh toán VNPay

`src/lib/payments/vnpay.ts`:
- `buildPaymentUrl({ txnRef, amount, orderInfo, ipAddr, returnUrl })`: sắp xếp tham số theo key, ký HMAC-SHA512 bằng `VNPAY_HASH_SECRET`, `vnp_Amount = amount * 100`, `vnp_CurrCode = VND`, `vnp_Locale = vn`, `vnp_ExpireDate` = +15 phút theo giờ GMT+7 định dạng `yyyyMMddHHmmss`.
- `verifyReturn(query)`: kiểm tra chữ ký, trả `{ valid, success, txnRef, amount }`.
- **IPN** (`/api/payments/vnpay/ipn`): xác thực chữ ký → tìm `payments` theo `txnRef` → kiểm tra số tiền khớp → idempotent (đã xử lý thì trả `RspCode 02`) → cập nhật đơn sang `pending`, `payment_status = paid`. Trả JSON đúng định dạng VNPay (`RspCode`, `Message`).
- Trang `/checkout/result` chỉ **hiển thị** kết quả theo trạng thái trong DB, không tự cập nhật đơn dựa trên query string (trừ chế độ giả lập).
- **Chế độ giả lập** (khi thiếu `VNPAY_TMN_CODE`): chuyển tới `/checkout/mock-vnpay?ref=...` có hai nút "Thanh toán thành công" / "Thất bại". Trang này chỉ tồn tại khi đang ở chế độ giả lập.
- Đơn `pending_payment` quá `payment_expires_at`: tự hủy khi có ai đọc đơn đó, hoặc khi chạy `npm run jobs`. Khách có nút "Thanh toán lại" khi đơn còn hạn.

### 6.12 Tìm kiếm

- `text.ts`: `normalize(s)` = lowercase + bỏ dấu tiếng Việt (NFD rồi bỏ dấu, `đ → d`) + gộp khoảng trắng.
- Tìm kiếm: `MATCH(search_text) AGAINST(:q IN BOOLEAN MODE)` với mỗi từ thêm `*` ở cuối; nếu ra 0 kết quả thì fallback sang `LIKE %q%`.
- Autocomplete `/api/search/suggest?q=`: tối thiểu 2 ký tự, trả tối đa 6 sản phẩm (tên, ảnh, giá thấp nhất, slug) + tối đa 3 danh mục khớp. Client debounce 200ms, hủy request cũ bằng `AbortController`, điều hướng được bằng phím mũi tên + Enter, Esc để đóng.
- Từ khoá không dấu vẫn ra kết quả có dấu ("ban phim" → "Bàn phím").

---

## 7. Xác thực và phân quyền

### 7.1 Session
- Đăng nhập thành công: sinh token 32 byte ngẫu nhiên (`crypto.randomBytes`), lưu `sha256(token)` vào `sessions.id`, set cookie `kh_session` = token gốc: `httpOnly`, `secure` khi production, `sameSite=lax`, `path=/`, hạn 30 ngày.
- Mỗi request đọc session: hash cookie → tra bảng → kiểm tra `expires_at`, user chưa bị khoá. Còn dưới 15 ngày thì gia hạn thêm 30 ngày (sliding).
- Đăng xuất: xoá dòng session + xoá cookie. Đổi mật khẩu: xoá **mọi** session khác của user.
- Đặt lại mật khẩu: token 32 byte, lưu hash, hạn 30 phút, dùng một lần. Thành công thì xoá mọi session.
- Trang quên mật khẩu **luôn** trả cùng một thông báo dù email có tồn tại hay không.

### 7.2 Mật khẩu
- Tối thiểu 8 ký tự, có chữ và số. Bcrypt cost 12.
- So sánh hash luôn chạy kể cả khi email không tồn tại (so với một hash giả) để tránh dò email qua thời gian phản hồi.

### 7.3 Rate-limit
- Đăng nhập: tối đa 5 lần sai / 15 phút / email, và 20 lần / 15 phút / IP. Quá thì báo "Thử lại sau X phút". Dựa trên bảng `login_attempts`.
- Quên mật khẩu: 3 lần / giờ / email.
- Hỏi đáp: 5 câu / ngày / user. Autocomplete: không giới hạn, nhưng giới hạn độ dài query 60 ký tự.

### 7.4 Data Access Layer (`src/lib/auth/dal.ts`)
```ts
getSession(): Promise<Session | null>
getCurrentUser(): Promise<UserDTO | null>
requireUser(nextPath?: string): Promise<UserDTO>          // không có → redirect /login?next=
requireRole(roles: Role[]): Promise<UserDTO>              // sai quyền → notFound()
```
- **Mọi** Server Action và Route Handler cần quyền đều gọi `requireUser`/`requireRole` ở đầu, kể cả khi trang đã được bảo vệ.
- `proxy.ts` chỉ chặn sớm: không có cookie `kh_session` mà vào `/account/*`, `/checkout`, `/admin/*` thì redirect `/login?next=...`.
- Kiểm tra quyền sở hữu: user chỉ xem/hủy/đổi trả **đơn của mình** (lọc `user_id` trong câu query, không lọc sau).

### 7.5 Phân quyền admin

| Chức năng | staff | admin |
|---|---|---|
| Dashboard, đơn hàng, đổi/trả, review, hỏi đáp, kho | ✓ | ✓ |
| Sản phẩm, danh mục, thương hiệu, import CSV | | ✓ |
| Coupon, banner, flash sale | | ✓ |
| User + đổi vai trò + khoá tài khoản | | ✓ |
| Audit log, export CSV | | ✓ |

Admin không tự hạ quyền chính mình, không khoá chính mình, hệ thống luôn còn ít nhất 1 admin.

---

## 8. Bản đồ trang

### 8.1 Storefront
| Đường dẫn | Nội dung |
|---|---|
| `/` | Hero banner, dải flash sale (đếm ngược, thanh suất còn lại), danh mục nổi bật, "Bán chạy", "Mới về", thương hiệu |
| `/c/[slug]` | Danh mục: bộ lọc (giá, thương hiệu, thuộc tính, còn hàng), sort (mới nhất, bán chạy, giá tăng/giảm, đánh giá), phân trang 24/trang. **Trạng thái lọc nằm trên URL** (`?brand=akko&layout=75%25&sort=price_asc&page=2`) |
| `/search?q=` | Như trang danh mục + highlight từ khoá |
| `/brands/[slug]` | Sản phẩm theo thương hiệu |
| `/p/[slug]` | Gallery (thumbnail, zoom khi hover, vuốt trên mobile), tên, rating, giá (đổi theo biến thể), chọn biến thể (option không khả dụng thì mờ + gạch), số lượng, thêm giỏ, mua ngay, wishlist, so sánh, "báo khi có hàng" nếu hết, bảng thông số (font mono), mô tả, review (lọc theo sao, phân trang), hỏi đáp, sản phẩm liên quan (cùng danh mục, khác sản phẩm), sản phẩm vừa xem. URL giữ biến thể đang chọn `?v=SKU` |
| `/flash-sale` | Toàn bộ sản phẩm flash sale đang chạy + sắp tới |
| `/compare?ids=` | Bảng so sánh tối đa 3 sản phẩm, highlight dòng khác nhau. Danh sách so sánh lưu `localStorage` |
| `/cart` | Giỏ hàng, sửa số lượng, xoá, cảnh báo theo dòng, nhập coupon, tạm tính |
| `/checkout` | Chọn/thêm địa chỉ, phương thức thanh toán, coupon, dùng điểm (slider/ô nhập), ghi chú, tóm tắt đơn, nút đặt hàng (chống bấm 2 lần) |
| `/checkout/result?code=` | Kết quả đặt hàng/thanh toán |

### 8.2 Tài khoản
`/account` (tổng quan: điểm, đơn gần đây), `/account/profile`, `/account/password`, `/account/addresses`, `/account/orders`, `/account/orders/[code]` (timeline, mã vận đơn, hủy, mua lại, đổi trả, review từng sản phẩm), `/account/orders/[code]/invoice` (trang in), `/account/returns`, `/account/wishlist`, `/account/points`.

### 8.3 Auth
`/login`, `/register`, `/forgot-password`, `/reset-password?token=`. Đăng nhập xong quay về `next` (chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/`, chặn open redirect).

### 8.4 Admin
`/admin` (dashboard), `/admin/orders`, `/admin/orders/[code]`, `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/products/import`, `/admin/categories`, `/admin/brands`, `/admin/inventory`, `/admin/coupons`, `/admin/banners`, `/admin/flash-sales`, `/admin/flash-sales/[id]`, `/admin/users`, `/admin/reviews`, `/admin/questions`, `/admin/returns`, `/admin/returns/[code]`, `/admin/audit-log`.

Mọi bảng admin: tìm kiếm, lọc theo trạng thái, phân trang phía server, trạng thái lọc trên URL.

---

## 9. Kế hoạch theo phase

Mỗi phase có **Định nghĩa xong (DoD)**. Chưa đạt DoD thì không sang phase sau.

### Phase 0: Khởi tạo
- [ ] `npx create-next-app@16.5.3 keyhaus --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`
- [ ] Giữ `AGENTS.md`. Tạo `CLAUDE.md` (mục 17.3), `DECISIONS.md`, `.env.example`, `src/lib/env.ts`
- [ ] Bật `noUncheckedIndexedAccess`. Thêm Prettier (+ plugin sắp class Tailwind)
- [ ] `docker-compose.yml`: MySQL 8.0, port 3306, volume, healthcheck, biến môi trường tạo user `keyhaus`, script init tạo thêm DB `keyhaus_test`
- [ ] Cài thư viện mục 2.1
- [ ] Scripts `package.json` (mục 14)
- [ ] Vitest config (2 project: `unit`, `integration`), Playwright config

**DoD:** `docker compose up -d` chạy được MySQL; `npm run dev` lên trang mặc định; `npm run check` xanh.

### Phase 1: Database + seed
- [ ] Schema Drizzle cho toàn bộ bảng mục 5, chia file theo domain
- [ ] `drizzle-kit generate` ra migration, commit thư mục `drizzle/`
- [ ] `src/lib/db/client.ts`: pool `mysql2` (`connectionLimit: 10`, `timezone: 'Z'`), singleton qua `globalThis` khi dev
- [ ] Helper `withTransaction(fn)` có retry khi deadlock
- [ ] `src/lib/geo/provinces.ts` (34 tỉnh + region)
- [ ] `src/lib/domain/text.ts` + test
- [ ] Seed (mục 11)
- [ ] `npm run db:reset` chạy trọn vẹn không lỗi

**DoD:** reset DB → seed xong; đếm được ≥ 40 sản phẩm active, ≥ 120 biến thể, 4 tài khoản demo; chạy lại seed không nhân đôi dữ liệu (seed idempotent hoặc reset trước).

### Phase 2: Hệ thống thiết kế + layout
- [ ] Token màu, font, spacing trong `globals.css` (mục 10), dark mode bằng `next-themes`
- [ ] Bộ component `ui/`: Button (primary/secondary/ghost/danger, size, loading), Input, Textarea, Select, Checkbox, Radio, Label + thông báo lỗi, Dialog (dùng `<dialog>` native), Drawer (giỏ mini/menu mobile), Toast, Badge, Tabs, Table, Pagination, Skeleton, EmptyState, PriceTag, Rating, QuantityInput
- [ ] Layout shop: header (logo chữ, menu danh mục, ô tìm kiếm, icon tài khoản/wishlist/giỏ), footer
- [ ] Trang `/dev/ui` liệt kê toàn bộ component để soát (chỉ dev)
- [ ] `not-found.tsx`, `error.tsx`, `global-error.tsx` có thiết kế riêng

**DoD:** `/dev/ui` hiển thị đủ component ở cả light/dark, mobile 375px không vỡ, focus ring thấy rõ khi tab bàn phím.

### Phase 3: Auth
- [ ] `lib/auth/*`: password, session, dal, rate-limit
- [ ] Trang + action: đăng ký, đăng nhập, đăng xuất, quên mật khẩu, đặt lại mật khẩu, đổi mật khẩu, hồ sơ
- [ ] Mailer: transport SMTP hoặc ghi `outbox_emails`; trang `/dev/mailbox`
- [ ] `proxy.ts` chặn sớm
- [ ] Header hiển thị trạng thái đăng nhập (sau Suspense)

**DoD:** test integration: đăng ký → đăng nhập → đăng xuất; sai 5 lần bị khoá tạm; quên mật khẩu → mail xuất hiện ở `/dev/mailbox` → đặt lại → session cũ bị huỷ; user `customer` vào `/admin` ra 404.

### Phase 4: Catalog storefront
- [ ] Hàm đọc dữ liệu có `'use cache'` + `cacheTag('catalog')`, `cacheTag('product:<id>')`, `cacheTag('home')`
- [ ] Trang chủ, danh mục, thương hiệu, tìm kiếm, chi tiết sản phẩm
- [ ] Bộ lọc + sort + phân trang theo URL
- [ ] Autocomplete
- [ ] Chọn biến thể (logic: chọn option nào thì disable option không còn tổ hợp hợp lệ)
- [ ] Vừa xem (`localStorage`, tối đa 12), so sánh (`localStorage`, tối đa 3, toast khi vượt)
- [ ] Wishlist (cần đăng nhập, chưa đăng nhập thì mở dialog mời đăng nhập)
- [ ] Báo khi có hàng (form email, user đăng nhập thì điền sẵn)
- [ ] Metadata động cho trang sản phẩm/danh mục, JSON-LD `Product` (giá, tồn, rating), `sitemap.ts`, `robots.ts`

**DoD:** tìm "ban phim" ra sản phẩm "Bàn phím…"; lọc 75% + Bluetooth + giá 1–3 triệu cho kết quả đúng (kiểm bằng integration test cho hàm query); chọn biến thể hết hàng thì nút đổi thành "Báo khi có hàng"; Lighthouse trang chủ (build production) Performance ≥ 85, Accessibility ≥ 95.

### Phase 5: Giỏ hàng
- [ ] `lib/domain/pricing.ts`, `coupon.ts`, `points.ts`, `shipping.ts` + **unit test đầy đủ** (mục 12.1)
- [ ] Giỏ khách (cookie) + giỏ user + gộp giỏ khi đăng nhập
- [ ] Trang giỏ + mini cart (drawer), cảnh báo theo dòng
- [ ] Áp coupon ở giỏ (lưu tạm vào cookie `kh_coupon`, validate lại ở checkout)

**DoD:** unit test domain xanh, coverage `src/lib/domain` ≥ 90%; thêm giỏ khi chưa đăng nhập → đăng nhập → giỏ còn nguyên và gộp đúng.

### Phase 6: Checkout + đơn hàng
- [ ] Sổ địa chỉ (CRUD, mặc định)
- [ ] Trang checkout + action `placeOrder` (transaction đầy đủ mục 6.7, idempotency key từ form để chống đặt trùng khi bấm 2 lần / mạng chập)
- [ ] VNPay + chế độ giả lập + IPN + trang kết quả
- [ ] Email xác nhận đơn (HTML đơn giản, có bảng hàng + tổng tiền)
- [ ] Trang đơn của tôi + chi tiết + timeline + hủy đơn + mua lại (thêm lại các biến thể còn bán vào giỏ, báo các món không thêm được)
- [ ] Trang in hoá đơn (`@media print`, ẩn header/footer, có mã đơn dạng chữ to)
- [ ] `scripts/jobs.ts`: hủy đơn quá hạn thanh toán, chốt đơn `delivered` quá 7 ngày, gửi email trong outbox

**DoD:** integration test: hai đơn đồng thời tranh 1 sản phẩm cuối cùng → đúng 1 đơn thành công, kho = 0, không âm; hủy đơn hoàn kho + coupon + điểm chính xác; IPN gửi 2 lần chỉ xử lý 1 lần; IPN sai chữ ký bị từ chối; số tiền IPN không khớp bị từ chối.

### Phase 7: Sau bán
- [ ] Review (điều kiện mục 6.9) + cập nhật rating
- [ ] Hỏi đáp
- [ ] Đổi/trả phía khách
- [ ] Lịch sử điểm

**DoD:** user chưa mua không thấy form review; yêu cầu đổi trả sau 7 ngày bị từ chối; số lượng đổi trả không vượt số đã mua.

### Phase 8: Admin
- [ ] Layout admin (sidebar, breadcrumb, vai trò hiển thị góc trên)
- [ ] Dashboard: thẻ số liệu (doanh thu hôm nay/7 ngày/30 ngày, số đơn chờ xác nhận, đổi trả chờ xử lý, hàng sắp hết), biểu đồ doanh thu 30 ngày (chỉ tính đơn `delivered`/`completed` + VNPay đã `paid`), top 10 sản phẩm, đơn mới nhất
- [ ] Đơn hàng: danh sách + lọc + chi tiết + đổi trạng thái (chỉ hiện các nút hợp lệ theo `ALLOWED_TRANSITIONS`) + nhập mã vận đơn
- [ ] Sản phẩm: form tạo/sửa có tab (Thông tin, Biến thể, Ảnh, Thuộc tính, Thông số, SEO), upload nhiều ảnh, kéo thả sắp xếp ảnh, sinh biến thể từ ma trận option (vd 3 switch × 2 màu = 6 biến thể)
- [ ] Danh mục, thương hiệu
- [ ] Kho: danh sách biến thể + tồn + nút điều chỉnh + lịch sử
- [ ] Coupon, banner, flash sale (chọn biến thể, nhập giá sale + suất)
- [ ] User: danh sách, đổi vai trò, khoá/mở khoá, điều chỉnh điểm (bắt buộc ghi chú)
- [ ] Review, hỏi đáp, đổi/trả
- [ ] Audit log (lọc theo người, loại đối tượng, thời gian; xem diff)
- [ ] Export đơn CSV theo bộ lọc hiện tại (UTF-8 có BOM để Excel đọc đúng tiếng Việt)
- [ ] Import sản phẩm CSV: upload → **xem trước** (bảng hợp lệ/lỗi theo dòng) → xác nhận mới ghi. Định dạng: mỗi dòng 1 biến thể, gom theo `product_slug`. Có nút tải file mẫu
- [ ] Mọi action admin: `requireRole`, zod, `audit()`, `updateTag(...)` các tag liên quan

**DoD:** sửa giá biến thể trong admin → storefront thấy giá mới ngay sau khi lưu; audit log có bản ghi với diff đúng; staff không vào được trang sản phẩm/coupon/user; import file mẫu thành công, file có dòng lỗi thì báo đúng dòng và không ghi gì.

### Phase 9: Hoàn thiện
- [ ] Loading UI (`loading.tsx` hoặc Suspense fallback dạng skeleton đúng hình bố cục) cho mọi trang có dữ liệu
- [ ] Empty state có hành động tiếp theo (giỏ trống → "Xem bàn phím bán chạy")
- [ ] Soát accessibility: label cho mọi input, `aria-live` cho toast và cập nhật giỏ, thứ tự tab hợp lý, tương phản ≥ 4.5:1 ở cả 2 theme
- [ ] Soát mobile (375px, 414px) toàn bộ luồng mua hàng
- [ ] Security headers trong `next.config.ts` (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`), CSP cơ bản nếu kịp
- [ ] README đầy đủ (mục 15)

### Phase 10: Kiểm thử tổng
- [ ] Toàn bộ test mục 12 xanh
- [ ] `npm run build` không warning về blocking route
- [ ] E2E Playwright chạy được trên build production
- [ ] Chạy lại từ đầu theo README trên một thư mục clone mới (xoá `node_modules`, xoá volume DB) để chắc README đúng

---

## 10. Hướng thiết kế giao diện (chống "AI slop")

### 10.1 Ý tưởng
Cảm giác **catalogue đồ cứng / tờ thông số kỹ thuật**: nền giấy ngà, chữ đen đậm, lưới chặt, đường kẻ mảnh 1px, một màu nhấn duy nhất lấy cảm hứng từ keycap Escape màu cam. Thông số và giá dùng font mono như bảng datasheet.

### 10.2 Token

```css
/* Light */
--paper: #F3F0E8;        /* nền */
--paper-2: #E9E5DA;      /* nền phụ, hàng xen kẽ bảng */
--ink: #151515;          /* chữ chính */
--ink-2: #55524A;        /* chữ phụ (kiểm tra tương phản ≥ 4.5:1 trên --paper) */
--rule: #CFC9BA;         /* đường kẻ */
--signal: #FF5A1F;       /* màu nhấn: CTA, giá sale, badge flash sale */
--signal-ink: #151515;   /* chữ trên nền signal */
--ok: #2F7D4F;  --warn: #B7791F;  --danger: #C2362B;

/* Dark */
--paper: #121211;  --paper-2: #1B1B19;  --ink: #EDEAE2;  --ink-2: #A29E94;
--rule: #34332F;   --signal: #FF6B35;
```

- Bo góc: `2px` cho input/nút, `0` cho card và ảnh sản phẩm.
- Shadow: **không dùng** cho card. Phân tách bằng đường kẻ `--rule`. Chỉ dialog/drawer có shadow.
- Khoảng cách theo bội số 4px. Lưới sản phẩm 2 cột mobile, 3 cột tablet, 4 cột desktop, các ô dính nhau chia bằng đường kẻ (kiểu bảng catalogue), không có khe hở + card nổi.
- Chữ: tiêu đề Be Vietnam Pro 700, letter-spacing hơi âm, cỡ lớn ở trang chủ; nhãn nhỏ (eyebrow) viết hoa, mono, cỡ 11–12px.
- Giá: JetBrains Mono, giá sale màu `--signal`, giá gốc gạch ngang màu `--ink-2`.
- Ảnh sản phẩm: nền đồng màu `--paper-2`, sản phẩm căn giữa.
- Hover card: viền đổi sang `--ink`, ảnh đổi sang ảnh thứ 2 nếu có. Không scale, không bay lên.
- Chuyển động: tối thiểu, 150ms, tôn trọng `prefers-reduced-motion`.

### 10.3 Cấm
- Gradient tím/xanh, gradient chữ, glassmorphism, blob trang trí
- Card bo tròn to + shadow mờ lặp lại khắp nơi
- Emoji trong UI, icon ở đầu mọi tiêu đề
- Câu chữ marketing rỗng kiểu "Nâng tầm trải nghiệm", "Khám phá thế giới…", "Giải pháp toàn diện"
- Hero là chữ to giữa màn hình + 2 nút + ảnh minh hoạ 3D
- Dải 3 cột "tính năng" với icon tròn
- Font Inter/Geist mặc định

### 10.4 Copy
Ngắn, cụ thể, giọng người bán bàn phím thật: "Switch Gateron Yellow, êm, lực nhấn 50g", "Còn 3 chiếc", "Giao Hưng Yên trong ngày nếu đặt trước 14h" (câu này chỉ là ví dụ giọng văn, không hứa điều shop không làm). Nút ghi đúng hành động: "Thêm vào giỏ", "Đặt hàng · 2.450.000₫".

---

## 11. Dữ liệu seed

- **Tài khoản demo** (mật khẩu chung `KeyHaus@123`, ghi trong README):
  - `admin@keyhaus.local` (admin)
  - `staff@keyhaus.local` (staff)
  - `khach@keyhaus.local` (customer, có 2 địa chỉ, 350 điểm, 5 đơn đủ trạng thái, 2 review, 1 yêu cầu đổi trả)
  - `khach2@keyhaus.local` (customer, giỏ trống, chưa có đơn)
- **Danh mục:** Bàn phím (con: 60–65%, 75%, TKL, Full-size), Switch, Keycap, Kê tay, Lót chuột, Cáp & phụ kiện
- **Thương hiệu:** dùng tên **hư cấu** để khỏi dính nhãn hiệu thật, vd: Ferrum Labs, Nordkey, Kitsune Works, Slate & Co., Mono Supply, Pebble Audio. Switch thì được dùng tên loại phổ biến (Gateron, Kailh…) như một thuộc tính mô tả, không làm thương hiệu shop.
- **Sản phẩm:** ≥ 40 sản phẩm, ~24 bàn phím (mỗi cái 2–3 switch × 1–3 màu), 6 switch (biến thể theo gói 35/70/90 con), 5 bộ keycap, 3 kê tay, 4 lót chuột (biến thể theo size). Giá từ 150.000₫ đến 4.500.000₫. Có sản phẩm hết hàng một phần biến thể, một sản phẩm hết hàng toàn bộ, một sản phẩm `draft`.
- **Ảnh:** sinh **SVG tại chỗ** bằng script (hình bàn phím vẽ đơn giản bằng các ô vuông keycap theo layout, màu theo biến thể; switch là hình hộp nhìn nghiêng; lót chuột là hình chữ nhật có hoa văn). Lưu vào `public/seed/`. Không tải ảnh từ internet.
- **Flash sale:** 1 cái đang chạy (kết thúc sau 6 giờ tính từ lúc seed), 1 cái sắp tới.
- **Coupon:** `CHAOBAN` (giảm 10%, tối đa 100k, đơn từ 500k), `GIAM50K` (giảm 50k, đơn từ 800k), `FREESHIP` (miễn ship), `HETHAN` (đã hết hạn, để test), `HETLUOT` (usage_limit = used_count).
- **Banner:** 2 hero, 1 strip.
- **Review + hỏi đáp:** 30 review rải rác, 10 câu hỏi (7 đã trả lời).
- **Đơn hàng lịch sử:** ~60 đơn rải trong 30 ngày qua để dashboard có biểu đồ đẹp.

---

## 12. Chiến lược kiểm thử

### 12.1 Unit (`tests/unit`, không DB)
- `money`: format, `floor1000`
- `text.normalize`: có dấu/không dấu, `đ/Đ`, khoảng trắng thừa
- `pricing`: giá flash sale vs thường, tách dòng khi vượt suất/giới hạn 2, tổng đơn đủ các tổ hợp coupon + điểm + ship
- `coupon`: từng lỗi trong 6.3 theo đúng thứ tự, trần `max_discount`, loại trừ hàng flash sale
- `points`: tích, giới hạn 50%, tối thiểu 50 điểm, bội số 10, hoàn khi hủy, thu hồi khi trả hàng không âm
- `shipping`: cùng tỉnh/miền/khác miền, bậc trọng lượng, miễn phí từ 1 triệu
- `order-status`: mọi chuyển trạng thái hợp lệ và không hợp lệ theo vai trò
- `vnpay`: ký và xác thực chữ ký với bộ dữ liệu mẫu cố định, phát hiện sửa tham số
- `returns`: hạn 7 ngày, số lượng tối đa

### 12.2 Integration (`tests/integration`, DB `keyhaus_test`, reset trước mỗi file)
- Đặt hàng trọn luồng: tồn kho, coupon `used_count`, điểm, `inventory_movements`, `order_events`
- **Tranh chấp:** `Promise.all` 2 lần `placeOrder` cho biến thể còn 1 → đúng 1 thành công
- Tranh chấp suất flash sale tương tự
- Hủy đơn hoàn mọi thứ
- Gộp giỏ
- IPN idempotent + sai chữ ký + sai số tiền
- Query lọc/tìm kiếm catalog
- Rate-limit đăng nhập

### 12.3 E2E (`tests/e2e`, Playwright, chạy trên `next build && next start`)
1. Khách: tìm "75" → lọc Bluetooth → vào sản phẩm → chọn biến thể → thêm giỏ → đăng ký → giỏ còn nguyên → checkout COD với `CHAOBAN` + 100 điểm → thấy trang kết quả + email trong `/dev/mailbox`
2. Admin: đăng nhập → xác nhận đơn vừa đặt → chuyển `shipping` với mã vận đơn → `delivered` → khách thấy timeline đủ + điểm đã cộng → khách viết review
3. Thanh toán VNPay giả lập: thành công và thất bại
4. Khách hủy đơn `pending` → tồn kho trở lại
5. Staff không vào được `/admin/products`

---

## 13. Checklist bảo mật

- [ ] Mọi input qua zod, giới hạn độ dài chuỗi
- [ ] Query qua Drizzle (tham số hoá), không ghép chuỗi SQL; `sql` template chỉ dùng placeholder
- [ ] Kiểm tra quyền sở hữu tài nguyên trong câu query
- [ ] Server Actions: Next đã kiểm tra Origin; không tắt
- [ ] Upload: chỉ nhận `image/jpeg|png|webp`, kiểm tra magic bytes bằng `sharp().metadata()`, giới hạn dung lượng, đổi tên file thành ID ngẫu nhiên, re-encode sang WebP (loại bỏ metadata/EXIF), phục vụ qua route handler có `Content-Type` cố định
- [ ] Markdown mô tả sản phẩm: render + sanitize, không cho HTML thô
- [ ] Chặn open redirect ở `next`
- [ ] Không log mật khẩu, token, payload thanh toán đầy đủ
- [ ] Cookie session `httpOnly`, `sameSite=lax`, `secure` ở production
- [ ] `/dev/*` trả 404 ở production
- [ ] Không lộ stack trace ra người dùng (`error.tsx` hiển thị thông điệp chung + mã lỗi `digest`)

---

## 14. Scripts `package.json`

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint",
  "typecheck": "tsc --noEmit",
  "format": "prettier --write .",
  "test": "vitest run --project unit",
  "test:int": "vitest run --project integration",
  "test:e2e": "playwright test",
  "check": "npm run typecheck && npm run lint && npm run test",
  "db:generate": "drizzle-kit generate",
  "db:migrate": "drizzle-kit migrate",
  "db:studio": "drizzle-kit studio",
  "db:seed": "tsx scripts/seed.ts",
  "db:reset": "tsx scripts/reset-db.ts",
  "jobs": "tsx scripts/jobs.ts"
}
```
(Cài thêm `tsx` vào devDependencies.)

---

## 15. Yêu cầu README

1. Giới thiệu ngắn + ảnh chụp màn hình (trang chủ, sản phẩm, checkout, dashboard)
2. Yêu cầu: Node ≥ 20.9, Docker
3. Chạy nhanh:
   ```bash
   cp .env.example .env
   docker compose up -d
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```
4. Tài khoản demo, mã coupon demo
5. Cách test VNPay sandbox (đăng ký tài khoản sandbox, điền env) và chế độ giả lập
6. Xem email ở `/dev/mailbox`
7. Chạy test các loại
8. Cấu trúc thư mục rút gọn + giải thích luồng đặt hàng (sơ đồ text)
9. Những gì chưa làm / hạn chế đã biết

---

## 16. `DECISIONS.md`

Mỗi khi lệch kế hoạch hoặc tự quyết một chỗ kế hoạch chưa nói, thêm một mục:

```md
## 2026-12-20: Tắt partialPrefetching ở /admin
- Bối cảnh: ...
- Quyết định: ...
- Hệ quả: ...
```

---

## 17. Prompt mẫu cho Claude Code

### 17.1 Prompt khởi động (paste lần đầu)

```
Đọc toàn bộ PLAN.md. Đây là bản thiết kế cho dự án KeyHaus.
Sau đó đọc AGENTS.md và các docs Next.js liên quan trong node_modules/next/dist/docs/
(caching, authentication-with-cache-components, proxy) trước khi viết code.

Làm Phase 0 theo đúng mục 9. Khi xong:
1. Chạy npm run check, sửa đến khi xanh.
2. Liệt kê những gì đã làm, đối chiếu từng checkbox của phase.
3. Ghi mọi quyết định lệch kế hoạch vào DECISIONS.md.
4. Commit với message Conventional Commits.
Không làm sang phase tiếp theo.
```

### 17.2 Prompt cho mỗi phase

```
Làm Phase <N> trong PLAN.md.
- Đọc lại các mục liên quan của PLAN.md (schema mục 5, luật nghiệp vụ mục 6, thiết kế mục 10) trước khi code.
- Logic tiền, kho, điểm, coupon, trạng thái đơn phải nằm trong src/lib/domain và có test trước khi nối vào UI.
- Mọi Server Action: zod → requireUser/requireRole → logic → audit (nếu admin) → updateTag.
- Tuân thủ quy tắc Cache Components ở mục 2.2.
- Xong thì: npm run check xanh, kiểm từng mục DoD của phase và báo cáo đạt/chưa đạt kèm bằng chứng
  (output test, câu lệnh đã chạy), cập nhật DECISIONS.md, commit.
Không làm sang phase khác.
```

### 17.3 Nội dung `CLAUDE.md`

```md
# KeyHaus: quy tắc cho agent

- Bản thiết kế: PLAN.md. Quyết định lệch kế hoạch: DECISIONS.md.
- Next.js 16.5 với cacheComponents + partialPrefetching. Đọc docs trong node_modules/next/dist/docs/ trước khi đụng routing/caching. middleware đã đổi thành proxy.ts.
- Tiền là số nguyên VND. Không float.
- Logic nghiệp vụ thuần trong src/lib/domain, có test. Không import Next vào đó.
- Mọi thay đổi tồn kho ghi inventory_movements trong cùng transaction.
- Mọi thay đổi điểm ghi point_ledger trong cùng transaction.
- Mọi action admin ghi audit_logs.
- UI tiếng Việt, code tiếng Anh. Không emoji trong UI. Theo token thiết kế ở PLAN.md mục 10.
- Trước khi báo xong: npm run check phải xanh.
- Lệnh hay dùng: npm run dev | npm run check | npm run test:int | npm run db:reset
```

### 17.4 Prompt soát lỗi cuối (sau Phase 10)

```
Đóng vai reviewer khó tính. Đọc PLAN.md rồi soát toàn bộ code:
1. Liệt kê mọi chỗ code làm khác mục 6 (luật nghiệp vụ), kèm file:dòng.
2. Tìm mọi Server Action/Route Handler thiếu kiểm tra quyền hoặc thiếu zod.
3. Tìm mọi chỗ thay đổi stock/points không nằm trong transaction hoặc không ghi log.
4. Tìm chỗ UI vi phạm mục 10.3.
Chỉ báo cáo, chưa sửa. Xếp theo mức nghiêm trọng.
```

---

## 18. Rủi ro và lưu ý

| Rủi ro | Cách xử lý |
|---|---|
| Cache Components báo lỗi blocking route liên tục | Đọc thông điệp lỗi trong `node_modules/next/dist/docs/messages/`, đẩy phần đọc runtime xuống component con sau Suspense. Kẹt quá 2 lần → xem mục 2.2 |
| Giá hiển thị và giá đặt hàng lệch nhau | Một hàm `computeOrderTotals` dùng chung, đặt hàng luôn tính lại, khác giá thì trả lỗi + giá mới, không tự đặt |
| Bán âm kho khi nhiều người mua cùng lúc | `UPDATE … WHERE stock >= q`, kiểm tra `affectedRows`, test tranh chấp |
| Đặt trùng đơn do bấm 2 lần | Idempotency key + disable nút khi đang gửi |
| VNPay gọi IPN nhiều lần | Idempotent theo `txn_ref` |
| Font tiếng Việt lỗi dấu | Dùng subset `vietnamese` của `next/font/google` |
| Excel mở CSV lỗi tiếng Việt | Thêm BOM `\uFEFF` đầu file |
| Seed chạy lại nhân đôi | `db:reset` luôn drop trước; seed kiểm tra tồn tại theo slug/email |
| Lệch múi giờ | DB UTC, pool `timezone: 'Z'`, chỉ chuyển sang giờ VN lúc hiển thị |
