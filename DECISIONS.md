# DECISIONS

## 2026-12-19: Tự bật Docker daemon trong container
- Bối cảnh: `docker info` báo không kết nối được `/var/run/docker.sock`, nhưng máy có sẵn `/usr/bin/dockerd`.
- Quyết định: chạy `dockerd` nền (log ở thư mục scratchpad của phiên), không đổi cấu hình hệ thống nào khác. Đã thử kéo `mysql:8.0` và chạy container thử thành công nên làm đủ các phase thay vì chế độ "không có MySQL".
- Hệ quả: nếu container của phiên khởi động lại thì phải chạy lại `dockerd` trước `docker compose up -d --wait`.

## 2026-12-19: Làm trên nhánh `claude/keyhaus-build`
- Bối cảnh: repo clone từ GitHub, đang ở `main`. PLAN không nói nhánh.
- Quyết định: commit và tag trên nhánh riêng `claude/keyhaus-build`, không đụng `main`. Không push (luật số 4).
- Hệ quả: người dùng tự quyết khi nào push / merge.

## 2026-12-19: Scaffold create-next-app vào thư mục tạm, thêm `--disable-git --no-agent-feedback --yes`
- Bối cảnh: thư mục project đã có PLAN.md, PROGRESS.md, repo git nên create-next-app không chạy thẳng vào đây được. Bản 16.5.3 có thêm prompt `agent-feedback`.
- Quyết định: chạy `create-next-app@16.5.3 keyhaus --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm` (đúng cờ PLAN) cộng `--disable-git --no-agent-feedback --yes` trong thư mục tạm, rồi chuyển file sang. `.gitignore` gộp hai bản, thêm `!.env.example` vì bản mới có dòng `.env*`. README.md thay bằng README của create-next-app (README đầy đủ để Phase 9).
- Hệ quả: `next.config.ts` giữ nguyên `cacheComponents: true`, `partialPrefetching: true`. Tailwind v4 chạy qua loader `@tailwindcss/turbopack` (create-next-app 16.5 sinh ra, không có `postcss.config.mjs`).

## 2026-12-19: `typecheck` = `next typegen && tsc --noEmit`
- Bối cảnh: mục 14 ghi `tsc --noEmit`. Nhưng `next-env.d.ts` (khai báo `LayoutProps`, route types) bị gitignore và chỉ sinh ra khi chạy `next dev/build/typegen`. Trên bản clone mới, `tsc --noEmit` trần báo `TS2304: Cannot find name 'LayoutProps'` (đã thử).
- Quyết định: chạy `next typegen` trước `tsc`, đúng như docs `api-reference/cli/next.md` khuyên.
- Hệ quả: `npm run check` xanh cả khi chưa từng chạy `next dev`.

## 2026-12-19: Yêu cầu Node ≥ 22.12 thay vì ≥ 20.9
- Bối cảnh: PLAN ghi Node ≥ 20.9 (mức tối thiểu của Next). Bản mới nhất của `vitest` (5.x, engines `^22.12 || ^24 || >=26`) và `nanoid` (6.x, engines `^22 || ^24 || >=26`) không hỗ trợ Node 20; Node 20 cũng đã hết hạn hỗ trợ (4/2026). Máy chạy Node 22.23.5.
- Quyết định: `package.json` đặt `"engines": { "node": ">=22.12.0" }`, `@types/node` nâng từ `^20` lên `^22` (khớp runtime, thoả peer dependency của Vitest 5).
- Hệ quả: README (Phase 9) phải ghi Node ≥ 22.12 thay cho ≥ 20.9.

## 2026-12-19: Thư viện thêm ngoài mục 2.1
- `@next/env` (dev, ghim 16.5.3 khớp `next`): nạp `.env` theo đúng thứ tự của Next cho những thứ chạy ngoài Next: `drizzle.config.ts`, setup của Vitest project `integration`, sau này là `scripts/*.ts`. Docs `guides/environment-variables.md` khuyên dùng gói này. Không thêm `dotenv`.
- `@vitest/coverage-v8` (dev): Phase 5 cần đo coverage `src/lib/domain` ≥ 90%.
- `@playwright/test` ghim đúng `1.63.0` (không `^`): máy đã có sẵn Chromium cho Playwright 1.63.0 ở `/opt/pw-browsers`, không tải trình duyệt được. Nâng Playwright thì phải cài lại trình duyệt tương ứng.
- Không cài `vite-tsconfig-paths`, `@vitejs/plugin-react`, `jsdom`, Testing Library: alias `@` khai báo thẳng trong `vitest.config.mts`, test hiện chỉ chạy logic thuần ở môi trường `node`.
- `npm audit` báo 4 lỗi mức moderate, đều nằm trong dependency dev của `drizzle-kit` (`esbuild <= 0.24.2` qua `@esbuild-kit/*`, lỗi chỉ ảnh hưởng `esbuild serve`, ta không dùng). Không chạy `npm audit fix --force` vì nó hạ `drizzle-kit` xuống 0.18 (phá vỡ). Cảnh báo ERESOLVE `eslint@10` vs peer của `eslint-plugin-react` đến từ create-next-app, để nguyên.

