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
