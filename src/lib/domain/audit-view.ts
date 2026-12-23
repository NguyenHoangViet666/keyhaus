import type { AuditEntity, FieldChanges } from "./audit";
import { formatDateTimeVN } from "./datetime";
import { ORDER_STATUS_LABELS } from "./order-status";
import { ROLE_LABELS } from "./people-admin";
import { PRODUCT_STATUS_LABELS } from "./product-rules";
import { QUESTION_STATUS_LABELS } from "./questions";
import { RETURN_STATUS_LABELS } from "./returns";
import { REVIEW_STATUS_LABELS } from "./reviews";
import { INVENTORY_REASON_LABELS } from "./stock";

/** The audit log in words people read (PLAN Phase 8). Pure. */

/** Columns, by the name `diffFields` gives them. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  admin_note: "Ghi chú của shop",
  admin_reply: "Trả lời",
  answer: "Trả lời",
  applies_to_flash_sale: "Tính cả hàng flash sale",
  attributes: "Thuộc tính",
  brand_id: "Thương hiệu",
  cancelled_reason: "Lý do hủy",
  carrier: "Đơn vị vận chuyển",
  category_id: "Danh mục",
  code: "Mã",
  compare_at_price: "Giá gạch",
  customer_points: "Điểm của khách",
  description: "Mô tả",
  ends_at: "Kết thúc",
  from: "Từ ngày",
  height: "Chiều cao",
  image: "Ảnh",
  image_url: "Ảnh",
  images: "Ảnh",
  is_active: "Đang bật",
  link_url: "Liên kết",
  locked_at: "Khóa lúc",
  logo_url: "Logo",
  max_discount: "Giảm tối đa",
  method: "Cách thanh toán",
  min_subtotal: "Đơn tối thiểu",
  name: "Tên",
  note: "Ghi chú",
  options: "Tùy chọn",
  parent_id: "Danh mục cha",
  payment: "Tiền",
  payment_status: "Thanh toán",
  per_user_limit: "Lượt mỗi khách",
  placement: "Vị trí",
  points_balance: "Số điểm",
  price: "Giá",
  q: "Từ khóa",
  quota: "Số suất",
  reason: "Lý do",
  refund_amount: "Tiền hoàn",
  role: "Vai trò",
  sale_price: "Giá flash sale",
  seo_description: "Mô tả SEO",
  seo_title: "Tiêu đề SEO",
  short_description: "Mô tả ngắn",
  sku: "SKU",
  skus: "Các SKU",
  slug: "Đường dẫn",
  sort: "Thứ tự",
  specs: "Thông số",
  starts_at: "Bắt đầu",
  status: "Trạng thái",
  stock: "Tồn kho",
  subtitle: "Dòng phụ",
  title: "Tiêu đề",
  to: "Đến ngày",
  tracking_code: "Mã vận đơn",
  type: "Loại",
  url: "Tệp",
  usage_limit: "Tổng lượt dùng",
  value: "Giá trị",
  weight_g: "Cân nặng (g)",
  width: "Chiều rộng",
};

const PAYMENT_STATUS_LABELS = {
  unpaid: "Chưa thanh toán",
  paid: "Đã thanh toán",
  refunded: "Đã hoàn tiền",
  failed: "Thanh toán lỗi",
};

type Words = Readonly<Record<string, string>>;

const STATUS_WORDS: Partial<Record<AuditEntity, Words>> = {
  order: ORDER_STATUS_LABELS,
  return_request: RETURN_STATUS_LABELS,
  product: PRODUCT_STATUS_LABELS,
  review: REVIEW_STATUS_LABELS,
  product_question: QUESTION_STATUS_LABELS,
};

const wordsFor = (entity: string, column: string): Words | undefined => {
  if (column === "status") return STATUS_WORDS[entity as AuditEntity];
  if (column === "payment_status") return PAYMENT_STATUS_LABELS;
  if (entity === "variant" && column === "reason") {
    return INVENTORY_REASON_LABELS;
  }
  return column === "role" ? ROLE_LABELS : undefined;
};

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function describeValue(
  value: unknown,
  column: string,
  words: Words | undefined,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  switch (typeof value) {
    case "boolean":
      return value ? "Có" : "Không";
    case "number":
      return column.endsWith("_id")
        ? `#${value}`
        : value.toLocaleString("vi-VN");
    case "string":
      if (ISO_TIME.test(value)) return formatDateTimeVN(new Date(value));
      return words?.[value] ?? value;
    default:
      return Array.isArray(value) && value.length === 0
        ? null
        : JSON.stringify(value, null, 2);
  }
}

export type ChangeView = {
  field: string;
  /** Part of the record the field belongs to, e.g. the SKU of a variant. */
  part: string | null;
  label: string;
  /** null: nothing there. */
  before: string | null;
  after: string | null;
};

export function describeChanges(
  entity: string,
  changes: FieldChanges,
): ChangeView[] {
  return Object.entries(changes).map(([field, [before, after]]) => {
    const dot = field.lastIndexOf(".");
    const column = field.slice(dot + 1);
    const words = wordsFor(entity, column);
    return {
      field,
      part: dot > 0 ? field.slice(0, dot) : null,
      label: FIELD_LABELS[column] ?? column,
      before: describeValue(before, column, words),
      after: describeValue(after, column, words),
    };
  });
}
