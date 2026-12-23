/**
 * What an admin action changed, as `{ field: [old, new] }` (PLAN 5.7).
 * Pure; `src/lib/audit.ts` writes the result.
 */

export type FieldChanges = Record<string, [unknown, unknown]>;

type Fields = Readonly<Record<string, unknown>>;

/** Never stored, whatever a caller passes in. */
const SECRET = /password|hash|token|secret/i;

const toSnakeCase = (key: string): string =>
  key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** JSON value with sorted keys: MySQL returns objects in its own key order. */
function normalise(value: unknown): unknown {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalise);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, item]) => [key, normalise(item)]),
    );
  }
  return value;
}

/**
 * Fields of `after` whose value differs from `before`, named like the
 * database columns. `before` is null for something new, `after` is null for
 * something deleted; empty fields are left out then.
 */
export function diffFields(
  before: Fields | null,
  after: Fields | null,
): FieldChanges {
  const changes: FieldChanges = {};
  for (const key of Object.keys(after ?? before ?? {})) {
    if (SECRET.test(key)) continue;
    const old = normalise(before?.[key]);
    const next = normalise(after?.[key]);
    if (JSON.stringify(old) !== JSON.stringify(next)) {
      changes[toSnakeCase(key)] = [old, next];
    }
  }
  return changes;
}

/** Puts the changes of one part of a record under a prefix. */
export const prefixChanges = (
  prefix: string,
  changes: FieldChanges,
): FieldChanges =>
  Object.fromEntries(
    Object.entries(changes).map(([key, change]) => [
      `${prefix}.${key}`,
      change,
    ]),
  );

/** Kinds of records in the log, as the filter of the audit page names them. */
export const AUDIT_ENTITY_LABELS = {
  order: "Đơn hàng",
  return_request: "Đổi trả",
  product: "Sản phẩm",
  category: "Danh mục",
  brand: "Thương hiệu",
  variant: "Tồn kho biến thể",
  coupon: "Coupon",
  banner: "Banner",
  flash_sale: "Flash sale",
  user: "Người dùng",
  review: "Đánh giá",
  product_question: "Hỏi đáp",
  upload: "Ảnh tải lên",
} as const;
export type AuditEntity = keyof typeof AUDIT_ENTITY_LABELS;

export const AUDIT_ACTION_LABELS = {
  "order.status_change": "Đổi trạng thái đơn",
  "order.tracking_change": "Sửa mã vận đơn",
  "order.refund": "Đánh dấu đã hoàn tiền",
  "order.export": "Xuất CSV đơn hàng",
  "return.status_change": "Xử lý đổi trả",
  "product.create": "Tạo sản phẩm",
  "product.update": "Sửa sản phẩm",
  "product.status_change": "Đổi trạng thái sản phẩm",
  "product.delete": "Xóa sản phẩm",
  "product.import": "Nhập sản phẩm từ CSV",
  "category.create": "Tạo danh mục",
  "category.update": "Sửa danh mục",
  "category.delete": "Xóa danh mục",
  "brand.create": "Tạo thương hiệu",
  "brand.update": "Sửa thương hiệu",
  "brand.delete": "Xóa thương hiệu",
  "inventory.adjust": "Điều chỉnh tồn kho",
  "coupon.create": "Tạo coupon",
  "coupon.update": "Sửa coupon",
  "coupon.delete": "Xóa coupon",
  "banner.create": "Tạo banner",
  "banner.update": "Sửa banner",
  "banner.delete": "Xóa banner",
  "flash_sale.create": "Tạo flash sale",
  "flash_sale.update": "Sửa flash sale",
  "flash_sale.delete": "Xóa flash sale",
  "user.role_change": "Đổi vai trò",
  "user.lock": "Khóa tài khoản",
  "user.unlock": "Mở khóa tài khoản",
  "user.points_adjust": "Điều chỉnh điểm",
  "review.status_change": "Ẩn/hiện đánh giá",
  "review.reply": "Trả lời đánh giá",
  "question.answer": "Trả lời câu hỏi",
  "question.status_change": "Ẩn/hiện câu hỏi",
  "upload.create": "Tải ảnh lên",
} as const;
export type AuditAction = keyof typeof AUDIT_ACTION_LABELS;
