/**
 * Builds every seed row in memory, with explicit ids, before anything is
 * written. Deterministic except for the time base `now`: the same catalog,
 * order codes and pictures come out on every run.
 *
 * The order history is simulated in time order so the side tables stay
 * consistent with it (PLAN 6): inventory_movements add up to variants.stock,
 * point_ledger adds up to users.points_balance, flash_sale_items.sold and
 * coupons.used_count match the non-cancelled orders, sold_count/rating match
 * delivered orders/published reviews.
 */
import { hash } from "bcryptjs";

import type {
  addresses,
  auditLogs,
  banners,
  brands,
  cartItems,
  carts,
  categories,
  couponRedemptions,
  coupons,
  flashSaleItems,
  flashSales,
  inventoryMovements,
  orderEvents,
  orderItems,
  orders,
  payments,
  pointLedger,
  productAttributes,
  productImages,
  productQuestions,
  products,
  returnItems,
  returnRequests,
  reviews,
  stockSubscriptions,
  users,
  variants,
  wishlistItems,
} from "@/lib/db/schema";
import type {
  CouponType,
  InventoryReason,
  OrderStatus,
  PaymentMethod,
  PointReason,
  UserRole,
} from "@/lib/domain/enums";
import {
  computeOrderTotals,
  type OrderItemInput,
  type OrderTotalsInput,
} from "@/lib/domain/pricing";
import { baseShippingFee, isFreeShippingAmount } from "@/lib/domain/shipping";
import { buildSearchText } from "@/lib/domain/text";
import { getProvince } from "@/lib/geo/provinces";

import {
  BRANDS,
  CATEGORIES,
  COLORS,
  PRODUCTS,
  SWITCHES,
  type ProductDef,
  type ProductKind,
  type VariantDef,
} from "./catalog";
import { Random } from "./random";
import {
  heroKeyboardBannerSvg,
  heroSwitchBannerSvg,
  PRODUCT_IMAGE_HEIGHT,
  PRODUCT_IMAGE_WIDTH,
  stripBannerSvg,
} from "./svg";

// ---------------------------------------------------------------------------
// Public constants (README, tests)

export const DEMO_PASSWORD = "KeyHaus@123";
export const BCRYPT_COST = 12;

export const DEMO_ACCOUNTS = [
  {
    key: "admin",
    email: "admin@keyhaus.local",
    fullName: "Quản trị KeyHaus",
    role: "admin",
    phone: "0901000001",
  },
  {
    key: "staff",
    email: "staff@keyhaus.local",
    fullName: "Trần Minh Khoa",
    role: "staff",
    phone: "0901000002",
  },
  {
    key: "khach",
    email: "khach@keyhaus.local",
    fullName: "Nguyễn Thu Trang",
    role: "customer",
    phone: "0912345678",
  },
  {
    key: "khach2",
    email: "khach2@keyhaus.local",
    fullName: "Lê Quang Huy",
    role: "customer",
    phone: "0987654321",
  },
] as const satisfies ReadonlyArray<{
  key: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string;
}>;

export const KHACH_POINTS_BALANCE = 350;
export const SEED_ORDER_COUNT = 60;

/** Public directory (under `public/`) the pictures are written to. */
export const SEED_IMAGE_DIR = "seed";

// ---------------------------------------------------------------------------
// Row types

type Row<T extends { $inferInsert: unknown }> = T["$inferInsert"];

export type SeedData = {
  users: Row<typeof users>[];
  addresses: Row<typeof addresses>[];
  categories: Row<typeof categories>[];
  brands: Row<typeof brands>[];
  products: Row<typeof products>[];
  productAttributes: Row<typeof productAttributes>[];
  productImages: Row<typeof productImages>[];
  variants: Row<typeof variants>[];
  inventoryMovements: Row<typeof inventoryMovements>[];
  stockSubscriptions: Row<typeof stockSubscriptions>[];
  banners: Row<typeof banners>[];
  flashSales: Row<typeof flashSales>[];
  flashSaleItems: Row<typeof flashSaleItems>[];
  coupons: Row<typeof coupons>[];
  couponRedemptions: Row<typeof couponRedemptions>[];
  carts: Row<typeof carts>[];
  cartItems: Row<typeof cartItems>[];
  wishlistItems: Row<typeof wishlistItems>[];
  orders: Row<typeof orders>[];
  orderItems: Row<typeof orderItems>[];
  orderEvents: Row<typeof orderEvents>[];
  payments: Row<typeof payments>[];
  reviews: Row<typeof reviews>[];
  productQuestions: Row<typeof productQuestions>[];
  returnRequests: Row<typeof returnRequests>[];
  returnItems: Row<typeof returnItems>[];
  pointLedger: Row<typeof pointLedger>[];
  auditLogs: Row<typeof auditLogs>[];
  /** Files to write under `public/seed/`. */
  images: Array<{ file: string; svg: string }>;
};

export type BuildSeedOptions = {
  now: Date;
  warehouseProvinceCode: string;
};

// ---------------------------------------------------------------------------
// Time helpers (DB stores UTC; "days ago at 14:30" is Vietnam time)

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const VN_OFFSET = 7 * HOUR;

const addMs = (date: Date, ms: number) => new Date(date.getTime() + ms);

function vnMidnight(ms: number): number {
  return Math.floor((ms + VN_OFFSET) / DAY) * DAY - VN_OFFSET;
}

function atVn(now: Date, daysAgo: number, hour: number, minute = 0): Date {
  return new Date(
    vnMidnight(now.getTime()) - daysAgo * DAY + hour * HOUR + minute * MINUTE,
  );
}

