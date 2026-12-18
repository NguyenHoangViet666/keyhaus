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

@AGENTS.md
