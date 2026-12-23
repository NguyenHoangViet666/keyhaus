import { describe, expect, it } from "vitest";

import { describeChanges } from "@/lib/domain/audit-view";

// The audit page (PLAN Phase 8): changes in words people read.

describe("describeChanges", () => {
  it("names the field, and the variant it belongs to", () => {
    expect(
      describeChanges("product", {
        "NK-N75.GYP-WH.price": [1_290_000, 990_000],
        "NK-N75.GYP-WH.compare_at_price": [1_490_000, null],
      }),
    ).toEqual([
      {
        field: "NK-N75.GYP-WH.price",
        part: "NK-N75.GYP-WH",
        label: "Giá",
        before: "1.290.000",
        after: "990.000",
      },
      {
        field: "NK-N75.GYP-WH.compare_at_price",
        part: "NK-N75.GYP-WH",
        label: "Giá gạch",
        before: "1.490.000",
        after: null,
      },
    ]);
  });

  const sides = (
    entity: string,
    field: string,
    before: unknown,
    after: unknown,
  ) => {
    const [view] = describeChanges(entity, { [field]: [before, after] });
    return [view?.before, view?.after];
  };

  it("uses the words of the shop for a status, by kind of record", () => {
    expect(sides("order", "status", "pending", "confirmed")).toEqual([
      "Chờ xác nhận",
      "Đã xác nhận",
    ]);
    expect(sides("review", "status", "published", "hidden")).toEqual([
      "Đang hiện",
      "Đã ẩn",
    ]);
    expect(sides("user", "role", "customer", "staff")[1]).toBe("Nhân viên");
    expect(sides("variant", "reason", null, "restock")[1]).toBe("Nhập hàng");
    // Typed by a person everywhere else.
    expect(sides("user", "reason", null, "restock")[1]).toBe("restock");
  });

  it("writes times in Vietnam time, yes and no, and ids without dots", () => {
    expect(
      sides("user", "locked_at", null, "2026-12-23T18:05:00.000Z"),
    ).toEqual([null, "01:05 24/12/2026"]);
    expect(sides("banner", "is_active", true, false)).toEqual(["Có", "Không"]);
    expect(sides("product", "brand_id", 1, 1234)).toEqual(["#1", "#1234"]);
  });

  it("calls an empty text and an empty list nothing", () => {
    expect(sides("product", "description", "", "Mới")).toEqual([null, "Mới"]);
    expect(sides("product", "specs", [], [{ label: "Pin" }])).toEqual([
      null,
      '[\n  {\n    "label": "Pin"\n  }\n]',
    ]);
  });

  it("falls back to the raw name and value", () => {
    expect(
      describeChanges("spaceship", { status: ["a", "b"], warp_core: [1, 2] }),
    ).toEqual([
      {
        field: "status",
        part: null,
        label: "Trạng thái",
        before: "a",
        after: "b",
      },
      {
        field: "warp_core",
        part: null,
        label: "warp_core",
        before: "1",
        after: "2",
      },
    ]);
  });
});
