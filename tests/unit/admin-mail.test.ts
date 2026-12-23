import { describe, expect, it } from "vitest";

import { extractLinks } from "@/lib/mail/links";
import {
  moneyReturnedEmail,
  orderConfirmedEmail,
  orderDeliveredEmail,
  orderShippedEmail,
  type OrderMailData,
} from "@/lib/mail/order-templates";
import {
  returnApprovedEmail,
  returnClosedEmail,
  returnReceivedEmail,
  returnRefundedEmail,
  returnRejectedEmail,
  type ReturnMailData,
} from "@/lib/mail/return-templates";
import { questionAnsweredEmail } from "@/lib/mail/question-templates";
import { backInStockEmail } from "@/lib/mail/stock-templates";
import { returnedValue } from "@/lib/domain/returns";

const order: OrderMailData = {
  code: "KH261219-7XQ4M",
  customerName: "Trần <b>Khách</b>",
  orderUrl: "http://localhost:3000/account/orders/KH261219-7XQ4M",
  paymentMethod: "cod",
  items: [],
  subtotal: 1_000_000,
  discountTotal: 0,
  couponCode: null,
  pointsUsed: 0,
  pointsDiscount: 0,
  shippingFee: 0,
  total: 1_000_000,
  ship: {
    name: "Nguyễn Văn Nhận",
    phone: "0912345678",
    street: "12 Phố Nối",
    ward: "Phường Mỹ Hào",
    provinceName: "Hưng Yên",
  },
};

const request: ReturnMailData = {
  code: "RT261219-7XQ4M",
  orderCode: order.code,
  customerName: "Trần <b>Khách</b>",
  returnsUrl: "http://localhost:3000/account/returns",
  reason: "Hàng lỗi hoặc hỏng",
  note: null,
  items: [{ productName: "Kira 75", variantName: "Đen", quantity: 2 }],
};

describe("mails about the steps of an order", () => {
  it("carry the tracking code, and the amount to pay only for COD", () => {
    const parcel = { trackingCode: "GHN-1", carrier: "Giao Nhanh" };
    const cod = orderShippedEmail(order, parcel);
    expect(cod.text).toContain("Mã vận đơn: GHN-1.");
    expect(cod.text).toContain("Giao Nhanh");
    expect(cod.text).toContain("Bạn trả 1.000.000₫ khi nhận hàng.");
    const paid = orderShippedEmail(
      { ...order, paymentMethod: "vnpay" },
      { ...parcel, carrier: null },
    );
    expect(paid.text).not.toContain("khi nhận hàng");
    expect(paid.text).not.toContain("Đơn vị vận chuyển");
  });

  it("mention points only when there are any", () => {
    const some = orderDeliveredEmail(order, {
      pointsEarned: 100,
      returnDays: 7,
    });
    const none = orderDeliveredEmail(order, { pointsEarned: 0, returnDays: 7 });
    expect(some.text).toContain("100 điểm");
    expect(some.text).toContain("7 ngày");
    expect(none.text).not.toContain("điểm");
  });
});

describe("mails about the steps of a return", () => {
  it("say what the customer has to know", () => {
    expect(returnApprovedEmail(request, "Gửi về 12 Phố Nối").text).toContain(
      "Gửi về 12 Phố Nối",
    );
    expect(returnRejectedEmail(request, "Hàng đã cắt dây").text).toContain(
      "Lý do: Hàng đã cắt dây",
    );
    const refunded = returnRefundedEmail(request, {
      amount: 300_000,
      pointsTaken: 30,
    });
    expect(refunded.subject).toContain("300.000₫");
    expect(refunded.text).toContain("30 điểm");
    expect(
      returnRefundedEmail(request, { amount: 300_000, pointsTaken: 0 }).text,
    ).not.toContain("điểm");
  });
});

it("every new mail escapes names and links to one page", () => {
  const mails = [
    orderConfirmedEmail(order),
    orderShippedEmail(order, { trackingCode: "X", carrier: null }),
    orderDeliveredEmail(order, { pointsEarned: 1, returnDays: 7 }),
    moneyReturnedEmail(order, 1000),
    returnApprovedEmail(request, null),
    returnReceivedEmail(request),
    returnRefundedEmail(request, { amount: 1000, pointsTaken: 0 }),
    returnClosedEmail(request, { refunded: null }),
    returnRejectedEmail(request, "Lý do <i>"),
    backInStockEmail({
      productName: "Kira <b>75</b>",
      variantName: "Đen",
      productUrl: "http://localhost:3000/p/kira-75?v=K75",
    }),
  ];
  for (const { html, subject } of mails) {
    expect(html).not.toMatch(/<b>|<i>/);
    expect(new Set(extractLinks(html)).size, subject).toBe(1);
  }
});

describe("returnedValue", () => {
  it("is the share of the goods in what was paid after discounts", () => {
    const lines = [{ unitPrice: 300_000, quantity: 1 }];
    expect(
      returnedValue({ subtotal: 900_000, paidForGoods: 900_000 }, lines),
    ).toBe(300_000);
    expect(
      returnedValue({ subtotal: 900_000, paidForGoods: 800_000 }, lines),
    ).toBe(266_666);
    expect(returnedValue({ subtotal: 0, paidForGoods: 0 }, lines)).toBe(0);
  });
});

describe("answered question mail", () => {
  const data = {
    customerName: "Trần Khách",
    productName: "Nordkey N75",
    question: "Có <i>ồn</i> không?",
    answer: "Êm.\n\nThêm foam thì êm hơn.",
    productUrl: "http://localhost:3000/p/nordkey-n75#hoi-dap",
  };

  it("repeats the question, escaped, and gives the whole answer", () => {
    const mail = questionAnsweredEmail(data);
    expect(mail.subject).toContain("Nordkey N75");
    expect(mail.html).not.toContain("<i>ồn</i>");
    expect(mail.text).toContain("Thêm foam thì êm hơn.");
    expect(extractLinks(mail.html)).toContain(data.productUrl);
  });

  it("has no link when the product has no page any more", () => {
    const mail = questionAnsweredEmail({ ...data, productUrl: null });
    expect(mail.text).not.toContain("/p/");
  });
});