function yymmdd(date: Date): string {
  const vn = new Date(date.getTime() + VN_OFFSET);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(vn.getUTCFullYear() % 100)}${pad(vn.getUTCMonth() + 1)}${pad(vn.getUTCDate())}`;
}

const floorHour = (date: Date) =>
  new Date(Math.floor(date.getTime() / HOUR) * HOUR);
const ceilHour = (date: Date) =>
  new Date(Math.ceil(date.getTime() / HOUR) * HOUR);

/** Base32 without the ambiguous 0/O/1/I (PLAN 3.2). */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

// ---------------------------------------------------------------------------
// People

type AddressSeed = {
  provinceCode: string;
  ward: string;
  street: string;
  recipientName?: string;
  phone?: string;
};
type PersonSeed = {
  key: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone: string;
  createdDaysAgo: number;
  addresses: AddressSeed[];
};

const PEOPLE: PersonSeed[] = [
  { ...DEMO_ACCOUNTS[0], createdDaysAgo: 220, addresses: [] },
  { ...DEMO_ACCOUNTS[1], createdDaysAgo: 210, addresses: [] },
  {
    ...DEMO_ACCOUNTS[2],
    createdDaysAgo: 40,
    addresses: [
      {
        provinceCode: "HN",
        ward: "Phường Cầu Giấy",
        street: "Số 12, ngõ 68 Trần Thái Tông",
      },
      {
        provinceCode: "HCM",
        ward: "Phường Bến Thành",
        street: "Tầng 5, số 45 Lê Thánh Tôn",
        recipientName: "Nguyễn Thu Trang (văn phòng)",
        phone: "0912345679",
      },
    ],
  },
  { ...DEMO_ACCOUNTS[3], createdDaysAgo: 5, addresses: [] },
  {
    key: "c1",
    email: "bao.pham@example.com",
    fullName: "Phạm Gia Bảo",
    role: "customer",
    phone: "0903111201",
    createdDaysAgo: 75,
    addresses: [
      {
        provinceCode: "HCM",
        ward: "Phường Sài Gòn",
        street: "Số 27 Nguyễn Huệ",
      },
    ],
  },
  {
    key: "c2",
    email: "chau.hoang@example.com",
    fullName: "Hoàng Minh Châu",
    role: "customer",
    phone: "0903111202",
    createdDaysAgo: 60,
    addresses: [
      {
        provinceCode: "DNG",
        ward: "Phường Hải Châu",
        street: "Số 8 Bạch Đằng",
      },
    ],
  },
  {
    key: "c3",
    email: "ducanh.vu@example.com",
    fullName: "Vũ Đức Anh",
    role: "customer",
    phone: "0903111203",
    createdDaysAgo: 55,
    addresses: [
      { provinceCode: "HY", ward: "Phường Phố Hiến", street: "Số 3 Điện Biên" },
    ],
  },
  {
    key: "c4",
    email: "my.dang@example.com",
    fullName: "Đặng Thảo My",
    role: "customer",
    phone: "0903111204",
    createdDaysAgo: 50,
    addresses: [
      {
        provinceCode: "HP",
        ward: "Phường Ngô Quyền",
        street: "Số 56 Lạch Tray",
      },
    ],
  },
  {
    key: "c5",
    email: "kiet.bui@example.com",
    fullName: "Bùi Tuấn Kiệt",
    role: "customer",
    phone: "0903111205",
    createdDaysAgo: 48,
    addresses: [
      {
        provinceCode: "CT",
        ward: "Phường Ninh Kiều",
        street: "Số 14 Hai Bà Trưng",
      },
    ],
  },
  {
    key: "c6",
    email: "han.do@example.com",
    fullName: "Đỗ Ngọc Hân",
    role: "customer",
    phone: "0903111206",
    createdDaysAgo: 45,
    addresses: [
      { provinceCode: "HUE", ward: "Phường Thuận Hóa", street: "Số 9 Lê Lợi" },
    ],
  },
  {
    key: "c7",
    email: "tung.ngo@example.com",
    fullName: "Ngô Thanh Tùng",
    role: "customer",
    phone: "0903111207",
    createdDaysAgo: 44,
    addresses: [
      {
        provinceCode: "BN",
        ward: "Phường Kinh Bắc",
        street: "Số 21 Nguyễn Gia Thiều",
      },
    ],
  },
  {
    key: "c8",
    email: "linh.duong@example.com",
    fullName: "Dương Khánh Linh",
    role: "customer",
    phone: "0903111208",
    createdDaysAgo: 42,
    addresses: [
      {
        provinceCode: "KH",
        ward: "Phường Nha Trang",
        street: "Số 36 Trần Phú",
      },
    ],
  },
  {
    key: "c9",
    email: "nam.ly@example.com",
    fullName: "Lý Hoàng Nam",
    role: "customer",
    phone: "0903111209",
    createdDaysAgo: 38,
    addresses: [
      {
        provinceCode: "HN",
        ward: "Phường Ba Đình",
        street: "Số 5 Phan Đình Phùng",
      },
    ],
  },
  {
    key: "c10",
    email: "ngoc.trinh@example.com",
    fullName: "Trịnh Bảo Ngọc",
    role: "customer",
    phone: "0903111210",
    createdDaysAgo: 36,
    addresses: [
      {
        provinceCode: "DNI",
        ward: "Phường Trấn Biên",
        street: "Số 102 Phạm Văn Thuận",
      },
    ],
  },
  {
    key: "c11",
    email: "viet.mai@example.com",
    fullName: "Mai Quốc Việt",
    role: "customer",
    phone: "0903111211",
    createdDaysAgo: 35,
    addresses: [
      {
        provinceCode: "NA",
        ward: "Phường Thành Vinh",
        street: "Số 17 Quang Trung",
      },
    ],
  },
  {
    key: "c12",
    email: "yen.phan@example.com",
    fullName: "Phan Hải Yến",
    role: "customer",
    phone: "0903111212",
    createdDaysAgo: 34,
    addresses: [
      {
        provinceCode: "LD",
        ward: "Phường Xuân Hương - Đà Lạt",
        street: "Số 4 Trần Quốc Toản",
      },
    ],
  },
];

const OTHER_CUSTOMERS = PEOPLE.filter((p) => /^c\d+$/.test(p.key)).map(
  (p) => p.key,
);

// ---------------------------------------------------------------------------
// Marketing definitions

type SeedCoupon = {
  code: string;
  type: CouponType;
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: Date;
  endsAt: Date;
  usageLimit: number | null;
  perUserLimit: number;
  appliesToFlashSale: boolean;
};

function couponDefs(now: Date): SeedCoupon[] {
  return [
    {
      code: "CHAOBAN",
      type: "percent",
      value: 10,
      maxDiscount: 100_000,
      minSubtotal: 500_000,
      startsAt: addMs(now, -60 * DAY),
      endsAt: addMs(now, 365 * DAY),
      usageLimit: 500,
      perUserLimit: 1,
      appliesToFlashSale: false,
    },
    {
      code: "GIAM50K",
      type: "fixed",
      value: 50_000,
      maxDiscount: null,
      minSubtotal: 800_000,
      startsAt: addMs(now, -60 * DAY),
      endsAt: addMs(now, 180 * DAY),
      usageLimit: 300,
      perUserLimit: 1,
      appliesToFlashSale: false,
    },
    {
      code: "FREESHIP",
      type: "free_shipping",
      value: 0,
      maxDiscount: null,
      minSubtotal: 0,
      startsAt: addMs(now, -60 * DAY),
      endsAt: addMs(now, 365 * DAY),
      usageLimit: null,
      perUserLimit: 3,
      appliesToFlashSale: true,
    },
    {
      code: "HETHAN",
      type: "percent",
      value: 15,
      maxDiscount: 150_000,
      minSubtotal: 300_000,
      startsAt: addMs(now, -60 * DAY),
      endsAt: addMs(now, -2 * DAY),
      usageLimit: 100,
      perUserLimit: 1,
      appliesToFlashSale: false,
    },
    {
      code: "HETLUOT",
      type: "fixed",
      value: 100_000,
      maxDiscount: null,
      minSubtotal: 1_000_000,
      startsAt: addMs(now, -45 * DAY),
      endsAt: addMs(now, 90 * DAY),
      usageLimit: 3,
      perUserLimit: 1,
      appliesToFlashSale: false,
    },
  ];
}

const COUPON_DESCRIPTIONS: Record<string, string> = {
  CHAOBAN: "Giảm 10%, tối đa 100.000₫, cho đơn từ 500.000₫",
  GIAM50K: "Giảm 50.000₫ cho đơn từ 800.000₫",
  FREESHIP: "Miễn phí giao hàng, dùng tối đa 3 lần mỗi tài khoản",
  HETHAN: "Giảm 15% (đã hết hạn)",
  HETLUOT: "Giảm 100.000₫ cho đơn từ 1.000.000₫ (đã hết lượt)",
};

const RUNNING_FLASH_ITEMS: Array<
  [sku: string, salePrice: number, quota: number]
> = [
  ["NK-N75-GYP-WH", 1_090_000, 10],
  ["KW-K75-GMY-OR", 2_190_000, 5],
  ["SW-GYP-70", 220_000, 20],
  ["MP-GRID-L", 250_000, 15],
  ["KC-GN-BASE", 590_000, 10],
  ["FL-F65-GYP-GR", 2_890_000, 3],
];

const UPCOMING_FLASH_ITEMS: Array<
  [sku: string, salePrice: number, quota: number]
> = [
  ["SW-GBR-70", 270_000, 20],
  ["SW-KBW-70", 320_000, 15],
  ["KC-TC-BASE", 1_190_000, 8],
  ["KC-BC-BASE", 850_000, 10],
  ["FL-F87-GYP-GR", 3_090_000, 3],
];

const RESTOCKS = ["SW-GYP-35", "MP-GRID-S", "MP-GRID-M", "NK-N75-GYP-WH"];

const CARRIERS = ["Tốc Hành Bắc Nam", "Giao Nhanh 24h"];

const ORDER_NOTES = [
  "Giao giờ hành chính giúp mình.",
  "Gọi trước khi giao 15 phút.",
  "Để ở phòng bảo vệ nếu không có ai.",
  "Gói kỹ giúp mình, quà tặng.",
];

const CUSTOMER_CANCEL_REASONS = [
  "Đặt nhầm biến thể, sẽ đặt lại.",
  "Muốn đổi địa chỉ giao hàng.",
  "Tìm được mẫu khác phù hợp hơn.",
];

const ADMIN_CANCEL_REASONS = [
  "Khách không nghe máy sau 3 lần gọi xác nhận.",
  "Khách yêu cầu hủy qua điện thoại.",
];

// ---------------------------------------------------------------------------
// Order plans

type Fate =
  | { kind: "normal" }
  | {
      kind: "cancel";
      by: "customer" | "admin";
      afterHours: number;
      reason: string;
    }
  | { kind: "expire" }
  | { kind: "awaiting" };

type Timings = {
  payMinutes: number;
  confirmHours: number;
  shipHours: number;
  deliverHours: number;
};

type OrderPlan = {
  userKey: string;
  addressIndex: number;
  placedAt: Date;
  method: PaymentMethod;
  lines: Array<{ sku: string; qty: number }>;
  coupon?: string;
  /** Hand-written plans must get their coupon; random ones drop invalid coupons. */
  couponRequired?: boolean;
  points?: number;
  note?: string;
  timings: Timings;
  fate: Fate;
  /** Marks khach@'s orders whose ids the seed needs later. */
  tag?: string;
};

const NORMAL: Fate = { kind: "normal" };

// ---------------------------------------------------------------------------
// Reviews and questions

type ReviewText = { title: string; body: string };

const KEYBOARD_REVIEWS: Record<"great" | "good" | "ok" | "bad", ReviewText[]> =
  {
    great: [
      {
        title: "Gõ êm, đúng như mô tả",
        body: "Dùng được hai tuần, switch êm và đều, không có phím nào lạch cạch. Space bar không rè.",
      },
      {
        title: "Pin trâu",
        body: "Sạc một lần dùng hơn hai tuần, tắt đèn thì còn lâu hơn. Kết nối Bluetooth với laptop ổn định.",
      },
      {
        title: "Đáng tiền",
        body: "Vỏ chắc, đặt lên bàn không xê dịch. Keycap PBT nhám tay, không bóng dầu.",
      },
      {
        title: "Shop đóng gói kỹ",
        body: "Hộp bọc hai lớp chống sốc, có thêm dụng cụ nhổ switch. Giao Hà Nội hai ngày.",
      },
      {
        title: "Lần đầu dùng phím cơ",
        body: "Từ phím laptop chuyển sang thấy gõ sướng hơn hẳn. Layout gọn, để thêm được chuột trên bàn nhỏ.",
      },
    ],
    good: [
      {
        title: "Tốt, hơi nặng",
        body: "Gõ thích, tiếng trầm. Chỉ hơi nặng nếu mang đi làm hằng ngày.",
      },
      {
        title: "Ổn trong tầm giá",
        body: "Switch êm, keycap ổn. Phần mềm chỉnh đèn hơi khó dùng nhưng không cần cài vẫn dùng tốt.",
      },
      {
        title: "Hài lòng",
        body: "Đúng màu như ảnh, chữ in rõ. Trừ một sao vì chân gập hơi lỏng.",
      },
    ],
    ok: [
      {
        title: "Tạm được",
        body: "Gõ ổn nhưng stab phím space hơi lọc xọc, phải tự lube lại.",
      },
      {
        title: "Chưa quen",
        body: "Lần đầu dùng switch clicky thấy hơi ồn với phòng làm việc chung. Bàn phím thì không lỗi gì.",
      },
    ],
    bad: [
      {
        title: "Lỗi một phím",
        body: "Phím E thỉnh thoảng nhận hai lần. Đã nhắn shop, đang chờ đổi switch.",
      },
    ],
  };

const ACCESSORY_REVIEWS: Record<"great" | "good" | "ok" | "bad", ReviewText[]> =
  {
    great: [
      {
        title: "Đúng như hình",
        body: "Màu đẹp, chất liệu tốt hơn mong đợi. Giao nhanh.",
      },
      {
        title: "Mua lần hai",
        body: "Lần trước mua cho mình, lần này mua tặng bạn. Vẫn chất lượng như cũ.",
      },
      {
        title: "Đáng mua",
        body: "Dùng hằng ngày một tháng chưa thấy xuống cấp. Đóng gói cẩn thận.",
      },
    ],
    good: [
      {
        title: "Ổn",
        body: "Chất lượng ổn so với giá. Mùi hơi nồng lúc mới mở hộp, để vài ngày thì hết.",
      },
      {
        title: "Tốt",
        body: "Dùng tốt, chỉ là giao hơi chậm hơn dự kiến một ngày.",
      },
    ],
    ok: [
      {
        title: "Bình thường",
        body: "Dùng được, không có gì nổi bật. Size hơi nhỏ hơn mình nghĩ, nên đo bàn trước khi mua.",
      },
    ],
    bad: [
      {
        title: "Hơi thất vọng",
        body: "Viền may có một đoạn bị sổ chỉ. Shop đã nhận đổi.",
      },
    ],
  };

const HIDDEN_REVIEW_BODIES: ReviewText[] = [
  {
    title: "Inbox mình",
    body: "Ai cần mua lại giá rẻ thì nhắn mình qua số điện thoại trong hồ sơ.",
  },
  {
    title: "Giao chậm",
    body: "Shipper gọi giờ nghỉ trưa, không liên quan sản phẩm.",
  },
];

const REVIEW_RATINGS = [
  5, 4, 5, 5, 4, 3, 5, 4, 5, 2, 4, 5, 5, 4, 5, 4, 4, 5, 3, 5, 4, 5, 5, 4, 5, 3,
  4, 5,
];
/** Indexes in the random review list that moderators hid. */
const HIDDEN_REVIEW_INDEXES = new Set([7, 21]);

type QuestionSeed = {
  productSlug: string;
  userKey: string;
  question: string;
  answer?: string;
  answeredByKey?: "staff" | "admin";
  daysAgo: number;
};

const QUESTIONS: QuestionSeed[] = [
  {
    productSlug: "ferrum-labs-f75-pro",
    userKey: "c1",
    daysAgo: 26,
    question: "Bản Kailh Box White có kèm bộ keycap như ảnh không shop?",
    answer:
      "Có bạn. Mọi bản F75 Pro đều kèm bộ keycap PBT profile Cherry như ảnh, chỉ khác switch.",
    answeredByKey: "staff",
  },
  {
    productSlug: "nordkey-n75",
    userKey: "c4",
    daysAgo: 22,
    question: "N75 kết nối Bluetooth được mấy máy cùng lúc ạ?",
    answer:
      "N75 lưu được 3 thiết bị Bluetooth, chuyển qua lại bằng Fn + 1, 2, 3.",
    answeredByKey: "staff",
  },
  {
    productSlug: "kitsune-works-kit-75",
    userKey: "c6",
    daysAgo: 19,
    question: "Plate PC của Kit-75 có thay sang plate nhôm được không?",
    answer:
      "Hiện shop chưa bán plate rời. Kit-75 chỉ có bản plate PC, nếu thích tiếng gõ sáng hơn bạn xem Kit-TKL (plate nhôm).",
    answeredByKey: "admin",
  },
  {
    productSlug: "switch-gateron-yellow-pro",
    userKey: "c2",
    daysAgo: 15,
    question: "Bàn phím 75% thì nên lấy gói bao nhiêu con?",
    answer:
      "Bàn 75% có 84 phím nên bạn lấy gói 90 con, còn dư vài con dự phòng.",
    answeredByKey: "staff",
  },
  {
    productSlug: "lot-chuot-mono-supply-luoi",
    userKey: "c8",
    daysAgo: 12,
    question: "Size XL có trải được cả bàn phím full-size và chuột không?",
    answer:
      "Được bạn. XL dài 90cm, bàn phím full-size dài khoảng 44cm nên còn rộng chỗ cho chuột.",
    answeredByKey: "staff",
  },
  {
    productSlug: "pebble-audio-hush-65",
    userKey: "c3",
    daysAgo: 9,
    question: "Hush 65 dùng với MacBook có cần cài gì không?",
    answer:
      "Không cần cài. Bàn phím có công tắc Win/Mac ở mặt sau, gạt sang Mac là phím Command đúng vị trí.",
    answeredByKey: "staff",
  },
  {
    productSlug: "ke-tay-go-oc-cho-slate-co",
    userKey: "khach",
    daysAgo: 6,
    question: "Kê tay gỗ để phòng máy lạnh cả ngày có bị nứt không ạ?",
    answer:
      "Gỗ đã sấy và phủ dầu nên ít co ngót. Bạn tránh để sát cửa gió điều hòa và lau dầu lại vài tháng một lần là được.",
    answeredByKey: "staff",
  },
  {
    productSlug: "ferrum-labs-f75-titan",
    userKey: "c5",
    daysAgo: 2,
    question: "F75 Titan có bản màu bạc không shop?",
  },
  {
    productSlug: "keycap-kitsune-works-hoang-hon",
    userKey: "c7",
    daysAgo: 1,
    question: "Bộ mở rộng bao giờ có hàng lại ạ?",
  },
  {
    productSlug: "cap-xoan-usb-c-mono-supply",
    userKey: "c9",
    daysAgo: 0,
    question: "Cáp này cắm được bàn phím cổng micro USB không?",
  },
];

// ---------------------------------------------------------------------------
// Builder

type VariantInfo = {
  id: number;
  productId: number;
  product: ProductDef;
  def: VariantDef;
  imageUrl: string | null;
  publishedAt: Date | null;
};

type FlashItemState = {
  id: number;
  variantId: number;
  salePrice: number;
  quota: number;
  sold: number;
  startsAt: Date;
  endsAt: Date;
};

type CouponState = {
  id: number;
  def: SeedCoupon;
  usedCount: number;
  perUser: Map<number, number>;
};

type MovementEvent = {
  variantId: number;
  delta: number;
  reason: InventoryReason;
  refType: string | null;
  refId: number | null;
  note: string;
  actorId: number | null;
  at: Date;
};

type PointEvent = {
  userId: number;
  delta: number;
  reason: PointReason;
  orderId: number | null;
  note: string;
  at: Date;
};

type AuditEvent = Omit<Row<typeof auditLogs>, "id">;

export async function buildSeedData({
  now,
  warehouseProvinceCode,
}: BuildSeedOptions): Promise<SeedData> {
  const random = new Random(20261219);
  const images: SeedData["images"] = [];

  // ---- users + addresses --------------------------------------------------
  const demoHashes = await Promise.all(
    DEMO_ACCOUNTS.map(() => hash(DEMO_PASSWORD, BCRYPT_COST)),
  );
  // Extra demo customers share one hash: same password, fewer slow bcrypt rounds.
  const sharedCustomerHash = await hash(DEMO_PASSWORD, BCRYPT_COST);

  const userRows: SeedData["users"] = [];
  const addressRows: SeedData["addresses"] = [];
  const userIds = new Map<string, number>();
  const userAddresses = new Map<string, AddressSeed[]>();
  const userNames = new Map<string, { fullName: string; phone: string }>();

  PEOPLE.forEach((person, index) => {
    const id = index + 1;
    const createdAt = addMs(
      atVn(now, person.createdDaysAgo, 9 + (index % 8), (index * 7) % 60),
      0,
    );
    userIds.set(person.key, id);
    userAddresses.set(person.key, person.addresses);
    userNames.set(person.key, {
      fullName: person.fullName,
      phone: person.phone,
    });
    userRows.push({
      id,
      email: person.email,
      passwordHash: demoHashes[index] ?? sharedCustomerHash,
      fullName: person.fullName,
      phone: person.phone,
      role: person.role,
      pointsBalance: 0, // set from the ledger below
      emailVerifiedAt:
        person.key === "khach2" ? null : addMs(createdAt, 10 * MINUTE),
      createdAt,
      updatedAt: createdAt,
    });
    person.addresses.forEach((address, addressIndex) => {
      addressRows.push({
        id: addressRows.length + 1,
        userId: id,
        recipientName: address.recipientName ?? person.fullName,
        phone: address.phone ?? person.phone,
        provinceCode: address.provinceCode,
        ward: address.ward,
        street: address.street,
        isDefault: addressIndex === 0,
        createdAt: addMs(createdAt, (addressIndex + 1) * HOUR),
        updatedAt: addMs(createdAt, (addressIndex + 1) * HOUR),
      });
    });
  });

  const userId = (key: string) => {
    const id = userIds.get(key);
    if (id === undefined) throw new Error(`seed: unknown user ${key}`);
    return id;
  };
  const adminId = userId("admin");
  const staffId = userId("staff");

  // ---- categories + brands -------------------------------------------------
  const catalogCreatedAt = addMs(now, -240 * DAY);
  const categoryIds = new Map<string, number>();
  const categoryRows: SeedData["categories"] = CATEGORIES.map(
    (category, index) => {
      const id = index + 1;
      categoryIds.set(category.slug, id);
      const parentId = category.parent
        ? categoryIds.get(category.parent)
        : undefined;
      if (category.parent && parentId === undefined) {
        throw new Error(
          `seed: parent category ${category.parent} must come first`,
        );
      }
      return {
        id,
        parentId: parentId ?? null,
        name: category.name,
        slug: category.slug,
        description: category.description,
        sort: category.sort,
        isActive: true,
        createdAt: catalogCreatedAt,
        updatedAt: catalogCreatedAt,
      };
    },
  );
  const categoryById = new Map(CATEGORIES.map((c) => [c.slug, c]));

  const brandIds = new Map<string, number>();
  const brandNames = new Map<string, string>();
  const brandRows: SeedData["brands"] = BRANDS.map((brand, index) => {
    brandIds.set(brand.slug, index + 1);
    brandNames.set(brand.slug, brand.name);
    return {
      id: index + 1,
      name: brand.name,
      slug: brand.slug,
      logoUrl: null,
      description: brand.description,
      createdAt: catalogCreatedAt,
      updatedAt: catalogCreatedAt,
    };
  });

  // ---- products, images, attributes, variants ------------------------------
  const productRows: SeedData["products"] = [];
  const attributeRows: SeedData["productAttributes"] = [];
  const imageRows: SeedData["productImages"] = [];
  const variantRows: SeedData["variants"] = [];
  const variantsBySku = new Map<string, VariantInfo>();
  const productIdBySlug = new Map<string, number>();
  const productKindById = new Map<number, ProductKind>();

  PRODUCTS.forEach((product, productIndex) => {
    const id = productIndex + 1;
    productIdBySlug.set(product.slug, id);
    productKindById.set(id, product.kind);
    const category = categoryById.get(product.category);
    const categoryId = categoryIds.get(product.category);
    const brandId = brandIds.get(product.brand);
    if (!category || categoryId === undefined || brandId === undefined) {
      throw new Error(`seed: bad category/brand on ${product.slug}`);
    }
    const parentName = category.parent
      ? categoryById.get(category.parent)?.name
      : undefined;
    const publishedAt =
      product.publishedDaysAgo === null
        ? null
        : atVn(now, product.publishedDaysAgo, 10, productIndex % 60);
    const createdAt = publishedAt
      ? addMs(publishedAt, -2 * DAY)
      : addMs(now, -3 * DAY);

    const imageIds: number[] = [];
    product.images.forEach((image, sort) => {
      const imageId = imageRows.length + 1;
      imageIds.push(imageId);
      images.push({ file: image.file, svg: image.svg });
      imageRows.push({
        id: imageId,
        productId: id,
        url: `/${SEED_IMAGE_DIR}/${image.file}`,
        alt: image.alt,
        width: PRODUCT_IMAGE_WIDTH,
        height: PRODUCT_IMAGE_HEIGHT,
        sort,
        createdAt,
        updatedAt: createdAt,
      });
    });

    const seenAttributes = new Set<string>();
    for (const [key, value] of product.attributes) {
      const unique = `${key}|${value}`;
      if (seenAttributes.has(unique)) continue;
      seenAttributes.add(unique);
      attributeRows.push({
        id: attributeRows.length + 1,
        productId: id,
        attrKey: key,
        attrValue: value,
        createdAt,
        updatedAt: createdAt,
      });
    }

    const activePrices: number[] = [];
    product.variants.forEach((variant, sort) => {
      const variantId = variantRows.length + 1;
      const imageId =
        variant.imageIndex === undefined
          ? null
          : (imageIds[variant.imageIndex] ?? null);
      const imageUrl =
        imageId === null
          ? null
          : (imageRows.find((row) => row.id === imageId)?.url ?? null);
      if (
        variant.compareAtPrice !== undefined &&
        variant.compareAtPrice <= variant.price
      ) {
        throw new Error(
          `seed: compare_at_price must exceed price on ${variant.sku}`,
        );
      }
      if (variant.isActive !== false) activePrices.push(variant.price);
      variantRows.push({
        id: variantId,
        productId: id,
        sku: variant.sku,
        name: variant.name,
        options: variant.options,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice ?? null,
        stock: 0, // set from inventory movements below
        weightG: variant.weightG,
        imageId,
        isActive: variant.isActive !== false,
        sort,
        createdAt,
        updatedAt: createdAt,
      });
      if (variantsBySku.has(variant.sku))
        throw new Error(`seed: duplicate SKU ${variant.sku}`);
      variantsBySku.set(variant.sku, {
        id: variantId,
        productId: id,
        product,
        def: variant,
        imageUrl:
          imageUrl ??
          imageRows.find((row) => row.id === imageIds[0])?.url ??
          null,
        publishedAt,
      });
    });

    const optionValues = product.variants.flatMap((v) =>
      Object.values(v.options),
    );
    productRows.push({
      id,
      slug: product.slug,
      name: product.name,
      brandId,
      categoryId,
      shortDescription: product.shortDescription,
      description: product.description,
      specs: product.specs,
      status: product.status,
      searchText: buildSearchText([
        product.name,
        brandNames.get(product.brand),
        category.name,
        parentName,
        ...product.attributes.map(([, value]) => value),
        ...optionValues,
      ]),
      minPrice: Math.min(...activePrices),
      maxPrice: Math.max(...activePrices),
      ratingAvg: 0,
      ratingCount: 0,
      soldCount: 0,
      publishedAt,
      createdAt,
      updatedAt: createdAt,
    });
  });

  const variantBySku = (sku: string): VariantInfo => {
    const info = variantsBySku.get(sku);
    if (!info) throw new Error(`seed: unknown SKU ${sku}`);
    return info;
  };

  // ---- flash sales ---------------------------------------------------------
  const runningStart = floorHour(addMs(now, -18 * HOUR));
  const runningEnd = addMs(now, 6 * HOUR);
  const upcomingStart = ceilHour(addMs(now, 48 * HOUR));
  const upcomingEnd = addMs(upcomingStart, 6 * HOUR);
  const flashSaleRows: SeedData["flashSales"] = [
    {
      id: 1,
      name: "Flash sale cuối năm",
      startsAt: runningStart,
      endsAt: runningEnd,
      isActive: true,
      createdAt: addMs(runningStart, -3 * DAY),
      updatedAt: addMs(runningStart, -3 * DAY),
    },
    {
      id: 2,
      name: "Flash sale switch và keycap",
      startsAt: upcomingStart,
      endsAt: upcomingEnd,
      isActive: true,
      createdAt: addMs(now, -1 * DAY),
      updatedAt: addMs(now, -1 * DAY),
    },
  ];
  const flashItems: FlashItemState[] = [];
  const flashItemSale = new Map<number, number>();
  const addFlashItems = (
    saleIndex: number,
    list: typeof RUNNING_FLASH_ITEMS,
  ) => {
    const sale = flashSaleRows[saleIndex];
    if (!sale?.id) throw new Error("seed: missing flash sale");
    for (const [sku, salePrice, quota] of list) {
      const variant = variantBySku(sku);
      if (salePrice >= variant.def.price)
        throw new Error(`seed: flash price must be below price on ${sku}`);
      const item = {
        id: flashItems.length + 1,
        variantId: variant.id,
        salePrice,
        quota,
        sold: 0,
        startsAt: sale.startsAt,
        endsAt: sale.endsAt,
      };
      flashItems.push(item);
      flashItemSale.set(item.id, sale.id);
    }
  };
  addFlashItems(0, RUNNING_FLASH_ITEMS);
  addFlashItems(1, UPCOMING_FLASH_ITEMS);

  // ---- coupons -------------------------------------------------------------
  const couponStates = new Map<string, CouponState>();
  couponDefs(now).forEach((def, index) => {
    couponStates.set(def.code, {
      id: index + 1,
      def,
      usedCount: 0,
      perUser: new Map(),
    });
  });

  // ---- order plans ---------------------------------------------------------
  const plans: OrderPlan[] = [
    // khach@: five orders covering completed, delivered, shipping, pending, cancelled.
    {
      tag: "khach-completed",
      userKey: "khach",
      addressIndex: 1,
      placedAt: atVn(now, 25, 10, 15),
      method: "cod",
      lines: [
        { sku: "NK-N75-GYP-WH", qty: 1 },
        { sku: "MP-GRID-M", qty: 1 },
      ],
      timings: {
        payMinutes: 0,
        confirmHours: 2,
        shipHours: 20,
        deliverHours: 50,
      },
      fate: NORMAL,
    },
    {
      tag: "khach-delivered",
      userKey: "khach",
      addressIndex: 0,
      placedAt: atVn(now, 6, 20, 40),
      method: "vnpay",
      lines: [
        { sku: "KC-GN-BASE", qty: 1 },
        { sku: "SW-GBR-35", qty: 2 },
      ],
      timings: {
        payMinutes: 2,
        confirmHours: 12,
        shipHours: 18,
        deliverHours: 40,
      },
      fate: NORMAL,
    },
    {
      tag: "khach-shipping",
      userKey: "khach",
      addressIndex: 0,
      placedAt: atVn(now, 2, 9, 5),
      method: "cod",
      lines: [{ sku: "WR-WN-TKL", qty: 1 }],
      points: 100,
      note: "Gọi trước khi giao 15 phút.",
      timings: {
        payMinutes: 0,
        confirmHours: 3,
        shipHours: 20,
        deliverHours: 96,
      },
      fate: NORMAL,
    },
    {
      tag: "khach-pending",
      userKey: "khach",
      addressIndex: 0,
      placedAt: addMs(now, -3 * HOUR),
      method: "cod",
      lines: [{ sku: "CB-COIL-OR", qty: 1 }],
      coupon: "FREESHIP",
      couponRequired: true,
      timings: {
        payMinutes: 0,
        confirmHours: 8,
        shipHours: 20,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    {
      tag: "khach-cancelled",
      userKey: "khach",
      addressIndex: 0,
      placedAt: atVn(now, 10, 21, 30),
      method: "cod",
      lines: [{ sku: "FL-F65-GYP-GR", qty: 1 }],
      coupon: "GIAM50K",
      couponRequired: true,
      points: 50,
      timings: {
        payMinutes: 0,
        confirmHours: 10,
        shipHours: 20,
        deliverHours: 48,
      },
      fate: {
        kind: "cancel",
        by: "customer",
        afterHours: 1,
        reason: "Đặt nhầm màu, sẽ đặt lại sau.",
      },
    },
    // VNPay waiting for payment (expires 15 minutes after placing) and one that expired.
    {
      userKey: "c3",
      addressIndex: 0,
      placedAt: addMs(now, -4 * MINUTE),
      method: "vnpay",
      lines: [{ sku: "SW-KSS-35", qty: 2 }],
      timings: {
        payMinutes: 0,
        confirmHours: 1,
        shipHours: 1,
        deliverHours: 1,
      },
      fate: { kind: "awaiting" },
    },
    {
      userKey: "c5",
      addressIndex: 0,
      placedAt: atVn(now, 4, 14, 20),
      method: "vnpay",
      lines: [{ sku: "PA-H65-GMY-OL", qty: 1 }],
      timings: {
        payMinutes: 0,
        confirmHours: 1,
        shipHours: 1,
        deliverHours: 1,
      },
      fate: { kind: "expire" },
    },
    // HETLUOT: the three uses that exhausted it.
    {
      userKey: "c1",
      addressIndex: 0,
      placedAt: atVn(now, 20, 11, 5),
      method: "cod",
      lines: [{ sku: "FL-F75P-GYP-GR", qty: 1 }],
      coupon: "HETLUOT",
      couponRequired: true,
      timings: {
        payMinutes: 0,
        confirmHours: 3,
        shipHours: 18,
        deliverHours: 60,
      },
      fate: NORMAL,
    },
    {
      userKey: "c2",
      addressIndex: 0,
      placedAt: atVn(now, 14, 15, 45),
      method: "vnpay",
      lines: [{ sku: "NK-N104W-GYP-WH", qty: 1 }],
      coupon: "HETLUOT",
      couponRequired: true,
      timings: {
        payMinutes: 3,
        confirmHours: 4,
        shipHours: 20,
        deliverHours: 50,
      },
      fate: NORMAL,
    },
    {
      userKey: "c4",
      addressIndex: 0,
      placedAt: atVn(now, 9, 19, 10),
      method: "cod",
      lines: [{ sku: "KW-K75-GMY-WH", qty: 1 }],
      coupon: "HETLUOT",
      couponRequired: true,
      timings: {
        payMinutes: 0,
        confirmHours: 14,
        shipHours: 10,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    // HETHAN: used before it expired.
    {
      userKey: "c6",
      addressIndex: 0,
      placedAt: atVn(now, 26, 13, 30),
      method: "cod",
      lines: [{ sku: "NK-N65W-GYP-BE", qty: 1 }],
      coupon: "HETHAN",
      couponRequired: true,
      timings: {
        payMinutes: 0,
        confirmHours: 2,
        shipHours: 20,
        deliverHours: 70,
      },
      fate: NORMAL,
    },
    {
      userKey: "c7",
      addressIndex: 0,
      placedAt: atVn(now, 18, 16, 0),
      method: "cod",
      lines: [{ sku: "SC-OTKL-GRD-BK", qty: 1 }],
      coupon: "HETHAN",
      couponRequired: true,
      timings: {
        payMinutes: 0,
        confirmHours: 5,
        shipHours: 22,
        deliverHours: 30,
      },
      fate: NORMAL,
    },
    // The running flash sale: Kit-75 Cam ends at 4/5, Switch Yellow 70 gets split (2 at sale price + 1 regular).
    {
      userKey: "c8",
      addressIndex: 0,
      placedAt: addMs(now, -15 * HOUR),
      method: "vnpay",
      lines: [{ sku: "KW-K75-GMY-OR", qty: 2 }],
      timings: {
        payMinutes: 2,
        confirmHours: 4,
        shipHours: 30,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    {
      userKey: "c9",
      addressIndex: 0,
      placedAt: addMs(now, -9 * HOUR),
      method: "cod",
      lines: [
        { sku: "KW-K75-GMY-OR", qty: 2 },
        { sku: "SW-GYP-70", qty: 1 },
      ],
      timings: {
        payMinutes: 0,
        confirmHours: 3,
        shipHours: 30,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    {
      userKey: "c10",
      addressIndex: 0,
      placedAt: addMs(now, -5 * HOUR),
      method: "cod",
      lines: [
        { sku: "NK-N75-GYP-WH", qty: 1 },
        { sku: "MP-GRID-L", qty: 1 },
      ],
      timings: {
        payMinutes: 0,
        confirmHours: 8,
        shipHours: 30,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    {
      userKey: "c11",
      addressIndex: 0,
      placedAt: addMs(now, -2 * HOUR),
      method: "cod",
      lines: [{ sku: "SW-GYP-70", qty: 3 }],
      timings: {
        payMinutes: 0,
        confirmHours: 6,
        shipHours: 30,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
    // Mono Supply M60 Lite sold out through these two orders.
    {
      userKey: "c12",
      addressIndex: 0,
      placedAt: atVn(now, 27, 9, 40),
      method: "cod",
      lines: [{ sku: "MS-M60L-GRD-BK", qty: 1 }],
      timings: {
        payMinutes: 0,
        confirmHours: 2,
        shipHours: 20,
        deliverHours: 72,
      },
      fate: NORMAL,
    },
    {
      userKey: "c2",
      addressIndex: 0,
      placedAt: atVn(now, 23, 20, 15),
      method: "cod",
      lines: [{ sku: "MS-M60L-GBR-BK", qty: 1 }],
      timings: {
        payMinutes: 0,
        confirmHours: 12,
        shipHours: 20,
        deliverHours: 48,
      },
      fate: NORMAL,
    },
  ];

  // Random history to reach ~60 orders over the last 30 days.
  const sellable = [...variantsBySku.values()].filter(
    (v) =>
      v.product.status === "active" &&
      v.def.isActive !== false &&
      v.publishedAt !== null,
  );
  const kindWeight: Record<ProductKind, number> = {
    keyboard: 34,
    switch: 20,
    keycap: 12,
    "mouse-pad": 16,
    "wrist-rest": 8,
    accessory: 10,
  };
  const randomCount = SEED_ORDER_COUNT - plans.length;
  for (let i = 0; i < randomCount; i += 1) {
    const userKey = random.pick(OTHER_CUSTOMERS);
    let placedAt = atVn(
      now,
      random.int(0, 29),
      random.int(8, 22),
      random.int(0, 59),
    );
    if (placedAt.getTime() > now.getTime() - 40 * MINUTE) {
      placedAt = addMs(now, -random.int(45, 300) * MINUTE);
    }
    const cancelRoll = random.next();
    const fate: Fate =
      cancelRoll < 0.07
        ? {
            kind: "cancel",
            by: "customer",
            afterHours: random.int(1, 3),
            reason: random.pick(CUSTOMER_CANCEL_REASONS),
          }
        : cancelRoll < 0.12
          ? {
              kind: "cancel",
              by: "admin",
              afterHours: random.int(2, 6),
              reason: random.pick(ADMIN_CANCEL_REASONS),
            }
          : NORMAL;
    const lineCount = random.weighted([1, 2, 3], (n) =>
      n === 1 ? 55 : n === 2 ? 35 : 10,
    );
    const pool = sellable.filter(
      (v) =>
        v.publishedAt !== null &&
        v.publishedAt.getTime() < placedAt.getTime() &&
        (fate.kind === "normal" || v.def.targetStock >= 5),
    );
    const lines: OrderPlan["lines"] = [];
    for (let l = 0; l < lineCount; l += 1) {
      const variant = random.weighted(pool, (v) => kindWeight[v.product.kind]);
      if (lines.some((line) => line.sku === variant.def.sku)) continue;
      lines.push({
        sku: variant.def.sku,
        qty: variant.product.kind === "switch" ? random.int(1, 2) : 1,
      });
    }
    const confirmHours =
      random.int(1, 8) +
      (fate.kind === "cancel" && fate.by === "customer" ? fate.afterHours : 0);
    plans.push({
      userKey,
      addressIndex: 0,
      placedAt,
      method: random.chance(0.3) ? "vnpay" : "cod",
      lines,
      coupon: random.chance(0.35)
        ? random.pick(["CHAOBAN", "GIAM50K", "FREESHIP", "CHAOBAN"])
        : undefined,
      note: random.chance(0.2) ? random.pick(ORDER_NOTES) : undefined,
      timings: {
        payMinutes: random.int(1, 4),
        confirmHours,
        shipHours: random.int(8, 30),
        deliverHours: random.int(24, 72),
      },
      fate,
    });
  }

  // Every variant meant to end at 0 stock must have sold out through an order.
  for (const variant of variantsBySku.values()) {
    if (
      variant.def.targetStock !== 0 ||
      variant.product.status !== "active" ||
      variant.def.isActive === false
    )
      continue;
    const sold = plans.some(
      (plan) =>
        plan.fate.kind === "normal" &&
        plan.lines.some((line) => line.sku === variant.def.sku),
    );
    if (sold) continue;
    const candidates = plans.filter(
      (plan) =>
        plan.fate.kind === "normal" &&
        !plan.tag &&
        variant.publishedAt !== null &&
        variant.publishedAt.getTime() < plan.placedAt.getTime() &&
        plan.lines.length < 3,
    );
    random.pick(candidates).lines.push({ sku: variant.def.sku, qty: 1 });
  }

  plans.sort((a, b) => a.placedAt.getTime() - b.placedAt.getTime());

  // ---- simulate the order history in time order ---------------------------
  const orderRows: SeedData["orders"] = [];
  const orderItemRows: SeedData["orderItems"] = [];
  const paymentRows: SeedData["payments"] = [];
  const redemptionRows: SeedData["couponRedemptions"] = [];
  const eventRows: Array<Omit<Row<typeof orderEvents>, "id">> = [];
  const movementEvents: MovementEvent[] = [];
  const pointEvents: PointEvent[] = [];
  const auditEvents: AuditEvent[] = [];
  const soldCount = new Map<number, number>();
  const usedCodes = new Set<string>();
  const taggedOrders = new Map<
    string,
    {
      id: number;
      code: string;
      deliveredAt: Date | null;
      items: Array<{
        id: number;
        productId: number;
        sku: string;
        quantity: number;
      }>;
    }
  >();
  type PendingCancel = { at: Date; apply: () => void };
  const pendingCancels: PendingCancel[] = [];

  const flushCancels = (until: Date) => {
    pendingCancels.sort((a, b) => a.at.getTime() - b.at.getTime());
    while (
      pendingCancels.length > 0 &&
      (pendingCancels[0]?.at.getTime() ?? Infinity) <= until.getTime()
    ) {
      pendingCancels.shift()?.apply();
    }
  };

  const newCode = (prefix: string, date: Date) => {
    for (;;) {
      const code = `${prefix}${yymmdd(date)}-${random.string(CODE_ALPHABET, 5)}`;
      if (!usedCodes.has(code)) {
        usedCodes.add(code);
        return code;
      }
    }
  };

  const audit = (
    actorId: number,
    action: string,
    entityType: string,
    entityId: number,
    changes: Record<string, [unknown, unknown]>,
    at: Date,
  ) => {
    auditEvents.push({
      actorId,
      action,
      entityType,
      entityId: String(entityId),
      changes,
      ip: null,
      createdAt: at,
    });
  };

  for (const plan of plans) {
    flushCancels(plan.placedAt);
    const orderId = orderRows.length + 1;
    const customerId = userId(plan.userKey);
    const address = userAddresses.get(plan.userKey)?.[plan.addressIndex];
    const person = userNames.get(plan.userKey);
    if (!address || !person)
      throw new Error(
        `seed: ${plan.userKey} has no address ${plan.addressIndex}`,
      );
    const province = getProvince(address.provinceCode);
    const code = newCode("KH", plan.placedAt);

    // Priced by the same function as the shop (PLAN 6.1-6.6), as of placing time.
    const placedMs = plan.placedAt.getTime();
    const orderedVariants = new Map<number, VariantInfo>();
    const items: OrderItemInput[] = plan.lines.map(({ sku, qty }) => {
      const variant = variantBySku(sku);
      orderedVariants.set(variant.id, variant);
      const flash = flashItems.find(
        (item) =>
          item.variantId === variant.id &&
          item.startsAt.getTime() <= placedMs &&
          placedMs < item.endsAt.getTime() &&
          item.sold < item.quota,
      );
      return {
        variantId: variant.id,
        price: variant.def.price,
        compareAtPrice: variant.def.compareAtPrice ?? null,
        weightG: variant.def.weightG,
        quantity: qty,
        offer: flash
          ? {
              flashSaleItemId: flash.id,
              salePrice: flash.salePrice,
              quota: flash.quota,
              sold: flash.sold,
              startsAt: flash.startsAt.getTime(),
              endsAt: flash.endsAt.getTime(),
            }
          : null,
      };
    });
    const route = { provinceCode: province.code, warehouseProvinceCode };
    const price = (couponUse: OrderTotalsInput["coupon"]) =>
      computeOrderTotals({
        items,
        now: placedMs,
        coupon: couponUse,
        points: { requested: plan.points ?? 0, balance: Infinity },
        route,
      });

    let coupon: CouponState | undefined;
    let totals = price(null);
    if (plan.coupon) {
      const state = couponStates.get(plan.coupon);
      if (!state) throw new Error(`seed: unknown coupon ${plan.coupon}`);
      const { def } = state;
      const withCoupon = price({
        terms: {
          ...def,
          startsAt: def.startsAt.getTime(),
          endsAt: def.endsAt.getTime(),
          usedCount: state.usedCount,
          isActive: true,
        },
        usedByUser: state.perUser.get(customerId) ?? 0,
      });
      // The simulated customer does not waste a free-shipping coupon on an order that ships free anyway.
      const pointless =
        def.type === "free_shipping" && isFreeShippingAmount(totals.subtotal);
      if (withCoupon.couponApplied && !pointless) {
        coupon = state;
        totals = withCoupon;
      } else if (plan.couponRequired) {
        throw new Error(
          `seed: coupon ${plan.coupon} not valid for hand-written order of ${plan.userKey}`,
        );
      }
    }
    if (totals.pointsUsed !== (plan.points ?? 0))
      throw new Error(`seed: invalid points use on ${code}`);

    type Line = {
      variant: VariantInfo;
      unitPrice: number;
      quantity: number;
      flashItemId: number | null;
    };
    const lines: Line[] = totals.lines.map((line) => {
      const variant = orderedVariants.get(line.variantId);
      if (!variant)
        throw new Error(`seed: priced an unknown variant ${line.variantId}`);
      const flash = flashItems.find((item) => item.id === line.flashSaleItemId);
      if (flash) flash.sold += line.quantity;
      return {
        variant,
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        flashItemId: line.flashSaleItemId,
      };
    });
    const {
      subtotal,
      couponDiscount: discount,
      pointsUsed,
      pointsDiscount,
      total,
      pointsEarned: earned,
    } = totals;
    const shipping = totals.shippingFee ?? 0;
    const weight = lines.reduce(
      (sum, line) => sum + line.variant.def.weightG * line.quantity,
      0,
    );
    const baseShipping = baseShippingFee(route, weight);

    // Timeline (PLAN 6.5). Only events that already happened (<= now) are applied.
    type Step = {
      at: Date;
      from: OrderStatus | null;
      to: OrderStatus;
      actorId: number | null;
      note: string;
    };
    const steps: Step[] = [];
    const isVnpay = plan.method === "vnpay";
    steps.push({
      at: plan.placedAt,
      from: null,
      to: isVnpay ? "pending_payment" : "pending",
      actorId: null,
      note: isVnpay
        ? "Đặt hàng, chờ thanh toán VNPay"
        : "Đặt hàng, thanh toán khi nhận hàng",
    });
    let paidAt: Date | null = null;
    let confirmedAt: Date | null = null;
    let shippedAt: Date | null = null;
    let deliveredAt: Date | null = null;
    let cancelledAt: Date | null = null;
    let cancelledReason: string | null = null;
    let cancelActorId: number | null = null;
    let trackingCode: string | null = null;
    let carrier: string | null = null;
    const operatorId = random.chance(0.25) ? adminId : staffId;

    if (plan.fate.kind === "expire") {
      cancelledAt = addMs(plan.placedAt, 15 * MINUTE);
      cancelledReason = "Quá hạn thanh toán VNPay (15 phút).";
      steps.push({
        at: cancelledAt,
        from: "pending_payment",
        to: "cancelled",
        actorId: null,
        note: cancelledReason,
      });
    } else if (plan.fate.kind !== "awaiting") {
      let readyAt = plan.placedAt;
      if (isVnpay) {
        paidAt = addMs(plan.placedAt, plan.timings.payMinutes * MINUTE);
        readyAt = paidAt;
        steps.push({
          at: paidAt,
          from: "pending_payment",
          to: "pending",
          actorId: null,
          note: "Thanh toán VNPay thành công",
        });
      }
      const confirmAt = addMs(readyAt, plan.timings.confirmHours * HOUR);
      const shipAt = addMs(confirmAt, plan.timings.shipHours * HOUR);
      const deliverAt = addMs(shipAt, plan.timings.deliverHours * HOUR);
      const completeAt = addMs(deliverAt, 7 * DAY);
      const fate = plan.fate;
      if (fate.kind === "cancel" && fate.by === "customer") {
        cancelledAt = addMs(readyAt, fate.afterHours * HOUR);
        cancelledReason = fate.reason;
        steps.push({
          at: cancelledAt,
          from: "pending",
          to: "cancelled",
          actorId: null,
          note: `Khách hủy: ${fate.reason}`,
        });
      } else {
        confirmedAt = confirmAt;
        steps.push({
          at: confirmAt,
          from: "pending",
          to: "confirmed",
          actorId: operatorId,
          note: "Đã gọi xác nhận đơn với khách",
        });
        if (fate.kind === "cancel") {
          cancelledAt = addMs(confirmAt, fate.afterHours * HOUR);
          cancelledReason = fate.reason;
          cancelActorId = operatorId;
          steps.push({
            at: cancelledAt,
            from: "confirmed",
            to: "cancelled",
            actorId: operatorId,
            note: `Shop hủy: ${fate.reason}`,
          });
        } else {
          shippedAt = shipAt;
          trackingCode = `KHX${random.int(10_000_000, 99_999_999)}`;
          carrier = random.pick(CARRIERS);
          steps.push({
            at: shipAt,
            from: "confirmed",
            to: "shipping",
            actorId: operatorId,
            note: `Đã giao cho ${carrier}, mã vận đơn ${trackingCode}`,
          });
          deliveredAt = deliverAt;
          steps.push({
            at: deliverAt,
            from: "shipping",
            to: "delivered",
            actorId: staffId,
            note: "Giao hàng thành công",
          });
          steps.push({
            at: completeAt,
            from: "delivered",
            to: "completed",
            actorId: null,
            note: "Tự động hoàn tất sau 7 ngày",
          });
        }
      }
    }

    const happened = steps.filter((step) => step.at.getTime() <= now.getTime());
    const status = happened[happened.length - 1]?.to ?? "pending";
    const reached = (s: OrderStatus) => happened.some((step) => step.to === s);
    if (!reached("confirmed")) confirmedAt = null;
    if (!reached("shipping")) {
      shippedAt = null;
      trackingCode = null;
      carrier = null;
    }
    if (!reached("delivered")) deliveredAt = null;
    if (!reached("cancelled")) {
      cancelledAt = null;
      cancelledReason = null;
    }
    if (paidAt && paidAt.getTime() > now.getTime()) paidAt = null;

    const isDelivered = status === "delivered" || status === "completed";
    let paymentStatus: Row<typeof orders>["paymentStatus"] = "unpaid";
    if (isVnpay) {
      if (plan.fate.kind === "expire" && cancelledAt) paymentStatus = "failed";
      else if (paidAt)
        paymentStatus = status === "cancelled" ? "refunded" : "paid";
    } else if (isDelivered) {
      paymentStatus = "paid";
      paidAt = deliveredAt;
    }

    orderRows.push({
      id: orderId,
      code,
      userId: customerId,
      status,
      paymentMethod: plan.method,
      paymentStatus,
      paidAt,
      paymentExpiresAt: isVnpay ? addMs(plan.placedAt, 15 * MINUTE) : null,
      subtotal,
      discountTotal: discount,
      pointsUsed,
      pointsDiscount,
      shippingFee: shipping,
      total,
      pointsEarned: earned,
      couponCode: coupon?.def.code ?? null,
      shipName: address.recipientName ?? person.fullName,
      shipPhone: address.phone ?? person.phone,
      shipProvinceCode: province.code,
      shipProvinceName: province.name,
      shipWard: address.ward,
      shipStreet: address.street,
      note: plan.note ?? null,
      trackingCode,
      carrier,
      cancelledReason,
      placedAt: plan.placedAt,
      confirmedAt,
      shippedAt,
      deliveredAt,
      cancelledAt,
      createdAt: plan.placedAt,
      updatedAt: happened[happened.length - 1]?.at ?? plan.placedAt,
    });

    const itemSummaries: Array<{
      id: number;
      productId: number;
      sku: string;
      quantity: number;
    }> = [];
    for (const line of lines) {
      const itemId = orderItemRows.length + 1;
      orderItemRows.push({
        id: itemId,
        orderId,
        variantId: line.variant.id,
        productId: line.variant.productId,
        productName: line.variant.product.name,
        variantName: line.variant.def.name,
        sku: line.variant.def.sku,
        imageUrl: line.variant.imageUrl,
        unitPrice: line.unitPrice,
        originalPrice: line.variant.def.price,
        flashSaleItemId: line.flashItemId,
        quantity: line.quantity,
        lineTotal: line.unitPrice * line.quantity,
        createdAt: plan.placedAt,
        updatedAt: plan.placedAt,
      });
      itemSummaries.push({
        id: itemId,
        productId: line.variant.productId,
        sku: line.variant.def.sku,
        quantity: line.quantity,
      });
      if (isDelivered)
        soldCount.set(
          line.variant.productId,
          (soldCount.get(line.variant.productId) ?? 0) + line.quantity,
        );
    }
    if (plan.tag)
      taggedOrders.set(plan.tag, {
        id: orderId,
        code,
        deliveredAt,
        items: itemSummaries,
      });

    for (const step of happened) {
      eventRows.push({
        orderId,
        fromStatus: step.from,
        toStatus: step.to,
        note: step.note,
        actorId: step.actorId,
        createdAt: step.at,
      });
      if (step.actorId !== null) {
        const changes: Record<string, [unknown, unknown]> = {
          status: [step.from, step.to],
        };
        if (step.to === "shipping") {
          changes.tracking_code = [null, trackingCode];
          changes.carrier = [null, carrier];
        }
        if (step.to === "cancelled")
          changes.cancelled_reason = [null, cancelledReason];
        audit(
          step.actorId,
          "order.status_change",
          "order",
          orderId,
          changes,
          step.at,
        );
      }
    }

    if (isVnpay) {
      paymentRows.push({
        id: paymentRows.length + 1,
        orderId,
        provider: "mock",
        txnRef: `${code}-1`,
        amount: total,
        status:
          paymentStatus === "failed"
            ? "failed"
            : paidAt
              ? "success"
              : "pending",
        raw: {
          source: "seed",
          result:
            paymentStatus === "failed"
              ? "expired"
              : paidAt
                ? "success"
                : "waiting",
        },
        refundedAt: paymentStatus === "refunded" ? cancelledAt : null,
        refundedBy: paymentStatus === "refunded" ? staffId : null,
        createdAt: plan.placedAt,
        updatedAt: paidAt ?? cancelledAt ?? plan.placedAt,
      });
    }

    // Stock leaves at placing time, one movement per variant.
    const qtyByVariant = new Map<number, number>();
    for (const line of lines)
      qtyByVariant.set(
        line.variant.id,
        (qtyByVariant.get(line.variant.id) ?? 0) + line.quantity,
      );
    for (const [variantId, quantity] of qtyByVariant) {
      movementEvents.push({
        variantId,
        delta: -quantity,
        reason: "order",
        refType: "order",
        refId: orderId,
        note: `Đơn ${code}`,
        actorId: null,
        at: plan.placedAt,
      });
    }

    if (coupon) {
      coupon.usedCount += 1;
      coupon.perUser.set(customerId, (coupon.perUser.get(customerId) ?? 0) + 1);
      redemptionRows.push({
        id: redemptionRows.length + 1,
        couponId: coupon.id,
        userId: customerId,
        orderId,
        discountAmount:
          coupon.def.type === "free_shipping" ? baseShipping : discount,
        revertedAt: null,
        createdAt: plan.placedAt,
        updatedAt: plan.placedAt,
      });
    }
    const redemption = coupon
      ? redemptionRows[redemptionRows.length - 1]
      : undefined;

    if (pointsUsed > 0) {
      pointEvents.push({
        userId: customerId,
        delta: -pointsUsed,
        reason: "order_redeemed",
        orderId,
        note: `Dùng điểm cho đơn ${code}`,
        at: plan.placedAt,
      });
    }
    if (deliveredAt && earned > 0) {
      pointEvents.push({
        userId: customerId,
        delta: earned,
        reason: "order_earned",
        orderId,
        note: `Tích điểm đơn ${code}`,
        at: deliveredAt,
      });
    }

    if (cancelledAt) {
      const at = cancelledAt;
      const usedCoupon = coupon;
      pendingCancels.push({
        at,
        apply: () => {
          for (const line of lines) {
            if (line.flashItemId === null) continue;
            const item = flashItems.find((f) => f.id === line.flashItemId);
            if (item) item.sold -= line.quantity;
          }
          if (usedCoupon && redemption) {
            usedCoupon.usedCount -= 1;
            usedCoupon.perUser.set(
              customerId,
              (usedCoupon.perUser.get(customerId) ?? 1) - 1,
            );
            redemption.revertedAt = at;
            redemption.updatedAt = at;
          }
          for (const [variantId, quantity] of qtyByVariant) {
            movementEvents.push({
              variantId,
              delta: quantity,
              reason: "order_cancel",
              refType: "order",
              refId: orderId,
              note: `Hủy đơn ${code}`,
              actorId: cancelActorId,
              at,
            });
          }
          if (pointsUsed > 0) {
            pointEvents.push({
              userId: customerId,
              delta: pointsUsed,
              reason: "order_cancel_refund",
              orderId,
              note: `Hoàn điểm đơn hủy ${code}`,
              at,
            });
          }
        },
      });
    }
  }
  flushCancels(new Date(8.64e15));

  // ---- inventory: initial stock so every variant ends at its target --------
  const restockAt = atVn(now, 12, 9, 30);
  for (const sku of RESTOCKS) {
    const variant = variantBySku(sku);
    movementEvents.push({
      variantId: variant.id,
      delta: 20,
      reason: "restock",
      refType: null,
      refId: null,
      note: "Nhập hàng đợt mới từ nhà cung cấp",
      actorId: staffId,
      at: restockAt,
    });
  }
  const initialAt = atVn(now, 45, 8, 0);
  const movementRows: Array<Omit<Row<typeof inventoryMovements>, "id">> = [];
  const finalStock = new Map<number, number>();
  for (const variant of variantsBySku.values()) {
    const events = movementEvents
      .filter((e) => e.variantId === variant.id)
      .sort((a, b) => a.at.getTime() - b.at.getTime() || a.delta - b.delta);
    const net = events.reduce((sum, e) => sum + e.delta, 0);
    let initial = variant.def.targetStock - net;
    let running = initial;
    let lowest = initial;
    for (const event of events) {
      running += event.delta;
      lowest = Math.min(lowest, running);
    }
    if (lowest < 0) initial -= lowest;
    running = initial;
    if (initial > 0) {
      movementRows.push({
        variantId: variant.id,
        delta: initial,
        reason: "initial",
        refType: null,
        refId: null,
        note: "Tồn kho ban đầu",
        actorId: null,
        stockAfter: initial,
        createdAt: initialAt,
      });
    }
    for (const event of events) {
      running += event.delta;
      movementRows.push({
        variantId: variant.id,
        delta: event.delta,
        reason: event.reason,
        refType: event.refType,
        refId: event.refId,
        note: event.note,
        actorId: event.actorId,
        stockAfter: running,
        createdAt: event.at,
      });
      if (event.reason === "restock" && event.actorId !== null) {
        audit(
          event.actorId,
          "inventory.adjust",
          "variant",
          variant.id,
          {
            stock: [running - event.delta, running],
            reason: [null, "restock"],
          },
          event.at,
        );
      }
    }
    finalStock.set(variant.id, running);
  }
  for (const row of variantRows) {
    if (row.id !== undefined) row.stock = finalStock.get(row.id) ?? 0;
  }

  // ---- points ledger -------------------------------------------------------
  const khachId = userId("khach");
  const khachNet = pointEvents
    .filter((e) => e.userId === khachId)
    .reduce((sum, e) => sum + e.delta, 0);
  const welcomeBonus = KHACH_POINTS_BALANCE - khachNet;
  if (welcomeBonus <= 0)
    throw new Error("seed: khach@ earns too many points for a 350 balance");
  const bonusAt = atVn(now, 28, 11, 0);
  pointEvents.push({
    userId: khachId,
    delta: welcomeBonus,
    reason: "admin_adjust",
    orderId: null,
    note: "Tặng điểm thành viên mới",
    at: bonusAt,
  });
  audit(
    adminId,
    "user.points_adjust",
    "user",
    khachId,
    { points_balance: [0, welcomeBonus] },
    bonusAt,
  );

  const ledgerRows: Array<Omit<Row<typeof pointLedger>, "id">> = [];
  const balances = new Map<number, number>();
  for (const event of [...pointEvents].sort(
    (a, b) => a.at.getTime() - b.at.getTime(),
  )) {
    const balance = (balances.get(event.userId) ?? 0) + event.delta;
    if (balance < 0)
      throw new Error(
        `seed: points balance of user ${event.userId} would go negative`,
      );
    balances.set(event.userId, balance);
    ledgerRows.push({
      userId: event.userId,
      delta: event.delta,
      reason: event.reason,
      orderId: event.orderId,
      note: event.note,
      balanceAfter: balance,
      createdAt: event.at,
    });
  }
  for (const row of userRows) {
    if (row.id !== undefined) row.pointsBalance = balances.get(row.id) ?? 0;
  }

  // ---- reviews ---------------------------------------------------------------
  const reviewRows: SeedData["reviews"] = [];
  const reviewTexts = (
    kind: ProductKind,
    rating: number,
    index: number,
  ): ReviewText => {
    const pool = kind === "keyboard" ? KEYBOARD_REVIEWS : ACCESSORY_REVIEWS;
    const bucket =
      rating === 5
        ? pool.great
        : rating === 4
          ? pool.good
          : rating === 3
            ? pool.ok
            : pool.bad;
    return bucket[index % bucket.length] ?? { title: "Ổn", body: "Dùng ổn." };
  };
  const addReview = (args: {
    productId: number;
    userId: number;
    orderId: number;
    rating: number;
    text: ReviewText;
    status: "published" | "hidden";
    at: Date;
    reply?: string;
  }) => {
    reviewRows.push({
      id: reviewRows.length + 1,
      productId: args.productId,
      userId: args.userId,
      orderId: args.orderId,
      rating: args.rating,
      title: args.text.title,
      body: args.text.body,
      status: args.status,
      adminReply: args.reply ?? null,
      createdAt: args.at,
      updatedAt: args.at,
    });
  };

  const khachCompleted = taggedOrders.get("khach-completed");
  const khachDelivered = taggedOrders.get("khach-delivered");
  if (!khachCompleted?.deliveredAt || !khachDelivered?.deliveredAt) {
    throw new Error("seed: khach@ needs a completed and a delivered order");
  }
  const n75 = productIdBySlug.get("nordkey-n75");
  const keycapGn = productIdBySlug.get("keycap-mono-supply-giay-nga");
  if (n75 === undefined || keycapGn === undefined)
    throw new Error("seed: missing review products");
  addReview({
    productId: n75,
    userId: khachId,
    orderId: khachCompleted.id,
    rating: 5,
    text: {
      title: "Gõ êm, pin dùng gần ba tuần",
      body: "Mua bản Gateron Yellow Pro màu trắng. Switch êm, keycap PBT chữ rõ. Kết nối Bluetooth với MacBook không bị trễ.",
    },
    status: "published",
    at: addMs(khachCompleted.deliveredAt, 2 * DAY),
  });
  addReview({
    productId: keycapGn,
    userId: khachId,
    orderId: khachDelivered.id,
    rating: 4,
    text: {
      title: "Màu đẹp, phím Esc cam rất hợp",
      body: "Màu ngà ngoài đời ấm hơn ảnh một chút. Chữ in sắc. Trừ một sao vì hộp hơi móp khi nhận.",
    },
    status: "published",
    at: addMs(khachDelivered.deliveredAt, 20 * HOUR),
    reply:
      "Cảm ơn bạn. Shop đã nhắc bên vận chuyển chèn thêm xốp cho hộp keycap.",
  });

  const candidates = new Map<
    string,
    { productId: number; userId: number; orderId: number; deliveredAt: Date }
  >();
  for (const order of orderRows) {
    if (
      (order.status !== "delivered" && order.status !== "completed") ||
      !order.deliveredAt ||
      order.userId === khachId
    )
      continue;
    for (const item of orderItemRows) {
      if (item.orderId !== order.id) continue;
      const key = `${order.userId}|${item.productId}`;
      if (!candidates.has(key) && order.id !== undefined) {
        candidates.set(key, {
          productId: item.productId,
          userId: order.userId,
          orderId: order.id,
          deliveredAt: order.deliveredAt,
        });
      }
    }
  }
  const picked = random
    .shuffle([...candidates.values()])
    .slice(0, REVIEW_RATINGS.length);
  if (picked.length < REVIEW_RATINGS.length)
    throw new Error(`seed: only ${picked.length} review candidates`);
  picked.forEach((candidate, index) => {
    const rating = REVIEW_RATINGS[index] ?? 5;
    const hidden = HIDDEN_REVIEW_INDEXES.has(index);
    const kind = productKindById.get(candidate.productId) ?? "accessory";
    const delay = random.int(20, 96) * HOUR;
    let at = addMs(candidate.deliveredAt, delay);
    if (at.getTime() > now.getTime() - HOUR)
      at = addMs(
        candidate.deliveredAt,
        Math.max(HOUR, (now.getTime() - candidate.deliveredAt.getTime()) / 2),
      );
    const reply =
      !hidden && rating <= 3
        ? "Cảm ơn bạn đã góp ý. Shop đã liên hệ qua số điện thoại trong đơn để hỗ trợ đổi hoặc chỉnh lại."
        : !hidden && index === 4
          ? "Cảm ơn bạn đã ủng hộ KeyHaus."
          : undefined;
    addReview({
      productId: candidate.productId,
      userId: candidate.userId,
      orderId: candidate.orderId,
      rating: hidden ? (index % 2 === 0 ? 1 : 5) : rating,
      text: hidden
        ? (HIDDEN_REVIEW_BODIES[index % 2] ?? { title: "Ẩn", body: "Ẩn" })
        : reviewTexts(kind, rating, index),
      status: hidden ? "hidden" : "published",
      at,
      reply,
    });
  });

  for (const product of productRows) {
    const published = reviewRows.filter(
      (r) => r.productId === product.id && r.status === "published",
    );
    const sum = published.reduce((total, r) => total + r.rating, 0);
    product.ratingCount = published.length;
    product.ratingAvg =
      published.length === 0
        ? 0
        : Math.round((sum / published.length) * 10) / 10;
    product.soldCount =
      product.id === undefined ? 0 : (soldCount.get(product.id) ?? 0);
  }

  // ---- questions -----------------------------------------------------------
  const questionRows: SeedData["productQuestions"] = QUESTIONS.map(
    (q, index) => {
      const productId = productIdBySlug.get(q.productSlug);
      if (productId === undefined)
        throw new Error(`seed: unknown product ${q.productSlug}`);
      const createdAt =
        q.daysAgo === 0
          ? addMs(now, -2 * HOUR)
          : atVn(now, q.daysAgo, 9 + (index % 10), (index * 13) % 60);
      const answeredAt = q.answer
        ? addMs(createdAt, (3 + index * 2) * HOUR)
        : null;
      return {
        id: index + 1,
        productId,
        userId: userId(q.userKey),
        question: q.question,
        answer: q.answer ?? null,
        answeredBy: q.answeredByKey ? userId(q.answeredByKey) : null,
        answeredAt,
        status: q.answer ? "published" : "pending",
        createdAt,
        updatedAt: answeredAt ?? createdAt,
      };
    },
  );
  for (const q of questionRows) {
    if (q.answeredBy && q.answeredAt && q.id !== undefined) {
      audit(
        q.answeredBy,
        "question.answer",
        "product_question",
        q.id,
        { status: ["pending", "published"] },
        q.answeredAt,
      );
    }
  }

  // ---- khach@'s return request on the delivered order ------------------------
  const switchLine = khachDelivered.items.find(
    (item) => item.sku === "SW-GBR-35",
  );
  if (!switchLine)
    throw new Error("seed: khach@ delivered order lost its switch line");
  const returnAt = addMs(khachDelivered.deliveredAt, 22 * HOUR);
  const returnRows: SeedData["returnRequests"] = [
    {
      id: 1,
      orderId: khachDelivered.id,
      userId: khachId,
      code: newCode("RT", returnAt),
      reason: "defective",
      note: "Một gói có 2 con switch bị kẹt, nhấn xuống không nảy lên. Mình gửi lại cả gói.",
      status: "requested",
      refundAmount: null,
      adminNote: null,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: returnAt,
      updatedAt: returnAt,
    },
  ];
  const returnItemRows: SeedData["returnItems"] = [
    {
      id: 1,
      returnRequestId: 1,
      orderItemId: switchLine.id,
      quantity: 1,
      createdAt: returnAt,
      updatedAt: returnAt,
    },
  ];

  // ---- carts, wishlist, stock alerts ---------------------------------------
  const cartAt = addMs(now, -26 * HOUR);
  const cartRows: SeedData["carts"] = [
    {
      id: 1,
      userId: khachId,
      guestToken: null,
      createdAt: cartAt,
      updatedAt: cartAt,
    },
  ];
  const cartItemRows: SeedData["cartItems"] = [
    {
      id: 1,
      cartId: 1,
      variantId: variantBySku("KC-TC-BASE").id,
      quantity: 1,
      priceSeen: variantBySku("KC-TC-BASE").def.price,
      createdAt: cartAt,
      updatedAt: cartAt,
    },
    {
      id: 2,
      cartId: 1,
      variantId: variantBySku("SW-KBJ-35").id,
      quantity: 1,
      priceSeen: variantBySku("SW-KBJ-35").def.price,
      createdAt: cartAt,
      updatedAt: cartAt,
    },
  ];
  const wishlistRows: SeedData["wishlistItems"] = [
    "ferrum-labs-f75-titan",
    "kitsune-works-kit-75",
    "pebble-audio-hush-75",
  ].map((slug, index) => {
    const productId = productIdBySlug.get(slug);
    if (productId === undefined)
      throw new Error(`seed: unknown product ${slug}`);
    const at = addMs(now, -(index + 2) * DAY);
    return {
      id: index + 1,
      userId: khachId,
      productId,
      createdAt: at,
      updatedAt: at,
    };
  });
  const subscriptionRows: SeedData["stockSubscriptions"] = [
    {
      id: 1,
      variantId: variantBySku("CB-COIL-WH").id,
      email: "khach@keyhaus.local",
      userId: khachId,
      notifiedAt: null,
      createdAt: addMs(now, -4 * DAY),
      updatedAt: addMs(now, -4 * DAY),
    },
    {
      id: 2,
      variantId: variantBySku("MS-M60L-GRD-BK").id,
      email: "minh.anh@example.com",
      userId: null,
      notifiedAt: null,
      createdAt: addMs(now, -6 * DAY),
      updatedAt: addMs(now, -6 * DAY),
    },
    {
      id: 3,
      variantId: variantBySku("KC-HH-PLUS").id,
      email: "my.dang@example.com",
      userId: userId("c4"),
      notifiedAt: null,
      createdAt: addMs(now, -1 * DAY),
      updatedAt: addMs(now, -1 * DAY),
    },
  ];

  // ---- banners -------------------------------------------------------------
  const bannerAt = addMs(now, -10 * DAY);
  const heroColors = COLORS.GR.colors;
  images.push(
    {
      file: "banner-hero-f75-pro.svg",
      svg: heroKeyboardBannerSvg("Ferrum Labs F75 Pro", heroColors),
    },
    {
      file: "banner-hero-switch.svg",
      svg: heroSwitchBannerSvg("Switch đóng gói 35, 70, 90 con", [
        SWITCHES.GYP.colors,
        SWITCHES.GBR.colors,
        SWITCHES.KBW.colors,
      ]),
    },
    {
      file: "banner-strip-freeship.svg",
      svg: stripBannerSvg("Miễn phí giao hàng cho đơn từ 1.000.000₫"),
    },
  );
  const bannerRows: SeedData["banners"] = [
    {
      id: 1,
      title: "Ferrum Labs F75 Pro",
      subtitle: "Vỏ nhôm, gasket mount, ba chế độ kết nối. Từ 2.890.000₫.",
      imageUrl: `/${SEED_IMAGE_DIR}/banner-hero-f75-pro.svg`,
      linkUrl: "/p/ferrum-labs-f75-pro",
      placement: "home_hero",
      sort: 1,
      isActive: true,
      startsAt: null,
      endsAt: null,
      createdAt: bannerAt,
      updatedAt: bannerAt,
    },
    {
      id: 2,
      title: "Switch đóng gói 35, 70, 90 con",
      subtitle:
        "Linear, tactile, clicky. Mỗi loại ghi rõ lực nhấn và hành trình.",
      imageUrl: `/${SEED_IMAGE_DIR}/banner-hero-switch.svg`,
      linkUrl: "/c/switch",
      placement: "home_hero",
      sort: 2,
      isActive: true,
      startsAt: null,
      endsAt: null,
      createdAt: bannerAt,
      updatedAt: bannerAt,
    },
    {
      id: 3,
      title: "Miễn phí giao hàng cho đơn từ 1.000.000₫",
      subtitle: "Tính sau mã giảm giá, trước khi trừ điểm.",
      imageUrl: `/${SEED_IMAGE_DIR}/banner-strip-freeship.svg`,
      linkUrl: "/c/ban-phim",
      placement: "home_strip",
      sort: 1,
      isActive: true,
      startsAt: null,
      endsAt: null,
      createdAt: bannerAt,
      updatedAt: bannerAt,
    },
  ];

  // ---- final assembly (ids follow time order for log tables) ---------------
  const byTime = <T extends { createdAt?: Date }>(rows: T[]) =>
    [...rows].sort(
      (a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
    );

  const flashSaleItemRows: SeedData["flashSaleItems"] = flashItems.map(
    (item) => {
      const saleId = flashItemSale.get(item.id);
      const sale = flashSaleRows.find((s) => s.id === saleId);
      return {
        id: item.id,
        flashSaleId: saleId ?? 0,
        variantId: item.variantId,
        salePrice: item.salePrice,
        quota: item.quota,
        sold: item.sold,
        createdAt: sale?.createdAt,
        updatedAt: sale?.createdAt,
      };
    },
  );

  const couponRows: SeedData["coupons"] = [...couponStates.values()].map(
    (state) => ({
      id: state.id,
      code: state.def.code,
      description: COUPON_DESCRIPTIONS[state.def.code] ?? "",
      type: state.def.type,
      value: state.def.value,
      maxDiscount: state.def.maxDiscount,
      minSubtotal: state.def.minSubtotal,
      startsAt: state.def.startsAt,
      endsAt: state.def.endsAt,
      usageLimit: state.def.usageLimit,
      perUserLimit: state.def.perUserLimit,
      usedCount: state.usedCount,
      isActive: true,
      appliesToFlashSale: state.def.appliesToFlashSale,
      createdAt: state.def.startsAt,
      updatedAt: state.def.startsAt,
    }),
  );

  return {
    users: userRows,
    addresses: addressRows,
    categories: categoryRows,
    brands: brandRows,
    products: productRows,
    productAttributes: attributeRows,
    productImages: imageRows,
    variants: variantRows,
    inventoryMovements: byTime(movementRows).map((row, index) => ({
      ...row,
      id: index + 1,
    })),
    stockSubscriptions: subscriptionRows,
    banners: bannerRows,
    flashSales: flashSaleRows,
    flashSaleItems: flashSaleItemRows,
    coupons: couponRows,
    couponRedemptions: redemptionRows,
    carts: cartRows,
    cartItems: cartItemRows,
    wishlistItems: wishlistRows,
    orders: orderRows,
    orderItems: orderItemRows,
    orderEvents: byTime(eventRows).map((row, index) => ({
      ...row,
      id: index + 1,
    })),
    payments: paymentRows,
    reviews: reviewRows,
    productQuestions: questionRows,
    returnRequests: returnRows,
    returnItems: returnItemRows,
    pointLedger: byTime(ledgerRows).map((row, index) => ({
      ...row,
      id: index + 1,
    })),
    auditLogs: byTime(auditEvents).map((row, index) => ({
      ...row,
      id: index + 1,
    })),
    images,
  };
}
