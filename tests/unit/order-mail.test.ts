import { describe, expect, it } from "vitest";

import { extractLinks } from "@/lib/mail/links";
import {
  orderCancelledEmail,
  orderConfirmationEmail,
  refundDueEmail,
  type OrderMailData,
} from "@/lib/mail/order-templates";

const URL = "http://localhost:3000/account/orders/KH261219-7XQ4M";

const order: OrderMailData = {
  code: "KH261219-7XQ4M",
  customerName: "Trần <b>Khách</b>",
  orderUrl: URL,
  paymentMethod: "cod",
  items: [
    {
      productName: "Kira 75",
      variantName: "Đen / Linear",
      unitPrice: 1_200_000,
      quantity: 2,
      lineTotal: 2_400_000,
    },
  ],
  subtotal: 2_400_000,
  discountTotal: 100_000,
  couponCode: "CHAOBAN",
  pointsUsed: 200,
  pointsDiscount: 20_000,
  shippingFee: 0,
  total: 2_280_000,
  ship: {
    name: "Nguyễn Văn Nhận",
    phone: "0912345678",
    street: "12 Phố Nối",
    ward: "Phường Mỹ Hào",
    provinceName: "Hưng Yên",
  },
};

describe("orderConfirmationEmail", () => {
  it("lists goods, every deduction, the total and the address", () => {
    const mail = orderConfirmationEmail(order);
    expect(mail.subject).toBe("Đã nhận đơn KH261219-7XQ4M, tổng 2.280.000₫");
    for (const part of [
      "Kira 75",
      "Đen / Linear, 2 × 1.200.000₫",
      "2.400.000₫",
      "Mã CHAOBAN",
      "-100.000₫",
      "Dùng 200 điểm",
      "-20.000₫",
      "Miễn phí",
      "2.280.000₫",
      "12 Phố Nối, Phường Mỹ Hào, Hưng Yên",
      "bạn trả 2.280.000₫ khi nhận hàng",
    ]) {
      expect(mail.text).toContain(part);
      expect(mail.html).toContain(part);
    }
    expect(extractLinks(mail.html)).toEqual([URL]);
  });

  it("escapes what customers typed", () => {
    const { html } = orderConfirmationEmail(order);
    expect(html).not.toContain("<b>Khách</b>");
    expect(html).toContain("&lt;b&gt;Khách&lt;/b&gt;");
  });

  it("says the money has arrived for VNPay, and leaves out unused discounts", () => {
    const { text } = orderConfirmationEmail({
      ...order,
      paymentMethod: "vnpay",
      discountTotal: 0,
      couponCode: null,
      pointsUsed: 0,
      pointsDiscount: 0,
      shippingFee: 30_000,
      total: 2_430_000,
    });
    expect(text).toContain("khoản thanh toán 2.430.000₫ qua VNPay");
    expect(text).toContain("30.000₫");
    expect(text).not.toContain("khi nhận hàng");
    expect(text).not.toContain("điểm");
    expect(text).not.toContain("Mã ");
  });
});

describe("orderCancelledEmail", () => {
  it("gives the reason and what comes back", () => {
    const { subject, text } = orderCancelledEmail(order, {
      reason: "Khách hủy: Đổi ý, không mua nữa",
      refundDue: 0,
    });
    expect(subject).toBe("Đơn KH261219-7XQ4M đã hủy");
    expect(text).toContain("Khách hủy: Đổi ý, không mua nữa");
    expect(text).toContain("Đã trả lại mã CHAOBAN và 200 điểm");
    expect(text).not.toContain("hoàn lại khoản đó");
  });

  it("promises the refund of money already paid", () => {
    const { text } = orderCancelledEmail(
      { ...order, couponCode: null, pointsUsed: 0 },
      { reason: "Khách hủy", refundDue: 2_280_000 },
    );
    expect(text).toContain("Bạn đã thanh toán 2.280.000₫ cho đơn này");
    expect(text).not.toContain("Đã trả lại");
  });
});

describe("refundDueEmail", () => {
  it("names the amount and the order", () => {
    const mail = refundDueEmail(order, 2_280_000);
    expect(mail.subject).toBe("Đơn KH261219-7XQ4M: shop sẽ hoàn 2.280.000₫");
    expect(extractLinks(mail.html)).toEqual([URL]);
  });
});
