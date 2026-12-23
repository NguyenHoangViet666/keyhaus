/** After-sales data as the browser sees it. Plain JSON values. */
import type {
  PointReason,
  ReturnReason,
  ReturnStatus,
} from "@/lib/domain/enums";
import type { ReturnableLine, ReturnRefusal } from "@/lib/domain/returns";

/** The review of the person looking at the page. */
export type OwnReviewDTO = {
  rating: number;
  title: string;
  body: string;
  /** Epoch milliseconds, like every time below. */
  createdAt: number;
  /** Still within the 30 days. */
  editable: boolean;
  /** Taken off the product page by the shop. */
  hidden: boolean;
};

export type OwnQuestionDTO = { id: number; question: string; askedAt: number };

export type ReturnOptionsDTO = {
  /** Why the order takes no request now; null when it does. */
  refusal: ReturnRefusal | null;
  /** When returns end; null before the delivery. */
  deadline: number | null;
  lines: ReturnableLine[];
};

export type ReturnDTO = {
  code: string;
  orderCode: string;
  status: ReturnStatus;
  reason: ReturnReason;
  note: string | null;
  requestedAt: number;
  /** Only once the money is on its way back. */
  refundAmount: number | null;
  /** The shop's reason, only when it said no. */
  rejection: string | null;
  /** How to send the goods back, only while the shop waits for them. */
  instructions: string | null;
  items: {
    id: number;
    productName: string;
    variantName: string;
    quantity: number;
  }[];
};

export type PointChangeDTO = {
  id: number;
  at: number;
  delta: number;
  balanceAfter: number;
  reason: PointReason;
  note: string | null;
  orderCode: string | null;
};

export type PageOf<T> = {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
};
