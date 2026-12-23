import { describe, expect, it } from "vitest";

import {
  AUDIT_ACTION_LABELS,
  diffFields,
  prefixChanges,
} from "@/lib/domain/audit";
import { csvCell, csvLine } from "@/lib/domain/csv";
import {
  fromVnInput,
  toVnInput,
  vnDayKey,
  vnDayStart,
} from "@/lib/domain/datetime";
import {
  ORDER_STATUSES,
  RETURN_STATUSES,
  type OrderStatus,
} from "@/lib/domain/enums";
import { flashItemProblems, windowsOverlap } from "@/lib/domain/flash-sale";
import { nextStatuses, ORDER_STEP_LABELS } from "@/lib/domain/order-status";
import { refundsDue } from "@/lib/domain/payments";
import { staffChangeProblem } from "@/lib/domain/people-admin";
import { priceRange } from "@/lib/domain/product-rules";
import { canMoveReturn, refundLimit } from "@/lib/domain/returns";
import {
  countsAsRevenue,
  fillRevenueDays,
  revenueStart,
  sumLastDays,
} from "@/lib/domain/revenue";
import { phaseOf } from "@/lib/domain/schedule";
import { slugify } from "@/lib/domain/text";
import {
  missingCombinations,
  optionsKey,
  suggestSku,
  variantMatrix,
} from "@/lib/domain/variant-matrix";

describe("audit diff", () => {
  it("keeps only the fields that changed, named like the columns", () => {
    expect(
      diffFields(
        { price: 100, compareAtPrice: null, name: "A" },
        { price: 120, compareAtPrice: 150, name: "A" },
      ),
    ).toEqual({ price: [100, 120], compare_at_price: [null, 150] });
  });

  it("ignores the key order of objects and compares dates by value", () => {
    const at = new Date("2026-12-23T01:00:00Z");
    expect(
      diffFields(
        { options: { Switch: "A", Màu: "B" }, startsAt: at },
        { options: { Màu: "B", Switch: "A" }, startsAt: new Date(at) },
      ),
    ).toEqual({});
    expect(diffFields({ at }, { at: new Date(at.getTime() + 1) })).toEqual({
      at: ["2026-12-23T01:00:00.000Z", "2026-12-23T01:00:00.001Z"],
    });
  });

  it("lists what a new or a deleted record had, without empty fields", () => {
    expect(diffFields(null, { name: "A", note: null })).toEqual({
      name: [null, "A"],
    });
    expect(diffFields({ name: "A", note: null }, null)).toEqual({
      name: ["A", null],
    });
  });

  it("never stores a password, hash or token", () => {
    expect(
      diffFields(
        { passwordHash: "a", resetToken: "b", role: "staff" },
        { passwordHash: "c", resetToken: "d", role: "admin" },
      ),
    ).toEqual({ role: ["staff", "admin"] });
  });

  it("prefixes the changes of a part", () => {
    expect(prefixChanges("NK-1", { price: [1, 2] })).toEqual({
      "NK-1.price": [1, 2],
    });
  });

  it("has action names that fit the column", () => {
    for (const action of Object.keys(AUDIT_ACTION_LABELS)) {
      expect(action.length).toBeLessThanOrEqual(60);
    }
  });
});

