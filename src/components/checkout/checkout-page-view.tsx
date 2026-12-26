"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useActionState,
  useId,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

import { AddressDialog } from "@/components/addresses/address-dialog";
import {
  AddressForm,
  type AddressFormContext,
} from "@/components/addresses/address-form";
import { useCart } from "@/components/cart/cart-provider";
import { CouponForm } from "@/components/cart/coupon-form";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { RollingText } from "@/components/motion/rolling-text";
import { Alert } from "@/components/ui/alert";
import { AmountRow, TotalRow } from "@/components/ui/amount-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Fieldset } from "@/components/ui/field";
import { Radio } from "@/components/ui/radio";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useEarlyChoices } from "@/components/ui/use-early-choices";
import { chooseCheckoutAction, placeOrderAction } from "@/lib/actions/checkout";
import type { FormState } from "@/lib/actions/types";
import { cn } from "@/lib/cn";
import type { AddressDTO } from "@/lib/data/address-types";
import type { CartLineDTO } from "@/lib/data/cart-types";
import type { CheckoutView } from "@/lib/data/checkout-types";
import { addressLine, MAX_ADDRESSES } from "@/lib/domain/addresses";
import { formatVnd } from "@/lib/domain/money";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_WINDOW_MINUTES,
} from "@/lib/domain/order-status";
import { formatPoints } from "@/lib/domain/points";

import { PointsForm } from "./points-form";

/**
 * `/checkout` below its heading (PLAN 8.1). Address, coupon and points are
 * choices the server remembers: each one brings a freshly computed page
 * back, so the totals here are never the browser's own arithmetic. The order
 * form only sends which page it belongs to, not what it says.
 */
