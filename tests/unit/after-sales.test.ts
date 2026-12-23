import { describe, expect, it } from "vitest";

import { startOfDayVN } from "@/lib/domain/datetime";
import { POINT_REASONS } from "@/lib/domain/enums";
import { formatPointsDelta, POINT_REASON_LABELS } from "@/lib/domain/points";
import {
  canEditReview,
  REVIEW_BODY_MAX,
  REVIEW_TITLE_MAX,
} from "@/lib/domain/reviews";
import { QUESTION_MAX } from "@/lib/domain/questions";
import {
  questionSchema,
  returnRequestSchema,
  reviewSchema,
} from "@/lib/validation/after-sales";
import { fieldErrorsOf } from "@/lib/validation/common";

const DAY = 24 * 60 * 60 * 1000;

describe("canEditReview: 30 days (PLAN 6.9)", () => {
  const written = Date.UTC(2026, 10, 1, 5);
  it("is open until the last millisecond of the 30th day", () => {
    expect(canEditReview(written, written)).toBe(true);
    expect(canEditReview(written, written + 30 * DAY - 1)).toBe(true);
    expect(canEditReview(written, written + 30 * DAY)).toBe(false);
    expect(canEditReview(written, written + 365 * DAY)).toBe(false);
  });
});

describe("startOfDayVN: the day of the question limit", () => {
  it.each([
    // 17:00 UTC is midnight in Vietnam.
    ["2026-12-19T16:59:59.999Z", "2026-12-18T17:00:00.000Z"],
    ["2026-12-19T17:00:00.000Z", "2026-12-19T17:00:00.000Z"],
    ["2026-12-20T03:00:00.000Z", "2026-12-19T17:00:00.000Z"],
    ["2026-12-31T23:30:00.000Z", "2026-12-31T17:00:00.000Z"],
    ["1969-12-31T18:00:00.000Z", "1969-12-31T17:00:00.000Z"],
  ])("%s belongs to the day that began at %s", (now, start) => {
    expect(startOfDayVN(new Date(now)).toISOString()).toBe(start);
  });
});

describe("points history", () => {
  it("names every reason and shows the sign", () => {
    for (const reason of POINT_REASONS) {
      expect(POINT_REASON_LABELS[reason]).toBeTruthy();
    }
    expect(formatPointsDelta(1200)).toBe("+1.200");
    expect(formatPointsDelta(-50)).toBe("-50");
    expect(formatPointsDelta(0)).toBe("0");
  });
});

const errorsOf = (
  schema: {
    safeParse: (
      input: unknown,
    ) =>
      | ReturnType<typeof reviewSchema.safeParse>
      | ReturnType<typeof questionSchema.safeParse>
      | ReturnType<typeof returnRequestSchema.safeParse>;
  },
  input: unknown,
) => {
  const result = schema.safeParse(input);
  return result.success ? {} : fieldErrorsOf(result.error);
};

describe("reviewSchema", () => {
  const form = { productId: "7", rating: "4", title: "Gõ êm", body: "Êm." };

  it("tidies the text and keeps line breaks in the body", () => {
    expect(
      reviewSchema.parse({
        ...form,
        title: "  Gõ \n êm ",
        body: " Dòng 1\r\nDòng 2 \n",
      }),
    ).toEqual({
      productId: 7,
      rating: 4,
      title: "Gõ êm",
      body: "Dòng 1\nDòng 2",
    });
  });

  it("wants 1 to 5 whole stars", () => {
    for (const rating of ["0", "6", "4.5", "", "abc", undefined, "-1"]) {
      expect(errorsOf(reviewSchema, { ...form, rating })).toEqual({
        rating: ["Chọn số sao từ 1 đến 5"],
      });
    }
  });

  it("needs a title and a text that fit", () => {
    expect(errorsOf(reviewSchema, { ...form, title: " ", body: "\n" })).toEqual(
      { title: ["Nhập tiêu đề"], body: ["Viết vài câu về sản phẩm"] },
    );
    const longest = {
      ...form,
      title: "ạ".repeat(REVIEW_TITLE_MAX),
      body: "ạ".repeat(REVIEW_BODY_MAX),
    };
    expect(errorsOf(reviewSchema, longest)).toEqual({});
    expect(
      Object.keys(
        errorsOf(reviewSchema, {
          ...form,
          title: `${longest.title}x`,
          body: `${longest.body}x`,
        }),
      ),
    ).toEqual(["title", "body"]);
  });
});

describe("questionSchema", () => {
  it("is one line of up to 500 characters", () => {
    expect(
      questionSchema.parse({ productId: "3", question: " Có\n bản  bạc? " }),
    ).toEqual({ productId: 3, question: "Có bản bạc?" });
    expect(
      errorsOf(questionSchema, { productId: "3", question: "  " }),
    ).toEqual({ question: ["Nhập câu hỏi"] });
    const longest = "ạ".repeat(QUESTION_MAX);
    expect(
      errorsOf(questionSchema, { productId: "3", question: longest }),
    ).toEqual({});
    expect(
      errorsOf(questionSchema, { productId: "3", question: `${longest}x` }),
    ).toEqual({ question: ["Câu hỏi tối đa 500 ký tự"] });
  });

  it.each(["0", "-1", "1.5", "abc", "", undefined])(
    "refuses %s as a product",
    (productId) => {
      expect(
        errorsOf(questionSchema, { productId, question: "a" }),
      ).toHaveProperty("productId");
    },
  );
});

describe("returnRequestSchema", () => {
  const form = {
    code: " kh261219-7xq4m ",
    items: [
      { orderItemId: "12", quantity: "2" },
      { orderItemId: "13", quantity: "0" },
    ],
    reason: "defective",
    note: " Kẹt phím\r\nEsc ",
  };

  it("reads what the form sends", () => {
    expect(returnRequestSchema.parse(form)).toEqual({
      code: "KH261219-7XQ4M",
      items: [
        { orderItemId: 12, quantity: 2 },
        { orderItemId: 13, quantity: 0 },
      ],
      reason: "defective",
      note: "Kẹt phím\nEsc",
    });
    expect(returnRequestSchema.parse({ ...form, note: undefined }).note).toBe(
      null,
    );
  });

  it("names what is missing", () => {
    expect(errorsOf(returnRequestSchema, { ...form, reason: "" })).toEqual({
      reason: ["Chọn lý do đổi trả"],
    });
    expect(
      errorsOf(returnRequestSchema, { ...form, note: "x".repeat(1001) }),
    ).toEqual({ note: ["Ghi chú tối đa 1000 ký tự"] });
  });

  it("refuses quantities and codes that make no sense", () => {
    for (const quantity of ["-1", "1.5", "1e3", "abc"]) {
      expect(
        errorsOf(returnRequestSchema, {
          ...form,
          items: [{ orderItemId: "12", quantity }],
        }),
      ).not.toEqual({});
    }
    expect(
      errorsOf(returnRequestSchema, { ...form, code: "RT1" }),
    ).toHaveProperty("code");
  });
});