describe("csv output", () => {
  it("quotes separators, quotes and line breaks", () => {
    expect(csvLine(["a,b", 'say "hi"', "x\ny", 12, null])).toBe(
      '"a,b","say ""hi""","x\ny",12,\r\n',
    );
  });

  it.each(["=1+1", "+84912", "-2+3", "@SUM(A1)", "\tcmd", "  =1+1", "＝1"])(
    "defuses %j, which a spreadsheet would run",
    (text) => {
      expect(csvCell(text).replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("leaves numbers and ordinary text alone", () => {
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell("Nguyễn Văn A")).toBe("Nguyễn Văn A");
    expect(csvCell("Bàn phím 75% - trắng")).toBe("Bàn phím 75% - trắng");
  });
});

describe("Vietnam calendar", () => {
  it("names the day in Vietnam, not in UTC", () => {
    expect(vnDayKey(new Date("2026-12-22T16:59:59.999Z"))).toBe("2026-12-22");
    expect(vnDayKey(new Date("2026-12-22T17:00:00Z"))).toBe("2026-12-23");
  });

  it("round-trips the value of a datetime-local input", () => {
    const date = new Date("2026-12-31T17:30:00Z");
    expect(toVnInput(date)).toBe("2027-01-01T00:30");
    expect(fromVnInput("2027-01-01T00:30")).toEqual(date);
    expect(fromVnInput("2027-01-01T00:30:15")).toEqual(date);
  });

  it.each(["", "2026-02-31T10:00", "2026-13-01T00:00", "hôm nay", "2026-1-1"])(
    "refuses %j",
    (value) => {
      expect(fromVnInput(value)).toBeNull();
    },
  );

  it("finds the midnight that begins a day", () => {
    expect(vnDayStart("2026-12-23")).toEqual(new Date("2026-12-22T17:00:00Z"));
    expect(vnDayStart("2026-02-30")).toBeNull();
    expect(vnDayStart("23/12/2026")).toBeNull();
  });
});

describe("revenue", () => {
  it.each<[OrderStatus, "cod" | "vnpay", "unpaid" | "paid", boolean]>([
    ["delivered", "cod", "paid", true],
    ["completed", "cod", "paid", true],
    ["completed", "vnpay", "paid", true],
    ["pending", "vnpay", "paid", true],
    ["shipping", "vnpay", "paid", true],
    ["shipping", "cod", "unpaid", false],
    ["pending", "cod", "unpaid", false],
    ["pending_payment", "vnpay", "unpaid", false],
    ["cancelled", "vnpay", "paid", false],
    ["cancelled", "cod", "unpaid", false],
  ])("%s, %s, %s -> %s", (status, paymentMethod, paymentStatus, counts) => {
    expect(countsAsRevenue({ status, paymentMethod, paymentStatus })).toBe(
      counts,
    );
  });

  // 00:30 on 23 December in Vietnam, still 22 December in UTC.
  const now = new Date("2026-12-22T17:30:00Z");

  it("covers 30 Vietnamese days that end today", () => {
    expect(revenueStart(now)).toEqual(new Date("2026-11-23T17:00:00Z"));
    const days = fillRevenueDays([], now);
    expect(days).toHaveLength(30);
    expect(days[0]?.day).toBe("2026-11-24");
    expect(days.at(-1)?.day).toBe("2026-12-23");
  });

  it("fills days without orders and adds up the last ones", () => {
    const days = fillRevenueDays(
      [
        { day: "2026-12-23", revenue: 100, orders: 1 },
        { day: "2026-12-17", revenue: 30, orders: 2 },
        { day: "2026-12-16", revenue: 7, orders: 1 },
      ],
      now,
    );
    expect(sumLastDays(days, 1)).toEqual({ revenue: 100, orders: 1 });
    expect(sumLastDays(days, 7)).toEqual({ revenue: 130, orders: 3 });
    expect(sumLastDays(days, 30)).toEqual({ revenue: 137, orders: 4 });
  });
});

describe("orders and returns in the admin", () => {
  it("offers exactly the steps the shop may take", () => {
    expect(nextStatuses("pending", "staff")).toEqual([
      "confirmed",
      "cancelled",
    ]);
    expect(nextStatuses("confirmed", "staff")).toEqual([
      "shipping",
      "cancelled",
    ]);
    expect(nextStatuses("shipping", "admin")).toEqual([
      "delivered",
      "cancelled",
    ]);
    expect(nextStatuses("delivered", "admin")).toEqual(["completed"]);
    expect(nextStatuses("pending_payment", "admin")).toEqual([]);
    expect(nextStatuses("completed", "admin")).toEqual([]);
    expect(nextStatuses("cancelled", "admin")).toEqual([]);
  });

  it("has a button text for every step", () => {
    for (const from of ORDER_STATUSES) {
      for (const to of nextStatuses(from, "admin")) {
        expect(ORDER_STEP_LABELS[to]).toBeTruthy();
      }
    }
  });

  it("moves a return forward one step at a time", () => {
    const moves = RETURN_STATUSES.flatMap((from) =>
      RETURN_STATUSES.filter((to) => canMoveReturn(from, to)).map(
        (to) => `${from}>${to}`,
      ),
    );
    expect(moves).toEqual([
      "requested>approved",
      "requested>rejected",
      "approved>rejected",
      "approved>received",
      "received>refunded",
    ]);
  });

  it("never refunds more than the order cost", () => {
    expect(refundLimit({ total: 500 }, 0)).toBe(500);
    expect(refundLimit({ total: 500 }, 200)).toBe(300);
    expect(refundLimit({ total: 500 }, 500)).toBe(0);
  });

  describe("payments to send back", () => {
    const paid = (
      id: number,
      settledAt: number,
      refundedAt: number | null,
    ) => ({
      id,
      status: "success" as const,
      settledAt,
      refundedAt,
    });

    it("is every payment of a cancelled order until it is marked", () => {
      expect(
        refundsDue({ status: "cancelled" }, [
          paid(1, 10, null),
          paid(2, 20, 30),
          { id: 3, status: "failed", settledAt: 5, refundedAt: null },
        ]).map(({ id }) => id),
      ).toEqual([1]);
    });

    it("is everything but the first payment of a live order", () => {
      const first = paid(2, 10, null);
      const second = paid(1, 20, null);
      expect(refundsDue({ status: "confirmed" }, [first])).toEqual([]);
      expect(refundsDue({ status: "confirmed" }, [second, first])).toEqual([
        second,
      ]);
      expect(
        refundsDue({ status: "confirmed" }, [first, paid(1, 20, 25)]),
      ).toEqual([]);
    });
  });
});

describe("staff accounts", () => {
  const base = { actorId: 1, activeAdminIds: [1, 2] };

  it("lets an admin change somebody else", () => {
    for (const change of [
      { kind: "role", role: "staff" },
      { kind: "lock" },
    ] as const) {
      expect(
        staffChangeProblem({
          ...base,
          target: { id: 2, role: "admin" },
          change,
        }),
      ).toBeNull();
    }
  });

  it("never lets an admin demote or lock themselves", () => {
    for (const change of [
      { kind: "role", role: "customer" },
      { kind: "lock" },
    ] as const) {
      expect(
        staffChangeProblem({
          ...base,
          target: { id: 1, role: "admin" },
          change,
        }),
      ).toContain("Bạn không tự");
    }
  });

  it("refuses an actor who lost the role in the meantime", () => {
    expect(
      staffChangeProblem({
        actorId: 1,
        activeAdminIds: [2],
        target: { id: 2, role: "admin" },
        change: { kind: "lock" },
      }),
    ).toBe("Bạn không còn quyền quản trị.");
  });
});

describe("flash sales", () => {
  it("overlap when they share any moment, not when one follows the other", () => {
    const sale = { startsAt: 10, endsAt: 20 };
    expect(windowsOverlap(sale, { startsAt: 19, endsAt: 30 })).toBe(true);
    expect(windowsOverlap(sale, { startsAt: 12, endsAt: 13 })).toBe(true);
    expect(windowsOverlap(sale, { startsAt: 20, endsAt: 30 })).toBe(false);
    expect(windowsOverlap(sale, { startsAt: 0, endsAt: 10 })).toBe(false);
  });

  it("knows its phase", () => {
    const sale = { startsAt: 10, endsAt: 20, isActive: true };
    expect(phaseOf(sale, 9)).toBe("upcoming");
    expect(phaseOf(sale, 10)).toBe("running");
    expect(phaseOf(sale, 20)).toBe("ended");
    expect(phaseOf({ ...sale, isActive: false }, 15)).toBe("off");
    // A banner may have no window at all.
    const open = { startsAt: null, endsAt: null, isActive: true };
    expect(phaseOf(open, 15)).toBe("running");
    expect(phaseOf({ ...open, isActive: false }, 15)).toBe("off");
  });

  it("sells below the normal price, and never fewer units than sold", () => {
    const item = { price: 100, salePrice: 90, quota: 5, sold: 5 };
    expect(flashItemProblems(item)).toEqual({});
    expect(
      Object.keys(flashItemProblems({ ...item, salePrice: 100, quota: 4 })),
    ).toEqual(["salePrice", "quota"]);
  });
});

describe("variant matrix", () => {
  const groups = [
    { name: "Switch", values: ["Yellow", "Brown", "Red"] },
    { name: "Màu", values: ["Trắng", "Đen"] },
  ];

  it("makes 6 variants out of 3 switches and 2 colours", () => {
    const rows = variantMatrix(groups);
    expect(rows.map((row) => row.name)).toEqual([
      "Yellow / Trắng",
      "Yellow / Đen",
      "Brown / Trắng",
      "Brown / Đen",
      "Red / Trắng",
      "Red / Đen",
    ]);
    expect(rows[0]?.options).toEqual({ Switch: "Yellow", Màu: "Trắng" });
  });

  it("skips empty groups and repeated values", () => {
    expect(
      variantMatrix([
        { name: "Switch", values: [" Yellow ", "yellow", ""] },
        { name: "", values: ["x"] },
        { name: "Màu", values: [] },
      ]).map((row) => row.name),
    ).toEqual(["Yellow"]);
    expect(variantMatrix([])).toEqual([]);
  });

  it("only adds what is missing, whatever the key order", () => {
    const missing = missingCombinations(groups, [
      { options: { Màu: "Trắng", Switch: "Yellow" } },
      { options: { Switch: "brown", Màu: "đen" } },
    ]);
    expect(missing.map((row) => row.name)).toEqual([
      "Yellow / Đen",
      "Brown / Trắng",
      "Red / Trắng",
      "Red / Đen",
    ]);
    expect(optionsKey({ a: "1", b: "2" })).toBe(optionsKey({ b: "2", a: "1" }));
  });

  it("suggests a SKU that fits the pattern", () => {
    expect(suggestSku("NK75", ["Gateron Yellow", "Trắng"], slugify)).toBe(
      "NK75-GY-TRANG",
    );
  });
});

describe("price range", () => {
  it("looks at variants on sale only", () => {
    expect(
      priceRange([
        { price: 300, isActive: true },
        { price: 100, isActive: false },
        { price: 200, isActive: true },
      ]),
    ).toEqual({ minPrice: 200, maxPrice: 300 });
    expect(priceRange([{ price: 5, isActive: false }])).toEqual({
      minPrice: 0,
      maxPrice: 0,
    });
  });
});