export function CheckoutPageView({
  view,
  addressContext,
  mockPayments,
}: {
  view: CheckoutView;
  addressContext: AddressFormContext;
  /** VNPay is not configured: paying is simulated. */
  mockPayments: boolean;
}) {
  const { cart, addresses, points } = view;
  const { toast } = useToast();
  const { pending: cartPending } = useCart();
  const formId = useId();
  const pageRef = useRef<HTMLDivElement>(null);
  useEarlyChoices(pageRef);

  const [state, placeOrder, placing] = useActionState(placeOrderAction, null);
  // A refusal is about the page as it was; any new choice makes it outdated.
  const [seen, setSeen] = useState<FormState>(null);
  const failure = state?.ok === false && state !== seen ? state : null;
  useFocusFirstError(pageRef, state);

  const [choosing, startChoosing] = useTransition();
  const [addressId, setAddressId] = useOptimistic(view.addressId);
  const choose = (choice: { addressId?: number; points?: number }) =>
    startChoosing(async () => {
      setSeen(state);
      if (choice.addressId !== undefined) setAddressId(choice.addressId);
      try {
        const result = await chooseCheckoutAction(choice);
        if (!result.ok) toast({ tone: "error", title: result.error });
      } catch {
        toast({
          tone: "error",
          title: "Chưa tính lại được đơn. Kiểm tra mạng rồi thử lại.",
        });
      }
    });

  const updating = choosing || cartPending !== null;
  const blocked = view.quote === null;

  return (
    <div
      ref={pageRef}
      className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12"
    >
      <div className="flex min-w-0 flex-col gap-10">
        <Section title="Địa chỉ nhận hàng">
          <AddressChoice
            addresses={addresses}
            selected={addressId}
            context={addressContext}
            onSelect={(id) => choose({ addressId: id })}
          />
        </Section>

        <form
          id={formId}
          action={placeOrder}
          noValidate
          className="flex flex-col gap-10"
        >
          <input
            type="hidden"
            name="idempotencyKey"
            value={view.idempotencyKey}
          />
          <input type="hidden" name="quote" value={view.quote ?? ""} />
          <input type="hidden" name="addressId" value={view.addressId ?? ""} />
          <input type="hidden" name="points" value={points.used} />
          <Section title="Cách thanh toán">
            <Fieldset
              legend={<span className="sr-only">Cách thanh toán</span>}
              error={failure?.fieldErrors?.paymentMethod}
              className="gap-0"
            >
              <PaymentChoice
                method="cod"
                state={state}
                description="Trả tiền mặt cho người giao hàng."
              />
              <PaymentChoice
                method="vnpay"
                state={state}
                description={
                  mockPayments
                    ? "Chế độ thử: trang thanh toán giả lập, không trừ tiền thật."
                    : `Thẻ ATM, thẻ quốc tế hoặc ứng dụng ngân hàng. Thanh toán trong ${PAYMENT_WINDOW_MINUTES} phút.`
                }
              />
            </Fieldset>
          </Section>
          <Section title="Ghi chú">
            <Field
              label="Lời nhắn cho shop"
              hint="Không bắt buộc, tối đa 500 ký tự."
              error={failure?.fieldErrors?.note}
            >
              <Textarea
                name="note"
                rows={3}
                maxLength={500}
                defaultValue={state?.ok === false ? state.values?.note : ""}
              />
            </Field>
          </Section>
        </form>
      </div>

      <section
        aria-labelledby={`${formId}-summary`}
        className="flex flex-col gap-5 border border-ink p-5 lg:sticky lg:top-36"
      >
        <div className="flex items-baseline justify-between gap-4">
          <h2 id={`${formId}-summary`} className="text-lg leading-6">
            Đơn hàng
          </h2>
          <Link
            href="/cart"
            className="inline-flex min-h-6 items-center text-sm underline underline-offset-4 hover:text-signal-text pointer-coarse:min-h-10"
          >
            Sửa giỏ hàng
          </Link>
        </div>
        <ul className="relative flex flex-col border-t border-rule lg:max-h-72 lg:overflow-y-auto">
          {cart.lines.map((line) => (
            <SummaryLine key={line.variantId} line={line} />
          ))}
        </ul>
        <CouponForm coupon={cart.coupon} />
        <PointsForm
          // Start with an empty field after points were used or dropped.
          key={points.used}
          points={points}
          pending={updating}
          onUse={(wanted) => choose({ points: wanted })}
        />

        <div
          aria-live="polite"
          aria-busy={updating}
          className={cn("flex flex-col gap-3", updating && "opacity-50")}
        >
          <dl className="flex flex-col gap-2 border-t border-rule pt-4 text-sm">
            <AmountRow label="Tạm tính">{formatVnd(cart.subtotal)}</AmountRow>
            {cart.couponDiscount > 0 ? (
              <AmountRow label="Giảm giá">
                -{formatVnd(cart.couponDiscount)}
              </AmountRow>
            ) : null}
            {view.pointsDiscount > 0 ? (
              <AmountRow label={formatPoints(points.used)}>
                -{formatVnd(view.pointsDiscount)}
              </AmountRow>
            ) : null}
            <AmountRow label="Phí giao hàng" plain={!cart.shippingFee}>
              {cart.shippingFee === null
                ? "Chọn địa chỉ để tính"
                : cart.shippingFee === 0
                  ? "Miễn phí"
                  : formatVnd(cart.shippingFee)}
            </AmountRow>
            <TotalRow label="Tổng cộng">
              <RollingText>{formatVnd(cart.total)}</RollingText>
            </TotalRow>
          </dl>
          {cart.pointsEarned > 0 ? (
            <p className="text-sm leading-5 text-ink-2">
              Tích {formatPoints(cart.pointsEarned)} khi đơn giao thành công.
            </p>
          ) : null}
        </div>

        {cart.blockedLines > 0 ? (
          <Alert tone="danger">
            {cart.blockedLines} sản phẩm không đặt được lúc này.{" "}
            <Link
              href="/cart"
              className="font-medium underline underline-offset-4"
            >
              Mở giỏ hàng
            </Link>{" "}
            để đổi số lượng hoặc xóa.
          </Alert>
        ) : null}
        {failure ? (
          <Alert tone="danger" tabIndex={-1}>
            {failure.error}
          </Alert>
        ) : null}
        <Button
          type="submit"
          form={formId}
          size="lg"
          fullWidth
          loading={placing}
          loadingLabel="Đang đặt hàng"
          disabled={blocked || updating}
          className="h-auto min-h-12 py-2 whitespace-normal"
        >
          Đặt hàng · {formatVnd(cart.total)}
        </Button>
        {view.addressId === null ? (
          <p className="text-sm leading-5 text-ink-2">
            Thêm địa chỉ nhận hàng để đặt đơn này.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="border-b border-ink pb-3 text-xl leading-7">{title}</h2>
      {children}
    </section>
  );
}

const choiceRow =
  "flex w-full border-b border-rule px-1 py-4 has-checked:bg-paper-2";

function PaymentChoice({
  method,
  description,
  state,
}: {
  method: "cod" | "vnpay";
  description: string;
  state: FormState;
}) {
  // What was picked comes back after a refusal: React empties the form.
  const picked = (state?.ok === false && state.values?.paymentMethod) || "cod";
  return (
    <Radio
      name="paymentMethod"
      value={method}
      defaultChecked={picked === method}
      label={
        <span className="font-medium">{PAYMENT_METHOD_LABELS[method]}</span>
      }
      description={description}
      className={choiceRow}
    />
  );
}

function AddressChoice({
  addresses,
  selected,
  context,
  onSelect,
}: {
  addresses: AddressDTO[];
  selected: number | null;
  context: AddressFormContext;
  onSelect: (id: number) => void;
}) {
  const [editing, setEditing] = useState<AddressDTO | "new" | null>(null);

  if (addresses.length === 0) {
    return <AddressForm address={null} context={context} first atCheckout />;
  }
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col">
        <legend className="sr-only">Chọn địa chỉ nhận hàng</legend>
        {addresses.map((address) => (
          <div
            key={address.id}
            className="flex items-start gap-3 border-b border-rule py-4 pr-1 has-checked:bg-paper-2"
          >
            <Radio
              name="address"
              value={address.id}
              checked={selected === address.id}
              onChange={() => onSelect(address.id)}
              className="min-w-0 flex-1 px-1"
              label={
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium break-words">
                    {address.recipientName}
                  </span>
                  <span className="font-mono tabular">{address.phone}</span>
                  {address.isDefault ? <Badge>Mặc định</Badge> : null}
                </span>
              }
              description={
                <span className="text-sm leading-6 break-words">
                  {addressLine(address)}
                </span>
              }
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Sửa địa chỉ của ${address.recipientName}, ${address.street}`}
              onClick={() => setEditing(address)}
            >
              Sửa
            </Button>
          </div>
        ))}
      </fieldset>
      {addresses.length < MAX_ADDRESSES ? (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => setEditing("new")}
        >
          Thêm địa chỉ khác
        </Button>
      ) : null}
      <AddressDialog
        editing={editing}
        onClose={() => setEditing(null)}
        context={context}
        first={false}
        atCheckout
      />
    </div>
  );
}

function SummaryLine({ line }: { line: CartLineDTO }) {
  return (
    <li className="flex gap-3 border-b border-rule py-3 text-sm leading-5">
      <span className="relative block size-12 shrink-0 border border-rule bg-photo">
        {line.image ? (
          <Image
            src={line.image.url}
            alt=""
            fill
            sizes="48px"
            className="object-contain"
          />
        ) : null}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium break-words">{line.productName}</p>
        <p className="text-ink-2">{line.variantName}</p>
        {line.problem ? (
          <p className="font-medium text-danger-text">{line.problem.message}</p>
        ) : (
          line.prices.map((price) => (
            <p
              key={`${price.unitPrice}-${price.flashSale}`}
              className="flex flex-wrap items-center justify-between gap-x-3 font-mono tabular"
            >
              <span className="text-ink-2">
                {price.quantity} × {formatVnd(price.unitPrice)}
                {price.flashSale ? " (flash sale)" : null}
              </span>
              <span>{formatVnd(price.quantity * price.unitPrice)}</span>
            </p>
          ))
        )}
      </div>
    </li>
  );
}