## 2026-12-19: `src/lib/env.ts` parse lười qua `getEnv()`, kiểm tra lúc khởi động bằng `src/instrumentation.ts`
- Bối cảnh: PLAN mục 4 muốn app crash sớm khi thiếu biến. Nếu parse ngay lúc import thì unit test (và bất kỳ file nào chỉ import type/schema) cũng đòi đủ `.env`.
- Quyết định: `env.ts` (có `import "server-only"`) export `envSchema`, `parseEnv(source)` (thuần, có test) và `getEnv()` (parse `process.env` một lần, cache). `register()` trong `src/instrumentation.ts` gọi `getEnv()` ở runtime nodejs. Lỗi liệt kê mọi biến sai một lượt, không in giá trị (tránh lộ secret). Chuỗi rỗng (`SMTP_HOST=""`) coi như không đặt. Bắt buộc: `DATABASE_URL` (mysql://), `APP_URL` (http/https), `SESSION_SECRET` (≥ 32 ký tự). `DATABASE_URL_TEST` để tuỳ chọn (chỉ test integration cần). `VNPAY_TMN_CODE` và `VNPAY_HASH_SECRET` phải cùng có hoặc cùng trống (trống = giả lập). `WAREHOUSE_PROVINCE_CODE` là 2–4 chữ cái, tự viết hoa. `UPLOAD_MAX_MB` trong (0, 20].
- Hệ quả: đã thử `next dev` với `DATABASE_URL=postgres://…` và `SESSION_SECRET=short`: server in `EnvValidationError` liệt kê 2 biến rồi thoát. Code server đọc env bằng `getEnv()`, không đọc `process.env` rải rác.

## 2026-12-19: Vitest alias `server-only` sang `server-only/empty.js`
- Bối cảnh: gói `server-only` ném lỗi khi không được bundle với điều kiện `react-server`. Vitest chạy code server bằng Node thuần, nên mọi file có `import "server-only"` (env, db, auth…) sẽ không test được.
- Quyết định: trong `vitest.config.mts`, alias `server-only` sang file rỗng `empty.js` có sẵn trong chính gói đó. Bundle của Next không bị ảnh hưởng.
- Hệ quả: Phase sau chạy `scripts/*.ts` bằng `tsx` mà import file có `server-only` thì cần cách tương tự (ví dụ `tsx --conditions=react-server`), quyết định ở Phase 1.

## 2026-12-19: Cấu hình MySQL trong `docker-compose.yml`
- Bối cảnh: PLAN chỉ nói MySQL 8.0, cổng 3306, volume, healthcheck, user `keyhaus`, script init tạo `keyhaus_test`.
- Quyết định: server chạy `--character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci --default-time-zone=+00:00`. Script init ở `docker/mysql/init/01-create-test-database.sql` tạo `keyhaus_test` (utf8mb4_unicode_ci) và cấp `ALL` cho `keyhaus`. Healthcheck chạy `SELECT 1` trên `keyhaus_test` qua TCP `127.0.0.1`: server tạm lúc init chỉ nghe socket, nên `healthy` nghĩa là init đã xong và DB test dùng được. Mật khẩu root `keyhaus_root`, chỉ dùng cho dev.
- Hệ quả: script init chỉ chạy khi volume `mysql-data` còn trống. Volume cũ thiếu `keyhaus_test` thì phải tự tạo, vì luật không cho xoá volume.

## 2026-12-19: Vài lựa chọn nhỏ khác ở Phase 0
- `CLAUDE.md` giữ nguyên nội dung mục 17.3, thêm dòng `@AGENTS.md` cuối file để Claude Code tự nạp quy tắc Next.js của `AGENTS.md`.
- Prettier dùng mặc định + `prettier-plugin-tailwindcss` (`tailwindStylesheet: ./src/app/globals.css`). `.prettierignore` bỏ qua PLAN/PROGRESS/DECISIONS/BLOCKERS/REVIEW/OVERNIGHT_REPORT (file ghi chép, giữ nguyên định dạng) và `AGENTS.md` (do `next dev` quản lý). Thêm script `format:check` ngoài danh sách mục 14.
- Tạo sẵn `drizzle.config.ts` (dialect mysql, schema `./src/lib/db/schema`, out `./drizzle`). Schema làm ở Phase 1, nên giờ `npm run db:generate` báo "No schema files found". Các script `db:seed`, `db:reset`, `jobs` đã khai báo theo mục 14 nhưng file `scripts/*.ts` thuộc Phase 1/6.
- Vitest project `integration`: nạp `.env` qua `tests/setup/load-env.ts`, chạy tuần tự từng file (`fileParallelism: false`) vì các file dùng chung DB `keyhaus_test`. Có một test thật kiểm tra DB test (đúng tên DB, utf8mb4_unicode_ci, UTC).
- Playwright: chỉ project `chromium`, `workers: 1` (luồng e2e dùng chung DB), `webServer` = `npm run build && npm run start` (PLAN 12.3), locale `vi-VN`, timezone `Asia/Ho_Chi_Minh`. Có một smoke test trang chủ (`lang="vi"`, title chứa KeyHaus).
- Trang chủ và font Geist mặc định giữ nguyên (DoD Phase 0 là "lên trang mặc định"). Chỉ đổi `lang="vi"` và metadata sang KeyHaus. Font Be Vietnam Pro/JetBrains Mono và token thiết kế để Phase 2.

## 2026-12-19: Push nhánh `claude/keyhaus-build` khi tạm dừng
- Bối cảnh: người dùng bảo tạm dừng giữa Phase 1. Môi trường cloud có hook yêu cầu commit và push mọi thay đổi trước khi dừng. Container của phiên là tạm thời, không push thì có thể mất toàn bộ code.
- Quyết định: lệch luật số 4 của PLAN (không `git push`). Commit phần dở của Phase 1 thành một commit `wip`, push nhánh `claude/keyhaus-build` lên `origin`. Không đụng `main`, không push tag, không force.
- Hệ quả: Phase 1 trên remote là bản dở, chưa chạy cổng kiểm tra. Khi làm tiếp, commit hoàn chỉnh của Phase 1 sẽ nằm trên commit `wip` này.

## 2026-12-19: Các lựa chọn của Phase 1 (orchestrator ghi lại từ code, vì subagent Phase 1 dừng trước bước ghi)
- Script `db:seed`, `db:reset`, `db:import-wards` chạy bằng `tsx --conditions=react-server`, để file có `import "server-only"` (db client, env) chạy được ngoài Next.
- Seed idempotent kiểu "bỏ qua": nếu `admin@keyhaus.local` đã có thì seed trả về `skipped` và không ghi gì. Muốn làm lại từ đầu thì `npm run db:reset` (drop toàn bộ bảng của DB hiện tại, migrate, seed). Reset chỉ chạy trên DB tên `keyhaus*` và không chạy khi `NODE_ENV=production` (`src/lib/db/safety.ts`).
- FULLTEXT trên `products.search_text` nằm ở migration viết tay `drizzle/0001_products_search_fulltext.sql`, vì drizzle-kit không khai báo được FULLTEXT.
- `scripts/seed/order-math.ts` tạm chép luật tính tiền/coupon/điểm/ship để đơn lịch sử khớp mục 6. Có `TODO(phase-5)`: khi `src/lib/domain/{pricing,coupon,points,shipping}.ts` có rồi thì thay bằng lời gọi tới đó.
- Bảng `wards` để trống đúng mục 6.8. `scripts/import-wards.ts` đọc CSV header `province_code,name`, kiểm tra cả file trước khi ghi, bỏ qua dòng đã có.

## 2026-12-19: Merge `claude/keyhaus-build` vào `main` sau Phase 1
- Bối cảnh: người dùng nhắn "xong thì merge, xong tiếp tục" khi Phase 1 đang dở.
- Quyết định: lệch luật số 4 theo yêu cầu trực tiếp của người dùng. Phase 1 xanh thì fast-forward `main` lên commit đã tag `phase-1` và push `main`. Chỉ fast-forward, không force, không tạo PR, không push tag.
- Hệ quả: `main` trên GitHub có Phase 0 + Phase 1. Các phase sau làm tiếp trên nhánh `claude/keyhaus-build` (push nhánh để khỏi mất code khi container bị thu hồi). Merge vào `main` lần nữa khi người dùng yêu cầu.

## 2026-12-19: Phase 2, thêm token chữ để đạt tương phản 4.5:1
- Bối cảnh: đo tương phản WCAG các token mục 10.2 trên nền `--paper` #F3F0E8 / `--paper-2` #E9E5DA: `--signal` #FF5A1F làm chữ chỉ 2.74:1 / 2.48:1, `--warn` 3.20:1, `--ok` 4.43:1, `--danger` trên paper-2 4.33:1. `--rule` #CFC9BA làm viền ô nhập chỉ 1.45:1 (WCAG 1.4.11 cần 3:1). Bản tối PLAN không cho màu ok/warn/danger. Phase 9 yêu cầu ≥ 4.5:1 ở cả 2 theme.
- Quyết định: giữ nguyên giá trị PLAN cho nền, viền, icon, nút. Thêm token dùng cho chữ: sáng `--signal-text` #B03A0C, `--ok-text` #276B43, `--warn-text` #87570F, `--danger-text` #A82E24 (đều ≥ 4.8:1 trên paper và paper-2). Tối: `--ok` #5BB97F, `--warn` #E0A84A, `--danger` #F0705F, `--*-text` = màu gốc (≥ 5.8:1 trên #121211/#1B1B19), `--signal-text` = `--signal` (6.6:1). Thêm `--rule-strong` (#857F72 sáng, #76716A tối, ≥ 3:1) cho viền ô nhập/checkbox/radio; `--rule` vẫn là đường kẻ trang trí. `--danger-ink` là chữ trên nền danger (4.78:1 sáng, 6.4:1 tối). Chữ trên nền `--signal` luôn là `--signal-ink` #151515 (5.86:1). Viền focus dùng `--ink` (2px, cách 2px) vì signal không đạt 3:1; gạch chân tab đang chọn cũng dùng `--ink`.
- Hệ quả: giá sale (PriceTag) ở theme sáng có màu cam đậm hơn nút CTA. Quét axe-core (wcag2a/aa, wcag21a/aa, best-practice) trên `/`, trang 404, `/dev/ui` ở 1280px và 375px, sáng và tối: 0 vi phạm, không có lỗi `color-contrast`.

## 2026-12-19: Phase 2, cách bật dark mode và giới hạn bảng màu Tailwind
- Bối cảnh: PLAN chọn `next-themes`, không đọc cookie ở root layout.
- Quyết định: `ThemeProvider` (`src/components/theme/theme-provider.tsx`) với `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `disableTransitionOnChange`; lựa chọn lưu ở `localStorage` key `theme`, script của next-themes đặt class `light`/`dark` trên `<html>` trước khi vẽ (đã kiểm: lưu `dark` + OS sáng thì `<html>` có `dark` ngay khi tải, không có cảnh báo hydration hay cảnh báo thẻ script trong console). CSS: token sáng ở `:root, .light`, tối ở `.dark`, cộng `@media (prefers-color-scheme: dark) { :root:not(.light) }` để trang không JS và `global-error` vẫn theo OS. `@custom-variant dark` theo class. Trong `@theme` đặt `--color-*: initial` và `--shadow-*: initial`: chỉ còn màu KeyHaus (`bg-paper`, `text-ink-2`, `border-rule-strong`…) và một bóng `shadow-overlay` cho dialog/drawer (mục 10.2), không thể lỡ dùng `zinc`/`blue`/`purple`. Bo góc dùng `rounded-xs` (2px) có sẵn của Tailwind.
- Hệ quả: component nên dùng token thay cho `dark:`. Header có nút đổi nhanh sáng/tối; footer và `/dev/ui` có bộ chọn 3 nút Sáng/Tối/Theo máy (radio gốc, chưa chọn gì cho tới khi hydrate).

## 2026-12-19: Phase 2, `/dev/*` trả 404 ở production
- Bối cảnh: orchestrator và PLAN mục 13 yêu cầu `/dev/ui` (sau này cả `/dev/mailbox`) không tồn tại ở production.
- Quyết định: `src/app/dev/layout.tsx` gọi `notFound()` khi `process.env.NODE_ENV === "production"` (Next thay giá trị lúc build), kèm `robots: noindex`. Mọi trang dưới `/dev` dùng chung layout này nên Phase 3 chỉ cần đặt `dev/mailbox/page.tsx` vào đó.
- Hệ quả: `next build` prerender `/dev/ui` thành trang 404 tĩnh. Đã kiểm bằng `next start`: `/` 200, `/dev/ui` 404 (hiện trang 404 của KeyHaus, có `<meta name="robots" content="noindex">`), `/dev` 404. Ở `next dev` trang vẫn 200. Code client của trang dev vẫn nằm trong bundle production nhưng không route nào render nó.

## 2026-12-19: Phase 2, layout shop, trang lỗi và các lựa chọn nhỏ
- Menu danh mục ở header/footer/menu mobile lấy từ danh sách tĩnh `src/components/shop/nav-data.ts` khớp slug của seed, có `TODO(phase-4)` thay bằng truy vấn catalog có `'use cache'` + `cacheTag('catalog')` (đọc DB là việc của Phase 4). Ô tìm kiếm là form GET `next/form` tới `/search?q=` (tối đa 60 ký tự), autocomplete để Phase 4. Icon giỏ có sẵn chỗ hiện số lượng (`count`), Phase 5 nối dữ liệu. Các link tới `/c/*`, `/search`, `/account/*`, `/cart`, `/flash-sale` hiện ra 404 (và prefetch của chúng báo 404 trong console) cho tới khi Phase 3–5 làm các trang đó.
- Trang chủ cũ của create-next-app chuyển vào `src/app/(shop)/page.tsx` và thay bằng chỉ mục 6 danh mục kẻ ô kiểu catalogue (`TODO(phase-4)`: banner, flash sale, bán chạy…). Xoá `public/{file,globe,next,vercel,window}.svg` và `favicon.ico` mặc định, thay bằng `src/app/icon.svg` (keycap Esc màu cam). Bỏ font Geist; dùng `next/font/google` Be Vietnam Pro (không phải font biến nên khai 400/500/600/700) và JetBrains Mono, subset `latin` + `vietnamese`; build tải font được, file tự host ở `/_next/static/media`.
- Header: dải thông tin trên cùng (miễn phí ship từ 1.000.000₫, đổi trả 7 ngày, lấy từ mục 6.6, 6.9), hàng chính (menu mobile, logo, tìm kiếm, sáng/tối, tài khoản, yêu thích, giỏ), hàng danh mục trên desktop. Header chỉ dính (`sticky`) từ `lg` trở lên: trên điện thoại header 2 hàng chiếm ~16% màn hình. Có link "Bỏ qua, tới nội dung chính". Footer chỉ ghi các điều đúng theo luật mục 6 (COD/VNPay, phí ship, đổi trả 7 ngày, điểm), không câu marketing.
- Trang lỗi: `app/not-found.tsx` tự render header/footer vì nó thay cả layout `(shop)` (bắt cả URL lạ lẫn `notFound()` không có boundary gần hơn); `app/error.tsx` chỉ có logo (có thể chính header là chỗ hỏng); `app/(shop)/error.tsx` giữ header/footer; `app/global-error.tsx` tự import `globals.css` + font và áp theme đã lưu trong effect. Props theo Next 16.5 là `{ error: unknown, retry }`. Chỉ hiện thông điệp chung + `digest`, không bao giờ hiện `message`/stack (mục 13). Đã thử bằng một route ném lỗi tạm (đã xoá): trả 500, hiện "Trang này đang gặp sự cố" và mã lỗi, header vẫn còn.
- Thư mục: `PriceTag`, `Rating`, `QuantityInput` đặt ở `src/components/ui/` theo danh sách Phase 2 (cây mục 3.1 ghi PriceTag ở `shop/`). Thêm ngoài danh sách: `SubmitButton` (`useFormStatus`, chống bấm 2 lần), `Field`/`Fieldset` (nối label, gợi ý, lỗi bằng `aria-describedby`/`aria-invalid` qua context; nhận thẳng mảng `fieldErrors` của zod), `RatingInput` (radio 1–5 sao cho form review), `KeycapRow`, `Logo`, `ThemeToggle`, `ThemeSwitcher`. Dialog và Drawer dùng `<dialog>` gốc qua hook `useModalDialog` (focus nằm trong hộp thoại, Esc/nút đóng/bấm nền đều đóng, focus trả về nút đã mở; trang phía sau khoá cuộn bằng `html:has(dialog[open]:modal)`). Tabs theo mẫu WAI-ARIA (mũi tên, Home/End, bỏ qua tab tắt), panel ẩn bằng `hidden` chứ không unmount để form nhiều tab vẫn gửi đủ trường. Toast có 2 vùng `aria-live` (polite, và assertive cho lỗi) luôn có trong DOM. Table: khung cuộn ngang nhận focus bàn phím (`tabIndex=0`, `role=region` khi có tên). QuantityInput là `role="spinbutton"`, kẹp giá trị khi blur, giới hạn do nơi gọi truyền vào.
- Logic thuần kèm unit test: `src/lib/domain/money.ts` (`formatVnd` → "2.450.000₫", `floor1000`, `discountPercent` chỉ để hiển thị) làm ngay ở Phase 2 vì PriceTag cần (mục 12.1 có test `money`); `src/lib/ui/pagination.ts` (dải số trang có dấu …, giữ bộ lọc trên URL, trang 1 bỏ `?page=`), `src/lib/ui/quantity.ts`; `src/lib/cn.ts` (`clsx` + `tailwind-merge`, có test là token màu tuỳ biến không bị nhầm thành cỡ chữ).
- Prettier: chỉ format file của Phase 2. `npm run format:check` vẫn báo 25 file của Phase 0/1 (`scripts/seed/*`, `src/lib/db/*`, vài test) chưa theo Prettier; không sửa để diff Phase 2 gọn, và các bảng dữ liệu seed đang viết một dòng mỗi bản ghi cho dễ đọc. `format:check` không nằm trong cổng kiểm tra.

## 2026-12-21: Phase 3, session và cookie
- Bối cảnh: mục 7.1 muốn cookie 30 ngày và gia hạn kiểu sliding khi session còn dưới 15 ngày. Server Component không được ghi cookie, nên cookie sẽ hết hạn trước dòng `sessions` nếu chỉ gia hạn trong DB.
- Quyết định: token 32 byte (`randomBytes`, base64url 43 ký tự) trong cookie `kh_session`, `sessions.id = sha256(token)` dạng hex. `validateSessionToken` (trong `getSession`) xoá session hết hạn hoặc của user bị khoá, và đặt `expires_at = now + 30 ngày` khi còn dưới 15 ngày. `proxy.ts` (không đụng DB) cấp lại cookie 30 ngày cho mỗi lần tải trang đầy đủ (GET document) có cookie đúng định dạng, và xoá cookie sai định dạng. Cookie `httpOnly`, `sameSite=lax`, `path=/`, `secure` khi `NODE_ENV=production`. Không dùng `SESSION_SECRET` cho session (token ngẫu nhiên + hash đã đủ, không cần ký).
- `getSession` dùng `cache` của React (dedupe trong một lần render), không dùng `'use cache: private'`: phiên đăng nhập luôn phải đọc mới. Trước khi đọc đồng hồ gọi `await io()` (docs `functions/io.md`, mục "Synchronous IO after request data"): nếu không, `next dev` báo "encountered the unstable value `new Date()` while prerendering" trên `/account`, `/admin`, `/reset-password` và header của trang 404. Trang `/reset-password` cũng gọi `io()` trước khi kiểm tra hạn token.
- Hệ quả: phần phụ thuộc phiên (header, trang tài khoản, admin) luôn stream sau `<Suspense>`, không vào runtime prefetch.

## 2026-12-21: Phase 3, rate-limit đăng nhập và quên mật khẩu
- Bối cảnh: mục 7.3 ghi "5 lần sai / 15 phút / email, 20 lần / 15 phút / IP" nhưng không nói: đếm cả lần đúng không, lần bị chặn có tính không, lấy IP từ đâu, quên mật khẩu đếm thế nào.
- Quyết định:
  - Luật thuần ở `src/lib/domain/rate-limit.ts` (`evaluateRateLimit`, có unit test): đếm sự kiện trong cửa sổ trượt, "thử lại sau X phút" tính tới lúc lần thứ `count - limit` hết hạn, làm tròn lên, tối thiểu 1 phút.
  - Theo email: chỉ đếm lần sai sau lần đăng nhập đúng gần nhất (đăng nhập đúng xoá bộ đếm). Theo IP: chỉ đếm lần sai (20 lần đúng liên tiếp của nhiều người sau cùng NAT không bị chặn). Lần bị chặn không ghi vào `login_attempts`, nên spam khi đang bị khoá không kéo dài thời gian khoá.
  - Lần sai thứ 5 trả luôn thông báo khoá "Bạn đã nhập sai nhiều lần. Thử lại sau 15 phút, hoặc đặt lại mật khẩu." (kiểm tra lại sau khi ghi lần sai). Khi đang bị khoá thì không chạy bcrypt, kể cả mật khẩu đúng.
  - Email không tồn tại vẫn so bcrypt với một hash giả cost 12 (`DUMMY_HASH`) và vẫn ghi `login_attempts`. Tài khoản bị admin khoá chỉ được báo "đang bị khoá" khi mật khẩu đúng; sai thì báo như mọi lần sai.
  - IP: lấy phần tử **cuối** của `X-Forwarded-For` (do proxy gần nhất thêm vào), không có thì `X-Real-IP`, không có nữa thì `"unknown"`. IP `"unknown"` không bị giới hạn theo IP (để mọi người không bị khoá chung). Không có reverse proxy phía trước thì header này giả được; giới hạn theo email vẫn còn nguyên.
  - Quên mật khẩu 3 lần / giờ: đếm số dòng `password_reset_tokens` của tài khoản tạo trong 1 giờ. Quá giới hạn, email không tồn tại, tài khoản bị khoá: đều trả **cùng một** thông báo như khi gửi thành công (mục 7.1), chỉ là không gửi thư. Gửi liên kết mới thì các liên kết cũ chưa dùng bị vô hiệu.
  - Bổ sung sau soát cuối: lần thử được ghi trước khi so mật khẩu, xem "Sau soát cuối, giới hạn khi nhiều request cùng lúc".
- Hệ quả: test integration `auth-rate-limit.test.ts` kiểm cả 5 lần sai theo email, 20 lần theo IP, và mở khoá sau 15 phút (bằng tham số `now`).

## 2026-12-21: Phase 3, luồng tài khoản
- Đăng ký: không có ô "nhập lại mật khẩu", thay bằng nút Hiện/Ẩn (`PasswordInput`, `aria-pressed`). Đăng ký xong đăng nhập luôn và chuyển tới `next` (mặc định `/account`). Email trùng: báo ngay ở ô email (có bắt cả `ER_DUP_ENTRY` khi hai request đua nhau). `email_verified_at` để trống: PLAN không có bước xác minh email.
- Đặt lại mật khẩu thành công: xoá mọi session (kể cả phiên trên chính trình duyệt đó), xoá cookie và chuyển về `/login?reset=1` (hiện "Đã đặt mật khẩu mới"), không tự đăng nhập. Liên kết đã dùng/hết hạn/sai hiện "Liên kết không dùng được nữa" kèm nút gửi liên kết mới. Trang có `referrer: no-referrer` để token không lộ qua header Referer.
- Đổi mật khẩu: giữ phiên hiện tại, xoá mọi phiên khác và vô hiệu các liên kết đặt lại còn hạn; báo "N thiết bị khác đã bị đăng xuất". Mật khẩu mới phải khác mật khẩu cũ. Mật khẩu: ≥ 8 ký tự, có chữ (`\p{L}`) và số, tối đa 72 byte UTF-8 (giới hạn của bcrypt).
- Hồ sơ: chỉ sửa họ tên và số điện thoại (chuẩn hoá về dạng `0xxxxxxxxx`, nhận cả `+84`). Email không đổi được ở Phase 3 vì cần xác minh lại.
- `next` sau đăng nhập (`safeNextPath`): phải bắt đầu bằng `/`, không `//`, không `\`, không ký tự điều khiển, ≤ 512 ký tự, cùng origin; không quay lại chính các trang auth. Sai thì về `/account`.
- Người đã đăng nhập mở `/login`, `/register` thì bị chuyển tới `next`. `/forgot-password` và `/reset-password` vẫn mở được (đặt lại xong thì phiên đó cũng bị xoá như mọi phiên khác).
- Action auth/tài khoản trả `ActionResult` kèm `values` (giá trị đã nhập, trừ mật khẩu) để form giữ dữ liệu khi lỗi. Lỗi focus vào ô lỗi đầu tiên (`useFocusFirstError`). Hồ sơ lưu xong gọi `refresh()` (header đổi tên ngay); action Phase 3 không có `updateTag` vì chưa có dữ liệu nào được cache theo tag (phiên không cache).
- `TODO(phase-5)` trong `loginAction`/`registerAction`: gộp giỏ khách vào giỏ user.

## 2026-12-21: Phase 3, `/admin` và người không đủ quyền
- Bối cảnh: mục 7.4 muốn khách hàng vào `/admin` nhận `notFound()`. Với `cacheComponents`, kiểm tra quyền đọc cookie + DB nên phải nằm trong `<Suspense>`; theo docs `file-conventions/loading.md` ("Status codes"), `notFound()` gọi sau khi đã stream thì HTTP status vẫn là 200, Next chèn `<meta name="robots" content="noindex">`. `proxy.ts` không được đọc DB nên không biết vai trò.
- Quyết định: `src/app/admin/layout.tsx` bọc nội dung trong `<Suspense><StaffOnly>` gọi `requireRole(["staff","admin"])`; trang con vẫn tự gọi `requireRole` (Phase 8 thêm luật riêng admin). Chưa đăng nhập: proxy chuyển tới `/login?next=/admin`. Khách hàng: thấy đúng trang 404 của KeyHaus ("Không có trang nào ở địa chỉ này"), noindex, không có chữ nào về admin; HTTP status 200. `/admin/page.tsx` chỉ là trang chờ có `TODO(phase-8)`.
- Hệ quả: test integration `authorization.test.ts` kiểm `requireRole` ném `notFound` cho customer, redirect cho người chưa đăng nhập. Ở `next dev`, mỗi lần customer mở `/admin` server log in "Could not validate `instant`… NEXT_HTTP_ERROR_FALLBACK;404": đó là bước kiểm tra instant navigation của dev gặp đúng cái 404 mong muốn, production không có.

## 2026-12-21: Phase 3, mailer và `/dev/mailbox`
- Mọi thư đều ghi `outbox_emails` trước. `SMTP_HOST` trống: dòng có `status = 'dev'` và không gửi đi đâu. Có SMTP: `queued` → gửi qua nodemailer (import động) → `sent` hoặc `failed` (chỉ log id của thư, không log nội dung/token). Cách gửi và thử lại đã đổi, xem "Sau soát cuối, gửi thư". Thư có bản HTML (màu inline theo token paper/ink, escape mọi giá trị) và bản text.
- `/dev/mailbox` liệt kê 50 thư mới nhất; `/dev/mailbox/[id]` hiện người nhận, chủ đề, danh sách liên kết trong thư (liên kết tới `APP_URL` đổi thành đường dẫn tương đối để bấm được ở bất kỳ cổng nào), bản HTML trong `<iframe sandbox>` (`srcDoc`, `<base target="_blank">`) và bản text. Trang quên mật khẩu hiện link "Mở hộp thư dev" khi không phải production.
- Ngoài layout `dev/layout.tsx` (Phase 2), hai trang mailbox gọi thêm `devOnly()` (`src/app/dev/dev-only.ts`) và `src/lib/data/dev-mailbox.ts` ném lỗi ở production: khi `next build` prerender, layout và page render song song nên `notFound()` của layout không chặn được truy vấn của page (build từng lỗi đúng chỗ này).

## 2026-12-21: Phase 3, component và tiện ích thêm
- `Alert` (info/ok/danger, `role="alert"` cho lỗi, `role="status"` cho thông tin), `PasswordInput`, `FormSkeleton`, hook `useFocusFirstError`, `HeaderAccount` (header: "Đăng nhập" hoặc chữ cái đầu + tên, `aria-label="Tài khoản của …"`, khung xương cùng kích thước khi đang tải).
- Menu tài khoản chỉ liệt kê trang đã có (Tổng quan, Hồ sơ, Đổi mật khẩu, Đăng xuất); `TODO(phase-5..7)` cho địa chỉ, đơn hàng, đổi trả, yêu thích, điểm. Trang tổng quan hiện email, số điện thoại, điểm (kèm giá trị quy đổi), ngày tham gia, link "Vào trang quản trị" cho staff/admin; `TODO(phase-6)` cho đơn gần đây.
- Logic thuần thêm vào `src/lib/domain`: `rate-limit.ts`, `datetime.ts` (định dạng giờ Việt Nam `Asia/Ho_Chi_Minh`, "14:05 19/12/2026"). Schema zod dùng chung ở `src/lib/validation/` (email chuẩn hoá chữ thường, tên gộp khoảng trắng, số điện thoại VN).
- Test integration giả lập `next/headers`, `next/navigation`, `next/cache` (`tests/integration/helpers/next-request.ts`): mỗi "trình duyệt" có hũ cookie riêng, `redirect()`/`notFound()` ném tín hiệu để test bắt. Không đổi schema, không có migration mới.

## 2026-12-21: Merge vào `main` sau Phase 2 và Phase 3
- Bối cảnh: người dùng nhắn "ok, vậy merge luôn cho tôi" khi Phase 3 đang chạy.
- Quyết định: fast-forward `main` trên GitHub lên commit đã xanh: Phase 2 (`e997adb`) ngay lúc đó, Phase 3 khi cổng kiểm tra xanh. Chỉ fast-forward, không force, không tạo PR, không push tag.
- Hệ quả: `main` có Phase 0–3. Phase sau vẫn làm trên `claude/keyhaus-build`, merge khi người dùng yêu cầu.

## 2026-12-22: Phase 4, cache catalog
- Bối cảnh: catalog, giá và tồn được cache; dữ liệu đổi khi admin sửa (Phase 8) hoặc có đơn (Phase 6), và khi flash sale bắt đầu/kết thúc theo giờ.
- Quyết định: mọi hàm đọc catalog nằm ở `src/lib/data/catalog.ts` với `'use cache'`, profile `catalog` trong `next.config.ts` (stale 5 phút, revalidate 5 phút, expire 1 ngày) và tag `catalog`, `home`, `product:<id>`. Danh sách cũng gắn tag của từng sản phẩm đang hiện. Truy vấn thuần ở `catalog-queries.ts`, `product-list.ts`, `product-cards.ts` (không phụ thuộc Next, test integration gọi thẳng).
- Flash sale trong trang cache: dữ liệu mang theo khung giờ và mốc `asOf`; client (`useSalePhase`) tự đổi giá theo đồng hồ người xem khi sale bắt đầu/kết thúc. Lọc và sắp xếp theo giá dùng `products.min_price`, không tính giá flash.
- `generateStaticParams` phải có ít nhất một phần tử: DB trống thì trả slug giữ chỗ `__none__` (ra 404) để `next build` không lỗi.
- Hệ quả: Phase 5/6/8 đổi giá, tồn, sản phẩm thì gọi `updateTag` theo `src/lib/data/cache-tags.ts`. Giá trên trang chỉ để hiển thị, giỏ và đơn phải tính lại từ DB.

## 2026-12-22: Phase 4, tìm kiếm
- Bối cảnh: `toBooleanModeQuery` của PLAN 6.12 nối các từ theo kiểu OR, nên "nordkey 75" trả về mọi sản phẩm có một trong hai từ. FULLTEXT cũng bỏ qua từ quá ngắn.
- Quyết định: thử ba bước, dừng ở bước đầu tiên có kết quả: (1) khớp đủ mọi từ, từ ngắn dùng LIKE; (2) truy vấn OR đúng như PLAN; (3) `LIKE %q%`. Trang tìm kiếm nói rõ khi kết quả chỉ khớp một phần.
- `/search` không có từ khoá thì liệt kê toàn bộ sản phẩm. `/search` để noindex.

## 2026-12-22: Phase 4, nghĩa của bộ lọc
- Trong một nhóm là OR, giữa các nhóm là AND. Số đếm cạnh mỗi lựa chọn không tính bộ lọc của chính nhóm đó; lựa chọn có 0 kết quả bị khoá.
- Khoảng giá so với `min_price`. Sản phẩm "đang bán" = `active` và có ít nhất một biến thể `active`. Danh mục cha gồm cả sản phẩm của danh mục con.

## 2026-12-22: Phase 4, trang sản phẩm
- Chọn biến thể có thứ bậc: nhóm đứng trước quyết định nhóm sau, nhóm đầu không bao giờ bị khoá. Tổ hợp không tồn tại thì khoá; tổ hợp hết hàng vẫn chọn được (gạch ngang) để bấm "Báo khi có hàng". Biến thể đang chọn nằm trên URL `?v=SKU`; mặc định là biến thể còn hàng đầu tiên. Thứ tự nhóm lấy từ tên biến thể vì MySQL sắp lại khoá JSON.
- Nút "Thêm vào giỏ" và "Mua ngay" bị khoá, kèm câu "Giỏ hàng chưa mở nên hiện chưa đặt mua được trên trang này." `TODO(phase-5)`: nối action thêm vào giỏ rồi bỏ câu này. Không giả vờ đã thêm.
- Chỉ lộ số tồn chính xác khi còn ≤ 5. Tên người đánh giá/hỏi rút gọn dạng "Trang N.".
- Form đặt câu hỏi để Phase 7 (`TODO(phase-7)`), Phase 4 chỉ hiện hỏi đáp đã trả lời.

## 2026-12-22: Phase 4, yêu thích, báo có hàng, vừa xem, so sánh
- Trang `/account/wishlist` làm luôn ở Phase 4 để nút Yêu thích có chỗ xem lại. Hai action của phase này không gọi `updateTag`: yêu thích và đăng ký báo hàng luôn đọc theo request, không cache.
- Báo khi có hàng: mỗi cặp (biến thể, email) một lượt chờ, chống trùng bằng khoá dòng biến thể; tối đa 20 lượt chờ mỗi email vì form này công khai. Phase 4 chỉ lưu đăng ký, việc gửi email thuộc phase xử lý nhập kho.
- Vừa xem và so sánh chỉ lưu id trong `localStorage`; thẻ sản phẩm lấy lại từ `/api/products` nên giá luôn mới. `/compare?ids=` chia sẻ được, mở `/compare` trống thì lấy id từ `localStorage`.

## 2026-12-22: Phase 4, giao diện
- Hero: chữ nằm cạnh ảnh, không đè lên ảnh (ảnh do admin tải lên, không kiểm soát được độ tương phản); tối đa 2 banner, không carousel. Chia hai cột từ `xl` để ảnh không bị cắt.
- Thêm token `photo`/`photo-ink`: nền trắng cho ảnh sản phẩm ở cả hai giao diện.
- `SearchForm` thành client component (combobox gợi ý). Vẫn là form GET `/search` nên chạy được khi chưa có JS.
- 404 trong nhóm `(shop)` có file riêng `(shop)/not-found.tsx`: dùng chung `not-found.tsx` gốc thì header và footer hiện hai lần. Với trang động, lần mở đầu tiên của một slug sai có thể trả HTTP 200 kèm `noindex` vì đã bắt đầu stream (đúng như docs `loading.md`, mục "Status codes").

## 2026-12-22: `useEarlyChoices`, giữ lựa chọn bấm trước khi trang hydrate
- Bối cảnh: thử với Playwright thấy bấm radio/checkbox trước khi hydrate xong thì ô đổi trên màn hình nhưng React không gọi `onChange`: lọc không chạy, còn radio biến thể thì kẹt (bấm lại cũng không ăn).
- Quyết định: hook `src/components/ui/use-early-choices.ts` phát lại các lựa chọn đó đúng một lần sau hydrate. Biến thể dùng `useOptimistic` để nút đổi ngay, không chờ URL.
- Hệ quả: form có radio/checkbox điều khiển bởi React ở phase sau nên dùng lại hook này. Mới kiểm bằng script ngoài repo (CPU giảm 1x, 4x, 8x, và bấm Back về danh sách đã lọc); Phase 10 nên thêm vào E2E.
- Cùng đợt này sửa `useModalDialog`: đóng dialog khi rời trang, vì Next giữ trang cũ ở trạng thái ẩn và dialog còn mở sẽ khoá trang mới.

## 2026-12-22: Phase 5, luật tiền nằm trong `src/lib/domain`
- `pricing.ts` (giá dòng, tách dòng, `computeOrderTotals`), `coupon.ts`, `points.ts`, `shipping.ts`, `cart.ts`: hàm thuần, thời gian là epoch ms, tiền là số nguyên VND. Phase 6 dùng lại đúng `computeOrderTotals` cho checkout và đặt hàng.
- Giới hạn 2 suất flash sale tính theo từng biến thể trong một đơn. Một biến thể xuất hiện hai lần trong đầu vào thì hàm ném lỗi, vì sẽ được hưởng giới hạn hai lần.
- `shippingFee` là `null` khi chưa có địa chỉ và chưa đủ điều kiện miễn phí; lúc đó `total` chưa gồm phí ship. Đơn đủ 1.000.000₫ hoặc có mã miễn phí ship thì là 0 ngay cả khi chưa có địa chỉ.
- Điểm yêu cầu vượt mức cho phép thì hạ xuống mức tối đa kèm cảnh báo; dưới 50 hoặc không phải bội số của 10 thì dùng 0 điểm kèm cảnh báo. Hoàn tiền nhiều lần thu hồi điểm theo tỷ lệ cộng dồn, tổng luôn bằng đúng số điểm của đơn.
- Xoá `scripts/seed/order-math.ts` (bản chép tạm); seed gọi thẳng domain. Đã so dữ liệu seed trước và sau ở 3 mốc thời gian: giống hệt từng byte. Các phép thử của file cũ chuyển sang `coupon`, `points`, `shipping` trong `tests/unit`.

## 2026-12-22: Phase 5, cột `cart_items.price_seen`
- Bối cảnh: mục 6.10 đòi cảnh báo "Giá đã thay đổi từ X thành Y" nhưng schema mục 5.4 không lưu giá khách đã thấy.
- Quyết định: thêm cột nullable `price_seen` (migration `0002_cart_price_seen`), server ghi khi thêm vào giỏ. Cảnh báo giữ nguyên tới khi khách bấm "Đồng ý giá mới"; đổi số lượng không làm mất cảnh báo. Cột này chỉ để so sánh, không bao giờ dùng để tính tiền.

## 2026-12-22: Phase 5, giỏ khách và gộp giỏ
- Cookie `kh_cart` giữ token gốc, `carts.guest_token` chỉ lưu SHA-256 của nó (như bảng `sessions`). Chưa thêm món nào thì không tạo giỏ, không đặt cookie. Hạn 30 ngày tính lại sau mỗi lần đổi giỏ.
- Server Action của giỏ không gọi `requireUser` vì khách chưa đăng nhập cũng có giỏ. Chủ giỏ lấy từ phiên đăng nhập, không có thì từ cookie; action chỉ nhận `variantId`, số lượng, mã giảm giá. Giỏ không nằm trong cache nên dùng `refresh()`, không có tag để `updateTag`.
- Gộp giỏ chạy trong một transaction, khoá giỏ khách trước rồi giỏ user, nên hai lần đăng nhập cùng lúc chỉ gộp một lần. Biến thể trùng: cộng rồi chặn ở `min(10, stock)`, riêng khi đã hết hàng thì giữ 1 chiếc để không tự xoá dòng. Dòng không trùng chuyển nguyên trạng kèm cảnh báo nếu có.
- Gộp lỗi thì vẫn đăng nhập được: ghi log, giữ giỏ khách và cookie để lần đăng nhập sau gộp tiếp.
- Thêm vượt mức thì từ chối cả lượt kèm lý do, không thêm một phần. Giảm số lượng luôn được phép. Tối đa 50 sản phẩm khác nhau trong giỏ.
- Sau soát cuối (N8): gộp giỏ cũng dừng ở 50. Biến thể trùng vẫn cộng, chỗ còn lại dành cho món khách thêm sau cùng. Món không vừa nằm lại trong giỏ khách của trình duyệt đó (cookie giữ nguyên, tính lại 30 ngày), không bị xoá. Đăng nhập mà còn món nằm lại thì chuyển tới `/cart` thay cho trang đang định tới, ở đó có thông báo ghi tên từng món với nút "Thêm vào giỏ" (gộp lại lần nữa) và "Bỏ các sản phẩm này". Không cắt bớt âm thầm và cũng không cho giỏ vượt 50, vì trang checkout khoá từng dòng khi đặt hàng.

## 2026-12-22: Phase 5, dòng có vấn đề và mã giảm giá
- Dòng ngừng bán, hết hàng hoặc vượt tồn vẫn nằm trong giỏ nhưng không tính vào tổng, ghi "Chưa tính vào đơn". Phase 6 phải chặn thanh toán khi `blockedLines > 0`.
- `kh_coupon` chỉ lưu mã (httpOnly, 7 ngày), mỗi lần đọc giỏ đều kiểm lại đủ 6 bước. Mã bị từ chối lúc nhập thì không lưu. Mã đã lưu mà giỏ không còn đủ điều kiện thì hiện lý do, không giảm tiền, tự có hiệu lực lại khi đủ. Đăng xuất thì xoá cookie này.
- Khách chưa đăng nhập không kiểm được bước 5 (số lần đã dùng), nên bước này có hiệu lực sau khi đăng nhập và phải kiểm lại ở checkout.

## 2026-12-22: Phase 5, giao diện giỏ
- Icon giỏ là link tới `/cart`; khi JS đã chạy thì mở mini cart và đọc lại giá, tồn. Badge đếm tổng số chiếc, đổi ngay bằng `useOptimistic`.
- "Mua ngay" thêm vào giỏ rồi sang `/cart`, vì trang thanh toán thuộc Phase 6 (`TODO(phase-6)`). Nút "Thanh toán" ở `/cart` đang khoá và nói rõ trang thanh toán chưa mở.
- Bấm "Thêm vào giỏ" trước khi trang hydrate: React giữ lại và gửi sau. Form mang theo cả lựa chọn biến thể và số lượng để không gửi nhầm biến thể mặc định. Riêng bản dự phòng tĩnh của `<Suspense>` (hiện khoảng 300ms) bị thay cả form nên nút ở đó bị khoá. Form mua không được có `key` theo biến thể, dựng lại form là mất lần bấm đang chờ. Mới kiểm bằng script ngoài repo; Phase 10 nên đưa vào E2E.

## 2026-12-22: Merge vào `main` sau Phase 5, tạm dừng giữa Phase 6
- Bối cảnh: người dùng nhắn "merge xong dừng đi bro" khi Phase 6 vừa bắt đầu.
- Quyết định: fast-forward `main` lên bản Phase 5 đã xanh. Chỉ fast-forward, không force, không tạo PR, không push tag. Code dở của Phase 6 lưu thành commit `wip(orders)` trên `claude/keyhaus-build`, không đưa vào `main`.
- Hệ quả: `main` có Phase 0–5. Nhánh làm việc đi trước `main` một commit wip.

## 2026-12-23: Phase 6, chống đặt trùng và chống tổng tiền cũ
- Bối cảnh: mục 5.5 không có cột nào cho idempotency key của mục 6.7.
- Quyết định: thêm `orders.idempotency_key` với unique `(user_id, idempotency_key)` (migration `0003_orders_idempotency_key`). Key sinh mới mỗi lần đọc trang checkout. Gửi lại cùng form thì trả về đúng đơn đầu tiên và mở trang kết quả của nó.
- Form đặt hàng không gửi số tiền nào. Nó gửi lại `quote`: SHA-256 của hàng, giá, mã, điểm, phí ship, tổng và địa chỉ mà khách đang thấy. Server tính lại hết trong transaction, khác một chút là từ chối, báo tổng mới và không tự đặt, kể cả khi giá giảm.
- Địa chỉ và số điểm đã chọn nằm trong cookie phiên httpOnly `kh_checkout`, xoá khi đặt xong hoặc đăng xuất. Mỗi lần đổi là một Server Action rồi `refresh()`, nên tổng tiền, `quote` và key luôn đến cùng một lượt từ server.

## 2026-12-23: Phase 6, thứ tự khoá
- Đặt, hủy, thanh toán, job quá hạn chạy READ COMMITTED và khoá theo một thứ tự: user, giỏ, đơn, payments, biến thể (id tăng dần), suất flash sale (id tăng dần), coupon. Vẫn giữ các UPDATE có điều kiện của mục 6.7 và một lần thử lại khi deadlock.
- Khoá dòng user trước nên hai thao tác của cùng một khách luôn nối tiếp nhau: điểm và mã dùng một lần không thể tiêu hai nơi.

## 2026-12-23: Phase 6, tiền tới sai lúc
- IPN báo thành công sau khi đơn đã hủy: ghi payment `success`, đơn vẫn hủy và không tự hồi sinh (kho có thể đã bán cho người khác), `payment_status = paid` hiện là "Đã thanh toán, chờ hoàn tiền", thêm dòng timeline và gửi email. Trả `00` cho VNPay. Phase 8 cần có chỗ cho admin hoàn khoản này.
- Đơn đã trả tiền mà nhận thêm một giao dịch thành công nữa: ghi lại giao dịch, thêm dòng "cần hoàn lại" vào timeline và gửi email.
- IPN thành công tới sau hạn 15 phút nhưng đơn chưa bị hủy thì đơn vẫn nhận tiền, vì kho còn đang giữ. IPN và job hủy đụng nhau: bên nào khoá được trước thì thắng trọn vẹn.
- Giao dịch thất bại (gồm cả khách bấm hủy ở VNPay, mã 24) làm đơn hủy ngay theo mục 6.5. Riêng lần thanh toán cũ thất bại muộn thì không hủy đơn đã có lần thanh toán mới hơn.
- "Thanh toán lại" với VNPay thật tạo `txn_ref` mới (đuôi `-2`, `-3`) nhưng giữ hạn 15 phút ban đầu; ở chế độ giả lập thì mở lại giao dịch đang chờ.
- Đơn VNPay hủy khi chưa trả tiền có `payment_status = failed`.

## 2026-12-23: Phase 6, VNPay và chế độ giả lập
- Route IPN gọi `await connection()` ở dòng đầu. Thiếu dòng này, `next build` khi `.env` trống sẽ đóng băng câu trả lời 404; sau đó có thêm khoá VNPay lúc chạy thì IPN vẫn 404 và mất tiền của khách. Đã kiểm bằng build giả lập rồi `next start` với khoá giả.
- Chế độ giả lập: IPN trả 404, server in cảnh báo lúc khởi động (`src/instrumentation.ts`). Có khoá VNPay thì trang giả lập là 404 và action của nó cũng từ chối.
- Trang kết quả chỉ hiện trạng thái trong DB. Tham số VNPay gắn vào link quay về, nếu đúng chữ ký, chỉ đổi câu chữ thành "Đang chờ VNPay xác nhận" và trang tự đọc lại mỗi 4 giây trong 2 phút.

## 2026-12-23: Phase 6, email và job
- Email đơn COD xếp hàng lúc đặt, đơn VNPay lúc tiền về. Thư ghi vào `outbox_emails` trong cùng transaction với đơn, gửi sau khi commit. Thư chưa gửi được thì `npm run jobs` gửi. Cách hai tiến trình tránh gửi trùng đã đổi, xem "Sau soát cuối, gửi thư".
- Đơn quá hạn bị hủy theo ba đường: khách mở trang đơn hoặc trang kết quả của mình, bấm thanh toán lại, hoặc `npm run jobs`. Đường thứ tư thêm sau soát cuối: nhân viên mở trang đơn. Không có tiến trình nền trong app nên server thật cần cron chạy `npm run jobs` mỗi phút tới vài phút.
- `npm run jobs` chạy ngoài Next nên không gọi được `updateTag`; trang sản phẩm hiện tồn kho mới trễ tối đa 5 phút. Hủy trong lúc render trang thì làm mới tag qua `after()`.
- `coupon_redemptions.discount_amount` của mã miễn phí ship ghi đúng phần phí ship đã được bớt. Sau soát cuối (N3): đơn đủ 1.000.000₫ đã được miễn phí ship thì mã này không được tính là đã dùng (không trừ lượt, không ghi redemption, đơn không ghi mã). `computeOrderTotals` quyết định việc đó, nên giỏ, checkout và đặt hàng luôn giống nhau. Mã vẫn nằm trong cookie, ô mã giảm giá ghi "chưa cần dùng mã này", và tự có tác dụng khi đơn xuống dưới 1.000.000₫. Đặt hàng xong thì cookie vẫn xóa như mọi mã khác.

## 2026-12-23: Phase 6, sổ địa chỉ
- Tối đa 10 địa chỉ. Địa chỉ đầu tiên luôn là mặc định; xoá địa chỉ mặc định thì địa chỉ mới nhất lên thay. Ô xã/phường là ô nhập tự do, có gợi ý (`<datalist>`) khi bảng `wards` có dữ liệu.
- Địa chỉ, đơn, hoá đơn, trang kết quả của người khác đều ra trang 404 như không tồn tại. HTTP status là 200 kèm `noindex` vì trang đã bắt đầu stream (giống Phase 3).

## 2026-12-23: Phase 6, slug giữ chỗ luôn đứng đầu `generateStaticParams`
- Bối cảnh: thử trên bản production thấy sau mỗi `updateTag`, lượt xem kế tiếp của đúng một sản phẩm (slug đầu tiên) hiện giá và tồn kho từ lúc build. Next 16.5 nạp cache của shell chung `/p/[slug]` bằng dữ liệu của mục đầu tiên lúc build, và lượt xem đầu sau khi tag hết hạn dựng từ shell đó.
- Quyết định: `slugParams` luôn trả `__none__` (trang 404, noindex, không có trong sitemap) trước các slug thật, áp dụng cho sản phẩm, danh mục và thương hiệu. Test đơn vị cũ của hàm này đổi theo hành vi mới.

## 2026-12-23: Phase 7, đổi trả
- Yêu cầu bị `rejected` trả lại số lượng: khách vẫn đang giữ hàng nên được gửi yêu cầu mới cho đúng số đó, miễn là còn trong 7 ngày. Mọi trạng thái khác (`requested`, `approved`, `received`, `refunded`) đều giữ số lượng.
- Hạn 7 ngày tính tới từng mili giây: đúng `delivered_at + 7 ngày` là hết hạn, trùng lúc đơn tự hoàn tất. Đồng hồ quyết định chứ không chỉ trạng thái, nên đơn quá hạn mà chưa ai mở (vẫn ghi `delivered`) cũng bị từ chối.
- Số lượng tính theo từng dòng đơn, không gộp theo biến thể. Một biến thể bị flash sale tách làm hai dòng thì mỗi dòng có giá và giới hạn riêng.
- Gửi yêu cầu giữ khoá user rồi khoá đơn (`lockOwnOrder`) từ lúc đếm tới lúc ghi. Phase 8 đổi trạng thái yêu cầu cũng phải khoá đơn trước.
- Mã yêu cầu `RTyyMMdd-XXXXX`, cùng cách sinh với mã đơn. Form nằm ở `/account/orders/[code]/return`.
- `admin_note` chỉ hiện cho khách khi yêu cầu bị từ chối, số tiền hoàn chỉ hiện khi đã `refunded`. Form không ước tính số tiền hoàn vì admin là người nhập số đó.
- Khách nhận email khi gửi yêu cầu. Email của các bước admin làm thuộc Phase 8.

## 2026-12-23: Phase 7, đánh giá
- 30 ngày sửa tính từ lúc đăng lần đầu (`created_at`), sửa không gia hạn thêm. Đúng 30 ngày là hết.
- Đánh giá bị shop ẩn: tác giả vẫn thấy và sửa được, nhưng nó vẫn ẩn và vẫn chiếm chỗ đánh giá duy nhất. Nếu không thì sửa hoặc viết lại là cách lách việc bị ẩn.
- Rating tính lại bằng `refreshRating()` (`src/lib/after-sales/reviews.ts`): khoá dòng sản phẩm rồi mới AVG/COUNT trên review `published`. Phase 8 ẩn/hiện review phải gọi hàm này trong `ORDER_TX`, rồi `updateTag(productTag(id))`. Khoá sản phẩm đứng sau khoá user.
- Trang sản phẩm và danh sách đang chứa sản phẩm đó hiện rating mới ngay. Danh sách sắp theo đánh giá mà chưa chứa sản phẩm thì trễ tối đa 5 phút.

## 2026-12-23: Phase 7, hỏi đáp và điểm
- 5 câu/ngày tính trên mọi sản phẩm, theo ngày ở Việt Nam (đổi lúc 0 giờ, không phải 24 giờ trượt). Gửi lại đúng câu đang chờ trả lời thì không tạo câu mới và không tốn lượt.
- Người hỏi thấy câu đang chờ của mình ngay dưới form; người khác chỉ thấy khi đã có trả lời.
- Ghi chú của lần admin cộng/trừ điểm hiện cho khách trong lịch sử điểm. Phase 8 cần nói rõ điều này ở form chỉnh điểm.

## 2026-12-23: Phase 8, quyền và khung action admin
- Mọi Server Action admin đi qua `adminAction()` (`src/lib/admin/action.ts`): zod, `requireRole`, logic, `updateTag`, `refresh()`. Quyền được kiểm trước khi nói kết quả zod, nên người không có quyền gửi gì cũng nhận đúng 404.
- `tests/integration/admin-permissions.test.ts` liệt kê mọi action, route và trang admin kèm vai trò được dùng, gọi thẳng từng cái bằng khách vãng lai, customer, staff, admin. Thêm cái mới mà quên khai báo hoặc quên kiểm quyền thì test đỏ. Đã thử gỡ `requireRole` để chắc là test bắt được.
- Bản ghi không còn thì hiện thông báo trong khung admin; sai vai trò thì 404 như không tồn tại.
- `audit()` nhận transaction, nên không có bản ghi nào cho thay đổi bị rollback. `diffFields` bỏ mọi trường có tên chứa password, hash, token, secret.

## 2026-12-23: Phase 8, dashboard
- Doanh thu tính cả đơn (đã trừ mã và điểm, gồm phí ship) vào ngày nhận tiền theo giờ Việt Nam: `COALESCE(paid_at, delivered_at)`. Tiền hoàn cho hàng trả không trừ lại, dưới biểu đồ có ghi rõ.
- Top 10 xếp theo số lượng bán trong 30 ngày. "Đổi trả chờ xử lý" gồm `requested`, `approved`, `received`. Có thêm ô "Cần hoàn tiền" dẫn thẳng tới danh sách đơn đã lọc.

## 2026-12-23: Phase 8, hoàn tiền thanh toán
- Bối cảnh: tiền VNPay tới sau khi đơn hủy, và lần thanh toán dư (Phase 6), cần chỗ theo dõi.
- Quyết định: thêm `payments.refunded_at`, `payments.refunded_by` (migration `0004`). Danh sách đơn lọc được "Cần hoàn tiền"; trang đơn chỉ cho đánh dấu đúng giao dịch thừa. App không gọi API hoàn tiền của VNPay: nhân viên chuyển tiền rồi mới đánh dấu. Đơn hủy không còn khoản nào phải trả thì `payment_status = refunded`. Khách nhận email và thấy dòng trong timeline.

## 2026-12-23: Phase 8, đơn và đổi trả
- Hủy đơn từ bước đã xác nhận trở đi bắt buộc có lý do. Mã vận đơn bắt buộc khi giao, sửa được khi đang giao.
- Số tiền hoàn của đổi trả từ 1₫ tới tổng đơn trừ các lần hoàn trước; form gợi ý phần tiền của hàng trả sau giảm giá. Sau soát cuối (N1): khi không còn khoản nào phải hoàn (lần trước đã hoàn đủ đơn, hoặc mã và điểm đã trả hết phần hàng này) thì nhận 0₫ để đóng yêu cầu, thư và diễn biến đơn nói rõ là không có khoản hoàn. Còn tiền phải hoàn thì 0₫ vẫn bị từ chối. Chỉ khi hoàn đủ cả đơn thì `payment_status` của đơn mới thành `refunded`.
- `admin_note` có hai nghĩa: hướng dẫn gửi hàng khi duyệt, lý do khi từ chối. Bổ sung cho Phase 7: hướng dẫn gửi hàng giờ hiện ở trang đổi trả của khách khi yêu cầu đang `approved`, vì chỉ gửi qua email thì mất thư là khách không biết gửi đi đâu.

## 2026-12-23: Phase 8, sản phẩm và ảnh
- Thêm `seo_title`, `seo_description` cho sản phẩm (migration `0004`), để trống thì dùng tên và mô tả ngắn.
- Tồn kho của biến thể đã có chỉ đổi ở trang Kho, form sản phẩm chỉ nhận tồn ban đầu của biến thể mới. Hai người cùng sửa một sản phẩm thì lần lưu sau thắng, nhật ký giữ cả hai lần.
- Không xóa cứng sản phẩm hay biến thể đã có đơn, đang ở trong flash sale, sản phẩm có đánh giá hoặc câu hỏi. Danh mục và thương hiệu còn sản phẩm cũng vậy. Biến thể chưa từng bán thì xóa được, kèm lịch sử kho của nó.
- Đổi slug làm hỏng link cũ, form có nhắc. Danh mục bị ẩn thì mất trang và mất khỏi menu, sản phẩm trong đó vẫn bán.
- Giá thường không được bằng hoặc thấp hơn giá của flash sale đang bật chưa kết thúc, cả ở form lẫn import. Thiếu luật này thì "giá sale" có thể cao hơn giá thường.
- Ảnh: sharp đọc nội dung thật (JPEG, PNG, WebP), xoay theo EXIF, bỏ metadata, thu nhỏ, ghi lại thành WebP với tên ngẫu nhiên trong `UPLOAD_DIR`, phục vụ qua `/api/uploads/[...path]` nên `next start` thấy ngay. File tải lên rồi không dùng không tự xóa. Triển khai nhiều máy thì `UPLOAD_DIR` phải là ổ dùng chung.
- `serverActions.bodySizeLimit` bằng `UPLOAD_MAX_MB` cộng 1 MB.

## 2026-12-23: Phase 8, import CSV
- Tối đa 1 MB và 1.000 dòng, UTF-8, ngăn cách bằng phẩy, chấm phẩy hoặc tab (đoán theo dòng tiêu đề). Cột lạ, cột trùng, thiếu cột bắt buộc thì từ chối cả file.
- Xác nhận gửi lại file, server phân tích lại từ đầu trong transaction, còn một dòng lỗi thì không ghi gì. Ô trống nghĩa là giữ nguyên, `stock` là số đếm mới (ghi chênh lệch vào `inventory_movements`), `compare_at_price = 0` là bỏ giá gạch, sản phẩm mới mặc định là nháp. Ảnh thêm sau trong form.

## 2026-12-23: Phase 8, kho
- Form gửi số chênh lệch chứ không gửi số tồn mới, nên hai người cùng nhập kho không ghi đè nhau. Nhập hàng phải là số dương, điều chỉnh phải có ghi chú.
- Thư "có hàng lại" gửi mỗi khi tồn đi từ 0 lên trên 0, bất kể vì nhập kho, import, hủy đơn hay hàng trả. Sau soát cuối (N2): lưu sản phẩm (form, nút trạng thái, import) cũng gửi cho ai còn chờ một biến thể đang bán và còn hàng, vì hàng nhập trong lúc ngừng bán thì chưa báo ai. `notified_at` giữ cho mỗi yêu cầu chỉ có một thư.

## 2026-12-23: Phase 8, coupon, banner, flash sale
- Coupon đã có người dùng thì không đổi mã và không xóa được, chỉ tắt; tổng lượt không đặt thấp hơn số đã dùng. Giảm phần trăm tối đa 90%.
- Link của banner chỉ nhận đường dẫn trong shop. Banner hẹn giờ đổi trễ tối đa 5 phút vì trang chủ được cache.
- Flash sale tạo ra ở trạng thái tắt, phải có ít nhất một biến thể mới bật được. Hai flash sale đang bật không được trùng giờ. Lúc bật kiểm lại giá và giờ dưới khoá. Biến thể đã có người mua giá sale thì không gỡ ra được, số suất không thấp hơn số đã bán. Flash sale đã kết thúc chỉ xem.

## 2026-12-23: Phase 8, người dùng
- Đổi vai trò và khóa giữ khoá mọi dòng admin (theo id) rồi mới kiểm luật, nên hai admin hạ quyền nhau cùng lúc thì chỉ một người thành công. Không ai tự đổi vai trò hay tự khóa mình.
- Khóa hoặc đổi vai trò xóa mọi session của người đó trong cùng transaction. Vai trò luôn đọc từ DB, không nằm trong cookie.
- Điều chỉnh điểm tối đa 100.000 điểm mỗi lần, ví không âm, ghi chú bắt buộc và form nói rõ là khách đọc được.

## 2026-12-23: Phase 8, đánh giá và hỏi đáp
- Trả lời câu hỏi lần đầu thì câu hỏi hiện công khai và khách nhận email; sửa câu trả lời không gửi lại. Câu đang ẩn phải hiện lại rồi mới trả lời. Hiện lại câu chưa có trả lời thì nó về hàng chờ.
- Trả lời đánh giá không gửi email (PLAN không yêu cầu) và không đổi `updated_at` của đánh giá.

## 2026-12-23: Phase 8, nhật ký và export
- Trang nhật ký tìm được theo mã đơn, SKU, tên, email vì log chỉ lưu id: tìm bản ghi trước (tối đa 100 mỗi loại) rồi lọc log. Tìm trong nội dung thay đổi là quét JSON, đủ nhanh ở cỡ một shop.
- `/api/admin/export/orders` là GET, stream từng 500 đơn theo con trỏ `(placed_at, id)`, dùng chung `orderFilterSql` với danh sách. Mỗi lần tải ghi `order.export` kèm bộ lọc vì file có tên, số điện thoại, địa chỉ khách. Ô bắt đầu bằng `=`, `+`, `-`, `@`, tab có thêm dấu nháy đơn; số tiền là số thật.
- Excel tự bỏ số 0 đầu của cột số điện thoại khi mở thẳng file. Giữ nguyên số 0 trong file chứ không dùng mẹo `="0912…"`, vì đó chính là công thức mà ta đang chặn.

## 2026-12-23: Phase 8, bẫy khi viết truy vấn Drizzle
- `db.select({...}).from(một_bảng)` bỏ tên bảng khỏi cột, nên subquery tương quan viết trong `select` so nhầm cột `id` (danh sách đơn từng hiện sai "Số món"). Dùng truy vấn riêng có `GROUP BY`.
- Khi viết script Playwright đừng chờ `networkidle` từ lần tải trang thứ hai: prefetch của Next lấy từ cache trình duyệt để ngỏ body nên không bao giờ "idle". Chờ nội dung. Trên trang admin dùng `h1:visible` vì `main` nằm ở layout.

## 2026-12-23: Phase 9, security headers và CSP
- Bối cảnh: PLAN muốn CSP "cơ bản nếu kịp". Nonce phải sinh theo từng request nên mọi trang thành động, mất shell tĩnh của `cacheComponents` (docs Next `guides/content-security-policy.md`). Hash cũng không dùng được: Next stream dữ liệu bằng script inline, nội dung mỗi request một khác. SRI của Next chỉ lo script có `src`.
- Quyết định: CSP tĩnh ở `src/lib/security-headers.ts`, nối vào `next.config.ts`. `script-src` giữ `'unsafe-inline'`, phần còn lại siết chặt: chỉ nguồn của mình, `script-src-attr 'none'` (chặn `onerror=`), không eval, `object-src`/`frame-ancestors 'none'`, `base-uri 'self'`. `next dev` thêm `'unsafe-eval'` và `ws:`.
- `form-action` có thêm origin của `VNPAY_URL`: bấm đặt hàng trước khi trang hydrate là một form post thật, trình duyệt áp luật này cho cả lần chuyển hướng tới VNPay.
- `/api/uploads/*` không nhận CSP chung vì route đó tự gửi `default-src 'none'; sandbox`. Bốn header còn lại vẫn có.
- HSTS (1 năm) và `upgrade-insecure-requests` chỉ khi build production với `APP_URL` là https. Không có `includeSubDomains` hay `preload`, vì app không biết các tên miền con khác có https chưa.
- Hệ quả: Next ghi `headers()` vào bản build, đổi `APP_URL` hoặc `VNPAY_URL` phải build lại. CSP này không chặn được script inline bị chèn vào HTML; lớp chặn chính vẫn là React escape, markdown tự viết không cho HTML, JSON-LD escape `<`.

## 2026-12-23: Phase 9, loading UI
- Không thêm `loading.tsx`. Mọi trang có dữ liệu đã dùng `<Suspense>` đặt sát phần dữ liệu, nhờ đó tiêu đề và khung trang nằm trong shell tĩnh; `loading.tsx` bọc cả trang sẽ thay phần đó bằng skeleton.
- Skeleton vẽ đúng hình của trang thật và `<main>` của cửa hàng cao tối thiểu bằng màn hình trừ header, nên footer không nhảy. CLS cao nhất trong 65 route quét ở desktop và mobile giảm từ 0,18 (chi tiết đơn) xuống 0,0004.
- Khung chờ của `/admin` chỉ có thanh đen và cột trống, không có chữ: lúc đó chưa biết người xem có quyền hay không.

## 2026-12-23: Phase 9, accessibility và cảm ứng
- Thêm `@axe-core/playwright` 4.14.1 vào devDependencies (dùng chung playwright-core với Playwright 1.63.0) để Phase 10 dùng tiếp.
- Cỡ chữ 16px của ô nhập (tránh iOS tự phóng to) và vùng chạm 40–44px bật theo `pointer: coarse`, không theo bề rộng màn hình: máy tính bảng ngang cũng được, desktop vẫn gọn.
- Tên cho trình đọc màn hình của nút phải chứa đúng chữ hiện trên nút (WCAG 2.5.3), kể cả nút trong bảng admin.
- Form lỗi đưa focus về ô sai đầu tiên, kể cả nhóm radio/checkbox (`fieldset[data-invalid]`).
- Vùng cuộn của hộp thoại, drawer phải có `relative`. Thiếu nó, chữ `sr-only` (absolute) tính theo khung ngoài và focus vào ô ở xa làm trôi mất tiêu đề và nút đóng.

## 2026-12-23: Phase 9, chính tả
- Giao diện trước đó lẫn "xoá/xóa", "khoá/khóa", "hoá/hóa". Thống nhất "xóa, khóa, hóa, hủy, tùy" trong mọi câu người dùng đọc, thư và script. Hai test tích hợp so đúng câu chữ đổi theo chữ mới, điều kiện kiểm giữ nguyên.

## 2026-12-24: Phase 10, E2E có shop riêng
- Bối cảnh: E2E cần dữ liệu mẫu còn mới (flash sale chỉ mở 6 giờ), còn database `keyhaus` và bản build `.next` là của người đang dùng máy.
- Quyết định: `npm run test:e2e` tự bật `scripts/e2e-server.ts`: xóa rồi seed `keyhaus_e2e`, `next build` vào `.next-e2e`, `next start` ở cổng 3210. `E2E_BUILD=1` đổi `distDir` và dùng `tsconfig.e2e.json`; Next tự sửa `tsconfig.json` khi `distDir` khác mặc định, nhưng bỏ qua file có `extends`.
- Chạy trong `webServer` của Playwright chứ không trong `globalSetup`, vì Playwright bật `webServer` trước và build đọc database.
- Volume MySQL mới có sẵn `keyhaus_e2e` nhờ `docker/mysql/init/02-create-e2e-database.sql`. Volume cũ thiếu thì script chạy đúng file đó bằng tài khoản root của `docker-compose.yml`, chỉ khi MySQL ở `localhost`. File không có `FLUSH PRIVILEGES`: lệnh này xóa cache đăng nhập của MySQL, app đang chạy sẽ không kết nối lại được cho tới khi có người đăng nhập qua TLS hoặc socket.
- `assertE2eDatabase` chỉ cho xóa database `keyhaus*_e2e`. `reuseExistingServer: false`: cổng đang bận thì báo lỗi, không dùng nhầm app có database khác. `retries: 0`.
- Biến môi trường của app khi test đặt cố định trong `tests/e2e/support/config.ts`, SMTP và VNPay để trống, nên `.env` riêng của ai cũng không làm thư gửi đi thật hay đổi số tiền.

## 2026-12-24: Phase 10, nội dung E2E
- Kịch bản 1 đòi dùng 100 điểm trong khi tài khoản mới có 0 điểm. Admin cộng 150 điểm ở `/admin/users`, không ghi thẳng vào database, nên luồng đó cũng được kiểm.
- Số tiền trong test tính tay từ dữ liệu mẫu và PLAN 6.2 đến 6.6, phép tính ghi ở đầu mỗi file. Test không lấy số từ trang rồi so lại với chính nó.
- `/dev/mailbox` trả 404 ở bản production và giữ nguyên như vậy. E2E đọc thư trong `outbox_emails` và kiểm trang này là 404. Việc hộp thư có hiện thư xác nhận đơn được kiểm ở `tests/integration/orders.test.ts` qua đúng hàm đọc của trang. Trang thật đã mở tay một lần bằng `npm run dev` sau khi đặt đơn: có thư, đúng mã đơn và tổng tiền.
- Bấm trước khi trang hydrate (nợ từ Phase 5) đã có test: giữ các file script lại, chọn lọc, chọn biến thể, thêm giỏ, đặt hàng, rồi mới thả. Đã thử tắt `useEarlyChoices`: hai trong ba test đỏ.
- Mỗi test đỏ nếu console trình duyệt có lỗi (ngoại lệ, hydration, CSP chặn).
- axe quét các trang chính ở hai kiểu xem: sáng trên desktop, tối trên điện thoại, theo WCAG 2.2 A và AA.

## 2026-12-24: Phase 10, format
- `npm run format` chưa từng chạy trên 26 file cũ. Đã chạy trong một commit riêng; bản minify của cả 26 file trước và sau giống hệt nhau.

## 2026-12-24: Phase 10, chạy lại README từ clone mới
- Chạy trong một compose project riêng (`keyhaus-verify`, MySQL ở cổng 3406, volume mới) để không xóa volume đang dùng. Khác README đúng một chỗ: cổng trong ba dòng `DATABASE_URL*`.
- Đã chạy: `docker compose up`, `npm install`, migrate, seed, dev, build, start, check, test:int, test:e2e, coverage, jobs, db:reset, db:generate, format. Không thử `npx playwright install` (máy này có sẵn trình duyệt), `db:studio` và `db:import-wards` (lệnh này có test tích hợp).

## 2026-12-24: Merge vào `main` sau Phase 10
- Bối cảnh: người dùng nhắn "xong phase 10 thì merge luôn nhé bro" khi Phase 10 đang chạy.
- Quyết định: bốn cổng xanh thì fast-forward `main` lên bản Phase 10. Chỉ fast-forward, không force, không tạo PR, không push tag.
- Hệ quả: `main` có Phase 0–10. Kết quả soát cuối (Bước 3) làm trên `claude/keyhaus-build`, gộp tiếp khi người dùng đồng ý.

## 2026-12-24: Sau soát cuối, gửi thư (V2, V3)
- Bối cảnh: mỗi thư giữ một transaction và khoá dòng trong lúc chờ máy chủ SMTP, timeout của nodemailer tới 2 phút, nên 10 thư treo là cạn pool và cả shop đứng. Lỗi nào cũng thành `failed`, kể cả "421 thử lại sau", và không ai biết thư đã mất.
- Quyết định (migration `0005`):
  - Nhận thư bằng một câu `UPDATE` có điều kiện: tăng `attempts` và đặt `next_attempt_at` thành 5 phút sau. Xong mới gửi, không giữ transaction, khoá hay kết nối nào. `attempts` chỉ tăng nên dùng luôn làm số lượt: ghi kết quả hỏng chỉ có tác dụng khi chưa ai nhận lại thư đó. Tiến trình chết giữa chừng thì sau 5 phút thư lại đến lượt.
  - Mỗi bước (DNS, kết nối, lời chào, mỗi câu trả lời) tối đa 10 giây, cả lượt tối đa 60 giây, nên một lượt không thể sống lâu hơn 5 phút giữ chỗ.
  - Lỗi tạm thời thì thư ở lại `queued`, chờ 1, 5, 15 phút, rồi 1, 3, 6, 12 giờ, sau lượt thứ 8 mới `failed`. Máy chủ trả 5xx cho người nhận hoặc nội dung thì `failed` ngay, trừ 503, 530 và 5.7.x: đó là lỗi cấu hình (chưa đăng nhập, chưa được relay), chủ shop sửa xong thì thư còn đi được. Luật nằm ở `src/lib/domain/mail-retry.ts`.
  - Không nối được máy chủ thì dừng cả lượt, các thư sau không mất lượt thử.
  - Thư đặt lại mật khẩu có `expires_at`, quá 30 phút thì không gửi nữa. Thư này ghi trong cùng transaction với token và gửi trong `after()`, nên khách không chờ SMTP, và thời gian trả lời không còn lộ email nào có tài khoản theo tốc độ của máy chủ thư.
  - Trang tổng quan admin hiện một khung khi có thư hỏng trong 7 ngày hoặc thư chờ quá 1 tiếng, chỉ có người nhận và tiêu đề. `npm run jobs` in số thư đã gửi, còn chờ, hỏng hẳn.
- Hệ quả: một thư có thể tới hai lần trong ca hiếm: máy chủ đã nhận thư nhưng tiến trình chết, mất mạng hoặc mất database trước khi ghi `sent`. Chọn gửi thừa thay vì mất thư. Không có cron thì thư lỗi tạm thời không được thử lại; khung ở trang tổng quan sẽ báo.

## 2026-12-24: Sau soát cuối, đơn quá hạn khi nhân viên đọc (V1)
- Bối cảnh: PLAN 6.11 nói đơn quá hạn tự hủy "khi có ai đọc đơn đó". Trước đây chỉ trang của khách làm việc này, nên shop chưa cài cron thì hàng, suất sale, lượt mã và điểm bị giữ mãi, còn nhân viên thấy đơn mà không hủy được.
- Quyết định: trang chi tiết đơn xử lý đúng đơn đó. Danh sách đơn và trang tổng quan xử lý tối đa 20 đơn mới nhất đang quá hạn mỗi lượt xem, file CSV tối đa 100, để trang không chậm khi tồn nhiều đơn. Dùng lại `settleDueOrders` nên thứ tự khoá không đổi, tag cache làm mới trong `after()`. Lỗi khi dọn chỉ ghi log, trang vẫn hiện.
- Hệ quả: tồn hơn 20 đơn thì cần vài lượt xem hoặc một lần `npm run jobs` mới hết. Cron vẫn nên có: không ai mở trang thì không ai hủy đơn.

## 2026-12-24: Sau soát cuối, giới hạn khi nhiều request cùng lúc (V4)
- Bối cảnh: trước đây kiểm giới hạn, chạy bcrypt, rồi mới ghi lần sai. 30 request cùng lúc đều qua được bước kiểm và thử được 30 mật khẩu. Quên mật khẩu cũng vậy, 10 request ra 10 thư.
- Quyết định:
  - Ghi `login_attempts` trước khi so mật khẩu với `success = NULL` (đang so, migration `0006`), so xong mới điền kết quả. Đếm và ghi chạy trong một khoá có tên (`GET_LOCK` theo email rồi tới IP, `src/lib/db/named-lock.ts`), vì email không tồn tại thì không có dòng nào để khoá. Khoá chỉ giữ vài câu lệnh, bcrypt chạy khi đã nhả khoá và trả kết nối.
  - Lần đang so chiếm một chỗ nhưng chưa phải lần sai. Hết chỗ vì những lần đang so thì request chờ (tối đa 10 giây) chứ không bị từ chối, nên nhiều người cùng IP hoặc hai tab cùng đăng nhập đúng một lúc vẫn vào được. Đủ 5 lần sai thật thì từ chối ngay, không lấy khoá, nên dội request vào một email đã bị chặn không làm cạn pool.
  - Lần đang so quá 30 giây là của tiến trình đã chết, tính là lần sai. Lỗi của chính server (mất database) thì xoá dòng, không tính cho khách.
  - Quên mật khẩu: khoá dòng user rồi đếm, tạo token và ghi thư trong một transaction.
- Hệ quả: chạy lần lượt thì mọi thứ như cũ, kể cả thông báo. Khoá có tên chỉ có tác dụng trong một máy chủ MySQL; chạy MySQL nhiều máy ghi thì phải đổi cách. Email có tài khoản vẫn trả lời chậm hơn vài mili giây ở trang quên mật khẩu vì phải ghi database; mức này đã có từ trước và nhỏ hơn dao động của mạng.

## 2026-12-24: Sau soát cuối, lệch với mục 10.2 (N9)
- Dải flash sale ở trang chủ giữ 2 cột trên tablet, không theo "3 cột tablet" của PLAN: dải chỉ có 4 sản phẩm, chia 3 cột thì hàng hai còn một ô và một khoảng trống. Trang `/flash-sale` vẫn 3 cột trên tablet.
- Ảnh của ô sản phẩm dùng chung `CardPhoto`, nên thẻ flash sale cũng đổi sang ảnh thứ hai khi hover. Dòng flash sale hiện ảnh của đúng biến thể đang sale, ảnh thứ hai là ảnh đầu tiên khác ảnh đó.
- Toast không còn bóng. `tests/unit/ui-helpers.test.ts` kiểm chỉ dialog và drawer dùng `shadow-*`.

## 2026-12-24: Sửa lỗi soát cuối rồi merge vào `main`
- Bối cảnh: bước soát cuối của PLAN chỉ báo cáo. Người dùng xem kết quả rồi nhắn "Sửa lỗi rồi merge".
- Quyết định: sửa V1–V4 và N1–N9, chạy lại đủ bốn cổng, thử lại bốn lỗi vừa trên bản production, rồi fast-forward `main`. Chỉ fast-forward, không force, không tạo PR, không push tag.
- Hệ quả: `main` có Phase 0–10, phần sửa lỗi và hai file báo cáo. Bản đã cài từ trước cần chạy `npm run db:migrate` (migration `0005`, `0006`).

## 2026-12-26: Nhiều chuyển động hơn, theo chất bàn phím
- Bối cảnh: mục 10.2 của PLAN ghi "Chuyển động: tối thiểu, 150ms". Người dùng xem bản đã merge rồi nhắn muốn web có nhiều motion hơn.
- Quyết định: thay dòng đó. Mọi thứ chuyển động như phím: xuống nhanh, dừng gọn, nảy lên một chút (`--ease-key`). Phần còn lại của 10.2 và 10.3 giữ nguyên, kể cả "không scale, không bay lên" khi hover card. Không fade-up từng section khi cuộn, không thêm thư viện.
  - Bàn phím ở banner trang chủ là bản vẽ sống, nằm đè lên ảnh sau khi hydrate: phím lún theo bàn phím thật của khách, theo chuột và ngón tay. Hình học lấy từ `src/lib/ui/keyboard-art.ts`, dùng chung với seed, có test so với file ảnh. Admin thay ảnh khác cho banner thì chỉ còn ảnh.
  - Ảnh của card bay sang trang chi tiết, trang mới vào chỗ, ô trong danh sách chạy tới vị trí mới khi lọc hoặc sắp xếp, số tiền và đồng hồ lật từng chữ số, dòng trong giỏ mở ra và khép lại, dialog, drawer và toast có đường ra, gạch chân tab trượt, diễn biến đơn vẽ dần từ dưới lên, phím Enter ở trang đặt hàng xong, đổi sáng/tối kéo xuống như tờ giấy.
  - Bỏ `<ViewTransition>` của React cho chuyển trang và danh sách, dù Next có sẵn: React giữ lần cập nhật kế tiếp tới khi hiệu ứng xong, nên nội dung vào sau khung chờ bị chậm. Đo trên bản production, bấm menu từ 53 ms thành 475 ms. Thay bằng Web Animations: phần tử mới xuất hiện ngay ở chỗ cũ rồi chạy về chỗ mới, thời gian từ lúc bấm bằng với bản không có hiệu ứng. View transition của trình duyệt chỉ còn dùng cho đổi sáng/tối.
  - Số đang lật vẫn là chữ thường trong trang, chữ số lật do CSS vẽ đè lên, nên trình đọc màn hình, copy và tìm trong trang luôn thấy đúng số.
  - `prefers-reduced-motion: reduce` tắt hết: CSS ở cuối `globals.css`, JavaScript qua `motionAllowed()`. Có E2E kiểm.
- Hệ quả: link của card tải sẵn cả trang chi tiết khi chuột hoặc focus tới (khoảng 13 KB mỗi trang). Xóa một dòng trong giỏ chờ tối thiểu 240 ms cho dòng khép lại rồi mới tính lại tổng.

## 2026-12-26: Thêm vào giỏ không làm trang cuộn về đầu
- Bối cảnh: lỗi có từ trước. Chọn biến thể (đổi `?v=` bằng `replaceState`) rồi thêm vào giỏ thì trang nhảy lên đầu: Next.js coi câu trả lời của action là chuyển sang một trang khác và cuộn lên.
- Quyết định: `CartProvider` nhớ vị trí cuộn khi có câu trả lời và trả lại ngay trong lần cập nhật đó, trước khi trình duyệt vẽ. Có E2E kiểm.
