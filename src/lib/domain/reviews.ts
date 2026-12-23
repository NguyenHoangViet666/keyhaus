import type { ReviewStatus } from "./enums";

/** Review rules (PLAN 6.9). Pure functions. */

export const REVIEW_EDIT_DAYS = 30;
const REVIEW_EDIT_MS = REVIEW_EDIT_DAYS * 24 * 60 * 60 * 1000;

/** `reviews.title` holds 120 characters; `body` is TEXT, capped by us. */
export const REVIEW_TITLE_MAX = 120;
export const REVIEW_BODY_MAX = 2000;

/** A review can be changed for 30 days after it was first written. */
export const canEditReview = (createdAt: number, now: number): boolean =>
  now < createdAt + REVIEW_EDIT_MS;

/** Reply of the shop under a review; TEXT, capped by us. */
export const REVIEW_REPLY_MAX = 1000;

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  published: "Đang hiện",
  hidden: "Đã ẩn",
};
