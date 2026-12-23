/** Orders as the browser sees them. Plain JSON values, no server imports. */
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/lib/domain/enums";

import type { ImageDTO } from "./catalog-types";

export type OrderSummaryDTO = {
  code: string;
  status: OrderStatus;
  /** Epoch milliseconds, like every time below. */
  placedAt: number;
  total: number;
  units: number;
  /** "Akko 5075B Plus" and how many other lines there are. */
  firstItem: string;
  otherItems: number;
  image: ImageDTO | null;
  refundDue: boolean;
};

export type OrderItemDTO = {
  id: number;
  productId: number;
  productName: string;
  variantName: string;
  sku: string;
  /** For the link to the product page; null when that page is gone. */
  slug: string | null;
  image: ImageDTO | null;
  unitPrice: number;
  originalPrice: number;
  flashSale: boolean;
  quantity: number;
  lineTotal: number;
};

export type OrderEventDTO = {
  id: number;
  /** null when the entry only records something and the status stays. */
  status: OrderStatus | null;
  note: string | null;
  at: number;
};

export type OrderDTO = {
  code: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paidAt: number | null;
  paymentExpiresAt: number | null;
  subtotal: number;
  discountTotal: number;
  couponCode: string | null;
  pointsUsed: number;
  pointsDiscount: number;
  shippingFee: number;
  total: number;
  pointsEarned: number;
  ship: {
    name: string;
    phone: string;
    provinceName: string;
    ward: string;
    street: string;
  };
  note: string | null;
  trackingCode: string | null;
  carrier: string | null;
  cancelledReason: string | null;
  placedAt: number;
  items: OrderItemDTO[];
  /** Oldest first. */
  events: OrderEventDTO[];
};
